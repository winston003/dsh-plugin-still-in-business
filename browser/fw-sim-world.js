// Layer 2b: FW events, engagement, team, grid simulation & character pathfinding.
// =====================================================================
const EVENTS = [
  // the street outside
  { good: true, cond: () => S.day > 3 && !streetEv(), run() {
    const c = Math.round(MKCH.booth.bud * (1 + S.office * .6) * 1.2 / 10) * 10;
    S.street = { k: 'fair', until: S.day + 2 }; worldDirty = true;
    modal('🎪 Street fair this weekend', '<p>The neighborhood is holding a fair right outside. About twice as many people will walk by for 2 days.</p><p class="note">Stands are discounted for local businesses.</p>', [
      { t: `Rent a stand for 2 days (${money(c)})`, cost: c, f() { launchCampaign({ ch: 'booth', aud: 'local', tone: 'discount', head: 'Try it free today', name: 'Street fair stand', days: 2, perDay: c / 2 }); } },
      { t: 'Design my own campaign', f() { setTimeout(() => campaignStudio({ ch: 'promoters', aud: 'local' }), 60); } },
      { t: 'Skip it', sec: true }], 'choice');
  } },
  { cond: () => S.customers > 10 && !streetEv(), run() {
    S.street = { k: 'rival', until: S.day + 5 }; worldDirty = true;
    post('A rival is giving away free samples outside {P} 👀', 'neg');
    modal('⚔️ Rival promoters outside', '<p>A competitor put promoters right outside your door. For 5 days they will take about 15% of your leads, unless you show up on the street too.</p>', [
      { t: 'Send our own promoters', f() { setTimeout(() => campaignStudio({ ch: 'promoters', aud: 'local', tone: 'proof' }), 60); } },
      { t: 'Ignore them', sec: true }], 'bad');
  } },
  { good: true, cond: () => S.office <= 2 && !streetEv(), run() {
    S.street = { k: 'foodtruck', until: S.day + 3 }; worldDirty = true;
    S.staff.forEach(e => e.morale = Math.min(100, e.morale + 8));
    toast('🚚 A food truck parked outside: more people walk by, and the team loves lunch', 'good'); log('🚚 A food truck is parked outside for 3 days (+foot traffic, +morale).');
  } },
  { cond: () => !streetEv() && mkActive().some(c => MKCH[c.ch].street), run() {
    S.street = { k: 'rain', until: S.day + 3 }; worldDirty = true;
    toast('🌧️ Rainy days: fewer people on the street, so street campaigns bring fewer leads', 'bad'); log('🌧️ Three rainy days: street campaigns work worse.');
  } },
  { good: true, cond: () => mkActive().some(c => MKCH[c.ch].street || c.ch === 'billboard'), run() {
    const c = pick(mkActive().filter(x => MKCH[x.ch].street || x.ch === 'billboard'));
    S.buzz += 25; post(`Someone made a meme out of ${c.head ? '"' + esc(c.head) + '"' : "{P}'s sign"} 😂`, 'pos'); toast('📸 A photo of your campaign went viral: +25 buzz', 'good');
  } },
  { good: true, cond: () => S.quality > 20, run() { S.buzz += 25; post('Has anyone else seen {P}? My whole feed is talking about it 🔥', 'pos'); modal('📱 Gone viral!', `<p>An influencer talked about ${esc(S.name)}. People are asking about you.</p><p class="note">Buzz +25</p>`, [{ t: 'Awesome' }], 'good'); } },
  { good: true, cond: () => S.version >= 2, run() { S.buzz += 15; modal('📰 Press coverage', `<p>A business outlet wrote a story about ${esc(S.name)}.</p><p class="note">Buzz +15</p>`, [{ t: 'Post it on LinkedIn!' }], 'good'); } },
  { good: true, once: 'grant', cond: () => S.day > 7, run() {
    modal('🏛️ Innovation grant', `<p>A government innovation grant is open. They approve projects with product quality ≥ 35 (yours: ${Math.round(S.quality)}).</p>`, [
      { t: 'Apply', f() { if (S.quality >= 35) { S.cash += 199800; S.raised += 199800; celebrate('🏛️ Grant won!', '$30k, no equity given'); log('🏛️ Won a $30k grant.'); } else { toast('🏛️ Rejected: the product is too early.', 'bad'); S.once.grant = false; } } },
      { t: 'Not now', sec: true, f() { S.once.grant = false; } }], 'choice');
  } },
  { good: true, cond: () => true, run() {
    const c = 1200;
    modal('🎪 Startup fair', `<p>A booth costs ${money(c)}. It usually brings plenty of interested people.</p>`, [
      { t: `Go (${money(c)})`, cost: c, f() { S.cash -= c; const l = Math.round(rand(12, 30) * CFG().lead); S.pipeline += l; log(`🎪 The fair brought ${l} leads.`); } },
      { t: 'Skip', sec: true }], 'choice');
  } },
  { cond: () => S.customers > 20, run() {
    const c = Math.round(500 + S.customers * 3);
    FWX.outageDay = S.day;   // 纯表现：今天工位屏幕花屏闪红
    post('Is {P} down for anyone else?? 😡', 'neg');
    modal('🔥 Outage!', '<p>Your customers can\'t use the service. Pay for emergency outside help?</p>', [
      { t: `Pay ${money(c)}`, cost: c, f() { S.cash -= c; } },
      { t: 'Fix it ourselves (some customers leave)', sec: true, f() { const l = Math.round(S.customers * .06 * CFG().churn); S.customers -= l; S.coverage *= .8; log(`🔥 The outage cost ${l} customers.`); } }], 'crisis');
  } },
  { cond: () => employees().length > 0, run() {
    const e = pick(employees()), up = Math.round(e.salary * .15 / 10) * 10;
    modal(`🙋 ${esc(e.name)} asks for a raise`, `<p>${esc(e.name)} (${roleName(e.role)}) wants ${money(up)} more per month.</p>`, [
      { t: `Accept (+${money(up)}/mo)`, f() { e.salary += up; e.morale = Math.min(100, e.morale + 30); } },
      { t: 'Decline', sec: true, f() { e.morale -= 30; } }], 'choice');
  } },
  { cond: () => S.customers > 50, run() {
    const c = 2400;
    modal('⚔️ A competitor appears', '<p>Another company launched something similar, and cheaper.</p>', [
      { t: `Fight back with a campaign (${money(c)})`, cost: c, f() { S.cash -= c; S.buzz += 15; } },
      { t: 'Ignore it (−buzz, some customers leave)', sec: true, f() { S.buzz = Math.max(0, S.buzz - 25); S.customers = Math.round(S.customers * (1 - .05 * CFG().churn)); } }], 'bad');
  } },
  { cond: () => S.staff.some(e => e.role === 'dev'), run() {
    modal('🌙 Weekend hackathon', '<p>The team offers to work all weekend to push the product forward.</p>', [
      { t: "Let's go! (+progress, −morale)", f() { S.devProg += verCost() * .4; S.staff.forEach(e => e.morale -= 15); checkRelease(null); } },
      { t: 'Rest instead (+morale)', sec: true, f() { S.staff.forEach(e => e.morale = Math.min(100, e.morale + 10)); } }], 'choice');
  } },
  { good: true, cond: () => S.quality >= 50 && S.customers > 80, run() {
    const v = Math.round(S.price * 150);
    modal('🏢 Enterprise deal', `<p>A large company offers a ${money(v)} contract, but demands special attention: the team will be exhausted today.</p>`, [
      { t: `Sign (+${money(v)})`, f() { S.cash += v * netFactor(); S.staff.forEach(e => e.energy = 10); } },
      { t: "We can't right now", sec: true }], 'good');
  } },
  { cond: () => employees().some(e => e.skill >= 4), run() {
    const e = pick(employees().filter(e => e.skill >= 4)), up = Math.round(e.salary * .25 / 10) * 10;
    modal(`🎣 Big Tech wants ${esc(e.name)}`, `<p>A big company offered ${esc(e.name)} (${'★'.repeat(e.skill)}) a higher salary.</p>`, [
      { t: `Counter-offer (+${money(up)}/mo)`, f() { e.salary += up; e.morale = 90; } },
      { t: 'Let them go', sec: true, f() { log(`👋 ${esc(e.name)} left for another company.`); fire(e, true); } }], 'crisis');
  } },
  // timed challenges: accept, then race the clock
  { good: true, arcade: true, cond: () => !S.challenge && S.customers >= 3, run() {
    const n = Math.max(3, Math.round(leadsPerDay() * conv() * .9 + 2)), r = Math.round((400 + n * S.price * 2) / 50) * 50;
    modal('⏱️ Rush deal', `<p>A distributor will pay a <b>${money(r)}</b> bonus if you sign <b>${n} new customers</b> before 6:00 PM today.</p><p class="note">Fail and word gets around: buzz −10.</p>`, [
      { t: 'Challenge accepted', f() { startChallenge({ k: 'rush', label: `Sign ${n} new customers today`, target: n, base: S.customers, endDay: S.day, reward: r }); } },
      { t: 'Too risky', sec: true }], 'choice');
  } },
  { good: true, arcade: true, cond: () => !S.challenge && S.version >= 1 && S.staff.some(e => e.role === 'dev'), run() {
    const r = Math.round((1500 + mrr() * .3) / 50) * 50;
    modal('⏱️ Launch sprint', `<p>A big client will pay <b>${money(r)}</b> if <b>${I().ver(S.version + 1)}</b> ships within 3 days.</p><p class="note">Tip: tap the 💡 bubbles over your developers to speed things up.</p>`, [
      { t: "We'll ship it", f() { startChallenge({ k: 'sprint', label: `Launch ${I().ver(S.version + 1)}`, target: 1, base: S.version, endDay: S.day + 2, reward: r }); } },
      { t: 'Not this time', sec: true }], 'choice');
  } },
  { arcade: true, cond: () => !S.challenge && S.quality > 15, run() {
    const q = Math.min(95, Math.round(S.quality + 6));
    modal('🎙️ Journalist visit', `<p>A tech journalist will review ${esc(S.name)} in 2 days. A product quality of <b>${q}+</b> gets you a glowing article.</p>`, [
      { t: 'Bring it on', f() { startChallenge({ k: 'press', label: `Quality ${q}+ for the review`, target: q, base: 0, endDay: S.day + 1, reward: 0, buzz: 30 }); } },
      { t: 'Decline the interview', sec: true }], 'choice');
  } },
  { good: true, arcade: true, cond: () => S.day > 4 && !actors.some(a => a.emp.visitor), run() {
    const firm = pick(['Lighthouse Ventures', 'Northstar Capital', 'Blue Owl Partners', 'Andes Angels', 'Seedling Fund']);
    modal('🕴️ VIP visit', `<p>A partner from <b>${firm}</b> wants to see your office today. They will judge the space, the mood of the team and the product.</p><p class="note">A comfy office (🔨 Build) and a happy team make a good impression.</p>`, [
      { t: 'Welcome them in', f() { startVisit(firm); } }], 'good');
  } },
];
function randomEvent() {
  const last = S.evLast ||= {}, ok = ev => (!ev.ind || ev.ind === S.industry) && !(ev.arcade && !arcade()) && !(ev.once && S.once[ev.once]) && !(last[EVENTS.indexOf(ev)] > S.day - 12) && !(S.trial && ev.once === 'grant') && ev.cond();   // no repeats within 12 days
  const wantBad = Math.random() < CFG().bad, all = EVENTS.filter(ok);
  let pool = all.filter(ev => !!ev.good !== wantBad);
  if (!pool.length) pool = all;
  const local = pool.filter(ev => ev.ind || ev.idea);
  if (local.length && Math.random() < .55) pool = local;   // often, something specific to this kind of business
  if (!pool.length) return;
  const ev = pick(pool); if (ev.once) S.once[ev.once] = true; last[EVENTS.indexOf(ev)] = S.day; ev.run();
}

// =====================================================================
// ENGAGEMENT: goals, challenges, tap bubbles, buzz feed, awards, VIP visits
// =====================================================================
const furnChoices = () => ['meet', 'copier', 'coffee', 'plant', 'server', 'booth', 'sofa', 'snacks', 'arcade', 'ping', 'board', 'shelf', 'lamp', 'rug'].filter(k => (CAT[k].lvl || 0) <= S.office && count(k) < (k === 'plant' ? 6 : 1) && !(CAT[k].cat === 'Work' && !hasFeat('work')));
const QUESTS = {
  cust:     { make: () => { const n = niceUp(Math.max(5, S.customers * 1.5 + 3)); return { target: n, label: `Reach ${n.toLocaleString('en-US')} customers` }; }, cur: () => S.customers },
  mrr:      { ok: () => S.customers > 0, make: () => { const n = niceUp(Math.max(1998, mrr() * 1.5)); return { target: n, label: `Reach ${money(n)} MRR`, fmt: 'money' }; }, cur: () => mrr() },
  ship:     { make: () => ({ target: S.version + 1, label: `Launch ${I().ver(S.version + 1)}` }), cur: () => S.version },
  quality:  { ok: () => S.quality < 85, make: () => { const n = Math.min(95, Math.round(S.quality + 12)); return { target: n, label: `Product quality ${n}+` }; }, cur: () => Math.round(S.quality) },
  team:     { ok: () => deskCap() > S.staff.length, make: () => { const n = Math.min(deskCap(), S.staff.length + (S.staff.length > 4 ? 2 : 1)); return { target: n, label: `Grow the team to ${n} people` }; }, cur: () => S.staff.length },
  role:     { ok: () => Object.keys(ROLES).some(r => !S.staff.some(e => e.role === r)), make: () => { const r = pick(Object.keys(ROLES).filter(r => !S.staff.some(e => e.role === r))); return { k: r, target: 1, label: `Hire someone for ${roleName(r)}` }; }, cur: q => S.staff.some(e => e.role === q.k) ? 1 : 0 },
  streak:   { ok: () => S.day > 2, make: () => ({ target: 3, label: 'Close 3 profitable days in a row' }), cur: () => S.streak },
  morale:   { ok: () => S.staff.length >= 3 && avgMorale() < 75, make: () => ({ target: 80, label: 'Team morale average 80+' }), cur: () => Math.round(avgMorale()) },
  sat:      { ok: () => S.customers >= 10 && S.sat < .8, make: () => ({ target: 85, label: 'Customer satisfaction 85%+', fmt: 'pct' }), cur: () => Math.round(S.sat * 100) },
  furn:     { ok: () => furnChoices().length > 0, make: () => { const k = pick(furnChoices()); return { k, target: count(k) + 1, label: `Place a ${CAT[k].n.toLowerCase()} (🔨 Build)` }; }, cur: q => count(q.k) },
  campaign: { ok: () => S.day > 1, make: () => ({ target: S.campaigns + 1, label: 'Run a paid campaign (📣 Market)' }), cur: () => S.campaigns },
  priv:     { ok: () => S.office >= 1 && hasFeat('walls') && !Object.keys(PRIV).length, make: () => ({ target: 1, label: 'Build a private office (🧱 walls + 🚪 door)' }), cur: () => Object.keys(PRIV).length ? 1 : 0 },
  move:     { ok: () => !!nextOffice() && S.office < 4, make: () => ({ target: S.office + 1, label: `Move to the ${nextOffice().n}` }), cur: () => S.office },
};
function makeQuest(id) {
  const Q = QUESTS[id]; if (Q.ok && !Q.ok()) return null;
  const q = { id, ...Q.make() };
  if (Q.cur(q) >= q.target) return null;
  const cash = Math.round((300 + payroll() / 30 * 1.5 + mrr() * .1) / 50) * 50;
  q.reward = Math.random() < .7 ? { cash } : { buzz: 12 };
  return q;
}
function refillQuests() {
  if (!arcade()) return;
  let tries = 0;
  while (S.quests.length < 3 && tries++ < 30) {
    const id = pick(Object.keys(QUESTS));
    if (S.quests.some(q => q.id === id)) continue;
    const q = makeQuest(id); if (q) S.quests.push(q);
  }
  renderGoals();
}
const rewardText = r => r.cash ? '+' + money(r.cash) : `+${r.buzz} buzz`;
function claimQuest(i) {
  const q = S.quests[i]; if (!q || QUESTS[q.id].cur(q) < q.target) return;
  if (q.reward.cash) S.cash += q.reward.cash; else S.buzz += q.reward.buzz;
  sfx('cash');
  S.quests.splice(i, 1); S.qdone++;
  celebrate('🎯 Goal complete!', `${q.label} · ${rewardText(q.reward)}`);
  log(`🎯 Goal complete: ${esc(q.label)} (${rewardText(q.reward)}).`);
  refillQuests(); save();
}
function startChallenge(c) { S.challenge = c; renderGoals(); toast('⏱️ Challenge started: ' + esc(c.label)); }
const CHALLENGE_CUR = { rush: c => S.customers - c.base, sprint: c => S.version - c.base, press: () => Math.round(S.quality) };
function checkChallenge(dayEnd) {
  const c = S.challenge; if (!c) return;
  const cur = CHALLENGE_CUR[c.k](c);
  if (c.k !== 'press' && cur >= c.target) return finishChallenge(true);
  if (dayEnd && S.day >= c.endDay) finishChallenge(c.k === 'press' && cur >= c.target);
}
function finishChallenge(ok) {
  const c = S.challenge; S.challenge = null;
  if (ok) {
    if (c.reward) S.cash += c.reward; if (c.buzz) S.buzz += c.buzz;
    celebrate('⏱️ Challenge won!', c.reward ? `+${money(c.reward)}` : `+${c.buzz} buzz`);
    log(`⏱️ Challenge won: ${esc(c.label)}.`);
    if (c.k === 'press') post('Read the review of {P} today. Sounds great 👀', 'pos');
  } else {
    S.buzz = Math.max(0, S.buzz - 10); toast(`⏱️ Challenge failed: ${esc(c.label)}. Buzz −10.`, 'bad'); log(`⏱️ Challenge failed: ${esc(c.label)}.`);
    if (c.k === 'press') post('Meh review for {P}. Not ready yet? 🤷', 'neg');
  }
  renderGoals();
}
const timeLeft = c => c.endDay > S.day ? `${c.endDay - S.day} day${c.endDay - S.day > 1 ? 's' : ''} + ${Math.max(0, 18 - Math.floor(S.min / 60))}h left` : `${Math.max(0, Math.ceil((1080 - S.min) / 60))}h left`;
const goalsBox = document.getElementById('goalsb');
function renderGoals() {
  // 【UI 适配层 Step 1｜#goals 渲染解耦】
  // 怎么考虑：原逻辑直接读 S.trial / S.challenge / S.quests / S.qdone，耦合 FW 内部状态字段；
  // 做了什么改变：改为通过 FWUI.goals() 获取只读视图模型 g，DOM 渲染逻辑只认 g 的结构；
  // 为什么：为后续把目标/合同任务投影到左侧 #goals 面板预留统一数据契约。
  if (window.FW_FEATURES && FW_FEATURES.off('goals')) {
    const card = document.getElementById('goals');
    if (card) card.hidden = true;
    return;
  }
  const g = typeof FWUI !== 'undefined' ? FWUI.goals() : null;
  if (!g) return;
  const c = g.challenge, tr = g.trial;
  const objectives = Array.isArray(g.objectives) ? g.objectives.filter(Boolean) : [];
  let h = '';
  // 服务端目标：只展示本局场景明确声明的目标，不伪造进度条或奖励。
  if (objectives.length) {
    h = objectives.map(item => `<div class="quest objective"><div class="qt"><span>${esc(item)}</span></div></div>`).join('');
  } else {
    h = tr ? `<div class="quest timed"><div class="qt"><span>${tr.ic} ${esc(tr.goal)}</span><em class="rw">by day ${tr.days}</em></div></div>` : '';
    h += c ? `<div class="quest timed"><div class="qt"><span>⏱️ ${esc(c.label)}</span><em class="rw">${c.reward ? '+' + money(c.reward) : '+' + c.buzz + ' buzz'}</em></div>
      <div class="bar"><i data-bar="chB" style="background:var(--warn)"></i></div><div class="qv"><span data-v="chV"></span> · <span data-v="chT"></span></div></div>` : '';
    h += g.quests.map(q => `<div class="quest${q.tipOpen ? ' tipopen' : ''}" data-q="${q.index}" title="Click for tips"><div class="qt"><span>${esc(q.label)}</span><em class="rw">${rewardText(q.reward)}</em></div>
      <div class="bar"><i data-bar="q${q.index}" style="background:var(--sky)"></i></div><div class="qv" data-v="qv${q.index}"></div>
      <button class="btn" data-claim="${q.index}" hidden>🎁 Claim reward</button>${q.tipOpen ? q.tipHtml : ''}</div>`).join('');
  }
  goalsBox.innerHTML = h || `<p class="note">${esc(g.empty || 'New goals are on the way.')}</p>`;
  const title = goalsBox.parentElement.querySelector('header b');
  if (title && g.title) title.textContent = g.title;
  const count = g.count !== undefined ? g.count : (g.qdone ? `${g.qdone} done` : '');
  document.getElementById('gcount').textContent = count;
}
// 【UI 适配层 Step 2】原直接访问 S.quests 与 claimQuest，现统一派发至 FWUI.act
goalsBox.addEventListener('click', e => { const b = e.target.closest('[data-claim]'); if (b) FWUI.act('goals:claim', { index: +b.dataset.claim }); });
document.querySelectorAll('[data-fold]').forEach(h => {
  const k = h.dataset.fold, box = h.parentElement;
  h.addEventListener('click', () => { ui.fold[k] = !ui.fold[k]; box.classList.toggle('fold', ui.fold[k]); saveUI(); });
});

// Tap bubbles: little rewards that pop up over people who are working (keeps you watching the office).
const PICKS = { dev: { e: '💡', t: 'Idea!' }, design: { e: '✨', t: 'Inspiration' }, sales: { e: '🔥', t: 'Hot lead' }, mkt: { e: '📣', t: 'Viral idea' }, support: { e: '💌', t: 'Fan mail' } };
function spawnPick() {
  if (!arcade() || (tutOn() && S.tut.i < TUT_PICKS)) return;
  const c = actors.filter(a => !a.emp.visitor && a.task === 'desk' && a.state === 'idle' && !a.pick);
  if (c.length) { const a = pick(c); a.pick = { role: a.emp.role, t: 16 }; if (mentorOn() && !S.tips.pick && !tutOn() && !MT.mode) { S.tips.pick = S.day; mentorShow('See that glowing bubble over your team? <b>Click it</b> before it fades for a free boost. Each role gives a different one.', { ttl: 14, label: 'tip' }); } }
}
function collectPick(a) {
  const p = a.pick; if (!p || !S) return; a.pick = null; sfx('pick');
  (a.fx = a.fx || {}).cele = 1;
  const vc = verCost();
  switch (p.role) {
    case 'dev': S.devProg += vc * .15; floatText(a, '+15% build', '#4f8ef7'); checkRelease(a); break;
    case 'design': S.polish = Math.min(vc, S.polish + vc * .25); floatText(a, '+25% polish', '#e86a92'); break;
    case 'sales': { const n = 1 + rint(Math.random() * 1.5); for (let i = 0; i < n; i++) newCustomer(null); floatText(a, `+${n} customer${n > 1 ? 's' : ''}`, '#3fbf8a'); break; }
    case 'mkt': S.buzz += 8; floatText(a, '+8 buzz', '#f2a632'); break;
    case 'support': S.coverage = Math.min(1, S.coverage + .12); S.sat = Math.min(1, S.sat + .03); floatText(a, '+satisfaction', '#a77bf0'); break;
  }
  a.say(pick(['Nice!', 'On it!', '🙌', 'Got it!']), 1.4); dirty = true;
}

// Buzz feed: what customers say. It doubles as a hint system (price, quality, support).
const HANDLES = ['maria_c', 'devdan', 'startup_sara', 'leo.makes', 'cafe_owner', 'techbro99', 'ana.ux', 'growthguy', 'kenji_codes', 'lu_designs', 'paulo_b', 'zoe.reads'];
const AVATARS = ['🧑', '👩', '👨‍💻', '👩‍💼', '🧔', '👵', '🧑‍🎨', '👨‍🍳'];
function post(text, mood = '', who, av) {   // who/av：具名发帖（活体市场市民），缺省回退匿名 handle
  if (!S) return;
  S.feed.unshift({ who: who || pick(HANDLES), av: av || pick(AVATARS), text: text.replace(/\{P\}/g, S.name).replace('{V}', I().ver(S.version)).replace('{PRICE}', money(S.price)), mood, d: S.day });
  S.feed.length = Math.min(S.feed.length, 6); renderFeed();
}
function autoPost() {
  const f = fairPrice(), opts = [];
  // 第三位是因子标签：开活体市场时把这条动态挂到对应因子最差/最好的 named 客户名下（fw-citizens.js）
  if (S.customers === 0) opts.push(['Waiting for {P} to launch. Looks interesting 👀', '', '']);
  if (S.price > f * 1.25) opts.push(['I like {P}, but {PRICE} a month? 😬', 'neg', 'price']);
  if (S.price < f * .7 && S.customers > 0) opts.push(['{P} is a steal at {PRICE} 🤑', 'pos', 'praise-price']);
  if (S.quality >= 60) opts.push(['{P} just works. Recommending it to everyone ✨', 'pos', 'praise-quality']);
  if (S.quality < 30 && S.customers > 0) opts.push(['{P} has potential but it\'s still buggy 🐛', 'neg', 'quality']);
  if (S.coverage < .6 && S.customers > 5) opts.push(['Still waiting for {P} support to answer me… 😤', 'neg', 'support']);
  if (S.sat > .8 && S.customers > 5) opts.push(['Support at {P} answered in 5 minutes 💜', 'pos', 'praise-support']);
  if (S.buzz > 40) opts.push(['Everyone at work is talking about {P} 🔥', 'pos', '']);
  if (S.customers > 0) opts.push(['Just signed up for {P}. Let\'s see 🤞', '', ''], [pick(IND_INFO[S.industry].posts), S.sat > .6 ? 'pos' : '', '']);
  if (opts.length) {
    const [text, mood, kind] = pick(opts);
    const c = typeof FW_CITIZENS !== 'undefined' ? FW_CITIZENS.voiceFor(kind) : null;
    post(text, mood, c && c.name, c && c.av);
  }
}
const feedBox = document.getElementById('feedb');
function renderFeed() {
  // 【UI 适配层 Step 1｜#feed 渲染解耦】
  // 怎么考虑：把社交/市场动态流渲染与 S.feed 数组解耦；
  // 做了什么改变：通过 FWUI.feed() 获取规范化的 posts 切片；
  // 为什么：后续可将经营广场/信箱通知流直接映射到右上角 #feed 卡片。
  const f = typeof FWUI !== 'undefined' ? FWUI.feed() : null;
  if (!f) return;
  feedBox.innerHTML = f.posts.map(p => `<div class="post ${p.mood}"><span class="av">${p.av}</span><div><b>@${esc(p.who)}</b><p>${esc(p.text)}</p></div></div>`).join('') || '<p class="note">Nobody is talking about you yet.</p>';
}

// Monthly awards: a report card with prizes.
function runAwards() {
  const growth = mrr() / Math.max(1, S.monthStart.mrr), month = Math.round(S.day / 30), prize = 4995 * (S.office + 1);
  const A = [
    ['🚀', 'Fastest growth', 'MRR up 50% this month', growth >= 1.5 && mrr() > 500],
    ['💎', 'Best product', 'Product quality 60+', S.quality >= 60],
    ['💜', 'Customer love', 'Satisfaction 80%+ with 20+ customers', S.sat >= .8 && S.customers >= 20],
    ['😊', 'Happiest team', 'Average morale 75+ with 3+ people', avgMorale() >= 75 && S.staff.length >= 3],
    ['🌿', 'Best office', 'Average workspace morale target 80+', officeMood() >= 80],
    ['💰', 'Lean machine', 'Profitable 20 of the last 30 days', S.netHist.filter(n => n > 0).length >= 20],
  ];
  const won = A.filter(a => a[3]);
  S.cash += won.length * prize; S.buzz += won.length * 6;
  S.monthStart = { mrr: mrr() };
  if (won.length) celebrate(`🏆 ${won.length} award${won.length > 1 ? 's' : ''}!`, `+${money(won.length * prize)}`);
  log(`🏆 Startup Awards, month ${month}: ${won.length} won.`);
  modal(`🏆 Startup Awards · month ${month}`, A.map(([ic, n, how, ok]) => `<div class="award ${ok ? 'won' : ''}"><span class="ai">${ok ? ic : '▫️'}</span><div><b>${n}</b>${ok ? `Won: +${money(prize)} and +6 buzz` : 'Next time: ' + how}</div></div>`).join(''), [{ t: won.length ? 'Collect the prizes' : 'We\'ll get them next month' }], 'good');
}

// VIP visit: a visitor tours the office and rates it.
function startVisit(firm) {
  const v = new Actor({ id: -1 - Math.floor(Math.random() * 1e6), name: 'VIP', visitor: true, firm, role: 'sales', skill: 5, energy: 100, morale: 100, skin: pick(SKINS), hair: pick(HAIRS), style: 'short' }, true);
  actors.push(v); sfx('door'); log(`🕴️ A partner from ${esc(firm)} came to visit.`);
}
function finishVisit(a) {
  const decor = (officeMood() - 55) / 40, team = avgMorale() / 100, prod = S.quality / 100;
  const stars = clamp(Math.round((decor * .35 + team * .35 + prod * .3) * 5 + .4), 1, 5);
  const notes = [decor > .5 ? '✔ Loved the office' : '✖ The office felt bare', team > .7 ? '✔ The team looked motivated' : '✖ The team looked tired', prod > .5 ? '✔ Impressed by the product' : '✖ The product needs work'];
  const st = `<div class="stars5">${'★'.repeat(stars)}<span style="opacity:.25">${'★'.repeat(5 - stars)}</span></div><p>${notes.join('<br>')}</p>`;
  if (stars >= 4) {
    S.buzz += 20; celebrate(`🕴️ ${'★'.repeat(stars)}`, 'The VIP loved it');
    const amt = Math.round(Math.max(266400, mrr() * 24) / 1000) * 1000;
    modal(`🕴️ ${esc(a.emp.firm)} is impressed`, st + `<p>They want to talk money: <b>${money(amt)}</b> for <b>8%</b>.</p>`, [
      { t: 'Hear the offer', f() { setTimeout(() => offer(a.emp.firm, amt, 8), 50); } }, { t: 'Just take the buzz (+20)', sec: true }]);
  } else if (stars === 3) { S.buzz += 8; modal('🕴️ A polite visit', st + '<p class="note">Buzz +8. Decorate the office and keep the team happy for a better rating.</p>', [{ t: 'OK' }]); }
  else { S.buzz = Math.max(0, S.buzz - 5); modal('🕴️ Not impressed', st + '<p class="note">Buzz −5. Tip: plants, a coffee machine and a sofa make a big difference.</p>', [{ t: 'Noted' }]); }
}

// =====================================================================
// TEAM
// =====================================================================
function genCandidate() {
  const role = pick(Object.keys(ROLES));
  const r = Math.random(), skill = r < .25 ? 1 : r < .55 ? 2 : r < .8 ? 3 : r < .95 ? 4 : 5;
  const salary = Math.round(ROLES[role].base * CTRY().sal * (0.55 + skill * .25) * rand(.9, 1.1) / 10) * 10;
  return { id: S.nextId++, name: pick(NAMES_BY_ROLE[role] || NAMES), role, skill, salary, energy: 100, morale: 75, ...look() };
}
function refreshCandidates() { S.candidates = Array.from({ length: 4 }, genCandidate); dirty = true; }
function freeDesk(except) { const used = new Set(S.staff.map(e => e.desk)); const d = allSeats().find(x => x.f.id !== except && !used.has(x.key)); return d ? d.key : -1; }
function assignDesks() {
  const desks = allSeats().map(x => x.key), used = new Set();
  S.staff.forEach(e => { if (desks.includes(e.desk) && !used.has(e.desk)) used.add(e.desk); else e.desk = null; });
  S.staff.forEach(e => { if (e.desk == null) { const d = desks.find(id => !used.has(id)); if (d != null) { e.desk = d; used.add(d); } } });
}
function hire(id) {
  const c = S.candidates.find(x => x.id === id), d = freeDesk(); if (!c || d < 0) return;
  if (S.idea && S.idea.metrics.firstTest == null && employees().length >= 1) S.idea.lessons.validate ??= S.day;
  c.desk = d; S.staff.push(c); act('hire', c.role + c.skill); S.candidates = S.candidates.filter(x => x !== c);
  actors.push(new Actor(c, true));
  log(`🧑‍💼 Hired <b>${esc(c.name)}</b> (${roleName(c.role)}, ${'★'.repeat(c.skill)}).`);
  sfx('hire'); sfx('door'); toast(`👋 ${esc(c.name)} joins the team`, 'good'); dirty = true; milestone(); save();
}
// 面向某人的头部偏航（让围观者"转头看"）：返回相对当前朝向的夹角，钳制在 ±1 弧度
function lookYawAt(a, o) {
  if (!o) return 0;
  const want = Math.atan2(o.x - a.x, o.y - a.y), cur = YAW[a.dir] || 0;
  let d = want - cur; d = Math.atan2(Math.sin(d), Math.cos(d));
  return clamp(d, -1, 1);
}
// 欢呼小跳：成交的人跳一下，发版时全办公室都跳（纯表现，不碰任何数值）
function cheerActors(a, dur = 1.6) {
  (a ? [a] : actors.filter(o => !o.gone && !o.emp.visitor && o.task !== 'leave')).forEach(o => {
    o.fx = o.fx || {}; o.fx.cele = Math.max(o.fx.cele || 0, dur * rand(.8, 1.2));
  });
}
// 创始人外出/归来（由验证测试的开始与结束驱动）
function founderAway(out) {
  const a = actors.find(x => x.emp.founder && !x.gone);
  if (!a) return;
  if (out && a.task !== 'out' && !a.hiddenOut) a.stepOut();
  else if (!out && (a.task === 'out' || a.hiddenOut)) a.stepBack();
}
function fire(e, quiet) {
  S.staff = S.staff.filter(x => x !== e); act('fire', e.role + e.skill);
  (S.meetings || []).forEach(m => m.who = m.who.filter(id => id !== e.id));
  const a = actors.find(a => a.emp === e);
  // 离职有告别，周围的同事会停下手里的事转头看（纯表现）
  if (a && !a.gone) {
    const bye = e.morale < 25 ? pick(["I'm done here.", "This isn't for me. 😞"]) : pick(['Time for a new chapter. 👋', 'Thanks for everything!', 'Keep shipping! 🚀']);
    a.say(bye, 3);
  }
  if (a) actors.filter(o => o !== a && !o.gone && !o.emp.visitor && o.task !== 'leave' && Math.hypot(o.x - a.x, o.y - a.y) < 5).slice(0, 3).forEach(o => {
    o.fx = o.fx || {}; o.fx.reactT = 2.2; o.fx.look = lookYawAt(o, a);
    timers.push({ t: rand(.4, 1.1), f: () => o.say(pick(['😳', '😮', '😢', '😬']), 2, true) });
  });
  if (a) a.leave();
  if (selectedId === e.id) { selectedId = null; closeWin('person'); }
  if (!quiet) { log(`📤 Let <b>${esc(e.name)}</b> go.`); employees().forEach(o => o.morale -= 5); }
  dirty = true;
}

// =====================================================================
// LAYOUT → SIMULATION GRID
// =====================================================================
function rebuildSolid() {
  const O = OFFICES[S.office]; GW = O.w; GD = O.d; DOOR = doorOf(O);
  solid = [...Array(GD)].map(() => Array(GW).fill(false));
  S.furn.forEach(f => { if (!CAT[f.k].walk && !CAT[f.k].pass) cellsOf(f).forEach(([x, z]) => { if (solid[z]) solid[z][x] = true; }); });
  POIS = S.furn.flatMap(spotsOf).filter(s => !s.desk && !s.meet).map(s => ({ ...s, busy: null }));
  BONUS = {}; allSeats().forEach(x => BONUS[x.key] = auraHits(S, x.s.tile));
  MEETS = S.furn.flatMap(spotsOf).filter(s => s.meet).map(s => ({ ...s, busy: null }));
  computePrivacy();
  worldDirty = true;
}
function deskSeat(id) { const f = seatFurn(id); return f && deskLike(f.k) ? seatsOf(f)[id % 10] || null : null; }
function layoutChanged() {
  rebuildSolid(); assignDesks();
  // 外出跑测试的创始人不拉回工位：task/hideOut 保持，归来时 stepBack 会按新布局找座位
  const outBusy = !!(S.busy && S.day < S.busy.until);
  actors.forEach(a => {
    a.release();
    if (a.task === 'leave') a.leave();
    else if (a.emp.visitor) a.goVisit();
    else if (a.emp.founder && outBusy && (a.task === 'out' || a.hiddenOut)) { a.task = 'out'; a.hiddenOut = true; }
    else a.goDesk();
  });
  dirty = true; save();
}
function moveOffice() {
  const N = nextOffice(), cost = moveCost(N);
  S.cash -= cost; S.office++; act('move', S.office); S.style = { ...N.style };
  const old = S.furn.filter(f => !CAT[f.k].struct), stay = S.furn.filter(f => CAT[f.k].struct); S.furn = [];
  const sold = layoutFor(S, old) + stay.reduce((t, f) => t + CAT[f.k].cost / 2, 0);
  if (sold) { S.cash += sold; toast(`Walls stay behind and anything that didn't fit was sold: +${money(sold)}.`); }
  rebuildSolid(); assignDesks();
  clearChars(); actors = S.staff.map(e => new Actor(e, false));
  // 搬家不召回外出跑测试的创始人：重建后保持"外出"标记（自愈逻辑也会兜底）
  if (S.busy && S.day < S.busy.until) { const fa = actors.find(x => x.emp.founder); if (fa) { fa.task = 'out'; fa.hiddenOut = true; } }
  nightT = 2.2; ovText = `${N.ic} Welcome to the ${N.n}`;
  log(`🚚 Moved to the <b>${N.n}</b> (${money(cost)}).`);
  setTimeout(() => celebrate(`${N.ic} New office!`, `${N.n} · up to ${N.desks} desks`), 900);
  post(pick(['Walked past the new {P} office today. Fancy! 🏢', '{P} is growing fast, new office and everything 👀']), 'pos');
  focusOffice(); dirty = true; save();
}

// =====================================================================
// CHARACTERS (simulation: pathfinding on the tile grid)
// =====================================================================
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const SPEED = 2.6;
function bfs(sx, sy, goal) {
  const prev = new Int32Array(GW * GD).fill(-2), start = clamp(sy, 0, GD - 1) * GW + clamp(sx, 0, GW - 1), q = [start]; prev[start] = -1;
  for (let h = 0; h < q.length; h++) {
    const k = q[h], x = k % GW, y = (k / GW) | 0;
    if (goal(x, y)) { const p = []; let c = k; while (c !== start) { p.push([c % GW, (c / GW) | 0]); c = prev[c]; } return p.reverse(); }
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= GW || ny >= GD || solid[ny][nx]) continue;
      const nk = ny * GW + nx; if (prev[nk] !== -2) continue; prev[nk] = k; q.push(nk);
    }
  }
  return null;
}
class Actor {
  constructor(emp, spawn) {
    this.emp = emp; this.path = []; this.phase = 0; this.bubble = null; this.thinkT = rand(2, 6); this.chatT = rand(3, 8); this.sp = 0; this.poi = null;
    if (emp.visitor) { [this.x, this.y] = DOOR; this.dir = 'up'; this.stops = 4; this.goVisit(); return; }
    const s = !spawn && deskSeat(emp.desk);
    if (s) { [this.x, this.y] = s.tile; this.dir = s.face; this.task = 'desk'; this.state = 'idle'; }
    else { [this.x, this.y] = DOOR; this.dir = 'up'; this.goDesk(); }
  }
  get tx() { return Math.round(this.x); } get ty() { return Math.round(this.y); }
  say(text, dur, emoji = false) { this.bubble = { text, t: dur, max: dur, emoji }; if (typeof simlishSFX === 'function') simlishSFX(this); }
  release() { if (this.poi) { this.poi.busy = null; this.poi = null; } }
  walkTo(x, y) {
    const p = bfs(this.tx, this.ty, (i, j) => i === x && j === y);
    if (!p) { this.state = 'idle'; return false; }
    if (Math.hypot(this.x - this.tx, this.y - this.ty) > .01) p.unshift([this.tx, this.ty]);
    this.path = p; this.state = 'walking'; if (!p.length) this.arrive(); return true;
  }
  goDesk() {
    this.release(); const s = deskSeat(this.emp.desk);
    if (!s) { this.task = 'nodesk'; this.state = 'idle'; this.wanderT = 3; return; }
    this.task = 'desk'; this.walkTo(...s.tile);
  }
  goBreak() {
    this.release();
    const free = POIS.filter(p => !p.busy);
    const lonely = free.find(p => p.pair && POIS.some(q => q !== p && q.fid === p.fid && q.busy));
    const choice = lonely && Math.random() < .7 ? lonely
      : free.length ? free.map(p => [p, p.rate + p.mor * 4 + rand(-60, 60)]).sort((a, b) => b[1] - a[1])[0][0] : null;
    if (choice) { choice.busy = this; this.poi = choice; this.task = 'break'; this.walkTo(...choice.tile); }
    else this.wander();
  }
  randomTile() { for (let k = 0; k < 30; k++) { const x = Math.floor(rand(0, GW)), y = Math.floor(rand(0, GD)); if (!solid[y][x]) return [x, y]; } return null; }
  wander() {
    this.task = 'wander'; this.wanderT = rand(4, 8);
    for (let k = 0; k < 10; k++) { const t = this.randomTile(); if (t && this.walkTo(...t)) return; }
    this.state = 'idle';
  }
  goVisit() {
    this.task = 'visit'; this.idleT = 2.6;
    const pref = [...POIS.map(p => p.tile), ...allSeats().map(x => x.s.tile)].map(([x, y]) => [x + pick([-1, 1, 0]), y + pick([-1, 1, 0])]).filter(([x, y]) => x >= 0 && y >= 0 && x < GW && y < GD && !solid[y][x]);
    for (let k = 0; k < 10; k++) { const t = pref.length && Math.random() < .8 ? pick(pref) : this.randomTile(); if (t && this.walkTo(...t)) return; }
    this.state = 'idle';
  }
  goMeet(m, t) {
    this.release(); this.task = 'meet'; this.meeting = m.id; this.meetSpot = t ? t.spot : null; this.meetFace = t ? t.face : 'up'; this.thinkT = rand(2, 5);
    if (t && t.spot) { t.spot.busy = this; this.poi = t.spot; }
    if (!t || !this.walkTo(...t.tile)) this.state = 'idle';
  }
  leave() { this.release(); this.task = 'leave'; if (!this.walkTo(...DOOR)) this.gone = true; }
  // 创始人外出跑测试：人真的走出大门（纯表现，工作产出停摆逻辑仍由 founderBusy 决定）
  stepOut() { this.release(); this.task = 'out'; if (!this.walkTo(...DOOR)) { this.task = 'out'; this.hiddenOut = true; } }
  stepBack() {
    this.hiddenOut = false; this.task = 'desk'; [this.x, this.y] = DOOR; this.dir = 'up';
    this.say(pick(['📋 Results are in!', 'Back from the field 🔬']), 2.5); this.goDesk();
  }
  arrive() {
    this.state = 'idle'; this.path = [];
    if (this.task === 'desk') { const s = deskSeat(this.emp.desk); if (s) this.dir = s.face; }
    else if (this.task === 'break') { this.dir = this.poi.face; this.say(this.poi.emo, 2.5, true); }
    else if (this.task === 'visit') this.say(pick(['🧐', '📝', '👀', '🤔', '👌']), 2, true);
    else if (this.task === 'meet') { this.dir = this.meetFace; this.say(pick(['🗓️', '👋', '☕']), 1.8, true); }
    else if (this.task === 'out') this.hiddenOut = true;
    else if (this.task === 'leave') { this.gone = true; sfx('thud'); }
  }
  update(dt, h) {
    const e = this.emp;
    // 自愈双保险：创始人"外出"状态与测试状态不一致时立即纠正。
    // 兜住换办公室重建、读档、寻路失败、未来任何漏掉 founderAway() 的路径。
    if (e.founder && !this.gone) {
      const busy = !!(S.busy && S.day < S.busy.until);
      if (busy && this.task !== 'out') { this.hiddenOut = false; this.stepOut(); }
      else if (!busy && (this.task === 'out' || this.hiddenOut)) this.stepBack();
    }
    if (this.bubble && (this.bubble.t -= dt) <= 0) this.bubble = null;
    if (this.pick && (this.pick.t -= dt) <= 0) this.pick = null;
    if (this.state === 'walking') { if (!e.visitor) e.energy = Math.max(0, e.energy - 4 * h); return this.move(dt); }
    if (e.visitor) { if (this.task === 'visit' && (this.idleT -= dt) <= 0) { if (--this.stops > 0) this.goVisit(); else this.leave(); } return; }
    if (this.task === 'desk') {
      this.work(h);
      e.energy = Math.max(0, e.energy - 22 * h);
      e.morale += ((moraleTarget(e) - e.morale) * .15 - (e.energy < 20 ? 6 : 0)) * h;
      if ((this.thinkT -= dt) <= 0) { this.thinkT = rand(5, 11); if (Math.random() < .45) this.say(pick(ROLES[e.role].bub), 2, true); }
      if (e.energy < 35) this.goBreak();
    } else if (this.task === 'break' || this.task === 'wander') {
      const rate = this.task === 'break' ? this.poi.rate : 25, mor = this.task === 'break' ? this.poi.mor : 0;
      e.energy = Math.min(100, e.energy + rate * h); e.morale = Math.min(100, e.morale + mor * h);
      if ((this.chatT -= dt) <= 0) { this.chatT = rand(6, 12); chitchat(this); }
      if (this.task === 'wander' && (this.wanderT -= dt) <= 0 && e.energy < 90) this.wander();
      if (e.energy >= 92) this.goDesk();
    } else if (this.task === 'meet') {
      e.energy = Math.max(0, e.energy - 6 * h);
      if ((this.thinkT -= dt) <= 0) { this.thinkT = rand(4, 8); if (Math.random() < .45) this.say(pick(['💡', '📈', '🗓️', '👍', '🤔', '✅', '📝']), 2, true); }
    } else if (this.task === 'nodesk') {
      if ((this.wanderT -= dt) <= 0) this.goDesk();
    }
    e.morale = clamp(e.morale, 0, 100);
  }
  work(h) {
    const e = this.emp, eff = effOf(e), board = 1;
    if (e.founder && founderBusy()) return;   // out running a test
    switch (e.role) {
      case 'dev': S.devProg += eff * h * board; checkRelease(this); break;
      case 'design': S.polish = Math.min(verCost(), S.polish + eff * .9 * h * board); break;
      case 'mkt': S.buzz += eff * .45 * h; break;
      case 'support': S.supportPts += eff * 1.6 * h; break;
      case 'sales':
        this.sp = Math.min(this.sp + eff * .7 * h / (1 + tv('cycle', 0) / 14), 3);
        while (this.sp >= 1 && S.pipeline >= 1) {
          this.sp--; S.pipeline--;
          if (Math.random() < conv()) newCustomer(this); else if (Math.random() < .3) this.say('😕', 1.5, true);
        }
        break;
    }
  }
  move(dt) {
    let step = SPEED * dt;
    while (step > 0 && this.path.length) {
      const [nx, ny] = this.path[0], dx = nx - this.x, dy = ny - this.y, d = Math.hypot(dx, dy);
      if (Math.abs(dx) > Math.abs(dy)) this.dir = dx > 0 ? 'right' : 'left'; else if (d > .001) this.dir = dy > 0 ? 'down' : 'up';
      if (d <= step) { this.x = nx; this.y = ny; this.path.shift(); step -= d; }
      else { this.x += dx / d * step; this.y += dy / d * step; step = 0; }
    }
    this.phase += dt * 11;
    if (!this.path.length) this.arrive();
  }
  status() {
    const e = this.emp;
    if (e.visitor) return '🕴️ Touring the office';
    if (this.task === 'out') return S.busy ? S.busy.label : '🔬 Out of the office';
    if (this.task === 'leave') return '🚪 Leaving';
    if (this.task === 'nodesk') return '🪑 No desk: place one with 🔨 Build';
    if (this.task === 'meet') return this.state === 'walking' ? '🚶 Going to a meeting' : '🗓️ In a meeting';
    if (this.state === 'walking') return this.task === 'desk' ? '🚶 Heading back to the desk' : '🚶 Taking a break';
    if (this.task === 'break') return this.poi.emo + ' ' + this.poi.doing;
    if (this.task === 'wander') return '🧍 Stretching their legs';
    if (e.founder && founderBusy()) return S.busy.label;
    if (e.role === 'sales' && S.pipeline < 1) return '😴 No leads: needs marketing';
    return ROLES[e.role].e + ' ' + ROLES[e.role].verb;
  }
}

const CHATS = [
  ['Seen today\'s numbers?', 'Going up! 📈'], ['Coffee?', 'Always ☕'], ['This bug is driving me nuts', 'Restart and pray 🙏'],
  ['Team lunch on Friday?', 'I\'m in! 🍕'], ['{F} is very motivated today', 'Keeps saying "let\'s scale"…', '😂'],
  ['What if we pivot?', 'Not again…'], ['A customer left us 5 stars', 'Nice! ⭐'], ['I need a vacation', 'After the launch 😅'],
  ['How\'s it going, {B}?', 'Good, learning a lot.'], ['We closed the month in the green', 'Finally! 💚'],
];
// 记忆闲聊：聊最近 4 天真实发生过的事（条目来自 log() 喂的记忆环，纯文案）
const MEM_CHATS = [
  ['Have you heard? {}', 'No way! 😮'],
  ['Did you see {}?', 'Tell me everything!'],
  ['Still thinking about {}', 'What a week 😅'],
];
function chitchat(a) {
  const b = actors.find(o => o !== a && !o.gone && !o.emp.visitor && o.state === 'idle' && (o.task === 'break' || o.task === 'wander') && Math.hypot(o.x - a.x, o.y - a.y) < 4.5);
  if (!b || Math.random() < .35) return;
  b.chatT = 8;
  const mem = FW_MEM.ring.filter(m => m.d > S.day - 4);
  const lines = mem.length && Math.random() < .45
    ? pick(MEM_CHATS).map(l => l.replace('{}', (s => s.length > 48 ? s.slice(0, 46).trimEnd() + '…' : s)(pick(mem).t)))
    : pick(CHATS).map(l => l.replace('{B}', b.emp.name).replace('{F}', S.founder));
  lines.forEach((l, i) => timers.push({ t: i * 1.9, f: () => (i % 2 ? b : a).say(l, 2.2) }));
}
function floatText(a, text, color) { floats.push({ x: a.x + .5, z: a.y + .5, h: 1.6, text, color, t: 1.6 }); }

