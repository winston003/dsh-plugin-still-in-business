// Layer 4b (FW Content — target for Phase 2 removal/replacement): industry flavor, Mentor mentor, title, guide, walls, char creator.
// =====================================================================
// INDUSTRY FLAVOR: what Mentor says about each business, what customers post, and events specific to it
// =====================================================================
const IND_INFO = {
  saas: { intro: () => `You're building <b>software</b>. Your ${roleName('dev')}s write the code and every release adds features. Customers pay every month, and serving one more costs almost nothing, but buggy software makes people cancel.`,
    posts: ['{P} saved me three hours this week ⏱️', 'Does {P} have a dark mode? Asking for my eyes 🌙', 'Wish {P} integrated with my calendar 📅', 'Our whole team moved to {P} 🙌'] },
  ecommerce: { intro: () => `You run an <b>online store</b>. Each new catalog brings better products. Margins are thin: more than half of every sale goes to stock and shipping, so volume and a fair price matter.`,
    posts: ['My {P} order arrived a day early 📦✨', 'The packaging from {P} is so cute 🎁', 'Bought a gift on {P}, they loved it 💝', 'Waiting for the next {P} drop 👀'] },
  food: { intro: () => `You run a <b>café</b>. Your ${roleName('dev')} creates the menu, regulars come back every month, and rent and ingredients are expensive. A great menu and quick service keep regulars loyal.`,
    posts: ['The coffee at {P} hits different ☕', 'Tried the new menu at {P} 🤤', 'Line out the door at {P} again 😅', 'Best brunch spot in town: {P} 🥞'] },
  services: { intro: () => `You run an <b>agency</b>. You'll have few clients, but each pays a lot and expects a lot of attention. Your ${roleName('support')}s keep them happy and your ${roleName('sales')} wins new ones.`,
    posts: ['{P} delivered our project ahead of schedule 👏', 'Our account manager at {P} actually listens 💬', 'Hired {P} for our rebrand. Great call 🎯'] },
};
const IND_EVENTS = [
  // software
  { ind: 'saas', cond: () => S.customers > 10, run() {
    const c = Math.round((800 + S.customers * 4) / 50) * 50;
    modal('🔐 Security vulnerability', `<p>A researcher found a hole that could expose customer data. They ask for a <b>${money(c)}</b> bug bounty and want it fixed this week.</p>`, [
      { t: `Pay the bounty and fix it (${money(c)})`, cost: c, f() { S.cash -= c; S.buzz += 4; log('🔐 Paid a bug bounty and fixed a security hole.'); } },
      { t: 'Patch it quietly ourselves', sec: true, f() { S.devProg = Math.max(0, S.devProg - verCost() * .3);
        if (Math.random() < .4) { const l = Math.round(S.customers * .1); S.customers -= l; S.buzz = Math.max(0, S.buzz - 15); post('Heard {P} leaked user data 😬', 'neg'); toast(`🔐 The leak went public: −${l} customers`, 'bad'); log(`🔐 Data leak: lost ${l} customers.`); } } }], 'crisis');
  } },
  { ind: 'saas', good: true, cond: () => S.quality >= 40, run() {
    S.buzz += 20; S.pipeline += Math.round(10 * CFG().lead); post('{P} is "App of the day"! Downloading 📲', 'pos');
    modal('⭐ App of the day', `<p>The app store featured ${esc(S.name)} on its front page.</p><p class="note">Buzz +20 and a wave of new leads.</p>`, [{ t: 'Screenshot it!' }], 'good');
  } },
  { ind: 'saas', good: true, cond: () => S.version >= 2, run() {
    modal('🔌 Integration partner', `<p>A popular tool wants to integrate with ${esc(S.name)}. It takes a big chunk of developer time, but all their users would see you.</p>`, [
      { t: 'Build it (−35% build progress, +25 leads, +15 buzz)', f() { S.devProg = Math.max(0, S.devProg - verCost() * .35); S.pipeline += Math.round(25 * CFG().lead); S.buzz += 15; } },
      { t: 'Stay focused on our roadmap', sec: true }], 'choice');
  } },
  { ind: 'saas', cond: () => S.customers > 40, run() {
    const c = Math.round(S.customers * 6 / 10) * 10;
    modal('☁️ Cloud bill spike', `<p>Usage grew faster than planned and this month's server bill is <b>${money(c)}</b> over budget.</p>`, [
      { t: `Pay it (${money(c)})`, cost: c, f() { S.cash -= c; } },
      { t: 'Optimize the code (−40% build progress)', sec: true, f() { S.devProg = Math.max(0, S.devProg - verCost() * .4); } }], 'bad');
  } },
  // online store
  { ind: 'ecommerce', good: true, cond: () => S.customers > 5 && S.version >= 1, run() {
    modal('🛍️ Black Friday', '<p>Everyone is shopping today. A 30% discount would bring a flood of orders but squeeze this month\'s margin.</p>', [
      { t: 'Run the sale', f() { const n = Math.max(2, Math.round(S.customers * .15 * CFG().conv)); S.customers += n; S.cash -= Math.round(n * S.price * .3); S.buzz += 12; log(`🛍️ Black Friday: +${n} customers.`); toast(`🛍️ +${n} customers from the sale`, 'good'); } },
      { t: 'Keep full prices', sec: true, f() { S.pipeline += 6; } }], 'good');
  } },
  { ind: 'ecommerce', cond: () => S.customers > 10, run() {
    const c = Math.round((300 + S.customers * 5) / 50) * 50;
    modal('🚚 Supplier delay', '<p>Your supplier is two weeks late and customers are waiting for their orders.</p>', [
      { t: `Pay for express air freight (${money(c)})`, cost: c, f() { S.cash -= c; } },
      { t: 'Apologize and wait', sec: true, f() { S.coverage *= .7; S.sat = Math.max(0, S.sat - .1); post('Ordered from {P} two weeks ago. Still nothing 📦😤', 'neg'); } }], 'bad');
  } },
  { ind: 'ecommerce', good: true, cond: () => S.quality > 25, run() {
    const c = 1500;
    modal('📸 Unboxing video', `<p>A creator with 400k followers offers a sponsored unboxing of your products for <b>${money(c)}</b>.</p>`, [
      { t: `Sponsor it (${money(c)})`, cost: c, f() { S.cash -= c; S.buzz += 22 + S.quality / 5; post('That unboxing of {P} made me order one 😍', 'pos'); } },
      { t: 'Pass', sec: true }], 'choice');
  } },
  { ind: 'ecommerce', cond: () => S.customers > 25, run() {
    const c = Math.round(S.customers * S.price * .08 / 10) * 10;
    modal('↩️ Wave of returns', `<p>A batch arrived damaged and customers want refunds (<b>${money(c)}</b>).</p>`, [
      { t: `Refund everyone (${money(c)})`, cost: c, f() { S.cash -= c; S.sat = Math.min(1, S.sat + .03); } },
      { t: 'Offer store credit only', sec: true, f() { const l = Math.round(S.customers * .05); S.customers -= l; post('{P} refused my refund. Never again 👎', 'neg'); } }], 'bad');
  } },
  // café
  { ind: 'food', cond: () => S.day > 3, run() {
    const c = 900 + S.office * 600;
    modal('🧑‍⚕️ Health inspection', `<p>An inspector shows up unannounced. The kitchen needs some fixes (<b>${money(c)}</b>) to pass with a top grade.</p>`, [
      { t: `Fix everything (${money(c)})`, cost: c, f() { S.cash -= c; S.buzz += 3; toast('🧑‍⚕️ Passed with an A', 'good'); } },
      { t: 'Hope for the best', sec: true, f() { if (Math.random() < .5) { const l = Math.round(S.customers * .08); S.customers -= l; S.cash -= Math.round(mrr() / 15); toast(`🧑‍⚕️ Failed: closed 2 days, −${l} regulars`, 'bad'); log('🧑‍⚕️ Failed the health inspection.'); } else toast('🧑‍⚕️ Passed, barely', 'good'); } }], 'choice');
  } },
  { ind: 'food', good: true, cond: () => S.version >= 1, run() {
    const ok = S.quality >= 45;
    S.buzz = Math.max(0, S.buzz + (ok ? 25 : -8));
    post(ok ? 'Read the review of {P}. Booking a table this weekend 🍽️' : 'The critic was not kind to {P} 😬', ok ? 'pos' : 'neg');
    modal('🍽️ Food critic', `<p>A well-known critic ate at ${esc(S.name)} yesterday without telling anyone. The verdict: <b>${ok ? '“A hidden gem.”' : '“Not there yet.”'}</b></p><p class="note">${ok ? 'Buzz +25' : 'Buzz −8. A better menu (quality 45+) earns better reviews.'}</p>`, [{ t: 'OK' }], ok ? 'good' : 'bad');
  } },
  { ind: 'food', good: true, cond: () => S.customers > 5, run() {
    modal('🛵 Delivery app', '<p>A delivery app wants to list you. More orders, but they keep a 25% commission on each one.</p>', [
      { t: 'Sign up (+30 leads, pay commission)', f() { S.pipeline += Math.round(30 * CFG().lead); S.cash -= Math.round(mrr() * .05); S.buzz += 8; S.once.delivery = true; } },
      { t: 'Stay dine-in only', sec: true }], 'good');
  } },
  { ind: 'food', cond: () => S.once.delivery && S.customers > 15, run() {   // apps raise their cut once you depend on them
    const c = Math.round(mrr() * .04 / 10) * 10 + 100;
    modal('🛵 Delivery app raises its commission', `<p>The delivery app is raising its cut from 25% to 32%. That costs you about <b>${money(c)}</b> more each month.</p>`, [
      { t: `Accept it (−${money(c)})`, cost: c, f() { S.cash -= c; } },
      { t: 'Leave the app and push our own pickup orders', sec: true, f() { S.once.delivery = false; S.pipeline = Math.max(0, S.pipeline - Math.round(10 * CFG().lead)); S.buzz += 3; log('🛵 Left the delivery app.'); } },
      { t: 'Negotiate (50% chance)', sec: true, f() { if (Math.random() < .5) toast('🛵 They kept your old rate', 'good'); else { S.once.delivery = false; S.buzz = Math.max(0, S.buzz - 6); toast('🛵 Talks failed: they delisted you', 'bad'); } } }], 'bad');
  } },
  { ind: 'food', cond: () => S.staff.some(e => e.role === 'dev' && !e.founder), run() {
    const e = pick(S.staff.filter(e => e.role === 'dev' && !e.founder)), up = Math.round(e.salary * .2 / 50) * 50;
    modal(`👨‍🍳 ${esc(e.name)} got an offer`, `<p>A restaurant across the street offered ${esc(e.name)}, your ${roleName(e.role)}, <b>${money(up)}</b> more per month. Regulars come for their food.</p>`, [
      { t: `Match it (+${money(up)}/mo)`, f() { e.salary += up; e.morale = Math.min(100, e.morale + 10); } },
      { t: 'Let them go', sec: true, f() { fire(e, true); S.sat = Math.max(0, S.sat - .05); S.devProg = Math.max(0, S.devProg - verCost() * .25); log(`👨‍🍳 ${esc(e.name)} left for a competitor.`); post('The food at {P} is not the same lately 🤔', 'neg'); } }], 'crisis');
  } },
  { ind: 'food', cond: () => S.day > 10, run() {
    const c = 1200 + S.office * 400;
    modal('☕ The espresso machine broke', `<p>Your main machine died in the middle of the morning rush. A repair technician can come today for <b>${money(c)}</b>.</p>`, [
      { t: `Repair it today (${money(c)})`, cost: c, f() { S.cash -= c; } },
      { t: 'Use the backup machine for a while', sec: true, f() { S.sat = Math.max(0, S.sat - .06); S.coverage *= .85; post('Waited 20 minutes for a coffee at {P} ☕😩', 'neg'); } }], 'bad');
  } },
  { ind: 'food', good: true, cond: () => S.customers > 8, run() {
    const c = 500;
    modal('🌡️ Heat wave', `<p>It's the hottest week of the year and nobody wants hot drinks. A cold menu (iced coffee, smoothies) would cost <b>${money(c)}</b> to set up.</p>`, [
      { t: `Launch a cold menu (${money(c)})`, cost: c, f() { S.cash -= c; S.buzz += 12; S.pipeline += Math.round(8 * CFG().lead); post('Iced coffee at {P} saved my week 🧊', 'pos'); } },
      { t: 'Ride it out', sec: true, f() { S.cash -= Math.round(mrr() / 12); toast('🌡️ A slow week: fewer sales', 'bad'); } }], 'choice');
  } },
  { ind: 'food', cond: () => S.customers > 10, run() {
    const c = Math.round(mrr() * .12 / 10) * 10 + 200;
    modal('🥑 Ingredient prices spike', `<p>Your key ingredients got much more expensive this month (<b>${money(c)}</b> extra).</p>`, [
      { t: `Absorb it (${money(c)})`, cost: c, f() { S.cash -= c; } },
      { t: 'Raise prices 10%', sec: true, f() { S.price = Math.round(S.price * 1.1); post('{P} got more expensive this week 🤨', 'neg'); dirty = true; } }], 'bad');
  } },
  // agency
  { ind: 'services', good: true, cond: () => S.version >= 1, run() {
    const c = 1500, p = clamp(S.quality / 100 + .1, .15, .85);
    modal('📄 Big tender', `<p>A large company opened a tender. Preparing a proposal costs <b>${money(c)}</b>. With your current quality you have about a <b>${pct(p)}</b> chance to win.</p>`, [
      { t: `Send a proposal (${money(c)})`, cost: c, f() { S.cash -= c; if (Math.random() < p) { S.customers += 2; celebrate('📄 Tender won!', '+2 big clients'); log('📄 Won a tender: +2 clients.'); } else toast('📄 Lost the tender to a bigger agency', 'bad'); } },
      { t: 'Skip it', sec: true }], 'choice');
  } },
  { ind: 'services', good: true, cond: () => S.customers >= 3 && S.sat > .7, run() {
    newCustomer(null); S.buzz += 6;
    modal('🤝 Referral', `<p>A happy client recommended ${esc(S.name)} to a partner company, and they just signed.</p><p class="note">+1 client. Happy clients bring more clients.</p>`, [{ t: 'Send a thank-you gift' }], 'good');
  } },
  { ind: 'services', cond: () => S.customers >= 4, run() {
    const v = Math.round(S.price * 1.5);
    modal('🐢 Late payment', `<p>A client is 60 days late on a <b>${money(v)}</b> invoice.</p>`, [
      { t: `Offer 10% off to get paid now (−${money(v * .1)})`, f() { S.cash -= v * .1; } },
      { t: 'Chase them firmly', sec: true, f() { if (Math.random() < .6) toast('🐢 They paid in full', 'good'); else { S.cash -= v; S.customers--; toast(`🐢 They never paid (−${money(v)}) and left`, 'bad'); } } }], 'bad');
  } },
  { ind: 'services', cond: () => employees().length > 0, run() {
    const e = pick(employees()), fee = Math.round(e.salary * 3 / 100) * 100;
    modal(`🎯 A client wants to hire ${esc(e.name)}`, `<p>Your biggest client loves ${esc(e.name)} and wants them in-house. They offer a <b>${money(fee)}</b> placement fee.</p>`, [
      { t: `Accept the fee (+${money(fee)})`, f() { S.cash += fee; log(`🎯 ${esc(e.name)} joined a client (+${money(fee)}).`); fire(e, true); } },
      { t: 'Keep them (+morale)', sec: true, f() { e.morale = Math.min(100, e.morale + 15); } }], 'crisis');
  } },
];
EVENTS.push(...IND_EVENTS);

// =====================================================================
// MENTOR: Mentor runs the tutorial, explains every window and steps in when something goes wrong
// =====================================================================
const arcade = () => !!S && S.cfg.arcade !== false;
const mentorOn = () => !!S && S.cfg.mentor !== false;
// [已注释: FW 原生引导 15 步强制教程开关与 TUT_PICKS 判断]
// 原因: 已停用 FW 15 步 SaaS 引导剧情，保留 mentorShow() 容器。
// 原代码: const tutOn = () => mentorOn() && !!S.tut && !S.tut.done;
const tutOn = () => false;
const mentorEl = document.getElementById('mentor'), mtext = document.getElementById('mtext'), mtask = document.getElementById('mtask');
const mnext = document.getElementById('mnext'), mskip = document.getElementById('mskip'), mstep = document.getElementById('mstep');
const MT = { mode: null, html: '', plain: '', shown: 0, hold: false, ttl: 0, hlEl: null, doneT: 0, win: null };
const mentorHolds = () => MT.mode === 'tut' && MT.hold;
function mentorShow(html, { mode = 'tip', hold = false, task = null, next = 'Got it', skip = null, ttl = 0, win = null, label = '' } = {}) {
  html = trHTML(html);
  const tmp = document.createElement('div'); tmp.innerHTML = html;
  Object.assign(MT, { mode, html, plain: stripEmoji(tmp.textContent), shown: 0, hold, ttl, win });
  mtext.textContent = ''; mentorEl.hidden = false; mentorEl.classList.add('talk'); mstep.textContent = label ? tr(label) : label;
  mtask.hidden = !task; if (task) { mtask.textContent = '🎯 ' + tr(task); mtask.classList.remove('ok'); }
  mnext.hidden = !next; mnext.textContent = next ? tr(next) : '';
  mskip.hidden = !skip; mskip.textContent = skip ? tr(skip) : '';
  sfx('pop');
}
function mentorHide() { mentorEl.hidden = true; MT.mode = null; setHl(null); }
function finishTyping() { MT.shown = MT.plain.length; mtext.innerHTML = MT.html; mentorEl.classList.remove('talk'); }
function mentorTick(dt) {   // typewriter text with little voice blips, then auto-hide for tips
  if (MT.mode == null) return;
  if (MT.shown < MT.plain.length) {
    const n = Math.min(MT.plain.length, MT.shown + dt * 75);
    if (Math.floor(n / 4) > Math.floor(MT.shown / 4)) sfx('blip');
    MT.shown = n;
    if (n >= MT.plain.length) finishTyping(); else mtext.textContent = MT.plain.slice(0, Math.floor(n));
  } else if (MT.ttl > 0 && (MT.ttl -= dt) <= 0) mentorHide();
}
mtext.addEventListener('click', e => {
  if (MT.shown < MT.plain.length) return finishTyping();
  const a = e.target.closest('[data-act=realdata]'); if (a) addRealData(a.dataset.k);
});
function setHl(el) { if (MT.hlEl === el) return; MT.hlEl?.classList.remove('hl'); MT.hlEl = el; el?.classList.add('hl'); }
mentorEl.addEventListener('pointerenter', () => { if (MT.mode === 'tip' && MT.ttl > 0) MT.ttl = Math.max(MT.ttl, 8); });

// [已删] 15 步引导剧情 TUT 与强制解锁节奏；保留空实现与 mentorShow 容器。
const TUT_PICKS = -1, TUT_REVEAL = 0;
function tutShow() {}
function tutNext() {}
function tutEnd() {}
mnext.onclick = () => {
  if (MT.shown < MT.plain.length) return finishTyping();
  mentorHide();
};
mskip.onclick = () => {
  const w = MT.win; mentorHide(); if (w) openWin(w);
};
function mentorUpdate() {
  // [已注释: FW 原生 TUT 进度驱动与节点高亮循环；停用后仅清理 tut-early 遮罩态]
  if (!S) return;
  document.body.classList.remove('tut-early');
  if (MT.mode === 'tut') mentorHide();
  if (!MT.mode) setHl(null);
}

// "What is this?": Mentor explains each window the first time you open it, and again from its ? button.
const HELP = {
  product: () => `<b>Product.</b> ${roleName('dev')}s build the next ${I().prod} (blue bar) and ${roleName('design')}s polish it (pink bar). Each release raises quality, which raises the fair price and how many leads buy. Support coverage keeps customers from leaving.`,
  market: () => `<b>Marketing & sales.</b> Buzz brings leads every day and fades 12% daily, so keep feeding it. ${roleName('sales')} staff turn leads into customers, and a few buy on their own. Start near the fair price, then test higher.`,
  finance: () => `<b>Finance.</b> Valuation is roughly a year of revenue times a multiple that grows with quality, plus cash, minus debt. "Yesterday" breaks down the last day.${CFG().loans ? ' A loan buys time, but it costs interest and counts against your valuation.' : ''}`,
  team: () => `<b>Team.</b> Schedule meetings here (stand-ups, planning, syncs) and watch teamwork and problem solving. The yellow bar is energy (people take breaks to refill it) and the green one is morale. Tired or unhappy people work slower${CFG().quitting ? ' and may quit' : ''}. Click someone to see their desk bonus.`,
  hire: () => `<b>Hiring.</b> Everyone needs a desk. Stars are skill: a ★★★★ person does about twice the work of a ★★ one, for a higher salary. Salaries are monthly, so check how long your cash lasts first.`,
  build: () => `<b>Office.</b> Buy furniture and arrange it with 🔨 Build. Break items (coffee, sofa) help everyone; work and decor items only help desks inside their circle. When you meet the requirements, you can move somewhere bigger.`,
  pitch: () => `<b>Idea & memo.</b> Your assumptions (what you guessed vs. what you know), your evidence and decisions, and a stress test of your plan in 100 possible worlds.${S.profile === 'founder' ? ' Add real-world data with "+ real data": the simulation will follow it.' : ''} Copy it or print it.`,
  validate: () => `<b>Validate.</b> Every idea rests on guesses: how many customers, what they pay, how many stay. Each project has a hidden truth, and it is usually a bit worse than founders expect. Run tests to find out before you spend on salaries.`,
  log: () => `<b>Logbook.</b> Everything that happened, day by day. Handy for seeing where the money went.`,
  person: () => `<b>Person.</b> Their energy, morale and workspace bonus. A raise lifts morale; letting someone go lowers everyone else's a little.`,
};
function helpFor(k) { if (!mentorOn() || tutOn()) return; mentorShow(HELP[k](), { ttl: 30, label: WIN[k].t }); }

// [已删] 自动弹窗说教规则 TIPS / tipCheck；保留 ? 按钮的 HELP[k]() 说明与 #mentor 气泡渲染外壳。
let tipT = 6;
function tipCheck() {}

// 月度旁白（每 30 天一次，由 endDay 调用）：用当月 MRR 与记忆环拼一段一针见血的复盘。
// 结算归内核：这里只读 hist 与 FW_MEM，不改任何数值；句子走 i18n 模板（{} 槽位）。
function monthlyNote() {
  if (!mentorOn() || !S || S.over) return;
  const h = S.hist, n = h.length, prev = n > 30 ? h[n - 31] : (h[0] || 0), now = mrr();
  const mem = FW_MEM.ring.filter(m => m.d > S.day - 30);
  const good = mem.find(m => /🚀|🏆|🎯|🦄|💼|⭐|📈/.test(m.t)), bad = mem.find(m => /🔥|😞|🌧️|🔒|quit|left/.test(m.t));
  const head = tr(`Month ${Math.max(1, Math.round(S.day / 30))} recap: MRR ${money(prev)} → ${money(now)}.`);
  const tail = good ? tr('Highlight of the month: {}').replace('{}', good.t)
    : bad ? tr('Bumpy moment: {}').replace('{}', bad.t)
    : tr('Nothing dramatic — a steady month.');
  mentorShow(`📅 <b>${tr('Monthly note')}</b><br>${esc(head)}<br><span class="note">${esc(tail)}</span>`, { ttl: 36, label: tr('Mentor') });
}

// =====================================================================
// TITLE SCREEN: a fully upgraded headquarters with its own busy crew behind the menu
// =====================================================================
const titleEl = document.getElementById('title'), tbtns = document.getElementById('tbtns'), tset = document.getElementById('tset'), tsetb = document.getElementById('tsetb');
const titleOpen = () => !titleEl.hidden;
const menuChars = new THREE.Group(); scene.add(menuChars);
let crew = null, crewDesk = {};
function makeCrew() {
  crew = []; crewDesk = {};
  const emp = i => { const r = pick(Object.keys(ROLES)); return { id: 5000 + i, name: pick(NAMES_BY_ROLE[r] || NAMES), role: r, energy: 100, morale: 100, ...look() }; };
  let i = 0;
  MENU_ST.furn.forEach(f => { let di = 0; spotsOf(f).forEach(s => {
    if (Math.random() < (s.desk ? .45 : .6) + (ui.gfx === 'low' ? .3 : 0)) return;   // some empty seats look natural and keep the scene light
    const a = { emp: emp(i++), x: s.tile[0], y: s.tile[1], dir: s.face, state: 'idle', task: s.desk ? 'desk' : s.meet ? 'meet' : 'break', poi: s.desk ? null : s, phase: 0 };
    if (s.desk) crewDesk[f.id * 10 + di++] = a;
    crew.push(a);
  }); });
  // a few people walking up and down the free aisles
  const O = OFFICES[MENU_ST.office], block = new Set();
  MENU_ST.furn.forEach(f => { if (!CAT[f.k].walk) cellsOf(f).forEach(c => block.add(key(...c))); spotsOf(f).forEach(s => block.add(key(...s.tile))); });
  const runs = [];
  for (let z = 1; z < O.d - 1; z++) {
    let x0 = null;
    for (let x = 0; x <= O.w; x++) {
      const free = x < O.w && !block.has(key(x, z));
      if (free && x0 === null) x0 = x;
      if (!free && x0 !== null) { if (x - x0 >= 6) runs.push([x0, x - 1, z]); x0 = null; }
    }
  }
  runs.sort(() => Math.random() - .5).slice(0, 4).forEach(([a, b, z]) => {
    const w = { emp: emp(i++), x: rand(a, b), y: z, dir: 'right', state: 'walking', task: 'wander', phase: 0, run: [a, b], v: Math.random() < .5 ? 1 : -1 };
    crew.push(w);
  });
  crew.forEach(a => { a.mesh = makeChar(a); a.mesh.traverse(o => o.castShadow = false); menuChars.add(a.mesh); });   // no crew shadows: halves the draw calls
}
function crewTick(t, dt) {
  if (!crew) makeCrew();
  for (const a of crew) {
    if (a.run) {
      a.x += a.v * SPEED * .7 * dt; a.phase += dt * 9;
      if (a.x > a.run[1]) { a.x = a.run[1]; a.v = -1; } else if (a.x < a.run[0]) { a.x = a.run[0]; a.v = 1; }
      a.dir = a.v > 0 ? 'right' : 'left';
    }
    updateChar(a, t, dt); a.mesh.userData.ring.visible = false;
  }
}
function titleCam() { const O = OFFICES[MENU_ST.office]; Object.assign(cam, { x: O.w / 2, z: O.d / 2, dist: innerHeight > innerWidth ? 66 : 42, pitch: .7, yaw: -.35, goal: null }); }

function showTitle() {
  if (S) save();
  if (build.on) exitBuild();
  closeMenus(); document.getElementById('home').hidden = true;
  titleEl.hidden = false; tset.hidden = true; document.body.classList.add('titling');
  renderTitle(); titleCam(); worldDirty = true; shots = null;
  // [已注释: FW 首次进入标题页弹出引导三选一身份询问 docIntro()]
  // 原因: 停用引导 SaaS 引导剧情，直接呈现主标题菜单。
  // if (!ui.introSeen) docIntro();
}
function hideTitle() {
  titleEl.hidden = true; document.body.classList.remove('titling'); worldDirty = true;
  if (S) { focusOffice(true); dirty = true; }
}
function lastGame() {
  if (S && !S.over) return S;
  const id = store.get(STORE + '-last'), p = id && allProjects()[id];
  return p && !p.over ? p : null;
}
function renderTitle() {
  const g = lastGame(), n = Object.keys(allProjects()).length;
  const feat = window.FW_FEATURES || { off: () => false };
  const server = typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled;
  const state = { g, n, esc, money, server };
  // 标题按钮由槽位注册表渲染（fw-title-slots.js）：内建条目 + 恢复模块 + 社区注册条目同场竞技。
  let items = FW_TITLE_SLOTS.visible(feat, state);
  // 远程运行时模式：continue/new/load/quick/scout 都是本地存档语义（进度在服务端），只留 回到经营/设置/指南。
  if (server) {
    items = items.filter(e => e.id === 'resume' || e.id === 'daily' || e.id === 'settings' || e.id === 'howto');   // Daily 纯客户端模拟，不碰账本，server 模式可玩
    tbtns.innerHTML = FW_TITLE_SLOTS.render(items, state)
      + '<p class="note">' + trHTML('☁️ Remote runtime mode — progress lives on the server. Client tools only (settings / how to play).') + '</p>';
    return;
  }
  tbtns.innerHTML = FW_TITLE_SLOTS.render(items, state);
}
function titlePanel(title, html) {
  tsetb.classList.remove('wide'); tsetb.innerHTML = `<h2>${title}</h2>${html}<div class="mbtns"><button class="btn" data-tclose>Close</button></div>`;
  tset.hidden = false;
}
const TITLE_FEATURE = { quick: 'ideaLab', daily: 'daily', scout: 'scout', howto: 'mentor' };
function openSettings() {
      // 用户侧模块开关：部署配置定边界（disabled 硬关 / locked 常开），其余由玩家自选，
      // 偏好存浏览器。锁定的入口显示 🔒 且不可切换。
      let modRows = '';
      if (window.FW_FEATURES) {
        const row = (label, kind, key) => {
          const locked = kind === 'f' ? !FW_FEATURES.canToggle(key) : !FW_FEATURES.canToggleModule(key);
          const off = kind === 'f' ? FW_FEATURES.off(key) : FW_FEATURES.moduleOff(key);
          return `<label class="tsrow chk"><span>${label}${locked ? ' 🔒' : ''}</span><input type="checkbox" data-fwmod="${kind}:${key}" ${off ? '' : 'checked'} ${locked ? 'disabled' : ''} style="width:auto"></label>`;
        };
        const feats = [['🪪 Profile (founder CV)', 'profile'], ['⚡ Idea lab (Test my idea)', 'ideaLab'], ['📅 Daily', 'daily'], ['🕵️ Scout mode', 'scout'], ['🎯 Goals panel', 'goals'], ['❓ How to play', 'mentor']];
        const mods = [['🛠️ Product', 'product'], ['🔬 Validate', 'validate'], ['📣 Market', 'market'], ['💰 Finance', 'finance'], ['👥 Team', 'team'], ['🧑‍💼 Hiring', 'hire'], ['🏢 Office', 'office'], ['🔨 Build', 'build'], ['📄 Memo', 'pitch'], ['📜 Log', 'log']];
        modRows = '<div class="tsrow"><span>🧩 Modules</span></div>'
          + feats.map(([l, k]) => row(l, 'f', k)).join('')
          + mods.map(([l, k]) => row(l, 'm', k)).join('');
      }
      titlePanel('⚙️ Settings', `<div class="tsrow"><span>🌐 Language</span>${langSelect('tLang')}</div>
        <div class="tsrow"><span>🔊 Effects</span><input type="range" id="tVolSfx" min="0" max="1" step="0.05" aria-label="Effects volume"></div>
        <div class="tsrow"><span>🎵 Music</span><input type="range" id="tVolMus" min="0" max="1" step="0.05" aria-label="Music volume"></div>
        <div class="tsrow"><span>🖥️ Graphics</span><select id="tGfx" style="width:auto"><option value="high">High (shadows)</option><option value="low">Low (faster, saves battery)</option></select></div>
        <div class="tsrow"><span>🎬 Title screen</span><select id="tBg" style="width:auto"><option value="cinema">Cinematic shots</option><option value="tower">Tower overview</option></select></div>
        <label class="tsrow chk"><span>🏷️ Name tags</span><input type="checkbox" id="tNames" ${ui.names ? 'checked' : ''} style="width:auto"></label>
        <div class="tsrow"><span>✨ Intro</span><button class="btn sec" id="tSplash">Replay the intro animation</button></div>
        <label class="tsrow chk"><span>🪟 Several windows</span><input type="checkbox" id="tMulti" ${ui.multiWin ? 'checked' : ''} style="width:auto"> <small class="note">Off: opening a window folds the others</small></label>
        <div class="tsrow"><span>🪟 Windows</span><button class="btn sec" id="tLayout">Reset window positions</button></div>
        ${modRows}
        <p class="tcred"><a href="#" id="tCred">Credits</a></p>`);
      document.getElementById('tLang').onchange = ev => setLang(ev.target.value);
      document.getElementById('tCred').onclick = ev => { ev.preventDefault(); showCredits(); };
      audioLevels();
      document.getElementById('tVolSfx').oninput = ev => { ui.sfx = +ev.target.value; audioLevels(); saveUI(); sfx('coin'); };
      document.getElementById('tVolMus').oninput = ev => { ui.music = +ev.target.value; audioLevels(); saveUI(); };
      document.getElementById('tGfx').value = ui.gfx;
      document.getElementById('tBg').value = ui.titleBg || 'cinema';
      document.getElementById('tBg').onchange = ev => { ui.titleBg = ev.target.value; saveUI(); shots = null; titleCam(); };
      document.getElementById('tGfx').onchange = ev => { ui.gfx = ev.target.value; saveUI(); applyGfx(); menuChars.clear(); crew = null; };
      document.getElementById('tNames').onchange = ev => { ui.names = ev.target.checked; saveUI(); syncMenus(); };
      document.getElementById('tSplash').onclick = () => { tset.hidden = true; playSplash(); };
      document.getElementById('tMulti').onchange = ev => { ui.multiWin = ev.target.checked; saveUI(); syncMenus(); };
      document.getElementById('tLayout').onclick = ev => { ui.pos = {}; ui.min = {}; saveUI(); ev.target.textContent = '✔ Done'; };
      // 用户侧开关生效：入口即时显隐，经济与判定不变。
      const TITLE_BUTTON_OF = { ideaLab: 'quick', scout: 'scout', mentor: 'howto', goals: 'goals' };
      tsetb.querySelectorAll('[data-fwmod]').forEach(el => el.onchange = () => {
        const [kind, key] = el.dataset.fwmod.split(':');
        const on = el.checked;
        const ok = kind === 'f' ? FW_FEATURES.set(key, on) : FW_FEATURES.setModule(key, on);
        if (!ok) return;
        if (kind === 'm' && typeof FW_MODEL !== 'undefined') FW_MODEL.syncSurfaces();
        if (kind === 'f' && typeof dirty !== 'undefined') dirty = true;
        const btnKey = TITLE_BUTTON_OF[key];
        if (btnKey) { const stale = tbtns.querySelector(`[data-t="${btnKey}"]`); if (stale) stale.style.display = on ? '' : 'none'; }
      });
    }

tbtns.addEventListener('click', e => {
  const t = e.target.closest('[data-t]'); if (!t) return;
  const gated = TITLE_FEATURE[t.dataset.t];
  if (gated && window.FW_FEATURES && FW_FEATURES.off(gated)) return;
  if (window.FW_TITLE_SLOTS && FW_TITLE_SLOTS.dispatch(t.dataset.t)) return;
  switch (t.dataset.t) {
    case 'continue': { const g = lastGame(); if (g !== S) loadProject(g.id); hideTitle(); if (!document.getElementById('modal').hidden || modalQ.length) showModal(); break; }
    case 'new': case 'load': case 'scout': case 'profile':
      hideTitle(); homeTab = t.dataset.t === 'load' ? 'projects' : t.dataset.t; showHome(); break;
    // [已删: ranking / trials / profile / daily 标题页分支] 停用。
    case 'settings': openSettings(); break;
    case 'howto': openGuide(); break;
    case 'daily': dailyPanel(); break;
    case 'quick': quickPanel(); break;
    // [已删: case 'daily' 入口] 停用 Daily。
  }
});
function showCredits() {
  titlePanel('Credits', `<div class="credits">
    <p><b>Founder's Way</b><br>Game design & development<br><span data-notr>Felipe Callejas</span></p>
    <p><b>Still in Business</b><br>DSH plugin edition &amp; deployment shell<br><span data-notr>WarmByteStudio</span></p>
    <p><b>Source</b><br>This modified front end is offered under AGPL-3.0:<br><a href="https://github.com/winston003/dsh-plugin-still-in-business" target="_blank" rel="noopener noreferrer">Corresponding Source</a></p>
    <p><b>Icons</b><br>Pixelarticons by Gerrit Halfmann · MIT License</p>
    <p><b>3D engine</b><br>three.js by the three.js authors · MIT License</p>
    <p><b>Fonts</b><br>Pixelify Sans (Stefie Justprince) and Nunito (Vernon Adams and others) · SIL Open Font License 1.1 · served by Google Fonts</p>
    <p><b>Sound & music</b><br>Created live in your browser by the game's own code. No recordings or third-party samples.</p>
    <p><b>Numbers</b><br>Costs, taxes and market benchmarks are approximate public ranges, simplified for the game. They are not financial, tax or legal advice.</p>
    <p><b>Translations</b><br>Written for this game. Spotted a mistake? Tell the developer.</p>
    <p><b>Community contributors</b><br>Italian translation: <span data-notr>pacartos-dot</span></p>
    <details><summary>License texts</summary><pre data-notr>Pixelarticons · Copyright (c) 2019 Gerrit Halfmann
three.js · Copyright (c) 2010-2021 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.

Pixelify Sans, Nunito · SIL Open Font License 1.1 · https://openfontlicense.org</pre></details>
  </div>`);
}
tset.addEventListener('click', e => {
  // [已删: docIntro() 三选一玩家定位跳转处理（data-intro）] 停用强引导。
  if (e.target === tset || e.target.closest('[data-tclose]')) tset.hidden = true;
});
// First run: the game's name builds itself over a growing skyline, then "click anywhere to start" (the click also unlocks sound).
function playSplash() {
  const sp = document.getElementById('splash'), sky = sp.querySelector('.sky');
  const word = (el, txt, off) => el.innerHTML = [...txt].map((c, i) => `<span style="--i:${i + off}">${c}</span>`).join('');
  word(sp.querySelector('.l1'), 'Still', 0); word(sp.querySelector('.l2'), 'in Business', 9);
  sky.innerHTML = Array.from({ length: 22 }, (_, i) => {
    const mid = Math.abs(i - 11), h = 22 + Math.abs(Math.sin(i * 1.7)) * 52 + Math.max(0, 6 - mid) * 7;
    return `<i style="width:${34 + (i * 37) % 42}px;height:${Math.min(70, h).toFixed(0)}%;animation-delay:${(.1 + mid * .07).toFixed(2)}s"></i>`;
  }).join('');
  sp.classList.remove('out'); sp.hidden = false;
  const go = e => {
    e.preventDefault(); e.stopImmediatePropagation();
    removeEventListener('pointerdown', go, true); removeEventListener('keydown', go, true);
    addEventListener('click', ev => { ev.stopPropagation(); ev.preventDefault(); }, { capture: true, once: true });   // this click only closes the intro
    audioInit(); setTimeout(() => sfx('fanfare'), 40);
    sp.classList.add('out'); ui.splashSeen = true; saveUI();
    setTimeout(() => { sp.hidden = true; }, 750);
  };
  setTimeout(() => { addEventListener('pointerdown', go, true); addEventListener('keydown', go, true); }, 500);
}
// [已删: FW 首次访问弹出引导三选一开场引导弹窗 docIntro()] 停用 SaaS 引导剧情；
// 保留空实现供调用点（showTitle）兼容。
function docIntro() {}

// =====================================================================
// HOW TO PLAY: a short illustrated guide with a glossary of every acronym and business term
// =====================================================================
const guideEl = document.getElementById('guide'), guideB = document.getElementById('guideb');
let gPage = 0;
const rn = r => S ? roleName(r) : { dev: 'Developer', design: 'Designer', sales: 'Sales', mkt: 'Marketing', support: 'Support' }[r];
const gloss = rows => `<dl class="gloss">${rows.map(([t, d]) => `<dt>${t}</dt><dd>${d}</dd>`).join('')}</dl>`;
const GUIDE = [
  { t: '🎯 The goal', h: () => `<p>You start a company in a garage with your savings. Grow it into a business worth <b>${money(GOAL)}</b> (a "unicorn" in the game) without running out of cash.</p>
    <p>If your cash stays <b>below $0</b> for more days than your mode allows, the company goes bankrupt. That's how most real startups die: not from bad ideas, but from running out of money.</p>
    <p class="note">Your best valuation goes on the leaderboard, multiplied by the difficulty of your mode.</p>` },
  { t: '🔁 How a business works', h: () => `<p>Every business in the game runs the same loop:</p>
    <ol class="loop"><li><b>Build</b> a product. ${ROLES.dev.e} ${rn('dev')} builds it and ${ROLES.design.e} ${rn('design')} polishes it.</li>
    <li>People <b>hear</b> about it. ${ROLES.mkt.e} ${rn('mkt')} creates buzz, and buzz brings leads.</li>
    <li>You <b>sell</b> it. ${ROLES.sales.e} ${rn('sales')} turns leads into customers.</li>
    <li>You keep customers <b>happy</b>. ${ROLES.support.e} ${rn('support')} answers them so they don't leave.</li>
    <li>You <b>grow</b>: the money pays for more people, a bigger office and a better product.</li></ol>
    <p class="note">When something isn't working, ask which step of the loop is stuck.</p>` },
  { t: '📊 The top bar', h: () => gloss([
    ['💵 Cash', 'Money in the bank right now. Salaries, rent and purchases come out of it.'],
    ['📈 MRR', '<b>Monthly Recurring Revenue</b>: what your customers pay you every month, added up. Customers × price.'],
    ['🙂 Customers', 'People (or companies) currently paying you.'],
    ['⭐ Quality', 'How good your product is, from 0 to 100. It goes up with each release.'],
    ['Valuation', 'What your company would be worth if someone bought it. The green bar shows progress to the goal.'],
    ['Day · clock', 'Work runs 9:00 to 18:00. At 18:00 the day closes and the money is counted.'],
    ['⏸ ▶ ▶▶ ▶▶▶', 'Pause or change the speed of time.'],
  ]) },
  { t: '🔤 Money words', h: () => gloss([
    ['Revenue', 'All the money that comes in from sales.'],
    ['Net / profit', 'Revenue minus every cost. A "profitable day" has a positive net.'],
    ['ARR', '<b>Annual Recurring Revenue</b>: MRR × 12. Investors love this number.'],
    ['Burn rate', 'How much cash you lose per day or month when costs are bigger than revenue.'],
    ['Runway', 'How long your cash lasts at the current burn rate. Cash ÷ daily loss = days left.'],
    ['COGS', '<b>Cost Of Goods Sold</b>: the direct cost of each sale (ingredients, stock, servers).'],
    ['Margin', 'What is left of each sale after COGS. Software has high margins; stores and cafés have thin ones.'],
    ['VAT', '<b>Value-Added Tax</b> (sales tax). Part of each price goes to the government.'],
    ['Payroll taxes', 'Social security and similar costs the employer pays on top of salaries.'],
    ['Income tax', 'A share of your profit paid to the government every 30 days.'],
    ['APR', '<b>Annual Percentage Rate</b>: the yearly interest on a loan.'],
  ]) },
  { t: '🔤 Customer words', h: () => gloss([
    ['Lead', 'Someone interested in your product who hasn\'t bought yet.'],
    ['Pipeline', 'All the leads waiting to be contacted ("Leads waiting").'],
    ['Buzz', 'How much people are talking about you. It brings leads every day and fades 12% daily.'],
    ['Conversion rate', 'The share of leads that become customers. A good product at a fair price converts more.'],
    ['Fair price', 'What customers think your product is worth, based on its quality.'],
    ['Churn', 'Customers who stop paying and leave. Low satisfaction means high churn.'],
    ['Satisfaction', 'How happy customers are. It depends on quality and on support coverage.'],
    ['Support coverage', 'The share of customer questions your team can answer.'],
    ['Self-serve', 'Customers who buy on their own, without talking to sales.'],
    ['Market share', 'Your customers compared with everyone who could buy your product.'],
  ]) },
  { t: '🔤 Startup words', h: () => gloss([
    ['MVP', '<b>Minimum Viable Product</b>: the simplest first version you can sell (your v0.1).'],
    ['Equity / stake', 'The share of the company you own. You start with 100%.'],
    ['Dilution', 'When you sell part of the company to investors, your stake gets smaller.'],
    ['Bootstrap', 'Growing only with your own revenue, without investors.'],
    ['Angel investor', 'A person who invests their own money in very early companies.'],
    ['Seed round', 'The first professional investment, to prove the business works.'],
    ['Series A', 'A bigger round from a VC to scale a business that already works.'],
    ['VC', '<b>Venture Capital</b>: funds that invest in startups for a share of the company.'],
    ['Grant', 'Money (often from the government) that you don\'t pay back and costs no equity.'],
    ['B2B / B2C', '<b>Business to Business</b> (you sell to companies) / <b>Business to Consumer</b> (to people).'],
    ['Pivot', 'Changing the direction of the business when the original plan isn\'t working.'],
    ['Unicorn', 'A startup worth more than a billion dollars in real life ($10M in this game).'],
  ]) },
  { t: '👥 Your team', h: () => `<p>Click a person in the office to see how they're doing. Everyone needs a <b>desk</b>.</p>
    ${gloss([['★ Stars', 'Skill. A ★★★★ person does about twice the work of a ★★ one, and costs more.'],
      ['⚡ Energy', 'Goes down while working. People take breaks at the water cooler, coffee machine or sofa to refill it.'],
      ['😊 Morale', 'Happiness. Low morale means slow work, and very unhappy people may quit.'],
      ['Salary', 'Paid monthly (a little each day). Check your runway before hiring.']])}
    <p class="note">Tip: the 👁 View menu colors everyone by energy, morale or role.</p>` },
  { t: '🏢 Your office', h: () => `<p>Open <b>🔨 Build</b> (or press B) to move, rotate, buy and sell furniture. Time pauses while you build.</p>
    ${gloss([['Break items', 'Coffee, sofa, snacks, arcade, ping-pong: they help everyone, because people walk to them.'],
      ['Work items', 'Copier, whiteboard, server rack, phone booth: they only boost the desks inside their gold circle.'],
      ['Decor', 'Plants, lamps, shelves and rugs lift the morale of nearby desks.'],
      ['Moving', 'Each bigger office has requirements (team, MRR, profit…) and a moving cost. 🏢 Office shows the checklist.']])}
    <p class="note">You'll go from a garage in the suburbs to Main Street, an industrial loft, and finally a tower downtown.</p>` },
  { t: '🎲 Events & modes', h: () => `<p>Every few days something happens: a viral post, an outage, an investor, or events specific to your kind of business. Most of them ask you to choose.</p>
    ${gloss([['🎮 Casual', 'Generous market, no taxes.'], ['📚 Student', 'Balanced, no taxes. Best to learn.'], ['🔥 Challenger', 'Tight cash, tough market, taxes on.'],
      ['🚀 Founder', 'Real-world costs and taxes for your country. Pure simulation: no tap bubbles or prize money.'],
      ['🧑‍🏫 Mentor', 'Mentor explains things and warns you when something goes wrong.'],
      ['🕹️ Arcade', 'Tap bubbles, goals with rewards, timed challenges and monthly awards.']])}` },
  { t: '🔬 Testing your idea', h: () => `<p>Every idea rests on guesses: how many customers there are, what they pay, how many stay. Each project in Still in Business has a <b>hidden truth</b> for those numbers, and reality usually turns out a bit worse than founders expect.</p>
    ${gloss([['🔬 Validate', 'Run tests (interviews, landing page, pre-sales, pilot…) to narrow what you know. Some take your own time, so you can\'t build meanwhile.'], ['🗣️ Interviews', 'Cheap, but people say they would pay more than they really do.'], ['💲 Pre-sales', 'The most honest price test: asking for real money.'], ['📄 Memo', 'Your guesses, evidence and decisions. Founders can add real-world data so the game follows reality.'], ['Stress test', 'Your current plan in 100 possible worlds: survival rate and what must be true.']])}` },
  { t: '🪪 Career & funding', h: () => `<p>Still in Business is built to give you proof you can use in real life.</p>
    ${gloss([['🎯 Challenges', 'Standard cases: everyone plays the same company with the same hidden truth. Medals and a result code show what you did.'], ['🕵️ Scout mode', 'Judge startups like a venture fund. The game knows how they really end, so you build a measurable track record.'], ['🪪 Profile', 'Skills measured from how you play, matching roles, and a founder CV you can copy or print.'], ['🎤 Pitch deck', 'A deck outline generated from your memo, with real data marked as real.'], ['💸 Funding readiness', 'A checklist for founders: tested assumptions, real data, a stress test and first customers.']])}` },
  { t: '🎮 Controls', h: () => `<div class="keys"><kbd>Drag</kbd><span>Move the camera</span><kbd>Right-drag · Q E</kbd><span>Rotate</span><kbd>Wheel · + −</kbd><span>Zoom</span><kbd>W A S D</kbd><span>Move the camera</span>
    <kbd>Click a person</kbd><span>See their details</span><kbd>Space</kbd><span>Pause</span><kbd>B</kbd><span>Build mode</span><kbd>R · Del</kbd><span>Rotate · sell the held item</span><kbd>M</kbd><span>Sound on/off</span><kbd>Esc</kbd><span>Close the top window</span></div>
    <p class="note">On a phone: drag to move, pinch to zoom and rotate, tap a person.</p>` },
];
function openGuide(page = 0) { gPage = page; guideEl.hidden = false; renderGuide(); sfx('open'); }
function closeGuide() { guideEl.hidden = true; sfx('close'); }
function renderGuide() {
  const g = GUIDE[gPage], last = gPage === GUIDE.length - 1;
  guideB.innerHTML = `<div class="gpage">How to play · ${gPage + 1}/${GUIDE.length}</div><h2>${g.t}</h2><div class="gbody">${g.h()}</div>
    <div class="gdots">${GUIDE.map((p, i) => `<button class="${i === gPage ? 'on' : ''}" data-gp="${i}" aria-label="${esc(p.t)}" title="${esc(p.t)}"></button>`).join('')}</div>
    <div class="gnav"><button class="btn sec" data-gp="${gPage - 1}" ${gPage ? '' : 'disabled'}>← Back</button><button class="btn sec" data-gclose>Close</button>
    <button class="btn" ${last ? 'data-gclose' : `data-gp="${gPage + 1}"`}>${last ? 'Done ✔' : 'Next →'}</button></div>`;
}
guideEl.addEventListener('click', e => {
  if (e.target === guideEl || e.target.closest('[data-gclose]')) return closeGuide();
  const b = e.target.closest('[data-gp]'); if (b && !b.disabled) { gPage = +b.dataset.gp; renderGuide(); }
});
addEventListener('keydown', e => {
  if (guideEl.hidden) return;
  e.stopImmediatePropagation();
  if (e.code === 'Escape') closeGuide();
  else if (e.code === 'ArrowRight' && gPage < GUIDE.length - 1) { gPage++; renderGuide(); }
  else if (e.code === 'ArrowLeft' && gPage > 0) { gPage--; renderGuide(); }
}, true);

// =====================================================================
// WALLS, CUBICLES AND PRIVATE OFFICES
// =====================================================================
const GLASS_MAT = new THREE.MeshLambertMaterial({ color: '#bfe3ff', transparent: true, opacity: .32, depthWrite: false });
const DESK_FIN = { oak: { n: 'Oak', c: ['#a8774a', '#7f5634', '#8d6340'] }, white: { n: 'White', c: ['#e9e4da', '#b9b3a6', '#d8d2c6'] }, walnut: { n: 'Walnut', c: ['#6b4630', '#43291a', '#56382a'] }, black: { n: 'Black', c: ['#3a3d48', '#24262e', '#30333c'] } };
const SIGN_COLORS = ['#2f7de1', '#e0573f', '#2a9d63', '#e6b422', '#6d5a8c', '#1f2a44'];
let CUR_WALL = '#e3dccb', CUR_DESK = DESK_FIN.oak.c, WALLMAP = new Map(), PRIV = {};
const isWallFam = k => !!CAT[k].fam;
// Pieces join their neighbors automatically, like walls in The Sims.
function wallPiece(g, k, f) {
  const fam = CAT[k].fam, H = fam === 'part' ? 1.25 : 2.6, T = fam === 'part' ? .1 : fam === 'glass' ? .08 : .2;
  const sub = new THREE.Group(); sub.userData.dyn = true; g.add(sub);
  if (f) { sub.rotation.y = f.r * Math.PI / 2; if (fam !== 'part') dyn.iwalls.push(sub); }   // undo the item rotation so arms follow the neighbors
  const at = (dx, dz) => f && WALLMAP.get(key(f.x + dx, f.z + dz));
  const joins = o => o && (fam === 'part' ? o === 'part' : o !== 'part');
  const nb = { e: joins(at(1, 0)), w: joins(at(-1, 0)), s: joins(at(0, 1)), n: joins(at(0, -1)) };
  if (fam === 'door') {
    const alongX = nb.e || nb.w || !(nb.n || nb.s), frame = '#5e3d27', top = H - .5;
    const post = (x, z) => box(sub, .1, top, .1, frame, x, 0, z);
    if (alongX) { post(-.45, 0); post(.45, 0); box(sub, 1, .5, .2, CUR_WALL, 0, top, 0); box(sub, 1, .06, .22, frame, 0, top - .06, 0); }
    else { post(0, -.45); post(0, .45); box(sub, .2, .5, 1, CUR_WALL, 0, top, 0); box(sub, .22, .06, 1, frame, 0, top - .06, 0); }
    if (!f) sub.rotation.y = 0;
    return;
  }
  const m = fam === 'glass' ? GLASS_MAT : fam === 'part' ? '#7d8aa6' : CUR_WALL, trim = fam === 'glass' ? '#cfd6e0' : fam === 'part' ? '#5d6884' : TRIM;
  const arms = [['e', .25, 0, .5, T], ['w', -.25, 0, .5, T], ['s', 0, .25, T, .5], ['n', 0, -.25, T, .5]].filter(a => nb[a[0]]);
  if (!arms.length) { sub.rotation.y = 0; box(sub, 1, H, T, m, 0, 0, 0, fam !== 'glass'); box(sub, 1, .06, T + .03, trim, 0, H, 0, false); return; }
  box(sub, T + .02, H, T + .02, fam === 'glass' ? trim : m, 0, 0, 0); box(sub, T + .03, .06, T + .03, trim, 0, H, 0, false);
  for (const [, x, z, w, d] of arms) { box(sub, w, H, d, m, x, 0, z, fam !== 'glass'); box(sub, w, .06, d + .03, trim, x, H, z, false); }
}
// A private office is a closed room (walls + door) with at most two desks in it.
function computePrivacy() {
  PRIV = {};
  const doors = new Set(S.furn.filter(o => CAT[o.k].fam === 'door').map(o => key(o.x, o.z)));
  if (!doors.size) return;
  const seats = new Map(allSeats().map(x => [key(...x.s.tile), x.key]));
  const done = new Set();
  for (const [sk, id] of seats) {
    if (done.has(sk)) continue;
    const [sx, sz] = sk.split(',').map(Number), seen = new Set([sk]), q = [[sx, sz]];
    let open = false;
    for (let h = 0; h < q.length && !open; h++) {
      const [x, z] = q[h];
      if (x === DOOR[0] && z === DOOR[1]) open = true;
      for (const [dx, dz] of DIRS) {
        const nx = x + dx, nz = z + dz, k2 = key(nx, nz);
        if (nx < 0 || nz < 0 || nx >= GW || nz >= GD || seen.has(k2) || doors.has(k2) || solid[nz][nx]) continue;
        seen.add(k2); q.push([nx, nz]);
      }
      if (seen.size > 80) open = true;
    }
    const inRoom = [...seats.keys()].filter(k2 => seen.has(k2));
    inRoom.forEach(k2 => done.add(k2));
    if (!open && inRoom.length <= 2) inRoom.forEach(k2 => PRIV[seats.get(k2)] = true);
  }
}
let deskPick = null;   // choosing a desk for someone
function startDeskPick(id) {
  const p = S.staff.find(e => e.id === id); if (!p) return;
  deskPick = id; document.body.classList.add('picking');
  toast(`🪑 Click the desk you want for <b>${esc(p.name)}</b>. Esc cancels.`);
}
function finishDeskPick(f) {
  const me = S.staff.find(e => e.id === deskPick); deskPick = null; document.body.classList.remove('picking');
  if (!me || !f || !deskLike(f.k)) return;
  const keys = seatsOf(f).map((_, i) => f.id * 10 + i); if (keys.includes(me.desk)) return;
  const target = keys.find(k => !S.staff.some(e => e.desk === k)) ?? keys[0], other = S.staff.find(e => e.desk === target);
  if (other) other.desk = me.desk;
  me.desk = target; layoutChanged(); sfx('place');
  toast(other ? `🪑 ${esc(me.name)} and ${esc(other.name)} swapped desks` : `🪑 ${esc(me.name)} moved desks`, 'good');
}

// =====================================================================
// CHARACTER CREATOR
// =====================================================================
const LOOK = {
  skin: SKINS,
  hair: ['#3b2418', '#1c1c22', '#c0602a', '#5a3d26', '#d8b24a', '#77777f', '#e8e1d0', '#b0306a', '#2f5fb8'],
  style: [['short', 'Short'], ['long', 'Long'], ['bun', 'Bun'], ['curly', 'Curly'], ['mohawk', 'Mohawk'], ['bald', 'Bald']],
  shirt: ['#2b2b33', '#e0573f', '#2f7de1', '#3fbf8a', '#f2a632', '#a77bf0', '#e86a92', '#f4f1ea'],
  acc: [['', 'None'], ['glasses', '👓 Glasses'], ['shades', '🕶️ Shades'], ['cap', '🧢 Cap'], ['phones', '🎧 Headphones'], ['beard', '🧔 Beard']],
};
const lookSig = e => [e.role, e.skin, e.hair, e.style, e.shirt, e.acc, e.founder].join('|');
function creatorHTML() {
  const sw = (k, list) => `<div class="lk-row"><span>${{ skin: 'Skin', hair: 'Hair color', shirt: 'Shirt' }[k]}</span><div class="sw">${list.map(c => `<button type="button" class="swb sm" data-lk="${k}" data-v="${c}" style="background:${c}" aria-label="${k} ${c}"></button>`).join('')}</div></div>`;
  const tx = (k, label, list) => `<div class="lk-row"><span>${label}</span><div class="lk-opts">${list.map(([v, l]) => `<button type="button" class="chip" data-lk="${k}" data-v="${v}">${l}</button>`).join('')}</div></div>`;
  return `<div class="creator"><canvas class="lk-prev" width="140" height="170" aria-label="Character preview"></canvas><div class="lk-ctl">
    ${sw('skin', LOOK.skin)}${sw('hair', LOOK.hair)}${tx('style', 'Hairstyle', LOOK.style)}${sw('shirt', LOOK.shirt)}${tx('acc', 'Extra', LOOK.acc)}
    <button type="button" class="btn sec" data-lk="random">🎲 Random</button></div></div>`;
}
function randomLook(founder) { return { ...look(), shirt: founder ? '#2b2b33' : '', acc: Math.random() < .3 ? pick(LOOK.acc.slice(1)).at(0) : '' }; }
function wireCreator(root, L) {
  const cv = root.querySelector('.lk-prev');
  const sync = () => {
    root.querySelectorAll('[data-lk]').forEach(b => b.classList.toggle('on', b.dataset.lk !== 'random' && (L[b.dataset.lk] || '') === b.dataset.v));
    drawLook(cv, L);
  };
  root.addEventListener('click', e => {
    const b = e.target.closest('[data-lk]'); if (!b) return;
    if (b.dataset.lk === 'random') Object.assign(L, randomLook(), { shirt: pick(LOOK.shirt) }); else L[b.dataset.lk] = b.dataset.v;
    sync(); sfx('click');
  });
  sync();
}
// Front view of the voxel character, drawn flat (cheap: no second 3D renderer).
function drawLook(cv, L) {
  const g = cv.getContext('2d'), u = 118, X = x => 70 + x * u, Y = y => 162 - y * u;
  const R = (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(Math.round(X(x - w / 2)), Math.round(Y(y + h)), Math.round(w * u), Math.round(h * u)); };
  g.clearRect(0, 0, cv.width, cv.height);
  g.fillStyle = 'rgba(31,42,68,.12)'; g.beginPath(); g.ellipse(70, 163, 34, 6, 0, 0, 7); g.fill();
  const shirt = L.shirt || '#2b2b33', H = L.hair, hy = .68;
  [-.09, .09].forEach(x => { R(x, .04, .14, .3, '#2f3550'); R(x, 0, .15, .07, '#222'); });
  R(0, .32, .38, .36, shirt); R(0, .32, .385, .05, '#2a2e3d');
  [-.245, .245].forEach(x => { R(x, .38, .11, .27, shirt); R(x, .3, .1, .08, L.skin); });
  R(0, hy, .42, .4, L.skin);
  if (L.style !== 'bald') {
    if (L.style === 'mohawk') R(0, hy + .34, .12, .2, H);
    else {
      R(0, hy + .34, .46, .13, H); R(0, hy + .3, .46, .09, H);
      const long = L.style === 'long';
      [-.215, .215].forEach(x => R(x, long ? hy + .02 : hy + .2, .055, long ? .38 : .17, H));
      if (L.style === 'bun') R(0, hy + .44, .18, .18, H);
      if (L.style === 'curly') [-.15, 0, .15].forEach((x, i) => R(x, hy + .4 + (i === 1 ? .04 : 0), .17, .17, H));
    }
  }
  [-.09, .09].forEach(x => R(x, hy + .17, .06, .09, '#222'));
  R(0, hy + .08, .09, .025, '#c0786a');
  if (L.acc === 'glasses' || L.acc === 'shades') { [-.09, .09].forEach(x => { R(x, hy + .15, .13, .12, '#1d1f27'); R(x, hy + .17, .09, .08, L.acc === 'shades' ? '#2d3550' : '#cfeeff'); }); R(0, hy + .23, .06, .025, '#1d1f27'); }
  if (L.acc === 'cap') { R(0, hy + .38, .48, .12, shirt === '#f4f1ea' ? '#2f7de1' : shirt); R(0, hy + .36, .5, .04, '#00000040'); }
  if (L.acc === 'phones') { R(0, hy + .44, .5, .06, '#222'); [-.25, .25].forEach(x => R(x, hy + .1, .08, .18, '#222')); }
  if (L.acc === 'beard') R(0, hy - .01, .42, .08, H);
}
function editLook(id) {
  const p = S.staff.find(e => e.id === id); if (!p) return;
  const L = { skin: p.skin, hair: p.hair, style: p.style, shirt: p.shirt || '', acc: p.acc || '' };
  modal(`✏️ ${esc(p.name)}'s look`, creatorHTML(), [
    { t: 'Save', f() { Object.assign(p, L); dirty = true; toast(`✨ ${esc(p.name)} has a new look`, 'good'); } },
    { t: 'Cancel', sec: true }]);
  setTimeout(() => { const mb = document.getElementById('mb'); if (mb.querySelector('.creator')) wireCreator(mb, L); }, 0);
}

// =====================================================================
// PROGRESSIVE UNLOCKS: easy modes start simple and open features as you grow
// =====================================================================
// [已删: FW 原生阶段渐进锁按钮机制（FEATS / WIN_FEAT / unlockFeat / checkUnlocks / syncFeats 锁定逻辑）]
// 停用按天数/人数逐步解锁 Dock 的限制，默认开放全部功能入口，不卡玩家操作。。
const FEATS = {};
const WIN_FEAT = {};
const hasFeat = () => true;
function unlockFeat() {}
function checkUnlocks() {}
function syncFeats() {
  document.querySelectorAll('[data-feat]').forEach(el => el.classList.remove('locked'));
}

// =====================================================================
// TITLE: cinematic shots inside the headquarters (a slow fly-through, like a diorama)
// =====================================================================
const tfade = document.getElementById('tfade'), tcap = document.getElementById('tcap');
let shots = null, shotI = 0, shotT = 0;
const V3a = new THREE.Vector3(), V3b = new THREE.Vector3();
function makeShots() {
  const O = OFFICES[MENU_ST.office], inside = p => p.x > .8 && p.z > .8 && p.x < O.w - .8 && p.z < O.d - .8;
  const out = [], used = new Set();
  const add = (tx, ty, tz, cap, near) => {
    for (let k = 0; k < 24; k++) {
      const th = rand(0, Math.PI * 2), d = near ? rand(2.9, 3.8) : rand(4.5, 6.5), h = near ? rand(1.9, 2.4) : rand(2.8, 3.6), sw = rand(.25, .45) * (Math.random() < .5 ? -1 : 1);
      const from = new THREE.Vector3(tx + Math.cos(th) * d, h, tz + Math.sin(th) * d), to = new THREE.Vector3(tx + Math.cos(th + sw) * d * .82, h - .25, tz + Math.sin(th + sw) * d * .82);
      if (!inside(from) || !inside(to)) continue;
      out.push({ from, to, look0: new THREE.Vector3(tx, ty, tz), look1: new THREE.Vector3(tx + rand(-.3, .3), ty, tz + rand(-.3, .3)), cap, dur: rand(5.5, 7) });
      return;
    }
  };
  const person = a => `${a.emp.name} · ${ROLES[a.emp.role].e} ${{ dev: 'Engineering', design: 'Design', sales: 'Sales', mkt: 'Marketing', support: 'Support' }[a.emp.role]}`;
  const desks = crew.filter(a => a.task === 'desk').sort(() => Math.random() - .5).slice(0, 3);
  desks.forEach(a => add(a.x + .5, 1.15, a.y + .5, person(a), true));
  const brk = crew.filter(a => a.task === 'break').sort(() => Math.random() - .5).slice(0, 2);
  brk.forEach(a => add(a.x + .5, .8, a.y + .5, `${a.emp.name} · ${a.poi.doing}`, true));
  const furn = k => MENU_ST.furn.find(f => f.k === k && !used.has(f.id) && used.add(f.id));
  [['ping', 'The ping-pong league'], ['server', 'Where the magic runs'], ['aquarium', 'Meet the office fish']].forEach(([k, cap]) => { const f = furn(k); if (f) { const [x, z] = itemCenter(f); add(x, .9, z, cap, true); } });
  const cd = MENU_ST.furn.find(f => f.k === 'desk' && f.z === 1 && f.x === O.w - 6); if (cd) { const [x, z] = itemCenter(cd); add(x, 1, z + .6, "The founder's corner office", false); }
  const walker = crew.find(a => a.run); if (walker) add(walker.x + .5, 1, walker.y + .5, 'Another busy day', false);
  add(O.w / 2, .6, O.d / 2, 'Headquarters · day 1,000', false);
  out.sort(() => Math.random() - .5);
  // the establishing shot: outside the tower, the city below
  out.unshift({ from: new THREE.Vector3(O.w / 2 - 34, 30, O.d / 2 + 36), to: new THREE.Vector3(O.w / 2 - 18, 22, O.d / 2 + 40), look0: new THREE.Vector3(O.w / 2, 0, O.d / 2), look1: new THREE.Vector3(O.w / 2 + 2, 0, O.d / 2), cap: "Still in Business · downtown", dur: 7 });
  return out;
}
const ease = t => t * t * (3 - 2 * t);
let cineLast = 0;
function cinemaTick() {
  const now = performance.now(), real = cineLast ? Math.min(.25, (now - cineLast) / 1000) : 0; cineLast = now;   // wall-clock time, so shots keep their length on slow machines
  if (!crew) makeCrew();
  if (!shots) { shots = makeShots(); shotI = 0; shotT = 0; }
  const sh = shots[shotI % shots.length]; shotT += real;
  const k = ease(clamp(shotT / sh.dur, 0, 1));
  camera.position.lerpVectors(sh.from, sh.to, k); V3a.lerpVectors(sh.look0, sh.look1, k); camera.lookAt(V3a);
  const fadeIn = clamp(shotT / .7, 0, 1), fadeOut = clamp((sh.dur - shotT) / .7, 0, 1);
  tfade.style.opacity = (1 - Math.min(fadeIn, fadeOut)).toFixed(3);
  if (tcap.dataset.i !== String(shotI)) { tcap.dataset.i = shotI; tcap.textContent = sh.cap; }
  tcap.style.opacity = clamp(Math.min((shotT - .9) / .6, (sh.dur - .9 - shotT) / .5), 0, 1).toFixed(3);
  if (shotT >= sh.dur) { shotI++; shotT = 0; }
}

