import { useEffect, useRef, useState } from 'react';
import {
  defaultSiteConfig,
  type SiteMilestone,
  type SiteMilestonesSection,
  type SiteNetworkNode,
} from '../../data/SiteDataContext';
import { broadcastChannelUpdate, type AdminApi } from './admin-utils';
import { AdminToast, SlidingTabs, useSaveShortcut } from './AdminWidgets';

type MilestonesBundle = {
  milestonesSection: SiteMilestonesSection;
  milestones: SiteMilestone[];
  network: SiteNetworkNode[];
};

const snapshot = (value: MilestonesBundle) => JSON.stringify(value);
const defaultBundle = (): MilestonesBundle => ({
  milestonesSection: structuredClone(defaultSiteConfig.milestonesSection),
  milestones: structuredClone(defaultSiteConfig.milestones),
  network: structuredClone(defaultSiteConfig.network),
});

export function MilestonesAdmin({
  api,
  active,
  authenticated,
  refreshToken = 0,
  onDirtyChange,
  onBusyChange,
  onSiteSaved,
}: {
  api: AdminApi;
  active: boolean;
  authenticated: boolean;
  refreshToken?: number;
  onDirtyChange: (dirty: boolean) => void;
  onBusyChange: (busy: boolean) => void;
  onSiteSaved?: () => void;
}) {
  const [tab, setTab] = useState<'timeline' | 'network'>('timeline');
  const [version, setVersion] = useState(1);
  const [bundle, setBundle] = useState<MilestonesBundle>(defaultBundle);
  const [saved, setSaved] = useState(() => snapshot(defaultBundle()));
  const [expandedId, setExpandedId] = useState<string>('');
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const dirty = snapshot(bundle) !== saved;
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => { onBusyChange(Boolean(busy)); }, [busy, onBusyChange]);
  useEffect(() => {
    if (active && authenticated) void load();
  }, [active, authenticated, refreshToken]);

  useSaveShortcut(active, dirty && !busy, () => { void save(); });

  function notice(value: string, error = false) { setMessage(value); setFailed(error); }

  async function load() {
    setBusy('load');
    try {
      const value = await api('site');
      if (typeof value.version === 'number') setVersion(value.version);
      if (!dirtyRef.current) {
        const next: MilestonesBundle = {
          milestonesSection: { ...defaultSiteConfig.milestonesSection, ...(value.site?.milestonesSection || {}) },
          milestones: Array.isArray(value.site?.milestones) ? value.site.milestones : structuredClone(defaultSiteConfig.milestones),
          network: Array.isArray(value.site?.network) ? value.site.network : structuredClone(defaultSiteConfig.network),
        };
        setBundle(structuredClone(next));
        setSaved(snapshot(next));
      }
    } catch (error) {
      notice(error instanceof Error ? error.message : '读取失败', true);
    } finally { setBusy(''); }
  }

  async function save() {
    if (busy) return;
    if (!formRef.current?.reportValidity()) return;
    setBusy('save');
    try {
      const value = await api('site', {
        method: 'PUT',
        body: JSON.stringify({
          version,
          patch: {
            milestonesSection: bundle.milestonesSection,
            milestones: bundle.milestones,
            network: bundle.network,
          },
        }),
      });
      setVersion(value.version);
      const next: MilestonesBundle = {
        milestonesSection: value.site.milestonesSection,
        milestones: value.site.milestones,
        network: value.site.network,
      };
      setBundle(structuredClone(next));
      setSaved(snapshot(next));
      notice('已保存');
      broadcastChannelUpdate('zhifan-site');
      onSiteSaved?.();
    } catch (error) {
      notice(error instanceof Error ? error.message : '保存失败', true);
    } finally { setBusy(''); }
  }

  function addMilestone() {
    const now = new Date();
    const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const id = `milestone-${Date.now().toString(36)}`;
    const item: SiteMilestone = { id, date: ym, label: ym.replace('-', '.'), title: '', description: '', linkLabel: '', linkHref: '' };
    setBundle((curr) => ({ ...curr, milestones: [item, ...curr.milestones] }));
    setExpandedId(id);
  }
  function updateMilestone(index: number, patch: Partial<SiteMilestone>) {
    setBundle((curr) => ({ ...curr, milestones: curr.milestones.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  }
  function moveMilestone(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= bundle.milestones.length) return;
    setBundle((curr) => {
      const list = [...curr.milestones];
      [list[index], list[target]] = [list[target], list[index]];
      return { ...curr, milestones: list };
    });
  }
  function removeMilestone(index: number) {
    setBundle((curr) => ({ ...curr, milestones: curr.milestones.filter((_, i) => i !== index) }));
  }

  function addNode() {
    const item: SiteNetworkNode = { id: `node-${Date.now().toString(36)}`, region: '', locations: '', focus: '' };
    setBundle((curr) => ({ ...curr, network: [...curr.network, item] }));
  }
  function updateNode(index: number, patch: Partial<SiteNetworkNode>) {
    setBundle((curr) => ({ ...curr, network: curr.network.map((item, i) => i === index ? { ...item, ...patch } : item) }));
  }
  function moveNode(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= bundle.network.length) return;
    setBundle((curr) => {
      const list = [...curr.network];
      [list[index], list[target]] = [list[target], list[index]];
      return { ...curr, network: list };
    });
  }
  function removeNode(index: number) {
    setBundle((curr) => ({ ...curr, network: curr.network.filter((_, i) => i !== index) }));
  }

  return (
    <main className="company-admin-page" hidden={!active}>
      {active && <AdminToast message={message} error={failed} onDismiss={() => notice('')} />}

      <header className="company-admin-topbar">
        <div className="company-admin-topbar__title">
          <h1>发展历程</h1>
          <SlidingTabs
            items={[
              { id: 'timeline', label: '时间轴', dirty: dirty && tab === 'timeline' },
              { id: 'network', label: '协作网络', dirty: dirty && tab === 'network' },
            ]}
            activeId={tab}
            ariaLabel="历程视图"
            variant="filter"
            onSelect={setTab}
          />
        </div>
        <div className="company-admin-topbar__actions">
          <button type="button" className="company-admin-secondary" onClick={tab === 'timeline' ? addMilestone : addNode}>＋ 新增</button>
          {dirty && <button type="button" className="company-admin-secondary" onClick={() => setBundle(JSON.parse(saved))}>撤销</button>}
          <button type="button" className="company-admin-primary" disabled={Boolean(busy) || !dirty} onClick={() => { void save(); }}>保存</button>
        </div>
      </header>

      <form
        ref={formRef}
        className="company-admin-focused-form"
        onInvalid={(event) => {
          const card = (event.target as HTMLElement).closest<HTMLElement>('[data-milestone-id]');
          if (card?.dataset.milestoneId) setExpandedId(card.dataset.milestoneId);
        }}
        onSubmit={(event) => { event.preventDefault(); void save(); }}
      >
        <fieldset disabled={Boolean(busy)} hidden={tab !== 'timeline'}>
          <div className="company-admin-accordion-list">
            {bundle.milestones.map((item, index) => {
              const open = expandedId === item.id;
              return (
                <div key={item.id} data-milestone-id={item.id} className={`company-admin-accordion${open ? ' is-open' : ''}`}>
                  <div className="company-admin-accordion__bar">
                    <button type="button" className="company-admin-accordion__trigger" aria-expanded={open} onClick={() => setExpandedId(open ? '' : item.id)}>
                      <span className="company-admin-compact-code">{item.label || '新节点'}</span>
                      <strong>{item.title || '点击填写节点'}</strong>
                    </button>
                    <div className="company-admin-repeater-tools">
                      <button type="button" className="company-admin-secondary" disabled={index === 0} onClick={() => moveMilestone(index, -1)}>↑</button>
                      <button type="button" className="company-admin-secondary" disabled={index === bundle.milestones.length - 1} onClick={() => moveMilestone(index, 1)}>↓</button>
                      <button type="button" className="company-admin-danger" onClick={() => removeMilestone(index)}>删除</button>
                    </div>
                  </div>
                  <div className="company-admin-accordion__collapse" data-open={open} inert={!open} aria-hidden={!open}>
                    <div className="company-admin-accordion__clip">
                      <div className="company-admin-accordion__body">
                        <div className="company-admin-field-row">
                          <label>时间
                            <input
                              type="text"
                              maxLength={30}
                              required={tab === 'timeline'}
                              value={item.label}
                              onChange={(event) => {
                                const raw = event.target.value;
                                updateMilestone(index, { label: raw, date: raw.replaceAll('.', '-') });
                              }}
                            />
                          </label>
                          <label>标题<input type="text" maxLength={120} required={tab === 'timeline'} value={item.title} onChange={(event) => updateMilestone(index, { title: event.target.value })} /></label>
                        </div>
                        <label>详情<textarea rows={2} maxLength={800} required={tab === 'timeline'} value={item.description} onChange={(event) => updateMilestone(index, { description: event.target.value })} /></label>
                        <div className="company-admin-field-row">
                          <label>跳转文案<input type="text" maxLength={40} value={item.linkLabel} onChange={(event) => updateMilestone(index, { linkLabel: event.target.value })} /></label>
                          <label>跳转链接<input type="text" maxLength={2000} value={item.linkHref} onChange={(event) => updateMilestone(index, { linkHref: event.target.value })} /></label>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </fieldset>

        <fieldset disabled={Boolean(busy)} hidden={tab !== 'network'}>
          <div className="company-admin-repeater-stack">
            {bundle.network.map((node, index) => (
              <div key={node.id} className="company-admin-compact-node">
                <span className="company-admin-compact-code">{index === 0 ? '总部' : String(index + 1).padStart(2, '0')}</span>
                <input type="text" maxLength={40} required={tab === 'network'} value={node.region} onChange={(event) => updateNode(index, { region: event.target.value })} placeholder="区域" />
                <input type="text" maxLength={120} required={tab === 'network'} value={node.locations} onChange={(event) => updateNode(index, { locations: event.target.value })} placeholder="城市" />
                <div className="company-admin-repeater-tools">
                  <button type="button" className="company-admin-secondary" disabled={index === 0} onClick={() => moveNode(index, -1)}>↑</button>
                  <button type="button" className="company-admin-secondary" disabled={index === bundle.network.length - 1} onClick={() => moveNode(index, 1)}>↓</button>
                  <button type="button" className="company-admin-danger" onClick={() => removeNode(index)}>删除</button>
                </div>
              </div>
            ))}
          </div>
        </fieldset>
      </form>
    </main>
  );
}
