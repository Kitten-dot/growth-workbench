// validate_case.js —— 案例 schema + 诚信红线 + 方法池完整性 校验器（纯数据，无需 DOM）。
// 自包含：读全局 CASES / METHOD_POOL；若存在 CANDIDATE_CASE（草稿），一并校验且检查 id 不与 CASES 冲突。
//
// 预校验（草稿未落盘）：jsc cases.js _draft.js methodPool.js .claude/skills/teardown-case/validate_case.js
//                       （_draft.js 内容：var CANDIDATE_CASE = {...}）
// 终校验（已落盘）：    jsc cases.js methodPool.js .claude/skills/teardown-case/validate_case.js
//
// 退出码：node 下 errors>0 → exit 1；jsc 无退出码，看末行 ✅/❌。
(function () {
  'use strict';
  var errors = [], warns = [];
  function E(m) { errors.push(m); }
  function W(m) { warns.push(m); }

  var CATS = ['内容运营', '增长运营', '用户运营', '活动运营', '用户留存'];
  // 诚信红线：推演性文字必须带"非官方/推演"类标注（见 ARCHITECTURE.md 红线⑤）
  var HONEST = /推演|非官方|示意|估算|还原|公开信息|个人/;

  function isStr(x) { return typeof x === 'string' && x.trim().length > 0; }
  function strItem(x) { return typeof x === 'string' && x.trim().length > 0; }
  function arrOf(x, pred) { return Array.isArray(x) && x.length > 0 && x.every(pred); }
  function pair(a, b) { return function (o) { return o && isStr(o[a]) && isStr(o[b]); }; }

  var committed = (typeof CASES !== 'undefined' && Array.isArray(CASES)) ? CASES : [];
  var candidate = (typeof CANDIDATE_CASE !== 'undefined' && CANDIDATE_CASE) ? CANDIDATE_CASE : null;
  var pool = (typeof METHOD_POOL !== 'undefined' && METHOD_POOL) ? METHOD_POOL : null;

  if (!committed.length && !candidate) E('既无 CASES 也无 CANDIDATE_CASE（确认 jsc 先加载了 cases.js 或 _draft.js）');

  // —— 单案例 schema + 诚信 校验 ——
  function checkCase(c, where) {
    if (!c || typeof c !== 'object') { E(where + '：不是对象'); return; }
    if (!isStr(c.id)) E(where + '：缺 id');
    else if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(c.id)) W(where + '：id "' + c.id + '" 建议用 kebab-case 英文（如 mixue-member）');

    ['title', 'tag', 'oneliner', 'intro', 'competition', 'insight', 'indicatorsNote'].forEach(function (k) {
      if (!isStr(c[k])) E(where + '：缺/空 ' + k);
    });
    ['metrics', 'sources', 'suggestions'].forEach(function (k) {
      if (!arrOf(c[k], strItem)) E(where + '：' + k + ' 应为非空字符串数组');
    });

    // researchMethod（含诚信 limitations）
    var rm = c.researchMethod;
    if (!rm || typeof rm !== 'object') E(where + '：缺 researchMethod');
    else {
      if (!arrOf(rm.sources, strItem)) E(where + '.researchMethod.sources 应为非空字符串数组');
      if (!arrOf(rm.methods, strItem)) E(where + '.researchMethod.methods 应为非空字符串数组');
      if (!isStr(rm.limitations)) E(where + '.researchMethod.limitations 缺（诚信红线⑤必填）');
      else if (!HONEST.test(rm.limitations)) W(where + '.researchMethod.limitations 未见"推演/非官方/估算"类标注，复核诚信红线');
    }
    // indicatorsNote 诚信标注
    if (isStr(c.indicatorsNote) && !HONEST.test(c.indicatorsNote))
      W(where + '.indicatorsNote 未见"推演/非官方/示意"标注（诚信红线⑤）');

    // flywheel
    var fw = c.flywheel;
    if (!fw || typeof fw !== 'object') E(where + '：缺 flywheel');
    else {
      if (!arrOf(fw.steps, strItem)) E(where + '.flywheel.steps 应为非空字符串数组');
      if (!isStr(fw.note)) W(where + '.flywheel.note 缺');
      if (!arrOf(fw.phases, pair('name', 'desc'))) E(where + '.flywheel.phases 应为 [{name,desc}]（冷启动/破圈/沉淀）');
    }
    // mechanism
    var me = c.mechanism;
    if (!me || typeof me !== 'object') E(where + '：缺 mechanism');
    else {
      if (!isStr(me.content)) E(where + '.mechanism.content 缺');
      if (!arrOf(me.segments, pair('layer', 'incentive'))) E(where + '.mechanism.segments 应为 [{layer,incentive}]');
      if (!arrOf(me.platforms, pair('name', 'role'))) E(where + '.mechanism.platforms 应为 [{name,role}]');
      if (!arrOf(me.loop, strItem)) W(where + '.mechanism.loop 建议为非空字符串数组（反馈→运营动作）');
    }
    // indicators
    if (!arrOf(c.indicators, function (r) { return r && isStr(r.stage) && isStr(r.northstar) && isStr(r.process) && isStr(r.anomaly); }))
      E(where + '.indicators 应为 [{stage,northstar,process,anomaly}]');
    // methodology
    if (!arrOf(c.methodology, pair('name', 'desc'))) E(where + '.methodology 应为 [{name,desc}]');
    // reusableMethodology —— 方法池靠它长方法，必须非空且 logic 非空
    if (!arrOf(c.reusableMethodology, function (m) { return m && isStr(m.name) && arrOf(m.logic, strItem); }))
      E(where + '.reusableMethodology 应为非空 [{name,scenario,logic[],transferCases[]}]（方法池靠它生成方法，缺了方法池长不出新方法）');
    else c.reusableMethodology.forEach(function (m, j) {
      if (!isStr(m.scenario)) W(where + '.reusableMethodology[' + j + '].scenario 缺');
      if (!arrOf(m.transferCases, strItem)) W(where + '.reusableMethodology[' + j + '].transferCases 建议给 2 个迁移案例');
    });
  }

  // id 集合（committed）+ candidate 冲突检查
  var ids = {};
  committed.forEach(function (c, i) {
    var w = 'CASES[' + i + ']' + (c && c.id ? (' ' + c.id) : '');
    if (c && isStr(c.id)) { if (ids[c.id]) E(w + '：id 重复 "' + c.id + '"'); ids[c.id] = 1; }
    checkCase(c, w);
  });
  if (candidate) {
    checkCase(candidate, 'CANDIDATE_CASE' + (candidate.id ? (' ' + candidate.id) : ''));
    if (isStr(candidate.id) && ids[candidate.id]) E('CANDIDATE_CASE.id "' + candidate.id + '" 与现有 CASES 重复——换一个 id');
  }

  // —— 方法池完整性 ——
  if (pool) {
    var methods = Array.isArray(pool.methods) ? pool.methods : [];
    var mids = {}, poolCaseIds = {};
    methods.forEach(function (m, i) {
      var w = 'METHOD_POOL.methods[' + i + ']' + (m && m.id ? (' ' + m.id) : '');
      if (!m || typeof m !== 'object') { E(w + '：不是对象'); return; }
      if (!isStr(m.id)) E(w + '：缺 id'); else { if (mids[m.id]) E(w + '：方法 id 重复 "' + m.id + '"'); mids[m.id] = 1; }
      if (CATS.indexOf(m.category) < 0) E(w + '：category "' + m.category + '" 不在五大类' + JSON.stringify(CATS));
      (Array.isArray(m.sourceCases) ? m.sourceCases : []).forEach(function (s) {
        if (s && s.caseId) {
          poolCaseIds[s.caseId] = 1;
          if (committed.length && !ids[s.caseId]) E(w + '：sourceCases.caseId "' + s.caseId + '" 在 CASES 里找不到（来源案例链接会断）');
        }
      });
      if (m.meta && m.meta.confidence === 'medium')
        W(w + '：confidence=medium（updateMethodPool 新建的占位单元，待人工补全 category/keyMetrics/notSuitableFor）');
    });
    // 顶层统计一致性（改了 json 必须同步）
    if (typeof pool.totalMethods === 'number' && pool.totalMethods !== methods.length)
      E('METHOD_POOL.totalMethods(' + pool.totalMethods + ') ≠ methods.length(' + methods.length + ')——改了 methodPool.json 要同步该字段');
    if (typeof pool.sourceCaseCount === 'number' && pool.sourceCaseCount !== Object.keys(poolCaseIds).length)
      W('METHOD_POOL.sourceCaseCount(' + pool.sourceCaseCount + ') ≠ 实际去重案例数(' + Object.keys(poolCaseIds).length + ')');
    // 已落盘案例应至少被一个方法引用（刚加案例时若未跑 updateMethodPool 会触发）
    Object.keys(ids).forEach(function (cid) {
      if (!poolCaseIds[cid]) W('案例 "' + cid + '" 未被任何方法的 sourceCases 引用（若刚追加案例，确认已跑 updateMethodPool + build_pool.py）');
    });
  } else {
    W('未加载 METHOD_POOL（仅做案例 schema 校验，跳过方法池完整性）');
  }

  // —— 报告 ——
  function log(s) { if (typeof console !== 'undefined' && console.log) console.log(s); else if (typeof print === 'function') print(s); }
  log('—— validate_case 报告 ——');
  log('案例 ' + committed.length + (candidate ? ' (+1 草稿)' : '') + ' · 方法 ' + (pool && pool.methods ? pool.methods.length : 0));
  warns.forEach(function (w) { log('  ⚠️  ' + w); });
  errors.forEach(function (e) { log('  ❌  ' + e); });
  if (errors.length === 0) log('✅ VALIDATION PASSED' + (warns.length ? ('（含 ' + warns.length + ' 条提醒，可人工酌情处理）') : ''));
  else log('❌ VALIDATION FAILED —— ' + errors.length + ' 个错误' + (warns.length ? (' / ' + warns.length + ' 提醒') : '') + '（修正后重跑）');
  if (typeof process !== 'undefined' && process.exit) process.exit(errors.length ? 1 : 0);
})();
