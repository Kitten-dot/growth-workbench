// verify_stub.js —— 极简 DOM 桩，供 jsc 实跑 app.js / methods.js 的渲染逻辑。必须最先加载。
// 只实现 app.js / methods.js 加载期真正用到的 API：getElementById().innerHTML、classList.toggle(force)、
// querySelector、scrollIntoView、addEventListener、querySelectorAll。捕获渲染期 console.error 但不静默。
var STUB = { byId: {}, renderErrors: [] };

function __mkEl(id) {
  var el = {
    id: id, _html: '', value: '', style: {},
    classList: {
      _s: {},
      add: function (c) { this._s[c] = 1; },
      remove: function (c) { delete this._s[c]; },
      contains: function (c) { return !!this._s[c]; },
      toggle: function (c, force) {
        if (force === undefined) { if (this._s[c]) delete this._s[c]; else this._s[c] = 1; }
        else if (force) this._s[c] = 1; else delete this._s[c];
        return !!this._s[c];
      }
    },
    querySelector: function () { return __mkEl('q'); },
    querySelectorAll: function () { return []; },
    scrollIntoView: function () {},
    appendChild: function () {}, setAttribute: function () {}, getAttribute: function () { return null; },
    addEventListener: function () {}
  };
  Object.defineProperty(el, 'innerHTML', {
    get: function () { return this._html; },
    set: function (v) { this._html = (v == null) ? '' : String(v); }
  });
  return el;
}

var document = {
  getElementById: function (id) { if (!STUB.byId[id]) STUB.byId[id] = __mkEl(id); return STUB.byId[id]; },
  querySelector: function () { return __mkEl('q'); },
  querySelectorAll: function () { return []; },          // 真数组，自带 forEach
  addEventListener: function () {},
  createElement: function (t) { return __mkEl(t); }
};

// 捕获渲染期 console.error('[render]'/'[methods]', ...)：记数但仍打印，方便定位
if (typeof console === 'undefined') { console = {}; }
var __err = console.error ? console.error.bind(console) : function () {};
console.error = function () {
  try { STUB.renderErrors.push(Array.prototype.slice.call(arguments).join(' ')); } catch (e) {}
  __err.apply(null, arguments);
};

// 暴露到全局，供后续脚本与 verify_check.js 读取
(function (g) { g.STUB = STUB; g.document = document; })(typeof globalThis !== 'undefined' ? globalThis : this);
