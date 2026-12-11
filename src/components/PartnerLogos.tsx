import { useEffect, useState } from 'react';
import type { Partner } from '../data/site';
import { partnerSeed } from '../data/site';
import { MediaImage } from './Media';
import { useLanguage } from '../i18n/LanguageContext';
import { partnerNamesEn } from '../i18n/translations';
import './partner-logos.css';

type PublicPartner = Pick<Partner, 'id' | 'name' | 'logo' | 'website' | 'order'>;

const fallbackPartners = partnerSeed
  .filter((partner) => partner.status === 'published')
  .sort((a, b) => a.order - b.order)
  .map(({ id, name, logo, website, order }) => ({ id, name, logo, website, order }));

function isPublicPartner(value: unknown): value is PublicPartner {
  if (!value || typeof value !== 'object') return false;
  const partner = value as Partial<PublicPartner>;
  return typeof partner.id === 'string' && typeof partner.name === 'string' && typeof partner.logo === 'string'
    && typeof partner.website === 'string' && typeof partner.order === 'number' && Number.isSafeInteger(partner.order);
}

/**
 * Split full registered Chinese corporate names into primary brand name + legal/regional suffix
 * so every partner displays a balanced single-line brand headline while preserving 100% of the exact name.
 */
function splitPartnerDisplayName(rawName: string): { brand: string; suffix: string } {
  const name = rawName.trim();
  const match = /^(.*?)((?:[（(][^）)]+[）)])?(?:文化传媒|教育科技|网络科技|信息科技|数字科技|教育)?(?:有限责任公司|股份有限公司|有限公司))$/.exec(name);
  if (match && match[1].trim().length >= 2) {
    return { brand: match[1].trim(), suffix: match[2].trim() };
  }
  return { brand: name, suffix: '' };
}

function PartnerCell({ partner, index }: { partner: PublicPartner; index: number }) {
  const { isEn, pick } = useLanguage();
  const hasLogo = Boolean(partner.logo);
  const enEntry = isEn ? partnerNamesEn[partner.name.trim()] : undefined;
  const { brand, suffix } = enEntry
    ? { brand: enEntry.brand, suffix: enEntry.suffix }
    : splitPartnerDisplayName(partner.name);
  const fullName = enEntry ? enEntry.full : partner.name;
  const indexLabel = String(index + 1).padStart(2, '0');
  const itemClass = `partner-logos__cell${hasLogo ? ' partner-logos__cell--logo' : ' partner-logos__cell--text'}${partner.website ? ' partner-logos__cell--linked' : ''}`;

  const inner = (
    <>
      <span className="partner-logos__index" aria-hidden="true">{indexLabel}</span>
      {hasLogo ? (
        <span className="partner-logos__mark">
          <MediaImage
            className={`partner-logos__image partner-logos__image--${partner.id}`}
            src={partner.logo}
            alt={fullName}
            width={330}
            height={117}
            loading="lazy"
            showRetry={false}
          />
        </span>
      ) : (
        <span className="partner-logos__typography">
          <strong className="partner-logos__brand">{brand}</strong>
          {suffix && <small className="partner-logos__suffix">{suffix}</small>}
        </span>
      )}
      {partner.website && <span className="partner-logos__external" aria-hidden="true">↗</span>}
    </>
  );

  if (!partner.website) return <div className={itemClass}>{inner}</div>;
  return (
    <a className={itemClass} href={partner.website} target="_blank" rel="noopener noreferrer" aria-label={pick(`${fullName}（在新窗口打开）`, `${fullName} (opens in a new tab)`)}>
      {inner}
    </a>
  );
}

export function PartnerLogos({ className = '', embedded = false }: { className?: string; embedded?: boolean }) {
  const { pick } = useLanguage();
  const [partners, setPartners] = useState<PublicPartner[]>(fallbackPartners);

  useEffect(() => {
    let disposed = false;
    let controller: AbortController | undefined;
    async function load() {
      controller?.abort();
      controller = new AbortController();
      try {
        const response = await fetch('/api/partners', { cache: 'no-cache', signal: controller.signal });
        if (!response.ok) throw new Error('合作单位暂时无法读取。');
        const value = await response.json() as { partners?: unknown };
        if (!disposed && Array.isArray(value.partners)) {
          const next = value.partners.filter(isPublicPartner).sort((a, b) => a.order - b.order);
          setPartners(next);
        }
      } catch {
        // Keep the bundled seed visible when the local content service is unavailable.
      }
    }
    void load();
    const refresh = () => { if (document.visibilityState === 'visible') void load(); };
    document.addEventListener('visibilitychange', refresh);
    const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('zhifan-partners') : undefined;
    if (channel) channel.addEventListener('message', refresh);
    return () => {
      disposed = true;
      controller?.abort();
      document.removeEventListener('visibilitychange', refresh);
      channel?.close();
    };
  }, []);

  if (partners.length === 0) return null;

  const TitleTag = embedded ? 'h3' : 'h2';

  return <section className={`partner-logos ${embedded ? 'partner-logos--embedded ' : ''}${className}`.trim()} aria-labelledby="partner-logos-title">
    <div className={embedded ? 'partner-logos__inner' : 'container'}>
      <div className="partner-logos__heading">
        <div>
          <p className="partner-logos__eyebrow">PARTNER NETWORK</p>
          <TitleTag id="partner-logos-title">{pick('合作单位', 'Partners')}</TitleTag>
        </div>
      </div>
      <div className="partner-logos__matrix">
        {partners.map((partner, index) => <PartnerCell key={partner.id} partner={partner} index={index} />)}
      </div>
    </div>
  </section>;
}
