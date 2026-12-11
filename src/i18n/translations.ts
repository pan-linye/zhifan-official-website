import type { ServiceKey } from '../data/site';
import type { PublicWorkItem, SiteConfig } from '../data/SiteDataContext';
import type { CompanyNewsArticle } from '../features/company/news';

const zhToEnMap: Record<string, string> = {
  // Company
  '海南智帆科技有限责任公司': 'Hainan Zhifan Technology Co., Ltd.',
  '智帆科技': 'Zhifan Tech',
  'AI 视听全产业链服务商': 'Full-Chain AI Audiovisual Service Provider',
  '让每一个有创意的人，都能用 AI 讲出自己的故事。': 'Empowering every creative mind to tell their own story with AI.',
  '中国 · 海南': 'Hainan, China',
  '扫码联系智帆科技': 'Scan to connect with Zhifan Tech',
  '扫码联系我们': 'Scan to connect with us',
  '官方微信二维码': 'Official WeChat QR Code',
  '官方二维码': 'Official QR Code',
  '创意 · 技术 · 全球视野': 'Creativity · Technology · Global Vision',
  '扎根海南自贸港，围绕人才培训、内容生产、技术研发、全球发行与产业生态，构建 AI 视听内容的一体化服务体系。以完整业务体系、自研平台矩阵和智帆出海产业联盟，连接创作者、院校、企业与全球内容市场。':
    'Rooted in the Hainan Free Trade Port, Zhifan Technology builds an integrated AI audiovisual ecosystem spanning talent training, content production, R&D, global distribution, and industry collaboration—connecting creators, universities, enterprises, and global audiences through proprietary platforms and the Zhifan Global Content Industry Alliance.',
  '智帆企业介绍资料中的园区景观': 'Hainan industry park campus featured in Zhifan corporate materials',
  '企业介绍中的海南园区景观': 'Hainan industry park campus featured in corporate materials',
  '开放合作 · 共创产业生态': 'Open Collaboration · Co-creating the Ecosystem',

  // Hero slides & film titles
  '用 AI，讲好每一个故事': 'Tell Every Story Well with AI',
  '从人才培养、内容制作到全球发行\n构建 AI 视听内容的全产业链能力':
    'From talent training and content production to global distribution,\nbuilding full-chain capabilities for AI audiovisual storytelling.',
  '认识智帆': 'Discover Zhifan',
  '让创意，走到成片': 'From Spark to Final Cut',
  '自研平台矩阵连接教学、创作、发行与交易\n让每一个创作环节自然协同':
    'Our proprietary platform matrix connects teaching, creation, review, and distribution\nso every stage of production flows together.',
  '探索技术平台': 'Explore Platforms',
  '好故事，值得被世界看见': 'Great Stories Deserve a Global Stage',
  '扎根海南自贸港，连接全球内容市场\n与院校、企业和创作者一同拓展影像的可能':
    'Rooted in the Hainan Free Trade Port and connected to global markets,\nexpanding the possibilities of cinema with universities, enterprises, and creators.',
  '携手合作': 'Partner With Us',
  '流光': 'Refraction',
  '越界': 'Crossing',
  '凌空': 'Ascent',

  // Statistics
  '业务板块': 'Business Segments',
  '技术平台': 'Tech Platforms',
  '联盟方向': 'Alliance Sectors',
  '合作通道': 'Partnership Tracks',

  // Services
  'AI 影视职业实训': 'AI Film Vocational Training',
  '影视实训': 'Film Training',
  '校企合作': 'University Partnerships',
  '项目实训': 'Project Studios',
  '导师指导': 'Mentor Guidance',
  '把课堂连接片场，在真实创作任务中学习 AI 影视制作。':
    'Bridging classrooms and production sets through hands-on AI filmmaking projects.',
  '面向校企合作与社会化职业培训，结合项目任务开展实训。':
    'Designed for university-enterprise programs and vocational training around real production briefs.',
  '以剧本、分镜、资产与成片串联创作过程，由导师提供指导与反馈。':
    'Connects screenwriting, storyboarding, visual assets, and final cuts with mentor guidance and critique.',
  '通过戏笙教学平台管理学习项目、作品提交与评审，积累可展示的创作成果。':
    'Manages projects, submissions, and reviews on the Xisheng Teaching Platform to build portfolio-ready works.',

  '戏笙 AI 聚合平台': 'Xisheng AI Creation Platform',
  'AI 聚合平台': 'Xisheng AI',
  '剧本拆解': 'Script Breakdown',
  '资产生成': 'Asset Generation',
  '分镜制作': 'Storyboarding',
  '视频与后期': 'Video & Post',
  '创客集市': 'Creator Marketplace',
  '围绕剧本、视觉资产与影像制作，为创作者提供连贯的 AI 创作支持。':
    'Cohesive AI creative workflows spanning scripts, visual assets, and video production.',
  '衔接剧本拆解、视觉资产、分镜与视频后期，让创作项目逐步形成作品。':
    'Links script breakdown, visual assets, storyboards, and video post-production into finished works.',
  '通过平台内的创客集市发现剧本资产、创作者与定制支持。':
    'Discover script assets, creators, and custom production support through the built-in Creator Marketplace.',
  '连接创作者、需求方与内容生产团队，开展创作协作。':
    'Connects individual creators, clients, and production teams for seamless collaboration.',

  'NOVADRAMAS 全球发行': 'NOVADRAMAS Global Distribution',
  '全球发行': 'Global Distribution',
  '多语言内容': 'Multilingual Content',
  '海外发行': 'Global Release',
  '运营分销': 'Distribution Ops',
  '连接内容制作与海外观众，让故事走向全球。':
    'Connecting content creators with international audiences to bring stories worldwide.',
  '依托自研 NOVADRAMAS 发行平台，面向海外用户提供 AI 短剧内容。':
    'Delivers AI short dramas to international viewers via our proprietary NOVADRAMAS streaming platform.',
  '围绕作品整理、多语言字幕与海外内容运营，衔接发行准备。':
    'Streamlines catalog packaging, multilingual subtitling, and overseas content operations.',
  '结合集中运营与内容分销，为影视内容探索海外发行渠道。':
    'Combines centralized clip operations and distribution networks to expand overseas release channels.',

  '青少年 AI 科创培训': 'Youth AI Innovation Education',
  '青少年科创': 'Youth AI Edu',
  '创意启蒙': 'Creative Discovery',
  '创作进阶': 'Skill Progression',
  '项目实战': 'Project Practice',
  '为 7—18 岁青少年提供适龄的 AI 创作体验。':
    'Age-appropriate AI creative learning experiences designed for youth aged 7–18.',
  '课程覆盖 AI 绘画、AI 短视频、交互式网页与简易小游戏开发。':
    'Curriculum covers AI illustration, AI short video, interactive web pages, and mini-game creation.',
  '依托戏笙审核平台内的戏盒子模块，结合青少年模式与内容风险过滤。':
    'Powered by the XiBox module within the Xisheng Review Platform with youth mode and content safety filtering.',
  '向合作机构提供平台账号、教案、师资培训与评价体系，围绕作品开展学习。':
    'Provides partner institutions with platform accounts, lesson plans, teacher training, and project evaluation.',

  '剧本与分镜': 'Scripts & Storyboards',
  '配音与后期': 'Voice & Post',
  '创作工具': 'Creative Tools',
  '戏笙 AI 聚合平台内的创作服务入口，连接创作者与需求方。':
    'The creative service hub inside Xisheng AI connecting creators with project briefs.',
  '面向 AIGC 数字资产与创作服务，连接创作者、企业、品牌与制作团队。':
    'Connects creators, enterprises, brands, and studios for AIGC digital assets and production services.',
  '服务品类涵盖剧本定制、AI 创作 Skill、分镜、配音、后期与技术工具。':
    'Covers custom scripts, AI creative skills, storyboarding, voice acting, post-production, and tools.',
  '通过作品展示、服务匹配、交付验收与质量评价，衔接人才培养与创作实践。':
    'Bridges talent training and real-world delivery through portfolios, matching, acceptance, and quality review.',

  'AI 电影及影视制作': 'AI Film & Drama Production',
  '影视制作': 'Film Production',
  'AI 短剧': 'AI Short Dramas',
  '文化题材': 'Cultural Stories',
  '电影开发': 'Feature Development',
  '从策划、制作到后期，用技术拓展影像的表达。':
    'Expanding cinematic expression with AI from development and production to post.',
  '围绕 AI 短剧、文化题材与电影项目，提供策划、制作及后期服务。':
    'End-to-end development, production, and post-production across AI short dramas, cultural titles, and films.',
  '代表作品包括《BESPOKE》《HOLLOW WALLS》《疯人院的女王》等，收录于 NOVADRAMAS 平台。':
    'Selected titles including BESPOKE, HOLLOW WALLS, and The Queen Returns from the Asylum stream on NOVADRAMAS.',
  '《少年符南的远游》处于剧本备案打磨阶段；相关视觉为概念设计。':
    'The Young Fu Nan’s Odyssey is currently in script filing and refinement, with concept visuals in development.',
  '影视拍摄与 AI 视听制作 · 场景配图': 'Cinema Production & AI Visual Storytelling · Scene Illustration',

  // Platforms
  '戏笙 AI 教学平台': 'Xisheng AI Teaching Platform',
  '教学平台': 'Teaching',
  '老师端与学生端协同，连接教学任务、创作画布和作品评审。':
    'Coordinating instructor and student portals across assignments, creative canvases, and critiques.',
  '进入教学平台': 'Open Teaching Portal',
  '教学组管理': 'Class Management',
  '作品提交与反馈': 'Submissions & Critiques',
  '教学过程记录': 'Learning Progress Records',

  '聚合画布': 'Creation Canvas',
  '在同一张画布中生成、编辑图片与视频，让灵感与素材保持连接。':
    'Generate and edit images and videos on a unified canvas where ideas and assets stay connected.',
  '进入画布平台': 'Launch Canvas',
  '图像与视频生成': 'Image & Video Generation',
  '深度视频': 'Depth Video',
  '裁剪与剪切': 'Crop & Trim',
  '素材编组': 'Asset Grouping',

  'NOVADRAMAS 发行平台': 'NOVADRAMAS Streaming Platform',
  '面向海外用户，将作品播放、多语言内容与运营管理连接在一起。':
    'Connecting drama streaming, multilingual catalogs, and content operations for global audiences.',
  '进入短剧平台': 'Visit NOVADRAMAS',
  '作品库与追剧': 'Catalog & Watchlist',
  '多语言字幕': 'Multilingual Subtitles',
  '内容运营': 'Content Operations',

  '戏盒子': 'XiBox Youth Studio',
  '面向 7—18 岁青少年，提供适龄的 AI 创作工具与配套教学能力。':
    'Age-appropriate AI creative tools and guided classroom support for youth aged 7–18.',
  '进入戏盒子': 'Open XiBox',
  'AI 绘画与短视频': 'AI Art & Short Video',
  '网页与小游戏创作': 'Web & Mini-Game Creation',
  '班级与学员管理': 'Class & Student Management',

  '集中运营分销平台': 'Centralized Distribution Ops',
  '分销工具': 'Distribution Ops',
  '通过集中切片、内容分发与数据反馈，协同开展海外内容运营。':
    'Coordinating overseas content growth through centralized clipping, multi-channel publishing, and analytics.',
  '进入分销平台': 'Open Ops Hub',
  '集中切片': 'Centralized Clipping',
  '协同分发': 'Collaborative Publishing',
  '运营数据反馈': 'Performance Analytics',

  '发现剧本资产与创作服务，也为自己的项目找到定制支持。':
    'Discover script assets and creative services, or commission custom production support.',
  '剧本资产': 'Script Assets',
  '创作者': 'Creators',
  '定制需求': 'Custom Briefs',

  '戏笙剧本大师': 'Xisheng Script Master',
  '剧本大师': 'Script Master',
  '辅助从题材创意、故事大纲到分集剧本和角色设定的创作。':
    'Assists story development from concept pitches and outlines to episodic scripts and character bibles.',
  '进入剧本大师': 'Open Script Master',
  '题材与大纲': 'Concepts & Outlines',
  '分集结构': 'Episodic Structure',
  '角色与台词': 'Characters & Dialogue',

  '戏笙审核平台': 'Xisheng Review Platform',
  '审核工具': 'Content Review',
  '上传剧本与视频，依据原文查看审核报告与修改建议，让下一稿更进一步。':
    'Upload scripts and videos to inspect source-linked compliance reports and revision suggestions.',
  '进入审核台': 'Open Review Studio',
  '剧本与视频审核': 'Script & Video Review',
  '原文依据': 'Source Citations',
  '审核报告与修改建议': 'Reports & Revision Notes',
  '进入平台': 'Open Platform',

  // Cooperation Channels
  '院校合作': 'University Partnerships',
  '共同开展产教融合实训与青少年 AI 科创课程。': 'Co-develop industry-academia training camps and youth AI innovation courses.',
  '实训课程': 'Training Studios',
  '教案与平台': 'Curriculum & Platform',
  '师资培训': 'Faculty Training',
  '城市与园区合作': 'Cities & Industry Parks',
  '围绕区域实训基地与数字内容产业开展协同。': 'Collaborate around regional training bases and digital content clusters.',
  '实训基地': 'Training Bases',
  '产业协同': 'Industry Synergy',
  '资源对接': 'Resource Matching',
  '企业合作': 'Enterprise Collaboration',
  '连接 AI 影视定制、联合出品与海外发行。': 'Connect custom AI video production, co-productions, and global distribution.',
  '内容定制': 'Custom Production',
  '联合出品': 'Co-Production',
  '创作者合作': 'Creator Collaboration',
  '参与创作项目、服务交易与内容分发。': 'Join creative productions, marketplace commissions, and content distribution.',
  '创作协作': 'Creative Projects',
  '服务交易': 'Service Marketplace',
  '内容分发': 'Content Distribution',

  // Alliance, Milestones, Network, Team Section
  '智帆出海产业联盟': 'Zhifan Global Content Industry Alliance',
  '由智帆牵头，联合上下游共建数字内容出海生态，让内容、工具、平台与渠道彼此连接。':
    'Initiated by Zhifan with upstream and downstream partners to build a global digital content ecosystem connecting stories, tools, platforms, and channels.',
  '2026 年 10 月成立': 'Established October 2026',
  '11 家首批创始成员单位': '11 Founding Member Organizations',
  '影视': 'Film & Video',
  'AI 短剧与影视内容': 'AI short dramas and audiovisual content',
  '游戏': 'Gaming',
  '互动内容与游戏': 'Interactive content and games',
  '跨境电商': 'Cross-Border E-Commerce',
  '内容驱动的出海渠道': 'Content-driven global commerce channels',
  '资源共享': 'Resource Sharing',
  '互助扶持': 'Mutual Support',
  '协同出海': 'Global Expansion',
  '一起拓展创作的边界': 'Expanding the Frontiers of Creation Together',
  '从海南出发，连接人才、技术与全球内容市场。': 'Starting from Hainan, connecting talent, technology, and global content markets.',
  '以海南为总部，连接全国资源': 'Headquartered in Hainan, Connected Nationwide',
  '围绕校企合作、内容制作、出海渠道与技术研发，构建跨区域协作网络。':
    'A cross-regional collaboration network spanning university partnerships, production, global channels, and R&D.',
  '智帆出海产业联盟成立': 'Zhifan Global Content Industry Alliance Launched',
  '由智帆牵头，首批 11 家创始成员单位共同连接影视、游戏与跨境电商领域，协同开展数字内容出海。':
    'Led by Zhifan alongside 11 founding member organizations across film, gaming, and cross-border e-commerce to advance global digital content distribution.',
  '了解产业生态': 'Explore Ecosystem',
  '海南总部': 'Hainan Headquarters',
  '海口 · 澄迈 · 三亚 · 陵水': 'Haikou · Chengmai · Sanya · Lingshui',
  '连接产业与技术资源': 'Industry & Technology Hub',
  '华中节点': 'Central China Node',
  '湖北 · 襄阳': 'Xiangyang, Hubei',
  '校企合作与实训': 'University Partnerships & Training',
  '西北节点': 'Northwest Node',
  '陕西 · 西安': 'Xi’an, Shaanxi',
  '高校资源与内容制作': 'Academic Talent & Production',
  '华南节点': 'South China Node',
  '广东 · 广州': 'Guangzhou, Guangdong',
  '跨境电商与出海渠道': 'Cross-Border Commerce & Global Channels',
  '华东节点': 'East China Node',
  '浙江 · 杭州': 'Hangzhou, Zhejiang',
  '数字文创与技术研发': 'Digital Creativity & R&D',

  '核心团队': 'Core Team',
  '汇聚产业统筹、技术研发、软件工程、职业实训与青少年科创教育骨干，以跨领域协同能力支撑 AI 视听全产业链落地。':
    'Bringing together leaders across industry strategy, R&D, software engineering, vocational film training, and youth AI education to power full-chain AI audiovisual delivery.',
  '跨领域协同，让技术与创作彼此成就': 'Cross-Disciplinary Synergy Empowering Both Tech & Story',
  '与智帆团队携手，一起拓展 AI 影像与人才培养的更多可能。':
    'Partner with the Zhifan team to unlock new possibilities in AI cinema and talent development.',
  '战略与生态统筹': 'Strategy & Ecosystem',
  '围绕海南自贸港优势，连接院校、园区、创作团队与智帆出海产业联盟。':
    'Leveraging Hainan Free Trade Port advantages to connect universities, parks, creative studios, and the industry alliance.',
  '平台与软件工程': 'Platform & Software Engineering',
  '推进戏笙聚合与审核平台（含剧本大师、戏盒子）及发行运营系统的持续研发与工程迭代。':
    'Driving continuous R&D across Xisheng Creation, Xisheng Review (Script Master & XiBox), and global distribution systems.',
  '影视职业实训': 'Vocational Film Training',
  '将真实 AI 短剧与影视创作流程引入课堂，支撑产教融合与项目实训。':
    'Bringing real AI short-drama workflows into classrooms to support industry-academia studio training.',
  '科创教育与运营': 'Youth AI Edu & Operations',
  '面向青少年拓展适龄 AI 科创课程，并以稳健的组织运营保障项目交付。':
    'Expanding age-appropriate youth AI courses backed by dependable organizational operations.',

  // Works types & descriptions
  '短剧': 'Short Drama',
  '电影': 'Feature Film',
  '剧本备案打磨阶段': 'Script Filing & Development',
  'NOVADRAMAS 平台收录的智帆短剧作品。': 'An original AI short drama by Zhifan Technology, streaming on NOVADRAMAS.',
  '天才裁缝 Evelyn 为守住工作室、夺回被窃取的署名，揭开多年以前的背叛。':
    'Master tailor Evelyn unravels a years-old betrayal to save her atelier and reclaim her stolen name.',
  '老公寓接连发生离奇失踪，被困的幸存者逐渐发现藏在墙内的致命秘密。':
    'As bizarre disappearances plague an old apartment building, trapped survivors uncover a deadly secret hidden inside the walls.',
  '天才黑客闯入金融大亨的晚宴，为夺回科技帝国而卷入一场致命阴谋。':
    'A brilliant hacker crashes a financial tycoon’s gala, entering a high-stakes conspiracy to reclaim her tech empire.',
  '撞见男友背叛后，她以亲吻他的兄弟回应这场感情变故。':
    'After catching her boyfriend cheating, she answers the betrayal by kissing his brother.',
  '年轻律师 Maya 与调查员 Tasha 携手，为被认为毫无胜算的普通人案件寻找关键证据。':
    'Young attorney Maya teams up with investigator Tasha to uncover decisive evidence for everyday clients deemed impossible to save.',
  '专写分手台词的 Nora 被男友用自己的作品告别，两人在重演分手时重新面对彼此。':
    'Breakup scriptwriter Nora is dumped using lines she wrote herself—forcing the pair to confront each other all over again.',
  '四位背景与个性迥异的女性合住一栋褐石公寓，在日常碰撞中建立意想不到的家。':
    'Four women from vastly different walks of life share a brownstone apartment and build an unexpected home together.',
  '一袭染血婚纱、一把银匕首，将 Nora 与吸血鬼继承人 Adrian 卷入家族争斗和婚礼谜案。':
    'A bloodstained wedding gown and a silver dagger pull Nora and vampire heir Adrian into a family feud and a wedding mystery.',
  '为守住母亲留下的伦敦餐厅，Ava 参加烹饪竞赛，并发现合作顾问与收购方之间的联系。':
    'To save her late mother’s London restaurant, Ava enters a culinary competition and uncovers ties between her advisor and the buyer.',
  '天才黑客为夺回被窃取的科技帝国闯入财阀晚宴，却发现自己与控制世界基础设施的神秘系统密钥有关。':
    'Infiltrating a conglomerate gala to reclaim a stolen tech empire, a prodigy hacker discovers his tie to a key controlling global infrastructure.',
  '末日病毒席卷世界，一对夫妻藏起仍保有意识的感染儿子，在家人与生存之间艰难抉择。':
    'As an apocalyptic virus sweeps the world, a couple hides their still-conscious infected son, torn between family and survival.',
};

export function trText(text: string): string {
  if (!text) return text;
  const trimmed = text.trim();
  return zhToEnMap[trimmed] ?? zhToEnMap[text] ?? text;
}

const chineseMeasureUnits = new Set(['大', '个', '类', '项', '部', '家', '位', '条']);

export function localizeSiteConfig(site: SiteConfig, isEn: boolean): SiteConfig {
  if (!isEn) return site;
  return {
    company: {
      ...site.company,
      name: trText(site.company.name),
      shortName: trText(site.company.shortName),
      tagline: trText(site.company.tagline),
      vision: trText(site.company.vision),
      location: trText(site.company.location),
      address: trText(site.company.address),
      wechatLabel: trText(site.company.wechatLabel),
      footerMotto: trText(site.company.footerMotto),
      summary: trText(site.company.summary),
      companyPosterAlt: trText(site.company.companyPosterAlt),
      companyPosterCaption: trText(site.company.companyPosterCaption),
    },
    heroCopy: site.heroCopy.map((slide) => ({
      ...slide,
      title: trText(slide.title),
      description: trText(slide.description),
      label: trText(slide.label),
      filmTitle: slide.filmTitle ? trText(slide.filmTitle) : slide.filmTitle,
    })),
    statistics: site.statistics.map((stat) => ({
      ...stat,
      unit: chineseMeasureUnits.has(stat.unit.trim()) ? '' : stat.unit,
      label: trText(stat.label),
    })),
    services: site.services.map((svc) => ({
      ...svc,
      title: trText(svc.title),
      shortTitle: trText(svc.shortTitle),
      items: svc.items.map(trText),
      description: trText(svc.description),
      details: svc.details.map(trText),
    })),
    platforms: site.platforms.map((plat) => ({
      ...plat,
      title: trText(plat.title),
      chapterLabel: trText(plat.chapterLabel),
      description: trText(plat.description),
      entryLabel: plat.entryLabel ? trText(plat.entryLabel) : plat.entryLabel,
      features: plat.features.map(trText),
    })),
    cooperationChannels: site.cooperationChannels.map((ch) => ({
      ...ch,
      title: trText(ch.title),
      description: trText(ch.description),
      items: ch.items.map(trText),
    })),
    alliance: {
      ...site.alliance,
      name: trText(site.alliance.name),
      description: trText(site.alliance.description),
      established: trText(site.alliance.established),
      foundingMembers: trText(site.alliance.foundingMembers),
      directions: site.alliance.directions.map((dir) => ({
        title: trText(dir.title),
        description: trText(dir.description),
      })),
      principles: site.alliance.principles.map(trText),
    },
    milestonesSection: {
      title: trText(site.milestonesSection.title),
      lead: trText(site.milestonesSection.lead),
      networkTitle: trText(site.milestonesSection.networkTitle),
      networkLead: trText(site.milestonesSection.networkLead),
    },
    milestones: site.milestones.map((ms) => ({
      ...ms,
      title: trText(ms.title),
      description: trText(ms.description),
      linkLabel: trText(ms.linkLabel),
    })),
    network: site.network.map((node) => ({
      ...node,
      region: trText(node.region),
      locations: trText(node.locations),
      focus: trText(node.focus),
    })),
    teamSection: {
      ...site.teamSection,
      title: trText(site.teamSection.title),
      lead: trText(site.teamSection.lead),
      pillarsHeading: trText(site.teamSection.pillarsHeading),
      ctaText: trText(site.teamSection.ctaText),
      pillars: site.teamSection.pillars.map((pillar) => ({
        ...pillar,
        title: trText(pillar.title),
        description: trText(pillar.description),
      })),
    },
  };
}

export function localizeWorks(works: PublicWorkItem[], isEn: boolean): PublicWorkItem[] {
  if (!isEn) return works;
  return works.map((item) => {
    const enTitle = item.englishTitle?.trim() || trText(item.title);
    return {
      ...item,
      title: enTitle,
      // Avoid repeating identical English subtitle under an English primary title
      englishTitle: '',
      type: trText(item.type),
      projectStage: item.projectStage ? trText(item.projectStage) : '',
      description: trText(item.description),
    };
  });
}

// Service sub-item canonical Chinese lookup (so WorkPage tabs & visuals work seamlessly across language switches)
const enToZhServiceItem: Record<string, string> = {
  'University Partnerships': '校企合作',
  'Project Studios': '项目实训',
  'Mentor Guidance': '导师指导',
  'Script Breakdown': '剧本拆解',
  'Asset Generation': '资产生成',
  'Storyboarding': '分镜制作',
  'Video & Post': '视频与后期',
  'Creator Marketplace': '创客集市',
  'Multilingual Content': '多语言内容',
  'Global Release': '海外发行',
  'Distribution Ops': '运营分销',
  'Creative Discovery': '创意启蒙',
  'Skill Progression': '创作进阶',
  'Project Practice': '项目实战',
  'Scripts & Storyboards': '剧本与分镜',
  'Voice & Post': '配音与后期',
  'Creative Tools': '创作工具',
  'AI Short Dramas': 'AI 短剧',
  'Cultural Stories': '文化题材',
  'Feature Development': '电影开发',
};

export function toCanonicalZhServiceItem(item: string): string {
  return enToZhServiceItem[item] || item;
}

export const workCategoriesEn: {
  descriptions: Record<string, Record<string, string>>;
  highlights: Record<string, Record<string, string[]>>;
} = {
  descriptions: {
    training: {
      '校企合作': 'Co-hosted industry-academia training camps for universities that pair coursework with hands-on AI film production.',
      '项目实训': 'Project-based learning across screenwriting, storyboarding, production, and critiques to build portfolio-ready works.',
      '导师指导': 'Mentors provide actionable critiques and revision notes throughout learning, production, and final review.',
    },
    ai: {
      '剧本拆解': 'Connects script breakdown to asset generation, storyboarding, video synthesis, and editing in one unified workflow.',
      '资产生成': 'Organizes AI film production assets with multi-model routing, multi-reference generation, and localized inpainting.',
      '分镜制作': 'Bridges scripts and video shots through structured storyboard design inside a single creative pipeline.',
      '视频与后期': 'Connects video generation with post-production editing using batch tasks and queue management.',
      '创客集市': 'Links creators and project owners across scripts, storyboards, voiceover, post-production, and AI creative tools.',
    },
    distribution: {
      '多语言内容': 'Integrates series metadata, episodic assets, and multilingual subtitles tailored for international viewers.',
      '海外发行': 'Connects global short-drama catalogs, streaming playback, watchlists, and monetization on NOVADRAMAS.',
      '运营分销': 'Links content management with overseas growth through centralized clipping, collaborative publishing, and analytics.',
    },
    youth: {
      '创意启蒙': 'Age-appropriate AI creative tasks for ages 7–10 connecting playful tool exploration with expressive storytelling.',
      '创作进阶': 'Intermediate creative projects for ages 11–14 spanning illustration, short video, interactive web, and mini-games.',
      '项目实战': 'Project-based practice for ages 15–18 combining task canvases, project submissions, and instructor feedback.',
    },
    film: {
      'AI 短剧': 'End-to-end planning, production, and post for AI short dramas including The Queen Returns from the Asylum, Chisha Town, The Shadow in the Garage, and The White Robe Godfather.',
      '文化题材': 'Cultural storytelling projects including Lady Xian: Heart of the Azure Sea and Huang Daopo: Threads of Splendor.',
      '电影开发': 'Feature animation development on Hainan fantasy AI film The Young Fu Nan’s Odyssey, currently in script filing with concept visuals.',
    },
  },
  highlights: {
    training: {
      all: ['Industry-Academia Studios', 'Real Production Briefs', 'Portfolio Critique & Review'],
      '校企合作': ['Co-Designed University Courses', 'Real Projects in Classrooms', 'Bridging Teaching & Production'],
      '项目实训': ['Full Script-to-Screen Tasks', 'Milestone Submissions', 'Portfolio-Ready Creative Output'],
      '导师指导': ['In-Process Mentor Feedback', 'Actionable Revision Notes', 'Integrated Learning & Review'],
    },
    ai: {
      all: ['Unified Script & Asset Workspace', 'Multi-Model Routing & Inpainting', 'Batch Tasks & Queue Control'],
      '剧本拆解': ['Genre, Character & Scene Breakdown', 'Connected Asset & Storyboard Tasks', 'Executable Production Structure'],
      '资产生成': ['Multi-Reference Generation', 'Character & Scene Asset Library', 'Region Editing & Versioning'],
      '分镜制作': ['Shot Composition Design', 'Seamless Script-to-Visual Flow', 'Unified Canvas Progression'],
      '视频与后期': ['Video Synthesis Tasks', 'Batch Queue Management', 'Audio & Post-Editing Integration'],
      '创客集市': ['Script & Storyboard Services', 'Voiceover & Post Collaboration', 'Creative Tools & Brief Matching'],
    },
    distribution: {
      all: ['Multilingual Content', 'Global Release', 'Distribution Operations'],
      '多语言内容': ['Series & Episode Metadata', 'Multilingual Subtitling', 'International Audience Packaging'],
      '海外发行': ['Overseas Drama Catalog', 'Streaming & Watchlist', 'Monetization & Release Pipeline'],
      '运营分销': ['Centralized Clipping', 'Collaborative Distribution', 'Analytics-Driven Iteration'],
    },
    youth: {
      all: ['Age-Appropriate Creative Tasks', 'Protected Youth Mode', 'Project-Based Evaluation'],
      '创意启蒙': ['Designed for Ages 7–10', 'Guided Tool Exploration', 'Expressing Ideas Through Works'],
      '创作进阶': ['Designed for Ages 11–14', 'Multi-Format Creative Media', 'From Practice to Finished Projects'],
      '项目实战': ['Designed for Ages 15–18', 'Project Submissions & Feedback', 'Instructor Coaching & Review'],
    },
    film: {
      all: ['Story Development', 'AI Cinema Production', 'Post & Visual Expression'],
      'AI 短剧': ['Genre Series Development', 'AI Production Pipeline', 'From Assets to Final Cut'],
      '文化题材': ['Cultural Heritage Storytelling', 'Historical Character Portrayal', 'Visual & Narrative Craft'],
      '电影开发': ['Script Filing & Polish', 'Concept Visual Design', 'Feature Film Development'],
    },
  },
};

export const serviceImageNotesEn: Partial<Record<ServiceKey, string>> = {
  training: 'AI Filmmaking Workflow · Concept Illustration',
  ai: 'Xisheng Live Canvas · Character, Scene & Brand References',
  distribution: 'NOVADRAMAS Live Interface · Curated Drama Catalog',
  youth: 'Digital Art Creation · Classroom Illustration',
  marketplace: 'Brand Creative Services · AI Visual Concept',
  film: 'Cinema Production & AI Visual Storytelling · Scene Illustration',
};

export const aiStageCaptionsEn: Record<string, { alt: string; caption: string }> = {
  '剧本拆解': { alt: 'Character and story opening frame set between mountains and sea', caption: 'Coastal Narrative · AI Concept Visual' },
  '资产生成': { alt: 'Fragrance visual concept set amid lakeside mountains, silk, and warm light', caption: 'Brand Lighting · AI Creative Sample' },
  '分镜制作': { alt: 'Xisheng live canvas featuring character, scene, and brand references with node links', caption: 'Live Canvas · Shot Notes & Visual References' },
  '视频与后期': { alt: 'Flowing camera shot across seaside arcades, tree shadows, and sunlight', caption: 'Spatial Camera · AI Creative Sample' },
  '创客集市': { alt: 'Fragrance product visual concept showcasing brand creative services', caption: 'Brand Creative Services · AI Visual Concept' },
};

// Partner corporate names in English (brand + optional legal/regional suffix)
export const partnerNamesEn: Record<string, { brand: string; suffix: string; full: string }> = {
  '海口经济学院': { brand: 'Haikou University of Economics', suffix: '', full: 'Haikou University of Economics' },
  '机锋AI': { brand: 'Jifeng AI', suffix: '', full: 'Jifeng AI' },
  '景明影视科技（湖北）有限责任公司': { brand: 'Jingming Film Tech', suffix: 'Hubei · Co., Ltd.', full: 'Jingming Film Technology (Hubei) Co., Ltd.' },
  '博润通': { brand: 'Boruntong', suffix: '', full: 'Boruntong' },
  '懒人猫': { brand: 'Lanrenmao', suffix: '', full: 'Lanrenmao' },
  '上海翎动': { brand: 'Shanghai Lingdong', suffix: '', full: 'Shanghai Lingdong' },
  '西安尚友秦韵文化传媒有限公司': { brand: 'Shangyou Qinyun', suffix: 'Xi’an · Culture Media Co., Ltd.', full: 'Xi’an Shangyou Qinyun Culture Media Co., Ltd.' },
  '鸽无咕（澄迈）文化传媒有限公司': { brand: 'Gewugu Media', suffix: 'Chengmai · Culture Media Co., Ltd.', full: 'Gewugu (Chengmai) Culture Media Co., Ltd.' },
  '海南逐舟文化传媒有限公司': { brand: 'Hainan Zhuzhou', suffix: 'Culture Media Co., Ltd.', full: 'Hainan Zhuzhou Culture Media Co., Ltd.' },
  '妙科斯科技': { brand: 'Miaokes Tech', suffix: '', full: 'Miaokes Technology' },
  '海南海鲸视界教育有限责任公司': { brand: 'Haijing Vision', suffix: 'Hainan · Education Co., Ltd.', full: 'Hainan Haijing Vision Education Co., Ltd.' },
  '观澄视界影视科技(澄迈县)有限责任公司': { brand: 'Guancheng Vision', suffix: 'Chengmai · Film Tech Co., Ltd.', full: 'Guancheng Vision Film Technology (Chengmai) Co., Ltd.' },
};

// Team members romanized names & roles
export const teamNamesEn: Record<string, string> = {
  '倪慧杰': 'Ni Huijie',
  '郁历舟': 'Yu Lizhou',
  '熊飞杨': 'Xiong Feiyang',
  '刘文龙': 'Liu Wenlong',
  '林佳伟': 'Lin Jiawei',
  '徐子诒': 'Xu Ziyi',
  '黄海露': 'Huang Hailu',
};

export const teamRolesEn: Record<string, string> = {
  '总监': 'Executive Director',
  '总经理': 'General Manager',
  '技术总监': 'Technical Director',
  'AI培训部长': 'Head of AI Training',
  '软件开发总监': 'Director of Engineering',
  '行政主管': 'Admin Supervisor',
  '青少年AI培训': 'Youth AI Education',
};

// Seed News Articles English translations (applied when article title still matches Chinese seed)
interface NewsArticleTranslation {
  zhTitle: string;
  title: string;
  source: string;
  category: string;
  summary: string;
  body: string;
}

const newsTranslationsById: Record<string, NewsArticleTranslation> = {
  'haikou-emerging-careers-20261202': {
    zhTitle: '海口新兴职业开辟就业新蓝海',
    title: 'Emerging AI Professions Open New Career Horizons in Haikou',
    source: 'Haikou Daily',
    category: 'Talent & Careers',
    summary: 'Coverage spotlights emerging professions such as AI visual artists and AI trainers, visiting the Hainan AI Short-Drama Global Base to explore new career paths and skill training demands.',
    body: 'At the Hainan AI Short-Drama Global Industry Base, recent animation graduate Lin Linkun is producing a panda-themed AI animated short. By feeding storyboard scripts into creative software to generate scenes and iterate on shots, evolving workflows are reshaping how animation skills translate into career opportunities.\n\nThe report also follows AI trainer Liu Wenlong lecturing at Haikou University of Economics. Transitioning from cross-border e-commerce into AI vocational training, he shares practical AIGC workflows with university students as emerging roles bring classroom training closer to real-world production.\n\nAs new career tracks expand, continuous skill development becomes essential. Haikou is responding through artisan academies, employment hubs, and vocational programs while strengthening support services for new-economy professionals.',
  },
  'digital-art-forum-20261128': {
    zhTitle: 'AI+数字艺术产教融合论坛在陵水举办',
    title: 'AI + Digital Art Industry-Academia Forum Held in Lingshui',
    source: 'Shuchuang Haifeng',
    category: 'Industry-Academia',
    summary: 'Hosted at Lingshui Digital Creative Industry College, the forum featured Zhifan Alliance founder Ni Huijie unveiling a lightweight domain image model tailored for art and design education.',
    body: 'On November 27, the AI + Digital Art Industry-Academia Collaborative Development Forum opened at the Lingshui Digital Creative Industry College of Hainan College of Software Technology. Over three days, more than 200 representatives from universities and enterprises exchanged insights on digital art and vocational education.\n\nKeynote sessions explored the intersection of AI tools and aesthetic judgment, studio-based teaching, and interdisciplinary talent training—examining the delivery standards and creative discernment students need as AI enters production pipelines.\n\nSeven flagship initiatives debuted at the forum spanning platform building, R&D, talent cultivation, and regional collaboration, creating direct channels between academic programs and real-world digital content export projects.\n\nOn November 28, delegates visited local educational and industrial campuses in Lingshui, connecting project launches with on-site collaboration discussions to move industry-academia integration from consensus to execution.',
  },
  'cctv-ai-employment-20261120': {
    zhTitle: '记者观察 就业新趋势 AI赋能产业升级 拓展就业新空间',
    title: 'CCTV Reporter’s Watch: AI Empowers Industrial Upgrading and New Career Space',
    source: 'CCTV.com',
    category: 'Talent & Careers',
    summary: 'A CCTV video report examines how artificial intelligence accelerates industrial upgrading and opens new employment opportunities across creative sectors.',
    body: 'AI short-drama production is featured among the report’s real-world workplaces, showing creative teams reviewing digital storyboards together and illustrating how AI tools and team collaboration reshape visual production. The full 2-minute-33-second broadcast is available on the original CCTV News page.',
  },
  'global-gen-z-20261106': {
    zhTitle: '当全球Z世代遇见AI短剧，海南AI短剧出海产业基地架起文化出海桥梁',
    title: 'Global Gen Z Meets AI Short Dramas in Hainan, Bridging Cultural Exchange Worldwide',
    source: 'Hainan Resort Software Community',
    category: 'Global Exchange',
    summary: 'Youth delegates from 10 countries and regions visited the Hainan AI Short-Drama Global Base, where Zhifan leaders showcased AI dramas and discussed global storytelling.',
    body: 'On November 4, international youth delegates from 10 countries and regions visited the Hainan AI Short-Drama Global Industry Base as part of the “Opportunity China · Global Gen Z Views Hainan” program, engaging with park and studio leaders on AI drama production, international talent, and cross-cultural storytelling.\n\nBase representatives introduced park development and talent policies alongside live studio showcases and Q&A sessions, offering visiting creators a firsthand look at Hainan’s collaborative production environment.\n\nProduction timelines, generative models, and digital likeness rights sparked lively discussion. Several delegates with prior AI video experience raised practical workflow questions, turning the tour into an in-depth craft exchange.\n\nVisitors also joined a hands-on AI short-film session—experiencing portrait modeling, scene generation, script adaptation, and video rendering to watch personalized short clips come to life across cultural boundaries.',
  },
  'hainan-ai-dramas-20261029': {
    zhTitle: '解码园区⑧｜“澄迈造”AI短剧乘风起航',
    title: 'Decoding the Park: Chengmai-Made AI Short Dramas Set Sail Globally',
    source: 'Hainan Daily',
    category: 'Media Coverage',
    summary: 'Hainan Daily visited the Hainan AI Short-Drama Global Base to cover compute, creative collaboration, and overseas distribution, interviewing Zhifan executive Ni Huijie on AI production workflows.',
    body: 'From script and character generation to multilingual dubbing and master delivery, exporting AI short dramas requires multiple stages to advance in lockstep. Model stability, render queues, and compute adaptation directly shape production cadence.\n\nProduction spaces are evolving as well. Compared with traditional soundstage-heavy shoots, workstations and AI creation platforms at the base carry far more of the visual pipeline. In the interview, Ni Huijie illustrated how compact teams turn story concepts into finished episodes.\n\nWithin the base, script tools, character generation, dubbing localization, distribution, and compliance review teams work side by side, enabling rapid troubleshooting across multilingual adaptation and global release.\n\nThe article also highlights how coordinated park services around compute access, policy support, and market matchmaking reduce operational friction so studios can focus on story, character, and screen quality.',
  },
  'hainan-ai-industry-base-20260731': {
    zhTitle: '谁在AI短剧风口狂飙？《步步为营》走进软件园，解码AI短剧出海的“海南速度”',
    title: 'Inside the Software Park: Decoding “Hainan Speed” in Global AI Short Dramas',
    source: 'Hainan Resort Software Community',
    category: 'Industry Ecosystem',
    summary: 'Hainan TV visited the Hainan AI Short-Drama Global Base to explore park services, AI creative toolchains, and overseas drama distribution practices.',
    body: 'Visiting resident studios at the base, the program examined how AI toolchains are entering diverse audiovisual workflows—from photo-to-animation clips to scripts, digital characters, multilingual dubbing, and editing.\n\nBase leadership summarized park support for creative startups around fast onboarding, lower operating overhead, and direct links connecting policy, compute, IP, and overseas distribution channels.\n\nThe broadcast also underscored growing demand for interdisciplinary talent, highlighting open platforms, university-enterprise collaboration, and creator exchanges to build a sustainable industry ecosystem.',
  },
};

export function localizeNewsArticle(article: CompanyNewsArticle, isEn: boolean): CompanyNewsArticle {
  if (!isEn) return article;
  const customTitle = article.titleEn?.trim();
  const customSource = article.sourceEn?.trim();
  const customCategory = article.categoryEn?.trim();
  const customSummary = article.summaryEn?.trim();
  const customBody = article.bodyEn?.trim();
  const matched = newsTranslationsById[article.id];
  const useSeedMatch = Boolean(matched && article.title.trim() === matched.zhTitle);

  return {
    ...article,
    title: customTitle || (useSeedMatch ? matched!.title : article.title),
    source: customSource || (useSeedMatch ? matched!.source : article.source),
    category: customCategory || (useSeedMatch ? matched!.category : trText(article.category)),
    summary: customSummary || (useSeedMatch ? matched!.summary : article.summary),
    body: customBody || (useSeedMatch ? matched!.body : article.body),
  };
}
