# 官方网站项目约定

当前目标：在本地沿用 https://www.boruntong.com/ 的页面结构、布局、视觉和主要交互，以已读取的海南智帆科技有限责任公司知识库资料整合真实官网预览。不得保留参考公司的案例、联系、客户、荣誉与新闻作为智帆事实，不得虚构资质或成果。

技术栈：React + TypeScript + Vite，包管理使用 pnpm。页面入口与全局框架由主对话维护。不得未经主对话协调修改共享文件。

并行文件归属：
- 01 参考素材：仅 `public/reference/**`、`src/data/media.ts`、`.local/reference/**`。
- 02 首页复刻：`src/pages/HomePage.tsx`、`src/pages/home.css`。
- 03 业务案例：`src/pages/WorkPage.tsx`、`src/pages/work.css`、`src/pages/work-categories.json`。
- 04 企业联系：仅 `src/features/company/**`。
- 05 公司资料：仅 `.local/company/**`，只读查询飞书中的官网相关公司资料，不修改网站源码。
- 主对话：项目配置、`src/App.tsx`、`src/main.tsx`、`src/data/site.ts`、`src/components/**`、`src/styles/**`、整合与最终验收。

所有页面从 `src/data/site.ts` 和 `src/data/media.ts` 读取公共信息，保留导出字段契约。局部 CSS 使用 home-/work-/company- 前缀，不覆盖其他页面或全局标签。全局设计变量和公共 class 见 `src/styles/global.css`。

公司介绍完整28页正文及来源记录在 `.local/company/`。公共素材仅放 `public/company/`；参考站原始图片与视频已移至 `.local/reference/public-reference/`。六业务使用 training/ai/distribution/youth/marketplace/film 键。未给出的电话、邮箱、详细地址、备案及公司成立时间不得从参考公司继承。没有后端时，合作需求仅保存在本机并支持导出，不声称已经发送。

子对话的完成报告写入各自 `.local/handoffs/01-assets.md`、`02-home.md`、`03-work.md`、`04-company.md`，包括修改文件、验证、遗留问题；无需向其他对话发送消息。测试脚本、截图、原始页面抓取和验收报告只放 `.local/`，不放 `public/`，不纳入源码或安装包。

默认仅做本地开发。提交或推送须有用户明确授权，推送前先提供 review。不部署、不执行线上 SQL，不使用 SSH 或线上转发；这些操作不包含在代码上传授权中。留言没有后端时只实现校验、本地草稿及明确反馈，不声称已经发送。不得输出或下载无关的用户认证信息。
