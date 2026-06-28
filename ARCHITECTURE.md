# 增长拆解局 · 技术架构约束（Architecture Guidelines）

> 本文件是本项目协作的**最高准则**。新增 / 修改任何代码前，先对照这四条。

## 1. 零依赖（Zero Dependency）
- 严格只用原生 **HTML5 / CSS3 / Vanilla JS**；禁止任何框架、构建工具、npm 包、CDN 脚本。
- **硬性验收**：双击 `index.html` 必须能直接在浏览器运行，无需安装、无需本地服务器。
- 理由：零门槛运行 + 可直接部署 GitHub Pages，随时作为对外作品展示。
- **唯一例外（2026-06-23 放宽）**：问题诊断台接入 LLM，需要一个**可选**代理（`proxy.py` 本机 / `worker.js` serverless）。代理与前端**解耦**——代理不可用时诊断台自动降级为纯 `matchMethods` 离线匹配，**核心站点（案例库 / 方法池 / 计算器）仍严格零依赖、零后端、双击即跑**。代理本身也零依赖（`proxy.py` 仅 python 标准库 / `worker.js` 单文件）。详见末节「问题诊断台模块」。

## 2. 数据驱动渲染（Data-Driven）
- 所有案例数据**必须且只能**封存在 `cases.js` 的 `CASES` 数组里。
- `app.js` 只负责**读取数据 + 渲染 DOM**；**严禁**在 `index.html` 或 `app.js` 里硬编码任何案例正文。
- 新增案例 = 只往 `cases.js` 的 `CASES` push 一个对象，**不动** `app.js` / `index.html`。

## 3. 防御性编程（Defensive Rendering）
- `app.js` 渲染任一字段（`intro / flywheel / mechanism / indicators / competition / methodology / suggestions / insight` 等）前，**必须做空值与类型保护**：
  - 数组字段先 `Array.isArray(x) && x.length` 再 `.map`；
  - 对象 / 字符串字段先判存在再渲染；**缺失的区块整段跳过**，不留空标题。
- 渲染入口用 `try/catch` 包裹，单区块出错只在 console 报错，**绝不允许整页白屏**。
- 验收：哪怕一个案例只填了 `title`，页面也要正常显示、不报错。

## 4. 视觉风格（极简现代风 · 浅色 · 电光蓝硬核）
- **浅色主题**，色板与设计 token 统一在 `style.css` 的 `:root`，采用**双层 CSS 变量**：语义 token（单一事实源）+ 旧变量名别名（`--bg/--card/--acc/--acc2/--warn`…），换色/切主题只动 `:root`，不全文替换。
- **主色 = 电光蓝**：`--accent:#0052FF` / `--accent-2:#4D7CFF`，签名渐变 `--gradient-accent`（+ 全局工具类 `.bg-gradient-accent`）。背景三级 `#FAFAFA → #FFFFFF → #F1F5F9`，文字三级 `#0F172A / #64748B / #94A3B8`。
- **语义色固定**（功能编码，不可当装饰删）：`--good`(绿·北极星/机会) / `--bad`(红·风险) / `--caution`(黄·警示)。**`--acc2` 永远别名到 `--good`**——它是全站绿色语义（北极星/可复用方法/combo）的载体，**改主色时绝不能动它**。
- **5 大运营维度分类色**（高饱和、互相区分、去「软紫」）：内容 `#0E7490` 青 / 增长 = good 绿 / 用户 `#7C3AED` 紫 / 活动 `#C2410C` 橙 / 留存 `#BE185D` 玫红。
- **字体（零依赖系统栈）**：正文 `--font-sans`(PingFang/Inter)；数字/标签/代码 `--font-mono`(`"JetBrains Mono"` 打头，未装则 fallback 系统等宽 SF Mono/Menlo，**不引任何 CDN web font**，守第 1 条零依赖)。
- **多层阴影**：`--shadow-card`(静置浮起) / `--shadow-hover`(温和) / `--shadow-lift`(卡片 hover 电光蓝强投影 + 上浮 `-6px`) / `--shadow-cta`(按钮渐变)。
- **克制**：强调色只用于关键信息（北极星、判定结论、CTA），不堆砌；h2 标题用深色 slate 渐变文字（非满屏蓝）。
- **呼吸感**：区块大留白、行高 1.6、圆角统一（`--r-card/-ctrl/-pill/-icon`）；信息密但不挤。

### 信息架构（单页滚动 + 锚点导航；`<section>` 全宽，内部 `.wrap` 限宽）
`topnav`(sticky 玻璃拟物) → ① `hero-section`(左文 + 右纯 CSS 抽象装饰卡) → ② `stats-band`(深色反转条 + 32px 网点纹理 + mono 数字，真实统计) → ③ `overview`(运营策略飞轮 4 步 2×2 闭环 + 中心方法池 hub + 配套工具入口) → ④ `#diagnose` → ⑤ `#cases`(浅灰 `.alt`) → ⑥ `#methods` → ⑦ `#about`(浅灰 `.alt`) → 深色 `footer`。深浅交替（`section.alt` 衬底）做视觉节奏与强分隔。
- **JS 渲染锚点 id 是契约**：`#diagnose/#cases/#methods/#case-list/#method-list/#diag-result/#d-type-chips/#pool-badge/#method-filter/#metric-grid/#framework-grid/#case-modal-body` 及计算器输入 id（`arpu/margin/life/cac/f1-f4/rev/cost/ltv-out/funnel-out/roi-out`）—— 重排结构时**必须全部保留**，否则渲染断裂。
- **诚信红线**：`stats-band` 只用真实数据（须与代码一致：**6 头部增长案例 / 12 可复用策略组件 / 70 解构策略颗粒（唯一 tag） / 5 运营维度**）；hero 装饰卡是抽象 UI，**不放业绩数字**；案例指标统一标注「推演示意 · 非官方」。

### 微交互（`ui.js`，最后加载、与渲染解耦）
- 滚动入场 fade-up（`IntersectionObserver`，once 不重播），只观察**静态骨架**（`.hero-copy/.hero-art/.stat/.section-head/.loop-stage/#case-list .case-card`）；async 注入内容（诊断结果 / 方法卡 / modal）默认可见，杜绝「opacity:0 卡不见」。
- `prefers-reduced-motion` 全关动画直接显示；**jsc/SSR 双守卫**（无 `document`/`querySelectorAll` 即 return，不污染渲染验证）。

---

## 案例数据 Schema（`cases.js` → `CASES[i]`）
新增案例按此对齐；除必填项外，**任何拆解字段都可缺省，渲染会自动跳过**。

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` `title` `tag` `oneliner` | string | 必填：唯一 id、标题、标签、一句话定位 |
| `metrics` | string[] | 必填：关键指标标签 |
| `intro` | string | 一、项目简介 |
| `flywheel` | `{ steps[], note, phases[{name,desc}] }` | 二、运营飞轮模型（含冷启动/破圈/沉淀） |
| `mechanism` | `{ content, segments[{layer,incentive}], platforms[{name,role}], loop[] }` | 三、运营机制（内容/分层/平台/产品联动） |
| `indicators` | `[{ stage, northstar, process, anomaly }]` | 四、核心指标体系（北极星+过程+异常） |
| `competition` | string | 五、竞争策略分析 |
| `methodology` | `[{ name, desc }]` | 六、可复用方法论 |
| `suggestions` | string[] | 七、优化建议 |
| `insight` | string | 「我的视角」高亮块（选填） |
| `researchMethod` | `{ sources[], methods[], limitations }` | 📌 研究方法说明（数据来源 / 分析方法 / 局限性），渲染在 ① 简介之后 |
| `reusableMethodology` | `[{ name, scenario, logic[], transferCases[] }]` | 🔁 可复用方法论卡片（绿色竖线），渲染在案例最末尾；`logic` 用 ` × ` 连接 |

---

## 运营方法池模块（主页 `#methods` 主区块）

从各案例 `reusableMethodology` 提炼的可复用方法论库 + 「输入需求→智能匹配」。**与案例库同级、直接平铺在主页**（`<section id="methods">`，无独立路由/视图切换）。七步拆解框架与计算器降级为页首小方块 → 点击弹 modal（`openModal('framework-modal')` / `openModal('metrics-modal')`，通用开关在 app.js）。方法卡上方有**分类筛选 chips**（全部 + 五大类带数量），点击只渲染该类（`setMethodFilter`/`activeCat`），方法增多也不必滚动整页。

### 文件与数据流（重要：方案 A）
- `methodPool.json` —— **唯一可手改的数据源**（规范、可移植）。
- `methodPool.js` —— **生成产物，勿手改**：`const METHOD_POOL = {...}`。页面用 `<script>` 加载（`file://` 禁止 `fetch` 本地 JSON，故不能用 fetch）。
- **改了 `methodPool.json` 必须跑 `python3 build_pool.py` 重新生成 `.js`**，否则两份漂移、页面读到旧数据。
- `methods.js` —— 运行时：卡片渲染 + 分类筛选 + `matchMethods` 匹配。复用 `app.js` 的 `$`/`isArr`，脚本加载顺序 `cases.js → methodPool.js → app.js → methods.js`。
- `updateMethodPool.js` —— **维护工具，页面不加载**。新增案例后手动调用以扩充方法池。

### 方法单元 Schema（`methodPool.json` → `methods[]`）
`id`(kebab) `name` `category`(内容运营/增长运营/用户运营/活动运营/用户留存 五选一) `tags[]` `scenario{bestFit,trigger[],notSuitableFor}` `coreLogic`(` × ` 连接) `steps[]` `keyMetrics{northStar,process[],warning[]}` `sourceCases[{caseId,caseName,contribution}]` `transferCases[]` `reusableSnippets[{snippetName,description}]` `meta{addedDate,sourceCount,confidence}`。

### 匹配算法 `matchMethods(input, pool)`（纯 JS，无 API）
三层：① 硬过滤（用户词命中 `notSuitableFor` 归零，但该词是方法自身 tag/名称/coreLogic 则豁免）；② 打分满分 100 = tag(强命中 20/弱命中 8，封顶 40) + trigger(命中不同关键词数，封顶 40) + category(20) ，再 `× (1+0.1(sourceCount-1))`；③ 返回 best + combination(Top1+Top2 步骤去重)。中文用二元组增强 + 停用词表；`stage` 映射提示词注入匹配文本。

### 新增案例 → 扩充方法池的维护流程
1. 往 `cases.js` 的 `CASES` push 新案例对象（含 `reusableMethodology`）。
2. 调 `updateMethodPool(newCase, METHOD_POOL)`：名称相似度 > 0.7 并入已有方法（追加 `sourceCases`、更新 `sourceCount`），≤ 0.7 新建单元（`confidence:'medium'` 占位、待人工补全 `category/keyMetrics/notSuitableFor`）。
3. 把返回的新 pool 写回 `methodPool.json`，跑 `python3 build_pool.py` 同步 `methodPool.js`。

### 验证（不口头声称"能跑"）
JSC 实跑（本机无 node/npm，`jsc` 在 `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`）：mock 最小 DOM 加载全部脚本，统计 `案例 N/6 · 方法 M/12 · 渲染报错 E`（桩支持 getElementById/innerHTML/classList/location/value/IntersectionObserver）；工具单测：`jsc methodPool.js updateMethodPool.js <check.js>`。

---

## 问题诊断台模块（主页 `#diagnose` 主区块 · 接 LLM）

把站点从「拆解成功案例」延伸到「诊断真实业务问题」：用户输入业务问题，按**五步框架**（① 问题定义 → ② 定量拆解(缩小范围) → ③ 归因结论 → ④ 分层策略 → ⑤ 执行+验证）做 AI 诊断；④ 的策略**优先从案例库 / 方法池迁移**（RAG 锚定），LLM 不可用则降级为离线 `matchMethods`。

### 文件与数据流
- `diagnosticsData.js` —— 静态数据：`PROBLEM_TYPES`(预置问题类型) / `DIAG_STEPS`(五步) / `DIAG_PROXY_URL`(按 `location.hostname` 自动切本机/线上) / `DIAG_DISCLAIMER`。
- `diagnostics.js` —— 运行时：收集输入 → `matchMethods` 选候选(RAG) → 组 payload → `fetch` 代理 → 防御渲染五步（复用 `resultCard`/`srcLinks`/`openCaseById`）→ 失败/超时/非2xx/ok:false 全部降级。**最后加载**（依赖 methods.js / app.js / 数据）。
- `proxy.py`(本机，已实现) / `worker.js`(serverless，阶段2) —— LLM 代理。职责：env 读 key → 注入 system prompt → 转发 DeepSeek(OpenAI 兼容 `/chat/completions`) → 加 CORS → 回结构化 JSON（剥围栏容错）。
- 脚本序：`cases.js → methodPool.js → app.js → methods.js → diagnosticsData.js → diagnostics.js → ui.js`（`ui.js` 微交互，最后加载）。

### 安全红线（key 管理，违反即停）
- `DEEPSEEK_API_KEY` **绝不**硬编码进任何前端 / 代理 / git 文件；只从**环境变量**(python，含同目录 `.env`)或**平台 secret**(serverless)读。
- `proxy.py` 不打印 key（启动只打印「已/未配置」布尔）；`.env` 必在 `.gitignore`；前端**绝不**发送 key。

### 诚信红线（延续）
- LLM 诊断的归因 / 数字 / 策略均为**推演示意**：system prompt 强制标注、诊断区顶部有免责声明、② ③ 标「假设·待验证」。

### 防御 & 验证
- 所有 **LLM / 用户文本经 `escapeHtml`** 再插入（外部不可信内容，防 XSS）；LLM 返回字段先判存在 / 类型，缺字段整步跳过，绝不白屏。
- jsc 实跑验证逻辑（payload / 候选 / 降级 / 缺字段 / XSS / async 四分支）；真实 LLM 调用需本机起 `proxy.py` + 设 `DEEPSEEK_API_KEY` + 用 `python3 -m http.server` 打开站点手测。

---

## 运营闭环 · 运营策略飞轮（4 步 2×2 闭环 + 案例内嵌复盘 · 2026-06-24 定稿）

作品核心叙事：以**运营方法池为轴心**的自我优化飞轮（四步对齐首页 hero 箭头流）——**01 拆解**(用研方法拆解经典运营案例 → 剥离底层增长逻辑) → **02 沉淀**(有用打法抽象成标准化方法 → 沉淀进方法池) → **03 推演**(方法池 + AI 大模型 → 生成专属你产品的分层运营策略) → **04 校准**(真实数据对比推演预期 → 复盘认知回灌方法池)。四步首尾相接、全绕方法池转。站名/H1 = 「运营策略工作台」，#diagnose UI 名 = 「运营策略匹配台」(已删 Growth Copilot 英文)。

### 飞轮叙事（首页 overview 区显性承载，2×2 闭环）
- `index.html` overview = 4 步飞轮：`.loop-grid`（2×2 + `grid-auto-rows:1fr` 等高）+ 4 个 `.loop-stage` + 4 个边中点流转箭头 `.loop-arrow`（`.la-top/right/bottom/left`，→↓←↑ 顺时针）+ 中心 `.loop-hub`（↻ 方法池 64px）+ `.loop-axis` 回环。DOM 顺序 01/02/04/03 → 视觉顺时针。链接：拆解 → `#cases`、沉淀 → `#methods`、推演 → `#diagnose`、校准 → `openRetroCollection()`（弹 `#retro-collection-modal`，遍历 CASES 复用 `retrospectiveHtml` 只渲染 6 案例复盘、不展开完整拆解）。指标计算器已移出飞轮、退回 overview-tools 配套入口。`ui.js` 观察 `.loop-stage`；响应式 @860 单列、hub + 箭头隐藏。

### 进化环 = 案例内嵌「复盘校准」（数据驱动 红线②，非独立运行时台）
- `cases.js` 案例对象加可选 `retrospective` 字段；`app.js` 的 `retrospectiveHtml(r)` 渲染、挂 `teardownHtml` 末尾压轴，随 case-modal 弹出。**零新增容器/脚本**。
- schema：`{ note(诚信标注), hypothesis(方法论预期), diff:[{dim,expected,actual}](actual 用 ✅兑现/⚠️翻车 标注), iteration(认知迭代·写回方法池) }`。复用 `sec`/`.tbl`/`.disclaimer` + `--accent-weak`(预期蓝块)/`--good-weak`(认知绿块)。
- **诚信红线（关键）**：「现实校准」**只用公开信息口径**——绝不写第一人称操盘数据（拆的是别人的公开案例、无内部数据，写「我实际降了 X% CAC」会被面试官追问即穿帮）。`note` 必标「基于公开信息推演、非操盘数据」。
- 进度：砍一刀（`pdd-bargain`）样板已落地；其余 5 案例待补 `retrospective`（手工或扩展 teardown-case skill 产出）。

### 为何放弃独立运行时复盘台（2026-06-24 反复后定稿）
曾实现 localStorage 运行时复盘台（`#retro` + `retro.js` + 存为复盘 + Diff + 方法卡实战标签 + 导出 JSON），但**作品集 demo 场景 = 空壳**：面试官 3-5 分钟不会填表单、杜佳明也无这些案例的真实业务数据。已整体移除（retro.js 删除、#retro/#retro-modal/存为复盘/实战标签相关代码全清），改为**案例预填、点开即见**的内嵌内容——这才把「闭环叙事」显性摆上台面。

### 验证
jsc 渲染桩 `案例 6/6 · 方法 12/12 · 报错 0`（retrospective + 飞轮不破坏渲染锚点）；CSS 配平；`feature-*`/`#retro` 残留清扫全 0。
