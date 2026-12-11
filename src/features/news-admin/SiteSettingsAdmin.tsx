import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Service } from '../../data/site';
import {
  defaultSiteConfig,
  type SiteAllianceConfig,
  type SiteCompanyConfig,
  type SiteCooperationChannel,
  type SiteHeroSlide,
  type SitePlatformConfig,
  type SiteStatistic,
} from '../../data/SiteDataContext';
import { broadcastChannelUpdate, parseOrderValue, type AdminApi } from './admin-utils';
import { AdminToast, ImageUploadField, SlidingTabs, useSaveShortcut, VideoUploadField } from './AdminWidgets';

export type BackupScope = 'site' | 'works' | 'team' | 'partners' | 'news';

type SettingsBundle = {
  company: SiteCompanyConfig;
  heroCopy: SiteHeroSlide[];
  statistics: SiteStatistic[];
  services: Service[];
  platforms: SitePlatformConfig[];
  cooperationChannels: SiteCooperationChannel[];
  alliance: SiteAllianceConfig;
};

type SubTab = 'company' | 'home' | 'services' | 'platforms' | 'alliance' | 'ops' | 'security';
type MediaFileItem = { name: string; url: string; kind?: 'image' | 'video'; size: number; updatedAt: string; referenced: boolean };
type BackupItem = { file: string; revision: number; savedAt: string; count?: number };
type OssAdminSettings = {
  enabled: boolean;
  configured: boolean;
  bucket: string;
  endpoint: string;
  cdnDomain: string;
  prefix: string;
  imageResize: boolean;
  accessKeyIdMasked: string;
  hasCredentials: boolean;
  managedByEnv: boolean;
  syncedCount: number;
  syncedAt: string;
};

const snapshot = (value: SettingsBundle) => JSON.stringify(value);
const defaultSettings = (): SettingsBundle => ({
  company: structuredClone(defaultSiteConfig.company),
  heroCopy: structuredClone(defaultSiteConfig.heroCopy),
  statistics: structuredClone(defaultSiteConfig.statistics),
  services: structuredClone(defaultSiteConfig.services),
  platforms: structuredClone(defaultSiteConfig.platforms),
  cooperationChannels: structuredClone(defaultSiteConfig.cooperationChannels),
  alliance: structuredClone(defaultSiteConfig.alliance),
});

function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function DelimitedTextField({
  label,
  items,
  multiline = false,
  rows = 3,
  maxLength = 300,
  required = false,
  onChange,
}: {
  label: string;
  items: string[];
  multiline?: boolean;
  rows?: number;
  maxLength?: number;
  required?: boolean;
  onChange: (next: string[]) => void;
}) {
  const joiner = multiline ? '\n' : '、';
  const parse = (raw: string) =>
    raw
      .split(multiline ? /\r?\n/ : /[、,，\n]/)
      .map((s) => s.trim())
      .filter(Boolean);
  const formatted = items.join(joiner);
  const [draft, setDraft] = useState<string | null>(null);

  useEffect(() => {
    if (draft !== null && parse(draft).join(joiner) !== formatted) {
      setDraft(null);
    }
  }, [formatted, joiner]);

  const currentValue = draft ?? formatted;
  const handleChange = (raw: string) => {
    setDraft(raw);
    onChange(parse(raw));
  };

  return (
    <label>
      {label}
      {multiline ? (
        <textarea
          rows={rows}
          maxLength={maxLength}
          required={required}
          value={currentValue}
          onFocus={() => setDraft((curr) => curr ?? formatted)}
          onBlur={() => setDraft(null)}
          onChange={(event) => handleChange(event.target.value)}
        />
      ) : (
        <input
          type="text"
          maxLength={maxLength}
          required={required}
          value={currentValue}
          onFocus={() => setDraft((curr) => curr ?? formatted)}
          onBlur={() => setDraft(null)}
          onChange={(event) => handleChange(event.target.value)}
        />
      )}
    </label>
  );
}

export function SiteSettingsAdmin({
  api,
  active,
  authenticated,
  refreshToken = 0,
  passwordManagedByEnv,
  onSessionRefresh,
  onDataRestored,
  onDirtyChange,
  onBusyChange,
}: {
  api: AdminApi;
  active: boolean;
  authenticated: boolean;
  refreshToken?: number;
  passwordManagedByEnv?: boolean;
  onSessionRefresh: (csrf: string) => void;
  onDataRestored?: (scope: BackupScope | 'all') => void;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [tab, setTab] = useState<SubTab>('company');
  const [version, setVersion] = useState(1);
  const [bundle, setBundle] = useState<SettingsBundle>(defaultSettings);
  const [saved, setSaved] = useState(() => snapshot(defaultSettings()));
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);

  const [expandedCompany, setExpandedCompany] = useState<'brand' | 'media' | 'contact' | ''>('brand');
  const [expandedHero, setExpandedHero] = useState(-1);
  const [expandedService, setExpandedService] = useState('');
  const [expandedPlatform, setExpandedPlatform] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [mediaFiles, setMediaFiles] = useState<MediaFileItem[]>([]);
  const [backupScope, setBackupScope] = useState<BackupScope>('site');
  const [backups, setBackups] = useState<BackupItem[]>([]);
  const [opsLoading, setOpsLoading] = useState(false);
  const [ossSettings, setOssSettings] = useState<OssAdminSettings>({
    enabled: false,
    configured: false,
    bucket: '',
    endpoint: '',
    cdnDomain: '',
    prefix: 'permanent/zhifan-website',
    imageResize: true,
    accessKeyIdMasked: '',
    hasCredentials: false,
    managedByEnv: false,
    syncedCount: 0,
    syncedAt: '',
  });
  const [ossKeyIdDraft, setOssKeyIdDraft] = useState('');
  const [ossKeySecretDraft, setOssKeySecretDraft] = useState('');

  const formRef = useRef<HTMLFormElement>(null);
  const dirty = snapshot(bundle) !== saved;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => {
    if (active && authenticated) void load(false);
  }, [active, authenticated, refreshToken]);
  useEffect(() => {
    if (active && authenticated && tab === 'ops') void loadOpsData(backupScope);
  }, [active, authenticated, tab, backupScope]);

  useSaveShortcut(
    active && !['ops', 'security'].includes(tab),
    dirty && !busy,
    () => { formRef.current?.requestSubmit(); },
  );

  function notice(value: string, error = false) { setMessage(value); setFailed(error); }

  async function load(forceOverwrite = false) {
    setBusy('load');
    try {
      const value = await api('site');
      if (typeof value.version === 'number') setVersion(value.version);
      if (!dirtyRef.current || forceOverwrite) {
        const s = value.site || {};
        const next: SettingsBundle = {
          company: { ...defaultSiteConfig.company, ...(s.company || {}) },
          heroCopy: Array.isArray(s.heroCopy) && s.heroCopy.length ? s.heroCopy : structuredClone(defaultSiteConfig.heroCopy),
          statistics: Array.isArray(s.statistics) && s.statistics.length ? s.statistics : structuredClone(defaultSiteConfig.statistics),
          services: Array.isArray(s.services) && s.services.length ? s.services : structuredClone(defaultSiteConfig.services),
          platforms: Array.isArray(s.platforms) && s.platforms.length ? s.platforms : structuredClone(defaultSiteConfig.platforms),
          cooperationChannels: Array.isArray(s.cooperationChannels) && s.cooperationChannels.length ? s.cooperationChannels : structuredClone(defaultSiteConfig.cooperationChannels),
          alliance: s.alliance ? { ...defaultSiteConfig.alliance, ...s.alliance } : structuredClone(defaultSiteConfig.alliance),
        };
        setBundle(structuredClone(next));
        setSaved(snapshot(next));
      }
    } catch (error) {
      notice(error instanceof Error ? error.message : '读取失败', true);
    } finally { setBusy(''); }
  }

  async function loadOpsData(scope: BackupScope) {
    setOpsLoading(true);
    try {
      const [mediaRes, backupRes, ossRes] = await Promise.all([
        api('media'),
        api(`backups?scope=${scope}`),
        api('oss-settings').catch(() => null),
      ]);
      if (Array.isArray(mediaRes.files)) setMediaFiles(mediaRes.files);
      if (Array.isArray(backupRes.backups)) setBackups(backupRes.backups);
      if (ossRes?.settings) setOssSettings(ossRes.settings as OssAdminSettings);
    } catch (error) {
      notice(error instanceof Error ? error.message : '读取失败', true);
    } finally { setOpsLoading(false); }
  }

  async function saveOssConfig(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    setBusy('oss-save');
    try {
      const res = await api('oss-settings', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: ossSettings.enabled,
          bucket: ossSettings.bucket,
          endpoint: ossSettings.endpoint,
          cdnDomain: ossSettings.cdnDomain,
          prefix: ossSettings.prefix,
          imageResize: ossSettings.imageResize,
          ...(ossKeyIdDraft.trim() ? { accessKeyId: ossKeyIdDraft.trim() } : {}),
          ...(ossKeySecretDraft.trim() ? { accessKeySecret: ossKeySecretDraft.trim() } : {}),
        }),
      });
      if (res.settings) setOssSettings(res.settings as OssAdminSettings);
      setOssKeyIdDraft('');
      setOssKeySecretDraft('');
      broadcastChannelUpdate('zhifan-site');
      notice('OSS 缓存配置已保存');
    } catch (error) {
      notice(error instanceof Error ? error.message : 'OSS 配置保存失败', true);
    } finally { setBusy(''); }
  }

  async function testOssConnection() {
    if (busy) return;
    setBusy('oss-test');
    try {
      const res = await api('oss-settings/verify', { method: 'POST', body: '{}' });
      notice(res.message || 'OSS 连接正常');
    } catch (error) {
      notice(error instanceof Error ? error.message : 'OSS 连通测试未通过', true);
    } finally { setBusy(''); }
  }

  async function syncOssMedia() {
    if (busy) return;
    setBusy('oss-sync');
    try {
      const res = await api('oss-settings/sync', { method: 'POST', body: '{}' });
      const fresh = await api('oss-settings').catch(() => null);
      if (fresh?.settings) setOssSettings(fresh.settings as OssAdminSettings);
      broadcastChannelUpdate('zhifan-site');
      notice(`已同步 ${res.totalFiles} 个图片/视频（新上传 ${res.uploadedCount}，已缓存复用 ${res.reusedCount}）`);
    } catch (error) {
      notice(error instanceof Error ? error.message : 'OSS 同步未完成', true);
    } finally { setBusy(''); }
  }

  async function cleanupOrphanMedia() {
    const orphanCount = mediaFiles.filter((f) => !f.referenced).length;
    if (orphanCount === 0 || busy) return;
    if (!window.confirm(`清理 ${orphanCount} 个未引用文件？`)) return;
    setBusy('cleanup');
    try {
      const res = await api('media/cleanup', { method: 'POST', body: '{}' });
      await loadOpsData(backupScope);
      notice(`已清理 ${res.removedCount} 个文件`);
    } catch (error) {
      notice(error instanceof Error ? error.message : '清理失败', true);
    } finally { setBusy(''); }
  }

  async function restoreSnapshot(file: string, rev: number) {
    if (busy || !window.confirm(`回滚到版本 #${rev}？`)) return;
    setBusy('restore-snap');
    try {
      await api('backups/restore', { method: 'POST', body: JSON.stringify({ scope: backupScope, file }) });
      if (backupScope === 'site') await load(true);
      await loadOpsData(backupScope);
      const channels: Record<BackupScope, string> = { site: 'zhifan-site', works: 'zhifan-works', team: 'zhifan-team', partners: 'zhifan-partners', news: 'zhifan-news' };
      broadcastChannelUpdate(channels[backupScope]);
      onDataRestored?.(backupScope);
      notice(`已回滚至 #${rev}`);
    } catch (error) {
      notice(error instanceof Error ? error.message : '回滚失败', true);
    } finally { setBusy(''); }
  }

  async function importBackupFile(file: File | undefined) {
    if (!file || busy) return;
    if (file.size > 2 * 1024 * 1024) { notice('备份文件超过 2 MB', true); return; }
    if (!window.confirm(`从“${file.name}”恢复全站数据？`)) return;
    setBusy('import-bundle');
    try {
      const parsed = JSON.parse(await file.text());
      await api('backup-bundle', { method: 'POST', body: JSON.stringify(parsed) });
      await load(true);
      await loadOpsData(backupScope);
      ['zhifan-site', 'zhifan-works', 'zhifan-team', 'zhifan-partners', 'zhifan-news'].forEach(broadcastChannelUpdate);
      onDataRestored?.('all');
      notice('备份已恢复');
    } catch (error) {
      notice(error instanceof Error ? error.message : '恢复失败', true);
    } finally { setBusy(''); }
  }

  async function save(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    if (!formRef.current?.reportValidity()) return;
    setBusy('save');
    try {
      const value = await api('site', {
        method: 'PUT',
        body: JSON.stringify({
          version,
          patch: {
            company: bundle.company,
            heroCopy: bundle.heroCopy,
            statistics: bundle.statistics,
            services: bundle.services,
            platforms: bundle.platforms,
            cooperationChannels: bundle.cooperationChannels,
            alliance: bundle.alliance,
          },
        }),
      });
      setVersion(value.version);
      const s = value.site;
      const next: SettingsBundle = {
        company: s.company, heroCopy: s.heroCopy, statistics: s.statistics,
        services: s.services || bundle.services, platforms: s.platforms,
        cooperationChannels: s.cooperationChannels, alliance: s.alliance,
      };
      setBundle(structuredClone(next));
      setSaved(snapshot(next));
      notice('设置已保存');
      broadcastChannelUpdate('zhifan-site');
      onDataRestored?.('site');
    } catch (error) {
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally { setBusy(''); }
  }

  async function changePassword(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if (newPassword !== confirmPassword) { notice('两次密码不一致', true); return; }
    setBusy('password');
    try {
      const value = await api('password', { method: 'PUT', body: JSON.stringify({ currentPassword, newPassword }) });
      if (typeof value.csrf === 'string') onSessionRefresh(value.csrf);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      notice('密码已更新');
    } catch (error) {
      notice(error instanceof Error ? error.message : '修改失败', true);
    } finally { setBusy(''); }
  }

  const updateCompany = <K extends keyof SiteCompanyConfig>(key: K, value: SiteCompanyConfig[K]) =>
    setBundle((curr) => ({ ...curr, company: { ...curr.company, [key]: value } }));
  const updateHero = (index: number, patch: Partial<SiteHeroSlide>) =>
    setBundle((curr) => ({ ...curr, heroCopy: curr.heroCopy.map((slide, i) => i === index ? { ...slide, ...patch } : slide) }));
  const updateStat = (index: number, patch: Partial<SiteStatistic>) =>
    setBundle((curr) => ({ ...curr, statistics: curr.statistics.map((stat, i) => i === index ? { ...stat, ...patch } : stat) }));
  const updateService = (index: number, patch: Partial<Service>) =>
    setBundle((curr) => ({ ...curr, services: curr.services.map((svc, i) => i === index ? { ...svc, ...patch } : svc) }));
  const updatePlatform = (index: number, patch: Partial<SitePlatformConfig>) =>
    setBundle((curr) => ({ ...curr, platforms: curr.platforms.map((item, i) => i === index ? { ...item, ...patch } : item) }));

  function movePlatform(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= bundle.platforms.length) return;
    setBundle((curr) => {
      const list = [...curr.platforms];
      [list[index], list[target]] = [list[target], list[index]];
      return { ...curr, platforms: list };
    });
  }
  function addPlatform() {
    if (bundle.platforms.length >= 20) return;
    const id = `platform-${Date.now().toString(36)}`;
    const item: SitePlatformConfig = {
      id, title: '', chapterLabel: '', english: 'PLATFORM', description: '',
      href: '', entryLabel: '进入平台', features: ['核心能力'], parentId: '',
    };
    setBundle((curr) => ({ ...curr, platforms: [...curr.platforms, item] }));
    setExpandedPlatform(id);
  }
  function removePlatform(index: number) {
    const target = bundle.platforms[index];
    if (target && ['production', 'novadramas', 'review'].includes(target.id)) {
      if (!window.confirm(`确定移除“${target.title}”？`)) return;
    }
    setBundle((curr) => ({ ...curr, platforms: curr.platforms.filter((_, i) => i !== index) }));
  }
  const updateChannel = (index: number, patch: Partial<SiteCooperationChannel>) =>
    setBundle((curr) => ({ ...curr, cooperationChannels: curr.cooperationChannels.map((ch, i) => i === index ? { ...ch, ...patch } : ch) }));

  const orphanMediaCount = mediaFiles.filter((f) => !f.referenced).length;

  return (
    <main className="company-admin-page" hidden={!active}>
      {active && <AdminToast message={message} error={failed} onDismiss={() => notice('')} />}

      <header className="company-admin-topbar">
        <div className="company-admin-topbar__title">
          <h1>站点设置</h1>
          <SlidingTabs
            items={[
              { id: 'company', label: '企业资料' },
              { id: 'home', label: '首页首屏' },
              { id: 'services', label: '业务板块' },
              { id: 'platforms', label: '技术平台' },
              { id: 'alliance', label: '生态合作' },
              { id: 'ops', label: '素材与备份' },
              { id: 'security', label: '密码' },
            ]}
            activeId={tab}
            ariaLabel="站点设置分类"
            variant="filter"
            onSelect={(next) => { setTab(next); notice(''); }}
          />
        </div>
        <div className="company-admin-topbar__actions">
          {tab === 'platforms' && <button type="button" className="company-admin-secondary" onClick={addPlatform}>＋ 新增平台</button>}
          {!['ops', 'security'].includes(tab) && (
            <>
              {dirty && <button type="button" className="company-admin-secondary" onClick={() => setBundle(JSON.parse(saved))}>撤销</button>}
              <button type="button" className="company-admin-primary" disabled={Boolean(busy) || !dirty} onClick={() => { void save(); }}>保存</button>
            </>
          )}
        </div>
      </header>

      {tab === 'ops' ? (
        <div className="company-admin-focused-form company-admin-ops-panel">
          <section className="company-admin-ops-block">
            <form onSubmit={(event) => { void saveOssConfig(event); }} style={{ display: 'grid', gap: 18 }}>
              <div className="company-admin-repeater-head">
                <h3>
                  OSS 与 CDN 媒体缓存
                  {ossSettings.syncedCount > 0 && <span style={{ marginLeft: 10, fontSize: 12, fontWeight: 400, color: '#6b7d8a' }}>已缓存 {ossSettings.syncedCount} 个文件</span>}
                </h3>
                <div className="company-admin-repeater-tools">
                  <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void testOssConnection(); }}>
                    {busy === 'oss-test' ? '测试中…' : '测试连接'}
                  </button>
                  <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void syncOssMedia(); }}>
                    {busy === 'oss-sync' ? '同步中…' : '同步全站图片视频'}
                  </button>
                  <button type="submit" className="company-admin-primary" disabled={Boolean(busy)}>
                    {busy === 'oss-save' ? '保存中…' : '保存配置'}
                  </button>
                </div>
              </div>
              <div className="company-admin-field-row company-admin-field-row--3">
                <label>Bucket 名称<input type="text" maxLength={63} placeholder="如 xisheng-ai-szs" value={ossSettings.bucket} onChange={(event) => setOssSettings((curr) => ({ ...curr, bucket: event.target.value }))} /></label>
                <label>区域 Endpoint<input type="text" maxLength={120} placeholder="如 oss-cn-shenzhen.aliyuncs.com" value={ossSettings.endpoint} onChange={(event) => setOssSettings((curr) => ({ ...curr, endpoint: event.target.value }))} /></label>
                <label>CDN 域名（选填）<input type="text" maxLength={120} placeholder="如 tc.xishengai.com" value={ossSettings.cdnDomain} onChange={(event) => setOssSettings((curr) => ({ ...curr, cdnDomain: event.target.value }))} /></label>
              </div>
              <div className="company-admin-field-row company-admin-field-row--3">
                <label>对象路径前缀<input type="text" maxLength={120} placeholder="permanent/zhifan-website" value={ossSettings.prefix} onChange={(event) => setOssSettings((curr) => ({ ...curr, prefix: event.target.value }))} /></label>
                <label>AccessKey ID<input type="text" maxLength={128} autoComplete="off" placeholder={ossSettings.accessKeyIdMasked ? `已配置 (${ossSettings.accessKeyIdMasked})` : '输入 AccessKey ID'} value={ossKeyIdDraft} onChange={(event) => setOssKeyIdDraft(event.target.value)} /></label>
                <label>AccessKey Secret<input type="password" maxLength={256} autoComplete="new-password" placeholder={ossSettings.hasCredentials ? '已保存，留空保持不变' : '输入 AccessKey Secret'} value={ossKeySecretDraft} onChange={(event) => setOssKeySecretDraft(event.target.value)} /></label>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px 28px', alignItems: 'center', fontSize: 13 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: '#1b2f3c' }}>
                  <input type="checkbox" checked={ossSettings.enabled} onChange={(event) => setOssSettings((curr) => ({ ...curr, enabled: event.target.checked }))} />
                  启用全站图片与视频 OSS / CDN 缓存（失败自动回退本地源站）
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer', color: '#536775' }}>
                  <input type="checkbox" checked={ossSettings.imageResize} onChange={(event) => setOssSettings((curr) => ({ ...curr, imageResize: event.target.checked }))} />
                  图片按 Retina 2x 尺寸自适应加速（PNG 与视频保持原画质）
                </label>
              </div>
            </form>
          </section>

          <section className="company-admin-ops-block">
            <div className="company-admin-repeater-head">
              <h3>全站数据包</h3>
              <div className="company-admin-repeater-tools">
                <a className="company-admin-secondary" href="/api/news/admin/backup-bundle" download>导出 JSON ↓</a>
                <label className="company-admin-primary company-admin-file-btn">
                  {busy === 'import-bundle' ? '恢复中…' : '导入恢复'}
                  <input type="file" accept="application/json,.json" disabled={Boolean(busy)} onChange={(event) => { void importBackupFile(event.target.files?.[0]); event.target.value = ''; }} />
                </label>
              </div>
            </div>
          </section>

          <section className="company-admin-ops-block">
            <div className="company-admin-repeater-head">
              <h3>历史快照</h3>
              <select className="company-admin-ops-select" aria-label="选择模块" value={backupScope} disabled={Boolean(busy) || opsLoading} onChange={(event) => setBackupScope(event.target.value as BackupScope)}>
                <option value="site">站点设置</option>
                <option value="works">代表作品</option>
                <option value="team">核心团队</option>
                <option value="partners">合作单位</option>
                <option value="news">新闻动态</option>
              </select>
            </div>
            {backups.length === 0 ? (
              <p className="company-admin-empty">{opsLoading ? '读取中…' : '暂无历史快照'}</p>
            ) : (
              <ul className="company-admin-backup-list">
                {backups.map((b) => (
                  <li key={b.file}>
                    <div>
                      <strong>#{b.revision}</strong>
                      <span>{new Date(b.savedAt).toLocaleString('zh-CN')}</span>
                    </div>
                    <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void restoreSnapshot(b.file, b.revision); }}>回滚</button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="company-admin-ops-block">
            <div className="company-admin-repeater-head">
              <h3>媒体库（{mediaFiles.length}）</h3>
              {orphanMediaCount > 0 && (
                <button type="button" className="company-admin-danger" disabled={Boolean(busy)} onClick={() => { void cleanupOrphanMedia(); }}>
                  清理未引用 ({orphanMediaCount})
                </button>
              )}
            </div>
            {mediaFiles.length === 0 ? (
              <p className="company-admin-empty">暂无上传素材</p>
            ) : (
              <ul className="company-admin-media-grid">
                {mediaFiles.map((file) => (
                  <li key={file.name} className="company-admin-media-card">
                    <div className="company-admin-media-thumb">
                      {file.kind === 'video' ? <video src={file.url} muted preload="metadata" /> : <img src={file.url} alt="" loading="lazy" />}
                    </div>
                    <div className="company-admin-media-meta">
                      <span>{formatBytes(file.size)}</span>
                      <button type="button" className="company-admin-quiet-btn" onClick={() => { void navigator.clipboard?.writeText(file.url); notice('已复制地址'); }}>复制</button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : tab === 'security' ? (
        <form className="company-admin-focused-form" onSubmit={(event) => { void changePassword(event); }}>
          {passwordManagedByEnv ? (
            <p className="company-admin-empty">密码由服务器环境变量托管</p>
          ) : (
            <fieldset disabled={Boolean(busy)} style={{ maxWidth: 420 }}>
              <label>当前密码<input name="currentPassword" type="password" autoComplete="current-password" required minLength={6} maxLength={128} value={currentPassword} onChange={(event) => setCurrentPassword(event.target.value)} /></label>
              <label>新密码<input name="newPassword" type="password" autoComplete="new-password" required minLength={6} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} /></label>
              <label>确认新密码<input name="confirmPassword" type="password" autoComplete="new-password" required minLength={6} maxLength={128} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} /></label>
              <div><button type="submit" className="company-admin-primary" disabled={Boolean(busy) || !currentPassword || !newPassword || !confirmPassword}>更新密码</button></div>
            </fieldset>
          )}
        </form>
      ) : (
        <form
          ref={formRef}
          className="company-admin-focused-form"
          onInvalid={(event) => {
            const el = event.target as HTMLElement;
            const compCard = el.closest<HTMLElement>('[data-comp-group]');
            if (compCard?.dataset.compGroup) setExpandedCompany(compCard.dataset.compGroup as 'brand' | 'media' | 'contact');
            const heroCard = el.closest<HTMLElement>('[data-hero-idx]');
            if (heroCard?.dataset.heroIdx) setExpandedHero(Number(heroCard.dataset.heroIdx));
            const svcCard = el.closest<HTMLElement>('[data-service-id]');
            if (svcCard?.dataset.serviceId) setExpandedService(svcCard.dataset.serviceId);
            const platCard = el.closest<HTMLElement>('[data-platform-id]');
            if (platCard?.dataset.platformId) setExpandedPlatform(platCard.dataset.platformId);
          }}
          onSubmit={(event) => { void save(event); }}
        >
          <fieldset disabled={Boolean(busy)} hidden={tab !== 'company'}>
            <div className="company-admin-accordion-list">
              {([
                ['brand', '01', '品牌与简介'],
                ['media', '02', '配图与宣传视频'],
                ['contact', '03', '联系方式与备案'],
              ] as const).map(([key, num, label]) => {
                const open = expandedCompany === key;
                return (
                  <div key={key} data-comp-group={key} className={`company-admin-accordion${open ? ' is-open' : ''}`}>
                    <div className="company-admin-accordion__bar">
                      <button type="button" className="company-admin-accordion__trigger" aria-expanded={open} onClick={() => setExpandedCompany(open ? '' : key)}>
                        <span className="company-admin-compact-code">{num}</span>
                        <strong>{label}</strong>
                      </button>
                    </div>
                    <div className="company-admin-accordion__collapse" data-open={open} inert={!open} aria-hidden={!open}>
                      <div className="company-admin-accordion__clip">
                        <div className="company-admin-accordion__body">
                          {key === 'brand' && (
                            <>
                              <div className="company-admin-field-row company-admin-field-row--3">
                                <label>全称<input type="text" maxLength={120} required value={bundle.company.name} onChange={(event) => updateCompany('name', event.target.value)} /></label>
                                <label>简称<input type="text" maxLength={60} required value={bundle.company.shortName} onChange={(event) => updateCompany('shortName', event.target.value)} /></label>
                                <label>英文名<input type="text" maxLength={80} required value={bundle.company.english} onChange={(event) => updateCompany('english', event.target.value)} /></label>
                              </div>
                              <div className="company-admin-field-row">
                                <label>定位语<input type="text" maxLength={120} required value={bundle.company.tagline} onChange={(event) => updateCompany('tagline', event.target.value)} /></label>
                                <label>愿景<input type="text" maxLength={200} required value={bundle.company.vision} onChange={(event) => updateCompany('vision', event.target.value)} /></label>
                              </div>
                              <label>简介<textarea rows={3} maxLength={2000} required value={bundle.company.summary} onChange={(event) => updateCompany('summary', event.target.value)} /></label>
                            </>
                          )}
                          {key === 'media' && (
                            <div className="company-admin-field-row">
                              <ImageUploadField label="企业配图" value={bundle.company.companyPoster} api={api} disabled={Boolean(busy)} aspect="landscape" resetLabel="恢复默认" resetValue="/company/alliance.png" onChange={(url) => updateCompany('companyPoster', url)} onUploaded={() => notice('配图已上传')} onError={(msg) => notice(msg, true)} />
                              <VideoUploadField label="宣传视频" value={bundle.company.companyVideo} poster={bundle.company.companyPoster} api={api} disabled={Boolean(busy)} onChange={(url) => updateCompany('companyVideo', url)} onUploaded={() => notice('视频已上传')} onError={(msg) => notice(msg, true)} />
                            </div>
                          )}
                          {key === 'contact' && (
                            <>
                              <div className="company-admin-field-row company-admin-field-row--3">
                                <label>地区<input type="text" maxLength={120} required value={bundle.company.location} onChange={(event) => updateCompany('location', event.target.value)} /></label>
                                <label>电话<input type="tel" maxLength={60} value={bundle.company.phone} onChange={(event) => updateCompany('phone', event.target.value)} /></label>
                                <label>邮箱<input type="email" maxLength={254} value={bundle.company.email} onChange={(event) => updateCompany('email', event.target.value)} /></label>
                              </div>
                              <label>办公地址<input type="text" maxLength={240} value={bundle.company.address} onChange={(event) => updateCompany('address', event.target.value)} /></label>
                              <div className="company-admin-field-row company-admin-field-row--3">
                                <label>ICP 备案<input type="text" maxLength={120} value={bundle.company.icp} onChange={(event) => updateCompany('icp', event.target.value)} /></label>
                                <label>公安备案<input type="text" maxLength={120} value={bundle.company.publicSecurityFiling} onChange={(event) => updateCompany('publicSecurityFiling', event.target.value)} /></label>
                                <label>页脚标语<input type="text" maxLength={120} value={bundle.company.footerMotto} onChange={(event) => updateCompany('footerMotto', event.target.value)} /></label>
                              </div>
                              <div className="company-admin-field-row">
                                <ImageUploadField label="微信二维码" value={bundle.company.wechatQr} api={api} disabled={Boolean(busy)} aspect="square" onChange={(url) => updateCompany('wechatQr', url)} onUploaded={() => notice('二维码已上传')} onError={(msg) => notice(msg, true)} />
                                <label>二维码说明<input type="text" maxLength={80} value={bundle.company.wechatLabel} onChange={(event) => updateCompany('wechatLabel', event.target.value)} /></label>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <fieldset disabled={Boolean(busy)} hidden={tab !== 'home'}>
            <div className="company-admin-accordion-list">
              {bundle.heroCopy.map((slide, index) => {
                const open = expandedHero === index;
                return (
                  <div key={index} data-hero-idx={index} className={`company-admin-accordion${open ? ' is-open' : ''}`}>
                    <div className="company-admin-accordion__bar">
                      <button type="button" className="company-admin-accordion__trigger" aria-expanded={open} onClick={() => setExpandedHero(open ? -1 : index)}>
                        <span className="company-admin-compact-code">0{index + 1}</span>
                        <strong>{slide.title || `第 ${index + 1} 屏`}</strong>
                      </button>
                    </div>
                    <div className="company-admin-accordion__collapse" data-open={open} inert={!open} aria-hidden={!open}>
                      <div className="company-admin-accordion__clip">
                        <div className="company-admin-accordion__body">
                          <div className="company-admin-field-row">
                            <label>标题<input type="text" maxLength={120} required={tab === 'home'} value={slide.title} onChange={(event) => updateHero(index, { title: event.target.value })} /></label>
                            <label>眉标<input type="text" maxLength={100} value={slide.eyebrow} onChange={(event) => updateHero(index, { eyebrow: event.target.value })} /></label>
                          </div>
                          <label>描述<textarea rows={2} maxLength={400} value={slide.description} onChange={(event) => updateHero(index, { description: event.target.value })} /></label>
                          <div className="company-admin-field-row">
                            <label>按钮<input type="text" maxLength={40} required={tab === 'home'} value={slide.label} onChange={(event) => updateHero(index, { label: event.target.value })} /></label>
                            <label>链接<input type="text" maxLength={2000} required={tab === 'home'} value={slide.href} onChange={(event) => updateHero(index, { href: event.target.value })} /></label>
                          </div>
                          <div className="company-admin-field-row">
                            <VideoUploadField label="背景视频" value={slide.video || ''} poster={slide.poster || undefined} api={api} disabled={Boolean(busy)} resetLabel="默认" onChange={(url) => updateHero(index, { video: url })} onUploaded={() => notice('视频已上传')} onError={(msg) => notice(msg, true)} />
                            <ImageUploadField label="首帧海报" value={slide.poster || ''} api={api} disabled={Boolean(busy)} aspect="landscape" resetLabel="默认" onChange={(url) => updateHero(index, { poster: url })} onUploaded={() => notice('海报已上传')} onError={(msg) => notice(msg, true)} />
                          </div>
                          <div className="company-admin-field-row">
                            <label>影片名<input type="text" maxLength={80} value={slide.filmTitle || ''} onChange={(event) => updateHero(index, { filmTitle: event.target.value })} /></label>
                            <label>影片英文<input type="text" maxLength={120} value={slide.filmEnglish || ''} onChange={(event) => updateHero(index, { filmEnglish: event.target.value })} /></label>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="company-admin-stats-grid" style={{ marginTop: 28 }}>
              {bundle.statistics.map((stat, index) => (
                <div key={index} className="company-admin-repeater-card">
                  <div className="company-admin-field-row">
                    <label>数值<input type="number" min="0" max="999999" required={tab === 'home'} value={stat.value} onChange={(event) => updateStat(index, { value: parseOrderValue(event.target.value, stat.value) })} /></label>
                    <label>单位<input type="text" maxLength={16} value={stat.unit} onChange={(event) => updateStat(index, { unit: event.target.value })} /></label>
                  </div>
                  <label>指标<input type="text" maxLength={40} required={tab === 'home'} value={stat.label} onChange={(event) => updateStat(index, { label: event.target.value })} /></label>
                </div>
              ))}
            </div>
          </fieldset>

          <fieldset disabled={Boolean(busy)} hidden={tab !== 'services'}>
            <div className="company-admin-accordion-list">
              {bundle.services.map((svc, index) => {
                const open = expandedService === svc.id;
                return (
                  <div key={svc.id} data-service-id={svc.id} className={`company-admin-accordion${open ? ' is-open' : ''}`}>
                    <div className="company-admin-accordion__bar">
                      <button type="button" className="company-admin-accordion__trigger" aria-expanded={open} onClick={() => setExpandedService(open ? '' : svc.id)}>
                        <span className="company-admin-compact-code">0{index + 1}</span>
                        <strong>{svc.title}</strong>
                      </button>
                    </div>
                    <div className="company-admin-accordion__collapse" data-open={open} inert={!open} aria-hidden={!open}>
                      <div className="company-admin-accordion__clip">
                        <div className="company-admin-accordion__body">
                          <div className="company-admin-field-row company-admin-field-row--3">
                            <label>标题<input type="text" maxLength={80} required={tab === 'services'} value={svc.title} onChange={(event) => updateService(index, { title: event.target.value })} /></label>
                            <label>简称<input type="text" maxLength={40} required={tab === 'services'} value={svc.shortTitle} onChange={(event) => updateService(index, { shortTitle: event.target.value })} /></label>
                            <label>英文<input type="text" maxLength={80} value={svc.english} onChange={(event) => updateService(index, { english: event.target.value })} /></label>
                          </div>
                          <DelimitedTextField label="子项（顿号分隔）" maxLength={240} items={svc.items} onChange={(items) => updateService(index, { items })} />
                          <label>简介<textarea rows={2} maxLength={400} required={tab === 'services'} value={svc.description} onChange={(event) => updateService(index, { description: event.target.value })} /></label>
                          <DelimitedTextField label="亮点（每行一条）" multiline rows={3} maxLength={1200} items={svc.details} onChange={(details) => updateService(index, { details })} />
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <fieldset disabled={Boolean(busy)} hidden={tab !== 'platforms'}>
            <div className="company-admin-accordion-list">
              {bundle.platforms.map((platform, index) => {
                const open = expandedPlatform === platform.id;
                const parentTitle = platform.parentId ? bundle.platforms.find((p) => p.id === platform.parentId)?.title : '';
                return (
                  <div key={platform.id} data-platform-id={platform.id} className={`company-admin-accordion${open ? ' is-open' : ''}`}>
                    <div className="company-admin-accordion__bar">
                      <button type="button" className="company-admin-accordion__trigger" aria-expanded={open} onClick={() => setExpandedPlatform(open ? '' : platform.id)}>
                        <span className="company-admin-compact-code">{String(index + 1).padStart(2, '0')}</span>
                        <strong>{platform.title || '新平台'}</strong>
                        <span className={`company-admin-badge company-admin-badge--${platform.href ? 'published' : 'new'}`}>
                          {parentTitle ? `↳ ${parentTitle}` : platform.href ? '已上线' : ''}
                        </span>
                      </button>
                      <div className="company-admin-repeater-tools">
                        <button type="button" className="company-admin-secondary" disabled={index === 0} onClick={() => movePlatform(index, -1)}>↑</button>
                        <button type="button" className="company-admin-secondary" disabled={index === bundle.platforms.length - 1} onClick={() => movePlatform(index, 1)}>↓</button>
                        <button type="button" className="company-admin-danger" onClick={() => removePlatform(index)}>移除</button>
                      </div>
                    </div>
                    <div className="company-admin-accordion__collapse" data-open={open} inert={!open} aria-hidden={!open}>
                      <div className="company-admin-accordion__clip">
                        <div className="company-admin-accordion__body">
                          <div className="company-admin-field-row company-admin-field-row--3">
                            <label>名称<input type="text" maxLength={80} required={tab === 'platforms'} value={platform.title} onChange={(event) => updatePlatform(index, { title: event.target.value })} /></label>
                            <label>简称<input type="text" maxLength={40} required={tab === 'platforms'} value={platform.chapterLabel} onChange={(event) => updatePlatform(index, { chapterLabel: event.target.value })} /></label>
                            <label>归属
                              <select value={platform.parentId || ''} onChange={(event) => updatePlatform(index, { parentId: event.target.value })}>
                                <option value="">一级平台</option>
                                {bundle.platforms.filter((candidate) => candidate.id !== platform.id && !candidate.parentId).map((candidate) => (
                                  <option key={candidate.id} value={candidate.id}>{candidate.title}</option>
                                ))}
                              </select>
                            </label>
                          </div>
                          <div className="company-admin-field-row">
                            <label>访问链接<input type="text" maxLength={2000} value={platform.href || ''} onChange={(event) => updatePlatform(index, { href: event.target.value })} placeholder="https://" /></label>
                            <label>按钮文案<input type="text" maxLength={40} value={platform.entryLabel || ''} onChange={(event) => updatePlatform(index, { entryLabel: event.target.value })} /></label>
                          </div>
                          <DelimitedTextField label="功能标签（顿号分隔）" maxLength={300} items={platform.features} onChange={(features) => updatePlatform(index, { features })} />
                          <label>简介<textarea rows={2} maxLength={400} required={tab === 'platforms'} value={platform.description} onChange={(event) => updatePlatform(index, { description: event.target.value })} /></label>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </fieldset>

          <fieldset disabled={Boolean(busy)} hidden={tab !== 'alliance'}>
            <div className="company-admin-field-row company-admin-field-row--3">
              <label>联盟名称<input type="text" maxLength={80} required={tab === 'alliance'} value={bundle.alliance.name} onChange={(event) => setBundle((curr) => ({ ...curr, alliance: { ...curr.alliance, name: event.target.value } }))} /></label>
              <label>成立时间<input type="text" maxLength={80} value={bundle.alliance.established} onChange={(event) => setBundle((curr) => ({ ...curr, alliance: { ...curr.alliance, established: event.target.value } }))} /></label>
              <label>创始成员<input type="text" maxLength={80} value={bundle.alliance.foundingMembers} onChange={(event) => setBundle((curr) => ({ ...curr, alliance: { ...curr.alliance, foundingMembers: event.target.value } }))} /></label>
            </div>
            <div className="company-admin-field-row">
              <div className="company-admin-stacked-fields">
                <label>简介<textarea rows={2} maxLength={600} required={tab === 'alliance'} value={bundle.alliance.description} onChange={(event) => setBundle((curr) => ({ ...curr, alliance: { ...curr.alliance, description: event.target.value } }))} /></label>
                <DelimitedTextField
                  label="领域（顿号分隔）"
                  maxLength={120}
                  required={tab === 'alliance'}
                  items={bundle.alliance.directions.map((d) => d.title)}
                  onChange={(titles) => {
                    setBundle((curr) => ({
                      ...curr,
                      alliance: {
                        ...curr.alliance,
                        directions: titles.map((title, idx) => ({
                          title,
                          description: curr.alliance.directions[idx]?.description || '',
                        })),
                      },
                    }));
                  }}
                />
              </div>
              <ImageUploadField label="联盟配图" value={bundle.alliance.image} api={api} disabled={Boolean(busy)} aspect="landscape" resetLabel="恢复默认" resetValue="/company/alliance.png" onChange={(url) => setBundle((curr) => ({ ...curr, alliance: { ...curr.alliance, image: url } }))} onUploaded={() => notice('配图已上传')} onError={(msg) => notice(msg, true)} />
            </div>

            <div className="company-admin-repeater-grid" style={{ marginTop: 12 }}>
              {bundle.cooperationChannels.map((ch, index) => (
                <div key={ch.id} className="company-admin-repeater-card">
                  <div className="company-admin-field-row">
                    <label>0{index + 1} 通道<input type="text" maxLength={60} required={tab === 'alliance'} value={ch.title} onChange={(event) => updateChannel(index, { title: event.target.value })} /></label>
                    <DelimitedTextField label="细项" maxLength={200} items={ch.items} onChange={(items) => updateChannel(index, { items })} />
                  </div>
                </div>
              ))}
            </div>
          </fieldset>
        </form>
      )}
    </main>
  );
}
