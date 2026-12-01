# UI 开源资源与许可证

本文件记录 Learnchive 前端实际使用的开源 UI 资源，以及本阶段对候选项目的取舍。

## 实际使用

### Fluent UI Web Components

- **版本**：3.2.1
- **许可证**：MIT
- **本地位置**：`frontend/vendor/fluent/3.2.1/`
- **许可证文件**：
  - `LICENSE-fluent-mit.txt`
  - `LICENSE-fluent-tokens.txt`
  - `LICENSE-tslib.txt`
- **使用位置**：设置页的 `fluent-button`、`fluent-field`、`fluent-text-input`、`fluent-dropdown`、`fluent-dialog`、`fluent-tooltip` 等。
- **本阶段处理**：继续复用，不新增框架或构建步骤。

### Lucide

- **版本**：0.468.0（见本地文件头部）
- **许可证**：ISC（见 `frontend/vendor/lucide.min.js` 头部 `@license` 声明）
- **本地位置**：`frontend/vendor/lucide.min.js`
- **使用位置**：侧边栏、按钮、空状态、提示和状态图标。
- **本阶段处理**：继续使用现有本地文件，不新增 CDN 或图标运行时。

## 候选项目取舍

以下项目在架构阶段被评估，但本阶段没有复制其资源：

- **Oat UI**：轻量语义化组件，但与现有 Fluent UI + 原生 CSS 组件存在重复；为避免同时维护两套按钮/表单样式，不引入。
- **Gentelella v4**：完整后台模板，依赖 Vite/SCSS 构建；引入会改变当前无 Node 构建的项目约束，不引入。
- **shadcn-html**：设计令牌和组件结构有参考价值，但当前 `design-system.css`、Fluent tokens 已覆盖同类能力；不复制整套模板。
- **MICL**：Material Design 3 组件参考，与现有 Fluent/Ink 视觉语言冲突，不引入。

## 设计系统边界

本阶段没有新增第三方运行时依赖。新的页面标签、首次使用引导、按钮状态和响应式规则均使用项目现有 CSS 变量、原生 HTML 和现有 Fluent/Lucide 资源实现。

后续若引入新的开源资源，应在此记录：

- 项目名称与版本
- 许可证
- 本地路径
- 使用页面或组件
- 是否修改原文件
