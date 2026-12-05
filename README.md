# 智帆科技官方网站

沿用参考站 `https://www.boruntong.com/` 的布局与交互语言，使用海南智帆科技有限责任公司的知识库资料，制作本地官网预览。

## 本地运行

使用 Node.js 与 pnpm：

```sh
pnpm install
pnpm dev
```

访问 `http://127.0.0.1:5173/`。

```sh
pnpm build
pnpm preview
```

`pnpm build` 先做 TypeScript 检查，再生成 `dist/`。`dist/` 仅包含站点运行资源；测试代码、截图、抓取原始文件与验收报告只在忽略目录 `.local/` 内保留。

## 内容位置

- `src/data/site.ts`：公共公司资料、业务分类、精选案例和路由映射。
- `src/data/media.ts`：企业知识库与授权场景素材映射。
- `src/pages/HomePage.tsx`、`src/pages/home.css`：首页。
- `src/pages/WorkPage.tsx`、`src/pages/work.css`：业务分类、作品与案例详情。
- `src/pages/work-categories.json`：业务子项说明。
- `src/features/company/`：企业介绍、产业生态与合作需求。
- `src/components/`：共用导航、页脚和联系入口。
- `public/company/`：公司介绍图片、授权场景配图及其网页优化版本。

合作需求提供前端校验、本机草稿与需求文本导出，尚未接入接收接口。首页依次播放三段品牌影片，其他页面暂时复用这组影片作为动态横幅，并在视频加载或暂停时保留海报。桌面技术平台双排反向横移，悬停或聚焦时暂停，手机保持静态列表。业务板块与代表作品标题使用实心图形心电动效，进入视口时播放、离开后暂停。

动效默认遵循系统的减少动态偏好，减少动态时使用静态海报与平台列表。资源加载提供占位、渐入及失败重试；设备容量、网络节流、前台帧耗时与视频解码压力会触发相应降级。

公司知识库已通过 Ego Lite 读取，完整 28 页介绍、来源页码和采用口径保留在 `.local/company/`。另一知识库页面为未填写的入职模板，不作为企业事实。未提供的电话、邮箱、详细地址、备案号及资质不编造；参考站图片、视频及历史数据归档到 `.local/reference/`，不进入正式构建。

首页六个业务板块采用 Unsplash License 摄影配图；详情页“青少年科创”和“创客集市”采用 CC0 场景配图。这些场景图不表示公司实际课堂、办公场所或真实平台界面，来源记录保存在 `.local/company/`。首页及导航业务名称统一为“影视实训”和“画布开发”。菜单、业务内容切换与按钮沿用统一的动效变量，支持连续反向操作。

代码托管于私有仓库 [pan-linye/zhifan-official-website](https://github.com/pan-linye/zhifan-official-website)。项目尚未部署，也未配置自动部署；后续推送须先 review，正式上线与数据库变更须获得明确授权。测试、验收报告、知识库原始资料及历史生图输出仅保留本地，不进入仓库或构建产物。
