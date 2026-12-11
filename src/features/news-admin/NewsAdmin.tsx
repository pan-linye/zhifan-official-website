import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { CompanyNewsArticle } from '../company/news';
import { broadcastChannelUpdate, setAdminCsrf } from './admin-utils';
import {
  AdminToast,
  ImageUploadField,
  SlidingSidebarNav,
  SlidingTabs,
  useSaveShortcut,
  VideoUploadField,
  type SlidingTabOption,
} from './AdminWidgets';
import { InquiryInbox } from './InquiryInbox';
import { MilestonesAdmin } from './MilestonesAdmin';
import { PartnerAdmin } from './PartnerAdmin';
import { SiteSettingsAdmin, type BackupScope } from './SiteSettingsAdmin';
import { TeamAdmin } from './TeamAdmin';
import { WorksAdmin } from './WorksAdmin';

type AdminSection = 'works' | 'news' | 'partners' | 'team' | 'milestones' | 'inquiries' | 'site';
type Article = CompanyNewsArticle & { status: 'draft' | 'published'; version: number; updatedAt?: string; deletedAt?: string };
type Session = { authenticated: boolean; setupAllowed: boolean; configured: boolean; passwordManagedByEnv?: boolean; csrf?: string };
type Filter = 'all' | 'published' | 'draft' | 'trash';

const fieldLabels = {
  title: '新闻标题', date: '发布日期', source: '来源', category: '分类', scope: '展示分组', summary: '新闻摘要', body: '新闻正文',
  titleEn: '英文标题', sourceEn: '英文来源', categoryEn: '英文分类', summaryEn: '英文摘要', bodyEn: '英文正文',
  url: '原文链接', cover: '新闻封面', video: '报道视频', format: '报道形式', status: '发布状态',
} as const;
type EditableField = keyof typeof fieldLabels;
type Conflict = { mine: Article; baseline: Article; operation: 'save' | 'delete' | 'restore'; latest?: Article; fields: EditableField[]; choices: Partial<Record<EditableField, 'mine' | 'latest'>>; loadError?: string };

const adminSections: readonly [AdminSection, string][] = [
  ['works', '代表作品'],
  ['news', '新闻动态'],
  ['partners', '合作单位'],
  ['team', '核心团队'],
  ['milestones', '发展历程'],
  ['inquiries', '合作咨询'],
  ['site', '站点设置'],
];

const sectionPublicHref: Record<AdminSection, string> = {
  works: '/products_1/2.html',
  news: '/about.html#company-news',
  partners: '/about.html#company-partners',
  team: '/about.html#company-team',
  milestones: '/about.html#company-history',
  inquiries: '/message.html',
  site: '/',
};

function parseSectionHash(hash: string): { section: AdminSection; mailView: boolean } {
  const key = hash.replace(/^#/, '');
  if (key === 'mail') return { section: 'inquiries', mailView: true };
  return {
    section: adminSections.some(([id]) => id === key) ? (key as AdminSection) : 'works',
    mailView: false,
  };
}

class ApiFailure extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

const fieldValue = (article: Article, field: EditableField) => article[field] || '';
function displayField(article: Article, field: EditableField) {
  const value = fieldValue(article, field);
  if (field === 'scope') return value === 'company' ? '智帆动态' : '产业观察';
  if (field === 'status') return value === 'published' ? '已发布' : '草稿';
  if (field === 'format') return value === 'video' ? '视频报道' : '图文报道';
  return value || '（空）';
}

const blankArticle = (): Article => {
  const now = new Date();
  const date = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return {
    id: '', title: '', date, source: '', category: '媒体报道', scope: 'company', summary: '', body: '',
    titleEn: '', sourceEn: '', categoryEn: '', summaryEn: '', bodyEn: '',
    url: '', cover: '', video: '', status: 'draft', version: 0,
  };
};

const snapshot = (value: Article) => JSON.stringify(value);
function previewHref(value: string) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}

export function NewsAdmin() {
  const initialRoute = parseSectionHash(window.location.hash);
  const [session, setSession] = useState<Session | null>(null);
  const [workspaceAvailable, setWorkspaceAvailable] = useState(false);
  const [articles, setArticles] = useState<Article[]>([]);
  const [editingNews, setEditingNews] = useState(false);
  const [editor, setEditor] = useState<Article>(blankArticle);
  const [saved, setSaved] = useState(() => snapshot(editor));
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);
  const [deleteError, setDeleteError] = useState('');
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const [section, setSection] = useState<AdminSection>(initialRoute.section);
  const [initialMailView, setInitialMailView] = useState(initialRoute.mailView);
  const [newInquiryCount, setNewInquiryCount] = useState(0);
  const [refreshTokens, setRefreshTokens] = useState<Record<BackupScope | 'all', number>>({
    site: 0, works: 0, team: 0, partners: 0, news: 0, all: 0,
  });

  const [worksDirty, setWorksDirty] = useState(false);
  const [worksBusy, setWorksBusy] = useState(false);
  const [partnerDirty, setPartnerDirty] = useState(false);
  const [partnerBusy, setPartnerBusy] = useState(false);
  const [teamDirty, setTeamDirty] = useState(false);
  const [teamBusy, setTeamBusy] = useState(false);
  const [milestonesDirty, setMilestonesDirty] = useState(false);
  const [milestonesBusy, setMilestonesBusy] = useState(false);
  const [siteDirty, setSiteDirty] = useState(false);
  const [siteBusy, setSiteBusy] = useState(false);
  const [inquiryDirty, setInquiryDirty] = useState(false);
  const [inquiryBusy, setInquiryBusy] = useState(false);

  const editorRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const restoreButtonRef = useRef<HTMLButtonElement>(null);
  const conflictRef = useRef<HTMLElement>(null);
  const lock = useRef(false);
  const creationId = useRef(crypto.randomUUID());
  const sessionRef = useRef(session);
  const sessionGeneration = useRef(0);
  sessionRef.current = session;
  setAdminCsrf(session?.csrf);

  const savedArticle: Article = JSON.parse(saved);
  const dirty = editingNews && snapshot(editor) !== saved;
  const conflictBlocked = Boolean(conflict && (!conflict.latest || conflict.latest.deletedAt || conflict.loadError || conflict.fields.some((field) => !conflict.choices[field])));
  const anySubDirty = worksDirty || partnerDirty || teamDirty || milestonesDirty || siteDirty || inquiryDirty;
  const anySubBusy = worksBusy || partnerBusy || teamBusy || milestonesBusy || siteBusy || inquiryBusy;
  const anyDirty = dirty || conflictBlocked || anySubDirty;
  const anyBusy = Boolean(busy) || lock.current || anySubBusy;

  useSaveShortcut(
    Boolean(session?.authenticated) && section === 'news' && editingNews,
    dirty && !busy && !editor.deletedAt && !conflictBlocked,
    () => { void save(savedArticle.status === 'published' ? 'published' : editor.status); },
  );

  async function api(path: string, options: RequestInit = {}) {
    const requestGeneration = sessionGeneration.current;
    const response = await fetch(`/api/news/admin/${path}`, {
      ...options,
      cache: 'no-store',
      credentials: 'same-origin',
      signal: options.signal ?? AbortSignal.timeout(/oss-settings\/sync$/.test(path) ? 300000 : /mail-settings\/|oss-settings\/|\/send-email$/.test(path) ? 45000 : 15000),
      headers: {
        ...(options.body instanceof File ? {} : { 'Content-Type': 'application/json' }),
        ...options.headers,
        ...(sessionRef.current?.csrf ? { 'X-CSRF-Token': sessionRef.current.csrf } : {}),
      },
    }).catch(() => {
      throw new Error(/mail-settings\/test|\/send-email$/.test(path) ? '连接中断，发送结果暂未确认。' : '管理服务连接中断，请刷新重试。');
    });
    let value;
    try { value = await response.json(); } catch { throw new Error('管理服务暂时无法连接。'); }
    if (!response.ok || value.ok !== true) {
      if (response.status === 401 && !/^password$/.test(path) && requestGeneration === sessionGeneration.current) {
        sessionGeneration.current++;
        sessionRef.current = sessionRef.current ? { ...sessionRef.current, authenticated: false, csrf: undefined } : null;
        setSession(sessionRef.current);
        setDeleteTarget(null);
        notice('登录已失效，请重新登录。', true);
      }
      throw new ApiFailure(response.status, value.message || '操作暂未完成，请重试。');
    }
    return value;
  }

  function refreshCsrf(csrf: string) {
    if (!sessionRef.current) return;
    sessionGeneration.current++;
    sessionRef.current = { ...sessionRef.current, csrf };
    setSession(sessionRef.current);
  }

  function bumpRefresh(scope: BackupScope | 'all') {
    setRefreshTokens((curr) => {
      if (scope === 'all') {
        return {
          site: curr.site + 1, works: curr.works + 1, team: curr.team + 1,
          partners: curr.partners + 1, news: curr.news + 1, all: curr.all + 1,
        };
      }
      return { ...curr, [scope]: curr[scope] + 1 };
    });
    if (scope === 'news' || scope === 'all') {
      void loadArticles().catch(() => {});
    }
  }

  function notice(text: string, error = false) { setMessage(text); setFailed(error); }

  async function loadArticles() {
    const value = await api('articles');
    setArticles(value.articles);
    return value.articles as Article[];
  }

  async function loadPendingInquiries() {
    try {
      const value = await api('inquiries?status=new&page=1');
      if (typeof value.newCount === 'number') setNewInquiryCount(value.newCount);
    } catch { /* Non-blocking */ }
  }

  async function loadSession() {
    setLoading(true);
    try {
      const value = await api('session');
      sessionGeneration.current++;
      sessionRef.current = value;
      setSession(value);
      if (value.authenticated) {
        setWorkspaceAvailable(true);
        await Promise.all([loadArticles(), loadPendingInquiries()]);
      }
    } catch (error) {
      notice(error instanceof Error ? error.message : '连接失败，请重试。', true);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { void loadSession(); }, []);

  useEffect(() => {
    const onHash = () => {
      const parsed = parseSectionHash(window.location.hash);
      setSection((curr) => {
        if (curr === parsed.section) {
          if (parsed.mailView) setInitialMailView(true);
          return curr;
        }
        if (anyBusy || (anyDirty && !window.confirm('当前有未保存的修改，确定切换栏目？'))) {
          window.history.replaceState(null, '', `#${curr}`);
          return curr;
        }
        setInitialMailView(parsed.mailView);
        return parsed.section;
      });
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [anyBusy, anyDirty]);

  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => {
      if (anyDirty || anyBusy) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [anyDirty, anyBusy]);

  function selectSection(value: AdminSection) {
    if (value === section || anyBusy) return;
    if (anyDirty && !window.confirm('当前有未保存的修改，确定切换栏目？')) return;
    setInitialMailView(false);
    setSection(value);
    window.history.replaceState(null, '', `#${value}`);
  }

  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (deleteTarget && dialog && !dialog.open) {
      dialog.showModal();
      deleteCancelRef.current?.focus();
    } else if (!deleteTarget && dialog?.open) dialog.close();
  }, [deleteTarget]);

  function applyArticle(article: Article) {
    setConflict(null);
    setEditor(article);
    setSaved(snapshot(article));
    setArticles((current) => [...current.filter((item) => item.id !== article.id), article].sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || '')));
  }

  function openArticle(article: Article) {
    if (lock.current || ((dirty || conflictBlocked) && !window.confirm('当前修改尚未保存，确定离开？'))) return false;
    creationId.current = crypto.randomUUID();
    setConflict(null);
    setEditor({ ...article });
    setSaved(snapshot(article));
    setPreview(false);
    setEditingNews(true);
    notice('');
    requestAnimationFrame(() => {
      if (!article.deletedAt && !article.id) titleRef.current?.focus({ preventScroll: true });
    });
    return true;
  }

  function backToNewsList() {
    if ((dirty || conflictBlocked) && !window.confirm('当前修改尚未保存，确定返回列表？')) return;
    setConflict(null);
    setPreview(false);
    setEditingNews(false);
    const clean = blankArticle();
    setEditor(clean);
    setSaved(snapshot(clean));
  }

  async function recoverConflict(mine: Article, operation: Conflict['operation'], baseline: Article = JSON.parse(saved)) {
    const recovery: Conflict = { mine, baseline, operation, fields: [], choices: {} };
    setConflict(recovery);
    try {
      const current = await loadArticles();
      const latest = current.find((article) => article.id === mine.id);
      if (operation === 'restore' && latest) {
        applyArticle(latest);
        setFilter(latest.deletedAt ? 'trash' : latest.status);
        notice('已同步最新状态。');
      } else if (!latest || latest.deletedAt) {
        setConflict({ ...recovery, latest });
        notice('该新闻已被其他窗口移除，修改已保留。', true);
      } else {
        const merged = { ...latest };
        const fields: EditableField[] = [];
        for (const field of Object.keys(fieldLabels) as EditableField[]) {
          const local = fieldValue(mine, field), original = fieldValue(baseline, field), remote = fieldValue(latest, field);
          if (local === original) continue;
          Object.assign(merged, { [field]: local });
          if (remote !== original && remote !== local) fields.push(field);
        }
        setEditor(merged);
        setSaved(snapshot(latest));
        setPreview(false);
        setConflict(fields.length ? { ...recovery, latest, fields } : null);
        notice(fields.length ? '检测到并发修改，请选择保留版本。' : '已合并最新内容，请保存。', Boolean(fields.length));
      }
    } catch (error) {
      setConflict({ ...recovery, loadError: error instanceof Error ? error.message : '读取失败' });
      notice('最新内容读取失败。', true);
    }
  }

  async function retryConflict() {
    if (lock.current || !conflict) return;
    lock.current = true; setBusy('reload');
    try { await recoverConflict(conflict.mine, conflict.operation, conflict.baseline); }
    finally { lock.current = false; setBusy(''); }
  }

  function chooseConflict(field: EditableField, choice: 'mine' | 'latest') {
    if (lock.current || !conflict?.latest) return;
    const value = fieldValue(conflict[choice]!, field);
    setEditor((current) => ({ ...current, [field]: value }));
    setConflict((current) => current ? { ...current, choices: { ...current.choices, [field]: choice } } : current);
  }

  async function authenticate(event: FormEvent) {
    event.preventDefault();
    if (lock.current) return;
    if (session?.setupAllowed && password !== confirmation) { notice('两次输入的密码不一致。', true); return; }
    lock.current = true; setBusy('login'); notice('');
    try {
      const value = await api(session?.setupAllowed ? 'setup' : 'login', { method: 'POST', body: JSON.stringify({ password }) });
      sessionGeneration.current++;
      sessionRef.current = { ...value, configured: true, setupAllowed: false };
      setSession(sessionRef.current);
      setPassword(''); setConfirmation('');
      setWorkspaceAvailable(true);
      await Promise.all([loadArticles(), loadPendingInquiries()]);
      notice('');
    } catch (error) {
      notice(error instanceof Error ? error.message : '登录失败。', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  async function save(status: Article['status']) {
    if (lock.current || editor.deletedAt || conflictBlocked) return;
    if (preview) { setPreview(false); await new Promise((done) => requestAnimationFrame(done)); }
    if (!editorRef.current?.reportValidity()) return;
    lock.current = true;
    setBusy(status === 'published' ? 'publish' : 'save');
    notice('');
    try {
      const value = await api(`articles${editor.id ? `/${editor.id}` : ''}`, {
        method: editor.id ? 'PUT' : 'POST',
        body: JSON.stringify({ ...editor, status, requestId: creationId.current }),
      });
      applyArticle(value.article);
      if (filter !== 'all') setFilter(status);
      notice(status === 'published' ? '新闻已发布' : '草稿已保存');
      broadcastChannelUpdate('zhifan-news');
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409 && editor.id) await recoverConflict({ ...editor, status }, 'save');
      else notice(error instanceof Error ? error.message : '保存失败。', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  async function deleteArticle() {
    if (lock.current || !deleteTarget) return;
    lock.current = true; setBusy('delete'); setDeleteError('');
    try {
      const value = await api(`articles/${deleteTarget.id}`, { method: 'DELETE', body: JSON.stringify({ version: deleteTarget.version }) });
      applyArticle(value.article);
      setPreview(false);
      setDeleteTarget(null);
      setEditingNews(false);
      notice('已移入回收站');
      broadcastChannelUpdate('zhifan-news');
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409) { setDeleteTarget(null); await recoverConflict(editor, 'delete'); }
      else setDeleteError(error instanceof Error ? error.message : '删除失败。');
    } finally {
      lock.current = false; setBusy('');
    }
  }

  async function restoreArticle() {
    if (lock.current || !editor.id || !editor.deletedAt || conflictBlocked) return;
    lock.current = true; setBusy('restore'); notice('');
    try {
      const value = await api(`articles/${editor.id}/restore`, { method: 'POST', body: JSON.stringify({ version: editor.version }) });
      applyArticle(value.article);
      setPreview(false);
      setFilter('draft');
      notice('已恢复为草稿');
      broadcastChannelUpdate('zhifan-news');
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409) await recoverConflict(editor, 'restore');
      else notice(error instanceof Error ? error.message : '恢复失败。', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  async function logout() {
    if (anyBusy || (anyDirty && !window.confirm('当前修改尚未保存，确定退出？'))) return;
    lock.current = true; setBusy('logout');
    try {
      await api('logout', { method: 'POST', body: '{}' });
      sessionGeneration.current++;
      sessionRef.current = sessionRef.current ? { ...sessionRef.current, authenticated: false, csrf: undefined } : null;
      setSession(sessionRef.current);
      setWorkspaceAvailable(false);
      setEditingNews(false);
      const empty = blankArticle();
      setEditor(empty); setSaved(snapshot(empty)); setArticles([]); setConflict(null); setPreview(false); notice('');
      setWorksDirty(false); setWorksBusy(false);
      setPartnerDirty(false); setPartnerBusy(false);
      setTeamDirty(false); setTeamBusy(false);
      setMilestonesDirty(false); setMilestonesBusy(false);
      setSiteDirty(false); setSiteBusy(false);
      setInquiryDirty(false); setInquiryBusy(false);
    } catch (error) {
      notice(error instanceof Error ? error.message : '退出失败。', true);
    } finally {
      lock.current = false; setBusy('');
    }
  }

  const update = (key: keyof Article, value: string) => setEditor((current) => ({ ...current, [key]: value }));
  const visible = articles.filter((item) => (filter === 'trash' ? Boolean(item.deletedAt) : !item.deletedAt && (filter === 'all' || item.status === filter)) && `${item.title} ${item.source}`.toLowerCase().includes(query.trim().toLowerCase()));
  const loginAlert = message && <div className={`company-admin-notice${failed ? ' company-admin-notice--error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</div>;

  const sectionTabs: SlidingTabOption<AdminSection>[] = useMemo(() => {
    const dirtyMap: Partial<Record<AdminSection, boolean>> = {
      news: dirty || conflictBlocked,
      works: worksDirty,
      partners: partnerDirty,
      team: teamDirty,
      milestones: milestonesDirty,
      site: siteDirty,
      inquiries: inquiryDirty,
    };
    return adminSections.map(([id, label]) => ({
      id,
      label,
      badge: id === 'inquiries' ? newInquiryCount : undefined,
      dirty: dirtyMap[id],
    }));
  }, [dirty, conflictBlocked, worksDirty, partnerDirty, teamDirty, milestonesDirty, siteDirty, inquiryDirty, newInquiryCount]);

  if (loading || !session?.authenticated) {
    return (
      <div className="company-admin">
        <header className="company-admin-login-bar">
          <a href="/" className="company-admin-brand">智帆科技</a>
          <a href="/" target="_blank" rel="noopener noreferrer">官网 ↗</a>
        </header>
        {loading ? (
          <main className="company-admin-login"><div className="company-admin-loading" role="status">正在连接…</div></main>
        ) : (
          <main className="company-admin-login">
            <p className="company-admin-eyebrow">ZHIFAN CMS</p>
            <h1>{session?.setupAllowed ? '设置管理密码' : '登录后台'}</h1>
            {!session ? (
              <>{loginAlert}<button className="company-admin-primary" type="button" onClick={() => { void loadSession(); }}>重新连接</button></>
            ) : !session.configured && !session.setupAllowed ? (
              <p role="status">请先在服务器本机完成初始化。</p>
            ) : (
              <form onSubmit={(event) => { void authenticate(event); }}>
                <label>密码<input name="password" type="password" autoComplete={session.setupAllowed ? 'new-password' : 'current-password'} minLength={6} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} disabled={Boolean(busy)} /></label>
                {session.setupAllowed && <label>确认密码<input name="confirmation" type="password" autoComplete="new-password" minLength={6} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={Boolean(busy)} /></label>}
                {loginAlert}
                <button className="company-admin-primary" type="submit" disabled={Boolean(busy)}>{busy ? '登录中…' : session.setupAllowed ? '进入后台' : '登录'}</button>
              </form>
            )}
          </main>
        )}
      </div>
    );
  }

  return (
    <div className="company-admin company-admin--shell">
      <aside className="company-admin-sidebar">
        <a href="/" className="company-admin-brand">智帆科技</a>
        <SlidingSidebarNav
          items={sectionTabs}
          activeId={section}
          ariaLabel="后台栏目"
          disabled={anyBusy}
          onSelect={selectSection}
        />
        <div className="company-admin-sidebar__foot">
          <a href={sectionPublicHref[section]} target="_blank" rel="noopener noreferrer">查看前台 ↗</a>
          <button type="button" disabled={anyBusy} onClick={() => { void logout(); }}>退出</button>
        </div>
      </aside>

      <div className="company-admin-stage">
        {section === 'news' && <AdminToast message={message} error={failed} onDismiss={() => notice('')} />}

        {workspaceAvailable && (
          <>
            <main className="company-admin-page" hidden={section !== 'news'}>
              {!editingNews ? (
                <>
                  <header className="company-admin-topbar">
                    <div className="company-admin-topbar__title">
                      <h1>新闻动态</h1>
                      <SlidingTabs
                        items={[
                          { id: 'all', label: '全部' },
                          { id: 'published', label: '已发布' },
                          { id: 'draft', label: '草稿' },
                          { id: 'trash', label: '回收站' },
                        ]}
                        activeId={filter}
                        ariaLabel="状态筛选"
                        variant="filter"
                        onSelect={setFilter}
                      />
                    </div>
                    <div className="company-admin-topbar__actions">
                      <input type="search" className="company-admin-search-inline" aria-label="搜索新闻" placeholder="搜索…" value={query} onChange={(event) => setQuery(event.target.value)} />
                      <button type="button" className="company-admin-primary" onClick={() => { openArticle(blankArticle()); }}>＋ 写新闻</button>
                    </div>
                  </header>

                  {visible.length === 0 ? (
                    <p className="company-admin-empty">暂无新闻记录</p>
                  ) : (
                    <ul className="company-admin-ledger">
                      {visible.map((article) => (
                        <li key={article.id}>
                          <button type="button" className="company-admin-ledger__row" onClick={() => openArticle(article)}>
                            <i className={`company-admin-status-dot is-${article.deletedAt ? 'deleted' : article.status}`} aria-hidden="true" />
                            <strong className="company-admin-ledger__main">{article.title}</strong>
                            <span className="company-admin-ledger__sub">{article.source}</span>
                            <time className="company-admin-ledger__date" dateTime={article.date}>{article.date.replaceAll('-', '.')}</time>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : (
                <section aria-label="编辑新闻">
                  <header className="company-admin-topbar">
                    <button type="button" className="company-admin-back" onClick={backToNewsList}>← 新闻动态</button>
                    <div className="company-admin-topbar__actions">
                      {editor.id && !editor.deletedAt && <button type="button" className="company-admin-danger" disabled={Boolean(busy) || conflictBlocked} onClick={() => { setDeleteError(''); setDeleteTarget(editor); }}>删除</button>}
                      {!editor.deletedAt && <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setPreview((curr) => !curr)}>{preview ? '继续编辑' : '预览'}</button>}
                      {editor.deletedAt ? (
                        <button ref={restoreButtonRef} type="button" className="company-admin-primary" disabled={Boolean(busy)} onClick={() => { void restoreArticle(); }}>恢复为草稿</button>
                      ) : (
                        <>
                          <button type="button" className="company-admin-secondary" disabled={Boolean(busy) || conflictBlocked} onClick={() => { void save('draft'); }}>
                            {savedArticle.status === 'published' ? '撤回草稿' : '存草稿'}
                          </button>
                          <button type="button" className="company-admin-primary" disabled={Boolean(busy) || conflictBlocked || (Boolean(editor.id) && savedArticle.status === 'published' && !dirty)} onClick={() => { void save('published'); }}>
                            {savedArticle.status === 'published' ? '更新' : '发布'}
                          </button>
                        </>
                      )}
                    </div>
                  </header>

                  {conflict && (
                    <section ref={conflictRef} className="company-admin-conflict" tabIndex={-1}>
                      <h3>版本冲突</h3>
                      {conflict.loadError ? (
                        <button type="button" className="company-admin-secondary" onClick={() => { void retryConflict(); }}>重新读取</button>
                      ) : conflict.latest ? (
                        conflict.fields.map((field) => (
                          <fieldset key={field}><legend>{fieldLabels[field]}</legend><div className="company-admin-conflict-options">{(['mine', 'latest'] as const).map((choice) => <label key={choice}><span><input type="radio" name={`conflict-${field}`} checked={conflict.choices[field] === choice} onChange={() => chooseConflict(field, choice)} />{choice === 'mine' ? '当前修改' : '最新版本'}</span><p>{displayField(conflict[choice]!, field)}</p></label>)}</div></fieldset>
                        ))
                      ) : null}
                    </section>
                  )}

                  <form ref={editorRef} className="company-admin-doc-layout" onSubmit={(event) => { event.preventDefault(); void save(editor.status); }}>
                    <fieldset className="company-admin-doc-main" disabled={Boolean(busy) || Boolean(editor.deletedAt) || conflictBlocked} hidden={preview || Boolean(editor.deletedAt)}>
                      <input ref={titleRef} className="company-admin-doc-title" name="title" required maxLength={180} value={editor.title} onChange={(event) => update('title', event.target.value)} placeholder="输入新闻标题…" />
                      <textarea className="company-admin-doc-summary" name="summary" rows={2} maxLength={800} value={editor.summary} onChange={(event) => update('summary', event.target.value)} placeholder="一句话导语摘要（选填）…" />
                      <textarea className="company-admin-doc-body" name="body" rows={14} maxLength={12000} value={editor.body || ''} onChange={(event) => update('body', event.target.value)} placeholder="输入正文内容（空行分段，## 小标题）…" />
                      <details className="company-admin-en-fold" key={editor.id || 'new'} open={Boolean(editor.titleEn || editor.summaryEn || editor.bodyEn)}>
                        <summary>英文版（选填）{Boolean(editor.titleEn || editor.bodyEn) && <span className="company-admin-en-fold__tag">已填写</span>}</summary>
                        <div className="company-admin-en-fold__fields">
                          <label>英文标题<input name="titleEn" maxLength={240} value={editor.titleEn || ''} onChange={(event) => update('titleEn', event.target.value)} placeholder="English headline…" /></label>
                          <div className="company-admin-field-row">
                            <label>英文来源<input name="sourceEn" maxLength={100} value={editor.sourceEn || ''} onChange={(event) => update('sourceEn', event.target.value)} placeholder="e.g. Hainan Daily" /></label>
                            <label>英文分类<input name="categoryEn" maxLength={60} value={editor.categoryEn || ''} onChange={(event) => update('categoryEn', event.target.value)} placeholder="e.g. Media Coverage" /></label>
                          </div>
                          <label>英文摘要<textarea name="summaryEn" rows={2} maxLength={1000} value={editor.summaryEn || ''} onChange={(event) => update('summaryEn', event.target.value)} placeholder="English summary (optional)…" /></label>
                          <label>英文正文<textarea name="bodyEn" rows={8} maxLength={16000} value={editor.bodyEn || ''} onChange={(event) => update('bodyEn', event.target.value)} placeholder="English article body (separate paragraphs with blank lines)…" /></label>
                        </div>
                      </details>
                    </fieldset>

                    <fieldset className="company-admin-doc-meta" disabled={Boolean(busy) || Boolean(editor.deletedAt) || conflictBlocked} hidden={preview || Boolean(editor.deletedAt)}>
                      <label>日期<input name="date" type="date" required value={editor.date} onChange={(event) => update('date', event.target.value)} /></label>
                      <div className="company-admin-field-row">
                        <label>分组<select name="scope" value={editor.scope} onChange={(event) => update('scope', event.target.value)}><option value="company">智帆动态</option><option value="industry">产业观察</option></select></label>
                        <label>形式<select name="format" value={editor.format === 'video' ? 'video' : 'article'} onChange={(event) => update('format', event.target.value === 'video' ? 'video' : '')}><option value="article">图文</option><option value="video">视频</option></select></label>
                      </div>
                      <div className="company-admin-field-row">
                        <label>来源<input name="source" required maxLength={80} value={editor.source} onChange={(event) => update('source', event.target.value)} /></label>
                        <label>分类<input name="category" required maxLength={40} value={editor.category} onChange={(event) => update('category', event.target.value)} /></label>
                      </div>
                      <label>原文链接<input name="url" type="url" required={!editor.video && !editor.body} maxLength={2000} value={editor.url} onChange={(event) => update('url', event.target.value)} placeholder="https://" /></label>
                      <ImageUploadField label="封面" value={editor.cover || ''} api={api} disabled={Boolean(busy)} aspect="landscape" onChange={(url) => update('cover', url)} onUploaded={() => notice('封面已上传')} onError={(msg) => notice(msg, true)} />
                      {(editor.format === 'video' || Boolean(editor.video)) && (
                        <VideoUploadField label="视频" value={editor.video || ''} poster={editor.cover || undefined} api={api} disabled={Boolean(busy)} onChange={(url) => setEditor((curr) => ({ ...curr, video: url, ...(url ? { format: 'video' } : {}) }))} onUploaded={() => notice('视频已上传')} onError={(msg) => notice(msg, true)} />
                      )}
                    </fieldset>

                    {(preview || editor.deletedAt) && (
                      <article className="company-admin-preview">
                        <p className="company-admin-eyebrow">{editor.scope === 'company' ? '智帆动态' : '产业观察'} · {editor.date.replaceAll('-', '.')}</p>
                        {editor.video ? <video className="company-admin-preview-video" src={editor.video} poster={editor.cover || undefined} controls playsInline preload="metadata" /> : editor.cover && <img src={editor.cover} alt="" />}
                        <h3>{editor.title || '未命名标题'}</h3>
                        <p>{editor.summary}</p>
                        {editor.body?.split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => paragraph.startsWith('## ') ? <h4 key={index}>{paragraph.slice(3)}</h4> : <p key={index}>{paragraph}</p>)}
                        {previewHref(editor.url) && <a href={previewHref(editor.url)} target="_blank" rel="noopener noreferrer">原文 ↗</a>}
                      </article>
                    )}
                  </form>
                </section>
              )}
            </main>

            <WorksAdmin api={api} active={section === 'works'} authenticated={Boolean(session?.authenticated)} refreshToken={refreshTokens.works} onDirtyChange={setWorksDirty} onBusyChange={setWorksBusy} />
            <PartnerAdmin api={api} active={section === 'partners'} authenticated={Boolean(session?.authenticated)} refreshToken={refreshTokens.partners} onDirtyChange={setPartnerDirty} onBusyChange={setPartnerBusy} />
            <TeamAdmin api={api} active={section === 'team'} authenticated={Boolean(session?.authenticated)} refreshToken={refreshTokens.team + refreshTokens.site} onDirtyChange={setTeamDirty} onBusyChange={setTeamBusy} onSiteSaved={() => bumpRefresh('site')} />
            <MilestonesAdmin api={api} active={section === 'milestones'} authenticated={Boolean(session?.authenticated)} refreshToken={refreshTokens.site} onDirtyChange={setMilestonesDirty} onBusyChange={setMilestonesBusy} onSiteSaved={() => bumpRefresh('site')} />
            <InquiryInbox api={api} authenticated={Boolean(session?.authenticated)} active={section === 'inquiries'} initialMailOpen={initialMailView} onDirtyChange={setInquiryDirty} onBusyChange={setInquiryBusy} onNewCountChange={setNewInquiryCount} />
            <SiteSettingsAdmin api={api} active={section === 'site'} authenticated={Boolean(session?.authenticated)} refreshToken={refreshTokens.site} passwordManagedByEnv={session?.passwordManagedByEnv} onSessionRefresh={refreshCsrf} onDataRestored={bumpRefresh} onDirtyChange={setSiteDirty} onBusyChange={setSiteBusy} />
          </>
        )}
      </div>

      <dialog ref={deleteDialogRef} className="company-admin-delete-dialog" aria-labelledby="news-delete-title" onCancel={(event) => { if (lock.current) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => setDeleteTarget(null)}>
        <h2 id="news-delete-title">删除新闻？</h2>
        <p className="company-admin-delete-title">{deleteTarget?.title}</p>
        {deleteError && <div className="company-admin-notice company-admin-notice--error" role="alert">{deleteError}</div>}
        <div className="company-admin-delete-actions">
          <button ref={deleteCancelRef} type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setDeleteTarget(null)}>取消</button>
          <button type="button" className="company-admin-delete-confirm" disabled={Boolean(busy)} onClick={() => { void deleteArticle(); }}>删除</button>
        </div>
      </dialog>
    </div>
  );
}
