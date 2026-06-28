// diagnosticsData.js —— 问题诊断台的静态数据层（无逻辑、无 DOM）。在 diagnostics.js 之前加载。
// 预置问题类型 / 五步框架元信息 / 代理地址 / 免责文案。系统提示词由代理(proxy.py / worker.js)注入。

// 五步诊断框架（key 对应 LLM 返回 result 的字段；渲染按此顺序，缺字段整步跳过）
const DIAG_STEPS = [
  { key: 'definition', n: '①', title: '问题定义', hint: '精确化问题：统计口径 + 基线 + 范围' },
  { key: 'quantBreakdown', n: '②', title: '定量拆解 · 缩小范围', hint: '按维度逐层切，定位异常子集' },
  { key: 'attribution', n: '③', title: '归因结论', hint: '验证假设，得出最可能原因（待真实数据确认）' },
  { key: 'strategies', n: '④', title: '分层策略', hint: '从案例库 / 方法池迁移 + 针对性原创' },
  { key: 'execution', n: '⑤', title: '执行 + 验证', hint: '落地步骤 + 验证指标与窗口' },
];

// 预置问题类型：点 chip 填入范例 + 维度提示；dims 随 payload 发给 LLM 作 ② 的拆解脚手架。退单率主打置顶。
const PROBLEM_TYPES = [
  { id: 'refund-up', label: '退单 / 退款率 ↑', stage: 'mature',
    sample: '退单率从 2% 涨到 5%，大促后客诉变多',
    dims: ['按品类', '按地区', '按退单原因(质量/缺货/物流/主观)', '按新老客', '按渠道', '按时段'] },
  { id: 'repurchase-down', label: '复购率 ↓', stage: 'mature',
    sample: '30 日复购从 25% 跌到 18%',
    dims: ['按品类', '按首购渠道', '按用户分层', '按距上次购买间隔', '按券依赖度'] },
  { id: 'cac-up', label: '获客成本 CAC ↑', stage: 'growth',
    sample: '单客获客成本从 40 元涨到 70 元',
    dims: ['按渠道(信息流/搜索/裂变/KOL)', '按素材', '按落地页', '按人群包', '按出价', '按时段'] },
  { id: 'd1-retention-low', label: '新客次日留存差', stage: 'cold',
    sample: '新客次日留存只有 22%',
    dims: ['按拉新渠道', '按首功能路径', '按设备 / 系统', '按新手引导完成度', '按首日动作数'] },
  { id: 'cvr-down', label: '转化率 CVR ↓', stage: 'growth',
    sample: '详情页转化率从 8% 跌到 5%',
    dims: ['漏斗逐环', '按品类', '按价格带', '按设备', '按流量来源', '按页面 AB 版本'] },
  { id: 'dau-flat', label: 'DAU 停滞', stage: 'growth',
    sample: 'DAU 连续两周不增长',
    dims: ['新增 vs 回流 vs 流失分解', '按功能模块活跃', '按用户分群', '按推送触达率', '按版本', '看留存曲线'] },
  { id: 'aov-down', label: '客单价 / GMV ↓', stage: 'mature',
    sample: '客单价环比下降 12%',
    dims: ['按品类结构', '按连带率', '按折扣深度', '按用户分层', '频次 vs 单价分解'] },
  { id: 'cold-start-acquire', label: '冷启动 · 低成本拉新', stage: 'cold',
    sample: '新产品冷启动，预算有限，想低成本拉新',
    dims: ['可调用的社交关系链', '钩子诱惑力', '分享摩擦', '拉新 vs 留存倾斜'] },
  { id: 'content-from-zero', label: '内容 · 从 0 起量', stage: 'cold',
    sample: '内容社区刚上线，UGC 供给不足，想从 0 起量',
    dims: ['创作门槛', '分层激励', '种子用户', 'PGC 转 UGC'] },
];

// 代理地址：本机(localhost / 127.0.0.1 / file://)走 proxy.py；线上走 serverless（阶段2部署后替换）。
const DIAG_PROXY_URL = (function () {
  try {
    const h = (typeof location !== 'undefined' && location.hostname) ? location.hostname : '';
    const isLocal = h === '' || h === 'localhost' || h === '127.0.0.1';
    // 阶段2：把下面的 workers.dev 换成你部署后的真实地址
    return isLocal ? 'http://127.0.0.1:8787/diagnose' : 'https://REPLACE-WITH-YOUR-WORKER.workers.dev/diagnose';
  } catch (e) { return 'http://127.0.0.1:8787/diagnose'; }
})();

const DIAG_TIMEOUT_MS = 150000;

const DIAG_DISCLAIMER = '⚠️ 以下为 AI 基于公开方法论的推演演示：所有归因、数字与策略均为示意，须用你的真实业务数据验证后再执行。';
