export type CreationFeatureKey = 'nodes' | 'models' | 'references' | 'tasks';
export type CreationFeature = { id: CreationFeatureKey; label: string };

export const creationFeatures: CreationFeature[] = [
  { id: 'nodes', label: '节点创作' },
  { id: 'models', label: '模型与规格' },
  { id: 'references', label: '参考控制' },
  { id: 'tasks', label: '任务管理' },
];

export type ProductCopy = { label: string; title: string };

// Six supporting products use functional flows instead of reusing service photos.
// Sources: company introduction pp. 13, 15, 16, 17, 19, 20.
export const productCopy: Record<string, ProductCopy> = {
  teaching: { label: '教学管理', title: '任务、作品与反馈，在一处衔接。' },
  novadramas: { label: '播放与片库', title: '从找剧到追剧，连接内容管理。' },
  youth: { label: '任务式创作', title: '用任务画布，组织每一次练习。' },
  operations: { label: '内容分发', title: '衔接切片、分发与数据反馈。' },
  script: { label: '结构化剧本', title: '把一个故事，整理成制作输入。' },
  review: { label: '分阶段复核', title: '让风险位置，变得清楚。' },
};

// The current public marketplace explicitly opens scripts. Other media asset
// categories are not presented here as available products.
export const marketplaceEntries = [
  { title: '剧本资产', description: '按题材与分类浏览已开放的剧本。', path: '/market/explore?asset=script' },
  { title: '创作者', description: '查看创作者与作品，寻找合作方向。', path: '/market/creators' },
  { title: '定制大厅', description: '围绕自己的项目查看创作支持。', path: '/market/requests' },
];
