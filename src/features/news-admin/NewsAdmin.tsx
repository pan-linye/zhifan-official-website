import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { CompanyNewsArticle } from '../company/news';
import { InquiryInbox } from './InquiryInbox';
import { MailSettings } from './MailSettings';

type Article = CompanyNewsArticle & { status: 'draft' | 'published'; version: number; updatedAt?: string; deletedAt?: string };
type Session = { authenticated: boolean; setupAllowed: boolean; configured: boolean; csrf?: string };
type Filter = 'all' | 'published' | 'draft' | 'trash';
const fieldLabels = { title: '新闻标题', date: '发布日期', source: '来源', category: '分类', scope: '展示分组', summary: '新闻摘要', body: '新闻正文', url: '原文链接', cover: '新闻封面', format: '报道形式', status: '发布状态' } as const;
type EditableField = keyof typeof fieldLabels;
type Conflict = { mine: Article; baseline: Article; operation: 'save' | 'delete' | 'restore'; latest?: Article; fields: EditableField[]; choices: Partial<Record<EditableField, 'mine' | 'latest'>>; loadError?: string };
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
  return { id: '', title: '', date, source: '', category: '媒体报道', scope: 'company', summary: '', body: '', url: '', cover: '', status: 'draft', version: 0 };
};
const snapshot = (value: Article) => JSON.stringify(value);
function previewHref(value: string) {
  try { const url = new URL(value); return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined; } catch { return undefined; }
}
function broadcastNewsChange() {
  if (typeof BroadcastChannel !== 'function') return;
  const channel = new BroadcastChannel('zhifan-news');
  channel.postMessage('updated'); channel.close();
}

export function NewsAdmin() {
  const [session, setSession] = useState<Session | null>(null);
  const [workspaceAvailable, setWorkspaceAvailable] = useState(false);
  const [articles, setArticles] = useState<Article[]>([]);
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
  const [section, setSection] = useState<'news' | 'inquiries' | 'mail'>(() => window.location.hash === '#mail' ? 'mail' : window.location.hash === '#inquiries' ? 'inquiries' : 'news');
  const [inquiryDirty, setInquiryDirty] = useState(false);
  const [inquiryBusy, setInquiryBusy] = useState(false);
  const [mailDirty, setMailDirty] = useState(false);
  const [mailBusy, setMailBusy] = useState(false);
  const editorRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const restoreButtonRef = useRef<HTMLButtonElement>(null);
  const conflictRef = useRef<HTMLElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  const lock = useRef(false);
  const creationId = useRef(crypto.randomUUID());
  const sessionRef = useRef(session);
  const sessionGeneration = useRef(0);
  sessionRef.current = session;
  const savedArticle: Article = JSON.parse(saved);
  const dirty = snapshot(editor) !== saved;
  const conflictBlocked = Boolean(conflict && (!conflict.latest || conflict.latest.deletedAt || conflict.loadError || conflict.fields.some((field) => !conflict.choices[field])));

  async function api(path: string, options: RequestInit = {}) {
    const requestGeneration = sessionGeneration.current;
    const response = await fetch(`/api/news/admin/${path}`, {
      ...options, cache: 'no-store', credentials: 'same-origin', signal: options.signal ?? AbortSignal.timeout(/mail-settings\/|\/send-email$/.test(path) ? 45000 : 15000),
      headers: { ...(options.body instanceof File ? {} : { 'Content-Type': 'application/json' }), ...options.headers, ...(sessionRef.current?.csrf ? { 'X-CSRF-Token': sessionRef.current.csrf } : {}) },
    }).catch(() => { throw new Error(/mail-settings\/test|\/send-email$/.test(path) ? '连接中断，发送结果暂未确认。请先核对邮箱与后台状态。' : '管理服务连接中断，请重新载入页面核对操作结果。'); });
    let value;
    try { value = await response.json(); } catch { throw new Error('管理服务暂时无法连接，请稍后重试。'); }
    if (!response.ok || value.ok !== true) {
      if (response.status === 401 && requestGeneration === sessionGeneration.current) {
        sessionGeneration.current++;
        sessionRef.current = sessionRef.current ? { ...sessionRef.current, authenticated: false, csrf: undefined } : null;
        setSession(sessionRef.current);
        setDeleteTarget(null);
        notice('登录已失效，请重新登录。未保存的内容已保留，邮箱授权码需要重新填写。', true);
      }
      throw new ApiFailure(response.status, value.message || '操作暂未完成，请重试。');
    }
    return value;
  }
  function notice(text: string, error = false) { setMessage(text); setFailed(error); }
  async function loadArticles() {
    const value = await api('articles');
    setArticles(value.articles);
    return value.articles as Article[];
  }
  async function loadSession() {
    setLoading(true);
    try {
      const value = await api('session');
      sessionGeneration.current++;
      sessionRef.current = value;
      setSession(value);
      if (value.authenticated) { setWorkspaceAvailable(true); await loadArticles(); }
    } catch (error) { notice(error instanceof Error ? error.message : '连接失败，请重试。', true); }
    finally { setLoading(false); }
  }
  useEffect(() => { void loadSession(); }, []);
  useEffect(() => {
    const leave = (event: BeforeUnloadEvent) => { if (dirty || conflictBlocked || inquiryDirty || mailDirty || lock.current || inquiryBusy || mailBusy) { event.preventDefault(); event.returnValue = ''; } };
    window.addEventListener('beforeunload', leave);
    return () => window.removeEventListener('beforeunload', leave);
  }, [dirty, conflictBlocked, inquiryDirty, inquiryBusy, mailDirty, mailBusy]);
  function selectSection(value: 'news' | 'inquiries' | 'mail') {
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
    setEditor(article); setSaved(snapshot(article));
    setArticles((current) => [...current.filter((item) => item.id !== article.id), article].sort((a, b) => b.date.localeCompare(a.date) || (b.updatedAt || '').localeCompare(a.updatedAt || '')));
  }

  function openArticle(article: Article) {
    if (lock.current || ((dirty || conflictBlocked) && !window.confirm('当前修改尚未保存，确定离开这篇新闻？'))) return false;
    creationId.current = crypto.randomUUID();
    setConflict(null);
    setEditor({ ...article }); setSaved(snapshot(article)); setPreview(false); notice('');
    requestAnimationFrame(() => { if (!article.deletedAt) titleRef.current?.focus({ preventScroll: true }); editorRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' }); });
    return true;
  }
  function revealRecovery() {
    requestAnimationFrame(() => {
      const target = conflictRef.current || noticeRef.current;
      if (conflictRef.current) conflictRef.current.focus({ preventScroll: true });
      target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
    });
  }
  async function recoverConflict(mine: Article, operation: Conflict['operation'], baseline: Article = JSON.parse(saved)) {
    const recovery: Conflict = { mine, baseline, operation, fields: [], choices: {} };
    setConflict(recovery);
    try {
      const current = await loadArticles();
      const latest = current.find((article) => article.id === mine.id);
      if (operation === 'restore' && latest) {
        applyArticle(latest); setFilter(latest.deletedAt ? 'trash' : latest.status);
        notice(latest.deletedAt ? '新闻状态已更新，请核对后再次恢复。' : '这篇新闻已由其他窗口恢复，已显示最新内容。');
        requestAnimationFrame(() => (latest.deletedAt ? restoreButtonRef.current : titleRef.current)?.focus({ preventScroll: true }));
      } else if (!latest || latest.deletedAt) {
        // Keep the local draft separate from the deleted/missing server record.
        setConflict({ ...recovery, latest });
        notice(latest ? '这篇新闻已被其他窗口删除，你的修改已保留。' : '这篇新闻已不在当前列表中，你的修改已保留。', true);
      } else {
        const merged = { ...latest };
        const fields: EditableField[] = [];
        for (const field of Object.keys(fieldLabels) as EditableField[]) {
          const local = fieldValue(mine, field), original = fieldValue(baseline, field), remote = fieldValue(latest, field);
          if (local === original) continue;
          Object.assign(merged, { [field]: local });
          if (remote !== original && remote !== local) fields.push(field);
        }
        setEditor(merged); setSaved(snapshot(latest)); setPreview(false);
        setConflict(fields.length ? { ...recovery, latest, fields } : null);
        notice(fields.length ? '其他窗口也修改了以下内容，请选择要保留的版本。其余修改已合并。' : operation === 'delete' ? '新闻已更新，尚未删除。已合并最新内容，请核对后再次删除。' : '已合并最新内容，你的修改尚未保存。请检查后再次保存。', Boolean(fields.length));
      }
    } catch (error) {
      const text = error instanceof Error ? error.message : '最新内容暂时无法读取。';
      setConflict({ ...recovery, loadError: text });
      notice('最新内容暂时无法读取，你的修改已保留。', true);
    }
    revealRecovery();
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
  function keepAsNewDraft() {
    if (lock.current || !conflict) return;
    const { deletedAt: _deleted, updatedAt: _updated, ...retained } = conflict.mine;
    const draft = { ...retained, id: '', version: 0, status: 'draft' as const };
    creationId.current = crypto.randomUUID();
    setEditor(draft); setSaved(snapshot(blankArticle())); setConflict(null); setPreview(false); setFilter('all'); setQuery('');
    notice('你的修改已保留为新草稿，点击“保存草稿”后才会写入。');
    requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
  }
  function useLatestArticle() {
    if (lock.current || !conflict?.latest || !window.confirm('采用最新版本后，将放弃这篇新闻当前未保存的修改，确定继续？')) return;
    const latest = conflict.latest;
    applyArticle(latest); setPreview(false); setFilter(latest.deletedAt ? 'trash' : latest.status);
    notice('已显示最新版本。');
    requestAnimationFrame(() => (latest.deletedAt ? restoreButtonRef.current : titleRef.current)?.focus({ preventScroll: true }));
  }
  async function refreshArticles() {
    if (lock.current) return;
    lock.current = true; setBusy('reload');
    try { await loadArticles(); notice('新闻列表已更新，当前编辑内容已保留。'); }
    catch (error) { notice(error instanceof Error ? error.message : '列表暂时无法更新。', true); }
    finally { lock.current = false; setBusy(''); }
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
      setSession(sessionRef.current); setPassword(''); setConfirmation('');
      setWorkspaceAvailable(true);
      await loadArticles(); notice('');
    } catch (error) { notice(error instanceof Error ? error.message : '登录失败。', true); }
    finally { lock.current = false; setBusy(''); }
  }
  async function save(status: Article['status']) {
    if (lock.current || editor.deletedAt || conflictBlocked) return;
    if (preview) { setPreview(false); await new Promise((done) => requestAnimationFrame(done)); }
    if (!editorRef.current?.reportValidity()) return;
    lock.current = true; setBusy(status === 'published' ? 'publish' : 'save'); notice('');
    try {
      const value = await api(`articles${editor.id ? `/${editor.id}` : ''}`, { method: editor.id ? 'PUT' : 'POST', body: JSON.stringify({ ...editor, status, requestId: creationId.current }) });
      applyArticle(value.article);
      if (filter !== 'all') setFilter(status);
      notice(status === 'published' ? '已发布，官网新闻已更新。' : savedArticle.status === 'published' ? '已撤回为草稿，官网已停止展示。' : '草稿已保存。');
      broadcastNewsChange();
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409 && editor.id) await recoverConflict({ ...editor, status }, 'save');
      else notice(error instanceof Error ? error.message : '保存失败，填写内容已保留。', true);
    }
    finally { lock.current = false; setBusy(''); }
  }
  function askDelete() {
    if (lock.current || !editor.id || editor.deletedAt || conflictBlocked) return;
    setDeleteError('');
    // A refreshed list must not silently grant deletion of a version the editor has not reviewed.
    setDeleteTarget(editor);
  }
  async function deleteArticle() {
    if (lock.current || !deleteTarget) return;
    lock.current = true; setBusy('delete'); setDeleteError('');
    try {
      const value = await api(`articles/${deleteTarget.id}`, { method: 'DELETE', body: JSON.stringify({ version: deleteTarget.version }) });
      applyArticle(value.article); setPreview(false); setFilter('trash');
      setDeleteTarget(null);
      notice('已移入回收站，官网已停止展示。可以恢复为草稿。');
      broadcastNewsChange();
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409) { setDeleteTarget(null); await recoverConflict(editor, 'delete'); }
      else setDeleteError(error instanceof Error ? error.message : '删除失败，新闻仍保留，请重试。');
    }
    finally { lock.current = false; setBusy(''); }
  }
  async function restoreArticle() {
    if (lock.current || !editor.id || !editor.deletedAt || conflictBlocked) return;
    lock.current = true; setBusy('restore'); notice('');
    try {
      const value = await api(`articles/${editor.id}/restore`, { method: 'POST', body: JSON.stringify({ version: editor.version }) });
      applyArticle(value.article); setPreview(false); setFilter('draft');
      notice('已恢复为草稿，发布后才会在官网展示。');
      broadcastNewsChange();
      requestAnimationFrame(() => titleRef.current?.focus({ preventScroll: true }));
    } catch (error) {
      if (error instanceof ApiFailure && error.status === 409) await recoverConflict(editor, 'restore');
      else notice(error instanceof Error ? error.message : '恢复失败，请重试。', true);
    }
    finally { lock.current = false; setBusy(''); }
  }
  async function upload(file: File | undefined) {
    if (!file || lock.current || editor.deletedAt || conflictBlocked) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) { notice('请上传 5 MB 以内的 JPG、PNG 或 WebP 图片。', true); return; }
    lock.current = true; setBusy('upload'); notice('');
    try {
      const decoded = await createImageBitmap(file);
      decoded.close();
      const value = await api('upload', { method: 'POST', headers: { 'Content-Type': file.type }, body: file });
      setEditor((current) => ({ ...current, cover: value.url })); notice('封面已上传，保存或发布后生效。');
    } catch (error) { notice(error instanceof Error ? error.message : '封面上传失败。', true); }
    finally { lock.current = false; setBusy(''); }
  }
  async function logout() {
    if (lock.current || inquiryBusy || mailBusy || ((dirty || conflictBlocked || inquiryDirty || mailDirty) && !window.confirm('当前修改尚未保存，确定退出？'))) return;
    lock.current = true; setBusy('logout');
    try {
      await api('logout', { method: 'POST', body: '{}' });
      sessionGeneration.current++;
      sessionRef.current = sessionRef.current ? { ...sessionRef.current, authenticated: false, csrf: undefined } : null;
      setSession(sessionRef.current);
      setWorkspaceAvailable(false);
      creationId.current = crypto.randomUUID();
      const empty = blankArticle(); setEditor(empty); setSaved(snapshot(empty)); setArticles([]); setConflict(null); setPreview(false); notice('已退出登录。');
      setInquiryDirty(false); setInquiryBusy(false);
      setMailDirty(false); setMailBusy(false);
    } catch (error) { notice(error instanceof Error ? error.message : '退出失败。', true); }
    finally { lock.current = false; setBusy(''); }
  }
  const update = (key: keyof Article, value: string) => setEditor((current) => ({ ...current, [key]: value }));
  const visible = articles.filter((item) => (filter === 'trash' ? Boolean(item.deletedAt) : !item.deletedAt && (filter === 'all' || item.status === filter)) && `${item.title} ${item.source}`.toLowerCase().includes(query.trim().toLowerCase()));
  const alert = message && <div className={`company-admin-notice${failed ? ' company-admin-notice--error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</div>;

  return <div className="company-admin">
    <header className="company-admin-header"><a href="/" className="company-admin-brand">智帆科技<span>网站管理</span></a><nav aria-label="后台导航"><a href="/news.html" target="_blank" rel="noopener noreferrer">查看官网 ↗</a>{session?.authenticated && <button type="button" disabled={Boolean(busy) || inquiryBusy || mailBusy} onClick={() => { void logout(); }}>退出</button>}</nav></header>
    {loading ? <main className="company-admin-login"><div className="company-admin-loading" role="status">正在连接管理服务…</div></main>
      : !session?.authenticated ? <main className="company-admin-login"><p className="company-admin-eyebrow">ZHIFAN / ADMIN</p><h1>{session?.setupAllowed ? '设置管理密码' : '欢迎回来'}</h1><p>{session?.setupAllowed ? '创建一个仅由你保管的密码。' : '登录后管理新闻与合作需求。'}</p>
        {!session ? <>{alert}<button className="company-admin-primary" type="button" onClick={() => { void loadSession(); }}>重新连接</button></> : !session.configured && !session.setupAllowed ? <p role="status">请先在服务器本机设置管理密码，再通过此地址登录。</p> : <form onSubmit={(event) => { void authenticate(event); }}>
          <label>管理密码<input name="password" type="password" autoComplete={session.setupAllowed ? 'new-password' : 'current-password'} minLength={6} maxLength={128} required value={password} onChange={(event) => setPassword(event.target.value)} disabled={Boolean(busy)} /></label>
          {session.setupAllowed && <label>再次输入<input name="confirmation" type="password" autoComplete="new-password" minLength={6} maxLength={128} required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} disabled={Boolean(busy)} /></label>}
          {alert}<button className="company-admin-primary" type="submit" disabled={Boolean(busy)}>{busy ? <><span className="company-admin-spinner" />正在登录</> : session.setupAllowed ? '设置并进入' : '登录'}</button>
        </form>}
      </main> : null}
    {workspaceAvailable && <div hidden={loading || !session?.authenticated}><nav className="company-admin-sections" aria-label="管理内容">{([['news', '新闻管理'], ['inquiries', '合作需求'], ['mail', '邮件通知']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={section === value} onClick={() => selectSection(value)}>{label}</button>)}</nav><main className="company-admin-workspace" hidden={section !== 'news'}>
        <aside className="company-admin-library"><div className="company-admin-library-heading"><h1>新闻<span>{articles.filter((article) => !article.deletedAt).length}</span></h1><div className="company-admin-library-actions"><button type="button" className="company-admin-refresh" disabled={Boolean(busy)} onClick={() => { void refreshArticles(); }} aria-label="刷新新闻列表">刷新</button><button type="button" className="company-admin-primary" disabled={Boolean(busy)} onClick={() => { if (openArticle(blankArticle())) { setFilter('all'); setQuery(''); } }}>＋ 新建</button></div></div>
          <input type="search" name="search" className="company-admin-search" aria-label="搜索新闻" placeholder="搜索标题或来源" value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="company-admin-filters" aria-label="新闻状态">{([['all', '全部'], ['published', '已发布'], ['draft', '草稿'], ['trash', '回收站']] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={filter === value} disabled={Boolean(busy)} onClick={() => setFilter(value)}>{label}</button>)}</div>
          <ul className="company-admin-articles">{visible.map((article) => <li key={article.id}><button type="button" aria-current={editor.id === article.id ? 'true' : undefined} onClick={() => openArticle(article)} disabled={Boolean(busy)}><span className="company-admin-article-meta"><time dateTime={article.date}>{article.date.replaceAll('-', '.')}</time><span className={`company-admin-badge company-admin-badge--${article.deletedAt ? 'deleted' : article.status}`}>{article.deletedAt ? '已删除' : article.status === 'published' ? '已发布' : '草稿'}</span></span><strong>{article.title}</strong><span className="company-admin-article-source">{article.source}</span></button></li>)}</ul>
          {visible.length === 0 && <p className="company-admin-empty">{query ? '没有找到匹配的新闻。' : filter === 'trash' ? '回收站为空。' : '这里还没有新闻。'}</p>}
        </aside>
        <section className="company-admin-editor-area" aria-label="新闻编辑"><div className="company-admin-editor-heading"><div><p className="company-admin-eyebrow">{editor.deletedAt ? 'TRASH' : editor.id ? 'EDIT ARTICLE' : 'NEW ARTICLE'}</p><h2>{editor.deletedAt ? '已删除的新闻' : editor.id ? '编辑新闻' : '新建新闻'}{dirty && <span className="company-admin-unsaved">未保存</span>}</h2></div>{!editor.deletedAt && <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setPreview((current) => !current)} aria-pressed={preview}>{preview ? '返回编辑' : '预览'}</button>}</div>
          <div ref={noticeRef}>{alert}</div>
          {conflict && <section ref={conflictRef} className="company-admin-conflict" tabIndex={-1} aria-labelledby="news-conflict-title">
            <h3 id="news-conflict-title">{conflict.loadError ? '重新获取最新内容' : !conflict.latest || conflict.latest.deletedAt ? '保留你的修改' : '处理编辑冲突'}</h3>
            {conflict.loadError ? <><p>{conflict.loadError}</p><button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void retryConflict(); }}>重新获取最新内容</button></>
              : !conflict.latest || conflict.latest.deletedAt ? <><p>{busy ? '正在读取最新内容…' : conflict.latest ? '这篇新闻已在回收站。可以将当前修改另存为新草稿，或查看回收站中的版本。' : '没有找到这篇新闻。可以将当前修改另存为新草稿。'}</p><div className="company-admin-conflict-actions"><button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={keepAsNewDraft}>另存为新草稿</button>{conflict.latest && <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={useLatestArticle}>查看回收站版本</button>}</div></>
              : <>{conflict.fields.map((field) => <fieldset key={field} disabled={Boolean(busy)}><legend>{fieldLabels[field]}</legend><div className="company-admin-conflict-options">{(['mine', 'latest'] as const).map((choice) => <label key={choice}><span><input type="radio" name={`conflict-${field}`} aria-label={`${fieldLabels[field]}：${choice === 'mine' ? '我的修改' : '最新内容'}`} checked={conflict.choices[field] === choice} onChange={() => chooseConflict(field, choice)} />{choice === 'mine' ? '我的修改' : '最新内容'}</span><p>{displayField(conflict[choice]!, field)}</p></label>)}</div></fieldset>)}<p className="company-admin-conflict-progress" role="status">{conflictBlocked ? '请选择每一项要保留的内容。' : dirty ? '冲突已处理，请检查下方内容后保存。' : '已采用最新内容，无需再次保存。'}</p></>}
          </section>}
          <form ref={editorRef} className="company-admin-editor" onSubmit={(event) => { event.preventDefault(); void save(editor.status); }}>
            <fieldset disabled={Boolean(busy) || Boolean(editor.deletedAt) || conflictBlocked} hidden={preview || Boolean(editor.deletedAt)}>
              <label>新闻标题<input ref={titleRef} name="title" required maxLength={180} value={editor.title} onChange={(event) => update('title', event.target.value)} placeholder="填写新闻标题" /></label>
              <div className="company-admin-field-row"><label>发布日期<input name="date" type="date" required value={editor.date} onChange={(event) => update('date', event.target.value)} /></label><label>展示分组<select name="scope" value={editor.scope} onChange={(event) => update('scope', event.target.value)}><option value="company">智帆动态</option><option value="industry">产业观察</option></select></label></div>
              <div className="company-admin-field-row"><label>来源<input name="source" required maxLength={80} value={editor.source} onChange={(event) => update('source', event.target.value)} placeholder="如：海南日报" /></label><label>分类<input name="category" required maxLength={40} value={editor.category} onChange={(event) => update('category', event.target.value)} placeholder="如：媒体报道" /></label></div>
              <label>原文链接<input name="url" type="url" required maxLength={2000} value={editor.url} onChange={(event) => update('url', event.target.value)} placeholder="https://" /></label>
              <label>新闻摘要<textarea name="summary" rows={4} maxLength={800} value={editor.summary} onChange={(event) => update('summary', event.target.value)} placeholder="简要介绍报道内容" /></label>
              <label>新闻正文<textarea name="body" rows={12} maxLength={12000} value={editor.body || ''} onChange={(event) => update('body', event.target.value)} placeholder="空行分段；小标题可单独写成 ## 标题" /></label>
              <div className="company-admin-cover-heading"><span>新闻封面 <small>选填</small></span><label className="company-admin-upload">{busy === 'upload' ? '正在上传…' : '上传图片'}<input name="coverFile" type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { void upload(event.target.files?.[0]); event.target.value = ''; }} /></label></div>
              {editor.cover && <div className="company-admin-cover-preview"><img src={editor.cover} alt="新闻封面预览" /><button type="button" onClick={() => update('cover', '')}>移除封面</button></div>}
              <label className="company-admin-cover-link">或使用图片链接<input name="cover" type="text" maxLength={2000} value={editor.cover || ''} onChange={(event) => update('cover', event.target.value)} placeholder="https://" /></label>
              <label className="company-admin-checkbox"><input name="video" type="checkbox" checked={editor.format === 'video'} onChange={(event) => update('format', event.target.checked ? 'video' : '')} />这是视频报道</label>
            </fieldset>
            {(preview || editor.deletedAt) && <article className="company-admin-preview"><p className="company-admin-eyebrow">{editor.scope === 'company' ? '智帆动态' : '产业观察'} · {editor.date.replaceAll('-', '.')}</p>{editor.cover && <img src={editor.cover} alt="" />}<h3>{editor.title || '新闻标题'}</h3><p className="company-admin-preview-meta">{editor.source || '新闻来源'} · {editor.category}{editor.format === 'video' ? ' · 视频' : ''}</p><p>{editor.summary || '暂无摘要'}</p>{editor.body?.split(/\n\s*\n/).filter(Boolean).map((paragraph, index) => paragraph.startsWith('## ') ? <h4 key={index}>{paragraph.slice(3)}</h4> : <p key={index}>{paragraph}</p>)}{previewHref(editor.url) && <a href={previewHref(editor.url)} target="_blank" rel="noopener noreferrer">{editor.format === 'video' ? '观看原报道' : '查看原文'} ↗</a>}</article>}
            <div className="company-admin-editor-actions"><div className="company-admin-editor-status"><span className="company-admin-save-state">{savedArticle.deletedAt ? '已移入回收站' : savedArticle.id && savedArticle.status === 'published' ? '官网已展示' : '仅管理员可见'}</span>{editor.id && !editor.deletedAt && <button type="button" className="company-admin-danger" disabled={Boolean(busy) || conflictBlocked} onClick={askDelete}>删除新闻</button>}</div><div className="company-admin-editor-buttons">{editor.deletedAt ? <button ref={restoreButtonRef} type="button" className="company-admin-primary" disabled={Boolean(busy) || conflictBlocked} onClick={() => { void restoreArticle(); }}>{busy === 'restore' && <span className="company-admin-spinner" />}{busy === 'restore' ? '正在恢复…' : '恢复为草稿'}</button> : <><button type="button" className="company-admin-secondary" disabled={Boolean(busy) || conflictBlocked} onClick={() => { void save('draft'); }}>{busy === 'save' && <span className="company-admin-spinner" />}{editor.status === 'published' ? '撤回为草稿' : '保存草稿'}</button><button type="button" className="company-admin-primary" disabled={Boolean(busy) || conflictBlocked || (Boolean(editor.id) && editor.status === 'published' && !dirty)} onClick={() => { void save('published'); }}>{busy === 'publish' && <span className="company-admin-spinner" />}{editor.status === 'published' ? '更新并发布' : '发布新闻'}</button></>}</div></div>
          </form>
        </section>
      </main><InquiryInbox api={api} authenticated={Boolean(session?.authenticated)} active={Boolean(session?.authenticated) && section === 'inquiries'} onDirtyChange={setInquiryDirty} onBusyChange={setInquiryBusy} onOpenMailSettings={() => selectSection('mail')} /><MailSettings api={api} active={Boolean(session?.authenticated) && section === 'mail'} authenticated={Boolean(session?.authenticated)} onDirtyChange={setMailDirty} onBusyChange={setMailBusy} /></div>}
    <dialog ref={deleteDialogRef} className="company-admin-delete-dialog" aria-labelledby="news-delete-title" aria-describedby="news-delete-description" onCancel={(event) => { if (lock.current) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => { setDeleteTarget(null); if (editor.deletedAt) restoreButtonRef.current?.focus({ preventScroll: true }); }}>
      <h2 id="news-delete-title">删除这篇新闻？</h2>
      <p className="company-admin-delete-title">{deleteTarget?.title}</p>
      <p id="news-delete-description">删除后将从官网移除，可以在回收站恢复为草稿。{dirty && '当前未保存的修改不会保留。'}</p>
      {deleteError && <div className="company-admin-notice company-admin-notice--error" role="alert">{deleteError}</div>}
      <div className="company-admin-delete-actions"><button ref={deleteCancelRef} type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setDeleteTarget(null)}>取消</button><button type="button" className="company-admin-delete-confirm" disabled={Boolean(busy)} onClick={() => { void deleteArticle(); }}>{busy === 'delete' && <span className="company-admin-spinner" />}{busy === 'delete' ? '正在删除…' : '确认删除'}</button></div>
    </dialog>
  </div>;
}


