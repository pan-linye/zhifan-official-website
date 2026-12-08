import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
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
const fieldsOf = (value: Settings): Fields => ({
  provider: value.provider, enabled: value.enabled, recipient: value.recipient,
  sender: value.sender, username: value.username || value.sender,
  host: value.host, port: value.port, secure: value.secure,
});
const snapshot = (value: Fields) => JSON.stringify(value);

export function MailSettings({ api, active, authenticated, onDirtyChange, onBusyChange }: Props) {
  const [saved, setSaved] = useState<Settings | null>(null);
  const [form, setForm] = useState<Fields | null>(null);
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [authorizationCleared, setAuthorizationCleared] = useState(false);
  const [attemptedLoad, setAttemptedLoad] = useState(false);
  const previousAuthenticated = useRef(authenticated);
  const apiRef = useRef(api);
  apiRef.current = api;
  const lock = useRef(false);
  const requestId = useRef(crypto.randomUUID());
  const dirty = Boolean(saved && form && (snapshot(form) !== snapshot(fieldsOf(saved)) || password));
  const passwordRetained = Boolean(saved?.passwordSet && form && form.sender === saved.sender && form.host === saved.host && form.username === (saved.username || saved.sender) && form.port === saved.port && form.secure === saved.secure);
  const ready = Boolean(saved?.configured && !dirty);

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => () => { onDirtyChange(false); onBusyChange(false); }, [onDirtyChange, onBusyChange]);
  useEffect(() => {
    if (authenticated && !previousAuthenticated.current) {
      setMessage('登录已恢复，未保存的设置已保留。'); setFailed(false);
    }
    previousAuthenticated.current = authenticated;
  }, [authenticated]);
  useEffect(() => {
    if (authenticated) return;
    if (password) setAuthorizationCleared(true);
    setPassword(''); setShowPassword(false);
  }, [authenticated, password]);
  useEffect(() => {
    if (!active || attemptedLoad) return;
    setAttemptedLoad(true);
    void load();
  }, [active, attemptedLoad]);

  function notice(text: string, error = false) { setMessage(text); setFailed(error); }
  function apply(value: Settings) {
    setSaved(value); setForm(fieldsOf(value)); setPassword(''); setShowPassword(false); setAuthorizationCleared(false);
    setAdvanced(value.provider === 'custom' || Boolean(value.username && value.username !== value.sender));
    requestId.current = crypto.randomUUID();
  }
  async function load() {
    if (lock.current || (dirty && !window.confirm('当前邮箱设置尚未保存，确定重新载入？'))) return;
    lock.current = true; setBusy('load'); notice('');
    try {
      const value = await apiRef.current('mail-settings');
      if (!value.settings) throw new Error('邮箱设置暂时无法读取。');
      apply(value.settings);
    } catch (error) { notice(error instanceof Error ? error.message : '邮箱设置读取失败，请重试。', true); }
    finally { lock.current = false; setBusy(''); }
  }
  function edit(update: Partial<Fields>) {
    setForm((current) => current ? { ...current, ...update } : current);
    requestId.current = crypto.randomUUID(); notice('');
  }
  function changeProvider(provider: Settings['provider']) {
    edit(provider === 'feishu' ? { provider, host: 'smtp.feishu.cn', port: 465, secure: true } : { provider });
    if (provider === 'custom') setAdvanced(true);
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (!form || !saved || lock.current) return;
    lock.current = true; setBusy('save'); notice('');
    try {
      const value = await apiRef.current('mail-settings', {
        method: 'PUT', body: JSON.stringify({ ...form, version: saved.version, ...(password ? { password } : {}) }),
      });
      if (!value.settings) throw new Error('保存结果无法确认，请重新载入核对。');
      apply(value.settings);
      notice(value.settings.enabled ? '已保存，后续新需求将按此设置发送通知。' : '已保存，自动邮件通知已关闭。');
    } catch (error) { notice(error instanceof Error ? error.message : '保存失败，填写的内容已保留。', true); }
    finally { lock.current = false; setBusy(''); }
  }
  async function check(action: 'verify' | 'test') {
    if (!saved || !ready || lock.current) return;
    lock.current = true; setBusy(action); notice('');
    try {
      const value = await apiRef.current(`mail-settings/${action}`, {
        method: 'POST', body: JSON.stringify({ version: saved.version, ...(action === 'test' ? { requestId: requestId.current } : {}) }),
      });
      notice(value.message || (action === 'verify' ? '连接和邮箱认证通过。' : '邮件服务器已接受测试邮件，请前往收件邮箱查看。'));
      if (action === 'test') requestId.current = crypto.randomUUID();
    } catch (error) { notice(error instanceof Error ? error.message : '操作结果暂时无法确认，请核对后重试。', true); }
    finally { lock.current = false; setBusy(''); }
  }

  return <main className="company-admin-mail-settings" hidden={!active} aria-label="邮件通知设置" aria-busy={Boolean(busy)}>
    <div className="company-admin-editor-heading">
      <div><p className="company-admin-eyebrow">EMAIL NOTIFICATIONS</p><h1>邮件通知{dirty && <span className="company-admin-unsaved">未保存</span>}</h1></div>
      <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void load(); }}>重新载入</button>
    </div>
    {message && <div className={`company-admin-notice${failed ? ' company-admin-notice--error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</div>}
    {!form || !saved ? <div className="company-admin-mail-empty" role="status">{busy === 'load' ? <><span className="company-admin-spinner" />正在读取邮箱设置…</> : '邮箱设置尚未载入，请重新载入。'}</div> : <form className="company-admin-editor company-admin-mail-form" noValidate={!form.enabled} onInvalid={(event) => { const input = event.target as HTMLInputElement; if (input.closest('#mail-advanced-fields')) { setAdvanced(true); requestAnimationFrame(() => input.focus()); } }} onSubmit={(event) => { void save(event); }}>
      <fieldset disabled={Boolean(busy)}>
        <label className="company-admin-mail-switch"><span><strong>自动通知</strong><span>收到新的合作需求后，发送到公司邮箱。</span></span><input name="mailEnabled" type="checkbox" role="switch" checked={form.enabled} onChange={(event) => edit({ enabled: event.target.checked })} /></label>
        <div className="company-admin-mail-status"><span className={`company-admin-mail-status-dot${saved.enabled && saved.configured ? ' is-enabled' : ''}`} aria-hidden="true" /><span>{saved.enabled && saved.configured ? '自动通知已开启' : saved.configured ? '自动通知已关闭' : '等待配置邮箱'}</span>{saved.source === 'environment' && <span className="company-admin-mail-status-source">当前使用服务器配置</span>}</div>
        <label>邮箱服务商<select name="mailProvider" value={form.provider} onChange={(event) => changeProvider(event.target.value as Settings['provider'])}><option value="feishu">飞书邮箱</option><option value="custom">其他邮箱</option></select></label>
        <div className="company-admin-mail-fields">
          <label>发件邮箱<input name="mailSender" type="email" autoComplete="off" maxLength={254} required={form.enabled} value={form.sender} placeholder="用于发送通知的邮箱" onChange={(event) => { const sender = event.target.value; edit({ sender, ...(!form.username || form.username === form.sender ? { username: sender } : {}) }); }} /></label>
          <label>收件邮箱<input name="mailRecipient" type="email" autoComplete="off" maxLength={254} required={form.enabled} value={form.recipient} placeholder="用于接收合作需求的邮箱" onChange={(event) => edit({ recipient: event.target.value })} /></label>
        </div>
        <label className="company-admin-mail-password-label"><span>邮箱授权码{passwordRetained && <small>已保存</small>}</span><span className="company-admin-mail-password"><input name="mailAuthorization" type={showPassword ? 'text' : 'password'} autoComplete="new-password" maxLength={2048} required={form.enabled && (!passwordRetained || authorizationCleared)} value={password} placeholder={passwordRetained ? '留空保留已保存的授权码' : '填写邮箱专用密码'} onChange={(event) => { setPassword(event.target.value); setAuthorizationCleared(false); requestId.current = crypto.randomUUID(); notice(''); }} /><button type="button" aria-label={showPassword ? '隐藏授权码' : '显示授权码'} aria-pressed={showPassword} onClick={() => setShowPassword((current) => !current)} disabled={!password}>{showPassword ? '隐藏' : '显示'}</button></span><span className="company-admin-mail-hint">使用邮箱专用密码。{form.provider === 'feishu' && <a href="https://www.feishu.cn/hc/zh-CN/articles/902478147400" target="_blank" rel="noopener noreferrer">如何获取 ↗</a>}</span>{authenticated && authorizationCleared && <span className="company-admin-mail-hint" role="status">会话失效时已清空未保存的授权码，请重新填写。</span>}</label>
        <div className="company-admin-mail-advanced"><button type="button" className="company-admin-mail-expand" aria-expanded={advanced} aria-controls="mail-advanced-fields" onClick={() => setAdvanced((current) => !current)}>高级设置<span aria-hidden="true">{advanced ? '−' : '＋'}</span></button><div id="mail-advanced-fields" className="company-admin-mail-advanced-region" data-open={advanced} inert={!advanced} aria-hidden={!advanced}><div className="company-admin-mail-advanced-clip"><div className="company-admin-mail-advanced-fields">
          <div className="company-admin-mail-fields"><label>SMTP 服务器<input name="mailHost" autoComplete="off" maxLength={253} required={form.enabled} value={form.host} onChange={(event) => edit({ host: event.target.value, provider: 'custom' })} /></label><label>端口<input name="mailPort" type="number" min={1} max={65535} required={form.enabled} value={form.port || ''} onChange={(event) => edit({ port: Number(event.target.value), provider: 'custom' })} /></label></div>
          <label>登录账号<input name="mailUsername" autoComplete="off" maxLength={254} value={form.username} placeholder="默认与发件邮箱相同" onChange={(event) => edit({ username: event.target.value })} /></label>
          <label className="company-admin-checkbox"><input name="mailSecure" type="checkbox" checked={form.secure} onChange={(event) => edit({ secure: event.target.checked, provider: 'custom' })} />连接时立即启用 TLS（通常用于 465 端口）</label>
        </div></div></div></div>
      </fieldset>
      <div className="company-admin-mail-actions"><span>{dirty ? '保存后生效' : saved.source === 'saved' ? '设置已保存' : '尚未保存到后台'}</span><button type="submit" className="company-admin-primary" disabled={Boolean(busy) || !dirty}>{busy === 'save' && <span className="company-admin-spinner" />}{busy === 'save' ? '正在保存…' : '保存设置'}</button></div>
      <div className="company-admin-mail-checks"><div><h2>检查与测试</h2><p>{dirty ? '请先保存修改，再检查或发送测试。' : !saved.configured ? '保存邮箱设置后，即可检查连接或发送测试邮件。' : <>测试邮件将发送到 <strong>{saved.recipient}</strong></>}</p></div><div className="company-admin-mail-check-buttons"><button type="button" className="company-admin-secondary" disabled={Boolean(busy) || !ready} onClick={() => { void check('verify'); }}>{busy === 'verify' && <span className="company-admin-spinner" />}{busy === 'verify' ? '正在检查…' : '检查连接'}</button><button type="button" className="company-admin-secondary" disabled={Boolean(busy) || !ready} onClick={() => { void check('test'); }}>{busy === 'test' && <span className="company-admin-spinner" />}{busy === 'test' ? '正在发送…' : '发送测试邮件'}</button></div></div>
    </form>}
  </main>;
}

