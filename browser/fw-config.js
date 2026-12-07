// Layer 1a: FW config & utilities (Phase 1 replication; swap industries/presets in Phase 2).
// =====================================================================
// GAME CONFIG
// =====================================================================
const GOAL = 66600000;                       // win: $10M valuation
const STORE = 'founder-tycoon-projects';

// Approximate cost profiles (all in USD). Not tax advice — game approximations.
const COUNTRIES = {
  global: { n: '🌍 Global average', sal: .35, vat: .15, pay: .15, inc: .22, rent: .5, loan: .12 },
  us: { n: '🇺🇸 United States', sal: 1, vat: .07, pay: .2, inc: .21, rent: 1.2, loan: .09 },
  uk: { n: '🇬🇧 United Kingdom', sal: .75, vat: .2, pay: .15, inc: .25, rent: 1.1, loan: .08 },
  es: { n: '🇪🇸 Spain', sal: .45, vat: .21, pay: .3, inc: .25, rent: .6, loan: .07 },
  mx: { n: '🇲🇽 Mexico', sal: .25, vat: .16, pay: .25, inc: .3, rent: .35, loan: .14 },
  br: { n: '🇧🇷 Brazil', sal: .3, vat: .17, pay: .28, inc: .34, rent: .4, loan: .16 },
  cl: { n: '🇨🇱 Chile', sal: .33, vat: .19, pay: .07, inc: .27, rent: .45, loan: .12 },
  in: { n: '🇮🇳 India', sal: .15, vat: .18, pay: .13, inc: .25, rent: .25, loan: .11 },
};

// Player-type presets. Any change in Advanced settings turns the project into "custom".
const PRESETS = {
  casual:     { n: '🎮 Casual', desc: 'Just for fun. Generous market, no taxes, forgiving.', cfg: { country: 'global', cash: 399600, vat: false, payroll: false, incTax: false, cogs: true, lead: 1.5, conv: 1.25, churn: .7, market: 1.5, events: 'normal', bad: .3, grace: 5, loans: true, quitting: false, daySec: 45, arcade: true, mentor: true, progressive: true } },
  student:    { n: '📚 Student', desc: 'Learn how a business works. Balanced, no taxes.', cfg: { country: 'global', cash: 199800, vat: false, payroll: false, incTax: false, cogs: true, lead: 1, conv: 1, churn: 1, market: 1, events: 'normal', bad: .5, grace: 3, loans: true, quitting: true, daySec: 45, arcade: true, mentor: true, progressive: true } },
  challenger: { n: '🔥 Challenger', desc: 'Tight cash, tough market, taxes on.', cfg: { country: 'global', cash: 99900, vat: true, payroll: true, incTax: true, cogs: true, lead: .75, conv: .85, churn: 1.3, market: .8, events: 'high', bad: .65, grace: 3, loans: true, quitting: true, daySec: 45, arcade: true, mentor: true, progressive: false } },
  founder:    { n: '🚀 Founder', desc: 'Pure simulation of a real idea: real-world costs and taxes, no tap bubbles or prize money (a mentor is optional). Eligible for the investor portal.', cfg: { country: 'us', cash: 166500, vat: true, payroll: true, incTax: true, cogs: true, lead: .6, conv: .75, churn: 1.5, market: .6, events: 'normal', bad: .6, grace: 0, loans: true, quitting: true, daySec: 45, arcade: false, mentor: true, progressive: false } },
};
const PRESET_LABEL = { ...Object.fromEntries(Object.entries(PRESETS).map(([k, p]) => [k, p.n])), custom: '⚙️ Custom' };

// Every industry runs on the same engine with different parameters.
const INDUSTRIES = {
  saas: { n: 'Software / App (subscription)', ref: 200, leads: 1, cogs: .1, churn: .003, market: 2500, tickets: .08, rent: 1, unit: '/mo',
    ver: v => v === 0 ? 'MVP v0.1' : `v${v}.0`, prod: 'release',
    roles: { dev: 'Developer', design: 'UX Designer', sales: 'Sales', mkt: 'Marketing', support: 'Support' } },
  ecommerce: { n: 'Online store', ref: 333, leads: .8, cogs: .55, churn: .009, market: 5000, tickets: .05, rent: 1, unit: '/mo per customer',
    ver: v => v === 0 ? 'Launch catalog' : `Catalog ${v + 1}`, prod: 'catalog',
    roles: { dev: 'Product', design: 'Designer', sales: 'Sales', mkt: 'Marketing', support: 'Fulfillment' } },
  food: { n: 'Café / restaurant', ref: 300, leads: .9, cogs: .38, churn: .007, market: 1800, tickets: .04, rent: 1.6, unit: '/mo per regular',
    ver: v => v === 0 ? 'Opening menu' : `Menu ${v + 1}`, prod: 'menu',
    roles: { dev: 'Chef', design: 'Interior', sales: 'Front of house', mkt: 'Marketing', support: 'Service' } },
  services: { n: 'Agency / B2B services', ref: 5994, leads: .1, cogs: .25, churn: .0035, market: 160, tickets: .5, rent: 1, unit: '/mo per client',
    ver: v => v === 0 ? 'First offer' : `Playbook ${v}`, prod: 'playbook',
    roles: { dev: 'Consultant', design: 'Designer', sales: 'Business dev', mkt: 'Marketing', support: 'Account mgr' } },
};

const ROLES = {   // base = US monthly salary
  dev:     { e: '💻', c: '#4f8ef7', base: 59940, verb: 'Building the product', bub: ['⌨️', '🐛', '✅', '🔧'] },
  design:  { e: '🎨', c: '#e86a92', base: 49950, verb: 'Polishing the experience', bub: ['🎨', '✏️', '✨'] },
  sales:   { e: '🤝', c: '#3fbf8a', base: 43290, verb: 'Talking to leads', bub: ['📞', '📧', '🤝'] },
  mkt:     { e: '📣', c: '#f2a632', base: 46620, verb: 'Running campaigns', bub: ['📣', '📈', '📸'] },
  support: { e: '🎧', c: '#a77bf0', base: 29970, verb: 'Helping customers', bub: ['🎧', '💬', '👍'] },
};
const roleName = r => INDUSTRIES[S.industry].roles[r];

// Offices: you start in a garage and move up when the business proves it can afford more.
const OFFICES = [
  { n: 'Garage', ic: '🚗', w: 10, d: 8, desks: 4, rent: 7992, cost: 0, style: { floor: 'concrete', wall: '#4a5070' }, req: [] },
  { n: 'Small office', ic: '🏠', w: 14, d: 10, desks: 8, rent: 23310, cost: 53280, style: { floor: 'wood', wall: '#e3dccb' }, req: [['team', 3], ['mrr', 9990]] },
  { n: 'Startup loft', ic: '🏭', w: 20, d: 13, desks: 15, rent: 59940, cost: 199800, style: { floor: 'parquet', wall: '#a8584a' }, req: [['team', 6], ['mrr', 53280], ['profit', 5]] },
  { n: 'Office floor', ic: '🏢', w: 26, d: 16, desks: 25, rent: 146520, cost: 599400, style: { floor: 'carpet', wall: '#4a5070' }, req: [['team', 12], ['mrr', 233100], ['profit', 5], ['sat', .6]] },
  { n: 'Headquarters', ic: '🏙️', w: 34, d: 20, desks: 40, rent: 366300, cost: 1998000, style: { floor: 'tiles', wall: '#e9edf2' }, req: [['team', 22], ['mrr', 799200], ['val', 33300000]] },
];
const REQ = {
  team: { l: n => `Team of ${n}+ people`, ok: n => S.staff.length >= n, now: () => S.staff.length },
  mrr: { l: n => `MRR of ${money(n)}+`, ok: n => mrr() >= n, now: () => money(mrr()) },
  profit: { l: n => `Profitable ${n} of the last 7 days`, ok: n => profitDays() >= n, now: () => profitDays() + '/7' },
  sat: { l: n => `Customer satisfaction ${pct(n)}+`, ok: n => S.sat >= n, now: () => pct(S.sat) },
  val: { l: n => `Valuation of ${money(n)}+`, ok: n => valuation() >= n, now: () => money(valuation()) },
};
const FLOORS = { concrete: { n: 'Concrete', c: '#a2a29c' }, wood: { n: 'Oak boards', c: '#c89a65' }, parquet: { n: 'Dark parquet', c: '#80553a' }, carpet: { n: 'Blue carpet', c: '#5868a2' }, moss: { n: 'Green carpet', c: '#5f9a6a' }, tiles: { n: 'White tiles', c: '#e1e4ea' } };
const WALLS = ['#4a5070', '#e3dccb', '#a8584a', '#7f9c86', '#6d5a8c', '#e9edf2'];
const STYLE_COST = 666;

// Furniture catalog. w×d is the footprint in tiles; "front" is +z; spots are where people stand or sit.
const CAT = {
  desk:   { n: 'Desk', ic: '🖥️', cost: 2331, w: 3, d: 1, cat: 'Work', seats: 1, desc: 'One workstation. Everyone on the team needs a seat.', spots: [{ at: [1, 1], face: [0, -1], desk: true }] },
  table:  { n: 'Team table', ic: '👥', cost: 7326, w: 4, d: 1, cat: 'Work', seats: 4, desc: '4 seats facing each other. People at a shared table work a bit faster together (more if roles mix): teamwork ↑.', spots: [[1, 1, 0, -1], [2, 1, 0, -1], [1, -1, 0, 1], [2, -1, 0, 1]].map(([x, z, fx, fz]) => ({ at: [x, z], face: [fx, fz], desk: true })) },
  bigtable: { n: 'Big collab table', ic: '🧑‍🤝‍🧑', cost: 10656, w: 5, d: 1, lvl: 1, cat: 'Work', seats: 6, desc: '6 seats for a whole squad. Great for teamwork; less quiet than a desk.', spots: [[1, 1, 0, -1], [2, 1, 0, -1], [3, 1, 0, -1], [1, -1, 0, 1], [2, -1, 0, 1], [3, -1, 0, 1]].map(([x, z, fx, fz]) => ({ at: [x, z], face: [fx, fz], desk: true })) },
  meet:   { n: 'Meeting table', ic: '🗓️', cost: 7992, w: 3, d: 2, cat: 'Work', desc: 'Where scheduled meetings happen: 6 chairs. Without one, people meet standing by the whiteboard.', spots: [[0, 2, 0, -1], [2, 2, 0, -1], [0, -1, 0, 1], [2, -1, 0, 1], [-1, 0, 1, 0], [3, 1, -1, 0]].map(([x, z, fx, fz]) => ({ at: [x, z], face: [fx, fz], meet: true, sit: true })) },
  board:  { n: 'Whiteboard', ic: '📝', cost: 1665, w: 2, d: 1, cat: 'Work', aura: { r: 6, eff: .1, roles: ['dev', 'design'] }, desc: '+10% for developers and designers within 6 tiles. Shows your MRR.' },
  copier: { n: 'Copier', ic: '🖨️', cost: 5994, w: 1, d: 1, cat: 'Work', aura: { r: 5, eff: .08 }, desc: '+8% productivity for desks within 5 tiles. Useless far away.' },
  server: { n: 'Server rack', ic: '🗄️', cost: 16650, w: 1, d: 1, lvl: 1, cat: 'Work', aura: { r: 6, eff: .15, roles: ['dev'] }, desc: '+15% for developers within 6 tiles.' },
  booth:  { n: 'Phone booth', ic: '📞', cost: 10656, w: 1, d: 1, lvl: 1, cat: 'Work', aura: { r: 5, eff: .15, roles: ['sales', 'support'] }, desc: '+15% for sales and support within 5 tiles.' },
  cooler: { n: 'Water cooler', ic: '💧', cost: 533, w: 1, d: 1, cat: 'Breaks', desc: 'Basic energy refill.', spots: [{ at: [0, 1], face: [0, -1], rate: 45, mor: 0, emo: '💧', doing: 'Getting water' }] },
  coffee: { n: 'Coffee machine', ic: '☕', cost: 3330, w: 2, d: 1, cat: 'Breaks', mor: 3, desc: 'Much faster energy recovery.', spots: [{ at: [0, 1], face: [0, -1], rate: 95, mor: 2, emo: '☕', doing: 'Grabbing a coffee' }] },
  sofa:   { n: 'Sofa', ic: '🛋️', cost: 7992, w: 3, d: 1, lvl: 1, cat: 'Breaks', mor: 4, desc: 'Comfy breaks: energy and morale.', spots: [0, 1, 2].map(i => ({ at: [i, 1], face: [0, 1], rate: 110, mor: 5, emo: i === 1 ? '📱' : '😌', doing: 'Resting', sit: true, back: .55 })) },
  snacks: { n: 'Snack machine', ic: '🍫', cost: 11988, w: 1, d: 1, lvl: 1, cat: 'Breaks', mor: 4, desc: 'Energy plus a little happiness.', spots: [{ at: [0, 1], face: [0, -1], rate: 75, mor: 4, emo: '🍫', doing: 'Having a snack' }] },
  arcade: { n: 'Arcade machine', ic: '🕹️', cost: 15984, w: 1, d: 1, lvl: 2, cat: 'Breaks', mor: 5, desc: 'Retro fun. Big morale boost.', spots: [{ at: [0, 1], face: [0, -1], rate: 40, mor: 10, emo: '🕹️', doing: 'Playing arcade' }] },
  ping:   { n: 'Ping-pong table', ic: '🏓', cost: 19980, w: 4, d: 2, lvl: 2, cat: 'Breaks', mor: 8, desc: 'Team morale skyrockets.', spots: [{ at: [-1, 0], face: [1, 0], rate: 55, mor: 12, emo: '🏓', doing: 'Playing ping-pong', pair: true }, { at: [4, 1], face: [-1, 0], rate: 55, mor: 12, emo: '🏓', doing: 'Playing ping-pong', pair: true }] },
  plant:  { n: 'Plant', ic: '🪴', cost: 400, w: 1, d: 1, cat: 'Decor', aura: { r: 4, mor: 4 }, desc: '+4 morale for desks within 4 tiles.' },
  lamp:   { n: 'Floor lamp', ic: '💡', cost: 999, w: 1, d: 1, cat: 'Decor', aura: { r: 3, mor: 3 }, desc: 'Warm light. +3 morale within 3 tiles.' },
  shelf:  { n: 'Bookshelf', ic: '📚', cost: 2664, w: 2, d: 1, cat: 'Decor', aura: { r: 4, mor: 4, eff: .03 }, desc: '+4 morale and +3% productivity within 4 tiles.' },
  rug:    { n: 'Rug', ic: '🟥', cost: 1998, w: 3, d: 2, cat: 'Decor', aura: { r: 4, mor: 3 }, walk: true, desc: 'People can walk over it. +3 morale within 4 tiles.' },
  aquarium: { n: 'Aquarium', ic: '🐠', cost: 9990, w: 2, d: 1, lvl: 1, cat: 'Decor', aura: { r: 4, mor: 6 }, desc: 'Calming fish: +6 morale within 4 tiles.' },
  beanbag: { n: 'Beanbags', ic: '🟠', cost: 2664, w: 2, d: 1, cat: 'Breaks', mor: 2, desc: 'Two comfy beanbags for quick breaks.', spots: [0, 1].map(i => ({ at: [i, 1], face: [0, 1], rate: 85, mor: 4, emo: '😌', doing: 'Chilling on a beanbag', sit: true, back: .5 })) },
  partition: { n: 'Cubicle panel', ic: '🟦', cost: 799, w: 1, d: 1, cat: 'Walls', fam: 'part', struct: true, aura: { r: 1.6, eff: .02, mor: -1 }, desc: 'Low fabric panel. Build cubicles: +2% focus and −1 morale for each desk next to it.' },
  wall:   { n: 'Wall', ic: '🧱', cost: 1332, w: 1, d: 1, lvl: 1, cat: 'Walls', fam: 'wall', struct: true, desc: 'A real wall. Close a desk in with walls and a door to make a private office.' },
  glass:  { n: 'Glass wall', ic: '🪟', cost: 2331, w: 1, d: 1, lvl: 1, cat: 'Walls', fam: 'glass', struct: true, desc: 'Like a wall, but you can see through it. Counts for private offices.' },
  door:   { n: 'Door', ic: '🚪', cost: 1998, w: 1, d: 1, lvl: 1, cat: 'Walls', fam: 'door', struct: true, pass: true, desc: 'People walk through it. Every closed room needs one.' },
};

// 员工名按岗位分池：名字就是岗位说明书（开发搭产品、销售谈单签单……）
const NAMES_BY_ROLE = {
  dev: ['程架构', '沈编译', '陆上线', '韩修补', '顾联调', '许跑通', '郑重构'],
  design: ['顾留白', '沈审美', '陆调色', '许观感', '韩排版', '江配色', '郑打磨'],
  sales: ['沈签单', '陆谈成', '韩开单', '顾成交', '许拓客', '江跑单', '郑拿下'],
  mkt: ['沈造势', '陆出圈', '韩刷屏', '顾增长', '许种草', '江带货', '郑破圈'],
  support: ['沈倾听', '陆解忧', '韩答疑', '顾回访', '许安抚', '江跟进', '郑兜底'],
};
const NAMES = Object.values(NAMES_BY_ROLE).flat();
const SKINS = ['#f1c7a5', '#d9a67e', '#a9744f', '#f6d3b8', '#8d5a3b'];
const HAIRS = ['#3b2418', '#1c1c22', '#c0602a', '#5a3d26', '#d8b24a', '#77777f'];
const STYLES = ['long', 'short', 'bun', 'curly'];

// =====================================================================
// UTILS
// =====================================================================
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// 货币口径：内部数值一律人民币（¥）。非中文语言按固定汇率 6.66 显示美元——
// 全部内部金额常量除以 6.66 都是整数美元（胜利线 66600000→$10M、里程碑 13320→$2k、grant 199800→$30k），
// 所以英文源串与 es/pt/fr/de 词典里既有的 $ 数字无需改动，只要 money() 按语言给出对应符号与量纲。
// 表现与输入两侧必须成对换算：money() 只管显示，curIn/curOut 管输入框，否则英文用户输入 25 会被当成 ¥25 入账。
const FX_USD = 6.66;
const useUSD = () => { try { return typeof LANG !== 'undefined' && LANG !== 'zh'; } catch { return false; } };
const curIn = v => useUSD() ? v / FX_USD : v;    // 内部值 → 界面与输入框显示值
const curOut = v => useUSD() ? v * FX_USD : v;   // 输入框输入值 → 内部值
const curSym = () => useUSD() ? '$' : '¥';
const money = n => {
  const a = Math.abs(curIn(n)), s = (n < 0 ? '−' : '') + curSym();
  if (a >= 1e9) return s + (a / 1e9).toFixed(2) + 'B';
  if (a >= 1e6) return s + (a / 1e6).toFixed(2) + 'M';
  if (a >= 1e4) return s + (a / 1e3).toFixed(1) + 'k';
  return s + Math.round(a).toLocaleString('en-US');
};
const pct = v => Math.round(v * 100) + '%';
const rint = x => Math.floor(x) + (Math.random() < x - Math.floor(x) ? 1 : 0);   // stochastic rounding
const niceUp = v => { const p = Math.pow(10, Math.floor(Math.log10(Math.max(1, v)))) / 2; return Math.max(1, Math.ceil(v / p) * p); };
const store = {
  get(k) { let v = null; try { v = localStorage.getItem(k); } catch { return null; } try { return JSON.parse(v); } catch { return v; } },
  set(k, v) {
    let ok = false;
    try { localStorage.setItem(k, JSON.stringify(v)); ok = true; } catch { }
    // 存档落盘（方案 A）：localStorage 只是加速缓存，权威副本在宿主数据根的磁盘文件里。
    // 换浏览器/清缓存进度不丢。
    // 每次写入排队同步（防抖合并），经宿主桥调 save_local_storage（带 baseRev 乐观并发 + requestId 幂等）。
    try { if (ok && typeof FW_SYNC !== 'undefined') FW_SYNC.enqueue(k); } catch { }
  },
};
// ── 存档落盘同步（localStorage ⇄ <dataRoot>/saves/local-storage.json）──
// 独立于游戏逻辑：失败只记控制台，绝不影响游戏本身（localStorage 仍是可用缓存）。
// 写：防抖合并 → POST /save（baseRev 乐观并发 + requestId 幂等；STALE 时以服务端 rev 重试）。
// 读：启动时若 localStorage 为空而磁盘有档 → 恢复（换浏览器/清缓存进度不丢）。
const FW_SYNC = (() => {
  // 面板页挂在 /fw/fw.html（子路径），宿主 API 在根 /api/ → 必须 ../ 回到根。
  // 2026-12-07 真 bug：曾用 new URL('.', baseURI) 拼出 /fw/api/… → 405，落盘静默失败。
  const SAVE_URL = new URL('../api/still-in-business/save', document.baseURI).href;
  const queue = new Map();          // key → 'set' | 'del'
  let timer = 0, inFlight = false, baseRev = 0, failures = 0, lastSurface = 0;
  function post(payload) {
    return fetch(SAVE_URL, {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(payload)})
      .then(r => r.json().then(d => ({status: r.status, body: d || {}})));
  }
  function get() {
    return fetch(SAVE_URL, {credentials: 'same-origin', cache: 'no-store'})
      .then(r => r.ok ? r.json() : null).catch(() => null);
  }
  // 面板可见提示（EGM 审核 K3-3，2026-12-07）：存档异常不再只进 console——
  // toast 在 fw-state.js（后加载），用 typeof 守卫；30s 限频防刷屏。
  function surface(msg, kind) {
    try {
      if (typeof toast !== 'function' || Date.now() - lastSurface < 30_000) return;
      lastSurface = Date.now();
      toast(msg, kind || '');
    } catch { }
  }
  async function flush() {
    if (inFlight || !queue.size) return;
    inFlight = true;
    const batch = new Map(queue); queue.clear();
    let retryIn = 0;   // >0 = 失败退避；0 = 正常防抖节奏
    try {
      const entries = {};
      for (const [k, op] of batch) entries[k] = op === 'del' ? null : (localStorage.getItem(k) ?? null);
      const {status, body} = await post({
        requestId: 'fw-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8),
        baseRev, entries,
      });
      if (status === 409 && typeof body.rev === 'number') {
        // STALE：另一视图推进过存档。本轮将以本机整键值覆盖写入——亮出来，不再无声 rebase（K3-3）。
        // 只补回批内没有更新操作的键（flush 期间的新写入优先）。
        baseRev = body.rev;
        for (const [k, op] of batch) if (!queue.has(k)) queue.set(k, op);
        surface('存档在另一视图被更新过，本机数据将覆盖写入；如有分歧请先导出 .fwsave 备份');
      } else if (body && body.ok && typeof body.rev === 'number') {
        baseRev = body.rev;
        if (failures >= 3) surface('存档落盘已恢复');
        failures = 0;
      } else if (status >= 500) {
        throw new Error((body && body.message) || ('HTTP ' + status));   // 瞬时故障 → 回队重试
      } else {
        // 服务端明确拒绝（体积/参数类）：重试无意义，留证并亮出来
        failures = 0;
        console.warn('[fw-sync] 存档被服务端拒绝（不重试）：' + ((body && body.message) || ('HTTP ' + status)));
        surface('存档未被服务端接受：' + ((body && body.message) || ('HTTP ' + status)) + '；可先导出 .fwsave 备份', 'bad');
      }
    } catch (e) {
      failures++;
      for (const [k, op] of batch) if (!queue.has(k)) queue.set(k, op);   // 失败批次回队（保留更新的操作），不许静默丢档
      retryIn = Math.min(800 * Math.pow(2, failures - 1), 15_000);
      console.warn('[fw-sync] 存档落盘失败（第 ' + failures + ' 次，将自动重试）：' + (e && e.message || e));
      if (failures === 3) surface('存档连续 3 次落盘失败，进度暂只在本机（自动重试中）', 'bad');
      if (failures >= 8) { retryIn = 0; console.warn('[fw-sync] 连续 8 次失败，暂停自动重试（下次改动写入时再试）'); }
    } finally {
      inFlight = false;
      if (queue.size) schedule(retryIn);
    }
  }
  function schedule(delay) {
    if (timer) return;
    timer = setTimeout(() => { timer = 0; flush(); }, delay || 800);   // 防抖：高频存档合并成一次；失败走退避
  }
  // 启动恢复：本地无档而磁盘有档 → 写回 localStorage。返回是否恢复了（调用方可据此刷新）。
  async function restore() {
    try {
      const PROJECTS = 'founder-tycoon-projects';
      const localEmpty = !localStorage.getItem(PROJECTS);
      if (!localEmpty) { const d = await get(); if (d && typeof d.rev === 'number') baseRev = d.rev; return false; }
      const d = await get();
      if (!d || d.ok !== true || !d.entries || !Object.keys(d.entries).length) return false;
      for (const [k, v] of Object.entries(d.entries)) { if (typeof v === 'string') try { localStorage.setItem(k, v); } catch {} }
      baseRev = typeof d.rev === 'number' ? d.rev : 0;
      return true;
    } catch { return false; }
  }
  return {
    enqueue(k) { queue.set(k, 'set'); schedule(); },
    remove(k) { queue.set(k, 'del'); schedule(); },
    flushNow() { if (timer) { clearTimeout(timer); timer = 0; } return flush(); },
    restore,
    // 观测点（测试与后续面板角标用）：失败计数、待写键数、已知服务端版本
    state() { return {failures, pending: queue.size, baseRev}; },
  };
})();
// 页面隐藏/关闭前把待写的存档立刻刷出去（消灭防抖丢失窗口）
try {
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') FW_SYNC.flushNow(); });
  if (typeof window !== 'undefined') window.addEventListener('pagehide', () => { FW_SYNC.flushNow(); });
} catch { }

// =====================================================================
// OFFICE GRID: footprints, rotation, placement rules
