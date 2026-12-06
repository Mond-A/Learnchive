# Learnchive 七大学科工具 — 本地开发报告

> 状态：本地开发完成，未 commit、未 push、未打 tag、未创建 Release、未部署生产。
>
> 基线：Learnchive v2.3.0（Material Design 3 Expressive）
>
> 本报告对应工作区中的未提交改动。

## 1. 入口

统一入口：`#/subjects`

直达工具：

- 数学：`#/subjects?subject=math&tool=geometry`、`functions`、`calculator`、`equations`、`error`
- 物理：`#/subjects?subject=physics&tool=circuit`
- 地理：`#/subjects?subject=geography&tool=china`、`world`、`terrain`、`climate`、`coordinates`、`labeling`
- 历史：`#/subjects?subject=history&tool=timeline`、`people`
- 语文：`#/subjects?subject=chinese&tool=poetry`、`appreciation`、`classical`
- 生物：`#/subjects?subject=biology&tool=microscope`、`cells`、`photosynthesis`、`respiration`、`ecosystem`
- 英语：`#/subjects?subject=english&tool=cloze`

导航中新增“学科工具”入口；桌面 Navigation Drawer、平板 Navigation Rail、移动 Bottom Sheet 均可见。没有道德与法治入口。

## 2. 统一架构

```text
frontend/js/subjects/
  registry.js
  shared/
    tool-shell.js
    quiz-engine.js
    progress.js
    ai-assist.js
    data-loader.js
    vendor-loader.js
  math/
    index.js geometry.js functions.js calculator.js equations.js error.js
  chinese/
    index.js
  english/
    index.js
  biology/
    index.js
  geography/
    index.js map.js terrain.js climate.js coordinates.js
  history/
    index.js
  physics/
    index.js circuit.js
```

- 学科注册表：`registry.js`
- 页面入口：`frontend/js/pages/subjects.js`
- 样式：`frontend/css/subjects.css`
- 共享测验/判题：`shared/quiz-engine.js`
- 共享进度：`shared/progress.js`
- AI 薄封装：`shared/ai-assist.js`
- 本地数据：`frontend/data/subjects/`

## 3. 七学科功能

### UI 间距与布局统一

本轮额外整理了页面密度，而不是只改功能：

- 页面级：`.page-content` 垂直留白增大，`.page-header` 与内容间距 `24px → 28px`，卡片内边距 `22px → 24px`。
- 学科中心/工作台：区块间距 `22px → 28px`，卡片间距 `16px → 20px`，卡片内边距 `20px → 24px`。
- 工具页：工具卡内边距 `18/20px → 18/22px`，面板内边距 `16px → 20px`，网格间距 `12px → 18px`，交互舞台内边距 `14px → 18px`。
- 物理读数改为 2×2 指标网格；元件参数不再嵌套第二层卡片。
- 函数工具改为表单/观察 `1.3fr / 0.7fr` 双栏，参数行使用更紧凑的 12px 网格。
- 历史工具改为 `1.8fr / 0.7fr`，时间轴高度 `360px → 420px`，时间轴按时间跨度自适应刻度。
- 地理底图最小高度 `300px → 380px`，地图在面板中更完整。
- 移动端：页面/区块间距 `20px`、卡片 `19px`、面板 `16px`、舞台 `12px`；交互画布仍保留舞台内横向滚动，不撑宽整页。
- 工具页标题层级从重复的 `h1` 调整为页面 `h1` + 工具 `h2`，减少首屏标题拥挤。

### 数学

- 动态几何：点、线段、直线、射线、圆、三角形、角、多边形；拖动顶点；长度/角度测量；保存/恢复练习状态。
- 函数图像：一次、反比例、二次；表达式与参数输入；多函数对比；交点尝试；坐标轴/网格。
- 计算器：四则、分数、根式、幂、百分数、代数表达式；Math.js 解析；历史记录。
- 方程：一元一次/二次；判别式、步骤、无解/无穷解；代回提示。
- 错题分析：题目/过程/答案，本地答案对照，AI 分析按钮，加入现有错题本。

### 物理

- 直流电路编辑器：电池、开关、灯泡、定值电阻、电流表、电压表、导线。
- 拖动元件、点击接线端连线、添加/删除元件。
- 串联/并联示例；开关断开/闭合。
- 本地 MNA 求解器计算节点电压、支路电流、电压、功率。
- 电表读数；电流方向；错误连接提示（电流表并联、电压表串联）。
- 元件参数编辑：电池电压、电阻/灯泡阻值。
- 欧姆定律与 P=UI 的实时读数。

### 地理

- 中国省级行政区识图：34 个省级行政区（含港澳台）；省名、省会、区域模式。
- 世界国家/地区识图：177 个国家/地区；名称、首都、大洲模式。
- 山脉、地形区、河流点位/线位识图。
- 等高线与地形判读：山脊、山谷、鞍部、陡崖；地形剖面。
- 气候图表：气温曲线、降水柱状图、气候类型判断。
- 经纬度：网格定位、坐标输入、半球与温度带。
- 地图填图：HTML5 拖拽/点击标签，point-in-region 判分。

### 历史

- vis-timeline 时间轴：事件、朝代/时期分组、缩放/拖动、时期筛选、事件详情、来源、时间排序练习。
- vis-network 人物关系图：节点、边、搜索、关系类型筛选、节点/边详情。
- 数据带 `source` 和 `verified` 字段；不自动把共同事件参与者推断为关系。

### 语文

- 古诗词：教材/年级、主题、作者、朝代筛选；上下句填空、随机换空、答案显示、错题记录、闪卡。
- 古诗文赏析：作者/时代、背景、内容、意象、手法、情感、名句、注释、来源。
- 文言文：逐句原文/译文、实词虚词、通假/古今异义/词类活用/句式、断句选择、词义小测。

### 生物

- 显微镜：装片切换、焦距/放大调节、清晰度反馈、观察记录、实验问题。
- 植物/动物细胞：SVG 细胞器点击、结构说明、找细胞器练习。
- 光合作用：光照/CO₂ 参数、气泡、淀粉检验、数据表、问题。
- 呼吸作用：温度/种子状态、CO₂/热量反馈、数据表、问题。
- 生态系统：植物/植食动物/捕食者初值、12 年种群曲线、总结、问题。

### 英语

- 保留现有 AI 英语工具，不删除、不替换。
- 新增 Contextual Cloze：词汇/语法/阅读分类、基础/进阶难度、选择/输入模式、上下文线索、答案解释、干扰项分析、错题本、闪卡。
- 本地 8 道初中示例题，不直接使用高中词库。

## 4. 第三方依赖与许可证

| 依赖 | 版本 | 许可证 | 本地路径 | 用途 |
|---|---|---|---|---|
| JSXGraph | 1.14.3 | MIT（双许可选择 MIT） | `frontend/vendor/jsxgraph/` | 几何、函数图 |
| Math.js | 15.3.0 | Apache-2.0 | `frontend/vendor/mathjs/` | 表达式计算 |
| vis-timeline | 8.5.6 | Apache-2.0（仓库同时提供 MIT） | `frontend/vendor/vis-timeline/` | 时间轴 |
| vis-network | 10.1.5 | Apache-2.0 / MIT | `frontend/vendor/vis-network/` | 关系图 |

- 所有依赖均为本地 vendor，无运行时 CDN。
- 许可证、NOTICE/VERSION 文件随 vendor 保存。
- 不引入 React/Vue/Lit；历史/物理只提取算法或数据，不迁移框架。

## 5. 数据来源与授权

| 数据 | 来源 | 授权/说明 |
|---|---|---|
| 中国/世界 GeoJSON | Natural Earth + geoBoundaries | 公共领域；34 个中国省级行政区（含港澳台）；正式发布前需复核地图管理要求 |
| 气候数据 | 项目教学近似值 | 用于读图训练，不声称气象业务数据 |
| 历史事件/人物/关系 | 项目人工整理，参考《史记》《汉书》《三国志》《宋史》等及教材 | 每项有 source；仍需逐条核验 |
| 古诗/文言文原文 | 公版文本 | 译文、注释、赏析为本项目教学改写 |
| 英语语境填空 | 项目自编初中示例 | 不使用高中词库冒充初中题库 |
| 生物实验 | 项目自研 SVG/参数模型 | 教学模拟，不替代真实实验 |

明确未使用：All-Science Sims（PolyForm Noncommercial）、cnhistory（无许可证）、world-explorer（无许可证）、Mathematics Toolbox（无 LICENSE）、flashcards（无许可证）、PhET sunset 仓库（无源码）。

## 6. 数据库

新增表：

`subject_tool_attempts`

- `user_id` 外键，按用户隔离
- `subject`, `tool`, `correct`, `total`, `detail_json`, `created_at`
- 索引：`user_id/created_at`、`user_id/subject/tool`

迁移方式：`schema.sql` 中的 `CREATE TABLE IF NOT EXISTS` 为幂等加法迁移，由现有 `init_schema` 执行；不删除、不改写既有用户数据。

API：

- `POST /api/subjects/progress`
- `GET /api/subjects/progress?subject=...`

## 7. AI 接入

- 新增 `POST /api/ai/subjects/assist`，复用现有 `AIService` 和用户模型配置。
- 路由位于现有 AI blueprint，继承现有 AI 请求限流。
- AI 输出 JSON：`summary`、`steps`、`misconceptions`、`practice`。
- 数学数值、几何、电路、地图判分、历史筛选均由本地程序完成；AI 只解释。
- 演示/未配置模式返回 503，不伪造结果。
- 未修改 AI Provider、模型选择或管理员配置机制。

## 8. 错题、闪卡、进度接入

- 错题：学科工具通过现有 `POST /api/errors` 写入；保留原错题本。
- 闪卡：通过现有 `POST /api/flashcards` 写入；保留原闪卡系统。
- 进度：`POST /api/subjects/progress`；学科中心读取汇总。
- 访客：进度写入当前浏览器 localStorage；错题/闪卡不写入正式账户，界面提示。
- 未新建第二套错题或闪卡系统。

## 9. 测试与验收

已执行：

- 后端 pytest：**188 passed**（原有 185 + 3 个学科进度 API 测试）
- JavaScript 语法：**55 个文件，0 失败**
- Python compileall：通过
- `git diff --check`：通过
- 23 个工具页面桌面加载巡检：无未捕获异常
- 23 个工具页面 390px 移动端巡检：无页面横向溢出；交互舞台内部可横向滚动
- 数学计算器：`1/2+1/3 = 0.833333...`
- 方程：`x²-3x+2=0` → `x=2,1`，判别式 1
- 物理：串联约 599.9mA/3.60W；开关断开 0mA；并联约 999.7mA/6.00W；电池改为 12V 后约 1999.3mA/23.99W
- 地图：点击判题、山脉点位识图、进度记录
- 语文：古诗填空判错并返回正确答案
- 生物：光合作用实验产生气泡并写入数据表
- 英语：语境填空选择/提交/解释正常
- 进度 API 与错题/闪卡读取冒烟通过

限制/未完成项：

- 历史时间轴与人物图的最终视觉复核仍建议人工完成一次（时间轴年份轴已改为“前 N 年”格式）。
- 中国地图已补全为 34 个省级行政区（含港澳台），但自然地理教学数据仍需正式上线前做地图合规和边界复核。
- 历史、语文是教学子集，不是完整教材题库。
- 物理为直流电阻电路，不含交流/瞬态/大学内容。
- AI 只在演示/未配置模式下验证了拒绝路径；真实模型调用需在配置密钥的环境再测。
- 未做真实手机触控设备测试；已完成 390px 视口截图。

## 10. Git 状态

本次开发停止在本地阶段：

- 未 commit
- 未 push
- 未 tag
- 未创建 GitHub Release
- 未部署 Orange Pi
- 未修改生产 `.env` 或生产数据库
- `scripts/seed_classroom_grades.py` 未被删除、覆盖或加入提交

当前改动包含：

- 修改：`backend/app.py`、`backend/routes/ai.py`、`backend/schema.sql`、`frontend/index.html`、`frontend/js/app.js`、`frontend/js/components/layout.js`
- 新增：`frontend/js/pages/subjects.js`、`frontend/js/subjects/`、`frontend/css/subjects.css`、`backend/routes/subjects.py`、`backend/tests/test_subjects.py`
- 新增 vendor：JSXGraph、Math.js、vis-timeline、vis-network
- 新增数据：`frontend/data/subjects/`
- 新增研究/开发文档：`docs/SUBJECT_TOOLS_RESEARCH.md`、本报告
