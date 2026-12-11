import { useEffect, useRef, useState } from 'react';
import { defaultSiteConfig, type SiteTeamPillar, type SiteTeamSectionConfig } from '../../data/SiteDataContext';
import { broadcastChannelUpdate, type AdminApi } from './admin-utils';
import { AdminToast, ImageUploadField, reorderArray, SlidingTabs, useSaveShortcut } from './AdminWidgets';

type TeamStatus = 'draft' | 'published';
type TeamTier = 'executive' | 'lead';
type TeamMember = {
  id: string;
  name: string;
  role: string;
  englishRole: string;
  tier: TeamTier;
  avatar: string;
  bio: string;
  order: number;
  status: TeamStatus;
  version: number;
  updatedAt?: string;
};

const snapshot = (value: unknown) => JSON.stringify(value);
const blankMember = (order = 10): TeamMember => ({
  id: '', name: '', role: '', englishRole: '', tier: 'lead', avatar: '', bio: '', order, status: 'draft', version: 0,
});
const sortTeam = (items: TeamMember[]) => [...items].sort((a, b) => a.order - b.order || a.name.localeCompare(b.name, 'zh-CN') || a.id.localeCompare(b.id));

export function TeamAdmin({ api, active, authenticated, refreshToken = 0, onDirtyChange, onBusyChange, onSiteSaved }: {
  api: AdminApi;
  active: boolean;
  authenticated: boolean;
  refreshToken?: number;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onSiteSaved?: () => void;
}) {
  const [tab, setTab] = useState<'members' | 'section'>('members');
  const [editing, setEditing] = useState(false);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [editor, setEditor] = useState<TeamMember>(() => blankMember());
  const [saved, setSaved] = useState(() => snapshot(editor));
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<TeamMember | null>(null);
  const [dragId, setDragId] = useState('');
  const [dragOverId, setDragOverId] = useState('');

  const [siteVersion, setSiteVersion] = useState(1);
  const [teamSection, setTeamSection] = useState<SiteTeamSectionConfig>(() => structuredClone(defaultSiteConfig.teamSection));
  const [savedTeamSection, setSavedTeamSection] = useState(() => snapshot(defaultSiteConfig.teamSection));

  const editorRef = useRef<HTMLFormElement>(null);
  const sectionFormRef = useRef<HTMLFormElement>(null);
  const deleteDialogRef = useRef<HTMLDialogElement>(null);
  const deleteCancelRef = useRef<HTMLButtonElement>(null);
  const creationId = useRef(crypto.randomUUID());
  const savedMember: TeamMember = JSON.parse(saved);
  const memberDirty = editing && snapshot(editor) !== saved;
  const sectionDirty = snapshot(teamSection) !== savedTeamSection;
  const dirty = memberDirty || sectionDirty;

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => {
    if (active && authenticated) {
      void loadTeam();
      void loadSectionConfig();
    }
  }, [active, authenticated, refreshToken]);
  useEffect(() => {
    const dialog = deleteDialogRef.current;
    if (deleteTarget && dialog && !dialog.open) {
      dialog.showModal();
      deleteCancelRef.current?.focus();
    } else if (!deleteTarget && dialog?.open) dialog.close();
  }, [deleteTarget]);

  useSaveShortcut(
    active,
    (tab === 'members' ? memberDirty : sectionDirty) && !busy,
    () => {
      if (tab === 'members' && editing) void save(savedMember.id && savedMember.status === 'published' ? 'published' : editor.status);
      else if (tab === 'section') void saveSectionConfig();
    },
  );

  function normalizeMember(raw: Partial<TeamMember>): TeamMember {
    return {
      id: raw.id || '', name: raw.name || '', role: raw.role || '', englishRole: raw.englishRole || '',
      tier: raw.tier === 'executive' ? 'executive' : 'lead', avatar: raw.avatar || '', bio: raw.bio || '',
      order: typeof raw.order === 'number' ? raw.order : 10, status: raw.status === 'published' ? 'published' : 'draft',
      version: raw.version || 0, updatedAt: raw.updatedAt,
    };
  }

  function notice(value: string, error = false) { setMessage(value); setFailed(error); }

  async function loadTeam() {
    try {
      const value = await api('team');
      setMembers(Array.isArray(value.members) ? sortTeam(value.members.map(normalizeMember)) : []);
    } catch (error) {
      notice(error instanceof Error ? error.message : '读取失败', true);
    }
  }

  async function loadSectionConfig() {
    try {
      const value = await api('site');
      if (typeof value.version === 'number') setSiteVersion(value.version);
      if (value.site?.teamSection) {
        const nextSection: SiteTeamSectionConfig = { ...defaultSiteConfig.teamSection, ...value.site.teamSection };
        setTeamSection(structuredClone(nextSection));
        setSavedTeamSection(snapshot(nextSection));
      }
    } catch { /* Handled on save */ }
  }

  function openMember(member: TeamMember) {
    if (memberDirty && !window.confirm('当前修改尚未保存，确定离开？')) return;
    setEditor({ ...member });
    setSaved(snapshot(member));
    setEditing(true);
    notice('');
  }

  function backToList() {
    if (memberDirty && !window.confirm('当前修改尚未保存，确定返回？')) return;
    setEditing(false);
  }

  function nextOrder(items: TeamMember[]) {
    return items.length ? Math.max(...items.map((item) => item.order)) + 10 : 10;
  }

  function createMember() {
    creationId.current = crypto.randomUUID();
    openMember(blankMember(nextOrder(members)));
  }

  const update = <K extends keyof TeamMember>(key: K, value: TeamMember[K]) => setEditor((current) => ({ ...current, [key]: value }));

  async function applyOptimisticOrder(reorderedList: TeamMember[]) {
    const previous = members;
    const optimistic = reorderedList.map((item, idx) => ({ ...item, order: (idx + 1) * 10 }));
    setMembers(optimistic);
    try {
      const value = await api('team/reorder', { method: 'POST', body: JSON.stringify({ ids: optimistic.map((m) => m.id) }) });
      setMembers(Array.isArray(value.members) ? sortTeam(value.members.map(normalizeMember)) : optimistic);
      broadcastChannelUpdate('zhifan-team');
    } catch (error) {
      setMembers(previous);
      notice(error instanceof Error ? error.message : '排序失败', true);
    }
  }

  async function save(status: TeamStatus) {
    if (busy) return;
    if (!editorRef.current?.reportValidity()) return;
    setBusy(status === 'published' ? 'publish' : 'save');
    notice('');
    try {
      const value = await api(`team${editor.id ? `/${editor.id}` : ''}`, {
        method: editor.id ? 'PUT' : 'POST',
        body: JSON.stringify({ ...editor, status, requestId: creationId.current }),
      });
      const next = normalizeMember(value.member as TeamMember);
      setEditor(next);
      setSaved(snapshot(next));
      setMembers((current) => sortTeam([...current.filter((item) => item.id !== next.id), next]));
      notice(status === 'published' ? '已保存并发布' : '草稿已保存');
      broadcastChannelUpdate('zhifan-team');
    } catch (error) {
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally { setBusy(''); }
  }

  async function saveSectionConfig() {
    if (busy) return;
    if (!sectionFormRef.current?.reportValidity()) return;
    setBusy('save-section');
    try {
      const value = await api('site', { method: 'PUT', body: JSON.stringify({ version: siteVersion, patch: { teamSection } }) });
      setSiteVersion(value.version);
      const nextSection: SiteTeamSectionConfig = { ...defaultSiteConfig.teamSection, ...value.site.teamSection };
      setTeamSection(structuredClone(nextSection));
      setSavedTeamSection(snapshot(nextSection));
      notice('已保存');
      broadcastChannelUpdate('zhifan-site');
      onSiteSaved?.();
    } catch (error) {
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally { setBusy(''); }
  }

  async function confirmRemoveMember() {
    if (busy || !deleteTarget) return;
    setBusy('delete');
    try {
      await api(`team/${deleteTarget.id}`, { method: 'DELETE', body: JSON.stringify({ version: deleteTarget.version }) });
      setMembers((curr) => curr.filter((item) => item.id !== deleteTarget.id));
      setDeleteTarget(null);
      setEditing(false);
      notice('已删除');
      broadcastChannelUpdate('zhifan-team');
    } catch (error) {
      setDeleteTarget(null);
      notice(error instanceof Error ? error.message : '删除失败', true);
    } finally { setBusy(''); }
  }

  function updatePillar(index: number, patch: Partial<SiteTeamPillar>) {
    setTeamSection((curr) => ({ ...curr, pillars: curr.pillars.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  }
  function addPillar() {
    if (teamSection.pillars.length >= 8) return;
    const code = String(teamSection.pillars.length + 1).padStart(2, '0');
    setTeamSection((curr) => ({ ...curr, pillars: [...curr.pillars, { code, english: '', title: '', description: '' }] }));
  }
  function removePillar(index: number) {
    setTeamSection((curr) => ({
      ...curr,
      pillars: curr.pillars.filter((_, i) => i !== index).map((item, idx) => ({ ...item, code: String(idx + 1).padStart(2, '0') })),
    }));
  }

  return (
    <main className="company-admin-page" hidden={!active}>
      {active && <AdminToast message={message} error={failed} onDismiss={() => notice('')} />}

      {!editing ? (
        <>
          <header className="company-admin-topbar">
            <div className="company-admin-topbar__title">
              <h1>核心团队</h1>
              <SlidingTabs
                items={[
                  { id: 'members', label: '成员名录', dirty: memberDirty },
                  { id: 'section', label: '板块标题', dirty: sectionDirty },
                ]}
                activeId={tab}
                ariaLabel="核心团队视图"
                variant="filter"
                onSelect={setTab}
              />
            </div>
            <div className="company-admin-topbar__actions">
              {tab === 'members' ? (
                <button type="button" className="company-admin-primary" onClick={createMember}>＋ 新增成员</button>
              ) : (
                <button type="button" className="company-admin-primary" disabled={Boolean(busy) || !sectionDirty} onClick={() => { void saveSectionConfig(); }}>保存</button>
              )}
            </div>
          </header>

          {tab === 'members' ? (
            <ul className="company-admin-ledger">
              {members.map((member, index) => (
                <li
                  key={member.id}
                  className={dragOverId === member.id && dragId !== member.id ? 'is-drag-over' : undefined}
                  draggable
                  onDragStart={() => setDragId(member.id)}
                  onDragOver={(e) => { e.preventDefault(); setDragOverId(member.id); }}
                  onDragEnd={() => { setDragId(''); setDragOverId(''); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    const reordered = reorderArray(members, dragId, member.id);
                    setDragId(''); setDragOverId('');
                    if (reordered) void applyOptimisticOrder(reordered);
                  }}
                >
                  <button type="button" className="company-admin-ledger__row" onClick={() => openMember(member)}>
                    <span className="company-admin-compact-code">{String(index + 1).padStart(2, '0')}</span>
                    <span className="company-admin-team-avatar-chip" aria-hidden="true">
                      {member.avatar ? <img src={member.avatar} alt="" loading="lazy" /> : (member.name.trim().slice(0, 1) || '智')}
                    </span>
                    <strong className="company-admin-ledger__main">{member.name}</strong>
                    <span className="company-admin-ledger__sub">{member.role}</span>
                    <span className="company-admin-ledger__date">{member.tier === 'executive' ? '管理层' : '负责人'}</span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <form ref={sectionFormRef} className="company-admin-focused-form" onSubmit={(event) => { event.preventDefault(); void saveSectionConfig(); }}>
              <fieldset disabled={Boolean(busy)}>
                <div className="company-admin-field-row company-admin-field-row--3">
                  <label>主标题<input type="text" maxLength={60} required value={teamSection.title} onChange={(event) => setTeamSection((curr) => ({ ...curr, title: event.target.value }))} /></label>
                  <label>英文眉标<input type="text" maxLength={80} required value={teamSection.eyebrow} onChange={(event) => setTeamSection((curr) => ({ ...curr, eyebrow: event.target.value }))} /></label>
                  <label>协同小标题<input type="text" maxLength={100} required value={teamSection.pillarsHeading} onChange={(event) => setTeamSection((curr) => ({ ...curr, pillarsHeading: event.target.value }))} /></label>
                </div>
                <div className="company-admin-repeater">
                  <div className="company-admin-repeater-head">
                    <h3>协同方向</h3>
                    <button type="button" className="company-admin-secondary" disabled={teamSection.pillars.length >= 8} onClick={addPillar}>＋ 新增</button>
                  </div>
                  <div className="company-admin-compact-grid">
                    {teamSection.pillars.map((pillar, index) => (
                      <div key={index} className="company-admin-compact-row">
                        <span className="company-admin-compact-code">{pillar.code}</span>
                        <input type="text" maxLength={60} required value={pillar.title} onChange={(event) => updatePillar(index, { title: event.target.value })} />
                        {teamSection.pillars.length > 1 && <button type="button" className="company-admin-danger" onClick={() => removePillar(index)}>移除</button>}
                      </div>
                    ))}
                  </div>
                </div>
              </fieldset>
            </form>
          )}
        </>
      ) : (
        <section aria-label="编辑团队成员">
          <header className="company-admin-topbar">
            <button type="button" className="company-admin-back" onClick={backToList}>← 核心团队</button>
            <div className="company-admin-topbar__actions">
              {editor.id && members.length > 1 && (() => {
                const idx = members.findIndex((item) => item.id === editor.id);
                return idx >= 0 ? (
                  <span className="company-admin-order-btns" role="group" aria-label="排序">
                    <button type="button" className="company-admin-quiet-btn" title="前移" aria-label="前移" disabled={Boolean(busy) || idx === 0} onClick={() => { const next = reorderArray(members, editor.id, members[idx - 1].id); if (next) void applyOptimisticOrder(next); }}>↑</button>
                    <button type="button" className="company-admin-quiet-btn" title="后移" aria-label="后移" disabled={Boolean(busy) || idx === members.length - 1} onClick={() => { const next = reorderArray(members, editor.id, members[idx + 1].id); if (next) void applyOptimisticOrder(next); }}>↓</button>
                  </span>
                ) : null;
              })()}
              {editor.id && <button type="button" className="company-admin-danger" disabled={Boolean(busy)} onClick={() => setDeleteTarget(editor)}>删除</button>}
              <button type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => { void save('draft'); }}>
                {savedMember.status === 'published' ? '撤回草稿' : '存草稿'}
              </button>
              <button type="button" className="company-admin-primary" disabled={Boolean(busy) || (Boolean(editor.id) && savedMember.status === 'published' && !memberDirty)} onClick={() => { void save('published'); }}>
                {savedMember.status === 'published' ? '更新' : '发布'}
              </button>
            </div>
          </header>

          <form ref={editorRef} className="company-admin-focused-form" onSubmit={(event) => { event.preventDefault(); void save(editor.status); }}>
            <fieldset disabled={Boolean(busy)}>
              <div className="company-admin-field-row company-admin-field-row--3">
                <label>姓名<input name="name" type="text" maxLength={80} required value={editor.name} onChange={(event) => update('name', event.target.value)} /></label>
                <label>职务<input name="role" type="text" maxLength={80} required value={editor.role} onChange={(event) => update('role', event.target.value)} /></label>
                <label>层级
                  <select name="tier" value={editor.tier} onChange={(event) => update('tier', event.target.value as TeamTier)}>
                    <option value="executive">管理层（横卡）</option>
                    <option value="lead">负责人（竖卡）</option>
                  </select>
                </label>
              </div>
              <ImageUploadField label="照片" value={editor.avatar} api={api} disabled={Boolean(busy)} aspect="square" onChange={(url) => update('avatar', url)} onUploaded={() => notice('照片已上传')} onError={(msg) => notice(msg, true)} />
            </fieldset>
          </form>
        </section>
      )}

      <dialog ref={deleteDialogRef} className="company-admin-delete-dialog" aria-labelledby="team-delete-title" onCancel={(event) => { if (busy) event.preventDefault(); else setDeleteTarget(null); }} onClose={() => setDeleteTarget(null)}>
        <h2 id="team-delete-title">删除成员？</h2>
        <p className="company-admin-delete-title">{deleteTarget?.name}</p>
        <div className="company-admin-delete-actions">
          <button ref={deleteCancelRef} type="button" className="company-admin-secondary" disabled={Boolean(busy)} onClick={() => setDeleteTarget(null)}>取消</button>
          <button type="button" className="company-admin-delete-confirm" disabled={Boolean(busy)} onClick={() => { void confirmRemoveMember(); }}>删除</button>
        </div>
      </dialog>
    </main>
  );
}
