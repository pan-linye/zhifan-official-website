import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { AdminToast, SlidingTabs, useSaveShortcut } from './AdminWidgets';
import { MailSettings } from './MailSettings';

type Handling = 'new' | 'in_progress' | 'done';
type EmailState = 'sending' | 'sent' | 'failed' | 'unconfigured' | 'unknown';
type Inquiry = {
  id: string; receivedAt: string; updatedAt: string; version: number;
  contact: { name: string; phone: string; organization: string; cooperation: string; message: string };
  status: Handling; note: string;
  email: { status: EmailState; recipient: string; attempts: number; attemptedAt?: string; sentAt?: string };
};
type Summary = Omit<Inquiry, 'contact' | 'note'> & { contact: Omit<Inquiry['contact'], 'message'>; excerpt: string };
type InboxResponse = { inquiries?: Summary[]; inquiry?: Inquiry; total?: number; newCount?: number };
type Props = {
  api: (path: string, options?: RequestInit) => Promise<any>;
  active: boolean;
  authenticated: boolean;
  initialMailOpen?: boolean;
  onDirtyChange: Dispatch<SetStateAction<boolean>>;
  onBusyChange: Dispatch<SetStateAction<boolean>>;
  onNewCountChange?: (count: number) => void;
};

const handlingLabels: Record<Handling, string> = { new: '待处理', in_progress: '处理中', done: '已完成' };
const emailLabels: Record<EmailState, string> = { sending: '发送中', sent: '已发通知', failed: '未确认', unconfigured: '未发邮件', unknown: '待确认' };
const formatTime = (value: string) => new Date(value).toLocaleString('zh-CN', { hour12: false, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });

export function InquiryInbox({ api, active, authenticated, initialMailOpen = false, onDirtyChange, onBusyChange, onNewCountChange }: Props) {
  const [view, setView] = useState<'inbox' | 'mail'>(initialMailOpen ? 'mail' : 'inbox');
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
  const [mailDirty, setMailDirty] = useState(false);
  const [mailBusy, setMailBusy] = useState(false);

  const apiRef = useRef(api);
  apiRef.current = api;
  const lock = useRef(false);
  const operation = useRef(0);
  const mounted = useRef(true);

  const inboxDirty = Boolean(selected && (note !== selected.note || status !== selected.status));

  useEffect(() => { if (initialMailOpen) setView('mail'); }, [initialMailOpen]);
  useEffect(() => { onDirtyChange(inboxDirty || mailDirty); }, [inboxDirty, mailDirty, onDirtyChange]);
  useEffect(() => { onBusyChange(busy || mailBusy); }, [busy, mailBusy, onBusyChange]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; operation.current++; }; }, []);
  useEffect(() => () => { onDirtyChange(false); onBusyChange(false); }, [onDirtyChange, onBusyChange]);

  useSaveShortcut(active && view === 'inbox' && Boolean(selected), inboxDirty && !busy, () => { void save(); });

  useEffect(() => {
    if (!active || view !== 'inbox') return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setLoading(true);
      const params = new URLSearchParams({ q: query.trim(), status: filter, page: String(page) });
      void (apiRef.current(`inquiries?${params}`) as Promise<InboxResponse>).then((value) => {
        if (cancelled) return;
        const count = value.newCount || 0;
        setItems(value.inquiries || []);
        setTotal(value.total || 0);
        setNewCount(count);
        onNewCountChange?.(count);
        setLoading(false);
      }).catch((error: unknown) => {
        if (cancelled) return;
        setMessage(error instanceof Error ? error.message : '读取失败');
        setFailed(true);
        setLoading(false);
      });
    }, query ? 220 : 0);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [active, view, query, filter, page, revision, onNewCountChange]);

  async function open(id: string) {
    if (lock.current) return;
    if (inboxDirty && !window.confirm('当前备注尚未保存，确定离开？')) return;
    lock.current = true; setBusy(true); setMessage('');
    const currentOperation = ++operation.current;
    try {
      const value = await apiRef.current(`inquiries/${id}`) as InboxResponse;
      if (!mounted.current || operation.current !== currentOperation || !value.inquiry) return;
      setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note); setFailed(false);
    } catch (error) {
      if (mounted.current && operation.current === currentOperation) {
        setMessage(error instanceof Error ? error.message : '读取失败');
        setFailed(true);
      }
    } finally {
      if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); }
    }
  }

  function backToInbox() {
    if (inboxDirty && !window.confirm('当前备注尚未保存，确定返回？')) return;
    setSelected(null);
  }

  async function save(overrideStatus?: Handling) {
    if (!selected || lock.current || !authenticated) return;
    const targetStatus = overrideStatus ?? status;
    if (targetStatus === selected.status && note === selected.note) return;
    lock.current = true; setBusy(true); setMessage('');
    const currentOperation = ++operation.current;
    try {
      const value = await apiRef.current(`inquiries/${selected.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: targetStatus, note, version: selected.version }),
      }) as InboxResponse;
      if (!mounted.current || operation.current !== currentOperation || !value.inquiry) return;
      setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note);
      setMessage('已更新'); setFailed(false); setRevision((current) => current + 1);
    } catch (error) {
      if (!mounted.current || operation.current !== currentOperation) return;
      setMessage(error instanceof Error ? error.message : '保存失败'); setFailed(true);
    } finally {
      if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); }
    }
  }

  async function sendEmail() {
    if (!selected || lock.current || inboxDirty || selected.email.status === 'sent' || selected.email.status === 'sending') return;
    const uncertain = selected.email.attempts > 0;
    if (uncertain && !window.confirm('请先确认邮箱未收到后再补发，继续吗？')) return;
    lock.current = true; setBusy(true); setSending(true); setMessage('');
    const currentOperation = ++operation.current;
    try {
      const value = await apiRef.current(`inquiries/${selected.id}/send-email`, {
        method: 'POST',
        body: JSON.stringify({ version: selected.version, ...(uncertain ? { confirmUncertain: true } : {}) }),
      }) as InboxResponse;
      if (!mounted.current || operation.current !== currentOperation || !value.inquiry) return;
      setSelected(value.inquiry); setStatus(value.inquiry.status); setNote(value.inquiry.note);
      setFailed(value.inquiry.email.status !== 'sent');
      setMessage(value.inquiry.email.status === 'sent' ? '通知已发送' : '状态待确认');
      setRevision((current) => current + 1);
    } catch (error) {
      if (mounted.current && operation.current === currentOperation) {
        setMessage(error instanceof Error ? error.message : '发送失败'); setFailed(true);
      }
    } finally {
      if (mounted.current && operation.current === currentOperation) { lock.current = false; setBusy(false); setSending(false); }
    }
  }

  function switchView(next: 'inbox' | 'mail') {
    if (next === view || busy || mailBusy) return;
    if (view === 'mail' && mailDirty && !window.confirm('邮件设置尚未保存，确定离开？')) return;
    if (next === 'mail') setSelected(null);
    setView(next);
  }

  const exportParams = new URLSearchParams({ q: query.trim(), status: filter });

  return (
    <main className="company-admin-page" hidden={!active} aria-label="合作咨询">
      {active && view === 'inbox' && <AdminToast message={message} error={failed} onDismiss={() => setMessage('')} />}

      {!selected ? (
        <>
          <header className="company-admin-topbar">
            <div className="company-admin-topbar__title">
              <h1>合作咨询</h1>
              <SlidingTabs
                items={[
                  { id: 'inbox', label: '收件箱', badge: newCount, dirty: inboxDirty },
                  { id: 'mail', label: '邮件通知', dirty: mailDirty },
                ]}
                activeId={view}
                ariaLabel="咨询与通知"
                variant="filter"
                disabled={busy || mailBusy}
                onSelect={switchView}
              />
            </div>
            {view === 'inbox' && (
              <div className="company-admin-topbar__actions">
                <SlidingTabs
                  items={[
                    { id: 'all', label: '全部' },
                    { id: 'new', label: '待处理' },
                    { id: 'in_progress', label: '处理中' },
                    { id: 'done', label: '已完成' },
                  ]}
                  activeId={filter}
                  ariaLabel="状态筛选"
                  variant="filter"
                  onSelect={(val) => { setFilter(val); setPage(1); }}
                />
                <input type="search" className="company-admin-search-inline" aria-label="搜索需求" placeholder="搜索…" maxLength={100} value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} />
                <a className="company-admin-secondary" href={`/api/news/admin/inquiries/export?${exportParams}`} download>导出 CSV</a>
              </div>
            )}
          </header>

          {view === 'inbox' ? (
            <>
              {!loading && items.length === 0 ? (
                <p className="company-admin-empty">暂无合作咨询</p>
              ) : (
                <ul className="company-admin-ledger">
                  {items.map((item) => (
                    <li key={item.id}>
                      <button type="button" className="company-admin-ledger__row" disabled={busy} onClick={() => { void open(item.id); }}>
                        <i className={`company-admin-status-dot is-${item.status}`} aria-hidden="true" />
                        <strong className="company-admin-ledger__main">{item.contact.name}{item.contact.organization ? ` · ${item.contact.organization}` : ''}</strong>
                        <span className="company-admin-ledger__sub">{item.contact.cooperation || item.excerpt}</span>
                        <time className="company-admin-ledger__date" dateTime={item.receivedAt}>{formatTime(item.receivedAt)}</time>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {total > 30 && (
                <div className="company-admin-pagination">
                  <button type="button" disabled={page === 1 || loading} onClick={() => setPage((current) => current - 1)}>上一页</button>
                  <span>{page} / {Math.ceil(total / 30)}</span>
                  <button type="button" disabled={page * 30 >= total || loading} onClick={() => setPage((current) => current + 1)}>下一页</button>
                </div>
              )}
            </>
          ) : (
            <MailSettings api={api} active={active && view === 'mail'} authenticated={authenticated} onDirtyChange={setMailDirty} onBusyChange={setMailBusy} />
          )}
        </>
      ) : (
        <section aria-label="咨询详情">
          <header className="company-admin-topbar">
            <button type="button" className="company-admin-back" onClick={backToInbox}>← 合作咨询</button>
            <div className="company-admin-topbar__actions">
              <SlidingTabs
                items={[
                  { id: 'new', label: '待处理' },
                  { id: 'in_progress', label: '处理中' },
                  { id: 'done', label: '已完成' },
                ]}
                activeId={status}
                ariaLabel="切换处理状态"
                variant="filter"
                disabled={busy}
                onSelect={(st) => {
                  setStatus(st);
                  if (note === selected.note && st !== selected.status) void save(st);
                }}
              />
              {selected.email.status !== 'sent' && (
                <button type="button" className="company-admin-secondary" disabled={busy || inboxDirty || selected.email.status === 'sending'} onClick={() => { void sendEmail(); }}>
                  {sending ? '发送中…' : '邮件通知'}
                </button>
              )}
              <button type="button" className="company-admin-primary" disabled={busy || !inboxDirty} onClick={() => { void save(); }}>保存</button>
            </div>
          </header>

          <div className="company-admin-focused-form">
            <dl className="company-admin-inquiry-facts">
              <div><dt>联系人</dt><dd>{selected.contact.name}</dd></div>
              <div><dt>电话</dt><dd><a href={`tel:${selected.contact.phone.replace(/[^+\d]/g, '')}`}>{selected.contact.phone}</a></dd></div>
              <div><dt>单位</dt><dd>{selected.contact.organization || '—'}</dd></div>
              <div><dt>方向 / 时间</dt><dd>{selected.contact.cooperation || '咨询'} · {formatTime(selected.receivedAt)}（{emailLabels[selected.email.status]}）</dd></div>
            </dl>
            <p className="company-admin-inquiry-message">{selected.contact.message}</p>
            <label>备注<textarea name="internalNote" maxLength={4000} rows={2} value={note} onChange={(event) => setNote(event.target.value)} /></label>
          </div>
        </section>
      )}
    </main>
  );
}
