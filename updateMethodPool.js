// updateMethodPool.js —— 独立维护工具（非页面运行时，index.html 不加载它）。
// 用途：新增案例后【手动】调用，把 newCase.reusableMethodology 并入 methodPool；不自动触发。
// 自包含：不依赖 app.js / methods.js，jsc / node / 浏览器控制台均可运行。
// 维护流程：updateMethodPool(newCase, pool) -> 新 pool 对象 -> 写回 methodPool.json -> 跑 build_pool.py 重新生成 methodPool.js。
//
// 注意：本工具只能读到 reusableMethodology（name/scenario/logic/transferCases）。
// 新建单元时 category 为关键词猜测、keyMetrics/notSuitableFor 等留占位，meta.confidence='medium' 标记待人工补全。

(function (root) {
  'use strict';

  // —— 中文友好的名称相似度：去括注/标点后取字符二元组，Dice 系数（0~1）——
  function nameSimilarity(a, b) {
    const norm = s => (s == null ? '' : String(s)).toLowerCase()
      .replace(/（[^）]*）|\([^)]*\)/g, '')                 // 去括注，如「（利益钩子型）」
      .replace(/[\s·、,，。.\-—_/【】\[\]「」“”"']/g, '');
    const na = norm(a), nb = norm(b);
    if (!na || !nb) return 0;
    if (na === nb) return 1;
    const grams = s => { const m = new Set(); for (let i = 0; i < s.length - 1; i++) m.add(s.slice(i, i + 2)); return m; };
    const A = grams(na), B = grams(nb);
    if (!A.size || !B.size) return 0;
    let inter = 0; A.forEach(g => { if (B.has(g)) inter++; });
    return (2 * inter) / (A.size + B.size);
  }

  function uniq(arr) { const o = [], seen = {}; (arr || []).forEach(x => { if (x && !seen[x]) { seen[x] = 1; o.push(x); } }); return o; }

  // 关键词→分类的轻量猜测（仅在新建单元时用，结果限定在五大类）
  const CAT_GUESS = [
    ['内容运营', ['内容', 'ugc', '创作', '种草', '二创', '版权', '叙事', '笔记']],
    ['活动运营', ['节日', '活动', '仪式', '集卡', '节点', '大促', '裂变社交']],
    ['用户留存', ['复购', '留存', '盲盒', '收集', '上瘾', '粘性']],
    ['用户运营', ['情绪', '情感', '身份', '社群', '分层', '圈层', '陪伴']],
    ['增长运营', ['裂变', '拉新', '获客', '增长', '破圈', '分享', '货币', '结构']],
  ];
  function guessCategory(text) {
    const t = (text || '').toLowerCase();
    for (let i = 0; i < CAT_GUESS.length; i++) if (CAT_GUESS[i][1].some(k => t.includes(k))) return CAT_GUESS[i][0];
    return '增长运营'; // 兜底：保证 category 始终落在五大类内（待人工复核）
  }

  // 由 reusableMethodology 条目派生一个完整方法单元（能推则推，其余占位 + confidence:medium 待补全）
  function buildUnit(rm, newCase, id, today) {
    const logic = Array.isArray(rm.logic) ? rm.logic : [];
    const text = (rm.name || '') + ' ' + (rm.scenario || '') + ' ' + logic.join(' ');
    return {
      id: id,
      name: rm.name || '未命名方法',
      category: guessCategory(text),
      tags: uniq(logic).slice(0, 8),
      scenario: {
        bestFit: rm.scenario || '',
        trigger: logic.slice(),                       // 占位：暂用核心逻辑词作初始触发条件，待人工细化
        notSuitableFor: '（待人工补充）',
      },
      coreLogic: logic.join(' × '),
      steps: logic.slice(),                           // 占位：暂用核心逻辑词作初始步骤，待人工细化
      keyMetrics: { northStar: '（待人工补充）', process: [], warning: [] },
      sourceCases: [{ caseId: newCase.id || '', caseName: newCase.title || '', contribution: '贡献方法「' + (rm.name || '') + '」' }],
      transferCases: Array.isArray(rm.transferCases) ? rm.transferCases.slice() : [],
      reusableSnippets: [],
      meta: { addedDate: today, sourceCount: 1, confidence: 'medium' },
    };
  }

  // 主函数：返回更新后的 pool（深拷贝，不改入参）；并把本次 merge/create 报告挂在 updateMethodPool.lastReport
  function updateMethodPool(newCase, methodPool, opts) {
    opts = opts || {};
    const threshold = typeof opts.threshold === 'number' ? opts.threshold : 0.7;
    const today = opts.today || (typeof Date !== 'undefined' ? new Date().toISOString().slice(0, 10) : '');
    const pool = JSON.parse(JSON.stringify(methodPool || { methods: [] }));
    if (!Array.isArray(pool.methods)) pool.methods = [];
    const rms = (newCase && Array.isArray(newCase.reusableMethodology)) ? newCase.reusableMethodology : [];
    const report = { merged: [], created: [] };
    let seq = 1;

    rms.forEach(rm => {
      if (!rm || !rm.name) return;
      // 与现有每个方法做名称相似度对比，取最高
      let best = null, bestSim = 0;
      pool.methods.forEach(m => { const s = nameSimilarity(rm.name, m.name); if (s > bestSim) { bestSim = s; best = m; } });

      if (best && bestSim > threshold) {
        // 相似度 > 阈值：并入 sourceCases、更新 sourceCount（按 caseId 去重）
        best.sourceCases = Array.isArray(best.sourceCases) ? best.sourceCases : [];
        if (!best.sourceCases.some(s => s && s.caseId === (newCase.id || ''))) {
          best.sourceCases.push({ caseId: newCase.id || '', caseName: newCase.title || '', contribution: '亦印证方法「' + rm.name + '」' });
        }
        best.transferCases = uniq((best.transferCases || []).concat(rm.transferCases || []));
        best.meta = best.meta || {};
        best.meta.sourceCount = best.sourceCases.length;
        best.meta.confidence = best.meta.sourceCount >= 2 ? 'high' : (best.meta.confidence || 'medium');
        report.merged.push({ newMethod: rm.name, into: best.name, similarity: Math.round(bestSim * 100) / 100 });
      } else {
        // 相似度 ≤ 阈值：创建新单元并追加（id 用案例 id 派生、保证英文唯一可追溯）
        let id = (newCase.id || 'case') + '-m' + (seq++);
        while (pool.methods.some(m => m.id === id)) id = (newCase.id || 'case') + '-m' + (seq++);
        const unit = buildUnit(rm, newCase, id, today);
        pool.methods.push(unit);
        report.created.push({ newMethod: rm.name, id: unit.id, category: unit.category, similarity: Math.round(bestSim * 100) / 100 });
      }
    });

    // 更新顶层统计
    pool.totalMethods = pool.methods.length;
    const caseIds = {}; pool.methods.forEach(m => (m.sourceCases || []).forEach(s => { if (s && s.caseId) caseIds[s.caseId] = 1; }));
    pool.sourceCaseCount = Object.keys(caseIds).length;
    if (today) pool.generatedAt = today;

    updateMethodPool.lastReport = report;
    if (typeof console !== 'undefined' && console.log)
      console.log('[updateMethodPool] merged=' + report.merged.length + ' created=' + report.created.length + ' | ' + JSON.stringify(report));
    return pool;
  }

  const api = { updateMethodPool: updateMethodPool, nameSimilarity: nameSimilarity };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.updateMethodPool = updateMethodPool;
  root.nameSimilarity = nameSimilarity;
})(typeof globalThis !== 'undefined' ? globalThis : this);
