import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { AdminToast, useSaveShortcut } from './AdminWidgets';
import './mail-settings.css';

type Settings = {
  version: number;
  provider: 'feishu' | 'custom';
  enabled: boolean;
  recipient: string;
  sender: string;
  username?: string;
  host: string;
  port: number;
  secure: boolean;
  passwordSet: boolean;
  configured: boolean;
  source: 'saved' | 'environment' | 'default';
};
type Fields = Pick<Settings, 'provider' | 'enabled' | 'recipient' | 'sender' | 'host' | 'port' | 'secure'> & { username: string };
type Response = { settings?: Settings; message?: string };
type Props = {
  api: (path: string, options?: RequestInit) => Promise<Response>;
  active: boolean;
  authenticated: boolean;
  onDirtyChange: Dispatch<SetStateAction<boolean>>;
  onBusyChange: Dispatch<SetStateAction<boolean>>;
};

const savedSnapshotFields = (value: Settings): Fields => ({
  provider: value.provider,
  enabled: value.enabled,
  sender: value.sender,
  recipient: value.recipient,
  username: value.username || value.sender,
  host: value.host,
  port: value.port,
  secure: value.secure,
});

const unifiedFormFields = (value: Settings): Fields => {
  const address = (value.sender || value.recipient || 'admin@xishengai.com').trim();
  const customUser = value.username && value.username !== value.sender ? value.username : address;
  return {
    provider: value.provider,
    enabled: value.enabled,
    sender: address,
    recipient: address,
    username: customUser,
    host: value.host,
    port: value.port,
    secure: value.secure,
  };
};

const snapshot = (value: Fields) => JSON.stringify([
  value.provider,
  value.enabled,
  value.sender,
  value.recipient,
  value.username,
  value.host,
  value.port,
  value.secure,
]);

export function MailSettings({ api, active, authenticated, onDirtyChange, onBusyChange }: Props) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Fields | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [attemptedLoad, setAttemptedLoad] = useState(false);
  const apiRef = useRef(api);
  apiRef.current = api;
  const lock = useRef(false);
  const formRef = useRef<HTMLFormElement>(null);
  const requestId = useRef(crypto.randomUUID());

  const dirty = Boolean(saved && form && (snapshot(form) !== snapshot(savedSnapshotFields(saved)) || password));
  const passwordRetained = Boolean(
    saved?.passwordSet
    && form
    && form.sender === saved.sender
    && form.host === saved.host
    && form.username === (saved.username || saved.sender)
    && form.port === saved.port
    && form.secure === saved.secure,
  );
  const ready = Boolean(saved?.configured && saved.sender === saved.recipient && !dirty);

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => () => { onDirtyChange(false); onBusyChange(false); }, [onDirtyChange, onBusyChange]);
  useEffect(() => {
    if (!authenticated) { setPassword(''); setShowPassword(false); }
  }, [authenticated]);
  useEffect(() => {
    if (!active || attemptedLoad) return;
    setAttemptedLoad(true);
    void load();
  }, [active, attemptedLoad]);

  useSaveShortcut(active, dirty && !busy, () => { formRef.current?.requestSubmit(); });

  function notice(text: string, error = false) { setMessage(text); setFailed(error); }

  function apply(value: Settings) {
    setSaved(value);
    setForm(unifiedFormFields(value));
    setPassword('');
    setShowPassword(false);
    setAdvanced(value.provider === 'custom' || Boolean(value.username && value.username !== value.sender));
    requestId.current = crypto.randomUUID();
  }

  async function load() {
    if (lock.current) return;
    lock.current = true; setBusy('load'); notice('');
    try {
      const value = await apiRef.current('mail-settings');
      if (!value.settings) throw new Error('邮箱设置暂时无法读取。');
      apply(value.settings);
    } catch (error) {
      notice(error instanceof Error ? error.message : '读取失败', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  function edit(update: Partial<Fields>) {
    setForm((current) => current ? { ...current, ...update } : current);
    requestId.current = crypto.randomUUID();
  }

  function updateSelfMailbox(rawAddress: string) {
    setForm((current) => {
      if (!current) return current;
      const syncUsername = !current.username || current.username === current.sender;
      return {
        ...current,
        sender: rawAddress,
        recipient: rawAddress,
        ...(syncUsername ? { username: rawAddress } : {}),
      };
    });
    requestId.current = crypto.randomUUID();
  }

  function changeProvider(provider: Settings['provider']) {
    edit(provider === 'feishu' ? { provider, host: 'smtp.feishu.cn', port: 465, secure: true } : { provider });
    if (provider === 'custom') setAdvanced(true);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form || !saved || lock.current) return;
    const address = form.sender.trim();
    const payload = { ...form, sender: address, recipient: address, version: saved.version, ...(password ? { password } : {}) };
    lock.current = true; setBusy('save'); notice('');
    try {
      const value = await apiRef.current('mail-settings', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (!value.settings) throw new Error('保存结果无法确认。');
      apply(value.settings);
      notice(value.settings.enabled ? '已保存（自发自收已启用）' : '已保存');
    } catch (error) {
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  async function check(action: 'verify' | 'test') {
    if (!saved || !ready || lock.current) return;
    lock.current = true; setBusy(action); notice('');
    try {
      const value = await apiRef.current(`mail-settings/${action}`, {
        method: 'POST',
        body: JSON.stringify({ version: saved.version, ...(action === 'test' ? { requestId: requestId.current } : {}) }),
      });
      notice(value.message || (action === 'verify' ? '连接认证通过' : '测试邮件已发送'));
      if (action === 'test') requestId.current = crypto.randomUUID();
    } catch (error) {
      notice(error instanceof Error ? error.message : '检测失败', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  return (
    <div className="company-admin-focused-form company-admin-mail-settings" hidden={!active} aria-label="邮件通知设置">
      {active && <AdminToast message={message} error={failed} onDismiss={() => notice('')} />}
      {!form || !saved ? (
        <div className="company-admin-mail-empty" role="status">{busy === 'load' ? '读取中…' : '未载入'}</div>
      ) : (
        <form
          ref={formRef}
          className="company-admin-editor company-admin-mail-form"
          noValidate={!form.enabled}
          onInvalid={(event) => {
            const input = event.target as HTMLInputElement;
            if (input.closest('#mail-advanced-fields')) {
              setAdvanced(true);
              requestAnimationFrame(() => input.focus());
            }
          }}
          onSubmit={(event) => { void save(event); }}
        >
          <fieldset disabled={Boolean(busy)}>
            <label className="company-admin-mail-switch">
              <strong>自动邮件通知</strong>
              <input name="mailEnabled" type="checkbox" role="switch" checked={form.enabled} onChange={(event) => edit({ enabled: event.target.checked })} />
            </label>

            <div className="company-admin-field-row">
              <label>服务商
                <select name="mailProvider" value={form.provider} onChange={(event) => changeProvider(event.target.value as Settings['provider'])}>
                  <option value="feishu">飞书邮箱</option>
                  <option value="custom">自定义 SMTP</option>
                </select>
              </label>
              <label>邮箱账号（自发自收）
                <input
                  name="mailAddress"
                  type="email"
                  autoComplete="off"
                  maxLength={254}
                  required={form.enabled}
                  value={form.sender}
                  onChange={(event) => updateSelfMailbox(event.target.value)}
                />
              </label>
            </div>

            <label className="company-admin-mail-password-label">
              <span>授权码{passwordRetained && <small>已保存</small>}</span>
              <span className="company-admin-mail-password">
                <input
                  name="mailAuthorization"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  maxLength={2048}
                  required={form.enabled && !passwordRetained}
                  value={password}
                  placeholder={passwordRetained ? '••••••' : ''}
                  onChange={(event) => { setPassword(event.target.value); requestId.current = crypto.randomUUID(); }}
                />
                <button type="button" onClick={() => setShowPassword((current) => !current)} disabled={!password}>{showPassword ? '隐藏' : '显示'}</button>
              </span>
            </label>

            <div className="company-admin-mail-advanced">
              <button type="button" className="company-admin-mail-expand" aria-expanded={advanced} aria-controls="mail-advanced-fields" onClick={() => setAdvanced((current) => !current)}>
                SMTP 参数<span aria-hidden="true">{advanced ? '−' : '＋'}</span>
              </button>
              <div id="mail-advanced-fields" className="company-admin-mail-advanced-region" data-open={advanced} inert={!advanced} aria-hidden={!advanced}>
                <div className="company-admin-mail-advanced-clip">
                  <div className="company-admin-mail-advanced-fields">
                    <div className="company-admin-mail-fields">
                      <label>服务器<input name="mailHost" autoComplete="off" maxLength={253} required={form.enabled} value={form.host} onChange={(event) => edit({ host: event.target.value, provider: 'custom' })} /></label>
                      <label>端口<input name="mailPort" type="number" min={1} max={65535} required={form.enabled} value={form.port || ''} onChange={(event) => edit({ port: Number(event.target.value), provider: 'custom' })} /></label>
                    </div>
                    <label>登录账号<input name="mailUsername" autoComplete="off" maxLength={254} value={form.username} onChange={(event) => edit({ username: event.target.value })} /></label>
                    <label className="company-admin-switch-field">
                      <span>SSL / TLS（465 端口）</span>
                      <input name="mailSecure" type="checkbox" role="switch" checked={form.secure} onChange={(event) => edit({ secure: event.target.checked, provider: 'custom' })} />
                    </label>
                  </div>
                </div>
              </div>
            </div>
          </fieldset>

          <div className="company-admin-editor-actions">
            <div className="company-admin-mail-check-buttons">
              <button type="button" className="company-admin-secondary" disabled={Boolean(busy) || !ready} onClick={() => { void check('verify'); }}>{busy === 'verify' ? '检测中…' : '测试连接'}</button>
              <button type="button" className="company-admin-secondary" disabled={Boolean(busy) || !ready} onClick={() => { void check('test'); }}>{busy === 'test' ? '发送中…' : '发送测试邮件'}</button>
            </div>
            <button type="submit" className="company-admin-primary" disabled={Boolean(busy) || !dirty}>{busy === 'save' ? '保存中…' : '保存'}</button>
          </div>
        </form>
      )}
    </div>
  );
}
