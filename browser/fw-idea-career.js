// Layer 4c (FW Idea Model + Career/Scout/Daily — keep or adapt stressTest; neutralize external track()).
// =====================================================================
// THE IDEA MODEL: your business as assumptions with a hidden truth (see DESIGN-SIMULATION.md)
// =====================================================================
function mulberry(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const gauss = (r = Math.random) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
const geo = ([a, b]) => Math.sqrt(Math.max(a, .01) * Math.max(b, .01));
const pctf = v => Math.round(v * 100) + '%', lvl = v => v < .25 ? 'Low' : v < .55 ? 'Medium' : v < .8 ? 'High' : 'Very high';
const ASSUME = {
  market: { n: 'Reachable customers', ic: '👥', good: 1, log: true, inp: 'num', f: v => Math.round(v).toLocaleString('en-US'), help: 'How many people or companies you could realistically sell to.' },
  wtp:    { n: 'Willingness to pay', ic: '💲', good: 1, log: true, inp: 'money', f: v => money(v), help: 'What a typical customer would really pay, per period.' },
  need:   { n: 'Problem intensity', ic: '🔥', good: 1, abs: true, inp: 'pct', f: pctf, help: 'Share of your target who feel the problem strongly enough to buy.' },
  reach:  { n: 'Organic reach', ic: '📡', good: 1, inp: 'x', f: v => '×' + v.toFixed(2), help: 'How well your channels bring people to you without paying for ads.' },
  cpl:    { n: 'Cost per lead (ads)', ic: '🎯', good: -1, log: true, inp: 'money', f: v => money(v), help: 'What paid marketing costs for each interested person.' },
  cycle:  { n: 'Sales cycle', ic: '⏳', good: -1, inp: 'days', f: v => Math.round(v) + ' days', help: 'Days from the first contact to the purchase.' },
  churn:  { n: 'Monthly churn', ic: '🚪', good: -1, inp: 'pct', f: v => (v * 100).toFixed(1) + '%', help: 'Share of customers who leave every month.' },
  cogs:   { n: 'Cost of goods', ic: '📦', good: -1, abs: true, inp: 'pct', f: pctf, help: 'Direct cost of serving each sale, as a share of revenue.' },
  build:  { n: 'Build difficulty', ic: '🛠️', good: -1, inp: 'x', f: v => '×' + v.toFixed(2), help: 'How much work each version of the product takes (×1 = typical).' },
  viral:  { n: 'Word of mouth', ic: '💬', good: 1, abs: true, inp: 'pct', f: pctf, help: 'How strongly happy customers bring new ones.' },
  comp:   { n: 'Competition', ic: '⚔️', good: -1, abs: true, inp: 'lvl', f: lvl, help: 'How crowded your market is. It pushes prices down.' },
  reg:    { n: 'Regulation', ic: '⚖️', good: -1, abs: true, inp: 'lvl', f: lvl, help: 'Permits, rules and inspections that apply to you.' },
};
const AKEYS = Object.keys(ASSUME);
// Typical ranges by business model (approximate public benchmarks, for gameplay).
const BENCH = {
  'saas-b2c':      { wtp: [33, 100], reach: [.7, 1.3], cpl: [13, 53], cycle: [0, 3], churn: [.04, .1], cogs: [.08, .2], build: [.8, 1.3] },
  'saas-b2b':      { wtp: [200, 1998], reach: [.4, .9], cpl: [133, 799], cycle: [14, 60], churn: [.01, .04], cogs: [.1, .25], build: [1, 1.6] },
  'ecommerce-b2c': { wtp: [167, 533], reach: [.8, 1.4], cpl: [7, 33], cycle: [0, 2], churn: [.08, .2], cogs: [.45, .65], build: [.6, 1] },
  'ecommerce-b2b': { wtp: [999, 5328], reach: [.4, .9], cpl: [100, 400], cycle: [7, 30], churn: [.03, .08], cogs: [.5, .7], build: [.6, 1] },
  'food-b2c':      { wtp: [167, 466], reach: [1, 1.6], cpl: [7, 27], cycle: [0, 1], churn: [.06, .15], cogs: [.3, .4], build: [.5, .9] },
  'food-b2b':      { wtp: [1998, 9990], reach: [.5, 1], cpl: [133, 533], cycle: [10, 40], churn: [.03, .08], cogs: [.35, .5], build: [.6, 1] },
  'services-b2c':  { wtp: [533, 1998], reach: [.7, 1.2], cpl: [33, 167], cycle: [2, 10], churn: [.08, .15], cogs: [.2, .4], build: [.5, .9] },
  'services-b2b':  { wtp: [5328, 26640], reach: [.3, .8], cpl: [266, 1332], cycle: [21, 90], churn: [.02, .05], cogs: [.25, .45], build: [.6, 1.1] },
};
const INTAKE = [
  { k: 'scale', q: 'How many potential customers can you realistically reach?', o: [['niche', 'A niche (hundreds)'], ['local', 'My city (thousands)'], ['national', 'My country (tens of thousands+)'], ['mass', 'Mass market (millions)']], d: 'local' },
  { k: 'pain', q: 'How badly do they need this?', o: [['nice', 'Nice to have'], ['annoying', "It's annoying"], ['costly', 'It costs them time or money'], ['urgent', 'Urgent: they need it now']], d: 'annoying' },
  { k: 'alt', q: 'How do they solve it today?', o: [['nothing', "They don't"], ['manual', 'By hand / spreadsheets'], ['one', 'One main competitor'], ['many', 'Many competitors']], d: 'manual' },
  { k: 'price' },
  { k: 'sure', q: 'How sure are you about that price?', o: [['guess', "It's a guess"], ['asked', 'I asked some people'], ['paying', 'Someone already paid']], d: 'guess' },
  { k: 'channels' },
  { k: 'build', q: 'How hard is it to build?', o: [['simple', 'Simple (no-code)'], ['normal', 'A normal app or business'], ['hard', 'Hard tech'], ['physical', 'Physical product']], d: 'normal' },
  { k: 'reg', q: 'Is it regulated?', o: [['none', 'No'], ['some', 'Some permits'], ['heavy', 'Heavily (health, finance, food…)']], d: 'none' },
  { k: 'platform', q: 'Does it depend on another platform?', o: [['no', 'No'], ['yes', 'Yes (app stores, WhatsApp, Amazon…)']], d: 'no' },
  { k: 'season', q: 'Is demand seasonal?', o: [['none', 'No'], ['early', 'Peaks early in the year'], ['mid', 'Peaks mid-year'], ['school', 'Follows the school year'], ['holiday', 'Holiday season']], d: 'none' },
  { k: 'spread', q: 'Does it spread by itself?', o: [['no', 'Not really'], ['some', 'Some referrals'], ['network', 'Strongly: more users make it better']], d: 'some' },
];
const CHANNELS = [['ads', '📱 Social ads'], ['search', '🔎 Search / SEO'], ['sales', '🤝 Direct sales'], ['partners', '🔗 Partnerships'], ['community', '💬 Community'], ['local', '📍 Local / foot traffic'], ['market', '🛒 Marketplaces & app stores']];
const FIT = { b2c: { ads: 1.1, search: 1, sales: .5, partners: .8, community: 1.1, local: 1, market: 1.2 }, b2b: { ads: .6, search: .9, sales: 1.3, partners: 1.2, community: .8, local: .6, market: .7 } };
const SEASONS = { none: null, early: { peak: 1, period: 12 }, mid: { peak: 6, period: 12 }, school: { peak: 4, period: 6 }, holiday: { peak: 11, period: 12 } };
function clampKey(k, v) {
  const A = ASSUME[k];
  if (A.abs || k === 'churn') return clamp(v, k === 'churn' ? .003 : 0, k === 'cogs' ? .95 : k === 'churn' ? .6 : 1);
  return Math.max({ market: 30, wtp: 3, cpl: 1, reach: .1, build: .3, cycle: 0 }[k] ?? 0, v);
}
function sampleIn([lo, hi], A, rng, biased) {
  if (hi <= lo) return lo;
  const u = rng(), t = !biased ? u : A.good > 0 ? Math.pow(u, 1.35) : 1 - Math.pow(u, 1.35);   // reality leans against the founder
  return A.log ? lo * Math.pow(hi / lo, t) : lo + (hi - lo) * t;
}
// Mentor's interview answers → prior ranges → a hidden truth for this project.
function buildIdea(f, cfg) {
  const aud = f.aud === 'b2b' ? 'b2b' : 'b2c', B = BENCH[f.industry + '-' + aud], seed = f.seed ?? ((Math.random() * 2 ** 31) | 0), rng = mulberry(seed);
  const a = k => f['q_' + k] || INTAKE.find(x => x.k === k).d, n = v => +v > 0 ? +v : 0;
  const P = {};
  P.market = n(f.mkt) ? [n(f.mkt) * .4, n(f.mkt) * 1.2] : { niche: [300, 2000], local: [2000, 20000], national: [20000, 300000], mass: [300000, 3000000] }[a('scale')].map(v => aud === 'b2b' ? v / 10 : v);
  P.need = { nice: [.1, .3], annoying: [.2, .45], costly: [.35, .65], urgent: [.55, .85] }[a('pain')];
  if (a('alt') === 'nothing') P.need = P.need.map(v => v * .85);   // "nobody solves it" can also mean nobody needs it
  P.comp = { nothing: [.05, .25], manual: [.15, .4], one: [.35, .6], many: [.6, .9] }[a('alt')];
  const price = n(f.price) || Math.round(geo(B.wtp)), wide = { guess: [.35, 1.5], asked: [.5, 1.3], paying: [.8, 1.15] }[a('sure')];
  P.wtp = n(f.pmin) && n(f.pmax) > n(f.pmin) ? [n(f.pmin), n(f.pmax)] : [price * wide[0], price * wide[1]];
  const ch = f.ch && f.ch.length ? f.ch : ['ads', 'community'];
  const fit = ch.reduce((s, c) => s + FIT[aud][c] * (c === 'local' && f.industry === 'food' ? 1.4 : 1), 0) / ch.length;
  P.reach = B.reach.map(v => v * fit);
  P.cpl = B.cpl.map(v => v * (ch.includes('ads') || ch.includes('search') ? 1 : 1.3));
  P.cycle = B.cycle;
  P.churn = n(f.churn) ? [n(f.churn) / 100 * .7, n(f.churn) / 100 * 1.5] : B.churn;
  P.cogs = a('build') === 'physical' ? B.cogs.map(v => Math.min(.85, v + .15)) : B.cogs;
  const bm = (B.build[0] + B.build[1]) / 2;
  P.build = { simple: [.5, .8], normal: [.8, 1.3], hard: [1.4, 2.2], physical: [1.1, 1.7] }[a('build')].map(v => v * bm);
  P.viral = { no: [0, .05], some: [.05, .15], network: [.15, .35] }[a('spread')];
  P.reg = { none: [0, .15], some: [.3, .55], heavy: [.65, .95] }[a('reg')];
  const truth = {}, real = f.profile !== 'player';   // "just play" gets a fair, centered world; learners and founders get reality's bias
  AKEYS.forEach(k => {
    let v = sampleIn(P[k], ASSUME[k], rng, real);
    if (real && ['wtp', 'need', 'churn', 'cpl'].includes(k) && rng() < .1) v *= ASSUME[k].good > 0 ? .65 : 1.5;   // sometimes reality is outside your range
    truth[k] = clampKey(k, v);
  });
  const sz = SEASONS[a('season')], season = sz ? { ...sz, amp: .2 + rng() * .25 } : { peak: 0, period: 12, amp: rng() * .06 };
  const platform = a('platform') === 'yes' ? .5 + rng() * .4 : rng() * .1;
  return { v: 1, model: f.industry, aud, seed, price, ans: Object.fromEntries(INTAKE.filter(q => q.o).map(q => [q.k, a(q.k)])), ch,
    // own：玩家自己填的数值。存档里不留就无法"同一个世界再来一次"——缺了它们重跑 buildIdea 会换一套起点区间。
    own: { mkt: n(f.mkt), pmin: n(f.pmin), pmax: n(f.pmax), churn: n(f.churn) },
    prior: JSON.parse(JSON.stringify(P)), known: JSON.parse(JSON.stringify(P)), truth, src: {}, real: {}, done: {}, running: [], evidence: [], lessons: {},
    season, platform, leadK: clamp(36 / geo(B.wtp), .04, 6), cplRef: geo(B.cpl), m0: new Date().getMonth(), metrics: { minCash: cfg.cash, firstTest: null }, stress: null };
}
const TR = () => S && S.idea && S.idea.truth;
const tv = (k, fb) => { const t = TR(); return t ? t[k] : fb; };
function seasonF(st = S) {
  const id = st.idea; if (!id) return 1;
  const m = (Math.floor((st.day - 1) / 30) + id.m0) % 12, s = id.season;
  return 1 + s.amp * Math.cos((m - s.peak) / s.period * Math.PI * 2);
}
const camEff = () => S.idea ? clamp(S.idea.cplRef / TR().cpl, .3, 3) : 1;
const camLeads = () => S.idea ? clamp(campaignCost() * .06 / TR().cpl, 0, 40) : 0;
const founderBusy = () => !!(S.busy && S.day < S.busy.until);

// ---------- marketing campaigns: the player designs each one ----------
// A campaign = channel + audience + message + budget + days. Money becomes leads through the idea's cost per lead,
// with diminishing returns (you can't buy more than a slice of the market each day), ramp-up, ad fatigue and luck.
const CPL0 = { saas: 9, ecommerce: 3, food: 2.5, services: 70 };   // cost per lead when there is no idea model
const MKCH = {
  social:    { n: '📱 Social media ads', fit: 'ads', cpl: 1, buzz: .015, ramp: 1, fat: 35, days: [1, 60, 14], bud: 400, daily: true, desc: 'Paid posts on social networks. Starts fast; people get tired of the same ad after a few weeks.' },
  search:    { n: '🔎 Search ads', fit: 'search', cpl: 1.4, buzz: .004, ramp: 1, fat: 150, conv: .12, days: [1, 60, 14], bud: 333, daily: true, desc: 'Ads shown to people already searching for a solution. Leads cost more, but more of them buy.' },
  influencer:{ n: '📸 Influencer deal', fit: 'community', cpl: .8, buzz: .03, ramp: 1, fat: 8, luck: .7, days: [1, 7, 3], bud: 3330, desc: 'Pay a creator to post about you. A big burst of attention, and results vary a lot. Paid up front.' },
  promoters: { n: '🧍 Street promoters', fit: 'local', cpl: .9, maxDay: 15, buzz: .012, ramp: 1, fat: 60, street: true, days: [1, 30, 5], daily: true, people: true, desc: 'Promoters in a busy square hand out samples and flyers. Works best where many people walk by.' },
  flyers:    { n: '📰 Flyers & posters', fit: 'local', cpl: .85, maxDay: 12, buzz: .015, ramp: 1, fat: 90, street: true, days: [7, 30, 14], bud: 167, desc: 'Posters around the neighborhood. Cheap, local and slow to fade. Printed up front.' },
  booth:     { n: '🎪 Pop-up stand', fit: 'local', cpl: .75, maxDay: 60, buzz: .022, ramp: 1, fat: 30, conv: .2, street: true, days: [1, 7, 2], bud: 3996, desc: 'A stand on the street or at a fair where people try the product. Fewer people, but many of them buy. Paid up front.' },
  billboard: { n: '🖥️ Billboard', fit: 'ads', cpl: 2.4, buzz: .035, ramp: 1, fat: 200, days: [7, 60, 14], bud: 799, desc: 'A big sign everyone in the area sees. Mostly brand: lots of buzz, few direct leads. Paid up front.' },
  content:   { n: '💬 Content & community', fit: 'community', cpl: .8, buzz: .012, ramp: 30, fat: 400, keep: .04, days: [7, 90, 30], bud: 100, daily: true, desc: 'Posts, newsletters, a community. Slow to start, cheap once it works, and it keeps your buzz from fading.' },
  partners:  { n: '🔗 Partnership / sponsorship', fit: 'partners', cpl: 1.1, buzz: .01, ramp: 7, fat: 300, days: [14, 90, 30], bud: 533, desc: 'Pay a partner to recommend you to their customers. Steady leads, strongest when you sell to companies. Paid up front.' },
};
const MKAUD = {
  broad: { n: 'Everyone', k: .8, cap: 1.6, d: 'Reaches the most people, but many of them don\'t need you.' },
  core:  { n: 'People with the problem', k: 1.2, cap: .6, d: 'Fewer people, much more interested.' },
  local: { n: 'The neighborhood', k: 1, cap: .5, d: 'People who live or work nearby. Strong for street channels, weak online.' },
  biz:   { n: 'Companies', k: 1, cap: .4, d: 'Decision makers at companies. Great if you sell to businesses, wasted if you sell to people.' },
};
const MKTONE = {
  problem:  { n: 'Show the problem you solve', lead: () => .65 + tv('need', .45) * .9, buzz: 1, d: 'Works as well as the problem hurts.' },
  discount: { n: 'Launch discount', lead: () => 1.2, buzz: .6, conv: .08, d: 'More people try it now. It does little for the brand.' },
  story:    { n: 'Brand story', lead: () => .8, buzz: 1.6, d: 'Fewer leads today, more buzz that lasts.' },
  proof:    { n: 'Happy customers (social proof)', lead: () => .55 + Math.min(1, S.customers / 150) * .75, buzz: 1.1, d: 'Strong once you have many happy customers; weak before.' },
  bold:     { n: 'Funny or bold', lead: c => c.bold, buzz: 1.4, d: 'People share it, or ignore it. A gamble.' },
};
const PROMO_WAGE = 140;   // per promoter per day
const FOOT = [.55, 1.4, .7, 1.6, 1.9];   // people walking by: suburbs, main street, industrial, downtown plazas
const STREETEV = { fair: { foot: 2.2 }, foodtruck: { foot: 1.4 }, rain: { foot: .4 }, rival: { foot: 1, steal: .15 } };
const streetEv = () => S.street && S.street.until >= S.day ? S.street : null;
const footK = () => FOOT[S.office] * (streetEv() ? STREETEV[streetEv().k].foot : 1);
const cplBase = () => TR() ? TR().cpl : CPL0[S.industry] || 8;
const mkAud = () => S.idea ? S.idea.aud : S.industry === 'services' ? 'b2b' : 'b2c';
const mkCost = c => MKCH[c.ch].people ? c.n * PROMO_WAGE * c.days : c.perDay * c.days;
function mkFit(c) {
  const ch = MKCH[c.ch], aud = mkAud();
  let k = FIT[aud][ch.fit] * (ch.fit === 'local' && S.industry === 'food' ? 1.4 : 1) * MKAUD[c.aud].k;
  if (c.aud === 'local') k *= ch.street ? 1.3 : .7;
  if (c.aud === 'biz') k *= aud === 'b2b' ? 1.3 : .45;
  if (S.idea && S.idea.ch.includes(ch.fit)) k *= 1.1;   // a channel you planned for has a page, a script and a team ready
  return k;
}
// One day of one campaign. `cpl` lets the studio show a range before launching.
function mkDay(c, cpl = cplBase()) {
  const ch = MKCH[c.ch], spend = ch.people ? c.n * PROMO_WAGE : c.perDay;
  const cap = Math.max(30, marketSize() * .02 * cpl * MKAUD[c.aud].cap);   // the most you can usefully spend in a day
  const eff = cap * (1 - Math.exp(-spend / cap));
  const ramp = Math.min(1, (c.age + 1) / ch.ramp), fat = 1 / (1 + c.age / ch.fat), foot = ch.street ? footK() : 1;
  let leads = eff / (cpl * ch.cpl) * mkFit(c) * MKTONE[c.tone].lead(c) * ramp * fat * seasonF() * (c.luck || 1) * foot;
  if (ch.maxDay) leads = Math.min(leads, ch.maxDay * (ch.people ? c.n : 1) * foot);   // only so many people walk by
  const buzz = spend * ch.buzz * MKTONE[c.tone].buzz * (c.luck || 1) * foot;
  return { leads, buzz, spend };
}
const mkActive = () => (S.mk ||= []);
const mkConv = () => Math.min(.3, mkActive().reduce((s, c) => s + (MKCH[c.ch].conv || 0) + (MKTONE[c.tone].conv || 0), 0));
const buzzKeep = () => Math.min(.94, .88 + mkActive().reduce((s, c) => s + (MKCH[c.ch].keep || 0) * Math.min(1, (c.age + 1) / MKCH[c.ch].ramp), 0));
const rivalSteal = () => streetEv() && streetEv().k === 'rival' && !mkActive().some(c => MKCH[c.ch].street) ? STREETEV.rival.steal : 0;
let PROJ = false;   // true while the stress test projects the plan forward: campaigns renew and are paid daily
function runCampaigns(quiet) {
  let paid = 0;
  for (const c of [...mkActive()]) {
    const r = mkDay(c);
    if (MKCH[c.ch].daily || PROJ) paid += r.spend;
    S.pipeline = Math.min(400, S.pipeline + r.leads); S.buzz += r.buzz;
    c.leads += r.leads; c.spent += MKCH[c.ch].daily ? r.spend : 0; c.age++;
    if (!PROJ && c.age >= c.days) mkEnd(c, quiet);
  }
  return paid;
}
function mkEnd(c, quiet) {
  S.mk = mkActive().filter(x => x !== c);
  const spent = MKCH[c.ch].daily ? c.spent : c.paid, cpl = c.leads >= 1 ? spent / c.leads : null;
  (S.mkDone ||= []).unshift({ ch: c.ch, name: c.name, aud: c.aud, tone: c.tone, days: c.age, spent, leads: Math.round(c.leads), cpl, d: S.day });
  S.mkDone.length = Math.min(S.mkDone.length, 12);
  if (!quiet) { log(`📣 Campaign finished: <b>${esc(c.name)}</b>. ${money(spent)} spent, ${Math.round(c.leads)} leads${cpl ? ` (${money(cpl)} per lead)` : ''}.`); worldDirty = true; dirty = true; }
}
// 「校验+投放」一体入口：渠道/天数/预算的校验与费用计算
// 都在游戏侧完成（与 campaignStudio 弹窗同一套规则），现金不足拒绝；成功返回 {ok, cost}。
// c = {ch, aud, tone, head?, name?, days?, budget?}（budget：人数渠道=人数，其余=每日预算）。
function launchCampaignChecked(c) {
  const M = MKCH[c.ch];
  if (!M) return { ok: false, why: 'unknown channel: ' + c.ch };
  if (!S.idea) return { ok: false, why: 'no product idea yet (title screen)' };
  const days = clamp(Math.round(c.days || M.days[2]), M.days[0], M.days[1]);
  const cc = { ch: c.ch, aud: c.aud === 'b2b' ? 'b2b' : 'b2c', tone: MKTONE[c.tone] ? c.tone : 'problem', head: (c.head || '').slice(0, 36), name: '', days, age: 0, bold: 1 };
  cc.name = (c.name || M.n.replace(/^\S+\s/, '')).slice(0, 40);
  if (M.people) cc.n = clamp(Math.round(c.budget || 2), 1, 8); else cc.perDay = Math.max(1, Math.round(curOut(c.budget || 1)));
  const cost = M.daily ? (M.people ? cc.n * PROMO_WAGE : cc.perDay) : mkCost(cc);
  if (S.cash < cost) return { ok: false, why: 'Not enough cash: this needs ' + money(cost) + (M.daily ? ' for the first day.' : '.') + ' Cash: ' + money(S.cash) + '.' };
  launchCampaign(cc);
  return { ok: true, cost };
}
function launchCampaign(c) {
  const ch = MKCH[c.ch];
  c.id = 'c' + Date.now().toString(36); c.age = 0; c.leads = 0; c.spent = 0; c.day = S.day;
  c.paid = ch.daily ? 0 : mkCost(c);
  if (ch.luck) c.luck = Math.exp((Math.random() * 2 - 1) * ch.luck);   // creators hit or miss
  c.bold = .45 + Math.random() * 1.2;
  if (c.paid) S.cash -= c.paid;
  mkActive().push(c); S.campaigns++; act('campaign', 1);
  const h = c.head ? `"${esc(c.head)}"` : esc(S.name);
  toast(`📣 Campaign launched: <b>${esc(c.name)}</b>`, 'good');
  log(`📣 Launched <b>${esc(c.name)}</b> (${ch.n}, ${c.days} days, ${money(mkCost(c))}).`);
  post({ promoters: `Someone outside {P} was handing out ${h} flyers 😄`, booth: `{P} set up a stand outside: ${h} 🎪`, flyers: `Saw posters for {P} all over the neighborhood: ${h}`,
    billboard: `Huge billboard for {P}: ${h} 👀`, influencer: 'My favorite creator just posted about {P} 🤳' }[c.ch] || `Keep seeing ${h} from {P} everywhere 👀`);
  worldDirty = true; dirty = true; sfx('good');
}
// The campaign studio: every choice is the player's.
function campaignStudio(pre = {}) {
  const c0 = { ch: 'social', aud: 'core', tone: 'problem', name: '', head: '', ...pre };
  const opt = (o, v) => Object.entries(o).map(([k, x]) => `<option value="${k}" ${k === v ? 'selected' : ''}>${x.n}</option>`).join('');
  const html = `<label class="f" for="mk-ch">Channel</label><select id="mk-ch">${opt(MKCH, c0.ch)}</select><p class="note" id="mk-chd"></p>
    <div class="two"><div style="flex:1"><label class="f" for="mk-aud">Audience</label><select id="mk-aud">${opt(MKAUD, c0.aud)}</select></div>
    <div style="flex:1"><label class="f" for="mk-tone">Message</label><select id="mk-tone">${opt(MKTONE, c0.tone)}</select></div></div>
    <p class="note" id="mk-ad"></p>
    <label class="f" for="mk-head">Headline (it shows up on signs, posters and posts)</label><input type="text" id="mk-head" maxlength="36" value="${esc(c0.head)}" placeholder="e.g. Your first week is free">
    <label class="f" for="mk-name">Campaign name (optional)</label><input type="text" id="mk-name" maxlength="40" value="${esc(c0.name)}" placeholder="e.g. Back-to-school push">
    <div class="two"><div style="flex:1"><label class="f" for="mk-bud" id="mk-budl">Budget per day ($)</label><input type="number" id="mk-bud" min="1" step="1"></div>
    <div style="flex:1"><label class="f" for="mk-days">Days</label><input type="number" id="mk-days" min="1" step="1"></div></div>
    <p class="note" id="mk-est"></p>`;
  const read = () => {
    const g = id => document.getElementById(id), ch = g('mk-ch').value, M = MKCH[ch], [lo, hi] = M.days;
    const days = clamp(Math.round(+g('mk-days').value || M.days[2]), lo, hi), bud = Math.max(1, Math.round(+g('mk-bud').value || 1));
    const c = { ch, aud: g('mk-aud').value, tone: g('mk-tone').value, head: g('mk-head').value.trim(), name: g('mk-name').value.trim() || M.n.replace(/^\S+\s/, ''), days, age: 0, bold: 1 };
    // 按人头计费的渠道（街头推广员）输入的是人数，不换算；其余渠道输入的是金额，换算回内部口径。
    if (M.people) c.n = Math.min(8, bud); else c.perDay = Math.max(1, Math.round(curOut(bud)));
    return c;
  };
  modal('📣 New campaign', html, [{ t: 'Launch campaign', f() {
    const c = read(), M = MKCH[c.ch], cost = M.daily ? (M.people ? c.n * PROMO_WAGE : c.perDay) : mkCost(c);
    if (S.cash < cost) { toast(`Not enough cash: this needs ${money(cost)}${M.daily ? ' for the first day' : ''}.`, 'bad'); return; }
    launchCampaign(c);
  } }, { t: 'Cancel', sec: true }]);
  setTimeout(() => {
    const mb = document.getElementById('mb'), g = id => mb.querySelector('#' + id);
    if (!g('mk-ch')) return;
    const setCh = () => {
      const M = MKCH[g('mk-ch').value];
      g('mk-chd').textContent = M.desc;
      g('mk-budl').textContent = M.people ? 'Promoters (up to 8)' : M.daily ? 'Budget per day ($)' : 'Cost per day ($)';
      g('mk-bud').value = M.people ? 2 : Math.max(1, Math.round(curIn(M.bud * (1 + S.office * .6))));
      g('mk-days').value = M.days[2]; g('mk-days').min = M.days[0]; g('mk-days').max = M.days[1];
    };
    const est = () => {
      const c = read(), M = MKCH[c.ch], known = S.idea ? S.idea.known.cpl : [cplBase() * .65, cplBase() * 1.5];
      const tot = [0, 0]; [known[1], known[0]].forEach((cpl, i) => { const x = { ...c, age: 0 }; for (let d = 0; d < c.days; d++) { tot[i] += mkDay(x, cpl).leads; x.age++; } });
      const cust = tot.map(l => Math.round(l * conv() * .6));
      g('mk-ad').innerHTML = `<span>${MKAUD[c.aud].d}</span> <span>${MKTONE[c.tone].d}</span>`;
      g('mk-est').innerHTML = `<b>Total cost: ${money(mkCost(c))}</b> <span>${M.daily ? 'Paid day by day; you can stop it anytime.' : 'Paid now.'}</span>${M.people ? ` <span>${c.n} promoters × ${money(PROMO_WAGE)} a day.</span>` : ''}<br>`
        + `<span>Expected leads:</span> <b>${Math.round(tot[0])}–${Math.round(tot[1])}</b> · <span>new customers:</span> <b>${cust[0]}–${cust[1]}</b><br>`
        + `<span>${S.idea ? 'The range comes from what you know about your cost per lead.' : 'Real results vary.'}</span>${M.street ? ` <span>Foot traffic here: ×${footK().toFixed(1)}</span>` : ''}`;
    };
    g('mk-ch').onchange = () => { setCh(); est(); };
    ['mk-aud', 'mk-tone', 'mk-bud', 'mk-days'].forEach(id => g(id).oninput = est);
    setCh(); est();
  }, 0);
}
function mkSection() {
  const act = mkActive(), done = S.mkDone || [];
  const row = c => { const M = MKCH[c.ch], spent = M.daily ? c.spent : c.paid;
    return `<div class="mkc"><div><b>${M.n.split(' ')[0]} ${esc(c.name)}</b><small>day ${c.age}/${c.days} · ${money(spent)} · ${Math.round(c.leads)} leads${c.leads >= 1 ? ` · ${money(spent / c.leads)}/lead` : ''}</small></div>
      <button class="chip" data-act="mkstop" data-id="${c.id}">Stop</button></div>`; };
  return (act.length ? act.map(row).join('') : '<p class="note">No campaigns running. Design one: pick a channel, an audience, a message and a budget.</p>')
    + '<button class="btn wide" data-act="mknew">➕ New campaign</button>'
    + `<button class="btn sec wide" data-act="campaign" data-cost="${campaignCost()}">📣 Quick campaign (${money(campaignCost())}) · +${10 * (S.office + 1)} buzz</button>`
    + (done.length ? `<details class="mkpast"><summary>Past campaigns (${done.length})</summary>${done.map(d => `<div class="mkc"><div><b>${MKCH[d.ch].n.split(' ')[0]} ${esc(d.name)}</b><small>${d.days} days · ${money(d.spent)} · ${d.leads} leads · ${d.cpl ? money(d.cpl) + '/lead' : 'no leads'}</small></div></div>`).join('')}
      <p class="note">Compare the cost per lead of each channel: that is how you find out where your customers are.</p></details>` : '');
}

// ---------- validation tests ----------
const TESTS = {
  interviews: { n: '🗣️ Customer interviews', busy: 'Interviewing customers', cost: () => 999, days: 2, founder: true, desc: 'Talk to 10 potential customers about the problem.', why: 'Cheap and fast. Great for understanding the problem, but people are polite: they say they would pay more than they really will.', rev: { need: [.55, 0, .1], comp: [.6, 0, .08], wtp: [.7, .22, .15] } },
  research:   { n: '📊 Desk research', busy: 'Researching the market', cost: () => 1665, days: 1, founder: true, desc: 'Market reports, competitors and search trends.', why: 'Tells you how big the market is and when demand peaks, without talking to anyone.', rev: { market: [.45, 0, .15], comp: [.55, 0, .08] }, season: true },
  landing:    { n: '🌐 Landing page + ads', cost: () => 5994, days: 5, desc: 'A simple page with a sign-up button and a small ad budget.', why: 'Measures what people do, not what they say: how many sign up and what each one costs you.', rev: { need: [.5, 0, .08], cpl: [.4, 0, .12], reach: [.6, 0, .12] } },
  presale:    { n: '💲 Pre-sales test', cost: () => 1998, days: 7, req: () => S.idea.done.landing ? null : 'Needs a landing page first.', desc: 'Ask for real money (or a deposit) before the product is ready.', why: 'The most honest price test there is: wallets don\'t lie.', rev: { wtp: [.35, 0, .06] } },
  quotes:     { n: '🏭 Supplier & dev quotes', busy: 'Getting quotes', cost: () => 1332, days: 2, founder: true, desc: 'Ask suppliers and developers what it really costs.', why: 'Shows your real margin and how hard each version will be to build.', rev: { cogs: [.4, 0, .05], build: [.5, 0, .1] } },
  legal:      { n: '⚖️ Legal consult', cost: () => 5328, days: 1, desc: 'A lawyer reviews permits, data rules and platform terms.', why: 'Regulation surprises are expensive. Knowing early lets you plan for them.', rev: { reg: [.25, 0, .04] }, platform: true },
  pilot:      { n: '🧪 Pilot with customers', cost: () => 0, days: 14, req: () => S.version >= 1 && S.customers >= 3 ? null : 'Needs v1 and at least 3 customers.', desc: 'Follow a group of early customers closely for two weeks.', why: 'Shows whether customers stay, how long deals take and whether they bring friends.', rev: { churn: [.4, 0, .12], cycle: [.5, 0, .12], viral: [.5, 0, .05] } },
};
function measureKey(k, [shrink, bias, noise]) {
  const id = S.idea, A = ASSUME[k], t = id.truth[k], [lo, hi] = id.known[k];
  let m = clampKey(k, A.abs ? t + bias * t + gauss() * noise : t * (1 + bias + gauss() * noise));
  let nlo, nhi;
  if (A.log) { const w = Math.max(.03, Math.log(hi / lo) * shrink / 2); nlo = m / Math.exp(w); nhi = m * Math.exp(w); }
  else { const w = Math.max(A.abs ? .01 : Math.abs(m) * .03, (hi - lo) * shrink / 2); nlo = m - w; nhi = m + w; }
  if (id.src[k] !== 'real') { id.known[k] = [clampKey(k, nlo), clampKey(k, nhi)]; id.src[k] = 'test'; }
  const [plo, phi] = id.prior[k]; if (m < plo * .9 || m > phi * 1.1) id.lessons.surprise = S.day;
  return m;
}
function startTest(key) {
  const T = TESTS[key], id = S.idea, c = T.cost(), why = T.req && T.req();
  if (why) return toast(why, 'bad');
  if (id.running.some(r => r.id === key)) return;
  if (T.founder && founderBusy()) return toast('You are already busy with another test.', 'bad');
  if (S.cash < c) return toast('Not enough cash.', 'bad');
  S.cash -= c; id.running.push({ id: key, end: S.day + T.days }); act('test', key);
  if (T.founder) {
    S.busy = { until: S.day + T.days, label: '🔬 ' + T.busy };
    if (typeof founderAway === 'function') founderAway(true);
    // 让离开有解释：出门前冒一句告别，toast 注明离开几天
    const fa = actors.find(x => x.emp.founder && !x.gone);
    if (fa && !fa.hiddenOut) fa.say(pick([`Back in ${T.days} day${T.days > 1 ? 's' : ''}!`, `${T.busy} — wish me luck 🔬`]), 3.5);
    log(`🚶 ${esc(S.founder)} left the office: ${T.busy.toLowerCase()}.`);
    toast(`🔬 ${T.n} started · results on day ${S.day + T.days} · ${esc(S.founder)} is out for ${T.days} day${T.days > 1 ? 's' : ''}`);
  } else toast(`🔬 ${T.n} started · results on day ${S.day + T.days}`);
  id.metrics.firstTest ??= S.day;
  log(`🔬 Started: ${T.n}${c ? ` (${money(c)})` : ''}. Results on day ${S.day + T.days}.`);
  sfx('pop'); dirty = true; save();
}
function finishTest(key) {
  const T = TESTS[key], id = S.idea, before = {}, lines = [];
  Object.keys(T.rev).forEach(k => before[k] = [...id.known[k]]);
  Object.entries(T.rev).forEach(([k, r]) => {
    const m = measureKey(k, r);
    if (key === 'interviews' && k === 'wtp') id.wtpSaid = m;
    const A = ASSUME[k], [lo, hi] = id.known[k];
    lines.push(`${A.ic} ${A.n}: <b>${A.f(lo)} – ${A.f(hi)}</b>`);
  });
  if (T.season) { id.seasonKnown = true; lines.push(`📅 Demand ${id.season.amp > .15 ? `peaks around ${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][id.season.peak]}${id.season.period === 6 ? ' and six months later' : ''}` : 'is steady all year'}`); }
  if (T.platform) { id.platformKnown = true; lines.push(`📵 Platform risk: <b>${lvl(id.platform)}</b>`); }
  if (key === 'presale' && id.wtpSaid && id.wtpSaid > id.truth.wtp * 1.1) id.lessons.mom = S.day;
  id.done[key] = (id.done[key] || 0) + 1;
  id.evidence.unshift({ d: S.day, kind: 'test', t: T.n, lines: lines.map(l => l.replace(/<[^>]+>/g, '')) });
  log(`🔬 ${T.n} results: ${lines.join(' · ')}`);
  sfx('good');
  const msg = `🔬 <b>${T.n.replace(/^\S+ /, '')} results.</b> ` + lines.join(' · ') + (S.profile === 'founder' ? '' : `<br><span class="note">${T.why}</span>`)
    + (S.profile !== 'player' ? `<br>📥 Ran this for real? Enter your actual result:<br>${Object.keys(T.rev).map(k => `<a class="rdl" data-act="realdata" data-k="${k}">${ASSUME[k].ic} ${ASSUME[k].n}</a>`).join('')}` : '');
  if (mentorOn() && !tutOn()) { if (MT.mode === 'tip') mentorHide(); mentorShow(msg, { ttl: 30, label: 'test results', skip: 'Open Validate', win: 'validate' }); }
  else toast(`🔬 ${T.n} results are in (🔬 Validate)`, 'good');
}
function ideaNewDay() {
  const id = S.idea; if (!id) return;
  id.running.filter(r => r.end <= S.day).forEach(r => finishTest(r.id));
  id.running = id.running.filter(r => r.end > S.day);
  if (S.busy && S.day >= S.busy.until) { S.busy = null; if (typeof founderAway === 'function') founderAway(false); }
  id.metrics.minCash = Math.min(id.metrics.minCash, S.cash);
  if (S.cash < 0) id.lessons.runway ??= S.day;
  if (S.day % 30 === 1 && id.season.amp > .15) {
    const f = seasonF();
    if (f > 1.15) toast('🌞 High season: more people are looking for you', 'good');
    else if (f < .85) { toast('🌧️ Low season: fewer leads this month', 'bad'); id.lessons.season ??= S.day; }
  }
  if (S.last && S.customers > 10 && S.last.churned > Math.max(1, S.last.won)) id.lessons.churn ??= S.day;
}

// ---------- challenges that come from this idea's weak points ----------
const IDEA_EVENTS = [
  { idea: true, cond: () => S.idea && TR().comp >= .5 && S.customers > 5, run() {
    const rival = pick(['Rivalry', 'CopyCat Co.', 'Nimbus', 'FastLane', 'BudgetBox']);
    post(`${rival} is basically {P} but cheaper 👀`, 'neg');
    modal(`⚔️ ${rival} cut prices by 30%`, `<p>A competitor in your crowded market is going after your customers with a big discount.</p>`, [
      { t: 'Match them (price −15%)', f() { S.price = Math.max(1, Math.round(S.price * .85)); dirty = true; } },
      { t: 'Out-build them (−30% build progress, +quality)', f() { S.devProg = Math.max(0, S.devProg - verCost() * .3); S.quality = Math.min(99, S.quality + 3); } },
      { t: 'Hold your price', sec: true, f() { const l = Math.round(S.customers * TR().comp * .08); S.customers -= l; log(`⚔️ Lost ${l} customers to ${rival}.`); } }]);
  } },
  { idea: true, cond: () => S.idea && TR().reg >= .35 && S.day > 5, run() {
    const knew = S.idea.done.legal, c = Math.round((500 + TR().reg * 4000) * (knew ? .5 : 1) / 50) * 50;
    modal('📋 A permit is required', `<p>A regulator says ${esc(S.name)} needs an extra permit to keep operating.${knew ? ' Your lawyer saw this coming, so it\'s cheaper.' : ''}</p>`, [
      { t: `Get it now (${money(c)})`, cost: c, f() { S.cash -= c; } },
      { t: 'Delay and hope', sec: true, f() { if (Math.random() < TR().reg) { const fine = c * 2; S.cash -= fine; toast(`📋 Fined ${money(fine)} for operating without the permit`, 'bad'); log(`📋 Regulatory fine: ${money(fine)}.`); } } }]);
  } },
  { idea: true, cond: () => S.idea && S.idea.platform >= .5 && S.day > 6 && !(S.idea.platHit > S.day), run() {
    modal('📵 A platform changed its rules', `<p>The platform ${esc(S.name)} depends on changed its terms overnight. Fewer people can find you until you adapt.</p>`, [
      { t: 'Adapt now (−40% build progress)', f() { S.devProg = Math.max(0, S.devProg - verCost() * .4); } },
      { t: 'Wait it out (−40% leads for 20 days)', sec: true, f() { S.idea.platHit = S.day + 20; } }]);
  } },
  { idea: true, cond: () => S.idea && TR().cycle >= 20 && S.pipeline > 4, run() {
    const v = Math.round(S.price * .15);
    modal('🏛️ A big deal is stuck in procurement', `<p>A large customer wants to buy, but their purchasing department keeps asking for paperwork.</p>`, [
      { t: `Offer 15% off to close now (−${money(v)}/mo)`, f() { S.customers++; S.cash -= v; S.pipeline = Math.max(0, S.pipeline - 1); toast('🏛️ Deal signed', 'good'); } },
      { t: 'Be patient', sec: true, f() { if (Math.random() < .5) { S.customers++; toast('🏛️ They signed after all', 'good'); } else toast('🏛️ The deal went cold', 'bad'); } }]);
  } },
  { idea: true, cond: () => S.idea && TR().churn >= .07 && S.customers >= 10 && !S.idea.done.exit, run() {
    modal('📉 Customers leave after the first month', `<p>Many new customers don't come back. An exit survey would tell you how bad it really is.</p>`, [
      { t: `Run an exit survey (${money(1332)})`, cost: 1332, f() { S.cash -= 1332; S.idea.done.exit = 1; measureKey('churn', [.3, 0, .06]); S.idea.evidence.unshift({ d: S.day, kind: 'test', t: '📉 Exit survey', lines: [`Monthly churn: ${ASSUME.churn.f(S.idea.known.churn[0])} – ${ASSUME.churn.f(S.idea.known.churn[1])}`] }); toast('📉 Survey done: churn range updated in 🔬 Validate'); } },
      { t: 'Ignore it', sec: true }]);
  } },
  { idea: true, good: true, cond: () => S.idea && TR().viral >= .15 && S.customers >= 10 && S.sat > .6, run() {
    const n = Math.max(1, rint(S.customers * TR().viral * .25)); for (let i = 0; i < n; i++) newCustomer(null); S.buzz += 8;
    post('Invited my whole team to {P} 🙌', 'pos');
    modal('📣 Your users are inviting friends', `<p>Word of mouth is kicking in: <b>${n}</b> new customers came from referrals this week.</p>`, [{ t: 'Love it' }]);
  } },
  { idea: true, cond: () => S.idea && TR().need < .3 && S.customers < 5 && S.day > 10, run() {
    modal('🤷 People like it, but don\'t buy', `<p>Visitors say nice things about ${esc(S.name)}, but very few pay. Maybe the problem isn't painful enough for them.</p>`, [
      { t: `Interview customers (${money(999)})`, cost: 999, f() { startTest('interviews'); } },
      { t: 'Keep going', sec: true }]);
  } },
];
EVENTS.push(...IDEA_EVENTS);

// ---------- knowledge bars (prior range, what you know now, the price you planned) ----------
const SRC_LABEL = { prior: 'assumed', test: 'tested', real: 'real data' };
/* [UI 适配层 Step 2] kRow 逻辑已抽取至 fw-adapter.js buildAssumeItem + fw-hud-menus.js renderAssumeItem 复用 */
function rValidate() {
  // 【UI 适配层 Step 2｜验证实验室窗口只读模型化】
  // 怎么考虑：原 rValidate() 直接读写 S.idea / S.profile / TESTS / AKEYS；
  // 做了什么改变：改为从 FWUI.winModel('validate') 读取结构化视图模型 m；
  // 为什么：验证实验室 UI 渲染与底层实验状态字段解耦，方便后续接入后端实验/市场验证数据。
  const m = typeof FWUI !== 'undefined' ? FWUI.winModel('validate') : null;
  if (!m || !m.hasIdea) return '<p class="note">This project was created before ideas had assumptions. Start a new project to test your idea.</p>';
  const run = m.running.map(r => `<div class="kv"><span>${r.name}</span><b>day ${r.end}</b></div>`).join('');
  let h = !m.isPlayerProfile ? '<div class="acts" style="margin-top:0"><button class="btn sec" data-act="realpick">📥 I have real data</button></div>' : '';
  h += run ? sec('val:run', 'Running', run) : '';
  h += sec('val:tests', 'Tests you can run', m.tests.map(t => `<div class="item"><div style="flex:1;min-width:0"><b>${t.n}</b>${t.doneCount ? ` <span class="src test">×${t.doneCount}</span>` : ''}<small>${esc(t.desc)} · ${t.days} day${t.days > 1 ? 's' : ''}${t.founder ? ' of your time' : ''}<br>Reveals: ${t.revNames.join(', ')}${t.season ? ', 📅 seasons' : ''}${t.platform ? ', 📵 platform risk' : ''}${t.why ? `<br>🔒 ${t.why}` : ''}</small></div>
      <button class="btn" data-act="test" data-k="${t.k}" ${t.going || t.why || t.busy ? 'disabled data-lock="1"' : `data-cost="${t.cost}"`}>${t.going ? '…' : t.cost ? money(t.cost) : 'Free'}</button></div>`).join(''));
  h += sec('val:know', 'What you know', `<p class="note" style="margin-top:0">Light bar: what you assumed at the start. Dark bar: what you know now. Narrow it with tests${m.isFounderProfile ? ' or real data (📄 Memo)' : ''}.</p>` + m.assumptions.map(a => renderAssumeItem(a, false)).join(''));
  return h;
}

// ---------- stress test: your current plan in 100 possible worlds ----------
const DESK_H = 9 * .5;   // average hours at the desk per day (calibrated against the live simulation)
function projectDay(eff, campEvery) {
  const H = DESK_H;
  S.devProg += eff.dev * H; S.polish = Math.min(verCost(), S.polish + eff.design * .9 * H);
  while (S.devProg >= verCost()) { const c = verCost(), pr = Math.min(1, S.polish / c); S.quality = Math.min(99, S.quality + (100 - S.quality) * (.10 + .14 * pr) * (1 + (TEAM.ps || 0) / 400)); S.devProg -= c; S.polish = 0; S.version++; S.buzz += 6; }
  S.buzz += eff.mkt * .45 * H; S.supportPts += eff.support * 1.6 * H;
  S.pipeline = Math.min(400, S.pipeline + leadsPerDay());
  const n = Math.min(S.pipeline, eff.sales * .7 * H / (1 + tv('cycle', 0) / 14));
  S.pipeline -= n; S.customers += rint(n * conv());
  if (campEvery && S.day % campEvery === 0) { S.cash -= campaignCost(); S.buzz += 10 * (S.office + 1) * camEff(); S.pipeline += camLeads(); }
  closeBooks(true); S.day++;
}
function teamEffs(st) {
  const out = { dev: 0, design: 0, sales: 0, mkt: 0, support: 0 };
  st.staff.forEach(e => out[e.role] += e.skill * (.6 + e.morale / 250) * (1 + deskBonus(e).eff));
  return out;
}
function stressTest(months, runs = 100, every) {
  const base = S, days = months * 30, res = [], rng = mulberry(base.idea.seed ^ 0x5bd1e995);
  const eff = teamEffs(base), campEvery = every ?? (base.campaigns ? clamp(Math.round(base.day / base.campaigns), 7, 60) : 0);
  const skel = JSON.stringify(base, (k, v) => ['log', 'feed', 'candidates', 'hist', 'netHist', 'evidence', 'stress'].includes(k) ? undefined : v);
  PROJ = true;
  try {
    for (let r = 0; r < runs; r++) {
      const st = JSON.parse(skel); st.hist = []; st.netHist = []; st.log = []; st.feed = [];
      AKEYS.forEach(k => st.idea.truth[k] = clampKey(k, sampleIn(st.idea.known[k], ASSUME[k], rng, false)));
      S = st; let dead = false, profit = null;
      for (let d = 0; d < days; d++) {
        projectDay(eff, campEvery);
        if (S.cash < 0) { if (++S.debtDays > S.cfg.grace) { dead = true; break; } } else S.debtDays = 0;
        if (profit == null && S.last && S.last.net > 0) profit = d;
      }
      res.push({ dead, mrr: dead ? 0 : mrr(), cust: S.customers, cash: S.cash, profit, black: !dead && S.netHist.slice(-30).reduce((a, b) => a + b, 0) > 0, t: { ...st.idea.truth } });
    }
  } finally { S = base; PROJ = false; }
  const q = p => { const a = res.map(x => x.mrr).sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * a.length))]; };
  const score = x => x.dead ? -1e9 + x.cash : x.mrr;
  const rank = arr => { const idx = arr.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]), r = []; idx.forEach(([, i], j) => r[i] = j); return r; };
  const ro = rank(res.map(score));
  const tornado = AKEYS.map(k => {
    const [lo, hi] = base.idea.known[k]; if (!(hi > lo * 1.02 + 1e-6)) return null;
    const rk = rank(res.map(x => x.t[k])), n = res.length, d2 = rk.reduce((s, v, i) => s + (v - ro[i]) ** 2, 0), rho = 1 - 6 * d2 / (n * (n * n - 1));
    const ok = res.filter(x => !x.dead), bad = res.filter(x => x.dead), med = a => { const s = a.map(x => x.t[k]).sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : null; };
    return { k, rho, ok: med(ok), bad: med(bad) };
  }).filter(Boolean).sort((a, b) => Math.abs(b.rho) - Math.abs(a.rho)).slice(0, 5);
  const prof = res.filter(x => x.profit != null).map(x => x.profit).sort((a, b) => a - b);
  const hist = Array(10).fill(0), mx = Math.max(1, ...res.map(x => x.mrr)); res.forEach(x => hist[Math.min(9, Math.floor(x.mrr / mx * 10))]++);
  return { months, runs, day: base.day, survival: res.filter(x => !x.dead).length / runs, black: res.filter(x => x.black).length / runs, p10: q(.1), p50: q(.5), p90: q(.9), profitMed: prof.length > runs / 2 ? prof[Math.floor(prof.length / 2)] : null, hist, mx, tornado };
}
function stressHTML() {
  const s = S.idea.stress;
  const btns = `<div class="lk-opts">${[6, 12, 24].map(m => `<button class="chip" data-act="stress" data-mo="${m}">▶ ${m} months</button>`).join('')}</div>`;
  if (!s) return `<p class="note" style="margin-top:0">Runs your current plan (team, price, campaigns) forward in 100 possible worlds, drawn from what you know now. The less you know, the wider the outcomes.</p>${btns}`;
  const w = 280, bh = 46, bw = w / 10, hm = Math.max(...s.hist, 1);
  const svg = `<svg viewBox="0 0 ${w} ${bh + 14}" width="100%" height="${bh + 14}" role="img" aria-label="Distribution of final MRR">${s.hist.map((v, i) => `<rect x="${i * bw + 1}" y="${bh - v / hm * bh}" width="${bw - 2}" height="${v / hm * bh}" rx="2" fill="${i === 0 ? '#e0573f' : '#2f7de1'}"/>`).join('')}<text x="0" y="${bh + 12}" font-size="9" fill="#66708a">${money(0)}</text><text x="${w}" y="${bh + 12}" font-size="9" fill="#66708a" text-anchor="end">${money(s.mx)}</text></svg>`;
  const tor = s.tornado.map(t => { const A = ASSUME[t.k], good = t.rho > 0; return `<div class="tor"><span>${A.ic} ${A.n}</span><i style="width:${Math.round(Math.abs(t.rho) * 100)}%;background:${good ? 'var(--good)' : 'var(--bad)'}"></i><small>${t.ok != null && t.bad != null ? `survivors ${A.f(t.ok)} · failures ${A.f(t.bad)}` : good ? 'higher is better' : 'lower is better'}</small></div>`; }).join('');
  return `<div class="grid2"><div>Survive ${s.months} months<b style="color:${s.survival >= .6 ? 'var(--good)' : s.survival >= .3 ? 'var(--warn)' : 'var(--bad)'}">${pct(s.survival)}</b></div><div>Median MRR<b>${money(s.p50)}</b></div></div>
    ${kvs('MRR range (P10 – P90)', `${money(s.p10)} – ${money(s.p90)}`)}${kvs('Profitable after (median)', s.profitMed != null ? s.profitMed + ' days' : 'not in most worlds')}
    ${svg}${riskHTML(s)}<div class="cat">What must be true</div>${tor || '<p class="note">Everything is already well known: nothing stands out.</p>'}
    <p class="note">Run on day ${s.day} with what you knew then. Test the top assumptions to narrow the outcome.</p>${btns}`;
}

function riskHTML(s) {   // the one assumption that matters most, with a way to test it or enter real data
  const t = s.tornado[0];
  if (!t || Math.abs(t.rho) < .2) return '<div class="risk"><p>🎯 No single assumption decides the outcome.</p></div>';
  const A = ASSUME[t.k], id = S.idea, tests = Object.entries(TESTS).filter(([, T]) => T.rev[t.k]).map(([, T]) => `<b>${T.n}</b>`);
  return `<div class="risk">${riskLines(t)}
    ${id.src[t.k] === 'real' ? '<small>You already have real data on it.</small>' : `${tests.length ? `<small>Tests that reveal it: ${tests.join(' ')}</small>` : ''}
    <div class="lk-opts">${tests.length ? '<button class="chip" data-w2="validate">🔬 Test it</button>' : ''}<button class="chip" data-act="realdata" data-k="${t.k}">📥 I have real data</button></div>`}</div>`;
}
function pickRealData() {
  modal('📥 Real data', `<p class="note">Which number did you measure in real life?</p><select id="rd-k">${AKEYS.map(k => `<option value="${k}">${ASSUME[k].ic} ${ASSUME[k].n}</option>`).join('')}</select>`, [
    { t: 'Next', f() { const k = document.getElementById('rd-k').value; setTimeout(() => addRealData(k)); } }, { t: 'Cancel', sec: true }]);
}

// ---------- real data, memo and lessons ----------
const REAL_SRC = { presale: ['Pre-sales / paying customers', .08], pilot: ['Pilot or beta', .1], landing: ['Landing page / ads test', .12], interviews: ['Customer interviews', .2], research: ['Market research', .25], other: ['Other', .2] };
function addRealData(k) {
  const A = ASSUME[k], cur = S.idea.real[k];
  const input = A.inp === 'lvl' ? `<select id="rd-v">${[['.15', 'Low'], ['.4', 'Medium'], ['.68', 'High'], ['.9', 'Very high']].map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>`
    : `<input type="number" id="rd-v" step="any" min="0" placeholder="${{ money: 'e.g. 25 (USD)', num: 'e.g. 4000', pct: 'e.g. 35 (%)', x: 'e.g. 1.2', days: 'e.g. 14' }[A.inp]}" value="${cur ? (A.inp === 'pct' ? +(cur.v * 100).toFixed(1) : A.inp === 'money' ? +curIn(cur.v).toFixed(2) : cur.v) : ''}">`;
  modal(`${A.ic} Real data: ${A.n}`, `<p class="note">${esc(A.help)} Enter what you measured in real life; the simulation will follow it.</p>
    <label class="f" for="rd-v">${A.inp === 'pct' ? 'Value (%)' : A.inp === 'money' ? 'Value (USD)' : 'Value'}</label>${input}
    <label class="f" for="rd-s">Where does it come from?</label><select id="rd-s">${Object.entries(REAL_SRC).map(([v, [l]]) => `<option value="${v}">${l}</option>`).join('')}</select>
    <label class="f" for="rd-n">Note (optional)</label><input type="text" id="rd-n" maxlength="140" placeholder="e.g. 9 of 15 cafés said yes; 3 paid a deposit">`, [
    { t: 'Save', f() {
      let v = +document.getElementById('rd-v').value; if (!(v >= 0) || document.getElementById('rd-v').value === '') return toast('Enter a value', 'bad');
      if (A.inp === 'pct') v /= 100;
      if (A.inp === 'money') v = curOut(v);   // 金额输入框按当前语言显示，存回内部口径
      const s = document.getElementById('rd-s').value, e = REAL_SRC[s][1], id = S.idea, note = document.getElementById('rd-n').value.trim();
      id.real[k] = { v, s, note, d: S.day }; id.src[k] = 'real';
      id.known[k] = A.log ? [clampKey(k, v / (1 + e)), clampKey(k, v * (1 + e))] : [clampKey(k, v - Math.max(e * v, A.abs ? .02 : 0)), clampKey(k, v + Math.max(e * v, A.abs ? .02 : 0))];
      id.truth[k] = clampKey(k, A.abs ? v + gauss() * e * v / 2 : v * (1 + gauss() * e / 2));   // the simulation now follows reality
      id.evidence.unshift({ d: S.day, kind: 'real', t: `${A.ic} ${A.n}: ${A.f(v)}`, lines: [REAL_SRC[s][0] + (note ? ' · ' + note : '')] });
      log(`📏 Real data: ${A.n} = ${A.f(v)} (${REAL_SRC[s][0]}).`); toast('📏 Real data saved: the simulation now follows it', 'good'); dirty = true;
    } }, { t: 'Cancel', sec: true }]);
}
const LESSONS = {
  mom: ['🗣️ Opinions aren\'t money', 'In interviews people said they would pay more than they did in the pre-sales test. Ask for money, not opinions.'],
  validate: ['🔬 Test before you scale', 'You hired before testing your riskiest assumption. Tests are cheaper than learning with salaries.'],
  runway: ['💸 Watch your runway', 'Cash went below zero. Runway = cash ÷ daily loss. Check it before every big decision.'],
  churn: ['🪣 The leaky bucket', 'You lost more customers than you won on some days. Growth doesn\'t stick until churn is under control.'],
  season: ['📅 Seasons are real', 'Demand dropped in the low season. Save cash in the good months.'],
  surprise: ['🎲 Reality surprises', 'At least one test landed outside your starting range. That\'s normal, and it\'s why you test.'],
};
function decisions() {
  const id = S.idea, m = id.metrics, h1 = S.milestones.h1;
  return [['First test', m.firstTest != null ? 'day ' + m.firstTest : 'never'], ['First hire', h1 ? 'day ' + h1 : '—'],
    ['Tested before hiring', m.firstTest != null && (!h1 || m.firstTest <= h1) ? '✔ yes' : '✖ no'], ['Lowest cash', money(m.minCash)],
    ['Assumptions tested / real', `${AKEYS.filter(k => id.src[k] === 'test').length} / ${AKEYS.filter(k => id.src[k] === 'real').length} of ${AKEYS.length}`]];
}
function memoMarkdown() {
  const id = S.idea, fnd = S.profile === 'founder', s = id.stress, [V] = vals();
  let t = `# ${S.name}: ${fnd ? 'Investor memo' : 'Learning report'}\n\n> ${S.pitch || ''}\n\n**Problem:** ${S.problem || '—'}  \n**Customer:** ${S.customer || '—'}  \n**Model:** ${I().n} · ${id.aud.toUpperCase()}\n\n`;
  t += `## Key assumptions\n\n| Assumption | Assumed at start | Known now | Source |\n|---|---|---|---|\n` + AKEYS.map(k => { const A = ASSUME[k]; return `| ${A.n} | ${A.f(id.prior[k][0])} – ${A.f(id.prior[k][1])} | ${A.f(id.known[k][0])} – ${A.f(id.known[k][1])} | ${SRC_LABEL[id.src[k] || 'prior']}${id.real[k]?.note ? ': ' + id.real[k].note : ''} |`; }).join('\n') + '\n\n';
  if (id.evidence.length) t += `## Evidence\n\n` + id.evidence.map(e => `- Day ${e.d} · ${e.kind === 'real' ? '📏 Real' : '🔬 Simulated test'}: ${e.t}. ${e.lines.join('; ')}`).join('\n') + '\n\n';
  if (s) t += `## Stress test (${s.months} months, ${s.runs} worlds)\n\n- Survival: ${pct(s.survival)}\n- MRR P10 / median / P90: ${money(s.p10)} / ${money(s.p50)} / ${money(s.p90)}\n- What must be true: ${s.tornado.map(x => ASSUME[x.k].n).join(', ')}\n\n`;
  t += `## Founder decisions\n\n` + decisions().map(([a, b]) => `- ${a}: ${b}`).join('\n') + '\n\n';
  const ls = Object.keys(id.lessons); if (ls.length) t += `## Lessons\n\n` + ls.map(l => `- ${LESSONS[l][0]}: ${LESSONS[l][1]}`).join('\n') + '\n\n';
  t += `## Simulated metrics (day ${S.day})\n\n- MRR ${V.mrr} · ${V.cust} customers · satisfaction ${V.sat} · team ${V.team} · valuation ${V.val}\n\n_Simulated in Still in Business (${PRESET_LABEL[S.preset]}). Simulated results are not real results and this is not an investment offer._\n`;
  return t;
}
function copyMemo() {
  const txt = memoMarkdown();
  try { navigator.clipboard.writeText(trMD(txt)).then(() => toast('📋 Memo copied (Markdown)'), () => toast('Could not copy. Your browser blocked the clipboard.', 'bad')); }
  catch { toast('Could not copy. Your browser blocked the clipboard.', 'bad'); }
}
function printMemo() { printMarkdown(memoMarkdown()); }

// =====================================================================
// CAREER LAYER: turn play into proof (scout track record, standardized challenges, skills profile, deck)
// Offline for now: records live in this browser and are ready to sync when the online portal launches.
// =====================================================================
// [已注释] TRIAL_KEY / PROFILE_KEY 存储键：固定挑战赛 TRIALS 与个人求职门户 Profile 已停用
// 保留 SCOUT_KEY 以维持 Scout 侦察模式正常运行。
const SCOUT_KEY = STORE + '-scout';
const TRIAL_KEY = STORE + '-trials'; // 挑战赛成绩（奖牌/次数/最佳）：Profile 能力雷达 execution 维度与本地挑战页共同消费。
function trMD(md) {   // translate a Markdown export (memo / deck / CV / pitch) line by line; headings, table cells and comma lists go through tr(), structure is kept
  if (LANG === 'en') return md;
  const noLat = s => !/[A-Za-z]/.test(s.replace(/[¥$][\d,]+(?:\.\d+)?[kMB]/g, '').replace(/\bP\d+\b/g, '').replace(/Brier/g, ''));   // ¥40.0k / $6.0k suffixes, P10/P90 and Brier are intentional Latin in translated lines
  const trLine = l => {
    if (!/[A-Za-z]/.test(l)) return l;
    if (l.startsWith('|')) return l.split('|').map(c => tr(c)).join('|');
    const r = tr(l);
    if (r !== l && noLat(r)) return r.replace(/, /g, '，');
    const lat = s => (s.replace(/[¥$][\d,]+(?:\.\d+)?[kMB]/g, '').replace(/\bP\d+\b/g, '').replace(/Brier/g, '').match(/[A-Za-z]/g) || []).length;
    for (const sep of [', ', '; ']) {
      if (l.includes(sep)) {
        const ps = l.split(sep), rs = ps.map(p => tr(p));
        if (rs.some((x, i) => x !== ps[i])) { const joined = rs.join(sep === ', ' ? '，' : '；'); if (lat(joined) < lat(r)) return joined; }
      }
    }
    return r;
  };
  return md.split('\n').map(trLine).join('\n');
}
function printMarkdown(md, slides) {
  md = trMD(md);
  const el = document.getElementById('printMemo');
  el.classList.toggle('slides', !!slides);
  el.innerHTML = md.split('\n').map(l => l.startsWith('# ') ? `<h1>${esc(l.slice(2))}</h1>` : l.startsWith('## ') ? `<h2>${esc(l.slice(3))}</h2>` : l.startsWith('|---') ? '' : l.startsWith('|') ? `<div class="pr-row">${l.split('|').slice(1, -1).map(c => `<span>${esc(c.trim())}</span>`).join('')}</div>` : l.startsWith('- ') ? `<p>• ${esc(l.slice(2))}</p>` : l.trim() ? `<p>${esc(l.replace(/[*_>]/g, ''))}</p>` : '').join('');
  document.body.classList.add('printing');
  setTimeout(() => { try { print(); } catch { toast('Printing is blocked here. Use the copy button instead.', 'bad'); } document.body.classList.remove('printing'); }, 50);
}
function copyText(txt, what) {
  try { navigator.clipboard.writeText(trMD(txt)).then(() => toast(`📋 ${what} copied`), () => toast('Could not copy. Your browser blocked the clipboard.', 'bad')); }
  catch { toast('Could not copy. Your browser blocked the clipboard.', 'bad'); }
}
const withState = (st, fn) => { const keep = S; S = st; try { return fn(); } finally { S = keep; } };

// ---------------------------------------------------------------------
// 🕵️ SCOUT MODE: evaluate startups like a VC; the simulation knows the truth, so your judgment is measurable
// ---------------------------------------------------------------------
const NAME_A = ['Nova', 'Loop', 'Kite', 'Bloom', 'Pulse', 'Orbit', 'Mint', 'Hive', 'Quill', 'Tidy', 'Spark', 'Fable', 'Ember', 'Lumen', 'Bolt', 'Sprout', 'Atlas', 'Cove'];
const NAME_B = ['ly', 'io', ' Labs', ' Hub', 'Go', 'Box', 'Mate', ' AI', 'Pay', 'Kit', 'Nest', 'Wise'];
const WHO = { b2c: ['students', 'new parents', 'freelancers', 'runners', 'home cooks', 'pet owners', 'gamers', 'travelers', 'retirees'], b2b: ['restaurants', 'dental clinics', 'law firms', 'gyms', 'schools', 'logistics companies', 'real-estate agents', 'hotels', 'farms'] };
const DOES = { saas: ['plan their week', 'track spending', 'book appointments', 'manage invoices', 'train new staff', 'stay on budget'], ecommerce: ['get healthy snacks delivered', 'buy eco-friendly supplies', 'find second-hand gear', 'order custom merch'], food: ['eat well on a budget', 'grab specialty coffee fast', 'order plant-based lunches', 'cater their events'], services: ['grow on social media', 'hire vetted freelancers', 'cut their energy bills', 'fix their websites'] };
const TICKET = 666000, FUND = 3330000;
function blankState(f, cfg) {
  return { name: f.name, pitch: f.pitch || '', problem: '', customer: '', industry: f.industry, cfg, preset: 'challenger', mult: 1, cash: cfg.cash, price: f.price, customers: 0, pipeline: 0, buzz: 6, quality: 12, version: 0, devProg: 0, polish: 0, supportPts: 0, coverage: 1, sat: .6,
    office: 0, furn: [], staff: [], day: 1, min: 540, netHist: [], hist: [], streak: 0, last: null, totalRev: 0, debtDays: 0, loan: null, taxAcc: 0, taxPaid: 0, equity: 100, campaigns: 0, milestones: {}, profile: 'learner', busy: null, log: [], feed: [], once: {}, offers: {} };
}
function teamMember(role, skill, founder) {
  return { id: Math.floor(Math.random() * 1e9), name: pick(NAMES_BY_ROLE[role] || NAMES), role, skill, founder, salary: founder ? 0 : Math.round(ROLES[role].base * COUNTRIES.global.sal * (.55 + skill * .25) / 10) * 10, energy: 100, morale: 70 + Math.round(rand(0, 20)), desk: null, ...look() };
}
function makeCase() {
  for (let tries = 0; tries < 30; tries++) {
    const ind = pick(Object.keys(INDUSTRIES)), aud = Math.random() < .35 ? 'b2b' : 'b2c', B = BENCH[ind + '-' + aud];
    const f = { industry: ind, aud, profile: 'learner', price: Math.max(1, Math.round(geo(B.wtp) * rand(.6, 1.4))) };
    INTAKE.filter(q => q.o).forEach(q => f['q_' + q.k] = pick(q.o)[0]);
    f.ch = [...CHANNELS].sort(() => Math.random() - .5).slice(0, 2).map(c => c[0]);
    f.name = pick(NAME_A) + pick(NAME_B);
    const who = pick(WHO[aud]), what = pick(DOES[ind]);
    f.pitch = { saas: `${aud === 'b2b' ? 'Software' : 'An app'} that helps ${who} ${what}`, ecommerce: `An online store where ${who} can ${what}`, food: `A food concept that lets ${who} ${what}`, services: `An agency that helps ${who} ${what}` }[ind];
    const cfg = { ...PRESETS.challenger.cfg, events: 'off', cash: Math.round(rand(25, 140) * 6.66) * 1000 };
    const st = blankState(f, cfg);
    const founders = Math.random() < .5 ? 1 : 2;
    for (let i = 0; i < founders; i++) st.staff.push(teamMember(i ? pick(['sales', 'mkt']) : 'dev', 2 + Math.floor(Math.random() * 4), true));
    for (let i = Math.floor(Math.random() * 5); i > 0; i--) st.staff.push(teamMember(pick(Object.keys(ROLES)), 1 + Math.floor(Math.random() * 4), false));
    st.office = st.staff.length > 4 ? 1 : 0;
    st.idea = buildIdea(f, cfg);
    const ok = withState(st, () => {
      AKEYS.forEach(k => { if (Math.random() < .35) measureKey(k, [.5, 0, .1]); });   // what the founders already tested
      st.idea.lessons = {};
      const eff = teamEffs(st), days = 60 + Math.floor(Math.random() * 60);
      for (let d = 0; d < days; d++) { projectDay(eff, 14); if (S.cash < 0 && ++S.debtDays > 3) return false; }
      return S.customers > 0;
    });
    if (!ok) continue;
    const net30 = st.netHist.slice(-30), avg = net30.reduce((a, b) => a + b, 0) / Math.max(1, net30.length), m = withState(st, () => mrr());
    const raise = Math.round(Math.max(266400, avg < 0 ? -avg * 200 : 799200) / 10000) * 10000;
    const h = st.hist, g = h.length > 31 && h[h.length - 31] > 0 ? h[h.length - 1] / h[h.length - 31] - 1 : 0;
    const pClose = clamp(.25 + g * .6 + (avg >= 0 ? .2 : 0) + st.quality / 300, .15, .85);   // investors back traction
    const pre = Math.round(Math.max(2664000, m * 12 * rand(4, 10)) / 50000) * 50000;
    const top = withState(st, () => stressTest(12, 40)).tornado.slice(0, 2).map(t => t.k);
    return { st, raise, pre, burn: avg, risk: top, mrr0: m, pClose };
  }
  return null;
}
function newDealFlow() {
  const cases = [], names = new Set(); for (let i = 0; i < 12 && cases.length < 5; i++) { const c = makeCase(); if (c && !names.has(c.st.name)) { names.add(c.st.name); cases.push(c); } }
  const rec = store.get(SCOUT_KEY) || { history: [] };
  rec.round = { cases, revealed: false, created: Date.now() }; store.set(SCOUT_KEY, rec);
  showHome();
}
function revealDeals() {
  const rec = store.get(SCOUT_KEY), r = rec.round;
  const inv = [...homebox.querySelectorAll('[data-inv]')].map(el => el.checked), ps = [...homebox.querySelectorAll('[data-p]')].map(el => +el.value / 100), rk = [...homebox.querySelectorAll('[data-rk]')].map(el => el.value);
  if (inv.filter(Boolean).length * TICKET > FUND) return toast(`Your fund has ${money(FUND)}: invest in up to ${FUND / TICKET} startups`, 'bad');
  r.cases.forEach((c, i) => {
    const st = JSON.parse(JSON.stringify(c.st)), closes = inv[i] || Math.random() < (c.pClose ?? .55);
    const out = withState(st, () => {
      if (closes) S.cash += c.raise;
      const eff = teamEffs(S);
      for (let d = 0; d < 360; d++) { projectDay(eff, 14); if (S.cash < 0 && ++S.debtDays > 3) return { alive: false, mrr: 0, val: 0, cust: S.customers }; }
      return { alive: true, mrr: mrr(), val: valuation(), cust: S.customers };
    });
    const own = TICKET / (c.pre + c.raise);
    Object.assign(c, { p: ps[i], inv: inv[i], pick: rk[i], closes, out, value: inv[i] ? (out.alive ? own * out.val : 0) : 0, brier: (ps[i] - (out.alive ? 1 : 0)) ** 2, riskHit: c.risk.includes(rk[i]) });
  });
  const invested = r.cases.filter(c => c.inv).length * TICKET, back = r.cases.reduce((s, c) => s + c.value, 0);
  r.revealed = true; r.brier = r.cases.reduce((s, c) => s + c.brier, 0) / r.cases.length; r.multiple = invested ? back / invested : null;
  r.riskAcc = r.cases.filter(c => c.riskHit).length / r.cases.length; r.meanP = r.cases.reduce((s, c) => s + c.p, 0) / r.cases.length; r.alive = r.cases.filter(c => c.out.alive).length / r.cases.length;
  rec.history.push({ d: Date.now(), n: r.cases.length, brier: r.brier, multiple: r.multiple, riskAcc: r.riskAcc, meanP: r.meanP, alive: r.alive });
  store.set(SCOUT_KEY, rec); sfx('fanfare'); showHome();
}
function scoutStats() {
  const h = (store.get(SCOUT_KEY) || { history: [] }).history, n = h.reduce((s, x) => s + x.n, 0);
  if (!n) return { n: 0 };
  const recent = h.slice(-6), brier = recent.reduce((s, x) => s + x.brier * x.n, 0) / recent.reduce((s, x) => s + x.n, 0);
  const risk = recent.reduce((s, x) => s + x.riskAcc * x.n, 0) / recent.reduce((s, x) => s + x.n, 0);
  const mults = h.filter(x => x.multiple != null).map(x => x.multiple), mult = mults.length ? mults.reduce((a, b) => a + b, 0) / mults.length : null;
  const score = Math.round(clamp((1 - brier / .25) * 75 + risk * 25, 0, 100));
  const level = n >= 30 && score >= 75 ? '🏛️ Partner' : n >= 15 && score >= 65 ? '🎯 Senior scout' : n >= 5 ? '🔍 Scout' : '🌱 Rookie scout';
  return { n, brier, risk, mult, score, level };
}
function dealCard(c, i, revealed) {
  const st = c.st, id = st.idea, m = c.mrr0, tested = AKEYS.filter(k => id.src[k] === 'test');
  const runway = c.burn < 0 ? Math.floor(st.cash / -c.burn) + ' days' : 'profitable';
  const team = st.staff.map(e => `${ROLES[e.role].e}${e.founder ? '⭐' : ''}${'★'.repeat(e.skill)}`).join(' ');
  let h = `<div class="deal"><div class="dh"><b>${esc(st.name)}</b><span class="diff d-student">${INDUSTRIES[st.industry].n.split(' (')[0]} · ${id.aud.toUpperCase()}</span></div>
    <p class="dp">"${esc(st.pitch)}"</p>
    <div class="grid3"><div>MRR<b>${money(m)}</b></div><div>Customers<b>${st.customers}</b></div><div>Runway<b>${runway}</b></div><div>Cash<b>${money(st.cash)}</b></div><div>Price<b>${money(st.price)}</b></div><div>Day<b>${st.day}</b></div></div>
    ${st.hist.length > 2 ? sparkline(st.hist.slice(-45), 300, 46).replace(/<div class="kv">[\s\S]*$/, '') : ''}
    <p class="note" style="margin:4px 0">Team: ${team}</p>
    <div class="ev">${tested.length ? tested.map(k => `<span class="src test" title="${esc(ASSUME[k].help)}">${ASSUME[k].ic} ${ASSUME[k].n}: ${ASSUME[k].f(id.known[k][0])}–${ASSUME[k].f(id.known[k][1])}</span>`).join(' ') : '<span class="note">No validation evidence yet.</span>'}</div>
    <p class="ask">Raising <b>${money(c.raise)}</b> at <b>${money(c.pre)}</b> pre-money</p>`;
  if (!revealed) h += `<label class="f">Chance it survives 12 months: <b data-pv="${i}">50%</b></label><input type="range" min="0" max="100" step="5" value="50" data-p="${i}" aria-label="Survival chance for ${esc(st.name)}">
    <label class="f">Biggest risk</label><select data-rk="${i}">${AKEYS.map(k => `<option value="${k}">${ASSUME[k].ic} ${ASSUME[k].n}</option>`).join('')}</select>
    <label class="chk" style="margin-top:8px"><input type="checkbox" data-inv="${i}"> <span>Invest ${money(TICKET)} (${(TICKET / (c.pre + c.raise) * 100).toFixed(1)}%)</span></label>`;
  else {
    const o = c.out;
    h += `<div class="res ${o.alive ? 'ok' : 'bad'}"><b>${o.alive ? '✔ Alive after 12 months' : '✖ Shut down'}</b>${o.alive ? ` · MRR ${money(o.mrr)} · worth ${money(o.val)}` : ''}${c.closes ? '' : ' · round failed'}</div>
      <p class="note">You said <b>${Math.round(c.p * 100)}%</b> · score ${(1 - c.brier).toFixed(2)} · biggest risk: you said ${ASSUME[c.pick].n.toLowerCase()}, it was <b>${c.risk.map(k => ASSUME[k].n.toLowerCase()).join(' / ')}</b> ${c.riskHit ? '✔' : '✖'}${c.inv ? ` · your ${money(TICKET)} → <b>${money(c.value)}</b>` : ''}</p>`;
  }
  return h + '</div>';
}
function scoutHTML() {
  const rec = store.get(SCOUT_KEY) || { history: [] }, r = rec.round, s = scoutStats();
  let h = `<div class="pcard"><div><b>🕵️ Scout mode</b><p class="note" style="margin:2px 0 0">Evaluate startups like a venture fund. The simulation knows how each one really ends, so your judgment gets a measurable track record.</p></div></div>`;
  if (s.n) h += `<div class="grid3"><div>Level<b>${s.level}</b></div><div>Scout score<b>${s.score}/100</b></div><div>Startups judged<b>${s.n}</b></div><div>Accuracy (Brier)<b>${s.brier.toFixed(3)}</b></div><div>Risk spotting<b>${pct(s.risk)}</b></div><div>Fund multiple<b>${s.mult != null ? s.mult.toFixed(2) + '×' : '—'}</b></div></div>
    <p class="note">Brier score: 0 is perfect, 0.25 is a coin flip. Lower is better.</p>`;
  if (!r || r.revealed) {
    if (r && r.revealed) {
      const msg = r.meanP - r.alive > .15 ? 'You were <b>too optimistic</b>: fewer startups survived than you expected.' : r.alive - r.meanP > .15 ? 'You were <b>too pessimistic</b>: more startups survived than you expected.' : 'Your expectations were <b>well calibrated</b>.';
      h += `<h4>Last deal flow: 12 months later</h4><p class="note">${msg} Accuracy ${r.brier.toFixed(3)} · risks spotted ${pct(r.riskAcc)}${r.multiple != null ? ` · fund multiple <b>${r.multiple.toFixed(2)}×</b>` : ''}.</p><div class="deals">${r.cases.map((c, i) => dealCard(c, i, true)).join('')}</div>`;
    }
    h += `<div class="mbtns"><button class="btn go" data-x="deals">🃏 New deal flow (5 startups)</button></div>`;
  } else {
    h += `<h4>Your deal flow</h4><p class="note">You manage a ${money(FUND)} fund. For each startup: estimate its chance of surviving a year, name its biggest risk, and invest ${money(TICKET)} in up to ${FUND / TICKET}. Then jump 12 months ahead.</p>
      <div class="deals">${r.cases.map((c, i) => dealCard(c, i, false)).join('')}</div><div class="mbtns"><button class="btn go" data-x="reveal">⏩ Fast-forward 12 months</button></div>`;
  }
  return h;
}

// [已删: FW 5 关固定挑战剧本 TRIALS 与 FW- 回放校验码（TRIALS / trialHire / startTrial / checkTrial / trialCode / finishTrial / trialsHTML）]
// 硬编码单机挑战关已停用；下方保留空实现兼容调用点。   // 挑战模式决策录屏（campaign/price 等统一入口）

// ---------------------------------------------------------------------
// ⚡ TEST MY IDEA: one line, a business model and a price → the Memo's stress test in under a minute
// ---------------------------------------------------------------------
// [已注释] 原作者个人官网外链 URL：移除外部门户导流，保留本地 1 分钟想法快测功能
// const SITE = 'https://tobeficv.github.io/founders-way/';
const MODELS = Object.keys(INDUSTRIES).flatMap(i => ['b2c', 'b2b'].map(a => [i, a]));
const benchOf = m => BENCH[m.replace(':', '-')];
function quickPanel(prev) {
  const p = prev || {}, sel = p.model || 'saas:b2c';
  titlePanel('⚡ Test my idea', `<p class="note" style="margin-top:0">Describe your startup in one line. I'll run it through 100 possible futures and show you the assumption that decides whether it lives.</p>
    <label class="f" for="qIdea">Your idea</label><input type="text" id="qIdea" maxlength="120" placeholder="e.g. An app that helps runners find training partners" value="${esc(p.idea || '')}">
    <label class="f" for="qModel">Business model</label><select id="qModel">${MODELS.map(([i, a]) => `<option value="${i}:${a}"${sel === i + ':' + a ? ' selected' : ''}>${INDUSTRIES[i].n} · ${a === 'b2b' ? 'for businesses' : 'for consumers'}</option>`).join('')}</select>
    <label class="f" for="qPrice">Your price (USD per customer per month)</label><input type="number" id="qPrice" min="1" step="any" value="${p.price ? +curIn(p.price).toFixed(2) : ''}"><small class="note" id="qTyp"></small>
    ${['scale', 'pain'].map(k => { const q = INTAKE.find(x => x.k === k); return `<label class="f" for="q_${k}">${q.q}</label><select id="q_${k}">${q.o.map(([v, l]) => `<option value="${v}"${(p['q_' + k] || q.d) === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`; }).join('')}
    <div class="mbtns"><button class="btn go" id="qRun">🎲 Run 100 futures</button></div>`);
  const qModel = document.getElementById('qModel');
  const typ = () => { const B = benchOf(qModel.value); document.getElementById('qTyp').textContent = tr(`Typical for this model: ${money(B.wtp[0])} – ${money(B.wtp[1])}`); document.getElementById('qPrice').placeholder = Math.max(1, Math.round(curIn(geo(B.wtp)))); };
  qModel.onchange = typ; typ();
  document.getElementById('qRun').onclick = ev => {
    const idea = document.getElementById('qIdea').value.trim(); if (!idea) return toast('Write your idea in one line first', 'bad');
    const [industry, aud] = qModel.value.split(':'), B = benchOf(qModel.value);
    const q = { idea, model: qModel.value, price: curOut(+document.getElementById('qPrice').value) || Math.round(geo(B.wtp)), q_scale: document.getElementById('q_scale').value, q_pain: document.getElementById('q_pain').value };
    q.f = { industry, aud, price: q.price, q_scale: q.q_scale, q_pain: q.q_pain, pitch: idea, profile: 'founder' };
    ev.target.textContent = tr('⏳ Simulating 100 futures…'); ev.target.disabled = true;
    setTimeout(() => { quickRun(q); quickResult(q); track('quick-run', 'Test my idea: run ' + q.model); }, 30);
  };
}
function quickRun(q) {   // a typical pre-seed plan: you plus a marketer (a salesperson for B2B), $60k and a campaign every month; the market itself is neutral (the benchmarks already lean pessimistic)
  const cfg = { ...PRESETS.founder.cfg, events: 'off', lead: 1, conv: 1, churn: 1, market: 1, grace: 30, cash: 399600 }, b2b = q.f.aud === 'b2b';
  if (!q.f.ch) q.f.ch = b2b ? ['sales', 'partners'] : ['ads', 'community'];   // companies are sold to directly; people are reached by ads
  const st = blankState({ ...q.f, name: 'Quick' }, cfg);
  st.staff.push(teamMember('dev', 3, true), teamMember(b2b ? 'sales' : 'mkt', 3, false));
  st.idea = buildIdea(q.f, cfg); q.seed = st.idea.seed;
  q.s = withState(st, () => stressTest(12, 100, 30));
}
function riskLines(t) {
  const A = ASSUME[t.k];
  return `<p>🎯 Your biggest risk: <b>${A.ic} ${A.n}</b></p><small>It explains about ${Math.round(t.rho * t.rho * 100)}% of the difference between the worlds that make it and the ones that don't.</small>`;
}
function quickResult(q) {
  const s = q.s, n = Math.round(s.black * 100), col = n >= 60 ? 'var(--good)' : n >= 30 ? 'var(--warn)' : 'var(--bad)', top = s.tornado[0];
  const dots = Array.from({ length: 100 }, (_, i) => `<i class="${i < n ? 'ok' : ''}"></i>`).join('');
  titlePanel('⚡ 100 futures for your idea', `<p class="qidea">"${esc(q.idea)}"</p>
    <div class="qbig"><b style="color:${col}">${n}</b><span>of 100 futures are profitable after a year</span></div><div class="qdots" aria-hidden="true">${dots}</div>
    <div class="grid2"><div>Still in business after a year<b>${pct(s.survival)}</b></div><div>Median MRR after 12 months<b>${money(s.p50)}</b></div></div>
    <div class="risk">${top && Math.abs(top.rho) >= .2 ? riskLines(top) : '<p>🎯 No single assumption decides the outcome.</p>'}</div>
    ${s.tornado.length > 1 ? `<div class="cat">What must be true</div>${s.tornado.slice(0, 3).map(t => `<p class="note" style="margin:2px 0">${ASSUME[t.k].ic} <b>${ASSUME[t.k].n}</b> · ${t.rho > 0 ? 'higher is better' : 'lower is better'}</p>`).join('')}` : ''}
    <p class="note">Simulated plan: you plus a marketer (a salesperson if you sell to businesses), $60k and a campaign every month. Profitable means the last month closed with a profit. The ranges come from public benchmarks for this business model, with the pessimistic lean real founders need. It's a simulation, not a forecast.</p>
    <div class="mbtns qacts"><button class="btn" id="qCard">📤 Share card</button><button class="btn sec" id="qText">📋 Copy text</button><button class="btn go" id="qPlay">▶ Play it out</button><button class="btn sec" id="qAgain">↺ Another idea</button></div>`);
  document.getElementById('qCard').onclick = () => { shareCard(q); track('quick-card', 'Test my idea: share card'); };
  document.getElementById('qText').onclick = () => { copyText(quickText(q), 'Text'); track('quick-text', 'Test my idea: copy text'); };
  document.getElementById('qAgain').onclick = () => quickPanel(q);
  document.getElementById('qPlay').onclick = () => {
    track('quick-play', 'Test my idea: play it out');
    ui.profile = 'founder'; ui.introSeen = true; saveUI(); tset.hidden = true; hideTitle();
    newProject({ ...q.f, name: tr('My startup'), founder: 'You', problem: '', customer: '', seed: q.seed }, { ...PRESETS.founder.cfg }, 'founder'); save();
  };
}
const quickRisk = q => { const t = q.s.tornado[0]; return t && Math.abs(t.rho) >= .2 ? tr(ASSUME[t.k].n) : null; };
function quickText(q) {
  const n = Math.round(q.s.black * 100), r = quickRisk(q);
  // [已注释] 移除外链 ${SITE}?try 导流后缀：不保留外部个人官网导流链接
  return [tr(`My startup idea is profitable in ${n}/100 simulated futures`) + ' 🎲', r ? '🎯 ' + tr(`Biggest risk: ${r}`) : ''].filter(Boolean).join('\n');
}
function wrapLines(ctx, text, w, max) {
  const out = []; let line = '';
  for (const word of text.split(/\s+/)) { const t = line ? line + ' ' + word : word; if (ctx.measureText(t).width > w && line) { out.push(line); line = word; } else line = t; }
  if (line) out.push(line);
  if (out.length > max) { out.length = max; out[max - 1] = out[max - 1].replace(/\s*\S*$/, '') + '…'; }
  return out;
}
function drawCard(q) {   // 1200×630: the size social networks use for link previews
  const c = document.createElement('canvas'); c.width = 1200; c.height = 630;
  const x = c.getContext('2d'), n = Math.round(q.s.black * 100), col = n >= 60 ? '#3fbf7f' : n >= 30 ? '#f0b53c' : '#e0573f';
  const g = x.createLinearGradient(0, 0, 1200, 630); g.addColorStop(0, '#16213d'); g.addColorStop(1, '#25335a'); x.fillStyle = g; x.fillRect(0, 0, 1200, 630);
  x.fillStyle = '#f0b53c'; x.font = "700 30px 'Pixelify Sans', monospace"; x.fillText(tr("STILL IN BUSINESS"), 64, 82);
  x.fillStyle = '#fff'; x.font = '800 38px Nunito, sans-serif';
  wrapLines(x, '“' + q.idea + '”', 620, 3).forEach((l, i) => x.fillText(l, 64, 158 + i * 50));
  x.fillStyle = col; x.font = '900 150px Nunito, sans-serif'; x.fillText(String(n), 60, 445);
  const nw = x.measureText(String(n)).width;
  x.fillStyle = '#c9d3ea'; x.font = '700 32px Nunito, sans-serif';
  wrapLines(x, tr('of 100 futures are profitable after a year'), 600 - nw, 2).forEach((l, i) => x.fillText(l, 84 + nw, 385 + i * 40));
  const r = quickRisk(q);
  if (r) { x.fillStyle = '#fff'; x.font = '700 30px Nunito, sans-serif'; x.fillText('🎯 ' + tr(`Biggest risk: ${r}`), 64, 520); }
  for (let i = 0; i < 100; i++) {
    const px = 760 + (i % 10) * 38, py = 130 + Math.floor(i / 10) * 38;
    x.fillStyle = i < n ? col : 'rgba(255,255,255,.14)'; x.beginPath(); if (x.roundRect) x.roundRect(px, py, 30, 30, 6); else x.rect(px, py, 30, 30); x.fill();
  }
  // [已注释] 分享图底部原作者个人网站 URL：移除外部个人门户导流
  x.fillStyle = '#9fb0d6'; x.font = '700 24px Nunito, sans-serif'; x.fillText(tr('Test your idea in 60 seconds'), 64, 590);
  return c;
}
async function shareCard(q) {
  const blob = await new Promise(r => drawCard(q).toBlob(r, 'image/png')), file = new File([blob], 'still-in-business-idea.png', { type: 'image/png' });
  try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], text: quickText(q) }); return; } }
  catch (e) { if (e.name === 'AbortError') return; }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = file.name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  copyText(quickText(q), 'Text'); toast('🖼️ Card saved. The text is copied too: paste it with the image', 'good');
}

// 📅 DAILY（已恢复）：每日三选一猜生死——纯客户端模拟（withState 在案例状态上预演 360 天），
// 与玩家存档/服务端账本无关，server 模式亦可玩。入口=标题槽位注册表 daily 条目（feature: daily）。
// ---------------------------------------------------------------------
// 📅 DAILY: three startups, the same for everyone today. Will each one be alive in 12 months?
// ---------------------------------------------------------------------
const DAILY_KEY = STORE + '-daily', DAILY0 = Date.UTC(2026, 10, 5);
const dailyNo = () => Math.floor((Date.now() - DAILY0) / 864e5) + 1;   // UTC days, so everyone gets the same three
function seeded(seed, fn) { const keep = Math.random; Math.random = mulberry(seed); try { return fn(); } finally { Math.random = keep; } }
let dailyCache = null;
function makeDaily(n) {
  if (dailyCache && dailyCache.n === n) return dailyCache.cases;
  const cases = seeded((n * 7919) ^ 0x2545f491, () => {
    const pool = [];
    for (let i = 0; i < 10 && pool.length < 6; i++) {
      const c = makeCase(); if (!c || pool.some(o => o.st.name === c.st.name)) continue;
      const st = JSON.parse(JSON.stringify(c.st)); c.closes = Math.random() < c.pClose;
      Object.assign(c, withState(st, () => {
        if (c.closes) S.cash += c.raise;
        const eff = teamEffs(S);
        for (let d = 0; d < 360; d++) { projectDay(eff, 14); if (S.cash < 0 && ++S.debtDays > 3) return { alive: false, mrr12: 0 }; }
        return { alive: true, mrr12: mrr() };
      }));
      pool.push(c);
      if (pool.length >= 3 && pool.slice(0, 3).some(x => x.alive) && pool.slice(0, 3).some(x => !x.alive)) break;
    }
    const three = pool.slice(0, 3);   // prefer a mix of survivors and failures
    if (three.every(x => x.alive === three[0].alive)) { const o = pool.slice(3).find(x => x.alive !== three[0].alive); if (o) three[2] = o; }
    return three;
  });
  dailyCache = { n, cases }; return cases;
}
function dailyRec() { const r = store.get(DAILY_KEY) || { streak: 0, best: 0, played: 0 }; if (r.n !== dailyNo()) { r.n = dailyNo(); r.picks = []; r.done = false; } return r; }
function dailyCard(c, i, pick, done) {
  const st = c.st, id = st.idea, tested = AKEYS.filter(k => id.src[k] === 'test');
  const runway = c.burn < 0 ? Math.floor(st.cash / -c.burn) + ' days' : 'profitable';
  let h = `<div class="deal"><div class="dh"><b>${esc(st.name)}</b><span class="diff d-student">${INDUSTRIES[st.industry].n.split(' (')[0]} · ${id.aud.toUpperCase()}</span></div>
    <p class="dp">"${esc(st.pitch)}"</p>
    <div class="grid3"><div>MRR<b>${money(c.mrr0)}</b></div><div>Customers<b>${st.customers}</b></div><div>Runway<b>${runway}</b></div></div>
    <p class="note" style="margin:4px 0">Team: ${st.staff.map(e => `${ROLES[e.role].e}${e.founder ? '⭐' : ''}${'★'.repeat(e.skill)}`).join(' ')} · Raising <b>${money(c.raise)}</b></p>
    <div class="ev">${tested.length ? tested.slice(0, 3).map(k => `<span class="src test">${ASSUME[k].ic} ${ASSUME[k].n}: ${ASSUME[k].f(id.known[k][0])}–${ASSUME[k].f(id.known[k][1])}</span>`).join(' ') : '<span class="note">No validation evidence yet.</span>'}</div>`;
  if (done) h += `<div class="res ${c.alive ? 'ok' : 'bad'}"><b>${c.alive ? '✔ Alive after 12 months' : '✖ Shut down'}</b>${c.alive ? ` · MRR ${money(c.mrr12)}` : ''} · ${pick === c.alive ? '✅ you got it' : '❌ you missed'}</div>`;
  else h += `<div class="lk-opts"><button class="chip${pick === true ? ' on' : ''}" data-dp="${i}" data-v="1">✔ Survives</button><button class="chip${pick === false ? ' on' : ''}" data-dp="${i}" data-v="0">✖ Dies</button></div>`;
  return h + '</div>';
}
function dailyPanel() {
  titlePanel('📅 Daily', '<p class="note">⏳ Loading today\'s startups…</p>'); tsetb.classList.add('wide');
  setTimeout(() => {
    const n = dailyNo(), cases = makeDaily(n), r = dailyRec(), done = r.done;
    const right = done ? cases.filter((c, i) => r.picks[i] === c.alive).length : 0;
    titlePanel(`📅 Daily #${n}: live or die?`, `<p class="note" style="margin-top:0">Three startups, the same for everyone today. Read the numbers and decide: will each one still be alive in 12 months?</p>
      ${done ? `<div class="qbig"><b>${right}/3</b><span>${right === 3 ? 'Perfect read!' : right === 2 ? 'Good instincts.' : 'Startups are hard to read.'} Streak: ${r.streak} day${r.streak === 1 ? '' : 's'}</span></div>` : ''}
      <div class="deals">${cases.map((c, i) => dailyCard(c, i, r.picks[i], done)).join('')}</div>
      ${done ? `<div class="mbtns qacts"><button class="btn go" id="dShare">📋 Share result</button><button class="btn sec" id="dScout">🕵️ More in Scout mode</button></div><p class="note" style="text-align:center">New startups every day at 00:00 UTC.</p>` : ''}`);
    tsetb.classList.add('wide');
    tsetb.querySelectorAll('[data-dp]').forEach(b => b.onclick = () => {
      const rr = dailyRec(); rr.picks[+b.dataset.dp] = b.dataset.v === '1';
      if ([0, 1, 2].every(i => rr.picks[i] != null)) {
        rr.done = true; rr.played++; rr.right = cases.filter((c, i) => rr.picks[i] === c.alive).length;
        rr.streak = rr.lastDay === n - 1 ? rr.streak + 1 : 1; rr.lastDay = n; rr.best = Math.max(rr.best, rr.streak);
        sfx(rr.right >= 2 ? 'fanfare' : 'bad'); track('daily-done', `Daily: ${rr.right}/3`);
      }
      store.set(DAILY_KEY, rr); dailyPanel();
    });
    document.getElementById('dShare')?.addEventListener('click', () => { copyText(dailyText(n, cases, r), 'Result'); track('daily-share', 'Daily: share'); });
    document.getElementById('dScout')?.addEventListener('click', () => { tset.hidden = true; hideTitle(); homeTab = 'scout'; showHome(); });
  }, 30);
}
function dailyText(n, cases, r) {
  const right = cases.filter((c, i) => r.picks[i] === c.alive).length;
  return `${tr("Still in Business Daily")} #${n} 🕵️ ${right}/3\n${cases.map((c, i) => r.picks[i] === c.alive ? '🟩' : '🟥').join('')}${r.streak > 1 ? ` 🔥${r.streak}` : ''}\n${tr('Can you tell which startups survive?')} `;
}

// 独立于模拟经营主线之外的每日小游戏已停用。

// ---------- anonymous play counts: GoatCounter, no cookies or personal data; off for local files and Do Not Track ----------
function track() { /* External telemetry disabled in FW 服务端 local/hosted shell. */ }

// ---------------------------------------------------------------------
// 🎯 CHALLENGES（已恢复）：同一想法、同一隐藏真相、同一开局 → 结果可比较。纯客户端模拟，server 模式亦可玩。
// 剧本数组为本线 ¥ 适配版；函数体源自上游 AGPL 实现（AGPL 同源合法）。
const TRIALS = [
  { id: 'cafe', ic: '☕', t: 'Save the café', brief: 'Your café opened with a big team and prices that scare people away. Become profitable before the money runs out.', seed: 1101, preset: 'student', days: 60,
    f: { industry: 'food', aud: 'b2c', price: 466, q_scale: 'local', q_pain: 'annoying', q_alt: 'many', q_sure: 'guess', ch: ['local', 'community'] },
    setup: () => { S.cash = 119880; ['support', 'support', 'mkt'].forEach(r => trialHire(r, 2)); },
    goal: 'Profitable on 5 of the last 7 days by day 60', ok: () => profitDays() >= 5, score: () => Math.round(valuation()), unit: 'valuation', fmt: money, medals: [1332000, 2997000, 5328000] },
  { id: 'validate', ic: '🧪', t: 'Validate before you burn', brief: 'A B2B software idea and $10k. Find out what customers really pay, and sign 3 customers.', seed: 2202, preset: 'student', days: 50,
    f: { industry: 'saas', aud: 'b2b', price: 999, q_scale: 'national', q_pain: 'costly', q_alt: 'manual', q_sure: 'guess', ch: ['sales', 'partners'] },
    setup: () => { S.cash = 66600; }, endOnGoal: true,
    goal: 'Test willingness to pay, need and churn, and have 3+ customers', ok: () => ['wtp', 'need', 'churn'].every(k => S.idea.src[k]) && S.customers >= 3, score: () => Math.round(S.cash - (S.loan ? S.loan.bal : 0)), unit: 'cash left', fmt: money, medals: [6660, 26640, 46620] },
  { id: 'zero5k', ic: '📈', t: 'Zero to $5k MRR', brief: 'An online store with $30k. Reach $5,000 of monthly revenue as fast as you can.', seed: 3303, preset: 'student', days: 150,
    f: { industry: 'ecommerce', aud: 'b2c', price: 300, q_scale: 'national', q_pain: 'annoying', q_alt: 'one', q_sure: 'asked', ch: ['ads', 'market'] },
    setup: () => { S.cash = 199800; }, endOnGoal: true,
    goal: 'Reach $5,000 MRR', ok: () => mrr() >= 33300, score: () => 151 - S.day, unit: 'days to spare', fmt: v => String(v), medals: [20, 50, 80] },
  { id: 'runway', ic: '🔥', t: '30 days of runway', brief: 'A B2B agency with four people and cash for one month. Keep it alive for 90 days.', seed: 4404, preset: 'challenger', days: 90,
    f: { industry: 'services', aud: 'b2b', price: 10656, q_scale: 'local', q_pain: 'costly', q_alt: 'many', q_sure: 'paying', ch: ['sales', 'partners'] },
    setup: () => { ['sales', 'support', 'dev'].forEach(r => trialHire(r, 3)); S.customers = 1; S.cash = Math.round((payroll() + rentNow()) * .6); },
    goal: 'Still in business on day 90', ok: () => S.day >= 90, score: () => Math.round(S.cash - (S.loan ? S.loan.bal : 0)), unit: 'cash on day 90', fmt: money, medals: [1, 199800, 532800] },
  { id: 'seedready', ic: '🦄', t: 'Seed-ready (hard)', brief: 'Build something investable: $6k MRR and a stress test with 65%+ survival over 12 months.', seed: 5505, preset: 'challenger', days: 240,
    f: { industry: 'saas', aud: 'b2c', price: 60, q_scale: 'mass', q_pain: 'costly', q_alt: 'one', q_sure: 'asked', q_spread: 'network', ch: ['ads', 'community', 'market'] },
    setup: () => { S.cash = 399600; }, endOnGoal: true,
    goal: '$6k MRR and a 12-month stress test with 65%+ survival', ok: () => mrr() >= 39960 && S.idea.stress && S.idea.stress.months >= 12 && S.idea.stress.survival >= .65, score: () => Math.round(valuation()), unit: 'valuation', fmt: money, medals: [1665000, 3330000, 5994000] },
];
const MEDAL = { gold: '🥇', silver: '🥈', bronze: '🥉', done: '✅', fail: '❌' };
function trialHire(role, skill) { if (freeDesk() < 0) { layoutFor(S, [{ k: 'desk' }]); layoutChanged(); } const c = genCandidate(); c.role = role; c.skill = skill; S.candidates = [c]; hire(c.id); refreshCandidates(); }
function startTrial(id) {
  const C = TRIALS.find(t => t.id === id);
  const f = { ...C.f, name: `${C.ic} ${C.t}`, pitch: C.brief, profile: ui.profile === 'player' ? 'learner' : (ui.profile || 'learner'), seed: C.seed, noTut: true };
  newProject(f, { ...PRESETS[C.preset].cfg, arcade: false, progressive: false }, C.preset);   // no prize money: the result must come from your decisions
  S.trial = { id, days: C.days, done: false }; S.acts = [];
  C.setup(); S.idea.metrics.minCash = S.cash; document.body.classList.remove('real'); renderGoals(); save();
  modal(`${C.ic} Challenge: ${C.t}`, `<p>${C.brief}</p><p><b>Goal:</b> ${C.goal}.</p><p class="note">Everyone plays the same company with the same hidden truth, so results are comparable. Medals: 🥉 ${C.fmt(C.medals[0])} · 🥈 ${C.fmt(C.medals[1])} · 🥇 ${C.fmt(C.medals[2])} (${C.unit}). Time limit: day ${C.days}.</p>`, [{ t: 'Start' }]);
}
function act(t, v) { if (S && S.trial && !S.trial.done) (S.acts ||= []).push([S.day, t, v]); }
function checkTrial() {
  const tr = S && S.trial; if (!tr || tr.done) return;
  const C = TRIALS.find(t => t.id === tr.id), ok = C.ok();
  if (ok && (C.endOnGoal || S.day >= C.days)) finishTrial(true);
  else if (S.day >= C.days) finishTrial(false);
}
function trialCode(C, res) {   // a compact result code with the decisions, ready for server-side replay later
  const raw = JSON.stringify({ c: C.id, s: C.seed, v: 1, r: res.score, d: S.day, a: (S.acts || []).slice(0, 300) });
  let hsh = 0; for (const ch of raw) hsh = (hsh * 31 + ch.charCodeAt(0)) | 0;
  return `SIB-${C.id.toUpperCase()}-${res.score}-${(hsh >>> 0).toString(36).toUpperCase()}`;
}
function finishTrial(ok, quiet) {
  const tr = S.trial; tr.done = true;
  const C = TRIALS.find(t => t.id === tr.id), score = ok ? C.score() : 0;
  const medal = !ok ? 'fail' : score >= C.medals[2] ? 'gold' : score >= C.medals[1] ? 'silver' : score >= C.medals[0] ? 'bronze' : 'done';
  const res = { score, medal, day: S.day, at: Date.now() }; res.code = trialCode(C, res);
  const all = store.get(TRIAL_KEY) || {}, prev = all[C.id] || { tries: 0 };
  const rank = m => ['fail', 'done', 'bronze', 'silver', 'gold'].indexOf(m);
  all[C.id] = { tries: prev.tries + 1, best: prev.best && (rank(prev.best.medal) > rank(medal) || (prev.best.medal === medal && prev.best.score >= score)) ? prev.best : res };
  store.set(TRIAL_KEY, all); save();
  if (quiet) return;
  if (ok) celebrate(`${MEDAL[medal]} ${C.t}`, `${C.fmt(score)} ${C.unit}`); else sfx('bad');
  modal(`${MEDAL[medal]} ${ok ? 'Challenge complete' : 'Challenge failed'}`, `<p><b>${C.t}</b>: ${ok ? `${C.fmt(score)} ${C.unit} on day ${S.day}.` : `the goal wasn't reached (${C.goal.toLowerCase()}).`}</p>
    <p class="note">Result code: <b>${res.code}</b>. It includes your decisions so the result can be verified when online rankings launch.</p>`, [
    { t: '📋 Copy result code', f() { copyText(res.code, 'Result code'); } }, { t: 'Keep playing', sec: true }, { t: 'Back to challenges', sec: true, f() { homeTab = 'trials'; showHome(); } }]);
}
function trialsHTML() {
  const all = store.get(TRIAL_KEY) || {};
  return `<div class="pcard"><div><b>🎯 Challenges</b><p class="note" style="margin:2px 0 0">Standard cases: everyone gets the same company and the same hidden truth, so your result means something. Each finished challenge gives you a result code.</p></div></div>`
    + TRIALS.map(C => { const r = all[C.id]; return `<div class="proj"><div class="grow"><b>${C.ic} ${C.t}</b> ${r ? MEDAL[r.best.medal] : ''}<small>${C.brief}<br>Goal: ${C.goal} · ${PRESET_LABEL[C.preset]} · ${C.days} days${r ? ` · best: ${r.best.medal === 'fail' ? 'not completed' : C.fmt(r.best.score)} (${r.tries} tr${r.tries > 1 ? 'ies' : 'y'})` : ''}</small></div><button class="btn" data-x="trial" data-id="${C.id}">Play</button></div>`; }).join('');
}

// ---------------------------------------------------------------------
// 🪪 PROFILE: skills measured from how you play, a founder CV, and what to do with it
// ---------------------------------------------------------------------
const SKILLS = [['validation', '🔬', 'Validation'], ['finance', '💰', 'Cash discipline'], ['growth', '📈', 'Growth'], ['pricing', '💲', 'Pricing'], ['team', '👥', 'Team'], ['scouting', '🕵️', 'Scouting'], ['execution', '🎯', 'Execution']];
function computeSkills() {
  const ps = Object.values(allProjects()).filter(p => p.idea && p.day > 5), avg = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null, out = {};
  const sk = p => {
    const id = p.idea, h1 = p.milestones && p.milestones.h1, tests = Object.values(id.done || {}).reduce((a, b) => a + b, 0), real = Object.keys(id.real || {}).length;
    const t = id.truth, fair = t.wtp * (.45 + p.quality / 100 * 1.1) * (1 - t.comp * .2);
    return { v: (id.metrics.firstTest != null && (!h1 || id.metrics.firstTest <= h1) ? .55 : 0) + Math.min(.3, tests * .06) + Math.min(.15, real * .05),
      f: (id.metrics.minCash >= 0 ? 1 : .35) * (p.over ? .4 : 1), g: Math.log10(1 + p.customers * p.price) / Math.log10(1 + 100000),
      pr: 1 - Math.min(1, Math.abs(p.price - fair) / fair), tm: p.staff.length > 1 ? avg(p.staff.map(e => e.morale)) / 100 : null };
  };
  const rows = ps.map(sk);
  if (rows.length) {
    out.validation = avg(rows.map(r => r.v)); out.finance = avg(rows.map(r => r.f)); out.growth = Math.max(...rows.map(r => r.g)); out.pricing = avg(rows.map(r => r.pr));
    const tm = rows.map(r => r.tm).filter(v => v != null); if (tm.length) out.team = avg(tm);
  }
  const sc = scoutStats(); if (sc.n) out.scouting = sc.score / 100;
  // [已删: 读取 TRIAL_KEY/TRIALS 计算 execution 分] TRIALS 已停用，execution 恒为空。
  // 挑战赛成绩 → execution 维度（恢复 TRIALS 后回接）。
  const tr = store.get(TRIAL_KEY) || {}, pts = { gold: 3, silver: 2, bronze: 1, done: .5, fail: 0 };
  if (Object.keys(tr).length) out.execution = Object.values(tr).reduce((sum, r) => sum + (pts[r.best?.medal] || 0), 0) / (TRIALS.length * 3);
  Object.keys(out).forEach(k => out[k] = Math.round(clamp(out[k], 0, 1) * 100));
  return { skills: out, projects: ps.length, scout: sc, trials: tr };
}
function radarSVG(sk) {
  const n = SKILLS.length, R = 78, cx = 110, cy = 100, pt = (i, r) => [cx + Math.sin(i / n * Math.PI * 2) * r, cy - Math.cos(i / n * Math.PI * 2) * r];
  const ring = f => SKILLS.map((_, i) => pt(i, R * f).map(v => v.toFixed(1)).join(',')).join(' ');
  const poly = SKILLS.map(([k], i) => pt(i, R * (sk[k] ?? 0) / 100).map(v => v.toFixed(1)).join(',')).join(' ');
  return `<svg viewBox="0 0 220 205" width="220" height="205" role="img" aria-label="Skills radar">${[.33, .66, 1].map(f => `<polygon points="${ring(f)}" fill="none" stroke="#d6deeb"/>`).join('')}
    <polygon points="${poly}" fill="#2f7de140" stroke="#2f7de1" stroke-width="2"/>${SKILLS.map(([k, ic], i) => { const [x, y] = pt(i, R + 14); return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="middle" font-size="13">${ic}</text>`; }).join('')}</svg>`;
}
// 个人资料恢复（上游原版同构）：玩法统计 → 能力雷达 → 创始人 CV；数据全部本地存取。
const ROLE_FIT = [['scouting', 'Venture scout / VC analyst', 'You judge startups well: funds hire analysts and run scout programs.'], ['validation', 'Product discovery / UX research', 'You test assumptions before spending: product teams need that.'], ['growth', 'Growth / marketing', 'You grow revenue: startups always hire for growth.'], ['finance', 'Business operations / finance', 'You manage cash and runway carefully.'], ['team', 'Team lead / people ops', 'Your teams stay motivated.']];
const PROFILE_KEY = STORE + '-profile';
function profileData() { return store.get(PROFILE_KEY) || { name: '', headline: '', city: '', link: '', open: {}, contact: false, email: '' }; }
function fundingChecklist(p) {
  const id = p.idea, tested = AKEYS.filter(k => id.src[k]).length, real = Object.keys(id.real).length;
  return [[tested >= 6, `${tested}/6 key assumptions tested`], [real >= 3, `${real}/3 real data points`], [!!(id.stress && id.stress.survival >= .5), 'stress test ≥ 50% survival'], [p.customers >= 1, 'first customers'], [!!p.realInterest, '"building it for real" checked']];
}
function profileHTML() {
  const P = profileData(), D = computeSkills(), sk = D.skills, has = Object.keys(sk).length;
  const fit = ROLE_FIT.filter(([k]) => sk[k] >= 60).sort((a, b) => sk[b[0]] - sk[a[0]]);
  const ready = Object.values(allProjects()).filter(p => p.idea && !p.over && p.profile === 'founder').map(p => ({ p, c: fundingChecklist(p) }));
  let h = `<div class="pcard"><div><b>🪪 Your founder profile</b><p class="note" style="margin:2px 0 0">Skills measured from how you actually play: projects and scouting. Export it as a founder CV.</p></div></div>
    <div class="prof2"><div>${radarSVG(sk)}</div><div class="skl">${SKILLS.map(([k, ic, n]) => `<div class="kv"><span>${ic} ${n}</span><b>${sk[k] != null ? sk[k] : '—'}</b></div>`).join('')}
    <p class="note">${has ? `From ${D.projects} project${D.projects === 1 ? '' : 's'} and ${D.scout.n || 0} startups judged.` : 'Play a project with an idea, or a scout round to see your stats here.'}</p></div></div>
    <h4>About you</h4><div class="pform">
      <label class="f" for="pf-name">Name</label><input type="text" id="pf-name" data-pf="name" maxlength="40" value="${esc(P.name)}">
      <label class="f" for="pf-head">Headline</label><input type="text" id="pf-head" data-pf="headline" maxlength="90" placeholder="e.g. Engineering student who loves B2B SaaS" value="${esc(P.headline)}">
      <label class="f" for="pf-city">City / country</label><input type="text" id="pf-city" data-pf="city" maxlength="40" value="${esc(P.city)}">
      <label class="f" for="pf-link">LinkedIn or website</label><input type="text" id="pf-link" data-pf="link" maxlength="120" value="${esc(P.link)}">
      <label class="f">Open to</label><div class="qopts">${[['jobs', '💼 Jobs'], ['cofounder', '🤝 Co-founders'], ['funding', '💸 Funding'], ['programs', '🎓 Programs']].map(([k, l]) => `<label><input type="checkbox" data-po="${k}" ${P.open[k] ? 'checked' : ''}>${l}</label>`).join('')}</div>
      <p class="note">Saved only in this browser for now. Nothing is sent anywhere.</p></div>
    <div class="mbtns" style="flex-direction:row"><button class="btn" data-x="cv">📋 Copy founder CV</button><button class="btn sec" data-x="cvprint">🖨️ Print CV</button></div>
    <h4>💼 Roles that match your skills</h4>${fit.length ? fit.map(([k, r, d]) => `<div class="kv"><span><b>${r}</b><br><small class="note">${d}</small></span><b>${sk[k]}</b></div>`).join('') : '<p class="note">Reach 60+ in a skill to see matching roles.</p>'}
    <h4>💸 Funding readiness</h4>${ready.length ? ready.map(({ p, c }) => `<div class="proj"><div class="grow"><b>${esc(p.name)}</b><small>${c.map(([ok, t]) => (ok ? '✔ ' : '✖ ') + t).join(' · ')}</small></div><button class="btn sec" data-open="${p.id}">Open</button></div>`).join('') : '<p class="note">Create a founder-mode project to see its funding readiness here.</p>'}`;
  return h;
}
function cvMarkdown() {
  const P = profileData(), D = computeSkills(), sk = D.skills;
  let t = `# ${P.name || 'Founder'}\n\n${P.headline || ''}${P.city ? `  \n${P.city}` : ''}${P.link ? `  \n${P.link}` : ''}\n\n## Skills (measured in Still in Business)\n\n` + SKILLS.map(([k, ic, n]) => `- ${n}: ${sk[k] != null ? sk[k] + '/100' : 'not measured yet'}`).join('\n');
  if (D.scout.n) t += `\n\n## Scouting track record\n\n- ${D.scout.n} startups evaluated · level ${D.scout.level.replace(/^\S+ /, '')}\n- Accuracy (Brier): ${D.scout.brier.toFixed(3)} (0 = perfect, 0.25 = coin flip)\n- Biggest-risk spotting: ${pct(D.scout.risk)}`;
  const ps = Object.values(allProjects()).filter(p => p.idea).sort((a, b) => (b.best || 0) - (a.best || 0)).slice(0, 3);
  if (ps.length) t += `\n\n## Projects\n\n` + ps.map(p => `- ${p.name} (${INDUSTRIES[p.industry].n}, ${PRESET_LABEL[p.preset]}): day ${p.day}, ${p.customers} customers, best valuation ${money(p.best || 0)}; ${AKEYS.filter(k => p.idea.src[k]).length} assumptions tested`).join('\n');
  return t + `\n\n_Skills and results come from simulations in Still in Business._\n`;
}

// ---------------------------------------------------------------------
// 🎤 PITCH DECK built from your memo
// ---------------------------------------------------------------------
function deckMarkdown() {
  const id = S.idea, k = id.known, A = ASSUME, r = (key) => `${A[key].f(k[key][0])} – ${A[key].f(k[key][1])}`, src = key => SRC_LABEL[id.src[key] || 'prior'];
  const yr = [k.market[0] * k.wtp[0] * 12, k.market[1] * k.wtp[1] * 12], margin = [1 - k.cogs[1], 1 - k.cogs[0]];
  const ltv = [S.price * margin[0] / Math.max(k.churn[1], .005), S.price * margin[1] / Math.max(k.churn[0], .005)];
  const burn = S.netHist.length ? -S.netHist.slice(-30).reduce((a, b) => a + b, 0) / Math.min(30, S.netHist.length) : 0;
  const ask = Math.round(Math.max(333000, burn > 0 ? burn * 540 : 999000) / 10000) * 10000, s = id.stress;
  const team = Object.keys(ROLES).map(rl => [rl, S.staff.filter(e => e.role === rl).length]).filter(x => x[1]).map(([rl, n]) => `${n} ${roleName(rl)}`).join(', ');
  return [`# ${S.name}`, `> ${S.pitch || ''}`, '',
    `# The problem`, `- ${S.problem || 'Describe the problem in your own words.'}`, `- Problem intensity: ${r('need')} of the target feel it strongly (${src('need')})`, '',
    `# The solution`, `- ${S.pitch || ''}`, `- Current version: ${I().ver(S.version)} · product quality ${Math.round(S.quality)}/100`, '',
    `# Market`, `- Reachable customers: ${r('market')} (${src('market')})`, `- Revenue potential: ${money(yr[0])} – ${money(yr[1])} per year at today's willingness to pay`, '',
    `# Business model`, `- Price: ${money(S.price)}${I().unit} · willingness to pay ${r('wtp')} (${src('wtp')})`, `- Gross margin: ${pct(margin[0])} – ${pct(margin[1])} · monthly churn ${r('churn')}`, `- Lifetime value per customer: ${money(ltv[0])} – ${money(ltv[1])} · cost per lead ${r('cpl')}`, '',
    `# Traction`, `- MRR ${money(mrr())} · ${S.customers} customers · day ${S.day}`, `- Profitable days in the last week: ${profitDays()}/7`, '',
    `# Validation`, ...(id.evidence.length ? id.evidence.slice(0, 6).map(e => `- ${e.kind === 'real' ? 'Real data' : 'Test'}: ${e.t}. ${e.lines.join('; ')}`) : ['- No tests yet: run them in 🔬 Validate.']), '',
    `# Competition`, `- Competition level: ${r('comp')} (${src('comp')})`, `- Our edge: (write what makes you different)`, '',
    `# Go-to-market`, `- Channels: ${id.ch.map(c => (CHANNELS.find(x => x[0] === c) || [, c])[1].replace(/^\S+ /, '')).join(', ')}`, `- Sales cycle: ${r('cycle')}`, '',
    `# Team`, `- Founder: ${S.founder} · team: ${team || 'just the founder'}`, '',
    `# Financials & risks`, `- Burn: ${burn > 0 ? money(burn) + ' per day' : 'profitable'} · cash ${money(S.cash)}`, s ? `- Stress test (${s.months} months, ${s.runs} worlds): ${pct(s.survival)} survival · median MRR ${money(s.p50)}` : '- Run a stress test in 📄 Memo.', s ? `- What must be true: ${s.tornado.slice(0, 3).map(t => A[t.k].n).join(', ')}` : '', '',
    `# The ask`, `- Raising ${money(ask)}: about 18 months of runway`, `- Use of funds: 60% team · 25% customer acquisition · 15% buffer`, '',
    `_Built with Still in Business. Simulated figures are not real results; real data is marked as such._`].join('\n');
}

homebox.addEventListener('click', e => {
  const x = e.target.closest('[data-x]'); if (!x) return;
  switch (x.dataset.x) {
    case 'deals': x.textContent = '⏳ Finding startups…'; x.disabled = true; setTimeout(newDealFlow, 30); break;
    case 'reveal': x.textContent = '⏳ Simulating a year…'; x.disabled = true; setTimeout(revealDeals, 30); break;
    case 'trial': startTrial(x.dataset.id); break;
    case 'cv': copyText(cvMarkdown(), 'Founder CV'); break;
    case 'cvprint': printMarkdown(cvMarkdown()); break;
  }
});
const profInput = e => {
  const t = e.target;
  // Scout 模式百分比滑块实时显示保留：
  if (t.dataset.p != null) { const l = homebox.querySelector(`[data-pv="${t.dataset.p}"]`); if (l) l.textContent = t.value + '%'; return; }
  // 个人资料输入回写（全部本地存取）：
  if (t.dataset.pf || t.dataset.po) { const P = profileData(); if (t.dataset.pf) P[t.dataset.pf] = t.value; else P.open[t.dataset.po] = t.checked; store.set(PROFILE_KEY, P); }
};
homebox.addEventListener('input', profInput); homebox.addEventListener('change', profInput);
