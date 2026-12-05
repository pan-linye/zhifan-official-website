import { company } from '../../data/site';

// 企业介绍第 1、3、21—28 页；公共公司与业务信息统一来自 site.ts。
export const introduction = company.summary;
export const companyTabs = [
  { title: '公司介绍', href: '/about.html', key: 'about' },
  { title: '生态合作', href: '/hzhb.html', key: 'partners' },
];
export const contactTabs = [
  { title: '合作联系', href: '/contact.html', key: 'contact' },
  { title: '项目需求', href: '/message.html', key: 'message' },
];

export const alliance = {
  name: '智帆出海产业联盟',
  description: '由智帆牵头，联合上下游共建数字内容出海生态，让内容、工具、平台与渠道彼此连接。',
  established: '2026 年 10 月成立',
  foundingMembers: '11 家首批创始成员单位',
  image: '/company/alliance.webp',
  directions: [
    { title: '影视', description: 'AI 短剧与影视内容' },
    { title: '游戏', description: '互动内容与游戏' },
    { title: '跨境电商', description: '内容驱动的出海渠道' },
  ],
  principles: ['资源共享', '互助扶持', '协同出海', '产业协作'],
};

export const mentors = [
  { name: '刘文龙', role: 'AIGC 全流程导师', detail: '代表作《大梁双逆》', image: '/company/mentor-liu.webp' },
  { name: '黄梓轩', role: 'AI 短剧导演', detail: '短剧节奏与剪辑', image: '/company/mentor-huang.webp' },
  { name: '熊飞扬', role: 'AI 漫剧总导演', detail: '技术总监', image: '/company/mentor-xiong.webp' },
  { name: '苏文祥', role: '动画与 AR 视觉导演', detail: '动画、裸眼 3D 与现场创作', image: '/company/mentor-su.webp' },
  { name: '姜怿森', role: '双语导演', detail: '双语影视创作', image: '/company/mentor-jiang.webp' },
];

export const network = [
  { region: '海南总部', locations: '海口 · 澄迈 · 三亚 · 陵水', focus: '连接产业与技术资源' },
  { region: '华中节点', locations: '湖北 · 襄阳', focus: '校企合作与实训' },
  { region: '西北节点', locations: '陕西 · 西安', focus: '高校资源与内容制作' },
  { region: '华南节点', locations: '广东 · 广州', focus: '跨境电商与出海渠道' },
  { region: '华东节点', locations: '浙江 · 杭州', focus: '数字文创与技术研发' },
];

export const messageDraftKey = 'zhifan-project-brief-draft-v1';
