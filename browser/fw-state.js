// Layer 1c: FW local game state & localStorage persistence (Phase 3 replaces with /api/sim/state).
// =====================================================================
let S = null, actors = [], selectedId = null, paused = false, speed = 1, dirty = true, worldDirty = true;
let floats = [], timers = [], modalQ = [], nightT = 0, ovText = null, pickT = 8, feedT = 4;
let GW = 10, GD = 8, solid = [], POIS = [], DOOR = [1, 7];
// 纯表现层的运行时状态（永不写入存档）：宕机花屏的当天标记、破产熄灯演出进度。
const FWX = { outageDay: -1, dark: null };
// 叙事记忆环：log() 顺带喂入最近的大事，供闲聊/月度旁白引用（纯文案，不入存档、不参与结算）。
const FW_MEM = { ring: [] };
function memPush(html) {
  const txt = String(html).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
  if (!txt || txt.length < 8) return;
  FW_MEM.ring.unshift({ d: S ? S.day : 0, t: txt.slice(0, 90) });
  FW_MEM.ring.length = Math.min(FW_MEM.ring.length, 10);
}
const I = () => INDUSTRIES[S.industry], CFG = () => S.cfg, CTRY = () => COUNTRIES[S.cfg.country];
const minPerSec = () => 540 / S.cfg.daySec;

// Score multiplier derived from the settings, so custom games rank fairly.
function multOf(c) {
  const ct = COUNTRIES[c.country];
  const m = Math.pow(199800 / c.cash, .3) * Math.pow(c.lead, -.7) * Math.pow(c.conv, -.9) * Math.pow(c.churn, .6) * Math.pow(c.market, -.3)
    * (c.vat ? 1.12 : 1) * (c.payroll ? 1.08 : 1) * (c.incTax ? 1.06 : 1) * (c.cogs ? 1 : .85)
    * (1 + (c.bad - .5) * .6) * (c.grace === 0 ? 1.1 : c.grace >= 5 ? .9 : 1) * (c.loans ? 1 : 1.05)
    * ({ off: .8, low: .9, normal: 1, high: 1.08 }[c.events]) * Math.pow(ct.sal / .35, .25) * (c.arcade === false ? 1.05 : 1);
  return Math.round(clamp(m, .25, 6) * 100) / 100;
}
function look() { return { skin: pick(SKINS), hair: pick(HAIRS), style: pick(STYLES) }; }

function newProject(f, cfg, preset) {
  S = {
    id: 'p' + Date.now().toString(36), created: Date.now(), name: f.name, founder: f.founder || 'You', pitch: f.pitch, problem: f.problem,
    customer: f.customer, industry: f.industry, preset, cfg, mult: multOf(cfg), realInterest: false, profile: f.profile || 'player', busy: null, seatKeys: 1, meetings: [], teamBuf: { tw: 0, ps: 0 },
    day: 1, min: 9 * 60, cash: cfg.cash, price: Math.round(INDUSTRIES[f.industry].ref * .6), customers: 0, pipeline: 0, buzz: 6,
    quality: 12, version: 0, devProg: 0, polish: 0, supportPts: 0, coverage: 1, sat: .6, equity: 100,
    office: 0, furn: [], fid: 1, style: { ...OFFICES[0].style }, netHist: [], streak: 0, campaigns: 0,
    staff: [], candidates: [], log: [], hist: [], milestones: {}, offers: {}, once: {}, quests: [], qdone: 0, feed: [], challenge: null, monthStart: { mrr: 0 },
    tut: { i: 0, done: true }, tips: {}, seen: {}, unlocked: {},
    nextEvent: 4, debtDays: 0, last: null, won: false, over: false, nextId: 1, totalRev: 0, raised: 0, best: 0,
    loan: null, taxAcc: 0, taxPaid: 0,
  };
  layoutFor(S, [{ k: 'desk' }, { k: 'desk' }, { k: 'cooler' }]);
  S.staff.push({ id: 0, name: S.founder, founder: true, role: 'dev', skill: 3, salary: 0, energy: 100, morale: 85, desk: S.furn[0].id * 10, ...(f.look || randomLook(true)) });
  refreshCandidates();
  S.idea = buildIdea(f, cfg);
  S.price = +f.price > 0 ? Math.max(1, Math.round(+f.price)) : Math.max(1, Math.round(S.idea.truth.wtp * .6));
  if (arcade()) S.quests = ['ship', 'role', 'cust'].map(makeQuest).filter(Boolean);
  track('new-game', 'New game: ' + preset);
  log(`🏁 <b>${esc(S.name)}</b> is born. It all starts in a garage.`);
  startProject();
  if (!arcade()) modal('🚀 Pure simulation', `<p>This is a pure simulation: real-world costs and taxes for <b>${CTRY().n}</b>, a tough market, and nobody to hold your hand.</p>
    <p class="note">No tap bubbles, no reward goals, no prize money. Just you, your team and the market.</p>`, [{ t: 'Open the garage' }]);
  // [已删: FW 原生引导 15 步开局教程询问弹窗 + 投资人门户文案] 停用。
  if (typeof FW_CORONER !== 'undefined' && FW_CORONER.carryCard) FW_CORONER.carryCard();   // 愿6：「上一局你说」角卡，只带原话，可关
}
// Saves from earlier versions had fixed rooms; convert them to the furniture system.
function migrate(p) {
  p.cfg.arcade ??= p.preset !== 'founder'; p.cfg.mentor ??= true; p.cfg.progressive ??= false; p.unlocked ||= {}; p.profile ||= 'player'; p.tut ||= { i: 0, done: true }; p.tips ||= {}; p.seen ||= {};
  if (p.furn && !p.seatKeys) { p.staff.forEach(e => { if (e.desk != null) e.desk *= 10; }); p.seatKeys = 1; }   // seats are now furniture id × 10 + seat
  p.meetings ||= []; p.teamBuf ||= { tw: 0, ps: 0 };
  p.netHist ||= []; p.quests ||= []; p.feed ||= []; p.monthStart ||= { mrr: 0 }; p.qdone ||= 0; p.campaigns ||= 0; p.mk ||= []; p.mkDone ||= []; p.streak ||= 0;
  if (p.furn) return p;
  p.office = clamp((p.level || 1) - 1, 0, 2); p.style = { ...OFFICES[p.office].style }; p.furn = []; p.fid = 1;
  const kinds = [...Array(Math.max(2, p.staff.length)).fill('desk'), ...Object.keys(p.items || {}).filter(k => CAT[k]), ...Array(p.plants || 0).fill('plant')];
  layoutFor(p, kinds.map(k => ({ k })));
  const desks = p.furn.filter(f => f.k === 'desk').map(f => f.id * 10);
  p.staff.forEach((e, i) => e.desk = desks[i] ?? null); p.seatKeys = 1;
  delete p.level; delete p.items; delete p.plants;
  return p;
}
function allProjects() { return store.get(STORE) || {}; }
function save() {
  if (!S) return;
  // 服务端模式：账本在服务端，本地只做渲染骨架，不写本地存档。
  // 但办公室/家具/员工属原生场景快照，产品/验证/招聘/市场属原生经营快照，
  // 两者都是客户端观测数据，必须各自排队同步，否则做完实验/招完人不会上报。
  if (typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled) {
    if (typeof FW_SERVER.queueSceneSave === 'function') FW_SERVER.queueSceneSave();
    if (typeof FW_SERVER.queueNativeSave === 'function') FW_SERVER.queueNativeSave();
    return;
  }
  const all = allProjects(); all[S.id] = S; store.set(STORE, all); store.set(STORE + '-last', S.id);
}
function loadProject(id) { const p = allProjects()[id]; if (p) { S = migrate(p); startProject(); } }
function startProject() {
  rebuildSolid(); assignDesks();
  clearChars();
  actors = S.staff.map(e => new Actor(e, false));
  // 读档一致性：创始人正在外面跑测试时，保持"外出"状态（纯表现；产出停摆由 founderBusy 决定）
  if (typeof founderBusy === 'function' && founderBusy()) { const fa = actors.find(x => x.emp.founder); if (fa) { fa.task = 'out'; fa.hiddenOut = true; } }
  selectedId = null; floats = []; timers = []; modalQ = []; paused = false; syncPause();
  if (build.on) exitBuild();
  mentorHide(); document.body.classList.toggle('real', !arcade() && !S.trial);
  document.getElementById('cname').textContent = S.name;
  const scenarioTag = typeof FW_MODEL !== 'undefined' ? FW_MODEL.scenario().title : '';
  const dt = document.getElementById('diffTag');
  dt.textContent = scenarioTag ? `${PRESET_LABEL[S.preset]} · ${scenarioTag}` : PRESET_LABEL[S.preset];
  dt.className = 'diff d-' + S.preset;
  document.getElementById('home').hidden = true;
  document.body.classList.remove('nogame');
  resize(); syncMenus();
  restoreWins();
  if (!S.quests.length && arcade()) refillQuests();
  renderGoals(); renderFeed();
  focusOffice(true);
  dirty = true;
}
function log(html) { S.log.unshift({ d: S.day, t: hhmm(), html }); if (S.log.length > 150) S.log.length = 150; if (wins.log) dirty = true; memPush(html); }
function toast(text, kind = '') {
  sfx(kind === 'good' ? 'good' : kind === 'bad' ? 'bad' : 'note');
  const el = document.createElement('div'); el.className = 'toast ' + kind; el.innerHTML = text;
  const box = document.getElementById('toasts'); box.appendChild(el);
  while (box.children.length > 5) box.firstChild.remove();
  setTimeout(() => el.style.opacity = 0, 4200); setTimeout(() => el.remove(), 4800);
}
const hhmm = () => { const m = Math.floor(S.min); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
let celeT = 0;
function celebrate(big, small) {
  if (S && !arcade()) return toast(`${big}${small ? ' · ' + small : ''}`, 'good');   // pure simulation: no confetti
  sfx('fanfare');
  const el = document.getElementById('cele'), cols = ['#ff5b5b', '#ffd27e', '#7ee0ff', '#8dffb0', '#c49bff', '#ff9ab8'];
  el.innerHTML = `<b>${big}</b>${small ? `<span>${small}</span>` : ''}` + Array.from({ length: 26 }, (_, i) => {
    const a = rand(0, Math.PI * 2), d = rand(90, 220);
    return `<i style="left:${rand(10, 90)}%;background:${cols[i % cols.length]};--dx:${(Math.cos(a) * d).toFixed(0)}px;--dy:${(Math.sin(a) * d + 60).toFixed(0)}px;--rot:${rand(-400, 400).toFixed(0)}deg;animation-delay:${rand(0, .25).toFixed(2)}s"></i>`;
  }).join('');
  el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  clearTimeout(celeT); celeT = setTimeout(() => el.classList.remove('go'), 3300);
}

// =====================================================================
// ECONOMY
