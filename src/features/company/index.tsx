import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { company, cooperationChannels, primaryServices, serviceSectionHref } from '../../data/site';
import { media, referenceBanners } from '../../data/media';
import { MediaImage } from '../../components/Media';
import { PageHero } from '../../components/PageHero';
import { useMotionPreference } from '../../components/MotionPreference';
import { PageTabs } from '../../components/PageTabs';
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

function ProjectLink({ label = '整理项目需求' }: { label?: string }) {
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
      <ProjectLink label="整理合作需求" />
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

export type CompanySection = 'about' | 'history' | 'honor' | 'news' | 'partners';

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

function CompanyEmpty({ section }: { section: 'honor' | 'news' }) {
  const honor = section === 'honor';
  const unavailableArticle = !honor && window.location.pathname.startsWith('/news_dt/');
  return <section className="company-publication-empty container" aria-labelledby="company-empty-title">
    <p className="company-eyebrow">{honor ? 'HONORS & QUALIFICATIONS' : 'COMPANY NEWS'}</p>
    <div className="company-empty-rule" aria-hidden="true" />
    <h2 id="company-empty-title">{honor ? '暂无公开展示的荣誉资质' : unavailableArticle ? '这篇新闻暂未公开' : '暂无已发布的公司新闻'}</h2>
    <p>{honor ? '证书与奖项信息将在核实后更新。' : unavailableArticle ? '请返回新闻栏目查看已公开的公司动态。' : '公司动态将在此更新。'}</p>
    <a className="company-outline-link" href={unavailableArticle ? '/news.html' : '/about.html'}>{unavailableArticle ? '返回新闻动态' : '认识智帆'} <span aria-hidden="true">→</span></a>
  </section>;
}

export function CompanyPage({ section }: { section: CompanySection }) {
  const current = section;
  const titles: Record<CompanySection, string> = { about: '关于我们', history: '发展节点', honor: '荣誉资质', news: '新闻动态', partners: '生态合作' };
  return <div className="company-page"><Banner title={titles[current]} /><Tabs current={current} />
    <PageContent activeKey={`${current}:${window.location.pathname}`} label={titles[current]}>
    {current === 'partners' ? <Partnership /> : current === 'history' ? <History /> : current === 'honor' || current === 'news' ? <CompanyEmpty section={current} /> : <>
      <section className="company-about"><div className="container company-about-layout">
        <div className="company-about-copy"><Heading english="ABOUT US">{company.name}</Heading><p>{introduction}</p><p className="company-about-tagline">{company.tagline}</p></div>
        <figure className="company-video company-office"><MediaImage className="company-image-frame" src={media.companyPoster} alt={media.companyPosterAlt} loading="lazy" width={1200} height={800} /><figcaption>{media.companyPosterCaption}</figcaption></figure>
      </div></section>
      <BusinessOverview />
      <section className="company-technology-link"><div className="container"><div><p className="company-eyebrow">CONNECTED BY TECHNOLOGY</p><h2>把教学、创作与发行连在一起</h2><p>以戏笙系列平台、NOVADRAMAS 与戏盒子，支撑从学习到内容制作的协作。</p></div><a className="company-outline-link" href="/platforms.html">探索技术平台 <span aria-hidden="true">→</span></a></div></section>
      <section className="company-vision container"><Heading english="OUR VISION" centered>{company.vision}</Heading><a className="company-outline-link" href="/hzhb.html">探索合作方向 <span aria-hidden="true">→</span></a></section>
    </>}
    </PageContent>
  </div>;
}

interface MessageDraft { name: string; phone: string; organization: string; cooperation: string; message: string }
type DraftErrors = Partial<Record<keyof MessageDraft, string>>;
const emptyDraft: MessageDraft = { name: '', phone: '', organization: '', cooperation: '', message: '' };
const fields: { key: keyof MessageDraft; label: string; placeholder: string; required?: boolean; maxLength: number }[] = [
  { key: 'name', label: '姓名', placeholder: '您的姓名', required: true, maxLength: 40 },
  { key: 'phone', label: '联系电话', placeholder: '方便联系的电话号码', required: true, maxLength: 30 },
  { key: 'organization', label: '单位或团队', placeholder: '单位、机构或团队名称', maxLength: 100 },
  { key: 'cooperation', label: '合作方向', placeholder: '如院校课程、影视定制、创作合作', maxLength: 100 },
  { key: 'message', label: '项目需求', placeholder: '请介绍项目目标、内容形式、时间安排等需求', required: true, maxLength: 2000 },
];

function readDraft(): MessageDraft {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(messageDraftKey) || 'null');
    if (value && typeof value === 'object') return Object.fromEntries(fields.map((field) => [
      field.key, typeof (value as Record<string, unknown>)[field.key] === 'string' ? (value as Record<string, string>)[field.key].slice(0, field.maxLength) : '',
    ])) as unknown as MessageDraft;
  } catch { /* 存储不可用或草稿无效时仍可继续填写。 */ }
  return { ...emptyDraft };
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
  const [draft, setDraft] = useState<MessageDraft>(readDraft);
  const [errors, setErrors] = useState<DraftErrors>({});
  const [status, setStatus] = useState(() => Object.values(draft).some(Boolean) ? '已恢复此浏览器中的本地草稿，内容尚未发送。' : '');
  const [previous, setPrevious] = useState<MessageDraft | null>(null);
  const hasContent = Object.values(draft).some(Boolean);

  function focusName() {
    requestAnimationFrame(() => formRef.current?.querySelector<HTMLInputElement>('[name="name"]')?.focus({ preventScroll: true }));
  }
  function update(key: keyof MessageDraft, value: string) {
    setDraft((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
    setStatus('');
    setPrevious(null);
  }
  function validate() {
    const nextErrors: DraftErrors = {};
    if (!draft.name.trim()) nextErrors.name = '请填写您的姓名';
    if (!draft.phone.trim()) nextErrors.phone = '请填写联系电话';
    else if (!/^(?=.{6,30}$)(?:[+\d]|\(\d+\))[\d\s()+-]*$/.test(draft.phone.trim()) || draft.phone.replace(/\D/g, '').length < 7) nextErrors.phone = '请填写有效的联系电话';
    if (!draft.message.trim()) nextErrors.message = '请填写项目需求';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      setStatus('请完善标注的必填信息，本次未生成下载文件。内容尚未发送。');
      const first = Object.keys(nextErrors)[0];
      formRef.current?.querySelector<HTMLInputElement | HTMLTextAreaElement>('[name="' + first + '"]')?.focus();
      return false;
    }
    return true;
  }
  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    try {
      window.localStorage.setItem(messageDraftKey, JSON.stringify(draft));
      setErrors({});
      setStatus('草稿已保存在此浏览器中，尚未发送给公司。');
    } catch {
      setStatus('此浏览器无法保存草稿，填写内容仍在当前页面。请复制留存，或完善必填信息后下载。内容尚未发送。');
    }
  }
  function download() {
    if (!validate()) return;
    let url: string | undefined;
    try {
      const text = company.name + '｜项目需求\n\n' + fields.map((field) => field.label + '：' + (draft[field.key].trim() || '未填写')).join('\n\n') + '\n\n说明：此文件在本地生成，需求尚未发送给公司。\n';
      url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = 'zhifan-project-brief.txt';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setStatus('已生成需求文本下载，内容尚未发送给公司。');
    } catch {
      setStatus('当前浏览器无法下载文件，请复制填写内容留存。内容尚未发送。');
    } finally {
      if (url) {
        const fileUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
      }
    }
  }
  function clear() {
    setPrevious({ ...draft });
    setDraft({ ...emptyDraft });
    setErrors({});
    try { window.localStorage.removeItem(messageDraftKey); setStatus('本地草稿已清空，可撤销恢复。'); }
    catch { setStatus('当前填写内容已清空；浏览器中的旧草稿未能删除。可撤销恢复。'); }
    focusName();
  }
  function undo() {
    if (!previous) return;
    setDraft(previous);
    try { window.localStorage.setItem(messageDraftKey, JSON.stringify(previous)); setStatus('已恢复刚才清空的本地草稿，内容尚未发送。'); }
    catch { setStatus('填写内容已恢复到当前页面，尚未保存或发送。'); }
    setPrevious(null);
    focusName();
  }
  return <section className="company-message container"><Heading english="PROJECT BRIEF" centered>整理项目需求</Heading>
    <p className="company-message-lead">把创意、目标与合作方向整理下来，让沟通从清晰的需求开始。</p>
    <p className="company-form-notice">此处仅保存本地草稿，不会发送给公司。您也可以下载需求文本自行留存。</p>
    <form ref={formRef} className="company-form" noValidate onSubmit={save}>
      <div className="company-fields">{fields.map((field) => <div className={'company-field' + (field.key === 'message' ? ' company-field-wide' : '')} key={field.key}>
        <label className="company-field-label" htmlFor={uid + '-' + field.key}>{field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
        {field.key === 'message' ? <textarea id={uid + '-' + field.key} name={field.key} placeholder={field.placeholder} rows={6} value={draft[field.key]} required={field.required} maxLength={field.maxLength} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? uid + '-' + field.key + '-error' : undefined} onChange={(event) => update(field.key, event.target.value)} />
          : <input id={uid + '-' + field.key} name={field.key} type={field.key === 'phone' ? 'tel' : 'text'} autoComplete={field.key === 'name' ? 'name' : field.key === 'phone' ? 'tel' : field.key === 'organization' ? 'organization' : 'off'} placeholder={field.placeholder} value={draft[field.key]} required={field.required} maxLength={field.maxLength} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? uid + '-' + field.key + '-error' : undefined} onChange={(event) => update(field.key, event.target.value)} />}
        <p className="company-field-error" id={uid + '-' + field.key + '-error'} aria-hidden={!errors[field.key]}><FeedbackText text={errors[field.key] || ''} /></p>
      </div>)}</div>
      <div className="company-form-actions"><button className="company-primary" type="submit">保存本地草稿 <span aria-hidden="true">→</span></button><button className="company-outline-link company-download" type="button" onClick={download}>下载需求文本 <span aria-hidden="true">↓</span></button><button className="company-clear" type="button" disabled={!hasContent} onClick={clear}>清空草稿</button></div>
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
