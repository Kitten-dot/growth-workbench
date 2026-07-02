// ui.js —— 克制版微交互：滚动入场 fade-up。零依赖、与渲染解耦、最后加载。
// 设计约束：只观察「静态骨架」（section / 工具入口 / 首屏案例卡）；方法卡(默认收起)、
// 诊断结果(async 注入)、modal 内容(懒填) 一律不挂 observer —— 它们默认可见，杜绝「opacity:0 看不见」。
(function () {
  // jsc 桩 / SSR 守卫：无 document 或 querySelectorAll 直接退出，不抛错、不污染渲染验证。
  if (typeof document === 'undefined' || !document.querySelectorAll) return;

  // 首次加载若 URL 带锚点（如分享出去的 .../#cases），清掉 hash 并回到首页顶部，
  // 避免一打开就跳到案例库；站内导航点击不重载页面，不受影响。
  if (typeof window !== 'undefined' && window.location && window.location.hash) {
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    if (typeof window.scrollTo === 'function') window.scrollTo(0, 0);
  }

  var reduce = (typeof matchMedia === 'function') &&
    matchMedia('(prefers-reduced-motion: reduce)').matches;

  var nodes = [].slice.call(
    document.querySelectorAll('.hero-copy, .hero-art, .stat, .section-head, .loop-stage, #case-list .case-card')
  );

  // 降级：用户偏好减少动态 或 浏览器不支持 IntersectionObserver → 直接显示，零动画。
  if (reduce || typeof IntersectionObserver === 'undefined') {
    nodes.forEach(function (n) { n.classList.add('in'); });
    return;
  }

  nodes.forEach(function (n, i) {
    n.classList.add('reveal');
    n.style.transitionDelay = (Math.min(i % 6, 5) * 0.08) + 's'; // 轻微错峰 stagger
  });

  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        io.unobserve(e.target); // once：入场后不再观察，滚回不重播
      }
    });
  }, { threshold: 0.15, rootMargin: '0px 0px -10% 0px' });

  nodes.forEach(function (n) { io.observe(n); });
})();
