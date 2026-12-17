import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import type { FormEvent, ReactNode } from 'react';
import { useSiteData } from '../../data/SiteDataContext';
import { media, referenceBanners } from '../../data/media';
import { MediaImage } from '../../components/Media';
import { PageHero } from '../../components/PageHero';
import { useMotionPreference } from '../../components/MotionPreference';
import { PageTabs } from '../../components/PageTabs';
import { PartnerLogos } from '../../components/PartnerLogos';
import { getLockedAnchorId, isProgrammaticScrolling, smoothScrollToElement } from '../../components/anchorScroll';
import { CompanyNews } from './CompanyNews';
import { CompanyTeam } from './CompanyTeam';
import { companyTabs, contactTabs, messageDraftKey } from './content';
import { useLanguage } from '../../i18n/LanguageContext';
import { trText } from '../../i18n/translations';
import './company.css';

function Banner({ title, contact = false }: { title: string; contact?: boolean }) {
  const { site } = useSiteData();
  const image = referenceBanners[contact ? 'contact' : 'company'] || media.innerBanner;
  return <PageHero className="company-banner" title={title} english={contact ? 'COOPERATION' : site.company.english} image={image} overlay="linear-gradient(100deg,rgba(9,38,70,.26),rgba(8,51,76,.12))" />;
}

const sectionTargets: Record<CompanySection, string> = {
  about: 'company-about',
  team: 'company-team',
  history: 'company-history',
  news: 'company-news',
  partners: 'company-partners',
};

const companyTabTitlesEn: Record<string, string> = {
  about: 'About Us',
  team: 'Core Team',
  history: 'Our Journey',
  news: 'News & Insights',
  partners: 'Ecosystem',
};

const contactTabTitlesEn: Record<string, string> = {
  contact: 'Contact Us',
  message: 'Project Brief',
};

function Tabs({ current, contact = false, onSelectSection }: { current: string; contact?: boolean; onSelectSection?: (key: CompanySection, targetId: string) => void }) {
  const { isEn, pick } = useLanguage();
  return <PageTabs sticky={!contact} label={contact ? pick('合作联系栏目', 'Contact sections') : pick('关于智帆栏目', 'About sections')} className={`company-tabs${contact ? '' : ' company-tabs--sticky'}`} activeKey={current}>
    {contact
      ? contactTabs.map((tab) => <a key={tab.key} href={tab.href} aria-current={current === tab.key ? 'page' : undefined}>{isEn ? (contactTabTitlesEn[tab.key] || tab.title) : tab.title}</a>)
      : companyTabs.map((tab) => <a
          key={tab.key}
          href={tab.href}
          className={current === tab.key ? 'is-active' : undefined}
          aria-current={current === tab.key ? 'location' : undefined}
          onClick={(event) => {
            if (!onSelectSection || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            onSelectSection(tab.key as CompanySection, tab.targetId);
          }}
        >{isEn ? (companyTabTitlesEn[tab.key] || tab.title) : tab.title}</a>)}
    <a className="company-breadcrumb" href="/" aria-label={pick('返回首页', 'Back to Home')}><span aria-hidden="true">⌂</span> {pick('首页', 'Home')}</a>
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

function Heading({ english, children }: { english: string; children: ReactNode }) {
  return <div className="company-heading"><p>{english}</p><h2>{children}</h2></div>;
}

function ProjectLink({ label }: { label?: string }) {
  const { pick } = useLanguage();
  return <a className="company-outline-link" href="/message.html">{label ?? pick('提交合作需求', 'Submit Project Brief')} <span aria-hidden="true">→</span></a>;
}

function NetworkPanel() {
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const { milestonesSection, network } = site;
  if (network.length === 0) return null;
  return <div className="company-network-card" aria-labelledby="company-network-title">
    <div className="company-network-card__glow" aria-hidden="true" />
    <div className="company-network-layout">
      <div className="company-network-intro-col">
        <p className="company-network-kicker">OUR NETWORK</p>
        <h3 id="company-network-title">{milestonesSection.networkTitle}</h3>
      </div>
      <ul className="company-network-list">
        {network.map((node, idx) => <li key={node.id || node.region} className={idx === 0 ? 'company-network-node--hq' : undefined}>
          <div className="company-network-node__head">
            <h4>{node.region}</h4>
            {idx === 0 && <span className="company-network-node__tag">{pick('总部', 'HQ')}</span>}
          </div>
          <p>{node.locations}</p>
        </li>)}
      </ul>
    </div>
  </div>;
}

function CooperationChannels({ embedded = false }: { embedded?: boolean }) {
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const { cooperationChannels } = site;
  const headingTitle = pick('四类合作，共享创作可能', 'Four Partnership Tracks, Shared Creative Possibilities');
  return <section className={embedded ? 'company-cooperation-module' : 'company-overview company-cooperation container'}>
    {embedded ? (
      <div className="company-subheading">
        <div>
          <p className="company-subheading__kicker">OPEN PARTNERSHIP</p>
          <h3>{headingTitle}</h3>
        </div>
      </div>
    ) : (
      <Heading english="OPEN PARTNERSHIP">{headingTitle}</Heading>
    )}
    <div className="company-cooperation-grid">{cooperationChannels.map((channel, index) => <a className="company-cooperation-col" id={channel.id} key={channel.id} href={`/message.html?cooperation=${encodeURIComponent(channel.title)}`} aria-labelledby={'company-channel-' + channel.id}>
      <span className="company-cooperation-col__num" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
      <h4 id={'company-channel-' + channel.id}>{channel.title}</h4>
      {channel.items.length > 0 && <span className="company-cooperation-col__items">{channel.items.join(' · ')}</span>}
      <span className="company-cooperation-col__action">{pick('提交合作需求', 'Submit Inquiry')} <span aria-hidden="true">→</span></span>
    </a>)}</div>
  </section>;
}

function Partnership() {
  const { isEn, pick } = useLanguage();
  const { site } = useSiteData();
  const { alliance } = site;
  return <section className="company-ecosystem container company-shell" aria-labelledby="company-ecosystem-title">
    <header className="company-chapter-head">
      <div className="company-chapter-head__main">
        <p className="company-chapter-kicker"><span className="company-chapter-index">05</span>OUR ECOSYSTEM</p>
        <h2 id="company-ecosystem-title">{pick('生态合作', 'Ecosystem & Partnerships')}</h2>
      </div>
    </header>

    <div className="company-alliance-panel">
      <div className="company-alliance-hero">
        <div className="company-alliance-copy">
          <p className="company-subheading__kicker">INDUSTRY ALLIANCE</p>
          <h3>{alliance.name}</h3>
          <p className="company-alliance-desc">{alliance.description}</p>
          {(alliance.established || alliance.foundingMembers || alliance.directions.length > 0) && (
            <div className="company-alliance-badges">
              {alliance.established && <span>{alliance.established}</span>}
              {alliance.foundingMembers && <span>{alliance.foundingMembers}</span>}
              {alliance.directions.length > 0 && <span>{isEn ? `Spanning ${alliance.directions.map((d) => d.title).join(', ')}` : `覆盖${alliance.directions.map((d) => d.title).join('、')}领域`}</span>}
            </div>
          )}
        </div>
        <figure className="company-alliance-figure">
          <MediaImage className="company-image-frame" src={alliance.image || '/company/alliance.png'} alt={pick('企业介绍中的海南园区景观', 'Hainan industry park campus featured in corporate materials')} loading="lazy" width={1200} height={800} />
        </figure>
      </div>
    </div>

    <CooperationChannels embedded />

    <div className="company-partners-module">
      <PartnerLogos className="partner-logos--company" embedded />
    </div>

    <div className="company-collaboration-cta">
      <div>
        <p className="company-collaboration-cta__kicker">GLOBAL COLLABORATION</p>
        <h3>{pick('期待与您，一起把好故事带到全球。', 'Let’s Bring Great Stories to the World Together.')}</h3>
      </div>
      <a className="company-collaboration-cta__btn" href="/message.html">{pick('提交合作需求', 'Submit Project Brief')} <span aria-hidden="true">→</span></a>
    </div>
  </section>;
}

export type CompanySection = 'about' | 'team' | 'history' | 'news' | 'partners';

function History({ onJumpPartners }: { onJumpPartners?: () => void }) {
  const { site } = useSiteData();
  const { milestonesSection, milestones } = site;
  return <section className="company-history-chapter container company-shell" aria-labelledby="company-history-title">
    <div className="company-milestones-split">
      <div className="company-milestones-intro">
        <p className="company-chapter-kicker"><span className="company-chapter-index">03</span>OUR JOURNEY</p>
        <h2 id="company-history-title">{milestonesSection.title}</h2>
      </div>
      <ol className="company-milestone-cards">
        {milestones.map((milestone) => {
          const isPartnerAnchor = milestone.linkHref === '/hzhb.html' || milestone.linkHref === '#company-partners';
          return <li key={milestone.id || milestone.date} className="company-milestone-card">
            <div className="company-milestone-card__rail" aria-hidden="true"><span /></div>
            <div className="company-milestone-card__content">
              <time dateTime={milestone.date}>{milestone.label}</time>
              <h3>{milestone.title}</h3>
              <p>{milestone.description}</p>
              {milestone.linkLabel && milestone.linkHref && (
                <a
                  className="more-link"
                  href={isPartnerAnchor ? '#company-partners' : milestone.linkHref}
                  onClick={(event) => {
                    if (!isPartnerAnchor || !onJumpPartners || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                    event.preventDefault();
                    onJumpPartners();
                  }}
                >
                  {milestone.linkLabel} <span aria-hidden="true">→</span>
                </a>
              )}
            </div>
          </li>;
        })}
      </ol>
    </div>
    <NetworkPanel />
  </section>;
}

export function CompanyPage({ section = 'about' }: { section?: CompanySection }) {
  const { isEn, pick } = useLanguage();
  const { site } = useSiteData();
  const { reduced } = useMotionPreference();
  const { company } = site;
  const pageRoot = useRef<HTMLDivElement>(null);
  const [activeKey, setActiveKey] = useState<CompanySection>(() => {
    const hash = window.location.hash.slice(1);
    const matched = (Object.entries(sectionTargets) as [CompanySection, string][]).find(([, id]) => id === hash);
    return matched ? matched[0] : section;
  });

  function scrollToAnchor(targetId: string, smooth: boolean, lockKey?: CompanySection) {
    const target = document.getElementById(targetId);
    if (!target) return;
    smoothScrollToElement(target, {
      immediate: !smooth || reduced,
      lockId: lockKey ? sectionTargets[lockKey] : targetId,
    });
  }

  function selectSection(key: CompanySection, targetId: string) {
    setActiveKey(key);
    const nextUrl = `/about.html#${targetId}`;
    if (`${window.location.pathname}${window.location.hash}` !== nextUrl) {
      window.history.replaceState(window.history.state, '', nextUrl);
    }
    scrollToAnchor(targetId, true, key);
  }

  // Initial scroll when arriving via /team.html, /history.html, /news.html, /hzhb.html, ?section=..., or #hash
  useEffect(() => {
    const rawHash = window.location.hash.slice(1);
    if (rawHash && rawHash.startsWith('news-')) {
      setActiveKey('news');
      return;
    }
    const directElement = rawHash ? document.getElementById(rawHash) : null;
    if (directElement) {
      const parentSection = directElement.closest<HTMLElement>('[data-company-section]');
      const matchedKey = parentSection?.dataset.companySection as CompanySection | undefined;
      if (matchedKey) setActiveKey(matchedKey);
      requestAnimationFrame(() => scrollToAnchor(rawHash, true, matchedKey));
      return;
    }
    if (section !== 'about') {
      const targetId = sectionTargets[section];
      setActiveKey(section);
      requestAnimationFrame(() => scrollToAnchor(targetId, true, section));
    }
  }, [section]);

  // Scroll-spy keeps the sticky tab indicator aligned with whichever section is in view
  useEffect(() => {
    const root = pageRoot.current;
    if (!root) return;
    let settleTimer = 0;
    const keyByTargetId = new Map<string, CompanySection>(
      (Object.entries(sectionTargets) as [CompanySection, string][]).map(([key, id]) => [id, key]),
    );

    const syncActive = () => {
      const locked = getLockedAnchorId();
      if (locked) {
        const directKey = keyByTargetId.get(locked);
        if (directKey) {
          setActiveKey(directKey);
          return;
        }
        const lockedEl = document.getElementById(locked);
        const parentKey = lockedEl?.closest<HTMLElement>('[data-company-section]')?.dataset.companySection as CompanySection | undefined;
        if (parentKey) {
          setActiveKey(parentKey);
          return;
        }
      }
      if (isProgrammaticScrolling()) return;

      const sections = Array.from(root.querySelectorAll<HTMLElement>('[data-company-section]'));
      if (!sections.length) return;
      const headerHeight = document.querySelector('header.chrome-header')?.getBoundingClientRect().height || 0;
      const tabsHeight = document.querySelector('.company-tabs--sticky')?.getBoundingClientRect().height || 0;
      const readingLine = headerHeight + tabsHeight + Math.min(window.innerHeight * 0.24, 150);

      const scroller = document.scrollingElement || document.documentElement;
      if (scroller.scrollHeight - scroller.clientHeight - scroller.scrollTop <= 4) {
        const lastKey = sections[sections.length - 1]?.dataset.companySection as CompanySection | undefined;
        if (lastKey) setActiveKey(lastKey);
        return;
      }

      let chosen = sections[0]?.dataset.companySection as CompanySection;
      for (const el of sections) {
        const rect = el.getBoundingClientRect();
        if (rect.top <= readingLine) {
          chosen = el.dataset.companySection as CompanySection;
        } else {
          break;
        }
      }
      if (chosen) setActiveKey(chosen);
    };

    const syncFromUrl = () => {
      const hash = window.location.hash.slice(1);
      if (hash) {
        const directKey = keyByTargetId.get(hash);
        if (directKey) {
          setActiveKey(directKey);
          return;
        }
        const hashEl = document.getElementById(hash);
        const parentKey = hashEl?.closest<HTMLElement>('[data-company-section]')?.dataset.companySection as CompanySection | undefined;
        if (parentKey) {
          setActiveKey(parentKey);
          return;
        }
      }
      syncActive();
    };

    const onScroll = () => {
      if (!isProgrammaticScrolling()) syncActive();
      window.clearTimeout(settleTimer);
      settleTimer = window.setTimeout(syncActive, 120);
    };
    syncFromUrl();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', syncActive);
    window.addEventListener('hashchange', syncFromUrl);
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('locationchange', syncFromUrl);
    window.addEventListener('zhifan:scrollend', syncActive);
    return () => {
      window.clearTimeout(settleTimer);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', syncActive);
      window.removeEventListener('hashchange', syncFromUrl);
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('locationchange', syncFromUrl);
      window.removeEventListener('zhifan:scrollend', syncActive);
    };
  }, []);

  return <div className="company-page company-page--about" ref={pageRoot}>
    <Banner title={pick('关于智帆', 'About Zhifan')} />
    <Tabs current={activeKey} onSelectSection={selectSection} />
    <div className="company-page-content" aria-label={pick('关于智帆', 'About Zhifan')}>
      <div id="company-about" data-company-section="about" className="company-anchor-section company-chapter company-chapter--white">
        <section className="company-about-chapter container company-shell" aria-labelledby="company-about-title">
          <header className="company-chapter-head">
            <div className="company-chapter-head__main">
              <p className="company-chapter-kicker"><span className="company-chapter-index">01</span>ABOUT US</p>
              <h2 id="company-about-title">{company.name}</h2>
            </div>
          </header>

          <div className="company-about-hero-card">
            <div className="company-about-hero-copy">
              <p className="company-about-summary">{company.summary}</p>
              <div className="company-about-quote">
                <strong>{company.location} · {company.tagline}</strong>
              </div>
            </div>
            <figure className="company-video company-office">
              <MediaImage className="company-image-frame" src={company.companyPoster || media.companyPoster} alt={isEn ? trText(company.companyPosterAlt || media.companyPosterAlt) : (company.companyPosterAlt || media.companyPosterAlt)} loading="lazy" width={1200} height={800} />
            </figure>
          </div>
        </section>
      </div>

      <CompanyTeam showPillars />

      <div id="company-history" data-company-section="history" className="company-anchor-section company-chapter company-chapter--white">
        <History onJumpPartners={() => selectSection('partners', sectionTargets.partners)} />
      </div>

      <div id="company-news" data-company-section="news" className="company-anchor-section company-chapter company-chapter--mist">
        <CompanyNews />
      </div>

      <div id="company-partners" data-company-section="partners" className="company-anchor-section company-chapter company-chapter--white">
        <Partnership />
      </div>
    </div>
  </div>;
}

interface MessageDraft { name: string; phone: string; organization: string; cooperation: string; message: string }
type MessageSubmission = { content: string; id: string };
type MessageSnapshot = { draft: MessageDraft; submission: MessageSubmission | null; sent: boolean; updatedAt: number };
type DraftStorage = 'local' | 'session' | 'memory';
type DraftErrors = Partial<Record<keyof MessageDraft, string>>;
const emptyDraft: MessageDraft = { name: '', phone: '', organization: '', cooperation: '', message: '' };
let memoryDraft: MessageSnapshot | undefined;
const fields: { key: keyof MessageDraft; label: string; labelEn: string; placeholder: string; placeholderEn: string; required?: boolean; maxLength: number }[] = [
  { key: 'name', label: '姓名', labelEn: 'Name', placeholder: '您的姓名', placeholderEn: 'Your name', required: true, maxLength: 40 },
  { key: 'phone', label: '联系电话', labelEn: 'Phone', placeholder: '方便联系的电话号码', placeholderEn: 'Your contact phone number', required: true, maxLength: 30 },
  { key: 'organization', label: '单位或团队', labelEn: 'Organization / Studio', placeholder: '单位、机构或团队名称', placeholderEn: 'Company, university, or studio name', maxLength: 100 },
  { key: 'cooperation', label: '合作方向', labelEn: 'Partnership Track', placeholder: '如院校课程、影视定制、创作合作', placeholderEn: 'e.g. University courses, custom production, creator collaboration', maxLength: 100 },
  { key: 'message', label: '项目需求', labelEn: 'Project Brief', placeholder: '请介绍项目目标、内容形式、时间安排等需求', placeholderEn: 'Tell us about your project goals, format, timeline, and requirements', required: true, maxLength: 2000 },
];

const formStatusEnMap: Record<string, string> = {
  '已恢复这份已提交的需求，公司已收到原需求。': 'Restored your submitted project brief. Our team has received your inquiry.',
  '已恢复上次尚未确认结果的需求，重试将核对原提交。': 'Restored an unconfirmed submission. Retrying will verify your original inquiry.',
  '已恢复此浏览器中的本地草稿，内容尚未发送。': 'Restored your local draft in this browser. Not submitted yet.',
  '浏览器无法保存草稿，站内切换仍会保留。刷新或关闭前请下载需求文本留存。': 'Browser storage unavailable; draft stays active during navigation. Download a copy before closing.',
  '浏览器无法保存，站内切换仍会保留。刷新或关闭前请下载需求文本留存。': 'Browser storage unavailable; draft stays active during navigation. Download a copy before closing.',
  '浏览器无法保存，站内切换仍会保留。刷新或关闭前请下载需求文本留存。公司已收到原需求。': 'Browser storage unavailable. Download a copy before closing. Our team has received your original inquiry.',
  '草稿暂存在当前标签页，关闭标签页前请下载需求文本留存。': 'Draft saved to this tab only. Download a copy before closing the tab.',
  '请完善标注的必填信息。': 'Please complete the highlighted required fields.',
  '已将这份已提交的需求保存在当前标签页中，公司已收到原需求。': 'Saved this submitted brief in the current tab. Our team has received your inquiry.',
  '已将这份已提交的需求保存在此浏览器中，公司已收到原需求。': 'Saved this submitted brief in this browser. Our team has received your inquiry.',
  '草稿及上次提交标识已保留，发送结果仍待确认。': 'Draft and previous submission ID retained; delivery status pending verification.',
  '草稿暂存在当前标签页，尚未发送给公司。': 'Draft saved in this tab. Not submitted yet.',
  '草稿已保存在此浏览器中，尚未发送给公司。': 'Draft saved locally in this browser. Not submitted yet.',
  '正在发送合作需求…': 'Sending your project brief…',
  '发送过于频繁，请稍后再试。填写内容已保留。': 'Too many requests. Please try again shortly. Your draft has been preserved.',
  '暂时无法发送，请稍后重试。填写内容已保留。': 'Unable to submit right now. Please try again shortly. Your draft has been preserved.',
  '合作需求已收到，邮件通知已发送。我们会通过您留下的电话联系您。': 'Project brief received and notification sent. We will reach out via the phone number provided.',
  '合作需求已收到，我们会通过您留下的电话联系您。': 'Project brief received. We will reach out via the phone number provided.',
  '未能确认发送结果，请稍后重试。填写内容已保留。': 'Could not confirm delivery. Please retry shortly. Your draft has been preserved.',
  '已生成需求文本下载。公司已收到这份需求。': 'Downloaded project brief (.txt). Our team has already received this inquiry.',
  '已生成需求文本下载。发送结果待确认，公司可能已收到这份需求。请保留原内容并重试确认。': 'Downloaded project brief (.txt). Delivery confirmation is still pending—please retry to verify.',
  '已生成需求文本下载。需求尚未发送给公司。': 'Downloaded project brief (.txt). This inquiry has not been submitted yet.',
  '当前浏览器无法下载文件，请复制填写内容留存。公司已收到这份需求。': 'File download unavailable in this browser; please copy your text. Inquiry already received.',
  '当前浏览器无法下载文件，请复制填写内容留存。发送结果待确认，公司可能已收到这份需求。请保留原内容并重试确认。': 'File download unavailable in this browser; please copy your text. Delivery confirmation pending.',
  '当前浏览器无法下载文件，请复制填写内容留存。需求尚未发送给公司。': 'File download unavailable in this browser; please copy your text. Not submitted yet.',
  '当前填写内容已清空；浏览器中的旧草稿未能清除。可撤销恢复。': 'Form cleared. Click Undo to restore.',
  '本地草稿已清空，可撤销恢复。': 'Local draft cleared. Click Undo to restore.',
  '填写内容已恢复，刷新或关闭前请下载需求文本留存。': 'Draft restored. Please download a copy before refreshing or closing.',
  '已恢复草稿及上次提交标识，发送结果仍待确认。': 'Restored draft and submission ID; delivery confirmation pending.',
  '已恢复刚才清空的本地草稿，内容尚未发送。': 'Restored your cleared local draft. Not submitted yet.',
};

const fieldErrorEnMap: Record<string, string> = {
  '请填写您的姓名': 'Please enter your name',
  '请填写联系电话': 'Please enter your phone number',
  '请填写有效的联系电话': 'Please enter a valid phone number',
  '请填写项目需求': 'Please describe your project brief',
};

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

function readRequestedCooperation(): string {
  try {
    return (new URLSearchParams(window.location.search).get('cooperation') || '').trim().slice(0, 100);
  } catch {
    return '';
  }
}

function MessageForm() {
  const { isEn, pick } = useLanguage();
  const { site } = useSiteData();
  const { company, cooperationChannels } = site;
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [restored] = useState(readDraft);
  const [draft, setDraft] = useState<MessageDraft>(() => {
    const requested = readRequestedCooperation();
    return requested ? { ...restored.draft, cooperation: requested } : restored.draft;
  });
  const [errors, setErrors] = useState<DraftErrors>({});
  const [status, setStatus] = useState(() => restored.sent ? '已恢复这份已提交的需求，公司已收到原需求。' : restored.submission ? '已恢复上次尚未确认结果的需求，重试将核对原提交。' : Object.values(restored.draft).some(Boolean) ? '已恢复此浏览器中的本地草稿，内容尚未发送。' : '');
  const [previous, setPrevious] = useState<MessageSnapshot | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(() => readRequestedCooperation() ? false : restored.sent);
  const honeypot = useRef<HTMLInputElement>(null);
  const activeRequest = useRef<AbortController | null>(null);
  const submission = useRef<MessageSubmission | null>(restored.submission);
  const draftRef = useRef(draft);
  const pendingPersist = useRef<MessageSnapshot | null>(null);
  const hasContent = Object.values(draft).some(Boolean);

  useEffect(() => {
    const applyQueryCooperation = () => {
      if (window.location.pathname !== '/message.html') return;
      const requested = readRequestedCooperation();
      if (!requested || draftRef.current.cooperation === requested) return;
      const next = { ...draftRef.current, cooperation: requested };
      draftRef.current = next;
      pendingPersist.current = rememberDraft(next, submission.current);
      setDraft(next);
      setSent(false);
    };
    applyQueryCooperation();
    window.addEventListener('locationchange', applyQueryCooperation);
    window.addEventListener('popstate', applyQueryCooperation);
    return () => {
      window.removeEventListener('locationchange', applyQueryCooperation);
      window.removeEventListener('popstate', applyQueryCooperation);
    };
  }, []);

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
      const text = company.name + (isEn ? ' | Project Brief\n\n' : '｜项目需求\n\n')
        + fields.map((field) => (isEn ? field.labelEn + ': ' : field.label + '：') + (draft[field.key].trim() || (isEn ? 'Not provided' : '未填写'))).join('\n\n')
        + (isEn ? '\n\nNote: ' + (formStatusEnMap['已生成需求文本下载。' + deliveryMessage]?.replace(/^Downloaded project brief \(\.txt\)\.\s*/, '') || deliveryMessage) : '\n\n说明：' + deliveryMessage) + '\n';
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
  const localizedStatus = isEn ? (formStatusEnMap[status] || status) : status;
  return <section className="company-message container"><Heading english="PROJECT BRIEF">{pick('提交合作需求', 'Submit Project Brief')}</Heading>
    <p className="company-message-lead">{pick('把创意、目标与合作方向整理下来，让沟通从清晰的需求开始。', 'Share your goals, format, and collaboration direction so our conversation starts with clarity.')}</p>
    <p className="company-form-notice">{company.email
      ? pick(`合作需求将登记并通知 ${company.email}，我们会通过您留下的电话联系您。`, `Your inquiry will be logged and routed to ${company.email}. Our team will follow up via the phone number you provide.`)
      : pick('我们会通过您留下的电话与您取得联系。', 'Our team will follow up via the phone number you provide.')}</p>
    <form ref={formRef} className="company-form" noValidate onSubmit={send} aria-busy={sending}>
      <div className="company-form-honeypot" aria-hidden="true"><label htmlFor={uid + '-website'}>Website</label><input ref={honeypot} id={uid + '-website'} name="website" type="text" tabIndex={-1} autoComplete="off" /></div>
      <div className="company-fields">{fields.map((field) => {
        const rawErr = errors[field.key] || '';
        const displayErr = isEn ? (fieldErrorEnMap[rawErr] || rawErr) : rawErr;
        return <div className={'company-field' + (field.key === 'message' ? ' company-field-wide' : '')} key={field.key}>
          <label className="company-field-label" htmlFor={uid + '-' + field.key}>{isEn ? field.labelEn : field.label}{field.required && <span aria-hidden="true"> *</span>}</label>
          {field.key === 'message' ? <textarea id={uid + '-' + field.key} name={field.key} placeholder={isEn ? field.placeholderEn : field.placeholder} rows={6} value={draft[field.key]} required={field.required} maxLength={field.maxLength} readOnly={sending} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? uid + '-' + field.key + '-error' : undefined} onChange={(event) => update(field.key, event.target.value)} />
            : <input id={uid + '-' + field.key} name={field.key} type={field.key === 'phone' ? 'tel' : 'text'} autoComplete={field.key === 'name' ? 'name' : field.key === 'phone' ? 'tel' : field.key === 'organization' ? 'organization' : 'off'} placeholder={isEn ? field.placeholderEn : field.placeholder} value={draft[field.key]} required={field.required} maxLength={field.maxLength} readOnly={sending} aria-invalid={!!errors[field.key]} aria-describedby={errors[field.key] ? uid + '-' + field.key + '-error' : undefined} onChange={(event) => update(field.key, event.target.value)} />}
          {field.key === 'cooperation' && cooperationChannels.length > 0 && (
            <div className="company-cooperation-presets" aria-label={pick('快速选择合作方向', 'Quick-select partnership track')}>
              {cooperationChannels.map((channel) => {
                const isSelected = draft.cooperation === channel.title || (Boolean(draft.cooperation) && trText(draft.cooperation) === trText(channel.title));
                return (
                  <button
                    key={channel.id}
                    type="button"
                    className={isSelected ? 'is-selected' : undefined}
                    disabled={sending}
                    onClick={() => update('cooperation', channel.title)}
                  >
                    {channel.title}
                  </button>
                );
              })}
            </div>
          )}
          <p className="company-field-error" id={uid + '-' + field.key + '-error'} aria-hidden={!errors[field.key]}><FeedbackText text={displayErr} /></p>
        </div>;
      })}</div>
      <div className="company-form-actions"><button className="company-primary company-send" type="submit" disabled={sending || sent}><span>{sending ? pick('正在提交', 'Sending') : sent ? pick('已提交', 'Submitted') : pick('发送合作需求', 'Send Project Brief')}</span><span className={sending ? 'company-send-spinner' : ''} aria-hidden="true">{sending ? '' : sent ? '✓' : '→'}</span></button><button className="company-clear" type="button" disabled={sending || !hasContent} onClick={save}>{pick('保存草稿', 'Save Draft')}</button><button className="company-outline-link company-download" type="button" disabled={sending} onClick={download}>{pick('下载需求文本', 'Download Brief (.txt)')} <span aria-hidden="true">↓</span></button><button className="company-clear" type="button" disabled={sending || !hasContent} onClick={clear}>{pick('清空草稿', 'Clear')}</button></div>
      <p className="company-form-privacy">{pick('提交即表示同意仅将上述联系信息用于本次商务合作沟通，我们不会向第三方公开或用于其他用途。', 'By submitting, you agree that your contact details will be used solely to follow up on this inquiry and will not be shared with third parties.')}</p>
      <div className="company-form-status"><div className="company-form-status-copy" role="status" aria-atomic="true"><FeedbackText text={localizedStatus} /></div><button className="company-form-undo" type="button" onClick={undo} disabled={!previous} aria-hidden={!previous} data-visible={!!previous}>{pick('撤销清空', 'Undo')}</button></div>
    </form>
  </section>;
}

export function ContactPage({ mode = 'contact' }: { mode?: 'contact' | 'message' }) {
  const { pick } = useLanguage();
  const { site } = useSiteData();
  const { company } = site;
  const pageTitle = mode === 'message' ? pick('项目需求', 'Project Brief') : pick('联系我们', 'Contact Us');
  return <div className="company-page"><Banner title={pageTitle} contact /><Tabs current={mode} contact />
    <PageContent activeKey={mode} label={pageTitle}>
    <div hidden={mode !== 'contact'}>
      <section className="company-contact company-contact-overview container">
        <div className="company-contact-copy">
          <Heading english="LET'S CREATE">{company.name}</Heading>
          <p className="company-contact-location">{company.location} · {company.tagline}</p>
          {(company.address || company.phone || company.email) && <dl className="company-contact-details">
            {company.phone && <div className="company-contact-details__phone"><dt>{pick('联系电话', 'Phone')}</dt><dd><a href={`tel:${company.phone.replace(/[^+\d]/g, '')}`}>{company.phone}</a></dd></div>}
            {company.email && <div className="company-contact-details__email"><dt>{pick('商务邮箱', 'Business Email')}</dt><dd><a href={`mailto:${company.email}`}>{company.email}</a></dd></div>}
            {company.address && <div className="company-contact-details__address"><dt>{pick('办公地址', 'Office Address')}</dt><dd>{company.address}</dd></div>}
          </dl>}
          <p className="company-contact-lead">{pick('面向院校、城市与园区、企业和创作者，连接人才、内容、技术与发行资源。', 'Connecting talent, content, technology, and global distribution across universities, industry parks, enterprises, and creators.')}</p>
          <ProjectLink />
        </div>
        <div className="company-contact-aside">
          <p className="company-contact-vision">{company.vision}</p>
          {company.wechatQr && <figure className="company-contact-qr"><MediaImage src={company.wechatQr} alt={company.wechatLabel || pick('官方微信二维码', 'Official WeChat QR Code')} loading="lazy" width={180} height={180} showRetry={false} /><figcaption>{company.wechatLabel || pick('扫码联系我们', 'Scan to connect')}</figcaption></figure>}
        </div>
      </section>
      <CooperationChannels />
    </div>
    <div hidden={mode !== 'message'}><MessageForm /></div>
    </PageContent>
  </div>;
}
