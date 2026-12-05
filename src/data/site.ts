export type ServiceKey = 'training' | 'ai' | 'distribution' | 'youth' | 'marketplace' | 'film';
export interface Service {
  id: ServiceKey; title: string; shortTitle: string; english: string; href: string;
  items: string[]; description: string; details: string[];
}
// 公司资料依据企业知识库《海南智帆科技公司介绍》；来源页码保存在本地资料目录。
export const company = {
  name: '海南智帆科技有限责任公司', shortName: '智帆科技', english: 'ZHIFAN TECHNOLOGY',
  tagline: 'AI 视听全产业链服务商',
  vision: '让每一个有创意的人，都能用 AI 讲出自己的故事。',
  location: '中国 · 海南', phone: '', secondPhone: '', administrativePhone: '', address: '',
  summary: '扎根海南自贸港，围绕人才培训、内容生产、技术研发、全球发行与产业生态，构建 AI 视听内容的一体化服务体系。以六大业务板块、八大自研平台和智帆出海产业联盟，连接创作者、院校、企业与全球内容市场。',
};
export const services: Service[] = [
  { id: 'training', title: 'AI 影视职业实训', shortTitle: '影视实训', english: 'AI Film Training', href: '/services/training.html', items: ['校企合作', '项目实训', '导师指导'], description: '把课堂连接片场，在真实创作任务中学习 AI 影视制作。', details: ['面向校企合作与社会化职业培训，结合项目任务开展实训。', '以剧本、分镜、资产与成片串联创作过程，由导师提供指导与反馈。', '通过戏笙教学平台管理学习项目、作品提交与评审，积累可展示的创作成果。'] },
  { id: 'ai', title: 'AI 创作画布开发', shortTitle: '画布开发', english: 'AI Canvas Development', href: '/services/ai.html', items: ['剧本拆解', '资产生成', '分镜制作', '视频与后期'], description: '从剧本到成片，把模型、资产与任务组织进同一套工作流。', details: ['覆盖剧本拆解、资产生成、分镜设计、视频制作与后期剪辑。', '支持多模型调度、多参考生成、局部编辑与批量任务管理。', '通过统一创作入口，减少团队在不同制作工具之间切换。'] },
  { id: 'distribution', title: 'NOVADRAMAS 全球发行', shortTitle: '全球发行', english: 'Global Distribution', href: '/services/distribution.html', items: ['多语言内容', '海外发行', '运营分销'], description: '连接内容制作与海外观众，让故事走向全球。', details: ['依托自研 NOVADRAMAS 发行平台，面向海外用户提供 AI 短剧内容。', '整合作品库、搜索、追剧、多语言字幕与内容管理能力。', '结合集中运营与内容分销，为影视内容探索海外发行渠道。'] },
  { id: 'youth', title: '青少年 AI 科创培训', shortTitle: '青少年科创', english: 'Youth AI Education', href: '/services/youth.html', items: ['创意启蒙', '创作进阶', '项目实战'], description: '为 7—18 岁青少年提供适龄的 AI 创作体验。', details: ['课程覆盖 AI 绘画、AI 短视频、交互式网页与简易小游戏开发。', '依托自研戏盒子平台，结合青少年模式与内容风险过滤。', '向合作机构提供平台账号、教案、师资培训与评价体系，围绕作品开展学习。'] },
  { id: 'marketplace', title: '创客集市', shortTitle: '创客集市', english: 'Creator Marketplace', href: '/services/marketplace.html', items: ['剧本与分镜', '配音与后期', '创作工具'], description: '连接创作者与需求方，让创意与技能找到合适的项目。', details: ['面向 AIGC 数字资产与创作服务，连接创作者、企业、品牌与制作团队。', '服务品类涵盖剧本定制、AI 创作 Skill、分镜、配音、后期与技术工具。', '通过作品展示、服务匹配、交付验收与质量评价，衔接人才培养与创作实践。'] },
  { id: 'film', title: 'AI 电影及影视制作', shortTitle: '影视制作', english: 'AI Film & Storytelling', href: '/services/film.html', items: ['AI 短剧', '文化题材', '电影开发'], description: '从策划、制作到后期，用技术拓展影像的表达。', details: ['围绕 AI 短剧、文化题材与电影项目，提供策划、制作及后期服务。', '代表短剧包括《疯人院的女王》《赤沙镇》《车库暗影》《白袍教父》。', '《少年符南的远游》处于剧本备案打磨阶段；相关视觉为概念设计。'] },
];
export interface CaseStudy {
  id: string; title: string; category: ServiceKey; client: string; href: string;
  description: string; type: string; status?: string;
}
export const caseStudies: CaseStudy[] = [
  { id: 'mad-queen', title: '疯人院的女王', category: 'film', client: '', href: '/works/mad-queen.html', type: 'AI 短剧', description: '智帆科技代表 AI 短剧作品，以 AI 影视工作流完成内容创作与视觉呈现。' },
  { id: 'red-sand', title: '赤沙镇', category: 'film', client: '', href: '/works/red-sand.html', type: 'AI 短剧', description: '智帆科技代表 AI 短剧作品，探索 AI 技术与类型故事的结合。' },
  { id: 'garage-shadow', title: '车库暗影', category: 'film', client: '', href: '/works/garage-shadow.html', type: 'AI 短剧', description: '智帆科技代表 AI 短剧作品，呈现从创作资产到影像制作的项目实践。' },
  { id: 'white-robed', title: '白袍教父', category: 'film', client: '', href: '/works/white-robed.html', type: 'AI 短剧', description: '智帆科技代表 AI 短剧作品，连接 AI 内容制作与海外发行场景。' },
];
export interface Platform {
  id: string; title: string; english: string; description: string; href?: string; entryLabel?: string; features: string[];
}
export const platforms: Platform[] = [
  { id: 'teaching', title: '戏笙 AI 教学平台', english: 'TEACHING', description: '老师端与学生端协同，连接教学任务、创作画布和作品评审。', features: ['教学组管理', '作品提交与反馈', '教学过程记录'] },
  { id: 'production', title: '戏笙 AI 聚合平台', english: 'PRODUCTION', description: '覆盖剧本、资产、分镜、视频与后期的 AI 影视创作工作台。', href: 'https://www.xishengai.com/', entryLabel: '进入画布平台', features: ['多模型调度', '多参考生成与局部编辑', '批量任务管理'] },
  { id: 'novadramas', title: 'NOVADRAMAS 发行平台', english: 'DISTRIBUTION', description: '面向海外用户，将作品播放、多语言内容与运营管理连接在一起。', features: ['作品库与追剧', '多语言字幕', '内容运营'] },
  { id: 'youth', title: '戏盒子', english: 'YOUTH CREATION', description: '面向 7—18 岁青少年，提供适龄的 AI 创作工具与配套教学能力。', features: ['AI 绘画与短视频', '网页与小游戏创作', '班级与学员管理'] },
  { id: 'operations', title: '集中运营分销平台', english: 'OPERATIONS', description: '通过集中切片、内容分发与数据反馈，协同开展海外内容运营。', features: ['集中切片', '协同分发', '运营数据反馈'] },
  { id: 'marketplace', title: '创客集市', english: 'MARKETPLACE', description: '连接创作者与需求方，围绕数字资产和创作服务开展项目合作。', features: ['创作者店铺', '服务匹配', '交付与评价'] },
  { id: 'script', title: '戏笙剧本大师', english: 'SCRIPT', description: '辅助从题材创意、故事大纲到分集剧本和角色设定的创作。', features: ['题材与大纲', '分集结构', '角色与台词'] },
  { id: 'review', title: '戏笙审核平台', english: 'REVIEW', description: '在剧本、画面与成片阶段识别内容风险，提供复核与修改线索。', href: 'http://www.xitaiai.com', entryLabel: '进入镜像站', features: ['多模型交叉审核', '分阶段内容复核', '风险定位与修改建议'] },
];
export const cooperationChannels = [
  { id: 'education', title: '院校合作', description: '共同开展产教融合实训与青少年 AI 科创课程。', items: ['实训课程', '教案与平台', '师资培训'] },
  { id: 'cities', title: '城市与园区合作', description: '围绕区域实训基地与数字内容产业开展协同。', items: ['实训基地', '产业协同', '资源对接'] },
  { id: 'enterprise', title: '企业合作', description: '连接 AI 影视定制、联合出品与海外发行。', items: ['内容定制', '联合出品', '海外发行'] },
  { id: 'creator', title: '创作者合作', description: '参与创作项目、服务交易与内容分发。', items: ['创作协作', '服务交易', '内容分发'] },
];
export const heroCopy = [
  { eyebrow: 'ZHIFAN TECHNOLOGY', title: '用 AI，讲好每一个故事', description: '从人才培养、内容制作到全球发行\n构建 AI 视听内容的全产业链能力', href: '/about.html', label: '认识智帆' },
  { eyebrow: 'ONE WORKFLOW · MORE POSSIBILITIES', title: '让创意，走到成片', description: '八大自研平台连接教学、创作、发行与交易\n让每一个创作环节自然协同', href: '/platforms.html', label: '探索技术平台' },
  { eyebrow: 'CREATE IN HAINAN · CONNECT THE WORLD', title: '好故事，值得被世界看见', description: '扎根海南自贸港，连接全球内容市场\n与院校、企业和创作者一同拓展影像的可能', href: '/hzhb.html', label: '携手合作' },
];
export const navigation = [
  { title: '首页', href: '/' }, { title: '业务板块', href: '/services/ai.html' },
  { title: '技术平台', href: '/platforms.html' }, { title: '代表作品', href: '/products_1/2.html' },
  { title: '关于智帆', href: '/about.html' }, { title: '合作联系', href: '/contact.html' },
];
export const caseIdByPath: Record<string, string> = Object.fromEntries(caseStudies.map((item) => [item.href, item.id]));
export const serviceAliases: Record<string, { category: ServiceKey; initialType: string }> = {};
