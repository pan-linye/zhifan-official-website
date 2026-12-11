export type ServiceKey = 'training' | 'ai' | 'distribution' | 'youth' | 'marketplace' | 'film';
export interface Service {
  id: ServiceKey; title: string; shortTitle: string; english: string; href: string;
  items: string[]; description: string; details: string[]; parentId?: ServiceKey;
}
// 公司资料依据企业知识库《海南智帆科技公司介绍》；来源页码保存在本地资料目录。
export const company = {
  name: '海南智帆科技有限责任公司', shortName: '智帆科技', english: 'ZHIFAN TECHNOLOGY',
  tagline: 'AI 视听全产业链服务商',
  vision: '让每一个有创意的人，都能用 AI 讲出自己的故事。',
  location: '中国 · 海南', email: 'admin@xishengai.com', phone: '', secondPhone: '', administrativePhone: '', address: '',
  summary: '扎根海南自贸港，围绕人才培训、内容生产、技术研发、全球发行与产业生态，构建 AI 视听内容的一体化服务体系。以完整业务体系、自研平台矩阵和智帆出海产业联盟，连接创作者、院校、企业与全球内容市场。',
};
export const services: Service[] = [
  { id: 'training', title: 'AI 影视职业实训', shortTitle: '影视实训', english: 'AI Film Training', href: '/services/training.html', items: ['校企合作', '项目实训', '导师指导'], description: '把课堂连接片场，在真实创作任务中学习 AI 影视制作。', details: ['面向校企合作与社会化职业培训，结合项目任务开展实训。', '以剧本、分镜、资产与成片串联创作过程，由导师提供指导与反馈。', '通过戏笙教学平台管理学习项目、作品提交与评审，积累可展示的创作成果。'] },
  { id: 'ai', title: '戏笙 AI 聚合平台', shortTitle: 'AI 聚合平台', english: 'XISHENG AI PLATFORM', href: '/services/ai.html', items: ['剧本拆解', '资产生成', '分镜制作', '视频与后期', '创客集市'], description: '围绕剧本、视觉资产与影像制作，为创作者提供连贯的 AI 创作支持。', details: ['衔接剧本拆解、视觉资产、分镜与视频后期，让创作项目逐步形成作品。', '通过平台内的创客集市发现剧本资产、创作者与定制支持。', '连接创作者、需求方与内容生产团队，开展创作协作。'] },
  { id: 'distribution', title: 'NOVADRAMAS 全球发行', shortTitle: '全球发行', english: 'Global Distribution', href: '/services/distribution.html', items: ['多语言内容', '海外发行', '运营分销'], description: '连接内容制作与海外观众，让故事走向全球。', details: ['依托自研 NOVADRAMAS 发行平台，面向海外用户提供 AI 短剧内容。', '围绕作品整理、多语言字幕与海外内容运营，衔接发行准备。', '结合集中运营与内容分销，为影视内容探索海外发行渠道。'] },
  { id: 'youth', title: '青少年 AI 科创培训', shortTitle: '青少年科创', english: 'Youth AI Education', href: '/services/youth.html', items: ['创意启蒙', '创作进阶', '项目实战'], description: '为 7—18 岁青少年提供适龄的 AI 创作体验。', details: ['课程覆盖 AI 绘画、AI 短视频、交互式网页与简易小游戏开发。', '依托自研戏盒子平台，结合青少年模式与内容风险过滤。', '向合作机构提供平台账号、教案、师资培训与评价体系，围绕作品开展学习。'] },
  { id: 'marketplace', parentId: 'ai', title: '创客集市', shortTitle: '创客集市', english: 'Creator Marketplace', href: '/services/marketplace.html', items: ['剧本与分镜', '配音与后期', '创作工具'], description: '戏笙 AI 聚合平台内的创作服务入口，连接创作者与需求方。', details: ['面向 AIGC 数字资产与创作服务，连接创作者、企业、品牌与制作团队。', '服务品类涵盖剧本定制、AI 创作 Skill、分镜、配音、后期与技术工具。', '通过作品展示、服务匹配、交付验收与质量评价，衔接人才培养与创作实践。'] },
  { id: 'film', title: 'AI 电影及影视制作', shortTitle: '影视制作', english: 'AI Film & Storytelling', href: '/services/film.html', items: ['AI 短剧', '文化题材', '电影开发'], description: '从策划、制作到后期，用技术拓展影像的表达。', details: ['围绕 AI 短剧、文化题材与电影项目，提供策划、制作及后期服务。', '代表作品包括《BESPOKE》《HOLLOW WALLS》《疯人院的女王》等，收录于 NOVADRAMAS 平台。', '《少年符南的远游》处于剧本备案打磨阶段；相关视觉为概念设计。'] },
];
// 保留旧业务键与链接供深链接兼容；一级入口只展示没有父级的业务。
export const primaryServices = services.filter((service) => !service.parentId);
export const businessPageHref = '/services.html';
export function serviceSectionHref(id: ServiceKey) {
  return `${businessPageHref}#${id === 'marketplace' ? 'ai' : id}`;
}
export interface CaseStudy {
  id: string; title: string; category: ServiceKey; client: string; href: string;
  description: string; type: string; status?: string; englishTitle?: string; platformHref?: string;
}
// 剧名、海报与公开剧情以 NOVADRAMAS 实际目录为准，来源归档在 .local/。
export const caseStudies: CaseStudy[] = [
  { id: 'bespoke', title: 'BESPOKE', category: 'film', client: '', href: '/works/bespoke.html', type: '短剧', description: '天才裁缝 Evelyn 为守住工作室、夺回被窃取的署名，揭开多年以前的背叛。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=67' },
  { id: 'hollow-walls', title: 'HOLLOW WALLS', category: 'film', client: '', href: '/works/hollow-walls.html', type: '短剧', description: '老公寓接连发生离奇失踪，被困的幸存者逐渐发现藏在墙内的致命秘密。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=69' },
  { id: 'mad-queen', title: '疯人院的女王', englishTitle: 'The Queen Returns from the Asylum', category: 'film', client: '', href: '/works/mad-queen.html', type: '短剧', description: '天才黑客闯入金融大亨的晚宴，为夺回科技帝国而卷入一场致命阴谋。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=65' },
  { id: 'red-sand', title: '赤沙镇', englishTitle: 'Chisha Town', category: 'film', client: '', href: '/works/red-sand.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=60' },
  { id: 'garage-shadow', title: '车库暗影', englishTitle: 'The Shadow in the Garage: The Retiree Killer', category: 'film', client: '', href: '/works/garage-shadow.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=58' },
  { id: 'white-robed', title: '白袍教父', englishTitle: 'The White Robe Godfather', category: 'film', client: '', href: '/works/white-robed.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=59' },
  { id: 'caught-cheating', title: 'Caught Him Cheating, Then Kissed His Brother', category: 'film', client: '', href: '/works/caught-cheating.html', type: '短剧', description: '撞见男友背叛后，她以亲吻他的兄弟回应这场感情变故。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=73' },
  { id: 'lost-causes-only', title: 'LOST CAUSES ONLY', category: 'film', client: '', href: '/works/lost-causes-only.html', type: '短剧', description: '年轻律师 Maya 与调查员 Tasha 携手，为被认为毫无胜算的普通人案件寻找关键证据。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=68' },
  { id: 'break-up-by-the-script', title: 'Break Up by the Script', category: 'film', client: '', href: '/works/break-up-by-the-script.html', type: '短剧', description: '专写分手台词的 Nora 被男友用自己的作品告别，两人在重演分手时重新面对彼此。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=70' },
  { id: 'quartet', title: 'Quartet', category: 'film', client: '', href: '/works/quartet.html', type: '短剧', description: '四位背景与个性迥异的女性合住一栋褐石公寓，在日常碰撞中建立意想不到的家。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=71' },
  { id: 'his-dead-wife', title: 'HIS DEAD WIFE LIVES BEHIND THE WALL', category: 'film', client: '', href: '/works/his-dead-wife.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=75' },
  { id: 'before-we-inherit', title: 'BEFORE WE INHERIT', category: 'film', client: '', href: '/works/before-we-inherit.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=74' },
  { id: 'blood-moon-vow', title: 'THE BLOOD MOON VOW', category: 'film', client: '', href: '/works/blood-moon-vow.html', type: '短剧', description: '一袭染血婚纱、一把银匕首，将 Nora 与吸血鬼继承人 Adrian 卷入家族争斗和婚礼谜案。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=76' },
  { id: 'last-table', title: 'The Last Table', category: 'film', client: '', href: '/works/last-table.html', type: '短剧', description: '为守住母亲留下的伦敦餐厅，Ava 参加烹饪竞赛，并发现合作顾问与收购方之间的联系。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=72' },
  { id: 'inheritor-password', title: 'Inheritor password', category: 'film', client: '', href: '/works/inheritor-password.html', type: '短剧', description: '天才黑客为夺回被窃取的科技帝国闯入财阀晚宴，却发现自己与控制世界基础设施的神秘系统密钥有关。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=66' },
  { id: 'zombies-hidden', title: 'Zombies hidden in the house', category: 'film', client: '', href: '/works/zombies-hidden.html', type: '短剧', description: '末日病毒席卷世界，一对夫妻藏起仍保有意识的感染儿子，在家人与生存之间艰难抉择。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=64' },
  { id: 'mind-reading-maid', title: 'The Mind-Reading Maid: The Billionaire’s Secret', category: 'film', client: '', href: '/works/mind-reading-maid.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=63' },
  { id: 'deadly-gamble', title: 'Deadly Gamble', category: 'film', client: '', href: '/works/deadly-gamble.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=62' },
  { id: 'panda-thief', title: 'Panda Thief', category: 'film', client: '', href: '/works/panda-thief.html', type: '短剧', description: 'NOVADRAMAS 平台收录的智帆短剧作品。', platformHref: 'https://www.novadramas.com/#/pagesSub/player/player?id=61' },
];
export interface Platform {
  id: string; title: string; english: string; description: string; href?: string; entryLabel?: string; features: string[]; parentId?: string;
}
export const platforms: Platform[] = [
  { id: 'teaching', title: '戏笙 AI 教学平台', english: 'TEACHING', description: '老师端与学生端协同，连接教学任务、创作画布和作品评审。', features: ['教学组管理', '作品提交与反馈', '教学过程记录'] },
  { id: 'production', title: '戏笙 AI 聚合平台', english: 'PRODUCTION', description: '在同一张画布中生成、编辑图片与视频，让灵感与素材保持连接。', href: 'https://www.xishengai.com/', entryLabel: '进入画布平台', features: ['图像与视频生成', '深度视频', '裁剪与剪切', '素材编组'] },
  { id: 'novadramas', title: 'NOVADRAMAS 发行平台', english: 'DISTRIBUTION', description: '面向海外用户，将作品播放、多语言内容与运营管理连接在一起。', href: 'https://www.novadramas.com/', entryLabel: '进入短剧平台', features: ['作品库与追剧', '多语言字幕', '内容运营'] },
  { id: 'youth', title: '戏盒子', english: 'YOUTH CREATION', description: '面向 7—18 岁青少年，提供适龄的 AI 创作工具与配套教学能力。', features: ['AI 绘画与短视频', '网页与小游戏创作', '班级与学员管理'] },
  { id: 'operations', title: '集中运营分销平台', english: 'OPERATIONS', description: '通过集中切片、内容分发与数据反馈，协同开展海外内容运营。', features: ['集中切片', '协同分发', '运营数据反馈'] },
  { id: 'marketplace', parentId: 'production', title: '创客集市', english: 'MARKETPLACE', description: '发现剧本资产与创作服务，也为自己的项目找到定制支持。', features: ['剧本资产', '创作者', '定制需求'] },
  { id: 'script', title: '戏笙剧本大师', english: 'SCRIPT', description: '辅助从题材创意、故事大纲到分集剧本和角色设定的创作。', features: ['题材与大纲', '分集结构', '角色与台词'] },
  { id: 'review', title: '戏笙审核平台', english: 'REVIEW', description: '上传剧本与视频，依据原文查看审核报告与修改建议，让下一稿更进一步。', href: 'https://www.xitaiai.com/review-rooms', entryLabel: '进入审核台', features: ['剧本与视频审核', '原文依据', '审核报告与修改建议'] },
];
export const primaryPlatforms = platforms.filter((platform) => !platform.parentId);
export const cooperationChannels = [
  { id: 'education', title: '院校合作', description: '共同开展产教融合实训与青少年 AI 科创课程。', items: ['实训课程', '教案与平台', '师资培训'] },
  { id: 'cities', title: '城市与园区合作', description: '围绕区域实训基地与数字内容产业开展协同。', items: ['实训基地', '产业协同', '资源对接'] },
  { id: 'enterprise', title: '企业合作', description: '连接 AI 影视定制、联合出品与海外发行。', items: ['内容定制', '联合出品', '海外发行'] },
  { id: 'creator', title: '创作者合作', description: '参与创作项目、服务交易与内容分发。', items: ['创作协作', '服务交易', '内容分发'] },
];
export const heroCopy = [
  { eyebrow: 'ZHIFAN TECHNOLOGY', title: '用 AI，讲好每一个故事', description: '从人才培养、内容制作到全球发行\n构建 AI 视听内容的全产业链能力', href: '/about.html', label: '认识智帆' },
  { eyebrow: 'ONE WORKFLOW · MORE POSSIBILITIES', title: '让创意，走到成片', description: '自研平台矩阵连接教学、创作、发行与交易\n让每一个创作环节自然协同', href: '/platforms.html', label: '探索技术平台' },
  { eyebrow: 'CREATE IN HAINAN · CONNECT THE WORLD', title: '好故事，值得被世界看见', description: '扎根海南自贸港，连接全球内容市场\n与院校、企业和创作者一同拓展影像的可能', href: '/hzhb.html', label: '携手合作' },
];
export const navigation = [
  { title: '首页', href: '/' }, { title: '业务板块', href: businessPageHref },
  { title: '技术平台', href: '/platforms.html' }, { title: '代表作品', href: '/products_1/2.html' },
  { title: '关于智帆', href: '/about.html' }, { title: '合作联系', href: '/contact.html' },
];
export const caseIdByPath: Record<string, string> = Object.fromEntries(caseStudies.map((item) => [item.href, item.id]));
export const serviceAliases: Record<string, { category: ServiceKey; initialType: string }> = {};
