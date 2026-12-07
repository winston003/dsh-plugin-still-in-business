// Layer 3e (Postmortem): 破产复盘——把"为什么死"摆到桌上，全部读现有数据，不碰账本。
// =====================================================================
// 破产弹窗原本只有一句安慰（"多数公司死于没钱，而不是没点子"），而归因材料全在存档里没用上。
// 真相只在死后揭晓——UI 层对 truth / TR() 零引用，活着时无处可见。
//
// 愿6「验尸官只提问」（方向G-Agent/04）改造：复盘不给结论、不给建议——
//   - [已删] 死因结论块（causeHTML：压力测试归因陈述）→ 并入验尸官 Q1 问句；
//   - [已删] "What to take away" 教训块（lessonsHTML）→ 建议=替玩家决策，违宪；
//   - 真相块折叠为可展开的冻结证据；三问（挑 3 + 回答）由 fw-coroner.js 承担。
//
// 硬约定：
//   - 只读：不写 S、不改账本、不动存档格式；
//   - 无 idea 模型（?profile 走纯行业预设）时整体降级为一句话，不报错；
//   - 运行时状态一律放 FWX，不入档。
// =====================================================================
const FW_POSTMORTEM = (() => {
  const hasIdea = () => typeof S !== 'undefined' && S && S.idea && S.idea.truth;

  // 起点区间 vs 隐藏真相：差得最远的那几项排前面。
  function truthRows() {
    const id = S.idea, rows = [];
    AKEYS.forEach(k => {
      const A = ASSUME[k], t = id.truth[k], [lo, hi] = id.prior[k];
      if (!(hi > lo * 1.02 + 1e-6) && !A.abs) return;   // 区间退化（玩家填了确定值）就不必比
      const mid = A.log ? Math.sqrt(lo * hi) : (lo + hi) / 2;
      const off = A.log ? Math.abs(Math.log(t / mid)) : Math.abs(t - mid) / Math.max(Math.abs(mid), 1e-6);
      const outside = t < lo * .98 || t > hi * 1.02;
      rows.push({ k, A, t, lo, hi, off, outside });
    });
    return rows.sort((a, b) => b.off - a.off);
  }

  function truthHTML() {
    const rows = truthRows();
    if (!rows.length) return '<p class="note">No assumptions to compare.</p>';
    // 插值句必须是单个文本节点：句中内嵌 <b> 会把它切碎，模板键（{} 通配）经 TreeWalker 逐节点翻译时永远匹配不上。
    const line = r => `<div class="award${r.outside ? ' won' : ''}"><span class="ai">${r.A.ic}</span><div><b>${esc(r.A.n)}</b>`
      + `<br>${r.outside
        ? `You assumed ${r.A.f(r.lo)} – ${r.A.f(r.hi)}. It was ${r.A.f(r.t)} — outside your range.`
        : `You assumed ${r.A.f(r.lo)} – ${r.A.f(r.hi)}. It was ${r.A.f(r.t)}.`}</div></div>`;
    return rows.slice(0, 6).map(line).join('') + (rows.length > 6 ? `<p class="note">${rows.length - 6} more were close to what you assumed.</p>` : '');
  }

  // [已删: causeHTML 死因结论块——"为什么"归玩家，改由 fw-coroner.js 的 Q1 问句承担]

  // 人：活体市场的离场名单，按理由归类计数。
  function peopleHTML() {
    if (typeof FW_CITIZENS === 'undefined' || !FW_CITIZENS.on) return '';
    const roster = FW_CITIZENS.roster();
    if (!roster) return '';
    const left = roster.filter(c => c.state === 'left');
    if (!left.length) return '<p class="note">No named customer left. The ones who churned stayed anonymous.</p>';
    const by = {};
    left.forEach(c => { const k = c.gripe || 'generic'; (by[k] ||= []).push(c); });
    // 最小仪器读数（D2-a）：判据观测行随复盘导出，玩家截图即可回传访谈
    const ab = typeof FW_CITIZENS.abLine === 'function' ? FW_CITIZENS.abLine() : null;
    const abNote = ab ? `<p class="note">${ab}</p>` : '';
    const LABEL = { price: '💸 Price', quality: '🐛 Quality', support: '🎧 Support', rival: '⚔️ A rival', generic: '🌱 Life moved on' };
    return Object.entries(by).sort((a, b) => b[1].length - a[1].length)
      .map(([k, cs]) => `<div class="award"><span class="ai">${cs.length}</span><div><b>${LABEL[k] || k}</b><br>${cs.map(c => '@' + esc(c.name)).join(', ')}</div></div>`).join('')
      + abNote;
  }

  // [已删: lessonsHTML "What to take away" 教训块——复盘不给建议（愿6 两前置之一，owner 已点头）]

  function bodyHTML() {
    // 名字与两句各占独立元素：翻译按文本节点整句匹配（同 truthHTML 的注释）。
    const head = `<p><b>${esc(S.name)}</b></p>`
      + `<p>Ran out of cash on day ${S.day} with ${S.customers} customer${S.customers === 1 ? '' : 's'}.</p>`
      + `<p>Running out of money is the symptom. Here is what actually happened.</p>`;
    if (!hasIdea()) return head + '<p class="note">This project had no idea model, so there is nothing to compare against what you assumed.</p>';
    return head
      // 真相折叠为可展开的冻结证据（默认收起：先看问题，想核对再展开）
      + '<details class="sec"><summary>What was really true</summary>' + truthHTML() + '</details>'
      + '<div class="cat">Who left, and why</div>' + peopleHTML()
      + '<div id="cor-qs">' + coronerHTML() + '</div>';
  }

  // 验尸官三问（fw-coroner.js 缺席时整段消失，复盘退回纯证据视图）
  function coronerHTML() {
    return typeof FW_CORONER !== 'undefined' && FWX.coroner ? FW_CORONER.sectionHTML() : '';
  }

  // 同一个世界再来一次：真相由种子确定，重跑 buildIdea 得到同一批隐藏真相。
  // 玩家自己填的数值（mkt / pmin / pmax / churn）存在 idea.own 里，缺省时按当时答案重算。
  function replayF() {
    const id = S.idea, f = {
      name: S.name, founder: S.founder, pitch: S.pitch || '', problem: S.problem || '', customer: S.customer || '',
      industry: S.industry, aud: id.aud, price: id.price, ch: id.ch, profile: S.profile, seed: id.seed,
    };
    Object.entries(id.ans || {}).forEach(([k, v]) => { f['q_' + k] = v; });
    if (id.own) Object.assign(f, id.own);
    const me = S.staff.find(e => e.founder);
    if (me) f.look = { skin: me.skin, hair: me.hair, style: me.style, shirt: me.shirt, acc: me.acc };
    return f;
  }

  return {
    // 破产弹窗的正文与按钮。showHome / replay 由调用方注入，避免本模块依赖具体导航。
    build({ onMenu, onReplay } = {}) {
      if (hasIdea() && typeof FW_CORONER !== 'undefined') FW_CORONER.init();   // 局末快照：此刻冻结 truth/prior/evidence
      const buttons = [];
      if (hasIdea() && typeof FW_CORONER !== 'undefined') buttons.push({ t: '📋 Copy receipt', f: () => FW_CORONER.exportReceipt() });
      if (hasIdea() && typeof onReplay === 'function') buttons.push({ t: '🔁 Same world, again', f: onReplay });
      buttons.push({ t: 'Back to menu', f: onMenu, sec: !buttons.length });
      return { title: '💸 Bankrupt', html: bodyHTML(), buttons, tone: 'crisis' };
    },
    replayF,
    truthRows,
  };
})();
