import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { company, cooperationChannels, primaryServices, serviceSectionHref } from '../../data/site';
import { media, referenceBanners } from '../../data/media';
import { MediaImage } from '../../components/Media';
import { PageHero } from '../../components/PageHero';
import { useMotionPreference } from '../../components/MotionPreference';
import { PageTabs } from '../../components/PageTabs';
import { CompanyNews } from './CompanyNews';
import { alliance, companyTabs, contactTabs, introduction, messageDraftKey, milestones, network } from './content';
import './company.css';

function Banner({ title, contact = false }: { title: string; contact?: boolean }) {
  const image = referenceBanners[contact ? 'contact' : 'company'] || media.innerBanner;
  return <PageHero className="company-banner" title={title} english={contact ? 'COOPERATION' : company.english} image={image} centered overlay="linear-gradient(100deg,rgba(9,38,70,.26),rgba(8,51,76,.12))" />;
}

function Tabs({ current, contact = false }: { current: string; contact?: boolean }) {
  return <PageTabs label={contact ? '合作联系栏目' : '关于智帆栏目'} className="company-tabs" activeKey={current}>
    {(contact ? contactTabs : companyTabs).map((tab) => <a key={tab.key} href={tab.href} aria-current={current === tab.key ? 'page' : undefined}>{tab.title}</a>)}
    <a className="company-breadcrumb" href="/" aria-label="返回首页"><span aria-hidden="true">⌂</span> 首页</a>
  </PageTabs>;
}

function PageContent({ activeKey, label, children }: { activeKey: string; label: string; children: ReactNode }) {
  const { reduced } = useMotionPreference();
  const content = useRef<HTMLDivElement>(null);
  const previous = useRef(activeKey);
  const transition = useRef<Animation | null>(null);

  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const interrupted = transition.current?.playState === 'running';
    const visible = interrupted ? getComputedStyle(element) : null;
    const from = visible ? { opacity: visible.opacity, transform: visible.transform } : { opacity: '.76', transform: 'translate3d(0, 5px, 0)' };
    transition.current?.cancel();
    transition.current = null;
    delete element.dataset.transitioning;
    const changed = previous.current !== activeKey;
    previous.current = activeKey;
    if (reduced || !changed) return;

    // Only the panel moves. Retarget from its visible state if another column
    // is chosen before the previous transition finishes.
    element.dataset.transitioning = 'true';
    const animation = element.animate([from, { opacity: '1', transform: 'translate3d(0, 0, 0)' }], { duration: 200, easing: 'cubic-bezier(.22,.61,.36,1)' });
    transition.current = animation;
    animation.onfinish = () => {
      if (transition.current !== animation) return;
      transition.current = null;
      delete element.dataset.transitioning;
    };
  }, [activeKey, reduced]);

  useLayoutEffect(() => () => transition.current?.cancel(), []);

  return <div ref={content} className="company-page-content" aria-label={label}>{children}</div>;
}

function Heading({ english, children, centered = false }: { english: string; children: ReactNode; centered?: boolean }) {
  return <div className={'company-heading' + (centered ? ' company-heading-centered' : '')}><p>{english}</p><h2>{children}</h2><span aria-hidden="true" /></div>;
}

function ProjectLink({ label = '提交合作需求' }: { label?: string }) {
  return <a className="company-outline-link" href="/message.html">{label} <span aria-hidden="true">→</span></a>;
}

function BusinessOverview() {
  return <section className="company-overview container">
    <Heading english="OUR BUSINESS" centered>连接创作全程</Heading>
    <div className="company-business-list">{primaryServices.map((service, index) => <a className="company-business" href={serviceSectionHref(service.id)} key={service.id}>
      <span className="company-business-number">{String(index + 1).padStart(2, '0')}</span>
      <div><h3>{service.title}</h3><p>{service.description}</p></div><span className="company-business-arrow" aria-hidden="true">→</span>
    </a>)}</div>
  </section>;
}

function Network() {
  return <section className="company-history company-network"><div className="container company-network-layout">
    <div><Heading english="OUR NETWORK">以海南为总部，连接全国资源</Heading><p className="company-network-intro">围绕校企合作、内容制作、出海渠道与技术研发，构建跨区域协作网络。</p></div>
    <ul className="company-network-list">{network.map((node) => <li key={node.region}><h3>{node.region}</h3><p>{node.locations}</p><span>{node.focus}</span></li>)}</ul>
  </div></section>;
}

function CooperationChannels() {
  return <section className="company-overview company-cooperation container">
    <Heading english="OPEN PARTNERSHIP" centered>四类合作，共享创作可能</Heading>
    <div className="company-cooperation-list">{cooperationChannels.map((channel, index) => <section className="company-cooperation-channel" id={channel.id} key={channel.id} aria-labelledby={'company-channel-' + channel.id}>
      <span className="company-business-number">{String(index + 1).padStart(2, '0')}</span>
      <div><h3 id={'company-channel-' + channel.id}>{channel.title}</h3><p>{channel.description}</p><ul>{channel.items.map((item) => <li key={item}>{item}</li>)}</ul></div>
      <ProjectLink label="提交合作需求" />
    </section>)}</div>
  </section>;
}

function Partnership() {
  return <>
    <section className="company-about"><div className="container company-about-layout company-alliance-layout">
      <div className="company-about-copy"><Heading english="OUR ECOSYSTEM">{alliance.name}</Heading><p>{alliance.description}</p>
        <p className="company-alliance-facts">{alliance.established}<br />{alliance.foundingMembers}</p>
      </div>
      <figure className="company-alliance-image"><MediaImage className="company-image-frame" src={alliance.image} alt="企业介绍中的海南园区景观" loading="lazy" width={1200} height={800} /></figure>
    </div></section>
    <section className="company-overview container company-alliance-directions">
      <Heading english="THREE DIRECTIONS" centered>连接内容、渠道与产业资源</Heading>
      <ul className="company-direction-list">{alliance.directions.map((direction) => <li key={direction.title}><h3>{direction.title}</h3><p>{direction.description}</p></li>)}</ul>
      <p className="company-alliance-principles">{alliance.principles.join(' · ')}</p>
    </section>
    <CooperationChannels />
    <section className="company-collaboration-footer"><div className="container"><p>期待与您，一起把好故事带到全球。</p><ProjectLink /></div></section>
  </>;
}

export type CompanySection = 'about' | 'history' | 'news' | 'partners';

function History() {
  return <>
    <section className="company-milestones container" id="company-history" aria-labelledby="company-history-title">
      <div className="company-milestones-intro"><p className="company-eyebrow">OUR JOURNEY</p><h2 id="company-history-title">一起拓展创作的边界</h2><p>从海南出发，连接人才、技术与全球内容市场。</p></div>
      <ol className="company-milestone-list">{milestones.map((milestone) => <li key={milestone.date}>
        <time dateTime={milestone.date}>{milestone.label}</time><div><h3>{milestone.title}</h3><p>{milestone.description}</p><a className="more-link" href="/hzhb.html">了解产业生态 <span aria-hidden="true">→</span></a></div>
      </li>)}</ol>
    </section>
    <Network />
  </>;
}

export function CompanyPage({ section }: { section: CompanySection }) {
  const current = section;
  const titles: Record<CompanySection, string> = { about: '关于我们', history: '发展节点', news: '新闻动态', partners: '生态合作' };
  return <div className="company-page"><Banner title={titles[current]} /><Tabs current={current} />
    <PageContent activeKey={`${current}:${window.location.pathname}`} label={titles[current]}>
    {current === 'partners' ? <Partnership /> : current === 'history' ? <History /> : current === 'news' ? <CompanyNews /> : <>
      <section className="company-about"><div className="container company-about-layout">
        <div className="company-about-copy"><Heading english="ABOUT US">{company.name}</Heading><p>{introduction}</p><p className="company-about-tagline">{company.tagline}</p></div>
        <figure className="company-video company-office"><MediaImage className="company-image-frame" src={media.companyPoster} alt={media.companyPosterAlt} loading="lazy" width={1200} height={800} /><figcaption>{media.companyPosterCaption}</figcaption></figure>
      </div></section>
      <BusinessOverview />
      <CompanyNews compact />
      <section className="company-technology-link"><div className="container"><div><p className="company-eyebrow">CONNECTED BY TECHNOLOGY</p><h2>把教学、创作与发行连在一起</h2><p>以戏笙系列平台、NOVADRAMAS 与戏盒子，支撑从学习到内容制作的协作。</p></div><a className="company-outline-link" href="/platforms.html">探索技术平台 <span aria-hidden="true">→</span></a></div></section>
      <section className="company-vision container"><Heading english="OUR VISION" centered>{company.vision}</Heading><a className="company-outline-link" href="/hzhb.html">探索合作方向 <span aria-hidden="true">→</span></a></section>
    </>}
    </PageContent>
  </div>;
}

interface MessageDraft { name: string; phone: string; organization: string; cooperation: string; message: string }
type MessageSubmission = { content: string; id: string };
type MessageSnapshot = { draft: MessageDraft; submission: MessageSubmission | null; sent: boolean; updatedAt: number };
type DraftStorage = 'local' | 'session' | 'memory';
type DraftErrors = Partial<Record<keyof MessageDraft, string>>;
const emptyDraft: MessageDraft = { name: '', phone: '', organization: '', cooperation: '', message: '' };
let memoryDraft: MessageSnapshot | undefined;
const fields: { key: keyof MessageDraft; label: string; placeholder: string; required?: boolean; maxLength: number }[] = [
  { key: 'name', label: '姓名', placeholder: '您的姓名', required: true, maxLength: 40 },
  { key: 'phone', label: '联系电话', placeholder: '方便联系的电话号码', required: true, maxLength: 30 },
  { key: 'organization', label: '单位或团队', placeholder: '单位、机构或团队名称', maxLength: 100 },
  { key: 'cooperation', label: '合作方向', placeholder: '如院校课程、影视定制、创作合作', maxLength: 100 },
  { key: 'message', label: '项目需求', placeholder: '请介绍项目目标、内容形式、时间安排等需求', required: true, maxLength: 2000 },
];

function messagePayload(draft: MessageDraft): MessageDraft {
  return Object.fromEntries(fields.map((field) => [field.key, draft[field.key].trim()])) as unknown as MessageDraft;
}

function parseDraft(raw: string | null): MessageSnapshot | null {
  try {
    const value: unknown = JSON.parse(raw || 'null');
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      const record = value as Record<string, unknown>;
      const draft = Object.fromEntries(fields.map((field) => [
        field.key, typeof record[field.key] === 'string' ? (record[field.key] as string).slice(0, field.maxLength) : '',
      ])) as unknown as MessageDraft;
      const snapshot = { draft, submission: null as MessageSubmission | null, sent: record.received === true, updatedAt: typeof record.updatedAt === 'number' && Number.isFinite(record.updatedAt) ? record.updatedAt : 0 };
      const pending = record.submission;
      if (pending && typeof pending === 'object' && !Array.isArray(pending)) {
        const { content, id } = pending as Record<string, unknown>;
        if (typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)
          && typeof content === 'string' && content === JSON.stringify(messagePayload(draft))) snapshot.submission = { content, id };
      }
      return snapshot;
    }
  } catch { /* 存储不可用或草稿无效时仍可继续填写。 */ }
  return null;
}

function readDraft(): MessageSnapshot {
  const candidates = memoryDraft ? [memoryDraft] : [];
  for (const kind of ['localStorage', 'sessionStorage'] as const) {
    try { const saved = parseDraft(window[kind].getItem(messageDraftKey)); if (saved) candidates.push(saved); }
    catch { /* An unavailable store must not prevent the other fallback. */ }
  }
  memoryDraft = candidates.sort((a, b) => b.updatedAt - a.updatedAt)[0] || { draft: { ...emptyDraft }, submission: null, sent: false, updatedAt: 0 };
  return memoryDraft;
}

function rememberDraft(draft: MessageDraft, submission: MessageSubmission | null, sent = false): MessageSnapshot {
  const pending = submission?.content === JSON.stringify(messagePayload(draft)) ? submission : null;
  memoryDraft = { draft: { ...draft }, submission: pending, sent, updatedAt: Math.max(Date.now(), (memoryDraft?.updatedAt || 0) + 1) };
  return memoryDraft;
}

function storeDraft(draft: MessageDraft, submission: MessageSubmission | null, sent = false): DraftStorage {
  const saved = rememberDraft(draft, submission, sent);
  const value = JSON.stringify({ ...saved.draft, ...(saved.submission ? { submission: saved.submission } : {}), ...(sent ? { received: true } : {}), updatedAt: saved.updatedAt });
  let result: DraftStorage = 'memory';
  try { window.localStorage.setItem(messageDraftKey, value); result = 'local'; } catch { /* Keep a tab-scoped fallback when local storage is full or denied. */ }
  try { window.sessionStorage.setItem(messageDraftKey, value); if (result === 'memory') result = 'session'; } catch { /* The in-memory snapshot still survives site navigation. */ }
  return result;
}

function FeedbackText({ text }: { text: string }) {
  const { reduced } = useMotionPreference();
  const [displayed, setDisplayed] = useState(text);
  const [visible, setVisible] = useState(Boolean(text));
  const displayedRef = useRef(text);
  const copyRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    let timer = 0;
    let frame = 0;
    const replace = () => {
      displayedRef.current = text;
      setDisplayed(text);
    };
    if (reduced || text === displayedRef.current || !displayedRef.current) {
      replace();
      setVisible(Boolean(text));
      return;
    }

    // Keep the outgoing words until they fade, and cancel pending replacements
    // when typing, validating again, or undoing changes the target state.
    setVisible(false);
    const duration = getComputedStyle(copyRef.current!).getPropertyValue('--duration-fast').trim();
    const milliseconds = Number.parseFloat(duration) * (duration.endsWith('ms') ? 1 : 1000);
    timer = window.setTimeout(() => {
      replace();
      if (text) frame = requestAnimationFrame(() => setVisible(true));
    }, Number.isFinite(milliseconds) ? milliseconds : 160);
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [text, reduced]);

  return <span className="company-feedback-text">
    <span className="company-feedback-accessible">{text}</span>
    <span ref={copyRef} className="company-feedback-copy" aria-hidden="true" data-visible={visible}>{displayed}</span>
  </span>;
}

function MessageForm() {
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [restored] = useState(readDraft);
  const [draft, setDraft] = useState<MessageDraft>(restored.draft);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [status, setStatus] = useState(() => restored.sent ? '已恢复这份已提交的需求，公司已收到原需求。' : restored.submission ? '已恢复上次尚未确认结果的需求，重试将核对原提交。' : Object.values(draft).some(Boolean) ? '已恢复此浏览器中的本地草稿，内容尚未发送。' : '');
  const [previous, setPrevious] = useState<MessageSnapshot | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(restored.sent);
  const honeypot = useRef<HTMLInputElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const submission = useRef<MessageSubmission | null>(restored.submission);
  const draftRef = useRef(draft);
  const pendingPersist = useRef<MessageSnapshot | null>(null);
  const hasContent = Object.values(draft).some(Boolean);

  function persistCurrent() {
    const pending = pendingPersist.current;
    if (!pending) return null;
    const storage = storeDraft(pending.draft, pending.submission, pending.sent);
    if (storage !== 'memory') pendingPersist.current = null;
    return storage;
  }
  function persistDraft(value: MessageDraft, receipt: MessageSubmission | null, received = false) {
    pendingPersist.current = rememberDraft(value, receipt, received);
    return persistCurrent()!;
  }
  useEffect(() => {
    if (sent || !pendingPersist.current) return;
    // Typing updates the memory snapshot immediately; serialize only after a pause.
    const timer = window.setTimeout(() => {
      const storage = persistCurrent();
      if (storage === 'memory' && Object.values(draftRef.current).some(Boolean)) setStatus('浏览器无法保存草稿，站内切换仍会保留。刷新或关闭前请下载需求文本留存。');
      else if (storage === 'session') setStatus('草稿暂存在当前标签页，关闭标签页前请下载需求文本留存。');
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, sent]);
  useEffect(() => {
    const flush = () => { persistCurrent(); };
    const hidden = () => { if (document.hidden) flush(); };
    const beforeLeave = (event: BeforeUnloadEvent) => {
      flush();
      const pending = pendingPersist.current;
      if (pending && !pending.sent && Object.values(pending.draft).some(Boolean)) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', beforeLeave);
    document.addEventListener('visibilitychange', hidden);
    return () => {
      flush();
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', beforeLeave);
      document.removeEventListener('visibilitychange', hidden);
      const controller = activeRequest.current;
      activeRequest.current = null;
      controller?.abort();
    };
  }, []);

  function focusName() {
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>('[name="name"]')?.focus({ preventScroll: true }));
  }
  function update(key: keyof MessageDraft, value: string) {
    const next = { ...draftRef.current, [key]: value };
    draftRef.current = next;
    pendingPersist.current = rememberDraft(next, submission.current);
    setDraft(next);
    setErrors((current) => ({ ...current, [key]: undefined }));
    setStatus('');
    setPrevious(null);
    setSent(false);
  }
  function validate() {
    const nextErrors: DraftErrors = {};
    if (!draft.name.trim()) nextErrors.name = '请填写您的姓名';
    if (!draft.phone.trim()) nextErrors.phone = '请填写联系电话';
    else if (!/^(?=.{6,30}$)(?:[+\d]|\(\d+\))[\d\s()+-]*$/.test(draft.phone.trim()) || draft.phone.replace(/\D/g, '').length < 7) nextErrors.phone = '请填写有效的联系电话';
    if (!draft.message.trim()) nextErrors.message = '请填写项目需求';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setStatus('请完善标注的必填信息。');
      const first = Object.keys(nextErrors)[0];
      const field = formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('[name="' + first + '"]');
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    return true;
  }
  function save() {
    const storage = persistDraft(draft, submission.current, sent);
    setErrors({});
    setStatus(storage === 'memory' ? `浏览器无法保存，站内切换仍会保留。刷新或关闭前请下载需求文本留存。${sent ? '公司已收到原需求。' : ''}`
      : sent ? `已将这份已提交的需求保存在${storage === 'session' ? '当前标签页' : '此浏览器'}中，公司已收到原需求。`
      : submission.current?.content === JSON.stringify(messagePayload(draft)) ? '草稿及上次提交标识已保留，发送结果仍待确认。'
      : storage === 'session' ? '草稿暂存在当前标签页，尚未发送给公司。' : '草稿已保存在此浏览器中，尚未发送给公司。');
  }
  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current || sent || !validate()) return;
    const payload = messagePayload(draft);
    const content = JSON.stringify(payload);
    if (submission.current?.content !== content) submission.current = { content, id: crypto.randomUUID() };
    const requestId = submission.current.id;
    const controller = new AbortController();
    activeRequest.current = controller;
    setSending(true);
    setPrevious(null);
    setStatus('正在发送合作需求…');
    // Keep the same receipt key after a refresh or route change when the response
    // is lost after the server has durably accepted the inquiry.
    persistDraft(draft, submission.current);
    const timeout = window.setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': requestId },
        body: JSON.stringify({ ...payload, website: honeypot.current?.value || '', requestId }),
        signal: controller.signal,
      });
      const result: { ok?: boolean; received?: boolean; emailStatus?: string; message?: string; errors?: DraftErrors } | null = await response.json().catch(() => null);
      if (activeRequest.current !== controller) return;
      if (![200, 201].includes(response.status) || result?.ok !== true || result.received !== true) {
        if (response.status === 400 && result?.errors) {
          const fieldErrors = Object.fromEntries(fields.filter((field) => typeof result.errors?.[field.key] === 'string').map((field) => [field.key, result.errors![field.key]]));
          setErrors(fieldErrors);
        }
        setStatus(response.status === 429 ? '发送过于频繁，请稍后再试。填写内容已保留。' : '暂时无法发送，请稍后重试。填写内容已保留。');
        return;
      }
      setSent(true);
      setStatus(result.emailStatus === 'sent' ? '合作需求已收到，邮件通知已发送。我们会通过您留下的电话联系您。' : '合作需求已收到，我们会通过您留下的电话联系您。');
      // Persist an empty snapshot rather than reviving a confirmed submission.
      persistDraft({ ...emptyDraft }, null);
    } catch {
      if (activeRequest.current === controller) setStatus('未能确认发送结果，请稍后重试。填写内容已保留。');
    } finally {
      window.clearTimeout(timeout);
      if (activeRequest.current === controller) {
        activeRequest.current = null;
        setSending(false);
      }
    }
  }
  function download() {
    if (!validate()) return;
    const deliveryMessage = sent ? '公司已收到这份需求。'
      : submission.current?.content === JSON.stringify(messagePayload(draft)) ? '发送结果待确认，公司可能已收到这份需求。请保留原内容并重试确认。'
      : '需求尚未发送给公司。';
    let url: string | undefined;
    try {
      const text = company.name + '｜项目需求\n\n' + fields.map((field) => field.label + '：' + (draft[field.key].trim() || '未填写')).join('\n\n') + '\n\n说明：' + deliveryMessage + '\n';
      url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'zhifan-project-brief.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setStatus('已生成需求文本下载。' + deliveryMessage);
    } catch {
      setStatus('当前浏览器无法下载文件，请复制填写内容留存。' + deliveryMessage);
    } finally {
      if (url) {
        const fileUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
      }
    }
  }
  function clear() {
    setPrevious({ draft: { ...draft }, submission: submission.current, sent, updatedAt: Date.now() });
    draftRef.current = { ...emptyDraft }; submission.current = null;
    setDraft(draftRef.current);
    setErrors({});
    setSent(false);
    const storage = persistDraft(draftRef.current, null);
    setStatus(storage === 'memory' ? '当前填写内容已清空；浏览器中的旧草稿未能清除。可撤销恢复。' : '本地草稿已清空，可撤销恢复。');
    focusName();
  }
  function undo() {
    if (!previous) return;
    draftRef.current = previous.draft; submission.current = previous.submission;
    setDraft(previous.draft);
    const storage = persistDraft(previous.draft, previous.submission, previous.sent);
    setStatus(previous.sent ? '已恢复这份已提交的需求，公司已收到原需求。' : storage === 'memory' ? '填写内容已恢复，刷新或关闭前请下载需求文本留存。' : previous.submission ? '已恢复草稿及上次提交标识，发送结果仍待确认。' : '已恢复刚才清空的本地草稿，内容尚未发送。');
    setPrevious(null);
    setSent(previous.sent);
    focusName();
  }
  return <section className="company-message container"><Heading english="PROJECT BRIEF" centered>提交合作需求</Heading>
    <p className="company-message-lead">把创意、目标与合作方向整理下来，让沟通从清晰的需求开始。</p>
    <p className="company-form-notice">发送至 {company.email}，我们会通过您留下的电话联系您。</p>
    <form ref={formRef} className="company-form" noValidate onSubmit={send} aria-busy={sending}>
      <div className="company-form-honeypot" aria-hidden="true"><label htmlFor={uid + '-website'}>网站地址</label><input ref={honeypot} id={uid + '-website'} name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      <div className="company-fields">{fields.map((field) => <div className={'company-field' + (field.key === 'message' ? ' company-field-wide' : '')} key={field.key}>
        <label className="company-field-label" htmlFor={uid + '-' + field.key}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
        {field.key === 'message' ? <textarea id={uid + '-' + field.key} name={field.key} placeholder={field.placeholder} rows={6} value={draft[field.key]} required={field.required} maxLength={field.maxLength} readOnly={sending} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? uid + '-' + field.key + '-error' : undefined} onChange={(event) => update(field.key, event.target.value)} />
          : <input id={uid + '-' + field.key} name={field.key} type={field.key === 'phone' ? 'tel' : 'text'} autoComplete={field.key === 'name' ? 'name' : field.key === 'phone' ? 'tel' : field.key === 'organization' ? 'organization' : 'off'} placeholder={field.placeholder} value={draft[field.key]} required={field.required} maxLength={field.maxLength} readOnly={sending} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? uid + '-' + field.key + '-error' : undefined} onChange={(event) => update(field.key, event.target.value)} />}
        <p className="company-field-error" id={uid + '-' + field.key + '-error'} aria-hidden={!errors[field.key]}><FeedbackText text={errors[field.key] || ''} /></p>
      </div>)}</div>
      <div className="company-form-actions"><button className="company-primary company-send" type="submit" disabled={sending || sent}><span>{sending ? '正在提交' : sent ? '已提交' : '发送合作需求'}</span><span className={sending ? 'company-send-spinner' : ''} aria-hidden="true">{sending ? '' : sent ? '✓' : '→'}</span></button><button className="company-clear" type="button" disabled={sending || !hasContent} onClick={save}>保存草稿</button><button className="company-outline-link company-download" type="button" disabled={sending} onClick={download}>下载需求文本 <span aria-hidden="true">↓</span></button><button className="company-clear" type="button" disabled={sending || !hasContent} onClick={clear}>清空草稿</button></div>
      <div className="company-form-status"><div className="company-form-status-copy" role="status" aria-atomic="true"><FeedbackText text={status} /></div><button className="company-form-undo" type="button" onClick={undo} disabled={!previous} aria-hidden={!previous} data-visible={!!previous}>撤销清空</button></div>
    </form>
  </section>;
}

export function ContactPage({ mode = 'contact' }: { mode?: 'contact' | 'message' }) {
  return <div className="company-page"><Banner title={mode === 'message' ? '项目需求' : '联系我们'} contact /><Tabs current={mode} contact />
    <PageContent activeKey={mode} label={mode === 'message' ? '项目需求' : '联系我们'}>
    <div hidden={mode !== 'contact'}>
      <section className="company-contact company-contact-overview container"><div className="company-contact-copy"><Heading english="LET'S CREATE">{company.name}</Heading><p className="company-contact-location">{company.location} · {company.tagline}</p><p className="company-contact-lead">面向院校、城市与园区、企业和创作者，连接人才、内容、技术与发行资源。</p><ProjectLink /></div><p className="company-contact-vision">{company.vision}</p></section>
      <CooperationChannels />
    </div>
    <div hidden={mode !== 'message'}><MessageForm /></div>
    </PageContent>
  </div>;
}
