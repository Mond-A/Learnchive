# Changelog

## v2.3.0 — 2026-12-02

### 界面与体验

- 全站迁移到 Material Design 3 Expressive，使用本地 MICL v9.1.2 组件。
- 桌面使用 Navigation Drawer，平板使用 Navigation Rail，移动端使用 Navigation Bar + Bottom Sheet。
- 重构 Dashboard、Planner、Analytics、AI Toolbox、Notes、Focus、Flashcards、Errors、Reports 和 Settings。
- 设置页移除 Fluent UI / Mica 运行时视觉层，改用原生语义表单、M3 Token 与 MICL 控件。
- 登录、注册、访客切换页和公共导航同步新的 M3 视觉系统。
- 更新空状态、首次使用引导、分色指标卡、图表色板和响应式布局。
- 移除旧 `learning-theme.css` 引用，并从生产页面移除 Fluent token/global 样式。

### 主题

- 完整的 Material 3 浅色/深色 color roles。
- Display / Headline / Title / Body / Label 字体层级。
- Shape、state、elevation Token。
- 浅色、深色、跟随系统三种主题模式；登录页、应用、图表和 browser theme-color 同步。

### 依赖与兼容性

- MICL v9.1.2，MIT，固定提交 `743824131ab588062ea28ae151bb98c9be2577fe`，资源本地化。
- Beer CSS v5.0.3 仅评估，不引入运行时。
- Material Web 仅作设计参考。
- `docs/THIRD_PARTY_UI.md` 更新许可证与取舍记录。
- Flask + 原生 JavaScript 架构、API、数据库、认证和核心业务逻辑保持不变。

### 验证

- 185 个后端测试通过。
- JavaScript 语法检查、Python compileall、git diff --check 通过。
- 浏览器桌面/平板/移动端截图和交互检查完成，未发现意外 JS 异常或横向溢出。

## v2.2.0 — 2026-11-30

### 界面与体验

- 统一侧边栏和首页快捷入口名称：学习概览、任务与计划、成绩分析、AI 学习助手、课堂笔记、专注计时、记忆闪卡、错题复习、学习报告。
- 每个主要页面增加明确的功能标签，保留原有编辑式标题。
- 学习概览增加新用户三步引导，任务、成绩、笔记和成绩分析完善空状态与下一步操作。
- 优化 AI 模型设置的说明、文字/图片任务命名、连接状态和测试反馈。
- 改进任务、成绩、错题、闪卡、笔记等页面的按钮文案和操作层级。
- 移动端笔记编辑器改为全宽编辑，保留“公式预览”和“知识图谱”标签。
- 移动端成绩表增加横向滑动提示，任务和表格操作图标扩大触控区域。
- 统一加载、禁用、`aria-busy`、焦点和移动端触控状态。
- 修复 Toast UI 编辑器在切换预览标签后销毁可能产生的 DOM 异常。
- 保持 Fluent UI 3.2.1（MIT）和 Lucide 0.468.0（ISC）本地资源；不新增 npm、CDN、React、Vue 或构建步骤。
- 未修改后端 API、数据库结构、权限和核心业务逻辑。

## v2.1.0 — 2026-11-25

### AI 模型选择

- 新增 `user_ai_settings` 表，按用户保存文本模型和视觉模型选择。
- 用户设置页支持独立选择文本/视觉模型、恢复系统默认和测试连接。
- 管理员通过环境变量维护 DeepSeek、Qwen、Kimi / Moonshot、GLM / 智谱的服务商、Base URL 和可用模型。
- 未配置个人偏好的用户继续使用 v2.0.0 的全局默认模型。
- 所有 AI 功能均按当前 Session 用户解析模型配置，新增跨用户隔离测试。
- 用户不能读取 API Key、不能修改 Base URL、不能选择未开放的模型。

## v2.0.0 — 2026-11-22

### 品牌

- 产品正式更名为 **Learnchive**，更新页面、PWA manifest、邮件、SEO 和用户提示。
- 内部 Python 包、数据库表、systemd 服务名和部署路径保持兼容，不做破坏性重命名。

### 文件与学习工具

- 单次最多上传 9 张图片，后端独立校验数量。
- 支持 DOC、DOCX、PDF 文档上传与文本提取；DOC 需要 antiword/catdoc。
- 上传接口增加内容类型检测、大小限制、路径隔离、解析异常处理和批量失败清理。
- AI 阅卷独立入口移除；作文批改、表达润色、长难句分析整合到“英语工具”下拉模式。

### 试卷、错题与成绩

- 新增试卷、试卷文件、试卷题目数据模型。
- 支持题卡合一和题卡分离分析；识别结果可人工编辑后保存。
- 错题保留试卷、题号、考试日期和解析来源，避免重复导入。
- 成绩记录可关联试卷；成绩表点击/错题按钮可跳转到对应考试的错题集。
- 成绩分析继续按科目展示折线图和历史记录。

### 闪卡

- 新增按主题自主生成闪卡，先经服务端 AI 内容安全审查再生成。
- 结构化 `allowed/rejected/error` 处理；审核不可用时安全失败，不保存卡片。
- 新增主动回忆答题流程：答对正常记录，答错/不知道进入复习队列。
- 保留原有闪卡 CRUD、笔记生成和间隔复习接口。

### 数据与测试

- 幂等增量迁移：新增表与可空列，不删除旧数据。
- 新增 `scripts/migrate_v2.py` 迁移检查包装。
- 测试覆盖上传 9/10 张、DOCX/PDF 提取、试卷错题/成绩关联、闪卡安全审查与答题队列。
- 完整回归：120 passed。

## v1.1.1 — 2026-11-19

### 修复

- 为注册和重发验证邮件增加共享 SQLite 限流：覆盖 IP、邮箱和全局发送量，并保留适合共享公网 IP 的较宽 IP 配额。
- 重发验证邮件时，先发送新邮件，成功后才激活新 token；SMTP 失败时保留旧的有效验证链接。
- 使用账户当前有效 token 指针和自增 token id 处理并发重发；并发成功发送不会互相作废到零有效 token。
- `auth_accounts` 增加可空的 `active_verification_token_id`，启动迁移在 SQLite 写锁内串行执行并回填最新有效 token，兼容 v1.1.0 数据库和多 Worker 启动。
- 验证接口同时检查 token 的 `used_at`、`expires_at` 和 active 指针；旧 token 不会因为迁移被无故取消，多个旧 token 只保留最新 active。
- 重发在 SMTP 前和激活事务内都会复核 `email_verified_at`；验证与重发并发时不会向已验证账户重新设置 active token，也不会在确认已验证后继续发送邮件。
- 验证 token 清理同时约束 token id 和 account id，避免清理操作误删其他账户 token 或清空其他账户 active 指针。
- 生产环境启动时校验 `PUBLIC_BASE_URL`：必须解析到公网地址的外部 HTTPS URL，拒绝 localhost、明文 HTTP、私网/保留地址、异常端口、凭据和 query/fragment；DNS 失败 fail-closed，测试环境仍允许本地 HTTP。
- 限流存储遇到 SQLite 连接/锁/繁忙时返回明确的 `503 RATE_LIMIT_UNAVAILABLE`，并正确回滚，不伪装成 429。
- Gunicorn 访问日志改为只记录方法/路径/协议，不再记录查询字符串中的验证 token。
- console 邮件后端不再输出包含 token 的完整验证 URL；生产环境误用 console 时直接失败，不写 outbox 或应用日志。
- 验证失败、注册邮件发送失败、未验证登录场景下，前端提供明确的重发验证入口。
- 新增注册/重发限流、并发重发、并发验证、SMTP 后激活前验证、真实事务回滚、token 所有权、并发/多进程迁移、旧 token 回填、SMTP 失败、数据库异常、DNS 校验、API 验证、日志脱敏和生产邮件后端保护测试。

### 已知限制

- 自动定期备份仍未实现。
- SMTP 真实投递和生产恢复演练仍需部署环境验证。
- Caddy 等外部反向代理的访问日志需由运维人员单独配置为不记录 query string。

## v1.1.0 — 2026-11-18

### 新功能

- 邮箱注册、邮箱验证和邮箱登录。
- 多用户账户体系，以及按 Session 用户隔离的任务、成绩、笔记、学习记录、闪卡、错题、设置和上传文件。
- 基于浏览器 IndexedDB 的访客模式；访客数据只保存在当前设备，不等同于云端账户。
- 支持用户明确确认后，将访客数据导入正式账户；导入按当前 Session 用户执行，保持幂等且不覆盖已有记录。
- 访客模式不依赖云端账户，AI 功能不可用。
- 新增账户认证、访客数据导入及相关安全处理。

### 安全与可靠性

- 加强 Session 身份绑定和跨用户数据访问隔离。
- 增强上传文件的用户归属验证，未授权文件不可通过猜测路径访问。
- 改进访客模式切换与 CSRF 来源校验。
- 登录限流改为 SQLite 共享计数，支持使用同一数据库的 Gunicorn 多 Worker；不再按进程各自计数。
- 补充旧数据库初始化、旧数据归属迁移和幂等性测试。

### 数据、备份与迁移工具

- 提供旧单用户数据向邮箱账户归属的显式迁移脚本 `scripts/migrate_iteration1.py`。
- 提供手动 SQLite + uploads 备份脚本 `scripts/backup_db.sh`。
- 提供带完整性检查、上传文件哈希校验和临时恢复检查的快照脚本 `scripts/backup_snapshot.py`。
- 提供显式数据库恢复脚本 `scripts/restore_snapshot.py`；上传文件恢复仍需按文档手动完成。

### 文档与开发体验

- 更新 README 和 API 文档，反映当前多用户架构、邮箱认证、访客模式和实际 API 行为。
- 新增 `SECURITY.md`。
- 完善部署、SMTP、HTTPS、备份与恢复说明。
- 新增 GitHub Actions CI，在 Push 和 Pull Request 时运行后端 pytest，并对前端 JavaScript 执行 `node --check`。
- 完善认证、隔离、访客导入和旧数据库兼容性测试覆盖。

### 技术栈

- Python / Flask
- SQLite
- Vanilla JavaScript
- IndexedDB
- Gunicorn
- GitHub Actions

### 尚未完成或未经生产验证

- 尚未实现自动定期备份；现有备份和恢复脚本需要手动执行，且没有 cron/systemd timer。
- 尚未实现密码找回、登录邮箱变更/重新验证、2FA 或账户冻结流程。
- 访客数据仅保存在当前浏览器；清除站点数据、换浏览器或换设备可能丢失，且不支持跨设备同步。
- 多主机如果各自使用独立数据库，不共享登录限流状态。
- SMTP 真实投递、HTTPS 反向代理和生产环境恢复演练尚未在本发布流程中验证。
- 上传文件恢复没有一键脚本；需按部署文档手动恢复并核对哈希。
