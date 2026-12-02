# UI 开源资源与许可证

本文件记录 Learnchive 前端实际使用的开源 UI 资源、版本、许可证和本地路径。

## 实际使用

### MICL — Material-Inspired Component Library

- **版本**：v9.1.2
- **上游**：<https://github.com/henkpb/micl>
- **固定提交**：`743824131ab588062ea28ae151bb98c9be2577fe`
- **许可证**：MIT
- **本地路径**：
  - `frontend/vendor/micl/micl.css`
  - `frontend/vendor/micl/micl.js`
  - `frontend/vendor/micl/LICENSE`
  - `frontend/vendor/micl/VERSION.txt`
- **使用范围**：
  - Navigation Drawer（≥1280px 的展开式桌面导航）
  - Navigation Rail（840–1279px 平板/窄桌面导航）
  - Navigation Bar（<840px 移动端导航）
  - Bottom Sheet（更多功能面板）
  - Material 3 Buttons / Icon Buttons
  - Material 3 Cards
  - Material 3 Switch / Checkbox
  - Material 3 类型、色彩、形状和状态 Token 的上游实现
- **本地化方式**：直接复制上游 `dist/micl.css`、`dist/micl.js` 和 MIT LICENSE；生产环境无 CDN 请求。
- **是否修改上游文件**：否。Learnchive 品牌色、布局和页面适配位于 `frontend/css/md3-theme.css`、`frontend/css/learnchive-m3.css` 与 `frontend/css/md3-settings.css`。

### Lucide

- **版本**：0.468.0（见本地文件头部）
- **许可证**：ISC（见 `frontend/vendor/lucide.min.js` 头部 `@license` 声明）
- **本地路径**：`frontend/vendor/lucide.min.js`
- **使用范围**：导航、按钮、卡片、空状态、提示和状态图标。
- **处理**：保留现有 Lucide 图标体系，不替换为 Material Symbols，不新增图标 CDN。

## 已检查但未引入

### Beer CSS

- **版本**：v5.0.3
- **许可证**：MIT
- **上游**：<https://github.com/beercss/beercss>
- **结论**：已核对原生 HTML/CSS 组件模式。MICL 已覆盖本项目需要的按钮、导航、Bottom Sheet 和表单基础组件；同时引入 Beer CSS 会形成两套 M3 Token 和组件语义，因此不作为运行时依赖，也未复制其代码。

### Material Web

- **上游**：<https://github.com/material-components/material-web>
- **许可证**：Apache-2.0
- **结论**：仅作为 Material 3 组件规范和交互行为核对，不引入 Lit 或 Web Components 迁移。

### Microsoft Fluent UI Web Components

- **状态**：已从 Learnchive 的运行时样式和设置页控件中移除。
- **保留原因**：仓库中仍有历史 vendor 文件，但 `index.html`、登录页、访客切换页和设置页均不再加载或使用 Fluent 组件。
- **说明**：不再作为当前视觉体系的一部分。

## 设计系统边界

- Flask、原生 HTML/CSS/JavaScript 保持不变。
- 不引入 React、Vue、CDN、Node 构建步骤或新的大型运行时依赖。
- MICL 负责组件的结构、状态层、形状和交互基础；Learnchive 只负责品牌 Token、页面布局和业务数据展示。
- 所有新样式必须使用 `md3-theme.css` 中的 `--md-sys-*` Token。

## 后续记录模板

后续若引入新的开源资源，应记录：

- 项目名称与版本
- 许可证
- 固定提交或版本
- 本地路径
- 使用页面或组件
- 是否修改原文件
