// Layer 2a: FW daily economy formulas.
// =====================================================================
const employees = () => S.staff.filter(e => !e.founder);
const verCost = () => 25 * Math.pow(1.55, S.version) * tv('build', 1);
const fairPrice = () => tv('wtp', I().ref) * (0.45 + S.quality / 100 * 1.1) * (1 - tv('comp', 0) * .2);
// What the player can see: an estimate from what they know, never the hidden truth.
function fairTxt() {
  if (!S.idea) return money(fairPrice());
  const k = S.idea.known, q = (0.45 + S.quality / 100 * 1.1) * (1 - (k.comp[0] + k.comp[1]) / 2 * .2);
  return `${money(k.wtp[0] * q)} – ${money(k.wtp[1] * q)}`;
}
function conv() {
  const base = TR() ? .03 + TR().need * .14 + S.quality / 240 : 0.08 + S.quality / 140, pf = Math.pow(clamp(fairPrice() / S.price, .05, 1.6), 1.6);
  return clamp(base * pf * CFG().conv * (S.salesBoost === S.day ? 1.1 : 1) * (1 + mkConv()), .005, .92);
}
const marketSize = () => tv('market', I().market) * CFG().market * (0.4 + S.quality / 60);
function leadsPerDay() {
  const sat = Math.max(.05, 1 - S.customers / marketSize());
  return ((2 + S.buzz * .35 + S.customers * tv('viral', .2) * .05 * S.sat) * (S.idea ? S.idea.leadK * TR().reach * seasonF() * (S.idea.platHit > S.day ? .6 : 1) : I().leads) + outbound()) * CFG().lead * sat * (1 - rivalSteal());
}
// In B2B, salespeople also prospect (cold outreach, referrals, meetings booked): about one qualified lead a day each
// for a ~$100/mo product, fewer for big-ticket deals, which take more work to find.
const outbound = () => S.idea && S.idea.aud === 'b2b' ? S.staff.reduce((s, e) => s + (e.role === 'sales' ? e.skill / 3 : 0), 0) * TR().reach * clamp(Math.sqrt(S.idea.leadK * 2.8), .25, 1.5) : 0;
const mrr = () => S.customers * S.price;
const netFactor = () => CFG().vat ? 1 / (1 + CTRY().vat) : 1;             // prices are tax-inclusive
const payroll = () => S.staff.reduce((s, e) => s + e.salary, 0) * (CFG().payroll ? 1 + CTRY().pay : 1);
const officeRent = o => o.rent * CTRY().rent * I().rent;
const rentNow = () => officeRent(OFFICES[S.office]);
const moveCost = o => o.cost + officeRent(o) * 2;   // fit-out + 2-month deposit
const valuation = () => Math.max(0, mrr() * netFactor() * 12 * (1 - (CFG().cogs ? tv('cogs', I().cogs) : 0)) * (2.5 + S.quality / 10)) + Math.max(0, S.cash) - (S.loan ? S.loan.bal : 0);
const score = p => Math.round((p.best || 0) * (p.mult || 1) / 1000);
const campaignCost = () => Math.round(600 * (1 + S.office * .8) / 10) * 10;
const count = k => S.furn.filter(f => f.k === k).length;
const deskCount = () => allSeats().length;
const deskCap = () => OFFICES[S.office].desks;
// Break furniture helps everyone (people walk to it). Work and decor items only help the desks around them.
const decorMorale = (st = S) => Math.min(20, st.furn.reduce((s, f) => s + (CAT[f.k].mor || 0), 0));
let BONUS = {};   // desk id → nearby items that boost it
const itemCenter = f => { const [w, d] = rdim(CAT[f.k], f.r); return [f.x + w / 2, f.z + d / 2]; };
function auraHits(st, tile) {   // items whose aura reaches a seat tile
  const cx = tile[0] + .5, cz = tile[1] + .5;
  return st.furn.filter(f => CAT[f.k].aura).filter(f => { const [x, z] = itemCenter(f); return Math.hypot(x - cx, z - cz) <= CAT[f.k].aura.r; });
}
function sumAura(list, role) {
  let eff = 0, mor = 0;
  list.forEach(f => { const a = CAT[f.k].aura; if (a.eff && (!a.roles || !role || a.roles.includes(role))) eff += a.eff; if (a.mor) mor += a.mor; });
  return { eff: Math.min(.4, eff), mor: Math.min(25, mor) };
}
const deskBonus = e => { const b = sumAura(BONUS[e.desk] || [], e.role), tb = tableBonus(e); b.eff += tb.eff; b.mor += tb.mor; if (PRIV[e.desk]) { b.eff += .06; b.mor += e.founder || e.skill >= 4 ? 15 : 8; b.priv = true; } return b; };
const moraleTarget = e => clamp(55 + decorMorale() + (e ? deskBonus(e).mor : 0), 0, 95);
const officeMood = () => S.staff.length ? S.staff.reduce((s, e) => s + moraleTarget(e), 0) / S.staff.length : moraleTarget();
const avgMorale = () => S.staff.reduce((s, e) => s + e.morale, 0) / Math.max(1, S.staff.length);
const profitDays = () => S.netHist.slice(-7).filter(n => n > 0).length;
const effOf = e => e.skill * (0.6 + e.morale / 250) * (e.energy < 15 ? .5 : 1) * (1 + deskBonus(e).eff) * teamFactor() * (e.focus === S.day ? 1.05 : 1);
const loanMax = () => Math.round(Math.max(33300, mrr() * netFactor() * 3) / 1000) * 1000;
// 银行贷款的「Yes」按钮内层（原 win:loan 弹窗确认体）：提取成具名函数供弹窗复用。
// 归还方式：每天自动扣 daily，共 365 天；负债从估值中减去。
function takeLoan() {
  const amt = loanMax(), r = CTRY().loan, n = 365, dr = r / 365, daily = amt * dr / (1 - Math.pow(1 + dr, -n));
  S.cash += amt; S.loan = { bal: amt, rate: r, daily }; log(`🏦 Took a ${money(amt)} loan.`);
  return { amt, rate: r, daily };
}
const nextOffice = () => OFFICES[S.office + 1];
const canMove = () => { const N = nextOffice(); return !!N && N.req.every(([k, n]) => REQ[k].ok(n)); };

function newCustomer(a) {
  S.customers++; sfx('coin');
  if (a) { a.say('🤝 New customer!', 2); floatText(a, '+' + money(S.price) + '/mo', '#3fbf8a'); if (typeof cheerActors === 'function') cheerActors(a, 1); }
  if (typeof FW_CITIZENS !== 'undefined' && FW_CITIZENS.on()) FW_CITIZENS.join(1);   // 活体市场：named 客户进人（叙事层）
  milestone();
}
function checkRelease(a) {
  const c = verCost();
  if (S.devProg < c) return;
  const pr = Math.min(1, S.polish / c);
  S.quality = Math.min(99, S.quality + (100 - S.quality) * (0.10 + 0.14 * pr) * (1 + (TEAM.ps || 0) / 400 + (S.planBoost || 0)));
  S.devProg -= c; S.polish = 0; S.version++; S.buzz += 6; S.planBoost = 0;
  const v = I().ver(S.version);
  if (a) a.say('🚀 Shipped it!', 2.5);
  if (typeof cheerActors === 'function') cheerActors(null, 1.4);   // 发版：全办公室小跳庆祝（纯表现）
  sfx('launch');
  toast(`🚀 Launched <b>${v}</b> · quality ${Math.round(S.quality)}/100`, 'good');
  log(`🚀 Launched <b>${v}</b> (quality ${Math.round(S.quality)}).`);
  post(pick(['Just tried the new {P} update. Big improvement ✨', '{P} {V} is out and it\'s smooth 🚀', 'Okay, the new {P} release is really good 👏']), 'pos');
  dirty = true; milestone();
}

// The day's books (self-serve sales, support, churn, money). Shared by the live game and the stress test.
function closeBooks(quiet) {
  const c = CFG(), acc = {};
  // self-serve: some leads buy without a salesperson
  const slow = 1 + tv('cycle', 0) / 14, self = S.pipeline * .3 / slow, won = rint(self * conv() * .6);
  S.customers += won;
  S.pipeline = Math.max(0, (S.pipeline - self) * (1 - .2 / slow));   // long sales cycles: leads take longer to decide, they don't vanish faster
  // support → satisfaction
  const tickets = S.customers * I().tickets;
  const cov = tickets < .5 ? 1 : Math.min(1, (S.supportPts + .5) / tickets);
  S.coverage = S.coverage * .6 + cov * .4; S.supportPts = 0;
  S.sat = clamp(.45 * S.quality / 100 + .55 * S.coverage, 0, 1);
  // churn
  const churned = Math.min(S.customers, rint(S.customers * ((TR() ? TR().churn / 30 : I().churn) + .02 * (1 - S.sat)) * c.churn * (1 - (TEAM.ps || 0) / 500)));
  S.customers -= churned;
  // money
  const gross = mrr() / 30;
  acc.rev = gross * netFactor(); acc.vat = gross - acc.rev;
  acc.cogs = c.cogs ? acc.rev * tv('cogs', I().cogs) : 0;
  acc.sal = payroll() / 30;
  acc.rent = rentNow() / 30;
  acc.loan = 0;
  if (S.loan) {
    const interest = S.loan.bal * S.loan.rate / 365, pay = Math.min(S.loan.bal + interest, S.loan.daily);
    S.loan.bal += interest - pay; acc.loan = pay; acc.interest = interest;
    if (S.loan.bal < 1) { S.loan = null; if (!quiet) { log('🏦 Loan fully repaid.'); toast('🏦 Loan repaid', 'good'); } }
  }
  acc.mkt = runCampaigns(quiet);
  const pre = acc.rev - acc.cogs - acc.sal - acc.rent - acc.mkt - (acc.interest || 0);
  acc.tax = 0;
  if (c.incTax) {
    S.taxAcc += pre;
    if (S.day % 30 === 0) {
      if (S.taxAcc > 0) { acc.tax = S.taxAcc * CTRY().inc; S.taxPaid += acc.tax; if (!quiet) log(`🧾 Paid ${money(acc.tax)} in income tax on ${money(S.taxAcc)} profit (last 30 days).`); }
      S.taxAcc = 0;
    }
  }
  const net = acc.rev - acc.cogs - acc.sal - acc.rent - acc.mkt - acc.loan - acc.tax;
  S.cash += net; S.totalRev += acc.rev;
  S.last = { ...acc, net, won, churned, day: S.day };
  S.netHist.push(net); if (S.netHist.length > 30) S.netHist.shift();
  S.streak = net > 0 ? S.streak + 1 : 0;
  S.buzz *= buzzKeep();
  S.hist.push(Math.round(mrr())); if (S.hist.length > 60) S.hist.shift();
  return { c, acc, won, churned };
}
function endDay() {
  const { c, acc, won, churned } = closeBooks();
  // team
  if (c.quitting) for (const e of [...employees()]) {
    if (e.morale < 15 && Math.random() < .5) { log(`😞 <b>${esc(e.name)}</b> quit: morale hit rock bottom.`); toast(`😞 ${esc(e.name)} quit`, 'bad'); fire(e, true); }
  }
  S.staff.forEach(e => e.energy = Math.min(100, e.energy + 70));
  log(`📅 Day ${S.day}: ${money(acc.rev)} revenue · ${money(-(acc.cogs + acc.sal + acc.rent + acc.mkt + acc.loan + acc.tax))} costs · ${won ? `+${won} self-serve · ` : ''}${churned ? `−${churned} churned` : 'no churn'}.`);
  if (typeof FW_CITIZENS !== 'undefined' && FW_CITIZENS.on()) FW_CITIZENS.daySync(won, churned);   // 活体市场：满意度日更 + 流失归因（叙事层，只读账本）
  checkChallenge(true);
  // bankruptcy
  if (S.cash < 0) {
    S.debtDays++;
    if (S.debtDays > c.grace) { S.over = true; save(); return gameOver(); }
    toast(`⚠️ Negative cash (${S.debtDays}/${c.grace} days of grace). Cut costs${c.loans ? ' or take a loan' : ''}!`, 'bad');
  } else S.debtDays = 0;
  if (S.day % 30 === 0 && arcade()) runAwards();
  if (S.day % 30 === 0 && typeof monthlyNote === 'function') monthlyNote();   // 月度旁白：叙事层，不碰结算
  sfx('day');
  // new day
  S.day++; S.min = 9 * 60; nightT = 1.6; ovText = null;
  ideaNewDay(); meetingsNewDay();
  checkTrial();
  if (S.trial && !S.trial.done && S.price !== S.trial.lp) { act('price', S.price); S.trial.lp = S.price; }
  // [已删: FW TRIALS 每日挑战赛判定 checkTrial() 与价格决策录屏] 停用。
  if (S.day % 2 === 0) refreshCandidates();
  investorCheck();
  if (c.events !== 'off' && S.day >= S.nextEvent && !tutOn()) {
    randomEvent();
    const [a, b] = { low: [6, 10], normal: [3, 6], high: [2, 4] }[c.events];
    S.nextEvent = S.day + Math.round(rand(a, b));
  }
  if (canMove() && !S.once['canmove' + S.office]) { S.once['canmove' + S.office] = true; toast(`🏢 You can move to the <b>${nextOffice().n}</b>! Open 🏢 Office.`, 'good'); }
  milestone();
  dirty = true; save();
}

// 原生日推进（服务端模式专用）。
//
// 为什么需要它：服务端模式下 endDay() 不跑（现金、订单、经营日一律由服务端结算），
// 于是原生层会永远停在第 1 天——验证实验永不完成、候选人不刷新、员工精力只减不增。
// 结果是上报给服务端的"原生经营状态"变成一份静止快照，观测台看到的是假象。
//
// 这里只推进**非经济**的原生状态：验证实验到期、候选池刷新、员工精力恢复。
// 现金、营收、订单、租约一概不碰——那些是服务端账本的职责，原生层再算一遍就成了第二条账本。
function nativeDayAdvance() {
  if (typeof S === 'undefined' || !S) return;
  S.day++;
  S.min = 9 * 60; nightT = 1.6; ovText = null;
  if (typeof ideaNewDay === 'function') ideaNewDay();
  if (typeof meetingsNewDay === 'function') meetingsNewDay();
  if (S.day % 2 === 0 && typeof refreshCandidates === 'function') refreshCandidates();
  S.staff.forEach(e => e.energy = Math.min(100, (e.energy || 0) + 70));
  dirty = true;
}

function milestone() {
  const v = valuation(); if (v > (S.best || 0)) S.best = v;
  const M = [
    ['c1', () => S.customers >= 1, '🎉 First customer!'],
    ['c10', () => S.customers >= 10, '👥 10 customers'],
    ['c100', () => S.customers >= 100, '💯 100 customers'],
    ['c1000', () => S.customers >= 1000, '🏟️ 1,000 customers'],
    ['v1', () => S.version >= 1, '🚀 First launch'],
    ['h1', () => employees().length >= 1, '🧑‍💼 First hire'],
    ['m1', () => mrr() >= 13320, '💵 $2k MRR'],
    ['m10', () => mrr() >= 133200, '💰 $20k MRR'],
    ['val1', () => v >= 13320000, '📈 $2M valuation'],
  ];
  for (const [k, c, t] of M) if (!S.milestones[k] && c()) { S.milestones[k] = S.day; celebrate(t, 'Milestone reached'); log('🏅 ' + t); }
  if (!S.won && v >= GOAL) {
    S.won = true; log('🦄 Goal reached!'); celebrate('🦄 Unicorn!', `${S.name} is worth ${money(v)}`);
    // [已注释: FW 本地排行榜积分文案] 原因: 已停用 FW 本地 Leaderboard。
    // 原文案含: Your project is on the leaderboard with ${score(S)} points.
    modal('🦄 You made it!', `<p><b>${esc(S.name)}</b> is worth ${money(v)} on day ${S.day}. Your stake: ${money(v * S.equity / 100)} (${S.equity.toFixed(1)}%).</p>`, [{ t: 'Keep growing' }], 'good');
  }
}

function investorCheck() {
  if (S.trial) return;   // challenges are about your decisions, not lucky money
  const OFF = [
    { k: 'angel', mrr: 13320, amt: 333000, p: 10, who: 'An angel investor' },
    { k: 'seed', mrr: 79920, amt: 2664000, p: 15, who: 'A seed fund' },
    { k: 'seriesA', mrr: 399600, amt: 19980000, p: 20, who: 'A venture capital firm (Series A)' },
  ];
  for (const o of OFF) if (!S.offers[o.k] && mrr() >= o.mrr) {
    S.offers[o.k] = true;
    offer(o.who, o.amt, o.p);
  }
}
function offer(who, amt, p) {
  modal('💼 Investment offer', `<p>${who} wants to invest <b>${money(amt)}</b> for <b>${p}%</b> of ${esc(S.name)}.</p><p class="note">You own ${S.equity.toFixed(1)}%. After the deal you'd own ${(S.equity * (1 - p / 100)).toFixed(1)}%.</p>`, [
    { t: `Accept (+${money(amt)})`, f() { S.cash += amt; S.raised += amt; S.equity *= 1 - p / 100; log(`💼 Raised ${money(amt)} for ${p}%.`); celebrate('💼 Funding closed!', `+${money(amt)}`); } },
    { t: 'Decline and bootstrap', sec: true, f() { log('💼 Declined an investment offer.'); } },
  ], 'choice');
}

