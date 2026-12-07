// Layer 3c (experiment): 活体市场 v0 —— 20 个常驻「市民客户」影子名册。
//
// 假设验证：「说得出理由的流失」是否比裸骰子数字更有戏。URL 加 ?citizens=0 可关闭（A/B 开关）。
//
// 硬约定遵守：
//   - 表现层不碰账本：流失骰子照旧在 fw-economy closeBooks()，市民只做「谁走了 + 为什么」的归因叙事；
//   - 市民状态存独立 localStorage（键 fw-citizens-<S.id>），不入存档（FW_MEM 不入档口径）；
//   - 归因必须引用真实账本因子（价格 vs fairPrice、质量、支持覆盖、S.street 对手广告），不做话术包装。
//
// 服务端模式边界：endDay/newCustomer 只在本地经济跑（fw-loop economy 门），此层在服务端模式自然休眠；
// 服务端接活体市场是 v2（需要服务端给出流失信号）。
//
// 钩子（typeof 守卫，跨脚本约定）：
//   fw-economy.js newCustomer() → FW_CITIZENS.join(1)        （销售拉新的即时进人）
//   fw-economy.js endDay()      → FW_CITIZENS.daySync(won, churned)
//   fw-sim-world.js autoPost()  → FW_CITIZENS.voiceFor(kind) （抱怨/点赞挂到具体市民名下）

const CIT_ROSTER = 20;
// [名字, 头像, 职业, 价格敏感(0-1), 质量口味(0-1), 客服耐心口味(0-1)]
const CIV = [
  ['maria_c', '🧑‍🌾', 'garden designer', .55, .62, .40],
  ['devdan', '👨‍💻', 'freelance dev', .30, .78, .35],
  ['startup_sara', '👩‍💼', 'startup founder', .48, .70, .55],
  ['leo.makes', '🧔', 'woodworker', .66, .45, .30],
  ['cafe_owner', '👨‍🍳', 'café owner', .82, .40, .62],
  ['techbro99', '🤓', 'indie hacker', .35, .60, .25],
  ['ana.ux', '👩‍🎨', 'ux designer', .42, .85, .48],
  ['growthguy', '📊', 'growth marketer', .58, .50, .70],
  ['kenji_codes', '🧑‍💻', 'backend dev', .28, .80, .40],
  ['lu_designs', '🧑‍🎨', 'illustrator', .50, .82, .35],
  ['paulo_b', '🧑', 'student', .78, .35, .30],
  ['zoe.reads', '👩', 'teacher', .60, .48, .58],
  ['fit_fam', '🏋️', 'gym coach', .55, .42, .50],
  ['shopkeep', '🏪', 'shop owner', .74, .44, .66],
  ['nurse_amy', '👩‍⚕️', 'nurse', .46, .58, .72],
  ['teacher_ben', '👨‍🏫', 'lecturer', .52, .56, .60],
  ['indie_hack', '🧢', 'solo founder', .44, .66, .38],
  ['mia.builds', '👷', 'contractor', .68, .50, .45],
  ['tomas_eats', '🍜', 'food blogger', .60, .68, .52],
  ['vera.travels', '✈️', 'travel agent', .50, .60, .64],
];
// 流失理由文案（英文原句即词典键，DOM 渲染时由 TreeWalker 自动翻译；toast/log 走 'cancelled — {}' 模板）
const CIT_TAILS = {
  price: ['the price is too steep 😞', 'my budget got tighter 💸'],
  quality: ['too many bugs for my work 🐛', 'still too rough around the edges 🐛'],
  support: ['support kept me waiting too long 😤', 'my tickets sit for days 📧'],
  rival: ['their offer was hard to refuse', 'better deal, no hard feelings 👋'],
  generic: ['it stopped fitting my day-to-day', 'life changed 🌱'],
};

function citHash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
function citRng(seed) { let a = seed || 1; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

// 名册：按 S.id 确定性生成——同一存档每次刷新得到同一批市民
function makeRoster(seedStr) {
  const rng = citRng(citHash(String(seedStr || 'seed')));
  return CIV.map(([name, av, job, pw, qt, st], i) => ({
    id: 'c' + i, slot: i, name, av, job,
    w: { p: pw },
    qbar: Math.round(25 + qt * 50 + (rng() * 8 - 4)),           // 质量门槛 25-75
    sbar: +(.30 + st * .45 + (rng() * .06 - .03)).toFixed(2),   // 客服耐心门槛 0.30-0.75
    imp: +(.2 + rng() * .6).toFixed(2),                          // 受对手广告影响的程度
    state: 'prospect', sat: .62, joined: null, leftDay: null, gripe: null,
  }));
}

// 当日账本因子快照（只读）
function citFactors(sl) {
  const fp = Math.max(1, typeof fairPrice === 'function' ? fairPrice() : sl.price);
  return { pr: sl.price / fp, q: sl.quality, cov: sl.coverage,
    rival: !!(sl.street && sl.street.k === 'rival' && sl.day <= sl.street.until) };
}
// 市民效用：价格拟合 / 质量 vs 个人门槛 / 支持覆盖 vs 耐心 / 对手广告拉力
function citUtility(c, f) {
  const cp = clamp(1.30 - f.pr, -.30, 1) * (.6 + .8 * c.w.p);
  const cq = clamp((f.q - c.qbar) / 40, -.40, 1);
  const cs = clamp((f.cov - c.sbar) / .45, -.35, 1);
  const cr = f.rival ? -(.08 + .14 * c.imp) : 0;
  return { u: .36 * cp + .34 * cq + .20 * cs + cr, parts: { price: cp, quality: cq, support: cs, rival: cr } };
}
// 归因：取贡献最低（且确实为负）的因子；全都及格时归「生活变了几句」
function citGripe(parts) {
  let worst = null, low = -.02;
  for (const k of ['price', 'quality', 'support', 'rival']) if (parts[k] < low) { low = parts[k]; worst = k; }
  return worst || 'generic';
}
function citTail(c) { return CIT_TAILS[c.gripe || 'generic'][c.slot % 2]; }
function citFeedText(c, prod) {
  const tail = citTail(c);
  if (c.gripe === 'rival') return (c.slot % 2 ? 'Moved to a rival — ' : 'Switched to a rival — ') + tail;
  if (c.gripe === 'generic' && c.slot % 2) return 'Quietly left ' + prod + ' — ' + tail;
  return 'Cancelled ' + prod + ' — ' + tail;
}

const citOn = () => typeof location === 'undefined' || !/[?&]citizens=0/.test(location.search);
const citKey = () => 'fw-citizens-' + (S && S.id);
function citSave(st) { if (typeof store !== 'undefined') store.set(citKey(), st); }
function citLoad() {
  if (typeof store === 'undefined' || !S) return null;
  const st = store.get(citKey());
  if (st && st.roster && st.roster.length === CIT_ROSTER) return st;
  const fresh = { seed: S.id, day: S.day, roster: makeRoster(S.id), exp: { joins: 0, churn: 0, adopt: 0 } };
  citSave(fresh);
  return fresh;
}
const citCustomers = st => st.roster.filter(c => c.state === 'customer');
const citProspects = st => st.roster.filter(c => c.state === 'prospect');

// 进人：从潜在市民里挑当前效用最高的一位转正，并以其身份发帖
function citJoin(st, n, f) {
  while (n-- > 0) {
    const ps = citProspects(st);
    if (!ps.length) return;   // 前 20 个是真人，之后的增长是匿名客流
    const fct = f || citFactors(S);
    const best = ps.map(c => ({ c, u: citUtility(c, fct).u })).sort((a, b) => b.u - a.u)[0].c;
    best.state = 'customer'; best.sat = .62; best.joined = S.day; best.gripe = null;
    st.exp.joins++;
    if (typeof post === 'function') post('Just signed up for {P}. Let\'s see 🤞', '', best.name, best.av);
  }
}

// 走人：日更满意度后，取满意度最低的 k 位 named 客户离场并公布归因理由
function citLeave(st, n, f) {
  const cust = citCustomers(st);
  const k = Math.min(n, cust.length);   // 超出 named 数的流失保持匿名（日报裸数字照旧）
  if (!k) return;
  cust.sort((a, b) => a.sat - b.sat);
  for (let i = 0; i < k; i++) {
    const c = cust[i];
    c.state = 'left'; c.leftDay = S.day;
    const tail = citTail(c);
    st.exp.churn++;
    st.exp.shown = (st.exp.shown || 0) + 1;   // 最小仪器：named 离场的理由展示（toast+feed 同帧发出，计 1 次）
    if (typeof post === 'function') post(citFeedText(c, S.name), 'neg', c.name, c.av);
    if (typeof toast === 'function') toast(`🚪 <b>@${esc(c.name)}</b> cancelled — ${tail}`, 'bad');
    if (typeof log === 'function') log(`🚪 <b>@${esc(c.name)}</b> cancelled — ${tail}`);
  }
}

// 最小仪器（D2-a）：只读账本 diff，检测「离场后 3 天内是否针对归因因子行动」。
// 不碰骰子、不改存档（与名册同键）。动作定义：调价 / 发版 / 跑营销（对手因子的应对）/ 调整支持人力。
// 快照每经一次 daySync 更新一次——即判定窗口按经营日推进，不按真实时间。
function citFactorActions(st) {
  const cur = { price: S.price, version: S.version || 0, campaigns: S.campaigns || 0, supportN: (S.staff || []).filter(e => e.role === 'support').length };
  const snap = st.factorsSnap;
  st.factorsSnap = cur;
  if (!snap) return;
  const acts = [];
  if (cur.price !== snap.price) acts.push('price');
  if (cur.version > snap.version) acts.push('quality');
  if (cur.campaigns > snap.campaigns) acts.push('rival');
  if (cur.supportN !== snap.supportN) acts.push('support');
  if (!acts.length) return;
  let acted = 0;
  for (const c of st.roster) {
    if (c.state === 'left' && c.gripe && c.gripe !== 'generic' && acts.includes(c.gripe)
      && S.day - c.leftDay >= 0 && S.day - c.leftDay <= 3) {
      acted++;
      st.exp.actions = (st.exp.actions || []).slice(-19);
      st.exp.actions.push({ d: S.day, factor: c.gripe });
    }
  }
  if (acted) st.exp.acted = (st.exp.acted || 0) + acted;
}

// 日结同步：满意度 EMA 更新 → 本日进人/走人 → 补齐 adopted（中途开启实验/读档时的历史客户）。
// 注意顺序：真实流程里 closeBooks 已把 S.customers += won，adopt 必须在 citJoin 之后跑，
// 否则同一批新客户会被 adopt 静默转正 + citJoin 再进人，双重计数。
function citDaySync(won, churned) {
  if (!citOn() || !S) return;
  const st = citLoad(); if (!st) return;
  citFactorActions(st);   // 最小仪器：先做因子 diff（快照更新到本日），再跑满意度与进离场
  const f = citFactors(S);
  for (const c of citCustomers(st)) {
    const { u, parts } = citUtility(c, f);
    c.sat = clamp(c.sat + .30 * (u - c.sat), 0, 1);
    c.gripe = citGripe(parts);
  }
  if (won > 0) citJoin(st, won, f);
  if (churned > 0) citLeave(st, churned, f);
  // 历史客户补齐：named 数 < min(20, S.customers) 时静默转正（joined=null 表示「老用户」）
  const target = Math.min(CIT_ROSTER, Math.floor(S.customers));
  while (citCustomers(st).length < target) {
    const ps = citProspects(st); if (!ps.length) break;
    const best = ps.map(c => ({ c, u: citUtility(c, f).u })).sort((a, b) => b.u - a.u)[0].c;
    best.state = 'customer'; best.sat = .62; best.joined = null;
    st.exp.adopt++;
  }
  st.day = S.day;
  citSave(st);
}

// autoPost 路由：某类抱怨/点赞挂到该因子最差/最好的 named 客户名下；无候选则回退匿名
function citVoiceFor(kind) {
  if (!citOn() || !S || !kind) return null;
  const st = citLoad(); if (!st) return null;
  const cust = citCustomers(st); if (!cust.length) return null;
  const f = citFactors(S);
  const praise = kind.startsWith('praise');
  const key = praise ? kind.slice(7) : kind;
  const score = c => citUtility(c, f).parts[key];
  const best = cust.map(c => ({ c, s: score(c) })).sort((a, b) => praise ? b.s - a.s : a.s - b.s)[0];
  return { name: best.c.name, av: best.c.av };
}

const FW_CITIZENS = {
  on: citOn,
  join(n) { if (!citOn() || !S) return; const st = citLoad(); if (st) citJoin(st, n, citFactors(S)); },
  daySync: citDaySync,
  voiceFor: citVoiceFor,
  stats() { if (!citOn()) return null; const st = citLoad(); return st ? { ...st.exp, named: citCustomers(st).length, left: st.roster.filter(c => c.state === 'left').length } : null; },
  roster() { if (!citOn()) return null; const st = citLoad(); return st ? st.roster.map(c => ({ name: c.name, state: c.state, sat: +c.sat.toFixed(2), gripe: c.gripe, joined: c.joined, leftDay: c.leftDay })) : null; },
  // 最小仪器：走出门的离场演出计数（fw-scene-market.js spawn 时调用，typeof 守卫）
  markWalk() { if (!citOn() || !S) return; const st = citLoad(); if (st) { st.exp.walked = (st.exp.walked || 0) + 1; citSave(st); } },
  // 复盘导出携带：一行判据读数（英文源串走词典模板；读不到就返回 null，复盘处自行省略）
  abLine() {
    if (!citOn() || !S) return null;
    const st = citLoad(); if (!st) return null;
    const e = st.exp, named = citCustomers(st).length;
    return `${e.shown || 0}/${e.churn || 0} leave reasons shown · ${e.acted || 0} follow-up actions · ${e.walked || 0} walked out · ${named} named customers now`;
  },
};
