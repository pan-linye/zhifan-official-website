import { company } from '../../data/site';

// 企业介绍第 1、3、21—28 页；公共公司与业务信息统一来自 site.ts。
export const introduction = company.summary;
export const companyTabs = [
  { title: '关于我们', href: '#company-about', key: 'about', targetId: 'company-about' },
  { title: '核心团队', href: '#company-team', key: 'team', targetId: 'company-team' },
  { title: '发展节点', href: '#company-history', key: 'history', targetId: 'company-history' },
  { title: '新闻动态', href: '#company-news', key: 'news', targetId: 'company-news' },
  { title: '生态合作', href: '#company-partners', key: 'partners', targetId: 'company-partners' },
];
export const contactTabs = [
  { title: '联系我们', href: '/contact.html', key: 'contact' },
  { title: '项目需求', href: '/message.html', key: 'message' },
];

// 企业介绍第 21 页仅提供联盟成立月份，不作为公司成立时间。
export const milestones = [
  {
    date: '2026-10',
    label: '2026.10',
    title: '智帆出海产业联盟成立',
    description: '由智帆牵头，首批 11 家创始成员单位共同连接影视、游戏与跨境电商领域，协同开展数字内容出海。',
  },
];

export const alliance = {
  name: '智帆出海产业联盟',
  description: '由智帆牵头，联合上下游共建数字内容出海生态，让内容、工具、平台与渠道彼此连接。',
  established: '2026 年 10 月成立',
  foundingMembers: '11 家首批创始成员单位',
  image: '/company/alliance.png',
  directions: [
    { title: '影视', description: 'AI 短剧与影视内容' },
    { title: '游戏', description: '互动内容与游戏' },
    { title: '跨境电商', description: '内容驱动的出海渠道' },
  ],
  principles: ['资源共享', '互助扶持', '协同出海', '产业协作'],
};

export const network = [
  { region: '海南总部', locations: '海口 · 澄迈 · 三亚 · 陵水', focus: '连接产业与技术资源' },
  { region: '华中节点', locations: '湖北 · 襄阳', focus: '校企合作与实训' },
  { region: '西北节点', locations: '陕西 · 西安', focus: '高校资源与内容制作' },
  { region: '华南节点', locations: '广东 · 广州', focus: '跨境电商与出海渠道' },
  { region: '华东节点', locations: '浙江 · 杭州', focus: '数字文创与技术研发' },
];

export const messageDraftKey = 'zhifan-project-brief-draft-v1';
