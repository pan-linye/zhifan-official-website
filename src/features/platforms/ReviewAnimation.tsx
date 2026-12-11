import { useEffect, useRef, useState } from 'react';
import { useMotionPreference } from '../../components/MotionPreference';
import { ReviewGuardian } from './ReviewGuardian';
import { useLanguage } from '../../i18n/LanguageContext';
import './review-animation.css';

export function ReviewAnimation() {
  const { pick } = useLanguage();
  const root = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [hidden, setHidden] = useState(document.hidden);
  const [paused, setPaused] = useState(false);
  const { reduced, performance } = useMotionPreference();
  // Device capacity trims decorative loops; only the user's motion preference
  // turns the platform demonstration into a still.
  const still = reduced;
  const playback = still ? 'static' : paused || !visible || hidden ? 'paused' : 'playing';

  useEffect(() => {
    const element = root.current;
    if (!element) return;
    const headerHeight = Math.ceil(document.querySelector('header')?.getBoundingClientRect().height || 0);
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), {
      threshold: .08,
      rootMargin: `-${headerHeight}px 0px 0px 0px`,
    });
    observer.observe(element);
    const syncVisibility = () => setHidden(document.hidden);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      observer.disconnect();
      document.removeEventListener('visibilitychange', syncVisibility);
    };
  }, []);

  return <figure className="platform-editorial__visual">
    <div ref={root} className="platform-review" data-review-playback={playback} data-review-performance={performance} role="group" aria-label={pick('戏笙审核平台原生动画演示', 'Xisheng Review Platform native animation demo')}>
      <div className="platform-review__toolbar">
        {!still && <button type="button" className="platform-review__toggle" onClick={() => setPaused((value) => !value)} aria-label={paused ? pick('播放审核动效', 'Play review animation') : pick('暂停审核动效', 'Pause review animation')}>
          <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">{paused ? <path d="m5 3 7 5-7 5V3Z" /> : <path d="M5 3v10M11 3v10" />}</svg>
          {paused ? pick('播放', 'Play') : pick('暂停', 'Pause')}
        </button>}
      </div>
      <div className="platform-review__stage" aria-hidden="true">
        <div className="platform-review__glow" />
        <svg className="platform-review__orbits" viewBox="0 0 900 380" fill="none" focusable="false">
          <ellipse cx="450" cy="261" rx="349" ry="82" />
          <ellipse cx="450" cy="261" rx="283" ry="58" />
          <path d="M80 261H820M450 342V355M450 167V180" />
          <g className="platform-review__stars"><path d="M244 80v12m-6-6h12M675 129v10m-5-5h10" /><circle cx="310" cy="57" r="2" /><circle cx="637" cy="68" r="2.5" /></g>
        </svg>
        <div className="platform-review__guardian"><ReviewGuardian state="checking" motion={still ? 'pause' : 'play'} /></div>
      </div>
      <div className="platform-review__copy">
        <span className="platform-review__eyebrow">{pick('故事守护者', 'Story Guardian')}</span>
        <h4>{pick('正在审核', 'Reviewing')}<span className="platform-review__dots" aria-hidden="true"><i /><i /><i /></span></h4>
      </div>
      <div className="platform-review__cadence" aria-hidden="true"><span /></div>
    </div>
    <figcaption>{pick('戏笙审核平台 · 原生审核动效演示', 'Xisheng Review Platform · Native Review Demo')}</figcaption>
  </figure>;
}
