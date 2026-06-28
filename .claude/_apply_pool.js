// _apply_pool.js —— 把新案例并入方法池，只向 stdout 打印新 pool 的 JSON（供重定向写回 methodPool.json）。
// 新案例 = CANDIDATE_CASE（若定义）否则 CASES 末尾元素。日期用系统时钟（updateMethodPool 默认 new Date）。
//
// 用法：
//   jsc cases.js methodPool.js updateMethodPool.js .claude/skills/teardown-case/_apply_pool.js > methodPool.json.tmp
// 然后校验 tmp 是合法 JSON 再 mv 覆盖 methodPool.json，最后跑 build_pool.py。
(function () {
  'use strict';
  var nc = (typeof CANDIDATE_CASE !== 'undefined' && CANDIDATE_CASE) ? CANDIDATE_CASE
    : (typeof CASES !== 'undefined' && CASES && CASES.length ? CASES[CASES.length - 1] : null);
  if (!nc) throw new Error('_apply_pool：找不到新案例（需 CANDIDATE_CASE 或 cases.js 的 CASES 末尾元素）');
  if (typeof METHOD_POOL === 'undefined' || !METHOD_POOL) throw new Error('_apply_pool：METHOD_POOL 未加载（确认先加载 methodPool.js）');
  if (typeof updateMethodPool !== 'function') throw new Error('_apply_pool：updateMethodPool 未加载（确认先加载 updateMethodPool.js）');

  // 抑制 updateMethodPool 的 console.log，保证 stdout 是纯 JSON
  var hasConsole = (typeof console !== 'undefined' && console.log);
  var _log = hasConsole ? console.log : null;
  if (_log) console.log = function () {};
  var newPool = updateMethodPool(nc, METHOD_POOL); // 不改入参，返回深拷贝新对象
  if (_log) console.log = _log;

  var out = JSON.stringify(newPool, null, 2);
  if (typeof print === 'function') print(out);                              // jsc
  else if (typeof process !== 'undefined' && process.stdout) process.stdout.write(out + '\n'); // node
  else if (_log) _log(out);
})();
