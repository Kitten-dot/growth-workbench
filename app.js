// app.js —— 只读取 cases.js 的数据并渲染 DOM。案例正文严禁写在这里或 HTML 里（见 ARCHITECTURE.md）。
// 渲染遵循防御性编程：任一字段缺失只跳过该区块，绝不白屏。

// 指标卡数据（页面通用，非案例内容）
const METRICS = [
  { name: 'DAU / MAU', formula: 'DAU ÷ MAU = 黏性', use: '产品健康度；黏性 >20% 算不错' },
  { name: '留存率', formula: '回访用户 ÷ 初始用户', use: '用户运营第一指标；留存曲线走平=摸到 PMF' },
  { name: '转化率 CVR', formula: '转化数 ÷ 触达数', use: '漏斗每一环；优化转化=用研的断点定位迁移' },
  { name: 'GMV', formula: '流量 × 转化率 × 客单价 ×(复购)', use: '交易类北极星；拆增长就拆这四个乘数' },
  { name: 'ROI', formula: '(收益 − 成本) ÷ 成本', use: '判断一个活动/投放值不值得做' },
  { name: 'CAC & LTV', formula: 'LTV ÷ CAC > 3 才健康', use: '增长可持续性的生命线' },
];

const $ = (id) => document.getElementById(id);
const num = (id) => { const el = $(id); return el ? (parseFloat(el.value) || 0) : 0; };

// —— 通用渲染工具（含空值保护）——
const isArr = (x) => Array.isArray(x) && x.length > 0;
const sec = (title, body) => (body && String(body).trim()) ? `<div class="sec"><h4>${title}</h4>${body}</div>` : '';
const para = (t) => t ? `<p>${t}</p>` : '';
const listHtml = (arr, ordered) => isArr(arr)
  ? `<${ordered ? 'ol' : 'ul'}>${arr.map((x) => `<li>${x}</li>`).join('')}</${ordered ? 'ol' : 'ul'}>` : '';

function renderMetrics() {
  const host = $('metric-grid'); if (!host) return;
  host.innerHTML = isArr(METRICS) ? METRICS.map((m) => `
    <div class="card metric">
      <h4>${m.name || ''}</h4>
      <div class="formula">${m.formula || ''}</div>
      <p>${m.use || ''}</p>
    </div>`).join('') : '';
}

function renderFramework() {
  const host = $('framework-grid'); if (!host) return;
  const fw = (typeof FRAMEWORK !== 'undefined') ? FRAMEWORK : null;
  host.innerHTML = isArr(fw) ? fw.map((f) => `
    <div class="card fw"><h4>${f.label || ''}</h4><p>${f.hint || ''}</p></div>`).join('') : '';
}

// —— 案例各区块渲染（逐段空值保护）——
function flywheelHtml(fw) {
  if (!fw) return '';
  let b = '';
  if (isArr(fw.steps)) b += `<div class="flow">${fw.steps.map((s) => `<span>${s}</span>`).join('<i>→</i>')}</div>`;
  if (fw.note) b += `<p class="note">${fw.note}</p>`;
  if (isArr(fw.phases)) b += `<div class="phases">${fw.phases.map((p) => `<div class="phase"><b>${(p && p.name) || ''}</b>${(p && p.desc) || ''}</div>`).join('')}</div>`;
  return sec('② 运营飞轮模型', b);
}

function mechanismHtml(m) {
  if (!m) return '';
  let b = '';
  if (m.content) b += `<p><b>内容策略：</b>${m.content}</p>`;
  if (isArr(m.segments)) b += `<table class="tbl"><thead><tr><th>用户分层</th><th>激励设计</th></tr></thead><tbody>${m.segments.map((s) => `<tr><td>${(s && s.layer) || ''}</td><td>${(s && s.incentive) || ''}</td></tr>`).join('')}</tbody></table>`;
  if (isArr(m.platforms)) b += `<div class="chips">${m.platforms.map((p) => `<span><b>${(p && p.name) || ''}</b> ${(p && p.role) || ''}</span>`).join('')}</div>`;
  if (isArr(m.loop)) b += `<div class="loop">${listHtml(m.loop)}</div>`;
  return sec('③ 运营机制深度拆解', b);
}

function indicatorsHtml(arr, note) {
  if (!isArr(arr)) return '';
  const rows = arr.map((r) => r ? `<tr><td>${r.stage || ''}</td><td class="ns">${r.northstar || ''}</td><td>${r.process || ''}</td><td class="warn">${r.anomaly || ''}</td></tr>` : '').join('');
  const title = note ? '④ 核心指标体系（推演还原 · 非真实数据）' : '④ 核心指标体系';
  const disc = note ? `<div class="disclaimer">⚠️ ${note}</div>` : '';
  const cls = note ? 'tbl inferred' : 'tbl';
  return sec(title, `${disc}<table class="${cls}"><thead><tr><th>环节</th><th>北极星指标</th><th>过程指标</th><th>异常信号</th></tr></thead><tbody>${rows}</tbody></table>`);
}

function methodologyHtml(arr) {
  if (!isArr(arr)) return '';
  return sec('⑥ 可复用方法论', arr.map((m) => m ? `<div class="method"><b>${m.name || ''}</b>：${m.desc || ''}</div>` : '').join(''));
}

function researchMethodHtml(rm) {
  if (!rm) return '';
  let b = '';
  if (isArr(rm.sources)) b += `<p><b>数据来源：</b>${rm.sources.join('、')}</p>`;
  if (isArr(rm.methods)) b += `<p><b>分析方法：</b>${rm.methods.join('、')}</p>`;
  if (rm.limitations) b += `<p><b>局限性：</b>${rm.limitations}</p>`;
  if (!b) return '';
  return `<div class="research-method"><h4>📌 研究方法说明</h4>${b}</div>`;
}

function reusableMethodologyHtml(arr) {
  if (!isArr(arr)) return '';
  const cards = arr.map((m) => {
    if (!m) return '';
    let inner = `<div class="rm-name">${m.name || ''}</div>`;
    if (m.scenario) inner += `<p><b>适用场景：</b>${m.scenario}</p>`;
    if (isArr(m.logic)) inner += `<p><b>核心逻辑：</b>${m.logic.join(' × ')}</p>`;
    if (isArr(m.transferCases)) inner += `<p><b>可迁移案例：</b>${m.transferCases.join('、')}</p>`;
    return `<div class="reuse-card">${inner}</div>`;
  }).join('');
  return cards.trim() ? `<div class="reuse-method"><h4>🔁 可复用方法论</h4>${cards}</div>` : '';
}

// 复盘校准：方法论预期 vs 案例公开实际表现 vs 认知迭代（诚信：全部公开信息口径，非操盘数据）
function retrospectiveHtml(r) {
  if (!r) return '';
  let b = '';
  if (r.note) b += `<div class="disclaimer">⚠️ ${r.note}</div>`;
  if (r.hypothesis) b += `<p class="retro-hyp">${r.hypothesis}</p>`;
  if (isArr(r.diff)) b += `<table class="tbl retro-difftbl"><thead><tr><th>维度</th><th>方法论预期</th><th>现实校准（公开信息）</th></tr></thead><tbody>${r.diff.map((d) => d ? `<tr><td>${d.dim || ''}</td><td>${d.expected || ''}</td><td>${d.actual || ''}</td></tr>` : '').join('')}</tbody></table>`;
  if (r.iteration) b += `<div class="retro-iter">🔁 ${r.iteration}</div>`;
  return sec('🔬 复盘校准 · 预期 vs 现实 vs 认知迭代', b);
}

function teardownHtml(c) {
  return [
    sec('① 项目简介', para(c.intro)),
    researchMethodHtml(c.researchMethod),
    flywheelHtml(c.flywheel),
    mechanismHtml(c.mechanism),
    indicatorsHtml(c.indicators, c.indicatorsNote),
    sec('⑤ 竞争策略', para(c.competition)),
    methodologyHtml(c.methodology),
    sec('⑦ 优化建议', listHtml(c.suggestions, true)),
    c.insight ? `<div class="insight">💡 我的视角：${c.insight}</div>` : '',
    reusableMethodologyHtml(c.reusableMethodology),
    retrospectiveHtml(c.retrospective),
  ].join('');
}

function renderCases() {
  const host = $('case-list'); if (!host) return;
  if (!isArr(CASES)) { host.innerHTML = '<p class="lead">暂无案例。</p>'; return; }
  host.innerHTML = CASES.map((raw, i) => {
    const c = raw || {};
    const done = teardownHtml(c).trim().length > 0;
    const tags = isArr(c.metrics) ? c.metrics.slice(0, 4).map((m) => `<span>${m}</span>`).join('') : '';
    return `
      <div class="case-card ${done ? '' : 'soon'}" onclick="openCaseById('${c.id || i}')">
        <div class="top"><h3>${c.title || '未命名案例'}</h3><span class="tag">${c.tag || ''}</span></div>
        <p class="one">${c.oneliner || (done ? '' : '（待拆解）')}</p>
        <div class="metrics-line">${tags}</div>
        <span class="case-open-hint">点击查看完整拆解 →</span>
      </div>`;
  }).join('');
}

function toggleCase(i) {
  const el = $('td-' + i);
  if (el && el.innerHTML.trim()) el.classList.toggle('open');
}

// 点案例卡 / 方法池「来源案例」→ 弹窗显示该案例的完整拆解
function openCaseById(id) {
  const c = isArr(CASES) ? CASES.find((x) => x && x.id === id) : null;
  if (!c) return;
  if (typeof trackEvent === 'function') trackEvent('view_case', { id: id }); // 埋点：案例互动
  const body = $('case-modal-body');
  if (body) {
    const srcTag = isArr(c.sources) ? `<div class="source-tag">🔗 数据来源：${c.sources.join(' / ')}</div>` : '';
    body.innerHTML = `<h2>${c.title || ''}</h2>${srcTag}<div class="teardown open">${teardownHtml(c)}</div>`;
  }
  openModal('case-modal');
}

// 飞轮第四步「校准」：把各案例的「复盘校准」单独汇总成合集（只取 retrospective，不展开完整八步拆解）
function openRetroCollection() {
  if (typeof trackEvent === 'function') trackEvent('view_retro'); // 埋点：复盘合集（飞轮第4步）
  const body = $('retro-collection-body');
  if (body) {
    const html = (isArr(CASES) ? CASES : []).map((c) => {
      if (!c || !c.retrospective) return '';
      return `<div class="retro-case"><h3 class="retro-case-title">${c.title || ''}</h3>${retrospectiveHtml(c.retrospective)}</div>`;
    }).join('');
    body.innerHTML = html || '<p class="lead">暂无复盘。</p>';
  }
  openModal('retro-collection-modal');
}

// —— 计算器 ——
function calcLtv() {
  if (typeof trackEvent === 'function') trackEvent('use_calc', { calc: 'ltv' }); // 埋点：计算器
  const ltv = num('arpu') * (num('margin') / 100) * num('life');
  const cac = num('cac');
  const ratio = cac ? ltv / cac : 0;
  let read;
  if (ratio >= 3) read = '<span class="good">健康 ✅ 可加大获客投放</span>';
  else if (ratio >= 1) read = '<span class="caution">警戒 ⚠️ 控制 CAC，优先提升留存</span>';
  else read = '<span class="bad">危险 🔴 获客成本倒挂，停止规模化投放</span>';
  const out = $('ltv-out');
  if (out) out.innerHTML = `LTV ≈ ${ltv.toFixed(0)} 元\nLTV / CAC = ${ratio.toFixed(2)}\n${read}`;
}

function calcFunnel() {
  if (typeof trackEvent === 'function') trackEvent('use_calc', { calc: 'funnel' }); // 埋点：计算器
  const exp = num('f1'), clk = num('f2'), cvt = num('f3'), rep = num('f4');
  const fmt = (x, y) => (y ? (x / y * 100).toFixed(1) + '%' : '—');
  const cvr = clk ? (cvt / clk * 100) : 0;
  let read;
  if (cvr < 10) read = '<span class="caution">⚠️ 转化率偏低，建议排查落地页或详情页体验断点</span>';
  else if (cvr <= 30) read = '<span class="good">✅ 转化率正常</span>';
  else read = '<span class="good">🚀 转化率优秀</span>';
  const out = $('funnel-out');
  if (out) out.innerHTML = `点击率 ${fmt(clk, exp)}　转化率 ${fmt(cvt, clk)}　复购率 ${fmt(rep, cvt)}\n${read}`;
}

function calcRoi() {
  if (typeof trackEvent === 'function') trackEvent('use_calc', { calc: 'roi' }); // 埋点：计算器
  const rev = num('rev'), cost = num('cost');
  const roi = cost ? (rev - cost) / cost : 0;
  let read;
  if (roi < 0) read = '<span class="bad">🔴 活动亏损，需复盘定价或成本结构</span>';
  else if (roi <= 1) read = '<span class="caution">⚠️ 盈亏平衡附近，评估长期价值再决策</span>';
  else if (roi <= 3) read = '<span class="good">✅ 活动盈利</span>';
  else read = '<span class="good">🚀 高 ROI，建议复盘可复制要素并扩大规模</span>';
  const out = $('roi-out');
  if (out) out.innerHTML = `ROI = ${roi.toFixed(2)}\n${read}`;
}

// —— 通用弹窗（计算器 / 七步拆解框架等，按 id 开关）——
function openModal(id) {
  // 埋点：工具弹窗使用（案例/复盘弹窗已在各自函数单独埋，这里只记工具类）
  if (typeof trackEvent === 'function' && (id === 'metrics-modal' || id === 'framework-modal')) {
    trackEvent('use_tool', { tool: id });
  }
  const m = $(id); if (m && m.classList) m.classList.add('open');
}
function closeModal(id) { const m = $(id); if (m && m.classList) m.classList.remove('open'); }
function modalBgClose(e) { if (e && e.target && e.target.classList && e.target.classList.contains('modal-overlay') && e.target.id) closeModal(e.target.id); }
if (typeof document !== 'undefined' && document.addEventListener) {
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    const open = document.querySelectorAll('.modal-overlay.open');
    if (open && open.forEach) open.forEach(function (m) { m.classList.remove('open'); });
  });
}

// —— 启动（单区块出错只记录，不白屏）——
function safe(fn, label) { try { fn(); } catch (e) { if (typeof console !== 'undefined') console.error('[render]', label, e); } }
safe(renderMetrics, 'metrics');
safe(renderFramework, 'framework');
safe(renderCases, 'cases');
