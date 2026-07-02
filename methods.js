// methods.js —— 运营方法池：卡片渲染 + 分类筛选 + 前端智能匹配（纯JS，不调API）。方法池为主页内主区块，无独立路由。
// 数据来自 methodPool.js 的 METHOD_POOL。复用 app.js 的 $ / isArr。防御性渲染：字段缺失整段跳过，绝不白屏。

const POOL = (typeof METHOD_POOL !== 'undefined' && METHOD_POOL) ? METHOD_POOL : { methods: [] };
const METHODS = Array.isArray(POOL.methods) ? POOL.methods : [];

const CAT_CLASS = { '内容运营': 'c-content', '增长运营': 'c-growth', '用户运营': 'c-user', '活动运营': 'c-act', '用户留存': 'c-retain' };

// 分类同义词：让 category 维度能被自然语言命中
const CAT_SYN = {
  '内容运营': ['内容', 'ugc', '创作', '种草', '笔记', '视频', '二创', '版权'],
  '增长运营': ['拉新', '获客', '增长', '裂变', '破圈', '分享', '新客', '低成本'],
  '用户运营': ['分层', '社群', '会员', '情感', '情绪', '身份', '品牌', '圈层'],
  '活动运营': ['活动', '节日', '节点', '大促', '春节', '集卡', '营销'],
  '用户留存': ['留存', '复购', '回购', '粘性', '活跃', '上瘾', '收集'],
};
// 阶段提示词：注入匹配文本，让「当前阶段」下拉真正参与打分（不新增打分维度）
const STAGE_HINT = { cold: '冷启动 种子用户', growth: '增长 裂变', mature: '复购 留存' };
const STAGE_LABEL = { cold: '冷启动', growth: '增长期', mature: '成熟期' };
const STOP = new Set(['产品', '用户', '平台', '场景', '类型', '应用', '服务', '项目', '我们', '想要', '希望', '目标', '运营', '功能', '需求', '一个', '做个', 'app', '的产品']);

const SPLIT_RE = /[\s,，。、;；:：!！?？\/·\-—_()（）|]+/g;
function splitTokens(raw) {
  return raw.split(SPLIT_RE).map(t => t.trim()).filter(t => t.length >= 2 && !STOP.has(t));
}
function buildKeys(raw) {
  const keys = new Set(splitTokens(raw));
  const flat = raw.replace(SPLIT_RE, '');
  for (let i = 0; i < flat.length - 1; i++) { const g = flat.slice(i, i + 2); if (!STOP.has(g)) keys.add(g); }
  return [...keys];
}

// ===== 第三步：matchMethods（纯JS，三层）=====
function matchMethods(input, pool) {
  const product = (input && input.product || '').toString();
  const goal = (input && input.goal || '').toString();
  const stage = (input && input.stage) || 'growth';
  const userRaw = (product + ' ' + goal).toLowerCase();             // 用户原词（硬过滤只用它）
  const sRaw = (userRaw + ' ' + (STAGE_HINT[stage] || '')).toLowerCase(); // 含阶段提示，用于打分
  const tokens = splitTokens(userRaw);
  const keys = buildKeys(sRaw);
  const methods = Array.isArray(pool && pool.methods) ? pool.methods : [];

  const scored = methods.map(m => {
    const tags = isArr(m.tags) ? m.tags : [];
    const triggers = (m.scenario && isArr(m.scenario.trigger)) ? m.scenario.trigger : [];
    const notSuit = (m.scenario && m.scenario.notSuitableFor || '').toLowerCase();
    const cat = m.category || '';

    // 第一层：硬过滤——用户词命中 notSuitableFor 则归零；但该词若是方法自身正向关键词(tag/名称/核心逻辑)则豁免
    const posText = ((m.name || '') + ' ' + tags.join(' ') + ' ' + (m.coreLogic || '')).toLowerCase();
    if (notSuit && tokens.some(t => notSuit.includes(t) && !posText.includes(t)))
      return { method: m, score: 0, excluded: true, hitTags: [], trigHits: 0, catHit: false };

    // 第二层：打分（满分100；tags 40 / trigger 40 / category 20；sourceCount 加成）
    // tag 分强弱：用户原文含完整 tag = 强命中(20)，仅 token/二元组部分重合 = 弱(8)，封顶 40
    let strong = 0, weak = 0; const hitTags = [];
    tags.forEach(tag => {
      const k = tag.toLowerCase();
      if (sRaw.includes(k)) { strong++; hitTags.push(tag); }
      else if (keys.some(x => x.includes(k) || k.includes(x))) { weak++; hitTags.push(tag); }
    });
    const tagScore = Math.min(40, strong * 20 + weak * 8);
    // trigger：统计被命中的「不同关键词」数（而非句子数，避免长句堆砌虚高），封顶 40
    const trigText = triggers.join(' ').toLowerCase();
    const trigHits = keys.filter(x => x.length >= 2 && trigText.includes(x)).length;
    const catHit = sRaw.includes(cat.toLowerCase()) || (CAT_SYN[cat] || []).some(k => sRaw.includes(k));
    const mult = 1 + Math.max(0, ((m.meta && m.meta.sourceCount) || 1) - 1) * 0.1;
    const score = Math.min(100, Math.round((tagScore + 40 * Math.min(1, trigHits / 3) + (catHit ? 20 : 0)) * mult));
    return { method: m, score, excluded: false, hitTags, trigHits, catHit };
  });

  // 第三层：best + combination（Top1+Top2 steps 合并去重）
  const ranked = scored.filter(r => !r.excluded && r.score > 0)
    .sort((a, b) => b.score - a.score || (b.hitTags.length + b.trigHits) - (a.hitTags.length + a.trigHits));
  const best = ranked[0] || null;
  let combination = null;
  if (ranked.length >= 2) {
    const a = ranked[0].method, b = ranked[1].method;
    combination = { a: ranked[0], b: ranked[1], steps: mergeSteps(a.steps, b.steps), sources: mergeSources([a, b]), why: comboWhy(a, b) };
  }
  return { ranked, best, combination, excludedCount: scored.filter(r => r.excluded).length };
}

function mergeSteps(a, b) {
  const out = [], seen = [];
  const norm = s => (s || '').replace(/[\s：:，,。.、（）()]/g, '');
  (isArr(a) ? a : []).concat(isArr(b) ? b : []).forEach(s => {
    if (!s) return;
    const k = norm(s).slice(0, 8);
    if (k && seen.some(x => x.slice(0, 6) === k.slice(0, 6))) return;
    seen.push(k); out.push(s);
  });
  return out;
}
function mergeSources(ms) {
  const out = [], seen = {};
  ms.forEach(m => (isArr(m.sourceCases) ? m.sourceCases : []).forEach(s => { if (s && s.caseId && !seen[s.caseId]) { seen[s.caseId] = 1; out.push(s); } }));
  return out;
}
function comboWhy(a, b) {
  const acq = c => ['增长运营', '内容运营', '活动运营'].indexOf(c) >= 0;
  const ret = c => ['用户留存', '用户运营'].indexOf(c) >= 0;
  if ((acq(a.category) && ret(b.category)) || (ret(a.category) && acq(b.category)))
    return '一个偏「拉新/触达」、一个偏「留存/沉淀」，组合成『钩子 + 承接』的完整闭环——只拉不留，流量来了即走。';
  if (a.category === b.category) return '两者同属' + a.category + '，叠加可在同一目标上形成多层打法、互相补强。';
  return '「' + a.name + '」与「' + b.name + '」从不同维度切入你的目标，组合覆盖更完整的增长链路。';
}

// ===== 渲染：badge / 卡片列表 =====
function renderPoolBadge() {
  const host = $('pool-badge'); if (!host) return;
  const cases = new Set();
  METHODS.forEach(m => (isArr(m.sourceCases) ? m.sourceCases : []).forEach(s => s && s.caseId && cases.add(s.caseId)));
  host.innerHTML = '已收录 <b>' + METHODS.length + '</b> 个方法论 · 来自 <b>' + cases.size + '</b> 个案例';
}
function srcLinks(sources) {
  if (!isArr(sources)) return '';
  return sources.map(s => s && s.caseId ? '<a class="src-link" href="#case-' + s.caseId + '" onclick="event.stopPropagation(); openCaseById(\'' + s.caseId + '\'); return false;">' + (s.caseName || s.caseId) + ' ↗</a>' : '').join('');
}
function methodDetail(m) {
  let b = '';
  if (isArr(m.steps)) b += '<div class="mc-sec"><h5>实操步骤</h5><ol>' + m.steps.map(s => '<li>' + s + '</li>').join('') + '</ol></div>';
  const km = m.keyMetrics || {};
  if (km.northStar || isArr(km.process) || isArr(km.warning)) {
    let k = '';
    if (km.northStar) k += '<p><b>北极星：</b><span class="ns">' + km.northStar + '</span></p>';
    if (isArr(km.process)) k += '<p><b>过程指标：</b>' + km.process.join('、') + '</p>';
    if (isArr(km.warning)) k += '<p><b>异常信号：</b><span class="warn-txt">' + km.warning.join('；') + '</span></p>';
    b += '<div class="mc-sec"><h5>关键指标</h5>' + k + '</div>';
  }
  if (m.scenario && m.scenario.bestFit) b += '<div class="mc-sec"><h5>最适合场景</h5><p>' + m.scenario.bestFit + '</p></div>';
  if (isArr(m.reusableSnippets)) b += '<div class="mc-sec"><h5>可复用片段</h5>' + m.reusableSnippets.map(s => s ? '<div class="snippet"><b>' + (s.snippetName || '') + '</b>' + (s.description || '') + '</div>' : '').join('') + '</div>';
  if (isArr(m.tags)) b += '<div class="mc-sec"><h5>标签</h5><div class="mc-tags">' + m.tags.map(t => '<span>#' + t + '</span>').join('') + '</div></div>';
  return b;
}
// 分类筛选：随方法增多，点标签只看该类，不必滚动整页
let activeCat = 'all';
let methodsCollapsed = true; // 方法列表默认收起，点「全部」展开（简约，避免一进来就是信息墙）
function renderCategoryFilter() {
  const host = $('method-filter'); if (!host) return;
  const counts = {};
  METHODS.forEach(m => { if (m && m.category) counts[m.category] = (counts[m.category] || 0) + 1; });
  const cats = (isArr(POOL.categories) ? POOL.categories : Object.keys(counts)).filter(c => counts[c]);
  const on = (key) => !methodsCollapsed && activeCat === key;
  const chip = (key, label, n) => '<button class="filter-chip ' + (CAT_CLASS[key] || '') + (on(key) ? ' active' : '') + '" onclick="setMethodFilter(\'' + key + '\')">' + label + ' <i>' + n + '</i></button>';
  const allLabel = (!methodsCollapsed && activeCat === 'all') ? '全部 ▲' : '全部';
  host.innerHTML = '<span class="filter-label">🗂 按分类筛选</span>' + chip('all', allLabel, METHODS.length) + cats.map(c => chip(c, c, counts[c])).join('');
}
// 「全部」= 展开全部 / 已展开则收起；点某个分类 = 展开该类
function setMethodFilter(cat) {
  if (cat === 'all') {
    if (!methodsCollapsed && activeCat === 'all') methodsCollapsed = true;
    else { activeCat = 'all'; methodsCollapsed = false; }
  } else { activeCat = cat; methodsCollapsed = false; }
  renderCategoryFilter(); renderMethodList();
}

function renderMethodList() {
  const host = $('method-list'); if (!host) return;
  if (methodsCollapsed) { host.innerHTML = '<p class="lead method-collapsed-hint">📂 已收起 ' + METHODS.length + ' 个方法 —— 点上方「全部」展开，或点某个分类只看该类。</p>'; return; }
  const list = isArr(METHODS) ? METHODS.filter(m => m && (activeCat === 'all' || m.category === activeCat)) : [];
  if (!list.length) { host.innerHTML = '<p class="lead">该分类下暂无方法。</p>'; return; }
  host.innerHTML = list.map(m => {
    const mid = m.id || 'm';
    return '<div class="method-card" id="method-' + mid + '" onclick="toggleMethod(\'' + mid + '\')">' +
      '<div class="mc-top"><h4>' + (m.name || '未命名方法') + '</h4><span class="cat-badge ' + (CAT_CLASS[m.category] || '') + '">' + (m.category || '') + '</span></div>' +
      (m.coreLogic ? '<div class="core-logic">' + m.coreLogic + '</div>' : '') +
      (isArr(m.sourceCases) ? '<div class="mc-src">来源案例：' + srcLinks(m.sourceCases) + '</div>' : '') +
      '<div class="mc-detail" id="mc-' + mid + '">' + methodDetail(m) + '</div></div>';
  }).join('');
}
function toggleMethod(id) {
  const el = $('mc-' + id);
  if (el && el.innerHTML.trim()) {
    el.classList.toggle('open');
    // 埋点：方法卡展开（只记展开，不记收起）
    if (el.classList.contains('open') && typeof trackEvent === 'function') trackEvent('view_method', { id: id });
  }
}

// ===== 渲染：匹配结果 =====
function dotsFor(score) { const n = Math.max(1, Math.round(score / 100 * 5)); return '●'.repeat(n) + '○'.repeat(5 - n); }
function resultCard(r) {
  const m = r.method, sig = [];
  r.hitTags.slice(0, 5).forEach(t => sig.push('#' + t));
  if (r.trigHits) sig.push('触发条件×' + r.trigHits);
  if (r.catHit) sig.push(m.category);
  return '<div class="match-card">' +
    '<div class="mc-top"><h4>' + m.name + '</h4><span class="score-dots" title="匹配度 ' + r.score + '/100">' + dotsFor(r.score) + ' <b>' + r.score + '</b></span></div>' +
    '<span class="cat-badge ' + (CAT_CLASS[m.category] || '') + '">' + (m.category || '') + '</span>' +
    (m.coreLogic ? '<div class="core-logic">' + m.coreLogic + '</div>' : '') +
    (sig.length ? '<div class="match-reasons">命中：' + sig.map(x => '<span>' + x + '</span>').join('') + '</div>' : '') +
    (m.keyMetrics && m.keyMetrics.northStar ? '<p class="mc-ns"><b>北极星：</b><span class="ns">' + m.keyMetrics.northStar + '</span></p>' : '') +
    (isArr(m.steps) ? '<div class="mc-sec"><h5>执行步骤</h5><ol>' + m.steps.map(s => '<li>' + s + '</li>').join('') + '</ol></div>' : '') +
    (isArr(m.sourceCases) ? '<div class="mc-src">参考案例：' + srcLinks(m.sourceCases) + '</div>' : '') +
    '</div>';
}
// runMatch 已移除：方法池不再设独立匹配器（已合并进诊断台）。matchMethods 仍由 diagnostics.js 调用，
// 用于诊断台的 RAG 候选筛选 + AI 不可用时的离线降级（renderDegraded 仍复用 resultCard/srcLinks/dotsFor）。

// ===== 启动（单区块出错只记录，不白屏）=====
function safeM(fn, label) { try { fn(); } catch (e) { if (typeof console !== 'undefined') console.error('[methods]', label, e); } }
safeM(renderPoolBadge, 'badge');
safeM(renderCategoryFilter, 'filter');
safeM(renderMethodList, 'list');
