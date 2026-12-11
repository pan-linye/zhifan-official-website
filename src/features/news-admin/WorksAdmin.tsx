import { useEffect, useMemo, useRef, useState } from 'react';
import type { ServiceKey } from '../../data/site';
import { broadcastChannelUpdate, type AdminApi } from './admin-utils';
import { AdminToast, ImageUploadField, reorderArray, SlidingTabs, useSaveShortcut, VideoUploadField } from './AdminWidgets';

type WorkStatus = 'draft' | 'published';
type WorkItem = {
  id: string;
  slug?: string;
  title: string;
  englishTitle: string;
  category: ServiceKey;
  type: string;
  projectStage: string;
  description: string;
  image: string;
  video: string;
  platformHref: string;
  featured: boolean;
  order: number;
  status: WorkStatus;
  version: number;
  updatedAt?: string;
};

const categoryOptions: { value: ServiceKey; label: string }[] = [
  { value: 'film', label: 'AI 影视制作' },
  { value: 'distribution', label: 'NOVADRAMAS 发行' },
  { value: 'training', label: 'AI 影视实训' },
  { value: 'ai', label: '戏笙 AI 平台' },
  { value: 'youth', label: '青少年 AI 科创' },
  { value: 'marketplace', label: '创客集市' },
];

const snapshot = (value: WorkItem) => JSON.stringify(value);
const blankWork = (order = 10): WorkItem => ({
  id: '', slug: '', title: '', englishTitle: '', category: 'film', type: '短剧',
  projectStage: '', description: '', image: '', video: '', platformHref: '',
  featured: false, order, status: 'draft', version: 0,
});
const sortWorks = (items: WorkItem[]) => [...items].sort((a, b) => a.order - b.order || a.title.localeCompare(b.title, 'zh-CN') || a.id.localeCompare(b.id));

export function WorksAdmin({ api, active, authenticated, refreshToken = 0, onDirtyChange, onBusyChange }: {
  api: AdminApi;
  active: boolean;
  authenticated: boolean;
  refreshToken?: number;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [works, setWorks] = useState<WorkItem[]>([]);
  const [editing, setEditing] = useState(false);
  const [editor, setEditor] = useState<WorkItem>(() => blankWork());
  const [saved, setSaved] = useState(() => snapshot(editor));
  const [filter, setFilter] = useState<'all' | 'featured' | WorkStatus>('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [conflictReload, setConflictReload] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<WorkItem | null>(null);
  const [dragId, setDragId] = useState('');
  const [dragOverId, setDragOverId] = useState('');

  const editorRef = useRef<HTMLFormElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const creationId = useRef(crypto.randomUUID());
  const savedWork: WorkItem = JSON.parse(saved);
  const dirty = editing && snapshot(editor) !== saved;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const editorIdRef = useRef(editor.id);
  editorIdRef.current = editor.id;

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => {
    if (active && authenticated) void loadWorks(false);
  }, [active, authenticated, refreshToken]);
  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (deleteTarget && dialog && !dialog.open) {
      dialog.showModal();
      deleteCancelRef.current?.focus();
    } else if (!deleteTarget && dialog?.open) dialog.close();
  }, [deleteTarget]);

  useSaveShortcut(
    active && editing,
    dirty && !busy,
    () => { void save(savedWork.id && savedWork.status === 'published' ? 'published' : editor.status); },
  );

  function notice(value: string, error = false) { setMessage(value); setFailed(error); }

  async function loadWorks(manual = true, forceOverwrite = false) {
    try {
      const value = await api('works');
      const next = Array.isArray(value.works) ? sortWorks(value.works) : [];
      setWorks(next);
      const currentId = editorIdRef.current;
      if (currentId) {
        const latest = next.find((item) => item.id === currentId);
        if (latest && (!dirtyRef.current || forceOverwrite)) {
          setEditor(latest);
          setSaved(snapshot(latest));
          setConflictReload(false);
        }
      }
      setFailed(false);
      if (manual) setMessage('已刷新');
    } catch (error) {
      setFailed(true);
      setMessage(error instanceof Error ? error.message : '读取失败');
    }
  }

  function openWork(item: WorkItem) {
    if (dirty && !window.confirm('当前修改尚未保存，确定离开？')) return false;
    setEditor({ ...item });
    setSaved(snapshot(item));
    setConflictReload(false);
    setEditing(true);
    notice('');
    return true;
  }

  function backToList() {
    if (dirty && !window.confirm('当前修改尚未保存，确定返回？')) return;
    setEditing(false);
    setConflictReload(false);
  }

  function nextOrder(items: WorkItem[]) {
    return items.length ? Math.max(...items.map((item) => item.order)) + 10 : 10;
  }

  function createWork() {
    creationId.current = crypto.randomUUID();
    openWork(blankWork(nextOrder(works)));
  }

  const update = <K extends keyof WorkItem>(key: K, value: WorkItem[K]) => setEditor((current) => ({ ...current, [key]: value }));

  async function applyOptimisticOrder(reorderedList: WorkItem[]) {
    const previous = works;
    const optimistic = reorderedList.map((item, idx) => ({ ...item, order: (idx + 1) * 10 }));
    setWorks(optimistic);
    try {
      const value = await api('works/reorder', { method: 'POST', body: JSON.stringify({ ids: optimistic.map((w) => w.id) }) });
      const next = Array.isArray(value.works) ? sortWorks(value.works) : optimistic;
      setWorks(next);
      broadcastChannelUpdate('zhifan-works');
    } catch (error) {
      setWorks(previous);
      notice(error instanceof Error ? error.message : '排序失败', true);
    }
  }

  async function toggleFeaturedInline(item: WorkItem) {
    const nextFeatured = !item.featured;
    const previous = works;
    setWorks((curr) => curr.map((w) => w.id === item.id ? { ...w, featured: nextFeatured } : w));
    try {
      const res = await api(`works/${item.id}`, {
        method: 'PUT',
        body: JSON.stringify({ ...item, featured: nextFeatured }),
      });
      const updated = res.work as WorkItem;
      setWorks((curr) => sortWorks([...curr.filter((w) => w.id !== updated.id), updated]));
      notice(nextFeatured ? `《${item.title}》已精选` : `已取消《${item.title}》精选`);
      broadcastChannelUpdate('zhifan-works');
    } catch (error) {
      setWorks(previous);
      notice(error instanceof Error ? error.message : '操作失败', true);
    }
  }

  async function save(status: WorkStatus) {
    if (busy) return;
    if (!editorRef.current?.reportValidity()) return;
    setBusy(status === 'published' ? 'publish' : 'save');
    notice('');
    try {
      const value = await api(`works${editor.id ? `/${editor.id}` : ''}`, {
        method: editor.id ? 'PUT' : 'POST',
        body: JSON.stringify({ ...editor, status, requestId: creationId.current }),
      });
      const next = value.work as WorkItem;
      setEditor(next);
      setSaved(snapshot(next));
      setConflictReload(false);
      setWorks((current) => sortWorks([...current.filter((item) => item.id !== next.id), next]));
      notice(status === 'published' ? '已发布' : '草稿已保存');
      broadcastChannelUpdate('zhifan-works');
    } catch (error) {
      if (error instanceof Error && 'status' in error && (error as { status?: number }).status === 409) setConflictReload(true);
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally { setBusy(''); }
  }

  async function confirmRemoveWork() {
    if (busy || !deleteTarget) return;
    setBusy('delete');
    try {
      await api(`works/${deleteTarget.id}`, { method: 'DELETE', body: JSON.stringify({ version: deleteTarget.version }) });
      setWorks((curr) => curr.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      setEditing(false);
      notice('已删除');
      broadcastChannelUpdate('zhifan-works');
    } catch (error) {
      setDeleteTarget(null);
      notice(error instanceof Error ? error.message : '删除失败', true);
    } finally { setBusy(''); }
  }

  const canReorder = filter === 'all' && !query.trim();
  const visible = useMemo(() => works.filter((item) => {
    const matchFilter = filter === 'all' ? true : filter === 'featured' ? item.featured : item.status === filter;
    return matchFilter && `${item.title} ${item.englishTitle} ${item.type}`.toLowerCase().includes(query.trim().toLowerCase());
  }), [filter, works, query]);

  return (
    <main className="company-admin-page" hidden={!active}>
      {active && (
        <AdminToast
          message={message}
          error={failed}
          onDismiss={() => notice('')}
          action={conflictReload ? <button type="button" className="company-admin-inline-action" onClick={() => { void loadWorks(true, true); }}>刷新最新版</button> : undefined}
        />
      )}

      {!editing ? (
        <>
          <header className="company-admin-topbar">
            <div className="company-admin-topbar__title">
              <h1>代表作品</h1>
              <SlidingTabs
                items={[
                  { id: 'all', label: '全部' },
                  { id: 'featured', label: '首页精选' },
                  { id: 'draft', label: '草稿' },
                ]}
                activeId={filter === 'published' ? 'all' : filter}
                ariaLabel="作品筛选"
                variant="filter"
                onSelect={setFilter}
              />
            </div>
            <div className="company-admin-topbar__actions">
              <input type="search" className="company-admin-search-inline" aria-label="搜索作品" placeholder="搜索…" value={query} onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="company-admin-primary" onClick={createWork}>＋ 新增作品</button>
            </div>
          </header>

          {visible.length === 0 ? (
            <p className="company-admin-empty">暂无作品</p>
          ) : (
            <ul className="company-admin-poster-wall">
              {visible.map((work) => (
                <li
                  key={work.id}
                  className={`company-admin-poster-tile${dragOverId === work.id && dragId !== work.id ? ' is-drag-over' : ''}`}
                  draggable={canReorder}
                  onDragStart={() => setDragId(work.id)}
                  onDragOver={(e) => { if (canReorder) { e.preventDefault(); setDragOverId(work.id); } }}
                  onDragEnd={() => { setDragId(''); setDragOverId(''); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const reordered = reorderArray(works, dragId, work.id);
                    setDragId(''); setDragOverId('');
                    if (reordered) void applyOptimisticOrder(reordered);
                  }}
                >
                  <button type="button" className="company-admin-poster-tile__hit" onClick={() => openWork(work)}>
                    <div className="company-admin-poster-tile__media">
                      {work.image ? <img src={work.image} alt={work.title} loading="lazy" /> : <span>{work.title.slice(0, 2)}</span>}
                      {work.video && <em className="company-admin-poster-tile__play" aria-hidden="true">▷</em>}
                    </div>
                    <div className="company-admin-poster-tile__foot">
                      <i className={`company-admin-status-dot is-${work.status}`} aria-hidden="true" />
                      <strong>{work.title}</strong>
                      {work.type && <small>{work.type}</small>}
                    </div>
                  </button>
                  <button
                    type="button"
                    className={`company-admin-poster-tile__star${work.featured ? ' is-active' : ''}`}
                    title={work.featured ? '取消精选' : '设为首页精选'}
                    onClick={() => { void toggleFeaturedInline(work); }}
                  >
                    ★
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <section aria-label="编辑作品">
          <header className="company-admin-topbar">
            <button type="button" className="company-admin-back" onClick={backToList}>← 代表作品</button>
            <div className="company-admin-topbar__actions">
              {editor.id && works.length > 1 && (() => {
                const idx = works.findIndex((item) => item.id === editor.id);
                return idx >= 0 ? (
                  <span className="company-admin-order-btns" role="group" aria-label="排序">
                    <button type="button" className="company-admin-quiet-btn" title="前移" aria-label="前移" disabled={Boolean(busy) || idx === 0} onClick={() => { const next = reorderArray(works, editor.id, works[idx - 1].id); if (next) void applyOptimisticOrder(next); }}>↑</button>
                    <button type="button" className="company-admin-quiet-btn" title="后移" aria-label="后移" disabled={Boolean(busy) || idx === works.length - 1} onClick={() => { const next = reorderArray(works, editor.id, works[idx + 1].id); if (next) void applyOptimisticOrder(next); }}>↓</button>
                  </span>
                ) : null;
              })()}
              {editor.id && <a className="company-admin-ext-link" href={`/works/${editor.id}.html`} target="_blank" rel="noopener noreferrer">作品页 ↗</a>}
              {editor.id && <button type="button" className="company-admin-danger" disabled={Boolean(busy)} onClick={() => setDeleteTarget(editor)}>删除</button>}
              <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void save('draft'); }}>
                {savedWork.status === 'published' ? '撤回草稿' : '存草稿'}
              </button>
              <button type="button" className="company-admin-primary" disabled={Boolean(busy) || (Boolean(editor.id) && savedWork.status === 'published' && !dirty)} onClick={() => { void save('published'); }}>
                {savedWork.status === 'published' ? '更新' : '发布'}
              </button>
            </div>
          </header>

          <form ref={editorRef} className="company-admin-split-editor" onSubmit={(event) => { event.preventDefault(); void save(editor.status); }}>
            <fieldset className="company-admin-split-editor__media" disabled={Boolean(busy)}>
              <ImageUploadField label="海报" value={editor.image} api={api} disabled={Boolean(busy)} aspect="poster" onChange={(url) => update('image', url)} onUploaded={() => notice('海报已上传')} onError={(msg) => notice(msg, true)} />
              <VideoUploadField label="视频" value={editor.video} poster={editor.image || undefined} api={api} disabled={Boolean(busy)} onChange={(url) => update('video', url)} onUploaded={() => notice('视频已上传')} onError={(msg) => notice(msg, true)} />
            </fieldset>

            <fieldset className="company-admin-split-editor__fields" disabled={Boolean(busy)}>
              <div className="company-admin-field-row">
                <label>名称<input name="title" type="text" maxLength={160} required value={editor.title} onChange={(event) => update('title', event.target.value)} /></label>
                <label>英文名<input name="englishTitle" type="text" maxLength={200} value={editor.englishTitle} onChange={(event) => update('englishTitle', event.target.value)} /></label>
              </div>
              <div className="company-admin-field-row company-admin-field-row--3">
                <label>类型<input name="type" type="text" maxLength={40} required value={editor.type} onChange={(event) => update('type', event.target.value)} /></label>
                <label>业务<select name="category" value={editor.category} onChange={(event) => update('category', event.target.value as ServiceKey)}>{categoryOptions.map((opt) => <option key={opt.value} value={opt.value}>{opt.label}</option>)}</select></label>
                <label>阶段<input name="projectStage" type="text" maxLength={60} value={editor.projectStage} onChange={(event) => update('projectStage', event.target.value)} /></label>
              </div>
              <div className="company-admin-field-row">
                <label>播放外链<input name="platformHref" type="url" maxLength={2000} value={editor.platformHref} onChange={(event) => update('platformHref', event.target.value)} placeholder="https://" /></label>
                <label className="company-admin-switch-field">
                  <span>首页精选</span>
                  <input name="featured" type="checkbox" role="switch" checked={editor.featured} onChange={(event) => update('featured', event.target.checked)} />
                </label>
              </div>
              <label>简介<textarea name="description" rows={5} maxLength={1200} required value={editor.description} onChange={(event) => update('description', event.target.value)} /></label>
            </fieldset>
          </form>
        </section>
      )}

      <dialog ref={deleteDialogRef} className="company-admin-delete-dialog" aria-labelledby="work-delete-title" onCancel={(event) => { if (busy) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => setDeleteTarget(null)}>
        <h2 id="work-delete-title">删除作品？</h2>
        <p className="company-admin-delete-title">{deleteTarget?.title}</p>
        <div className="company-admin-delete-actions">
          <button ref={deleteCancelRef} type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setDeleteTarget(null)}>取消</button>
          <button type="button" className="company-admin-delete-confirm" disabled={Boolean(busy)} onClick={() => { void confirmRemoveWork(); }}>删除</button>
        </div>
      </dialog>
    </main>
  );
}
