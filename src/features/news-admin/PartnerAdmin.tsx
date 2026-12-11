import { useEffect, useMemo, useRef, useState } from 'react';
import { broadcastChannelUpdate, type AdminApi } from './admin-utils';
import { AdminToast, ImageUploadField, reorderArray, SlidingTabs, useSaveShortcut } from './AdminWidgets';

export type { AdminApi };
type PartnerStatus = 'draft' | 'published';
type Partner = {
  id: string;
  name: string;
  logo: string;
  website: string;
  logoSource: string;
  order: number;
  status: PartnerStatus;
  version: number;
  updatedAt?: string;
};

const snapshot = (value: Partner) => JSON.stringify(value);
const blankPartner = (order = 10): Partner => ({ id: '', name: '', logo: '', website: '', logoSource: '', order, status: 'draft', version: 0 });
const sortPartners = (items: Partner[]) => [...items].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id));

const suffixPattern = /^(.+?)((?:[（(][^）)]+[）)])?(?:文化传媒|影视科技|教育科技|网络科技|信息科技|数字科技|智能科技|传媒|教育|科技)?(?:有限责任公司|股份有限公司|有限公司))$/;
function splitPartnerName(rawName: string): { primary: string; secondary: string } {
  const clean = rawName.trim();
  if (clean.length <= 8) return { primary: clean, secondary: '' };
  const matched = clean.match(suffixPattern);
  if (matched && matched[1].trim().length >= 2) {
    return { primary: matched[1].trim(), secondary: matched[2].trim() };
  }
  return { primary: clean, secondary: '' };
}

export function PartnerAdmin({ api, active, authenticated, refreshToken = 0, onDirtyChange, onBusyChange }: {
  api: AdminApi;
  active: boolean;
  authenticated: boolean;
  refreshToken?: number;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
}) {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [editing, setEditing] = useState(false);
  const [editor, setEditor] = useState<Partner>(() => blankPartner());
  const [saved, setSaved] = useState(() => snapshot(editor));
  const [filter, setFilter] = useState<'all' | PartnerStatus>('all');
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Partner | null>(null);
  const [dragId, setDragId] = useState('');
  const [dragOverId, setDragOverId] = useState('');

  const editorRef = useRef<HTMLFormElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const creationId = useRef(crypto.randomUUID());
  const savedPartner: Partner = JSON.parse(saved);
  const dirty = editing && snapshot(editor) !== saved;

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => {
    if (active && authenticated) void loadPartners();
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
    () => { void save(savedPartner.id && savedPartner.status === 'published' ? 'published' : editor.status); },
  );

  function notice(value: string, error = false) { setMessage(value); setFailed(error); }

  async function loadPartners() {
    try {
      const value = await api('partners');
      setPartners(Array.isArray(value.partners) ? sortPartners(value.partners) : []);
    } catch (error) {
      notice(error instanceof Error ? error.message : '读取失败', true);
    }
  }

  function openPartner(partner: Partner) {
    if (dirty && !window.confirm('当前修改尚未保存，确定离开？')) return;
    setEditor({ ...partner });
    setSaved(snapshot(partner));
    setEditing(true);
    notice('');
  }

  function backToList() {
    if (dirty && !window.confirm('当前修改尚未保存，确定返回？')) return;
    setEditing(false);
  }

  function nextOrder(items: Partner[]) {
    return items.length ? Math.max(...items.map((item) => item.order)) + 10 : 10;
  }

  function createPartner() {
    creationId.current = crypto.randomUUID();
    openPartner(blankPartner(nextOrder(partners)));
  }

  const update = <K extends keyof Partner>(key: K, value: Partner[K]) => setEditor((current) => ({ ...current, [key]: value }));

  async function applyOptimisticOrder(reorderedList: Partner[]) {
    const previous = partners;
    const optimistic = reorderedList.map((item, idx) => ({ ...item, order: (idx + 1) * 10 }));
    setPartners(optimistic);
    try {
      const value = await api('partners/reorder', { method: 'POST', body: JSON.stringify({ ids: optimistic.map((p) => p.id) }) });
      setPartners(Array.isArray(value.partners) ? sortPartners(value.partners) : optimistic);
      broadcastChannelUpdate('zhifan-partners');
    } catch (error) {
      setPartners(previous);
      notice(error instanceof Error ? error.message : '排序失败', true);
    }
  }

  async function save(status: PartnerStatus) {
    if (busy) return;
    if (!editorRef.current?.reportValidity()) return;
    setBusy(status === 'published' ? 'publish' : 'save');
    notice('');
    try {
      const value = await api(`partners${editor.id ? `/${editor.id}` : ''}`, {
        method: editor.id ? 'PUT' : 'POST',
        body: JSON.stringify({ ...editor, status, requestId: creationId.current }),
      });
      const next = value.partner as Partner;
      setEditor(next);
      setSaved(snapshot(next));
      setPartners((current) => sortPartners([...current.filter((item) => item.id !== next.id), next]));
      notice(status === 'published' ? '已保存并发布' : '草稿已保存');
      broadcastChannelUpdate('zhifan-partners');
    } catch (error) {
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally { setBusy(''); }
  }

  async function confirmRemovePartner() {
    if (busy || !deleteTarget) return;
    setBusy('delete');
    try {
      await api(`partners/${deleteTarget.id}`, { method: 'DELETE', body: JSON.stringify({ version: deleteTarget.version }) });
      setPartners((curr) => curr.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      setEditing(false);
      notice('已删除');
      broadcastChannelUpdate('zhifan-partners');
    } catch (error) {
      setDeleteTarget(null);
      notice(error instanceof Error ? error.message : '删除失败', true);
    } finally { setBusy(''); }
  }

  const canReorder = filter === 'all' && !query.trim();
  const visible = useMemo(() => partners.filter((item) => (filter === 'all' || item.status === filter) && item.name.toLowerCase().includes(query.trim().toLowerCase())), [filter, partners, query]);

  return (
    <main className="company-admin-page" hidden={!active}>
      {active && <AdminToast message={message} error={failed} onDismiss={() => notice('')} />}

      {!editing ? (
        <>
          <header className="company-admin-topbar">
            <div className="company-admin-topbar__title">
              <h1>合作单位</h1>
              <SlidingTabs
                items={[
                  { id: 'all', label: '全部' },
                  { id: 'published', label: '已发布' },
                  { id: 'draft', label: '草稿' },
                ]}
                activeId={filter}
                ariaLabel="合作单位状态"
                variant="filter"
                onSelect={setFilter}
              />
            </div>
            <div className="company-admin-topbar__actions">
              <input type="search" className="company-admin-search-inline" aria-label="搜索合作单位" placeholder="搜索…" value={query} onChange={(event) => setQuery(event.target.value)} />
              <button type="button" className="company-admin-primary" onClick={createPartner}>＋ 新增</button>
            </div>
          </header>

          {visible.length === 0 ? (
            <p className="company-admin-empty">暂无合作单位</p>
          ) : (
            <ul className="company-admin-partner-matrix">
              {visible.map((partner, index) => {
                const split = splitPartnerName(partner.name);
                return (
                  <li
                    key={partner.id}
                    className={dragOverId === partner.id && dragId !== partner.id ? 'is-drag-over' : undefined}
                    draggable={canReorder}
                    onDragStart={() => setDragId(partner.id)}
                    onDragOver={(e) => { if (canReorder) { e.preventDefault(); setDragOverId(partner.id); } }}
                    onDragEnd={() => { setDragId(''); setDragOverId(''); }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const reordered = reorderArray(partners, dragId, partner.id);
                      setDragId(''); setDragOverId('');
                      if (reordered) void applyOptimisticOrder(reordered);
                    }}
                  >
                    <button type="button" onClick={() => openPartner(partner)}>
                      <span className="company-admin-partner-matrix__top">
                        <span>{String(index + 1).padStart(2, '0')}</span>
                        <i className={`company-admin-status-dot is-${partner.status}`} aria-hidden="true" />
                      </span>
                      {partner.logo ? (
                        <span className="company-admin-partner-matrix__logo"><img src={partner.logo} alt={partner.name} loading="lazy" /></span>
                      ) : (
                        <span className="company-admin-partner-matrix__text">
                          <strong>{split.primary}</strong>
                          {split.secondary && <small>{split.secondary}</small>}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </>
      ) : (
        <section aria-label="编辑合作单位">
          <header className="company-admin-topbar">
            <button type="button" className="company-admin-back" onClick={backToList}>← 合作单位</button>
            <div className="company-admin-topbar__actions">
              {editor.id && partners.length > 1 && (() => {
                const idx = partners.findIndex((item) => item.id === editor.id);
                return idx >= 0 ? (
                  <span className="company-admin-order-btns" role="group" aria-label="排序">
                    <button type="button" className="company-admin-quiet-btn" title="前移" aria-label="前移" disabled={Boolean(busy) || idx === 0} onClick={() => { const next = reorderArray(partners, editor.id, partners[idx - 1].id); if (next) void applyOptimisticOrder(next); }}>↑</button>
                    <button type="button" className="company-admin-quiet-btn" title="后移" aria-label="后移" disabled={Boolean(busy) || idx === partners.length - 1} onClick={() => { const next = reorderArray(partners, editor.id, partners[idx + 1].id); if (next) void applyOptimisticOrder(next); }}>↓</button>
                  </span>
                ) : null;
              })()}
              {editor.id && <button type="button" className="company-admin-danger" disabled={Boolean(busy)} onClick={() => setDeleteTarget(editor)}>删除</button>}
              <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void save('draft'); }}>
                {savedPartner.status === 'published' ? '撤回草稿' : '存草稿'}
              </button>
              <button type="button" className="company-admin-primary" disabled={Boolean(busy) || (Boolean(editor.id) && savedPartner.status === 'published' && !dirty)} onClick={() => { void save('published'); }}>
                {savedPartner.status === 'published' ? '更新' : '发布'}
              </button>
            </div>
          </header>

          <form ref={editorRef} className="company-admin-focused-form" onSubmit={(event) => { event.preventDefault(); void save(editor.status); }}>
            <fieldset disabled={Boolean(busy)}>
              <div className="company-admin-field-row">
                <label>名称<input name="name" type="text" maxLength={120} required value={editor.name} onChange={(event) => update('name', event.target.value)} /></label>
                <label>官网<input name="website" type="url" maxLength={2000} value={editor.website} onChange={(event) => update('website', event.target.value)} placeholder="https://" /></label>
              </div>
              <ImageUploadField label="官方 Logo" value={editor.logo} api={api} disabled={Boolean(busy)} aspect="logo" onChange={(url) => update('logo', url)} onUploaded={() => notice('Logo 已上传')} onError={(msg) => notice(msg, true)} />
            </fieldset>
          </form>
        </section>
      )}

      <dialog ref={deleteDialogRef} className="company-admin-delete-dialog" aria-labelledby="partner-delete-title" onCancel={(event) => { if (busy) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => setDeleteTarget(null)}>
        <h2 id="partner-delete-title">删除合作单位？</h2>
        <p className="company-admin-delete-title">{deleteTarget?.name}</p>
        <div className="company-admin-delete-actions">
          <button ref={deleteCancelRef} type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setDeleteTarget(null)}>取消</button>
          <button type="button" className="company-admin-delete-confirm" disabled={Boolean(busy)} onClick={() => { void confirmRemovePartner(); }}>删除</button>
        </div>
      </dialog>
    </main>
  );
}
