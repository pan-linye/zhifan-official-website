import { useId } from 'react';
import { useLanguage } from '../../i18n/LanguageContext';

type Icon = 'task' | 'canvas' | 'submit' | 'feedback' | 'library' | 'episodes' | 'subtitles' | 'play' | 'brush' | 'web' | 'game' | 'spark' | 'cut' | 'share' | 'chart' | 'idea' | 'outline' | 'character' | 'risk';

// These are schematic symbols, not reconstructed product screens. Labels follow
// company introduction pp. 13, 15, 16, 17, 19 and 20; no live counts or states.
function Symbol({ icon }: { icon: Icon }) {
  switch (icon) {
    case 'task': return <><rect x="-12" y="-15" width="24" height="31" rx="2" /><path d="M-5-15v-3H5v6H-5zM-6-3H6M-6 4H6M-6 11H2" /></>;
    case 'canvas': return <><rect x="-17" y="-12" width="13" height="13" rx="1" /><rect x="5" y="3" width="13" height="13" rx="1" /><path d="M-4-5H7V3M-10 1v9H5" /><circle cx="-11" cy="-7" r="1.5" /></>;
    case 'submit': return <><path d="M-16 3v13h32V3M0 8v-25M-8-9l8-8 8 8" /></>;
    case 'feedback': return <><path d="M-17-13h34v23H0l-10 8v-8h-7zM-9-5H9M-9 2H3" /></>;
    case 'library': return <><rect x="-11" y="-13" width="25" height="29" rx="2" /><path d="M-16 10V-18H9M-2-4l9 6-9 6z" /></>;
    case 'episodes': return <><rect x="-16" y="-15" width="28" height="11" rx="1" /><rect x="-12" y="-1" width="28" height="11" rx="1" /><path d="M-8 16h28M-10-11v3M-6 3v3M6-11v3M10 3v3" /></>;
    case 'subtitles': return <><circle cx="0" cy="-2" r="16" /><path d="M-16-2h32M0-18c-10 8-10 24 0 32M0-18c10 8 10 24 0 32M-11-12c7 4 15 4 22 0M-11 8c7-4 15-4 22 0" /><path d="M-13 20h26" /></>;
    case 'play': return <><rect x="-18" y="-12" width="36" height="25" rx="3" /><path d="M-4-6l10 7-10 7zM-10 18h20" /></>;
    case 'brush': return <><path d="M-3 5L12-15c2-3 7 1 5 4L2 10M-3 5l5 5M-4 6c-8-1-5 9-13 10 10 4 18-3 13-10z" /></>;
    case 'web': return <><rect x="-18" y="-14" width="36" height="29" rx="2" /><path d="M-18-6h36M-9-10h1M-4-10h1M-5 1l-5 4 5 4M5 1l5 4-5 4" /></>;
    case 'game': return <><path d="M-11-9h22c6 0 10 20 5 23-4 2-8-6-11-6H-5c-3 0-7 8-11 6-5-3-1-23 5-23zM-9-4v10M-14 1h10M8-2h.1M13 3h.1" /></>;
    case 'spark': return <><path d="M0-18l4 13 14 5-14 5-4 13-4-13-14-5 14-5zM14-17v8M10-13h8" /></>;
    case 'cut': return <><rect x="-18" y="-13" width="36" height="26" rx="2" /><path d="M-6-13v26M6-13v26M-14-9h3M-2-9h3M10-9h3M-14 9h3M-2 9h3M10 9h3" /></>;
    case 'share': return <><circle cx="-13" cy="0" r="5" /><circle cx="13" cy="-13" r="5" /><circle cx="13" cy="13" r="5" /><path d="M-9-3l18-8M-9 3l18 8" /></>;
    case 'chart': return <><path d="M-17-15v31h35M-11 8l10-10 9 4 9-13" /><circle cx="-11" cy="8" r="2" /><circle cx="-1" cy="-2" r="2" /><circle cx="8" cy="2" r="2" /><circle cx="17" cy="-11" r="2" /></>;
    case 'idea': return <><path d="M-6 9c0-7-7-7-7-15a13 13 0 0126 0c0 8-7 8-7 15M-6 10H6M-5 15H5M-2 19h4M0-15v7M-5-10l5 5 5-5" /></>;
    case 'outline': return <><path d="M-13-18H5l9 9v27h-27zM5-18v9h9M-6-2H7M-6 5H7M-6 12H3" /></>;
    case 'character': return <><circle cx="0" cy="-8" r="9" /><path d="M-17 18c0-19 34-19 34 0" /></>;
    case 'risk': return <><path d="M-14 18v-36M-14-16H13l-5 8 5 8h-27" /><path d="M-7-8h7" /></>;
  }
}

function Node({ x, y, label, icon, compact = false }: { x: number; y: number; label: string; icon: Icon; compact?: boolean }) {
  return <g className="platform-editorial__diagram-node" transform={`translate(${x} ${y})`}>
    <circle className="platform-editorial__diagram-halo" r={compact ? 27 : 31} />
    <g className="platform-editorial__diagram-symbol"><Symbol icon={icon} /></g>
    <text y={compact ? 47 : 51} textAnchor="middle">{label}</text>
  </g>;
}

const descriptionsZh: Record<string, string> = {
  teaching: '学习任务、创作画布、作品提交与教师反馈形成教学闭环。',
  novadramas: '作品库连接播放追剧，内容端管理分集与多语言字幕。',
  youth: 'AI 绘画、AI 短视频、交互网页与简易游戏是并列的创作媒介。',
  operations: '内容切片经协作分发，衔接发布与转化数据。',
  script: '题材创意形成故事大纲，再组织分集剧本与角色设定。',
  review: '剧本、画面、成片分阶段复核，提供风险标记与修改建议。',
};

const descriptionsEn: Record<string, string> = {
  teaching: 'Assignments, creative canvas, project submissions, and instructor feedback form a closed learning loop.',
  novadramas: 'Drama catalog connects streaming playback while managing episodes and multilingual subtitles.',
  youth: 'AI art, short video, interactive web apps, and mini-games connect around the guided task canvas.',
  operations: 'Centralized clips flow through collaborative distribution into publishing and conversion analytics.',
  script: 'Story concepts evolve into structured outlines, episodic scripts, and character profiles.',
  review: 'Scripts, visuals, and final cuts undergo staged review with risk flags and revision notes.',
};

export function ProductDiagram({ product }: { product: string }) {
  const { isEn, pick } = useLanguage();
  const uid = useId().replace(/:/g, '');
  const marker = `${uid}-arrow`;
  let drawing;
  switch (product) {
    case 'teaching': drawing = <>
      <g className="platform-editorial__diagram-links" markerEnd={`url(#${marker})`}><path d="M96 77h44M216 77h44M336 77h44" /><path className="platform-editorial__diagram-guide" d="M420 146v32H60v-32" /></g>
      <Node x={60} y={77} label={pick('学习任务', 'Assignments')} icon="task" /><Node x={180} y={77} label={pick('创作画布', 'Canvas')} icon="canvas" /><Node x={300} y={77} label={pick('作品提交', 'Submission')} icon="submit" /><Node x={420} y={77} label={pick('教师反馈', 'Feedback')} icon="feedback" />
    </>; break;
    case 'novadramas': drawing = <>
      <g className="platform-editorial__diagram-links" markerEnd={`url(#${marker})`}><path d="M96 97h35V55h64M131 97v58h64M276 55h94" /></g>
      <Node x={60} y={97} label={pick('作品库', 'Catalog')} icon="library" /><Node x={235} y={55} label={pick('分集管理', 'Episodes')} icon="episodes" compact /><Node x={410} y={55} label={pick('多语言字幕', 'Subtitles')} icon="subtitles" compact /><Node x={235} y={155} label={pick('播放追剧', 'Streaming')} icon="play" compact />
    </>; break;
    case 'youth': drawing = <>
      <g className="platform-editorial__diagram-links platform-editorial__diagram-guide"><path d="M210 96L97 61M270 96l113-35M210 124L97 159M270 124l113 35" /></g>
      <Node x={60} y={53} label={pick('AI 绘画', 'AI Art')} icon="brush" compact /><Node x={420} y={53} label={pick('AI 短视频', 'Short Video')} icon="play" compact /><Node x={60} y={153} label={pick('交互网页', 'Web Apps')} icon="web" compact /><Node x={420} y={153} label={pick('简易游戏', 'Mini Games')} icon="game" compact /><Node x={240} y={110} label={pick('任务画布', 'Task Canvas')} icon="spark" />
    </>; break;
    case 'operations': drawing = <>
      <g className="platform-editorial__diagram-links" markerEnd={`url(#${marker})`}><path d="M100 90h100M280 90h100" /></g>
      <Node x={60} y={90} label={pick('内容切片', 'Clipping')} icon="cut" /><Node x={240} y={90} label={pick('协作分发', 'Distribution')} icon="share" /><Node x={420} y={90} label={pick('发布与转化', 'Analytics')} icon="chart" />
    </>; break;
    case 'script': drawing = <>
      <g className="platform-editorial__diagram-links" markerEnd={`url(#${marker})`}><path d="M90 100h52M216 100h64V49h70M280 100v60h70" /></g>
      <Node x={50} y={100} label={pick('题材创意', 'Concept')} icon="idea" /><Node x={180} y={100} label={pick('故事大纲', 'Outline')} icon="outline" /><Node x={390} y={49} label={pick('分集剧本', 'Episodes')} icon="episodes" compact /><Node x={390} y={160} label={pick('角色设定', 'Characters')} icon="character" compact />
    </>; break;
    case 'review': drawing = <>
      <g className="platform-editorial__diagram-links" markerEnd={`url(#${marker})`}><path d="M110 48h90M280 48h90" /><path className="platform-editorial__diagram-guide" markerEnd="none" d="M70 105v35h340v-35M240 105v26" /></g>
      <Node x={70} y={48} label={pick('剧本', 'Script')} icon="outline" compact /><Node x={240} y={48} label={pick('画面', 'Visuals')} icon="canvas" compact /><Node x={410} y={48} label={pick('成片', 'Final Cut')} icon="play" compact />
      <g className="platform-editorial__diagram-risk" transform="translate(240 163)"><g className="platform-editorial__diagram-symbol"><Symbol icon="risk" /></g><text y="44" textAnchor="middle">{pick('风险标记 · 修改建议', 'Risk Flags · Revision Notes')}</text></g>
    </>; break;
    default: return null;
  }
  const descriptions = isEn ? descriptionsEn : descriptionsZh;
  return <figure className="platform-editorial__diagram" data-product={product}>
    <svg viewBox="0 0 480 220" role="img" aria-labelledby={`${uid}-title`}><title id={`${uid}-title`}>{descriptions[product]}</title><defs><marker id={marker} viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path className="platform-editorial__diagram-arrow" d="M1 1l5 3-5 3" /></marker></defs>{drawing}</svg>
    <figcaption>{pick('功能示意', 'Workflow Overview')}</figcaption>
  </figure>;
}
