// worker.js —— 问题诊断台的 serverless LLM 代理（Cloudflare Workers，单文件零依赖）。
// 与 proxy.py 同构：接前端 POST → 用平台 secret 里的 key → 注入 system prompt → 转发 DeepSeek → 加 CORS → 回结构化 JSON。
// key 绝不写进本文件，存平台 secret（env.DEEPSEEK_API_KEY）。
//
// 部署（一次性）：
//   npm i -g wrangler            # 仅全局安装 CLI，不进项目依赖
//   wrangler login
//   wrangler secret put DEEPSEEK_API_KEY     # 粘贴你的真实 key（存平台、不入 git）
//   wrangler deploy              # 得到 https://<name>.<account>.workers.dev
// 然后把 diagnosticsData.js 里 DIAG_PROXY_URL 的线上占位换成 https://<你的 worker 地址>/diagnose
// 可选：wrangler secret put DEEPSEEK_MODEL / DEEPSEEK_BASE_URL 覆盖默认。

const DEFAULT_SYSTEM = [
  '你是杜佳明的「业务问题诊断助手」，背景是应用心理学硕士 + 用户研究，擅长把模糊的业务问题拆成可执行的运营诊断。',
  '用户会给你业务问题(problem)、产品(product)、背景(context)、阶段(stage)，以及一批候选方法(candidateMethods)和案例摘要(caseBriefs)——它们来自用户自己的方法池与案例库。',
  '用户可能是【诊断已出现的问题】(如退单率涨)，也可能是【为某目标或冷启动找打法】(如想低成本拉新)；两种都按五步给——找打法场景下 ② 偏「机会 / 可行性拆解」、③ 偏「关键抓手判断」。',
  '请严格按五步框架：① 问题定义(或目标定义) → ② 定量拆解(缩小范围) → ③ 归因结论(或关键抓手) → ④ 分层策略 → ⑤ 执行+验证。',
  '【输出格式·硬要求】只输出一个 JSON 对象，不要 markdown 代码围栏、不要任何解释性前后缀。结构：',
  '{ "definition": "精确化问题，含统计口径/基线/范围",',
  '  "quantBreakdown": { "dimensions": [{"name":"拆解维度","how":"怎么切、看什么"}], "hypothesis": ["由拆解得到的待验证假设"] },',
  '  "attribution": "最可能的归因结论（标注这是基于假设、需真实数据验证）",',
  '  "strategies": [{"title":"策略名","layer":"面向人群/环节","action":"具体动作","methodId":"引用的候选方法id(无则空串)","caseIds":["引用的案例id"],"origin":"迁移自方法池 | 原创补充","expectedMetric":"预期改善的指标"}],',
  '  "execution": { "steps": ["落地执行步骤"], "validation": [{"metric":"验证指标","target":"目标值(示意)","window":"观察窗口"}] },',
  '  "disclaimer": "一句话声明：以上为推演/示意，需真实业务数据验证。" }',
  '【内容要求】② 必须给出可执行的「缩小范围」维度(按渠道/品类/地区/时段/新老客等逐层切)，不要泛泛而谈。',
  '④ 分层策略要优先从 candidateMethods 迁移/挑选/组合：methodId 用候选方法的 id、caseIds 用 caseBriefs 的 id，并在 action 里说明迁移逻辑；候选确实不足时才补原创，把 origin 标为「原创补充」。',
  '所有数字、阈值、归因都是推演示意，不要伪装成真实数据。全程用中文。',
].join('\n');

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResp(obj, status) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS },
  });
}

function stripFences(s) {
  let t = (s || '').trim();
  if (t.startsWith('```')) {
    const nl = t.indexOf('\n');
    if (nl !== -1) t = t.slice(nl + 1);
    if (t.endsWith('```')) t = t.slice(0, -3);
  }
  return t.trim();
}

export default {
  async fetch(req, env) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    if (req.method !== 'POST') return jsonResp({ ok: false, error: '仅支持 POST' }, 405);

    const key = env.DEEPSEEK_API_KEY;
    if (!key) return jsonResp({ ok: false, error: 'worker 未配置 DEEPSEEK_API_KEY' }, 500);

    let payload;
    try { payload = await req.json(); } catch (e) { return jsonResp({ ok: false, error: '请求体不是合法 JSON' }, 400); }

    const model = env.DEEPSEEK_MODEL || 'deepseek-v4-pro';
    const base = (env.DEEPSEEK_BASE_URL || 'https://api.deepseek.com').replace(/\/$/, '');
    const system = payload.systemPrompt || DEFAULT_SYSTEM;
    const user = JSON.stringify({
      input: payload.input || {},
      candidateMethods: payload.candidateMethods || [],
      caseBriefs: payload.caseBriefs || [],
      dimsHint: payload.dimsHint || [],
      stepFramework: payload.stepFramework || [],
    });

    try {
      const r = await fetch(base + '/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key },
        body: JSON.stringify({
          model,
          messages: [{ role: 'system', content: system }, { role: 'user', content: user }],
          response_format: { type: 'json_object' },
          temperature: 0.4,
          stream: false,
        }),
      });
      if (!r.ok) return jsonResp({ ok: false, error: 'DeepSeek 返回错误 ' + r.status }, 502);
      const raw = await r.json();
      const content = (((raw.choices || [{}])[0] || {}).message || {}).content || '';
      let result;
      try { result = JSON.parse(stripFences(content)); } catch (e) { return jsonResp({ ok: false, error: 'LLM 返回非合法 JSON' }); }
      return jsonResp({ ok: true, model: raw.model || model, result, usage: raw.usage });
    } catch (e) {
      return jsonResp({ ok: false, error: '调用 LLM 失败（网络 / 超时）' }, 502);
    }
  },
};
