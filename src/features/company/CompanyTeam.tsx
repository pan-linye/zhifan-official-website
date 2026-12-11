import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import type { TeamMember, TeamTier } from '../../data/site';
import { teamSeed } from '../../data/site';
import { useSiteData } from '../../data/SiteDataContext';
import { MediaImage } from '../../components/Media';
import { useLanguage } from '../../i18n/LanguageContext';
import { teamNamesEn, teamRolesEn } from '../../i18n/translations';

type PublicTeamMember = Pick<TeamMember, 'id' | 'name' | 'role' | 'avatar' | 'bio' | 'order'> & {
  englishRole: string;
  tier: TeamTier;
};

type DomainTheme = {
  tone: 'executive' | 'tech' | 'training' | 'software' | 'admin' | 'youth';
  englishRole: string;
  motif: ReactNode;
};

const fallbackTeam: PublicTeamMember[] = teamSeed
  .filter((member) => member.status === 'published')
  .sort((a, b) => a.order - b.order)
  .map(({ id, name, role, englishRole, tier, avatar, bio, order }) => ({
    id,
    name,
    role,
    englishRole: englishRole || '',
    tier: tier === 'executive' ? 'executive' : 'lead',
    avatar,
    bio,
    order,
  }));

function toPublicTeamMember(value: unknown): PublicTeamMember | null {
  if (!value || typeof value !== 'object') return null;
  const item = value as Partial<PublicTeamMember>;
  if (
    typeof item.id !== 'string' || typeof item.name !== 'string' || typeof item.role !== 'string'
    || typeof item.avatar !== 'string' || typeof item.bio !== 'string' || typeof item.order !== 'number' || !Number.isSafeInteger(item.order)
  ) {
    return null;
  }
  return {
    id: item.id,
    name: item.name,
    role: item.role,
    englishRole: typeof item.englishRole === 'string' ? item.englishRole : '',
    tier: item.tier === 'executive' ? 'executive' : 'lead',
    avatar: item.avatar,
    bio: item.bio,
    order: item.order,
  };
}

function resolveTheme(role: string, featured: boolean): DomainTheme {
  const text = role.toLowerCase();
  if (text.includes('青少年') || text.includes('科创')) {
    return {
      tone: 'youth',
      englishRole: 'YOUTH AI EDUCATION',
      motif: <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 7l3.6 9.4L37 20l-9.4 3.6L24 33l-3.6-9.4L11 20l9.4-3.6Z" /><circle cx="37" cy="36" r="3.5" /></svg>,
    };
  }
  if (text.includes('培训') || text.includes('实训') || text.includes('教学')) {
    return {
      tone: 'training',
      englishRole: 'AI FILM TRAINING',
      motif: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="7" y="11" width="34" height="26" rx="5" /><path d="m21 19 10 5-10 5Z" /></svg>,
    };
  }
  if (text.includes('软件') || text.includes('开发') || text.includes('工程')) {
    return {
      tone: 'software',
      englishRole: 'SOFTWARE ENGINEERING',
      motif: <svg viewBox="0 0 48 48" aria-hidden="true"><path d="m17 17-8 7 8 7M31 17l8 7-8 7M27 12l-6 24" /></svg>,
    };
  }
  if (text.includes('技术') || text.includes('研发')) {
    return {
      tone: 'tech',
      englishRole: 'TECHNOLOGY & R&D',
      motif: <svg viewBox="0 0 48 48" aria-hidden="true"><polygon points="24,6 40,15 40,33 24,42 8,33 8,15" /><circle cx="24" cy="24" r="6" /></svg>,
    };
  }
  if (text.includes('行政') || text.includes('运营') || text.includes('人事')) {
    return {
      tone: 'admin',
      englishRole: 'OPERATIONS & ADMIN',
      motif: <svg viewBox="0 0 48 48" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="3" /><rect x="26" y="9" width="13" height="13" rx="3" /><rect x="9" y="26" width="13" height="13" rx="3" /><circle cx="32.5" cy="32.5" r="6.5" /></svg>,
    };
  }
  if (text.includes('总经理')) {
    return {
      tone: 'executive',
      englishRole: 'GENERAL MANAGER',
      motif: <svg viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="17" /><path d="M24 11v26M11 24h26M15 15l18 18" /></svg>,
    };
  }
  return {
    tone: featured ? 'executive' : 'tech',
    englishRole: featured ? 'EXECUTIVE DIRECTOR' : 'CORE LEADERSHIP',
    motif: <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M8 36 24 10l16 26Z" /><circle cx="24" cy="27" r="4.5" /></svg>,
  };
}

function monogramFor(displayName: string, isEn: boolean): string {
  const trimmed = displayName.trim();
  if (!trimmed) return '';
  if (isEn && /^[A-Za-z]/.test(trimmed)) {
    const parts = trimmed.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
    return trimmed.slice(0, 2).toUpperCase();
  }
  return trimmed.slice(0, 1);
}

export function CompanyTeam({ showPillars = true }: { showPillars?: boolean }) {
  const { isEn, pick } = useLanguage();
  const { site } = useSiteData();
  const [members, setMembers] = useState<PublicTeamMember[]>(fallbackTeam);
  const { teamSection } = site;

  useEffect(() => {
    let disposed = false;
    let controller: AbortController | undefined;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch('/api/team', { cache: 'no-cache', signal: controller.signal });
        if (!response.ok) throw new Error('团队信息暂时无法读取。');
        const value = await response.json() as { members?: unknown };
        if (!disposed && Array.isArray(value.members)) {
          const next = value.members
            .map(toPublicTeamMember)
            .filter((item): item is PublicTeamMember => item !== null)
            .sort((a, b) => a.order - b.order);
          setMembers(next);
        }
      } catch {
        // Keep bundled seed visible when the local content service is unavailable.
      }
    }
    void load();
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', refresh);
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('zhifan-team') : undefined;
    if (channel) channel.addEventListener('message', refresh);
    return () => {
      disposed = true;
      controller?.abort();
      document.removeEventListener('visibilitychange', refresh);
      channel?.close();
    };
  }, []);

  if (members.length === 0) return null;

  const executives = members.filter((member) => member.tier === 'executive');
  const leads = members.filter((member) => member.tier !== 'executive');

  return <div id="company-team" data-company-section="team" className="company-anchor-section company-chapter company-chapter--ice">
    <section className="company-team" aria-labelledby="company-team-title">
      <div className="company-team-backdrop" aria-hidden="true" />
      <div className="container company-shell company-team-inner">
        <header className="company-chapter-head">
          <div className="company-chapter-head__main">
            <p className="company-chapter-kicker"><span className="company-chapter-index">02</span>{teamSection.eyebrow}</p>
            <h2 id="company-team-title">{teamSection.title}</h2>
          </div>
        </header>

        {executives.length > 0 && <ul className="company-team-executives" data-exec-count={executives.length} aria-label={pick('经营与战略管理', 'Executive leadership')}>
          {executives.map((member, index) => {
            const theme = resolveTheme(member.role, true);
            const displayName = isEn ? (teamNamesEn[member.name.trim()] || member.name) : member.name;
            const displayRole = isEn ? (teamRolesEn[member.role.trim()] || member.englishRole || member.role) : member.role;
            return <li className="company-team-exec-card" key={member.id}>
              <div className="company-team-exec-glow" aria-hidden="true" />
              <div className="company-team-exec-motif" aria-hidden="true">{theme.motif}</div>
              <div className="company-team-exec-media">
                {member.avatar
                  ? <MediaImage className="company-team-exec-avatar" src={member.avatar} alt={displayName} width={192} height={192} loading="lazy" showRetry={false} />
                  : <div className="company-team-exec-monogram" aria-hidden="true">
                      <span style={isEn ? { fontSize: '24px', letterSpacing: '0.04em' } : undefined}>{monogramFor(displayName, isEn)}</span>
                      <small>{String(index + 1).padStart(2, '0')}</small>
                    </div>}
              </div>
              <div className="company-team-exec-body">
                <div className="company-team-exec-title-row">
                  <h3>{displayName}</h3>
                  <span className="company-team-exec-role">{displayRole}</span>
                </div>
              </div>
            </li>;
          })}
        </ul>}

        {leads.length > 0 && <ul
          className="company-team-grid"
          data-lead-count={leads.length}
          style={{ '--team-lead-cols': Math.min(Math.max(leads.length, 1), 6) } as CSSProperties}
          aria-label={pick('专业与部门负责人', 'Department leads')}
        >
          {leads.map((member, idx) => {
            const index = executives.length + idx;
            const theme = resolveTheme(member.role, false);
            const displayName = isEn ? (teamNamesEn[member.name.trim()] || member.name) : member.name;
            const displayRole = isEn ? (teamRolesEn[member.role.trim()] || member.englishRole || member.role) : member.role;
            return <li className={`company-team-card company-team-card--${theme.tone}`} key={member.id}>
              <div className="company-team-card-motif" aria-hidden="true">{theme.motif}</div>
              <div className="company-team-card-top">
                {member.avatar
                  ? <MediaImage className="company-team-avatar" src={member.avatar} alt={displayName} width={144} height={144} loading="lazy" showRetry={false} />
                  : <span className="company-team-monogram" aria-hidden="true"><span style={isEn ? { fontSize: '16px', letterSpacing: '0.04em' } : undefined}>{monogramFor(displayName, isEn)}</span></span>}
                <span className="company-team-index" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>
              </div>
              <div className="company-team-card-body">
                <div className="company-team-card-name-row">
                  <h3>{displayName}</h3>
                  <span className="company-team-role">{displayRole}</span>
                </div>
              </div>
            </li>;
          })}
        </ul>}
        {showPillars && teamSection.pillars.length > 0 && <div className="company-team-pillars-panel" aria-labelledby="company-team-pillars-title">
          <div className="company-subheading">
            <div>
              <p className="company-subheading__kicker">COLLABORATIVE STRUCTURE</p>
              <h3 id="company-team-pillars-title">{teamSection.pillarsHeading}</h3>
            </div>
          </div>
          <ul className="company-team-pillar-list">
            {teamSection.pillars.map((pillar) => <li key={`${pillar.code}-${pillar.title}`}>
              <span className="company-team-pillar-code">{pillar.code}</span>
              <h4>{pillar.title}</h4>
            </li>)}
          </ul>
        </div>}
      </div>
    </section>
  </div>;
}
