// diagnostics.js —— 问题诊断台运行时。最后加载（依赖 matchMethods/resultCard/srcLinks/mergeSources、
// app.js 的 $/isArr/sec/para/listHtml/safe/openCaseById、以及 diagnosticsData.js 的常量）。
// 数据流：输入 → matchMethods 选候选(RAG) → 组 payload → fetch 代理(DeepSeek) → 渲染五步；
// 代理/LLM 不可用 → 降级为纯 matchMethods 离线结果。所有 LLM/用户文本经 escapeHtml，防 XSS。

// 外部不可信内容（LLM 返回 + 用户输入）一律转义后再插 innerHTML
function escapeHtml(s) {
  return (s == null ? '' : String(s)).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
// 统计埋点：安全封装，统计工具(Umami)未加载/被拦时静默跳过，绝不影响主流程
function trackEvent(name, data) {
  try {
    if (typeof window !== 'undefined' && window.umami && typeof window.umami.track === 'function') {
      window.umami.track(name, data || {});
    }
  } catch (e) { /* 统计失败不阻断功能 */ }
}
function caseTitleById(id) {
  if (typeof CASES === 'undefined' || !isArr(CASES)) return id;
  const c = CASES.find(function (x) { return x && x.id === id; });
  return c ? c.title : id;
}

// —— 输入 ——
function collectDiagInput() {
  return {
    product: $('d-product') ? $('d-product').value.trim() : '',
    problem: $('d-problem') ? $('d-problem').value.trim() : '',
    context: $('d-context') ? $('d-context').value.trim() : '',
    stage: $('d-stage') ? $('d-stage').value : 'growth',
  };
}
function diagToMatchInput(d) {
  return { product: d.product, goal: (d.problem + ' ' + d.context).trim(), stage: d.stage };
}

// —— RAG 候选：复用 matchMethods 从方法池选打法 + 关联案例 ——
function pickCandidates(d) {
  if (typeof matchMethods !== 'function' || typeof POOL === 'undefined')
    return { ranked: [], best: null, combination: null, sources: [] };
  const res = matchMethods(diagToMatchInput(d), POOL);
  const ranked = isArr(res.ranked) ? res.ranked.slice(0, 4) : [];
  const sources = (typeof mergeSources === 'function') ? mergeSources(ranked.map(function (r) { return r.method; })) : [];
  return { ranked: ranked, best: res.best, combination: res.combination, sources: sources };
}
function trimMethod(m, score) {
  return {
    id: m.id, name: m.name, category: m.category, coreLogic: m.coreLogic, score: score,
    keyMetrics: m.keyMetrics, steps: isArr(m.steps) ? m.steps.slice(0, 6) : [],
    sourceCases: isArr(m.sourceCases) ? m.sourceCases.map(function (s) { return { caseId: s.caseId, caseName: s.caseName }; }) : [],
  };
}
function caseBriefs(cand) {
  if (typeof CASES === 'undefined' || !isArr(CASES)) return [];
  const ids = {}; (cand.sources || []).forEach(function (s) { if (s && s.caseId) ids[s.caseId] = 1; });
  return Object.keys(ids).map(function (id) {
    const c = CASES.find(function (x) { return x && x.id === id; });
    if (!c) return null;
    return { id: c.id, title: c.title, oneliner: c.oneliner, reusable: isArr(c.reusableMethodology) ? c.reusableMethodology.map(function (r) { return r.name; }) : [] };
  }).filter(Boolean);
}
function buildDiagPayload(d, cand) {
  return {
    input: d,
    candidateMethods: (cand.ranked || []).map(function (r) { return trimMethod(r.method, r.score); }),
    caseBriefs: caseBriefs(cand),
    dimsHint: activeDiagDims || [],
    stepFramework: ['问题定义', '定量拆解(缩小范围)', '归因结论', '分层策略', '执行+验证'],
  };
}

// —— fetch（超时即降级）——
async function fetchWithTimeout(url, body, ms) {
  const ctrl = (typeof AbortController !== 'undefined') ? new AbortController() : null;
  const timer = ctrl ? setTimeout(function () { ctrl.abort(); }, ms) : null;
  try {
    const resp = await fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: ctrl ? ctrl.signal : undefined,
    });
    if (!resp.ok) throw new Error('HTTP ' + resp.status);
    return await resp.json();
  } finally { if (timer) clearTimeout(timer); }
}

// —— 主流程 ——
async function runDiagnose() {
  const out = $('diag-result'); if (!out) return;
  const d = collectDiagInput();
  if (!d.problem && !d.product) { renderDiagError('请至少填写「业务问题」或「产品类型」，我才能开始诊断。'); return; }
  const cand = pickCandidates(d);
  trackEvent('diagnose'); // 埋点：用户真正发起一次推演（统计「使用推演工具」的次数）
  renderDiagLoading();
  try {
    const data = await fetchWithTimeout(DIAG_PROXY_URL, buildDiagPayload(d, cand), DIAG_TIMEOUT_MS);
    if (!data || data.ok !== true) throw new Error((data && data.error) || '代理返回失败');
    renderDiagResult(data, cand);
  } catch (e) {
    renderDegraded(cand, (e && e.message) || '网络或代理不可用');
  }
}

// —— 渲染：加载 / 错误 / 免责 ——
function renderDiagLoading() { const o = $('diag-result'); if (o) o.innerHTML = '<div class="diag-loading">🔄 正在按五步框架深度推演…（deepseek-v4-pro 思考较慢，通常 30–90 秒，请耐心等）</div>'; }
function renderDiagError(msg) { const o = $('diag-result'); if (o) o.innerHTML = '<div class="match-empty">' + escapeHtml(msg) + '</div>'; }
function renderDisclaimer() { return '<div class="disclaimer diag-disc">' + escapeHtml(DIAG_DISCLAIMER) + '</div>'; }

// —— 渲染：五步成功结果 ——
function renderDiagResult(data, cand) {
  const out = $('diag-result'); if (!out) return;
  const result = data && data.result;
  if (!result || typeof result !== 'object') { renderDegraded(cand, '返回结构异常'); return; }
  trackEvent('diagnose_success'); // 埋点：AI 推演成功出策略（算推演完成率）
  let html = renderDisclaimer();
  DIAG_STEPS.forEach(function (step) { html += renderStep(step, result, cand); });
  if (result.disclaimer) html += '<p class="diag-foot">' + escapeHtml(result.disclaimer) + '</p>';
  if (data.model) html += '<p class="diag-foot mut">— 由 ' + escapeHtml(data.model) + ' 推演 · 仅方法论参考</p>';
  out.innerHTML = html || '<div class="match-empty">诊断无有效内容，请补充更具体的问题描述。</div>';
}
function renderStep(step, result, cand) {
  const v = result ? result[step.key] : null;
  if (v == null) return '';
  const head = step.n + ' ' + step.title;
  if (step.key === 'definition') return sec(head, para(escapeHtml(v)));
  if (step.key === 'attribution') return sec(head, '<p class="diag-hyp">（基于假设，需真实数据验证）</p>' + para(escapeHtml(v)));
  if (step.key === 'quantBreakdown') {
    if (typeof v !== 'object') return '';
    let b = '';
    if (isArr(v.dimensions)) b += '<table class="tbl"><thead><tr><th>拆解维度</th><th>怎么切 / 看什么</th></tr></thead><tbody>' +
      v.dimensions.map(function (x) { return x ? '<tr><td>' + escapeHtml(x.name || '') + '</td><td>' + escapeHtml(x.how || '') + '</td></tr>' : ''; }).join('') + '</tbody></table>';
    if (isArr(v.hypothesis)) b += '<p><b>待验证假设：</b></p>' + listHtml(v.hypothesis.map(escapeHtml), false);
    return b ? sec(head, b) : '';
  }
  if (step.key === 'strategies') { const cards = renderStrategyCards(v, cand); return cards ? sec(head, cards) : ''; }
  if (step.key === 'execution') {
    if (typeof v !== 'object') return '';
    let b = '';
    if (isArr(v.steps)) b += '<div class="mc-sec"><h5>执行步骤</h5>' + listHtml(v.steps.map(escapeHtml), true) + '</div>';
    if (isArr(v.validation)) b += '<div class="mc-sec"><h5>验证</h5><table class="tbl"><thead><tr><th>指标</th><th>目标(示意)</th><th>窗口</th></tr></thead><tbody>' +
      v.validation.map(function (x) { return x ? '<tr><td class="ns">' + escapeHtml(x.metric || '') + '</td><td>' + escapeHtml(x.target || '') + '</td><td>' + escapeHtml(x.window || '') + '</td></tr>' : ''; }).join('') + '</tbody></table></div>';
    return b ? sec(head, b) : '';
  }
  return '';
}
// ④ 策略卡：命中 methodId → 给一个「原型方法」折叠入口（默认收起，点击才展开完整打法），不抢策略本身的注意力、不显示内部匹配分
function renderStrategyCards(strategies, cand) {
  if (!isArr(strategies)) return '';
  const byId = {};
  if (cand && isArr(cand.ranked)) cand.ranked.forEach(function (r) { if (r.method && r.method.id) byId[r.method.id] = r; });
  return strategies.map(function (s, i) {
    if (!s || typeof s !== 'object') return '';
    const reuse = (s.methodId && byId[s.methodId]) ? '<span class="diag-badge reuse">迁移自方法池</span>'
      : (s.origin === '原创补充' ? '<span class="diag-badge origin">原创补充</span>' : '');
    let h = '<div class="diag-strategy"><div class="ds-top"><b>' + escapeHtml(s.title || '策略') + '</b>' + reuse + '</div>';
    if (s.layer) h += '<p class="ds-layer">面向：' + escapeHtml(s.layer) + '</p>';
    if (s.action) h += '<p>' + escapeHtml(s.action) + '</p>';
    if (s.expectedMetric) h += '<p class="ds-metric">预期改善：<span class="ns">' + escapeHtml(s.expectedMetric) + '</span></p>';
    if (s.methodId && byId[s.methodId]) {
      const m = byId[s.methodId].method;
      const cid = 'dsm-' + i + '-' + (m.id || 'm');
      h += '<div class="ds-origin">'
        + '<button type="button" class="ds-origin-toggle" onclick="toggleStrategyMethod(\'' + cid + '\')">🔗 原型方法：<b>' + escapeHtml(m.name) + '</b><span class="ds-caret"> ▸ 点击查看完整打法</span></button>'
        + '<div class="ds-origin-detail" id="' + cid + '">' + methodBrief(m) + '</div></div>';
    }
    if (isArr(s.caseIds)) h += '<div class="mc-src">参考案例：' + srcLinks(s.caseIds.map(function (cid) { return { caseId: cid, caseName: caseTitleById(cid) }; })) + '</div>';
    return h + '</div>';
  }).join('');
}
// 原型方法详情（复用方法池 methodDetail，不含匹配度分数）+ 原型案例链接；折叠开关
function methodBrief(m) {
  let b = m.coreLogic ? '<div class="core-logic">' + m.coreLogic + '</div>' : '';
  if (typeof methodDetail === 'function') b += methodDetail(m);
  if (isArr(m.sourceCases) && typeof srcLinks === 'function') b += '<div class="mc-src">原型案例：' + srcLinks(m.sourceCases) + '</div>';
  return b;
}
function toggleStrategyMethod(id) { const el = $(id); if (el && el.innerHTML.trim()) el.classList.toggle('open'); }

// —— 渲染：降级（纯 matchMethods 离线，无 LLM）——
function renderDegraded(cand, reason) {
  const out = $('diag-result'); if (!out) return;
  trackEvent('diagnose_degraded', { reason: reason || '' }); // 埋点：推演降级/失败（算降级率）
  let html = '<div class="diag-degraded">⚠️ AI 匹配暂不可用' + (reason ? '（' + escapeHtml(reason) + '）' : '') + '，以下是方法池的离线匹配结果（规则版，无 LLM）：</div>';
  if (cand && cand.best) {
    html += '<div class="result-block"><div class="rb-title">🥇 最相关打法</div>' + resultCard(cand.best) + '</div>';
    if (cand.combination) {
      const c = cand.combination;
      html += '<div class="result-block combo"><div class="rb-title">🔗 组合：' + c.a.method.name + ' ＋ ' + c.b.method.name + '</div>' +
        '<p class="combo-why">' + c.why + '</p>' +
        '<div class="mc-sec"><h5>合并步骤</h5><ol>' + c.steps.map(function (s) { return '<li>' + s + '</li>'; }).join('') + '</ol></div>' +
        '<div class="mc-src">参考案例：' + srcLinks(c.sources) + '</div></div>';
    }
    const others = cand.ranked.slice(2, 5);
    if (others.length) html += '<div class="result-block"><div class="rb-title">其他候选</div><div class="other-list">' +
      others.map(function (r) { return '<span class="other-item">' + r.method.name + ' <i>' + r.score + '</i></span>'; }).join('') + '</div></div>';
  } else {
    html += '<div class="match-empty">方法池也没匹配到合适方法，换更具体的问题描述（如带上「退单/复购/拉新/留存」等词）再试。</div>';
  }
  out.innerHTML = html;
}

// —— 问题类型 chips ——
let activeDiagDims = null;
let activeProblemId = null;
function fillProblemTypeChips() {
  const host = $('d-type-chips'); if (!host || typeof PROBLEM_TYPES === 'undefined') return;
  host.innerHTML = '<span class="filter-label">🚩 常见问题 / 目标（点击填入范例）</span>' +
    PROBLEM_TYPES.map(function (p) {
      return '<button type="button" class="filter-chip' + (activeProblemId === p.id ? ' active' : '') + '" onclick="setProblemType(\'' + p.id + '\')">' + escapeHtml(p.label) + '</button>';
    }).join('');
}
function setProblemType(id) {
  const p = (typeof PROBLEM_TYPES !== 'undefined') ? PROBLEM_TYPES.find(function (x) { return x.id === id; }) : null;
  if (!p) return;
  if ($('d-problem')) $('d-problem').value = p.sample;
  if ($('d-stage')) $('d-stage').value = p.stage;
  activeDiagDims = p.dims || []; activeProblemId = id;
  fillProblemTypeChips();
}

// —— 启动 ——
safe(fillProblemTypeChips, 'diag-chips');
