---
name: teardown-case
description: >-
  Use when 杜佳明 wants to add or research a new growth/operations case for the 增长拆解局 site
  (~/Desktop/growth-teardown). Triggers: 拆解X案例、加个案例/加一个案例、把X加进案例库、更新方法池、
  teardown a case、add a case。给一个公司/campaign 名字或一段材料要变成结构化案例时也用。
---

# 案例拆解 · teardown-case

## Overview
把一个增长/运营案例（给名字就联网调研，给材料就用材料）按**八步法**拆解成符合黄金模板的 `cases.js` 条目；
**先校验 → 出草稿给杜佳明确认 → 落盘 → 方法池自动长出方法**。零后端，全程在本机 Claude Code 跑。
黄金模板基准 = `cases.js` 里的 `xiaomi-leica`（像素级对齐它的结构）。

## 何时用 / 不用
- **用**：加新案例、拆解某 campaign、案例更新后同步方法池。
- **不用**：改前端 UI / 样式 / 搜索（那是另一轮前端增强任务）；纯问答不落盘。

## 红线（ARCHITECTURE.md 为最高准则，违反即停）
1. **数据只进 `cases.js` 的 `CASES`**；`app.js` / `index.html` 不写任何正文（红线①数据驱动）。
2. **诚信（红线⑤）**：所有推演数据必须标注非官方——`indicatorsNote` + `researchMethod.limitations` 必含"推演/非官方/示意/估算"类措辞；`sources` 只写**真实**出处，**绝不编造链接或来源**。信息不足以支撑某一步，就如实说缺口、留空或降级，不硬编。
3. 改了 `methodPool.json` **必须**跑 `python3 build_pool.py` 同步 `methodPool.js`（红线：两份不漂移）。
4. **不硬编码任何密钥**（红线⑥）。
5. **落盘前必须让杜佳明确认草稿**（见流水线第 6 步），不准跳过直接写盘。

## 输入与调研
- **给名字**（如"蜜雪冰城会员体系"）→ 用 WebSearch 搜公开信息，提炼后拆解。
- **给材料**（文章/笔记/数据）→ 优先用材料，只在缺口处补搜。
- **判典型**：先判断公开信息是否够撑满八步。不够 → 如实告诉杜佳明缺哪几步、建议补什么，**不要靠想象填满**。

## 八步案例 Schema（字段必须齐，对齐 xiaomi-leica）
| 字段 | 类型 | 说明 / 对应步骤 |
|---|---|---|
| `id` | string | kebab-case 英文，全局唯一（如 `mixue-member`） |
| `title` / `tag` / `oneliner` | string | 标题 / "A / B" 斜杠分类 / 一句话定位 |
| `metrics` | string[] | 3–4 个核心指标名 |
| `sources` | string[] | 真实出处，带 `×N`（红线⑤） |
| `intro` | string | ① 项目简介 |
| `researchMethod` | `{sources[],methods[],limitations}` | 📌 研究方法；`limitations` 必含诚信标注 |
| `flywheel` | `{steps[],note,phases:[{name,desc}]}` | ② 运营飞轮；phases=冷启动/破圈/沉淀 |
| `mechanism` | `{content,segments:[{layer,incentive}],platforms:[{name,role}],loop[]}` | ③ 运营机制 |
| `indicators` | `[{stage,northstar,process,anomaly}]` | ④ 指标体系 |
| `indicatorsNote` | string | ④ 诚信声明，必含"推演/非官方/示意" |
| `competition` | string | ⑤ 竞争策略 |
| `methodology` | `[{name,desc}]` | ⑥ 可复用方法论（页面内） |
| `suggestions` | string[] | ⑦ 优化建议 |
| `insight` | string | ⑧ 我的视角 |
| `reusableMethodology` | `[{name,scenario,logic[],transferCases[]}]` | 🔁 **方法池靠它长方法，必须非空、logic 非空、每条给 2 个 transferCases** |

## 流水线（每步带约束）
```
1 接输入(名字/材料)         2 调研&判典型(缺口如实说)
3 八步拆解→产出草稿对象      4 诚信标注
5 预校验(草稿,未落盘)         6 出草稿给杜佳明确认 ← 把关点,不准跳过
7 落盘(确认后)               8 终检(校验+渲染)        9 报告
```

**环境**：`jsc` 不在 PATH，用全路径。命令前先设：
```bash
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
cd ~/Desktop/growth-teardown
```

**第 5 步 预校验**（草稿写进临时 `_draft.js`，内容 `var CANDIDATE_CASE = { ...八步对象... };`）：
```bash
"$JSC" cases.js _draft.js methodPool.js .claude/skills/teardown-case/validate_case.js
# 必须 ✅ VALIDATION PASSED 才往下；FAILED 就改草稿重跑
```

**第 6 步 出草稿**：把拆解全文给杜佳明，逐块标注**哪些是推演 / 哪些有出处 / 信心高低**，等他改+确认。

**第 7 步 落盘**（仅在确认后）：
```bash
# (1) 用 Edit 把 CANDIDATE 对象追加进 cases.js 的 CASES 数组末尾（在结尾 `];` 之前）
# (2) 重算方法池（只打 stdout，先写 .tmp 防截断）
"$JSC" cases.js methodPool.js updateMethodPool.js .claude/skills/teardown-case/_apply_pool.js > methodPool.json.tmp
# (3) 确认 tmp 是合法 JSON 再覆盖
python3 -c "import json; json.load(open('methodPool.json.tmp')); print('json ok')" \
  && mv methodPool.json.tmp methodPool.json
# (4) 同步运行时镜像
python3 build_pool.py
# (5) 删草稿
rm -f _draft.js
```

**第 8 步 终检**（不口头声称"能跑"）：
```bash
"$JSC" cases.js methodPool.js .claude/skills/teardown-case/validate_case.js
"$JSC" .claude/skills/teardown-case/verify_stub.js cases.js methodPool.js app.js methods.js \
       .claude/skills/teardown-case/verify_check.js
# 期望：VALIDATION PASSED + RENDER OK（案例数 +1、方法数对、0 报错）
```

**第 9 步 报告**：新增案例 X；方法池 N→M（merged 几个 / created 几个）；哪些新方法是 `confidence:medium` 占位、需人工补 `category/keyMetrics/notSuitableFor`。

## updateMethodPool 注意
- 它**只读** `reusableMethodology`（name/scenario/logic/transferCases）；名称相似度 >0.7 并入已有方法（追 sourceCases、sourceCount++、confidence→high），≤0.7 新建单元。
- 新建单元的 `category` 是关键词猜测、`steps/trigger` 用 logic 占位、`keyMetrics/notSuitableFor` 留占位、`confidence:medium`——**这些要在报告里点名，提示人工补全**。
- 返回新对象、不改入参；`generatedAt/addedDate` 取系统当天。

## Common Mistakes
- 诚信字段**缺失/空**（如 `limitations`、`indicatorsNote`）→ `validate_case` FAILED；字段**有内容但未带**"推演/非官方/示意/估算"标注词 → 只 ⚠️ WARN 提醒、**不 FAIL**，需人工复核把关（诚信靠红线 2 的执行纪律 + 人工，校验器只做软提醒，不硬拦截）。
- `reusableMethodology` 空或 logic 空 → 方法池长不出方法（FAILED）。
- 改了 `methodPool.json` 忘跑 `build_pool.py` → 页面读到旧 `.js`，两份漂移。
- 正文写进 `app.js`/`index.html` → 违红线①。
- 跳过第 6 步确认直接落盘 → 违把关点。
- 编造 `sources` 链接或案例名 → 违红线⑤。
- 直接 `> methodPool.json`（不走 .tmp）→ jsc 出错会把数据源截断成空。

## 工具清单（本目录）
- `validate_case.js`：schema + 诚信 + 方法池完整性校验（无需 DOM）。支持草稿模式（`CANDIDATE_CASE`）。
- `_apply_pool.js`：把新案例并入方法池，只吐纯 JSON（供重定向写回）。
- `verify_stub.js` + `verify_check.js`：jsc 实跑 app.js/methods.js，断言渲染数与 0 报错。
