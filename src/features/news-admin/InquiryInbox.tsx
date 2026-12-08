import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';

type Handling = 'new' | 'in_progress' | 'done';
type EmailState = 'sending' | 'sent' | 'failed' | 'unconfigured' | 'unknown';
type Inquiry = {
  id: string; receivedAt: string; updatedAt: string; version: number;
  contact: { name: string; phone: string; organization: string; cooperation: string; message: string };
  status: Handling; note: string;
  email: { status: EmailState; recipient: string; attempts: number; attemptedAt?: string; sentAt?: string };
};
type Summary = Omit<Inquiry, 'contact' | 'note'> & { contact: Omit<Inquiry['contact'], 'message'>; excerpt: string };
type HandlingDraft = Pick<Inquiry, 'status' | 'note'>;
type HandlingField = keyof HandlingDraft;
type Conflict = {
  baseline: Inquiry; mine: HandlingDraft; latest?: Inquiry;
  fields: HandlingField[]; choices: Partial<Record<HandlingField, 'mine' | 'latest'>>; loadError?: string;
};
type InboxResponse = { inquiries?: Summary[]; inquiry?: Inquiry; total?: number; newCount?: number };
type Props = {
  api: (path: string, options?: RequestInit) => Promise<InboxResponse>;
  active: boolean;
  authenticated: boolean;
  onDirtyChange: Dispatch<SetStateAction<boolean>>;
  onBusyChange: Dispatch<SetStateAction<boolean>>;
  onOpenMailSettings: () => void;
};
const handlingLabels: Record<Handling, string> = { new: '待处理', in_progress: '处理中', done: '已完成' };
const emailLabels: Record<EmailState, string> = { sending: '发送中', sent: '已发送', failed: '未确认发送', unconfigured: '未发送', unknown: '状态待确认' };
const fieldLabels: Record<HandlingField, string> = { status: '处理状态', note: '内部备注' };
const displayField = (value: HandlingDraft, field: HandlingField) => field === 'status' ? handlingLabels[value.status] : value.note || '（未填写）';
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function InquiryInbox({ api, active, authenticated, onDirtyChange, onBusyChange, onOpenMailSettings }: Props) {
  const [items, setItems] = useState<Summary[]>([]);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | Handling>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [newCount, setNewCount] = useState(0);
  const [selected, setSelected] = useState<Inquiry | null>(null);
  const [status, setStatus] = useState<Handling>('new');
  const [note, setNote] = useState('');
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  const [conflict, setConflict] = useState<Conflict | null>(null);
  const apiRef = useRef(api);
  apiRef.current = api;
  const lock = useRef(false);
  const operation = useRef(0);
  const mounted = useRef(true);
  const previousAuthentication = useRef(authenticated);
  const detailRef = useRef<HTMLElement>(null);
  const conflictRef = useRef<HTMLElement>(null);
  const dirty = Boolean(selected && (note !== selected.note || status !== selected.status));
  const conflictBlocked = Boolean(conflict && (!conflict.latest || conflict.loadError || conflict.fields.some((field) => !conflict.choices[field])));
  useEffect(() => { onDirtyChange(dirty || conflictBlocked); }, [dirty, conflictBlocked, onDirtyChange]);
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; operation.current++; }; }, []);
  useEffect(() => () => { onDirtyChange(false); onBusyChange(false); }, [onDirtyChange, onBusyChange]);
  useEffect(() => {
    if (authenticated && !previousAuthentication.current) { setMessage('登录已恢复，未保存的处理记录已保留。'); setFailed(false); }
    previousAuthentication.current = authenticated;
  }, [authenticated]);
  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ q: query.trim(), status: filter, page: String(page) });
      void apiRef.current(`inquiries?${params}`).then((value) => {
        if (cancelled) return;
        setItems(value.inquiries || []); setTotal(value.total || 0); setNewCount(value.newCount || 0);
        setLoading(false);
      }).catch((error: unknown) => {
        if (cancelled) return;
        setMessage(error instanceof Error ? error.message : '需求暂时无法读取。'); setFailed(true); setLoading(false);
      });
    }, query ? 250 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [active, query, filter, page, revision]);
  useEffect(() => {
    if (!active || !items.some((item) => item.email.status === 'sending')) return;
    const timer = window.setTimeout(() => setRevision((current) => current + 1), 4000);
    return () => window.clearTimeout(timer);
  }, [active, items]);
  useEffect(() => {
    if (!active || busy || conflict || !selected || selected.email.status !== 'sending') return;
    let cancelled = false;
    const currentOperation = operation.current;
    const timer = window.setTimeout(() => {
      void apiRef.current(`inquiries/${selected.id}`).then((value) => {
        if (cancelled || lock.current || currentOperation !== operation.current || !value.inquiry) return;
        const inquiry = value.inquiry;
        const email = inquiry.email;
        setSelected((current) => current?.id === selected.id && inquiry.version >= current.version ? { ...current, email, ...(current.note === inquiry.note && current.status === inquiry.status ? { version: inquiry.version, updatedAt: inquiry.updatedAt } : {}) } : current);
        setItems((current) => current.map((item) => item.id === selected.id ? { ...item, email } : item));
      }).catch(() => { /* A manual refresh remains available after a connection failure. */ });
    }, 3000);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [active, selected, busy, conflict]);

  function revealConflict() {
    requestAnimationFrame(() => {
      if (!mounted.current) return;
      conflictRef.current?.focus({ preventScroll: true });
      conflictRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'nearest' });
    });
  }
  async function recoverConflict(baseline: Inquiry, mine: HandlingDraft, currentOperation: number) {
    const recovery: Conflict = { baseline, mine, fields: [], choices: {} };
    setConflict(recovery);
    try {
      const value = await apiRef.current(`inquiries/${baseline.id}`);
      if (!mounted.current || operation.current !== currentOperation) return;
      if (!value.inquiry || value.inquiry.id !== baseline.id) throw new Error('需求最新内容暂时无法读取。');
      const latest = value.inquiry;
      const merged: HandlingDraft = { status: latest.status, note: latest.note };
      const fields: HandlingField[] = [];
      for (const field of Object.keys(fieldLabels) as HandlingField[]) {
        if (mine[field] === baseline[field]) continue;
        Object.assign(merged, { [field]: mine[field] });
        if (latest[field] !== baseline[field] && latest[field] !== mine[field]) fields.push(field);
      }
      setSelected(latest); setStatus(merged.status); setNote(merged.note);
      setConflict(fields.length ? { ...recovery, latest, fields } : null);
      setMessage(fields.length ? '其他窗口也修改了以下内容，请选择要保留的版本。其余修改已合并。' : merged.note === latest.note && merged.status === latest.status ? '已核对最新记录，当前内容已经保存，无需再次保存。' : '已合并最新记录，你的修改尚未保存。请检查后再次保存。');
      setFailed(Boolean(fields.length)); setRevision((current) => current + 1);
    } catch (error) {
      if (!mounted.current || operation.current !== currentOperation) return;
      setConflict({ ...recovery, loadError: error instanceof Error ? error.message : '最新记录暂时无法读取。' });
      setMessage('最新记录暂时无法读取，你的修改已保留。请重新获取后继续。'); setFailed(true);
    }
    revealConflict();
  }
  async function retryConflict() {
    if (lock.current || !conflict || !authenticated) return;
    lock.current = true; setBusy(true);
    const currentOperation = ++operation.current;
    try { await recoverConflict(conflict.baseline, conflict.mine, currentOperation); }
    finally { if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); } }
  }
  function chooseConflict(field: HandlingField, choice: 'mine' | 'latest') {
    if (lock.current || !conflict?.latest) return;
    const value = conflict[choice]!;
    if (field === 'status') setStatus(value.status);
    else setNote(value.note);
    setConflict((current) => current ? { ...current, choices: { ...current.choices, [field]: choice } } : current);
  }

  async function open(id: string, reload = false) {
    if (lock.current || (!reload && selected?.id === id)) return;
    if ((dirty || conflictBlocked) && !window.confirm('当前处理记录尚未保存，确定放弃当前修改并重新载入或查看其他需求？')) return;
    lock.current = true; setBusy(true); setMessage('');
    const currentOperation = ++operation.current;
    try {
      const value = await apiRef.current(`inquiries/${id}`);
      if (!mounted.current || operation.current !== currentOperation) return;
      if (!value.inquiry) throw new Error('需求暂时无法读取。');
      setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note); setConflict(null); setFailed(false);
      if (!reload) requestAnimationFrame(() => {
        if (matchMedia('(max-width: 720px)').matches) detailRef.current?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
      });
    } catch (error) { if (mounted.current && operation.current === currentOperation) { setMessage(error instanceof Error ? error.message : '读取失败。'); setFailed(true); } }
    finally { if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); } }
  }
  async function save() {
    if (!selected || lock.current || conflictBlocked || !dirty || !authenticated) return;
    lock.current = true; setBusy(true); setMessage('');
    const currentOperation = ++operation.current;
    const baseline = selected;
    const mine = { status, note };
    try {
      const value = await apiRef.current(`inquiries/${selected.id}`, { method: 'PUT', body: JSON.stringify({ status, note, version: selected.version }) });
      if (!mounted.current || operation.current !== currentOperation) return;
      if (!value.inquiry) throw new Error('保存结果无法确认，输入已保留。');
      setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note); setConflict(null);
      setMessage('处理记录已保存。'); setFailed(false); setRevision((current) => current + 1);
    } catch (error) {
      if (!mounted.current || operation.current !== currentOperation) return;
      if (error instanceof Error && 'status' in error && error.status === 409) await recoverConflict(baseline, mine, currentOperation);
      else { setMessage(error instanceof Error ? error.message : '保存失败，输入已保留。'); setFailed(true); }
    }
    finally { if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); } }
  }
  async function sendEmail() {
    if (!selected || lock.current || dirty || conflictBlocked || selected.email.status === 'sent' || selected.email.status === 'sending') return;
    const uncertain = selected.email.attempts > 0;
    if (uncertain && !window.confirm('上次邮件的发送结果未确认。请先检查收件邮箱，确认没有收到后再补发，是否继续？')) return;
    const id = selected.id;
    lock.current = true; setBusy(true); setSending(true); setMessage('');
    const currentOperation = ++operation.current;
    try {
      const value = await apiRef.current(`inquiries/${id}/send-email`, { method: 'POST', body: JSON.stringify({ version: selected.version, ...(uncertain ? { confirmUncertain: true } : {}) }) });
      if (!mounted.current || operation.current !== currentOperation) return;
      if (!value.inquiry) throw new Error('发送结果暂未确认，请先核对邮箱与后台状态。');
      setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note); setConflict(null);
      setFailed(value.inquiry.email.status !== 'sent');
      setMessage(value.inquiry.email.status === 'sent' ? '邮件服务器已接收，请在收件邮箱中确认。' : '本次发送未确认，请先检查收件邮箱。需求已保留。');
      setRevision((current) => current + 1);
    } catch (error) {
      if (!mounted.current || operation.current !== currentOperation) return;
      setMessage(error instanceof Error ? error.message : '发送结果暂未确认，请先核对邮箱与后台状态。'); setFailed(true);
      try {
        const value = await apiRef.current(`inquiries/${id}`);
        if (!mounted.current || operation.current !== currentOperation) return;
        if (value.inquiry) { setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note); setConflict(null); }
      } catch { /* Manual reload can reconcile a disconnected send without resending. */ }
      setRevision((current) => current + 1);
    } finally { if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); setSending(false); } }
  }

  return <main className="company-admin-workspace company-admin-inquiries" hidden={!active} aria-label="合作需求管理">
    <aside className="company-admin-library">
      <div className="company-admin-library-heading"><h1>合作需求<span>{newCount} 待处理</span></h1><button type="button" className="company-admin-secondary" disabled={loading || busy} onClick={() => { setMessage(''); setRevision((current) => current + 1); }}>刷新</button></div>
      <input type="search" className="company-admin-search" aria-label="搜索合作需求" placeholder="搜索姓名、电话、单位或需求" maxLength={100} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
      <div className="company-admin-filters" aria-label="需求状态">{(['all', 'new', 'in_progress', 'done'] as const).map((value) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => { setFilter(value); setPage(1); }}>{value === 'all' ? '全部' : handlingLabels[value]}</button>)}</div>
      <div aria-busy={loading} className="company-admin-inquiry-list">
        {loading && <p className="company-admin-list-loading" role="status">正在更新需求…</p>}
        <ul className="company-admin-articles">{items.map((item) => <li key={item.id}><button type="button" aria-current={selected?.id === item.id ? 'true' : undefined} disabled={busy} onClick={() => { void open(item.id); }}>
          <span className="company-admin-article-meta"><time dateTime={item.receivedAt}>{formatTime(item.receivedAt)}</time><span className={`company-admin-badge company-admin-badge--${item.status}`}>{handlingLabels[item.status]}</span></span>
          <strong>{item.contact.name}{item.contact.organization ? ` · ${item.contact.organization}` : ''}</strong><span className="company-admin-inquiry-excerpt">{item.excerpt}</span>
          <span className="company-admin-article-source">{item.contact.cooperation || '合作咨询'} · 通知：{emailLabels[item.email.status]}</span>
        </button></li>)}</ul>
        {!loading && items.length === 0 && <p className="company-admin-empty">{query || filter !== 'all' ? '没有符合条件的需求。' : '还没有收到合作需求。'}</p>}
      </div>
      {total > 30 && <div className="company-admin-pagination"><button type="button" disabled={page === 1 || loading} onClick={() => setPage((current) => current - 1)}>上一页</button><span>{page} / {Math.ceil(total / 30)}</span><button type="button" disabled={page * 30 >= total || loading} onClick={() => setPage((current) => current + 1)}>下一页</button></div>}
    </aside>
    <section ref={detailRef} className="company-admin-editor-area company-admin-inquiry-detail" aria-label="需求详情">
      <div className="company-admin-editor-heading"><div><p className="company-admin-eyebrow">COOPERATION INBOX</p><h2>{selected ? selected.contact.name : '需求详情'}{dirty && <span className="company-admin-unsaved">未保存</span>}</h2></div>{selected && <button type="button" className="company-admin-secondary" disabled={busy} onClick={() => { void open(selected.id, true); }}>重新载入</button>}</div>
      {message && <div className={`company-admin-notice${failed ? ' company-admin-notice--error' : ''}`} role={failed ? 'alert' : 'status'}>{message}</div>}
      {selected ? <div className="company-admin-inquiry-body" key={selected.id}>
        {conflict && <section ref={conflictRef} className="company-admin-conflict" tabIndex={-1} aria-labelledby="inquiry-conflict-title">
          <h3 id="inquiry-conflict-title">{conflict.loadError ? '重新获取最新记录' : !conflict.latest ? '保留你的修改' : '处理编辑冲突'}</h3>
          {conflict.loadError ? <><p>{conflict.loadError}</p><button type="button" className="company-admin-secondary" disabled={busy || !authenticated} onClick={() => { void retryConflict(); }}>重新获取最新记录</button></>
            : !conflict.latest ? <p role="status">正在读取最新记录，你的修改已保留…</p>
            : <>{conflict.fields.map((field) => <fieldset key={field} disabled={busy}><legend>{fieldLabels[field]}</legend><div className="company-admin-conflict-options">{(['mine', 'latest'] as const).map((choice) => <label key={choice}><span><input type="radio" name={`inquiry-conflict-${field}`} aria-label={`${fieldLabels[field]}：${choice === 'mine' ? '我的修改' : '最新内容'}`} checked={conflict.choices[field] === choice} onChange={() => chooseConflict(field, choice)} />{choice === 'mine' ? '我的修改' : '最新内容'}</span><p>{displayField(conflict[choice]!, field)}</p></label>)}</div></fieldset>)}<p className="company-admin-conflict-progress" role="status">{conflictBlocked ? '请选择每一项要保留的内容。' : dirty ? '冲突已处理，请检查下方记录后保存。' : '已采用最新记录，无需再次保存。'}</p></>}
        </section>}
        <div className="company-admin-editor">
          <dl className="company-admin-inquiry-facts"><div><dt>收到时间</dt><dd><time dateTime={selected.receivedAt}>{formatTime(selected.receivedAt)}</time></dd></div><div><dt>联系电话</dt><dd><a href={`tel:${selected.contact.phone.replace(/[^+\d]/g, '')}`}>{selected.contact.phone}</a></dd></div><div><dt>单位或团队</dt><dd>{selected.contact.organization || '未填写'}</dd></div><div><dt>合作方向</dt><dd>{selected.contact.cooperation || '未填写'}</dd></div></dl>
          <h3 className="company-admin-inquiry-label">项目需求</h3><p className="company-admin-inquiry-message">{selected.contact.message}</p>
          <div className={`company-admin-mail-state company-admin-mail-state--${selected.email.status}`}><span className="company-admin-mail-dot" aria-hidden="true" /><div><strong>邮件通知 · {emailLabels[selected.email.status]}</strong>{selected.email.recipient && <span>{selected.email.recipient}</span>}{selected.email.sentAt && <time dateTime={selected.email.sentAt}>{formatTime(selected.email.sentAt)}</time>}{selected.email.status === 'unconfigured' && <span>需求已保存，可在设置邮件服务后手动发送。</span>}{['failed', 'unknown'].includes(selected.email.status) && <span>请先检查收件邮箱，确认未收到后再补发。</span>}{selected.email.status === 'sent' && <span>邮件服务器已接收。</span>}<div className="company-admin-inquiry-mail-actions">{selected.email.status !== 'sent' && <button type="button" className="company-admin-secondary" disabled={busy || dirty || conflictBlocked || selected.email.status === 'sending'} onClick={() => { void sendEmail(); }}>{sending && <span className="company-admin-spinner" />}{sending || selected.email.status === 'sending' ? '发送中…' : selected.email.attempts ? '核对后补发' : '发送邮件'}</button>}<button type="button" className="company-admin-mail-settings-link" onClick={onOpenMailSettings}>邮件设置 →</button></div>{(dirty || conflictBlocked) && selected.email.status !== 'sent' && <span>先保存处理记录，再发送邮件。</span>}</div></div>
          <form className="company-admin-inquiry-form" onSubmit={(event) => { event.preventDefault(); void save(); }}><fieldset disabled={busy || conflictBlocked}><label>处理状态<select name="handlingStatus" value={status} onChange={(event) => setStatus(event.target.value as Handling)}>{Object.entries(handlingLabels).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label><label>内部备注<textarea name="internalNote" maxLength={4000} rows={4} placeholder="记录跟进情况，仅管理员可见" value={note} onChange={(event) => setNote(event.target.value)} /></label></fieldset><div className="company-admin-inquiry-actions"><span>仅管理员可见</span><button type="submit" className="company-admin-primary" disabled={busy || conflictBlocked || !dirty}>{busy && <span className="company-admin-spinner" />}保存处理记录</button></div></form>
        </div>
      </div> : <div className="company-admin-inquiry-placeholder">从左侧选择一份需求，查看完整内容和处理进度。</div>}
    </section>
  </main>;
}

