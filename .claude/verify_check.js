// verify_check.js —— 终检断言：案例/方法渲染数与数据对齐 + 渲染期零报错。必须最后加载。
// 用法：jsc .claude/skills/teardown-case/verify_stub.js cases.js methodPool.js app.js methods.js \
//           .claude/skills/teardown-case/verify_check.js
(function () {
  'use strict';
  function log(s) { if (typeof console !== 'undefined' && console.log) console.log(s); else if (typeof print === 'function') print(s); }
  var S = (typeof STUB !== 'undefined') ? STUB : null;
  if (!S) { log('❌ STUB 未定义（确认 verify_stub.js 最先加载）'); if (typeof process !== 'undefined' && process.exit) process.exit(1); return; }

  function html(id) { return (S.byId[id] && S.byId[id]._html) ? S.byId[id]._html : ''; }
  function count(id, re) { var m = html(id).match(re); return m ? m.length : 0; }

  var nCase = (typeof CASES !== 'undefined' && CASES) ? CASES.length : 0;
  var nMethod = (typeof METHOD_POOL !== 'undefined' && METHOD_POOL && METHOD_POOL.methods) ? METHOD_POOL.methods.length : 0;

  var renderedCases = count('case-list', /class="case-card/g);     // app.js renderCases
  if (typeof setMethodFilter === 'function') { try { setMethodFilter('all'); } catch (e) {} } // 方法池默认收起，数之前先展开全部
  var renderedMethods = count('method-list', /class="method-card"/g); // methods.js renderMethodList
  var badge = html('pool-badge');

  var fails = [];
  if (renderedCases !== nCase) fails.push('案例渲染数 ' + renderedCases + ' ≠ CASES ' + nCase);
  if (renderedMethods !== nMethod) fails.push('方法渲染数 ' + renderedMethods + ' ≠ METHOD_POOL ' + nMethod);
  if (!badge) fails.push('pool-badge 未渲染');
  if (S.renderErrors.length) fails.push('渲染期报错 ' + S.renderErrors.length + ' 条：' + S.renderErrors.join(' | '));

  log('—— verify_check 终检 ——');
  log('案例 ' + renderedCases + '/' + nCase + ' · 方法 ' + renderedMethods + '/' + nMethod + ' · 渲染报错 ' + S.renderErrors.length);
  if (fails.length === 0) log('✅ RENDER OK');
  else { fails.forEach(function (f) { log('  ❌ ' + f); }); log('❌ RENDER FAILED'); }
  if (typeof process !== 'undefined' && process.exit) process.exit(fails.length ? 1 : 0);
})();
