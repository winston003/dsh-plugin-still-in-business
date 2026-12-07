// Layer 3b (UI Skeleton): Window manager, HUD refresh, money flow, goal tips, menus & build bar.
const tbBottom = () => document.getElementById('tb').getBoundingClientRect().bottom || 80;
const phone = () => matchMedia('(max-width:600px)').matches;
// windows size themselves under the top bar, whose height changes with its contents
new ResizeObserver(() => document.documentElement.style.setProperty('--tbh', tbBottom() + 'px')).observe(document.getElementById('tb'));
new ResizeObserver(e => { const h = e[0].contentRect.height; if (h) document.documentElement.style.setProperty('--mh', Math.ceil(h + 24) + 'px'); }).observe(document.getElementById('mentor'));   // phone sheets sit above Mentor
{ const d = document.getElementById('dock'), f = () => d.classList.toggle('end', d.scrollLeft + d.clientWidth >= d.scrollWidth - 4);
  d.addEventListener('scroll', f, { passive: true }); addEventListener('resize', f); new ResizeObserver(f).observe(d); }
Object.entries(ui.fold).forEach(([k, v]) => document.getElementById(k)?.classList.toggle('fold', v));
if (innerWidth < 700 && ui.fold.goals === undefined) document.getElementById('goals').classList.add('fold');

// Width left of the server panel while it is showing (0 when closed or outside server mode): the windows live there.
// A panel that covers the whole screen (narrow layout) still counts as half, so windows are not pushed off-screen.
const freeW = () => Math.max(innerWidth / 2, innerWidth - (document.getElementById('serverMode')?.getBoundingClientRect().width || 0));
function place(el, x, y) {
  const w = el.offsetWidth || 320;
  x = clamp(x, 60 - w, freeW() - 60); y = clamp(y, 0, innerHeight - 44);
  el.style.left = x + 'px'; el.style.top = y + 'px';
  return { x, y };
}
function defaultPos(k, w) {
  const top = tbBottom() + 12, n = Object.keys(wins).length - 1, vw = freeW();
  if (k === 'person') return { x: vw - Math.min(w, vw - 16) - 16, y: top + 40 };
  if (innerWidth < 700) return { x: 8, y: top + n * 14 };
  // to the right of the goals card; when the server panel leaves too little room there, hug the panel's edge instead
  const x0 = 300 + w <= vw ? 300 : Math.max(8, vw - 16 - w), cols = Math.max(1, Math.floor((vw - x0 - 16) / (w + 16)));
  return { x: x0 + (n % cols) * (w + 16), y: top + Math.floor(n / cols) * 34 };
}
function openWin(k, toggle) {
  if (!S) return;
  if (typeof FW_MODEL !== 'undefined' && !FW_MODEL.canOpen(k)) return toast('本场景未启用这个入口。', 'bad');
  if (WIN_FEAT[k] && !hasFeat(WIN_FEAT[k])) return toast('🔒 ' + FEATS[WIN_FEAT[k]].why);
  document.querySelectorAll(`[data-w=${k}].fresh`).forEach(el => el.classList.remove('fresh'));
  // the dock re-opens a folded window instead of closing it
  if (wins[k]) { if (toggle && !ui.min[k]) return closeWin(k); front(wins[k]); if (ui.min[k]) setMin(k, false); else soloFocus(k); return; }
  const def = WIN[k], el = document.createElement('section');
  const opening = typeof FWUI !== 'undefined' ? FWUI.win(k) : null;
  const title = opening ? opening.title : (typeof FW_MODEL !== 'undefined' ? FW_MODEL.label('win.' + k, def.t) : def.t);
  el.className = 'win'; el.dataset.win = k; el.style.setProperty('--w', def.w + 'px');
  el.innerHTML = `<header class="wh"><span class="wi">${def.ic}</span><h2 class="wt">${title}</h2>${mentorOn() && HELP[k] ? '<button class="wbtn" data-whelp title="What is this? (Mentor explains)">?</button>' : ''}<button class="wbtn" data-wmin title="Fold">▾</button><button class="wbtn" data-wclose title="Close">✕</button></header><div class="wb"></div>`;
  winLayer.appendChild(el); wins[k] = el;
  if (ui.min[k] && !restoring) ui.min[k] = false;   // opening a window shows it
  if (ui.min[k]) el.classList.add('min');
  renderWin(k);
  const p = ui.pos[k] || defaultPos(k, def.w); place(el, p.x, p.y);
  front(el); wireWin(el, k); soloFocus(k); refresh(); syncDock(); saveUI(); sfx('open');
  if (!S.seen[k]) { S.seen[k] = 1; if (mentorOn() && !tutOn() && HELP[k]) helpFor(k); }
}
function closeWin(k) {
  const el = wins[k]; if (!el) return;
  el.remove(); delete wins[k]; sfx('close');
  if (k === 'person') selectedId = null;
  syncDock(); saveUI();
}
function front(el) { el.style.zIndex = ++zTop; }
function setMin(k, v) { ui.min[k] = v; wins[k]?.classList.toggle('min', v); if (!v) soloFocus(k); syncDock(); saveUI(); }
// One window at a time (default): opening one folds the others into their title bars. Settings → "Several windows open" turns this off.
let restoring = false;
function soloFocus(k) {
  if (ui.multiWin || restoring || k === 'person') return;
  Object.keys(wins).forEach(o => { if (o !== k && o !== 'person' && !ui.min[o]) { ui.min[o] = true; wins[o].classList.add('min'); } });
  syncDock();
}
function wireWin(el, k) {
  const head = el.querySelector('.wh');
  el.addEventListener('pointerdown', () => front(el));
  head.addEventListener('dblclick', e => { if (!e.target.closest('button')) setMin(k, !ui.min[k]); });
  head.addEventListener('click', e => {
    if (e.target.closest('[data-wclose]')) closeWin(k);
    else if (e.target.closest('[data-whelp]')) helpFor(k);
    else if (e.target.closest('[data-wmin]')) setMin(k, !ui.min[k]);
  });
  head.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.button !== 0 || phone()) return;
    const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId); head.classList.add('drag');
    const mv = ev => place(el, ev.clientX - ox, ev.clientY - oy);
    const up = () => {
      head.classList.remove('drag'); head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); head.removeEventListener('pointercancel', up);
      ui.pos[k] = { x: parseFloat(el.style.left), y: parseFloat(el.style.top) }; saveUI();
    };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up); head.addEventListener('pointercancel', up);
  });
}
function restoreWins() {
  const list = (ui.open || []).filter(k => WIN[k] && k !== 'person');
  Object.keys(wins).forEach(k => { wins[k].remove(); delete wins[k]; });
  restoring = true; try { list.forEach(k => openWin(k)); } finally { restoring = false; }
}
function syncDock() {
  // 【UI 适配层 Step 1｜#dock 状态同步解耦】
  // 怎么考虑：#dock 按钮激活/折叠/建造态原来各自零散读 wins、ui.min、build.on；
  // 做了什么改变：统一由 FWUI.dock() 提供 openWins/minWins/buildOn 状态；
  // 为什么：后续可按场景配置动态控制底部功能坞按钮与高亮。
  const d = typeof FWUI !== 'undefined' ? FWUI.dock() : { openWins: Object.keys(wins), minWins: ui.min, buildOn: build.on };
  const openSet = new Set(d.openWins);
  document.querySelectorAll('#dock [data-w]').forEach(b => { const w = openSet.has(b.dataset.w), m = !!d.minWins[b.dataset.w]; b.classList.toggle('on', w && !m); b.classList.toggle('folded', w && m); });
  document.getElementById('buildBtn').classList.toggle('on', d.buildOn);
}
function renderWin(k) {
  const el = wins[k]; if (!el) return;
  // 【UI 适配层 Step 1｜#wins 窗口级渲染解耦】
  // 怎么考虑：先通过 FWUI.win(k) 收口窗口标题与内容 HTML 生成，不改动窗口内交互逻辑；
  // 做了什么改变：标题与正文通过 winView.title / winView.renderHtml() 取值，写回回调暂保留至 Step 2 动作适配；
  // 为什么：渐进拆解 10 个子窗口，保证每步改动可控且不破坏当前交互。
  const view = typeof FWUI !== 'undefined' ? FWUI.win(k) : null;
  const body = el.querySelector('.wb'), st = body.scrollTop;
  body.innerHTML = view ? view.renderHtml() : WIN[k].r();
  body.scrollTop = st;
  el.querySelector('.wt').textContent = view ? view.title : (typeof FW_MODEL !== 'undefined' ? FW_MODEL.label('win.' + k, WIN[k].t) : WIN[k].t);
  // 【UI 适配层 Step 2｜表单写回走 FWUI.act】
  // 怎么考虑：调价滑块与创始人角色下拉原本直接赋值 S.price / S.staff[0].role；
  // 做了什么改变：改为派发 FWUI.act('win:set_price' / 'win:set_founder_role', ...)，由默认本地处理器或后续服务端接口承接；
  // 为什么：对齐服务端唯一权威写入路径，便于 Phase 3 直接转接 /api/sim/action。
  const pr = body.querySelector('#price'); if (pr) pr.oninput = () => FWUI.act('win:set_price', { value: +pr.value });
  const fr = body.querySelector('#frole'); if (fr) fr.onchange = () => FWUI.act('win:set_founder_role', { role: fr.value });
}
function render() { dirty = false; Object.keys(wins).forEach(renderWin); renderGoals(); refresh(); if (typeof FW_MODEL !== 'undefined') { FW_MODEL.applyLabels(); FW_MODEL.syncSurfaces(); } }
document.querySelectorAll('[data-w]').forEach(b => b.addEventListener('click', () => openWin(b.dataset.w, b.closest('#dock'))));
document.addEventListener('toggle', e => { const d = e.target; if (d.dataset && d.dataset.sec) { ui.closed[d.dataset.sec] = !d.open; saveUI(); } }, true);
const rePlaceWins = () => Object.values(wins).forEach(el => place(el, parseFloat(el.style.left), parseFloat(el.style.top)));
addEventListener('resize', rePlaceWins);
// Showing or hiding the server panel changes the space windows may occupy, but fires no resize event.
let panelShown = false;
new MutationObserver(() => { const now = freeW() < innerWidth; if (now !== panelShown) { panelShown = now; rePlaceWins(); } })
  .observe(document.body, { attributes: true, attributeFilter: ['class'] });

// window content helpers
const sec = (id, title, body) => `<details class="sec" data-sec="${id}" ${ui.closed[id] ? '' : 'open'}><summary>${title}</summary><div class="in">${body}</div></details>`;
const bar = (k, c) => `<div class="bar"><i data-bar="${k}" style="background:${c}"></i></div>`;
const kv = (l, k) => `<div class="kv"><span>${l}</span><b data-v="${k}"></b></div>`;
const kvs = (l, v) => `<div class="kv"><span>${l}</span><b>${v}</b></div>`;
const stars = n => `<span class="stars">${'★'.repeat(n)}<span style="opacity:.25">${'★'.repeat(5 - n)}</span></span>`;
function sparkline(arr, w = 300, h = 64) {
  if (arr.length < 2) return '<p class="note">The chart appears after day 2.</p>';
  const mx = Math.max(...arr, 1), base = h - 6;
  const P = arr.map((v, i) => [4 + i / (arr.length - 1) * (w - 8), base - v / mx * (h - 14)]);
  const pts = P.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' '), [ex, ey] = P[P.length - 1];
  return `<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" role="img" aria-label="MRR trend">
    <line x1="4" x2="${w - 4}" y1="${base}" y2="${base}" stroke="#d6deeb"/><line x1="4" x2="${w - 4}" y1="8" y2="8" stroke="#d6deeb" stroke-dasharray="3 4"/>
    <polygon points="4,${base} ${pts} ${ex.toFixed(1)},${base}" fill="#2f7de126"/>
    <polyline points="${pts}" fill="none" stroke="#2f7de1" stroke-width="2.2" stroke-linejoin="round"/><circle cx="${ex.toFixed(1)}" cy="${ey.toFixed(1)}" r="3.6" fill="#2f7de1"/></svg>
    ${kvs('Peak (dashed line)', money(mx))}`;
}

// 【UI 适配层 Step 2｜共享假设条组件（供 validate 与 pitch 复用，读 ViewModel 不碰 S）】
function renderAssumeItem(a, btn) {
  return `<div class="kr"><div class="krh"><span>${a.ic} ${a.name}</span><b>${a.loStr} – ${a.hiStr}</b><em class="src ${a.src}">${a.srcLabel}</em>${btn ? `<button class="rd" data-act="realdata" data-k="${a.key}" title="Add real-world data for ${a.name.toLowerCase()}">＋ real</button>` : ''}</div>
    <div class="rb" title="${esc(a.help)}"><i class="pr" style="${a.priorStyle}"></i><i class="kn ${a.src}" style="${a.knownStyle}"></i>${a.showPrice ? `<b class="gs" style="left:${a.priceLeftPct}%" title="Your price"></b>` : ''}</div>
</div>`;
}

// 【UI 适配层 Step 2｜10 个浮窗只读模型化】
// 怎么考虑：此前 rProduct..rPerson 直接在拼接 HTML 时读取 S.industry/S.cfg/S.price/S.hist/S.last/S.staff/S.candidates/S.office/S.style/S.idea/S.log；
// 做了什么改变：所有窗口函数统一从 FWUI.winModel(k) 获取只读视图模型 m 后再渲染 HTML（保留原数据字段注释对比）；
// 为什么：UI 模板不再感知 FW 全局对象 S 的内部结构，Phase 3 只需替换 FWUI provider 即可映射后端投影。
function rProduct() {
  const m = FWUI.winModel('product'); if (!m) return '';
  return `<div class="grid2"><div>Quality<b data-v="q"></b></div><div>Satisfaction<b data-v="sat"></b></div></div>`
    + sec('product:next', 'Next ' + m.prodName + ' · <span data-v="ver"></span>',
      `${kv('Build progress <small>(' + m.devRole + ')</small>', 'devp')}${bar('dev', '#4f8ef7')}${kv('Polish <small>(' + m.designRole + ')</small>', 'polp')}${bar('pol', '#e86a92')}
      <p class="note">Each ${m.prodName} raises quality. More polish before it ships means a bigger jump.${m.arcadeOn ? ' Tap 💡 bubbles for a boost.' : ''}</p>`)
    + sec('product:support', 'Customer support', `${kv('Support coverage', 'cov')}${bar('cov', '#a77bf0')}
      <p class="note">${m.supportRole} staff answer tickets. Low coverage lowers satisfaction and raises churn.</p>`);
}
function rMarket() {
  const m = FWUI.winModel('market'); if (!m) return '';
  return sec('market:price', 'Pricing', `<input type="range" id="price" min="${m.step}" max="${m.pmax}" step="${m.step}" value="${m.price}" aria-label="Price">
      ${kv('Price' + (m.vat ? ' (tax incl.)' : ''), 'price')}${kv('Fair price for your quality', 'fair')}${kv('Conversion rate', 'conv')}`)
    + sec('market:leads', 'Leads', `${kv('Leads per day', 'lpd')}${kv('Leads waiting', 'pipe')}${kv('Buzz (fades 12%/day)', 'buzz')}`)
    + sec('market:camp', 'Campaigns', m.campaignsHtml)
    + sec('market:cust', 'Customers', `${kv('Customers', 'cust')}${kv('Share of your market', 'satm')}${m.last ? kvs('Won yesterday (self-serve)', m.last.won) + kvs('Lost yesterday (churn)', m.last.churned) : ''}`);
}
function rFinance() {
  const m = FWUI.winModel('finance'); if (!m) return '';
  return `<div class="grid2"><div>Valuation<b data-v="val"></b></div><div>Your stake (<span data-v="eq"></span>)<b data-v="mine"></b></div></div>`
    + sec('fin:mrr', `MRR · last ${m.histLen} days`, sparkline(m.hist))
    + sec('fin:day', 'Yesterday', m.last ? `${kv('Revenue' + (m.vat ? ' (net of sales tax)' : ''), 'lrev')}${m.cogs ? kv('Cost of goods', 'lcogs') : ''}${kv('Payroll' + (m.payrollTax ? ' + employer taxes' : ''), 'lsal')}${kv('Rent', 'lrent')}${m.last.mkt ? kv('Marketing campaigns', 'lmkt') : ''}${m.last.loan ? kv('Loan payment', 'lloan') : ''}${m.last.tax ? kv('Income tax', 'ltax') : ''}${kv('Net', 'lnet')}${kv('Profitable days (last 7)', 'pdays')}` : '<p class="note">The first close is at 6:00 PM.</p>')
    + (m.loansEnabled ? sec('fin:bank', 'Bank', m.loan ? `${kv('Loan balance', 'loanbal')}${kvs('Daily payment', money(m.loan.daily))}${kvs('Interest rate', pct(m.loan.rate) + ' APR')}`
      : `<button class="btn sec wide" data-act="loan">🏦 Borrow <span data-v="loanmax"></span> · ${m.loanAprPct} APR · 12 months</button>`) : '')
    + `<p class="note">Goal: ${m.goalMoney} valuation. ${m.presetLabel} · ${m.countryName} · score ×${m.mult}.</p>`;
}
// What each person is assigned to (their job), next to what they happen to be doing right now.
function jobOf(e) {
  const next = I().ver(S.version + 1), pc = Math.round(clamp(S.devProg / verCost(), 0, 1) * 100);
  switch (e.role) {
    case 'dev': return `building ${next} (${pc}%)`;
    case 'design': return `polishing ${next}`;
    case 'mkt': return `creating buzz (${Math.round(S.buzz)})`;
    case 'sales': return `selling to ${Math.round(S.pipeline)} waiting leads`;
    case 'support': return `looking after ${S.customers.toLocaleString('en-US')} customers`;
  }
  return '';
}
function rTeam() {
  const m = FWUI.winModel('team'); if (!m) return '';
  return sec('team:list', `Team · <span data-v="desks"></span> desks`, m.staff.map(e => `<button class="row ${e.id === m.selectedId ? 'sel' : ''}" data-act="sel" data-id="${e.id}">
      <div class="dot" style="background:${e.roleColor}">${e.roleEmoji}</div>
      <div class="grow"><b>${esc(e.name)}</b> ${e.founder ? '⭐' : stars(e.skill)}<small class="job"><span class="rl" style="color:${e.roleColor}">${e.roleName}</span> · <span data-v="j_${e.id}"></span></small><small data-v="s_${e.id}"></small>
      <div class="mini">${bar('e_' + e.id, '#f2c94c')}${bar('m_' + e.id, '#3fbf8a')}</div></div></button>`).join('')
    + `${kv('Payroll', 'payroll')}<p class="note">Bars: <span style="color:#c99a10">energy</span> and <span style="color:var(--good)">morale</span>.${m.quitting ? ' People with very low morale quit.' : ''}</p>`)
    + teamSections()
    + sec('team:roles', 'What each role does', `<p class="note">
      ${ROLES.dev.e} <b>${m.devRole}</b>: builds the next ${m.prodName} (raises quality).<br>
      ${ROLES.design.e} <b>${m.designRole}</b>: polishes the next ${m.prodName}, so the quality jump is bigger.<br>
      ${ROLES.mkt.e} <b>${m.mktRole}</b>: creates buzz, which brings more leads every day.<br>
      ${ROLES.sales.e} <b>${m.salesRole}</b>: turns leads into customers.<br>
      ${ROLES.support.e} <b>${m.supportRole}</b>: keeps customers happy (less churn).</p>`)
    + `<button class="btn sec wide" data-w2="hire">🧑‍💼 Open hiring</button>`;
}
function rHire() {
  const m = FWUI.winModel('hire'); if (!m) return '';
  return sec('hire:cands', 'Candidates', (m.full ? `<p class="note">No free desk. ${m.deskCount < m.deskCap ? 'Buy one in 🏢 Office and place it with 🔨 Build.' : 'This office is full. Move to a bigger one.'}</p><button class="btn go wide" data-w2="build" style="margin-bottom:8px">🏢 Open Office</button>` : '')
    + m.candidates.map(c => `<div class="cand"><div class="dot" style="background:${c.roleColor}">${c.roleEmoji}</div>
      <div style="flex:1;min-width:0"><b>${esc(c.name)}</b> ${stars(c.skill)}<small class="note" style="display:block;margin:0">${c.roleName} · ${money(c.salary)}/mo</small></div>
      <button class="btn" data-act="hire" data-id="${c.id}" ${m.full ? 'disabled data-lock="1"' : ''}>Hire</button></div>`).join('')
    + `<button class="btn sec wide" data-act="cands" data-cost="${m.rerollCost}">🔎 Find other candidates (${money(m.rerollCost)})</button>`)
    + `<p class="note">New candidates arrive every 2 days. Desks used: <b data-v="desks"></b>.</p>`;
}
function rOffice() {
  const m = FWUI.winModel('build'); if (!m) return '';
  const O = m.currentOffice, N = m.nextOffice;
  let h = `<button class="btn ${m.buildOn ? '' : 'go'} wide" style="margin-top:0" data-act="buildmode">${m.buildOn ? '✔ Done arranging' : '🔨 Arrange furniture (build mode)'}</button>`;
  h += sec('build:space', `${O.ic} ${O.n}`, `${kvs('Size', `${O.w} × ${O.d} tiles`)}${kvs('Rent', money(O.rent) + '/mo')}${kv('Desks (people / desks / max)', 'deskfull')}${kv('Morale from furniture', 'decor')}<p class="note">Break furniture helps everyone. Work and decor items only boost the desks near them, so place them close to people.</p>`);
  if (N) {
    h += sec('build:next', `Next: ${N.ic} ${N.n}`, `<p class="note" style="margin-top:0">${N.w} × ${N.d} tiles · up to ${N.desks} desks · rent ${money(N.rent)}/mo</p>
      <div class="reqs">${N.reqs.map(r => `<div class="req" data-req="${r.k}" data-n="${r.n}">${r.label}<b data-v="rq_${r.k}"></b></div>`).join('')}
      <div class="req" data-req="cash" data-n="${N.moveCost}">Moving cost (fit-out + 2-month deposit)<b>${money(N.moveCost)}</b></div></div>
      <button class="btn go wide" data-act="move" data-move="1">🚚 Move to the ${N.n}</button>`);
  } else h += '<p class="note">🦄 You are in the biggest office in town.</p>';
  h += sec('build:buy', 'Buy furniture', Object.entries(m.cats).map(([cat, list]) => `<div class="cat">${cat}</div>` + list.map(c => `<div class="item"><span class="ic">${c.ic}</span><div style="flex:1;min-width:0"><b>${c.n}</b><small>${c.lock ? (c.fl ? '🔒 ' + c.featWhy : '🔒 Needs the ' + c.needOfficeName) : c.capped ? 'Desk limit for this office reached' : esc(c.desc)}${c.count ? ` · you have ${c.count}` : ''}</small></div>
      <button class="btn" data-act="buy" data-k="${c.k}" data-cost="${c.cost}" ${c.lock || c.capped ? 'disabled data-lock="1"' : ''}>${money(c.cost)}</button></div>`).join('')).join(''));
  h += sec('build:style', 'Floor & walls', `<div class="cat" style="margin-top:0">Floor · ${money(m.styleCost)}</div><div class="sw">${Object.entries(FLOORS).map(([k, f]) => `<button class="swb ${m.style.floor === k ? 'on' : ''}" data-act="floor" data-k="${k}" data-cost="${m.styleCost}" title="${f.n}" aria-label="${f.n}" style="background:${f.c}"></button>`).join('')}</div>
    <div class="cat">Walls · ${money(m.styleCost)}</div><div class="sw">${WALLS.map(c => `<button class="swb ${m.style.wall === c ? 'on' : ''}" data-act="wall" data-k="${c}" data-cost="${m.styleCost}" aria-label="Wall color ${c}" style="background:${c}"></button>`).join('')}</div>
    <div class="cat">Desks · ${money(m.styleCost)}</div><div class="lk-opts">${Object.entries(DESK_FIN).map(([k, d]) => `<button class="chip ${m.style.desk === k ? 'on' : ''}" data-act="deskfin" data-k="${k}" data-cost="${m.styleCost}"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;margin-right:5px;background:${d.c[0]}"></span>${d.n}</button>`).join('')}</div>
    <div class="cat">Company sign · ${money(m.styleCost)}</div><div class="sw">${SIGN_COLORS.map(c => `<button class="swb ${m.style.sign === c ? 'on' : ''}" data-act="sign" data-k="${c}" data-cost="${m.styleCost}" aria-label="Sign color ${c}" style="background:${c}"></button>`).join('')}<button class="swb ${m.style.sign === 'none' ? 'on' : ''}" data-act="sign" data-k="none" data-cost="${m.styleCost}" aria-label="No sign" title="No sign" style="background:repeating-linear-gradient(45deg,#fff 0 4px,#e3e6ec 4px 8px)"></button></div>`);
  return h;
}
function cfgSummary(c) {
  const ct = COUNTRIES[c.country];
  return [kvs('Cost profile', ct.n), kvs('Starting capital', money(c.cash)),
    kvs('Sales tax / VAT', c.vat ? pct(ct.vat) : 'off'), kvs('Employer payroll taxes', c.payroll ? pct(ct.pay) : 'off'), kvs('Income tax', c.incTax ? pct(ct.inc) : 'off'),
    kvs('Market (leads / conversion / churn / size)', `×${c.lead} / ×${c.conv} / ×${c.churn} / ×${c.market}`),
    kvs('Random events', `${c.events} · ${pct(c.bad)} bad`), kvs('Bankruptcy grace', c.grace + ' days'), kvs('Bank loans', c.loans ? 'yes' : 'no')].join('');
}
function rPitch() {
  const m = FWUI.winModel('pitch'); if (!m) return '';
  return `<div class="pitch">
    <h4>${esc(m.name)}</h4><div class="tag">${esc(m.industryName)} · day ${m.day}</div>
    <p><i>"${esc(m.pitch || 'No pitch yet')}"</i></p>
    <div class="lbl">Problem</div><p>${esc(m.problem || '—')}</p>
    <div class="lbl">Target customer</div><p>${esc(m.customer || '—')}</p></div>`
    + (m.hasIdea ? sec('memo:assume', m.isFounderProfile ? 'Key assumptions' : 'What you guessed vs. what you know', `<p class="note" style="margin-top:0">${m.isFounderProfile ? 'Add what you measured in real life: the simulation will follow it.' : 'Run tests in 🔬 Validate to replace guesses with knowledge.'}</p>` + m.assumptions.map(a => renderAssumeItem(a, true)).join(''))
      + sec('memo:stress', 'Stress test', m.stressHtml)
      + sec('memo:dec', 'Your decisions', m.decisions.map(([a, b]) => kvs(a, b)).join(''))
      + (m.lessons.length ? sec('memo:lessons', 'Lessons', m.lessons.map(l => `<p class="note"><b>${l.title}</b>: ${l.body}</p>`).join('')) : '')
      + (m.evidence.length ? sec('memo:ev', 'Evidence', m.evidence.map(e => `<p class="note"><b>D${e.d} ${e.kind === 'real' ? '📏' : '🔬'} ${esc(e.t)}</b><br>${esc(e.lines.join(' · '))}</p>`).join('')) : '')
      + `<div class="acts"><button class="btn" data-act="copymemo">📋 Copy ${m.isFounderProfile ? 'memo' : 'report'}</button><button class="btn sec" data-act="printmemo">🖨️ Print / PDF</button><button class="btn sec" data-act="deck">🎤 Pitch deck</button></div>` : '')
    + sec('pitch:metrics', 'Simulated metrics', `${kv('MRR', 'mrr')}${kv('7-day growth', 'g7')}${kv('Customers', 'cust')}${kv('Satisfaction', 'sat')}${kv('Team', 'team')}${kv('Capital raised', 'raised')}${kv('Valuation', 'val')}${kv('Leaderboard score', 'score')}`)
    + sec('pitch:rules', 'Simulation settings', cfgSummary(m.cfg))
    + sec('pitch:real', 'Take it to real life', `<label class="chk"><input type="checkbox" id="realchk" data-act="real" ${m.realInterest ? 'checked' : ''}> <span>I'm interested in building this for real</span></label>
      <p class="note">${m.isFounderPreset ? 'This project uses real-world costs (Founder mode) and will be eligible for the online investor portal when it launches.' : 'Only projects played in 🚀 Founder mode will be eligible for the investor portal, because they use real-world costs.'}
      For now everything is saved in this browser. Simulated metrics are <b>not</b> real results and are not an investment offer.</p>
      <button class="btn sec wide" data-act="copy">📋 Copy pitch as text</button>`);
}
function rLog() {
  const m = FWUI.winModel('log'); if (!m) return '';
  return '<div class="log">' + m.entries.map(l => `<p><span class="t">D${l.d} ${l.t}</span>${l.html}</p>`).join('') + '</div>';
}
function personDesk(deskBonus) {
  if (!deskBonus) return '<p class="note">No desk yet.</p>';
  return `${kvs('Productivity bonus', '+' + Math.round(deskBonus.eff * 100) + '%')}${kvs('Morale bonus', (deskBonus.mor >= 0 ? '+' : '') + deskBonus.mor)}${kvs('Nearby items', deskBonus.nearby || 'none')}${deskBonus.priv ? `<p class="note" style="color:var(--good)">🚪 <b>Private office</b>: extra focus and morale${deskBonus.isKeyPerson ? ' (key people love it)' : ''}.</p>` : ''}<p class="note">Put copiers, whiteboards and plants close to this desk with 🔨 Build.</p>`;
}
// 今日小记：从状态与日程拼一句这个人今天的注脚（叙事层，只读）
function personNote(p) {
  const a = actors.find(x => x.emp.id === p.id);
  if (p.founder && typeof founderBusy === 'function' && founderBusy()) return S.busy ? S.busy.label : '🔬 Out of the office';
  if (!a) return '';
  if (a.task === 'out') return '🔬 Out running a test for the company';
  if (p.morale < 25) return '😟 Feeling low — a break or a raise would help';
  if (p.energy < 25) return '🥱 Running on fumes — needs a break soon';
  if ((p.mtgMin || 0) > 90) return '🗓️ Spent most of the day in meetings';
  if (p.focus === S.day) return '⚡ Fired up after today\'s stand-up';
  if (a.task === 'meet' && a.state === 'idle') return '🗓️ In a meeting right now';
  if (a.task === 'break') return '☕ Taking a breather';
  return ['🎶 In the zone', '⌨️ Head down, shipping', '🙂 Good, steady day'][(p.id + S.day) % 3];
}
function rPerson() {
  const m = FWUI.winModel('person'), p = m && m.person;
  if (!p) return '<p class="note">Click someone in the office to see how they are doing.</p>';
  return `<div class="person"><div class="dot" style="background:${p.roleColor}">${p.roleEmoji}</div>
      <div style="min-width:0"><b style="font-size:15px">${esc(p.name)}</b> ${p.founder ? '⭐ Founder' : stars(p.skill)}<div class="note" style="margin:0" data-v="s_${p.id}"></div></div></div>`
    + sec('person:info', 'Job', p.founder ? `<label class="note" for="frole">Founder's role</label><select id="frole">${p.rolesList.map(r => `<option value="${r.key}" ${r.key === p.role ? 'selected' : ''}>${r.icon} ${r.label}</option>`).join('')}</select>`
      : kvs('Role', p.roleEmoji + ' ' + p.roleName) + kvs('Salary', money(p.salary) + '/mo'))
    + sec('person:desk', 'Workspace', personDesk(p.deskBonus))
    + sec('person:mood', 'Mood', `${kv('Energy', 'E_' + p.id)}${bar('e_' + p.id, '#f2c94c')}${kv('Morale', 'M_' + p.id)}${bar('m_' + p.id, '#3fbf8a')}<p class="note" style="margin:2px 0 0">${esc(personNote(p))}</p>`)
    + `<div class="acts"><button class="btn sec" data-act="locate" data-id="${p.id}">📍 Find</button><button class="btn sec" data-act="follow" data-id="${p.id}">👀 Follow</button><button class="btn sec" data-act="look" data-id="${p.id}">✏️ Look</button><button class="btn sec" data-act="desk" data-id="${p.id}">🪑 Desk</button>${p.founder ? '' : `<button class="btn sec" data-act="raise" data-id="${p.id}">💸 Raise +10%</button><button class="btn red" data-act="fire" data-id="${p.id}">Let go</button>`}</div>`;
}

function vals() {
  const v = valuation(), dc = verCost(), V = {
    day: weekday() + ' · Day ' + S.day, clock: hhmm(), cash: money(S.cash), mrr: money(mrr()), cust: S.customers.toLocaleString('en-US'),
    val: money(v), eq: S.equity.toFixed(1) + '%', mine: money(v * S.equity / 100), q: Math.round(S.quality) + '/100', sat: pct(S.sat),
    ver: I().ver(S.version), devp: `${Math.floor(S.devProg)}/${Math.ceil(dc)}`, polp: pct(S.polish / dc), cov: pct(S.coverage),
    price: money(S.price) + I().unit, fair: fairTxt(), conv: (conv() * 100).toFixed(1) + '%', satm: pct(Math.min(1, S.customers / marketSize())),
    lpd: leadsPerDay().toFixed(1), pipe: Math.floor(S.pipeline), buzz: Math.round(S.buzz),
    desks: `${S.staff.length}/${deskCount()}`, deskfull: `${S.staff.length} / ${deskCount()} / ${deskCap()}`, decor: `+${decorMorale()} everywhere · ${Math.round(officeMood())} avg target`,
    payroll: money(payroll()) + '/mo', pdays: profitDays() + '/7',
    team: S.staff.length + (S.staff.length === 1 ? ' person' : ' people'), raised: money(S.raised), score: score(S) + ' pts',
    loanmax: money(loanMax()), loanbal: S.loan ? money(S.loan.bal) : '',
  };
  Object.keys(REQ).forEach(k => V['rq_' + k] = REQ[k].now());
  const hl = S.hist.length;
  V.g7 = hl >= 8 && S.hist[hl - 8] > 0 ? pct(S.hist[hl - 1] / S.hist[hl - 8] - 1) : '—';
  if (S.last) Object.assign(V, { lrev: money(S.last.rev), lcogs: money(-S.last.cogs), lsal: money(-S.last.sal), lrent: money(-S.last.rent), lmkt: money(-(S.last.mkt || 0)), lloan: money(-S.last.loan), ltax: money(-S.last.tax), lnet: money(S.last.net) });
  const B = { dev: S.devProg / dc * 100, pol: S.polish / dc * 100, cov: S.coverage * 100, goal: v / GOAL * 100 };
  for (const a of actors) { const e = a.emp; V['j_' + e.id] = jobOf(e); V['s_' + e.id] = a.status(); V['E_' + e.id] = Math.round(e.energy); V['M_' + e.id] = Math.round(e.morale); B['e_' + e.id] = e.energy; B['m_' + e.id] = e.morale; }
  S.quests.forEach((q, i) => {
    const cur = QUESTS[q.id].cur(q), f = q.fmt === 'money' ? money : q.fmt === 'pct' ? (n => n + '%') : (n => Math.round(n).toLocaleString('en-US'));
    V['qv' + i] = `${f(Math.min(cur, q.target))} / ${f(q.target)}`; B['q' + i] = cur / q.target * 100;
  });
  if (S.challenge) { const c = S.challenge, cur = CHALLENGE_CUR[c.k](c); V.chV = c.k === 'press' ? `quality ${cur}/${c.target}` : `${Math.max(0, cur)}/${c.target}`; V.chT = timeLeft(c); B.chB = c.k === 'press' ? cur / c.target * 100 : cur / c.target * 100; }
  return [V, B];
}
// =====================================================================
// MONEY FLOW: what comes in and what goes out per day right now, like a city-builder budget panel.
// =====================================================================
function flows() {
  const c = CFG(), inc = [], out = [];
  const rev = mrr() / 30 * netFactor();
  inc.push({ l: 'Sales (MRR ÷ 30)', v: rev });
  if (c.vat && rev > 0) inc.push({ l: 'Sales tax collected for the government', v: 0, note: money(mrr() / 30 - rev) });
  const cogs = c.cogs ? rev * tv('cogs', I().cogs) : 0;
  if (cogs > 0) out.push({ id: 'cogs', l: 'Cost of goods', v: cogs });
  const pf = c.payroll ? 1 + CTRY().pay : 1, roles = {};
  S.staff.forEach(e => { const k = e.founder ? '_f' : e.role; (roles[k] ||= { n: 0, v: 0 }); roles[k].n++; roles[k].v += e.salary * pf / 30; });
  out.push({ id: 'pay', l: 'Payroll', v: payroll() / 30, sub: Object.entries(roles).sort((a, b) => b[1].v - a[1].v).map(([k, r]) => ({ l: k === '_f' ? 'Founder (you)' : roleName(k), n: r.n, v: r.v })) });
  out.push({ id: 'rent', l: 'Rent', v: rentNow() / 30, note: OFFICES[S.office].n });
  const mkd = mkActive().filter(c => MKCH[c.ch].daily).reduce((t, c) => t + mkDay(c).spend, 0);
  if (mkd > 0) out.push({ id: 'mkt', l: 'Marketing campaigns', v: mkd });
  if (S.loan) out.push({ id: 'loan', l: 'Loan payment', v: Math.min(S.loan.daily, S.loan.bal) });
  if (c.incTax) { const pre = rev - cogs - payroll() / 30 - rentNow() / 30; if (pre > 0) out.push({ id: 'tax', l: 'Income tax (estimate)', v: pre * CTRY().inc }); }
  const tin = inc.reduce((s, x) => s + x.v, 0), tout = out.reduce((s, x) => s + x.v, 0);
  return { inc, out, tin, tout, net: tin - tout, big: out.slice().sort((a, b) => b.v - a.v)[0] };
}
ui.closed['flow:pay'] ??= true;
function rFlow() {
  const vm = FWUI.winModel('flow'), f = vm ? vm.flow : flows(), mo = v => `<small class="note">${money(v * 30)}/mo</small>`;
  const line = (x, sign) => `<div class="kv"><span>${x.l}${x.note ? ` <small class="note">${esc(x.note)}</small>` : ''}</span><b class="${sign > 0 ? 'fin' : 'fout'}">${x.v ? (sign > 0 ? '+' : '−') + money(x.v) : ''} ${x.v ? mo(x.v) : ''}</b></div>`;
  const outs = f.out.map(x => x.sub
    ? sec('flow:' + x.id, `${x.l} <b class="fout">−${money(x.v)}</b>`, x.sub.filter(r => r.v > 0).map(r => `<div class="kv"><span>${esc(r.l)} ×${r.n}</span><b class="fout">−${money(r.v)} ${mo(r.v)}</b></div>`).join(''))
    : line(x, -1)).join('');
  const w = f.tin + f.tout > 0 ? f.tin / (f.tin + f.tout) * 100 : 50;
  return `<div class="grid2"><div>Income per day<b class="fin">+${money(f.tin)}</b></div><div>Expenses per day<b class="fout">−${money(f.tout)}</b></div></div>
    <div class="flowbar" title="Income vs expenses"><i style="width:${w}%"></i></div>
    ${sec('flow:in', 'Income', f.inc.map(x => line(x, 1)).join(''))}
    ${sec('flow:out', 'Expenses', outs)}
    <div class="kv flownet"><span>Net per day</span><b class="${f.net >= 0 ? 'fin' : 'fout'}">${f.net >= 0 ? '+' : '−'}${money(Math.abs(f.net))}</b></div>
    ${f.big ? `<p class="note">Biggest expense: ${f.big.l} (${Math.round(f.big.v / Math.max(1, f.tout) * 100)}% of costs).</p>` : ''}
    <p class="note">A live estimate with today's price, team and office. One-off spending (campaigns, tests, furniture, moving) is not included and does not count against a profitable day.</p>`;
}
WIN.flow = { ic: '💸', t: 'Money flow', w: 330, r: rFlow };
let flowSig = '';
function flowTick(hudView) {   // keep the chip under Cash and the open panel up to date
  // 【UI 适配层 Step 1｜现金流芯片解耦】
  // 怎么考虑：顶栏现金下方 #flowChip 原本直接调用 flows() 并读 S.staff.length；
  // 做了什么改变：优先复用 FWUI.hud() 传入的 hudView（含 flow 与 staffCount），避免直接访问 S；
  // 为什么：在 Phase 3 可直接映射后端估算现金流与经营净额。
  const hv = hudView || (typeof FWUI !== 'undefined' ? FWUI.hud() : null);
  const f = hv ? hv.flow : flows(), a = document.getElementById('flowIn'), b = document.getElementById('flowOut');
  const staffN = hv ? hv.staffCount : S.staff.length;
  const hasFlow = hv ? hv.hasFlowWin : !!wins.flow;
  if (a && f) { a.textContent = '+' + money(f.tin); b.textContent = '−' + money(f.tout); a.parentNode.classList.toggle('neg', f.net < 0); }
  // 现金告急提示：净流出且撑不过 30 天 → 琥珀呼吸边框；现金为负 → 红色急促脉冲（纯表现）
  const cashStat = a && a.closest ? a.closest('.stat') : null;
  if (cashStat) {
    const cashNum = hv ? hv.cash : S.cash;
    const warn = f && f.net < 0 && cashNum > 0 && cashNum / -f.net < 30;
    cashStat.classList.toggle('runlow', warn);
    cashStat.classList.toggle('debt', cashNum < 0);
  }
  if (hasFlow && f) { const sig = [f.tin, f.tout, ...f.out.map(x => x.v)].map(v => money(v)).join() + staffN; if (sig !== flowSig) { flowSig = sig; renderWin('flow'); } }
}
document.getElementById('flowChip').addEventListener('click', e => { e.stopPropagation(); openWin('flow'); });

// =====================================================================
// GOAL TIPS: click a goal to see how to get there, based on the company's own numbers.
// =====================================================================
let tipQ = null;
const tipBtn = (w, t) => `<button class="btn sec" data-w2="${w}">${t}</button>`;
const QTIPS = {
  streak: () => {
    const f = flows(), fair = fairPrice(), out = [];
    out.push(f.net >= 0
      ? `Right now you bring in +${money(f.tin)} and spend −${money(f.tout)} a day: that is already profitable. Avoid new fixed costs (hires, a bigger office) for three days and the streak comes by itself.`
      : `Right now you bring in +${money(f.tin)} and spend −${money(f.tout)} a day. You need about +${money(-f.net)} more per day, or the same amount less in costs.`);
    if (S.price < fair * .9) out.push(`Your price (${money(S.price)}) is below the fair price for your quality (about ${money(fair)}). Raising it brings more money from the same customers.`);
    if (f.big) out.push(`Your biggest cost is ${f.big.l.toLowerCase()} (−${money(f.big.v)} a day). Don't add to it until revenue catches up.`);
    out.push('Campaigns, tests and furniture are paid once and do not break the streak. Only the 6 PM close counts.');
    return [out, tipBtn('flow', '💸 See the money flow')];
  },
  cust: () => [[`Leads come from buzz (${Math.round(S.buzz)} now). A paid campaign gives buzz right away.`, 'Sales people turn waiting leads into customers; without them only a few buy on their own.', `A price close to the fair price (about ${money(fairPrice())}) converts more leads.`], tipBtn('market', '📣 Open Market')],
  mrr: () => [['MRR = customers × price. You can grow it with more customers or with a higher price.', `Your price is ${money(S.price)} and the fair price for your quality is about ${money(fairPrice())}.`, 'Keeping customers matters too: good quality and support lower churn.'], tipBtn('market', '📣 Open Market')],
  ship: () => [['The blue bar in Product is the next release. Building roles fill it; more of them fill it faster.', 'Designers polish the release so quality jumps more when it ships.'], tipBtn('product', '🛠️ Open Product')],
  quality: () => [['Quality goes up with every release, so keep shipping.', 'Designers make each jump bigger. Whiteboards and planning meetings improve problem solving, which also helps.'], tipBtn('product', '🛠️ Open Product')],
  team: () => [['Everyone needs a desk: buy one in Office, then hire in Hiring.', 'Salaries are paid every day. Check the money flow before you hire.'], tipBtn('hire', '🧑‍💼 Open Hiring')],
  role: q => [[`Open Hiring and pick a ${roleName(q.k)} candidate. New candidates arrive every 2 days.`, 'More stars means more work done, and a higher salary.'], tipBtn('hire', '🧑‍💼 Open Hiring')],
  morale: () => [['Coffee machines, sofas and plants near desks lift morale.', "Long meetings drain people: keep stand-ups short. A raise helps someone who's struggling."], tipBtn('build', '🏢 Open Office')],
  sat: () => [[`Satisfaction comes from product quality and support. Support coverage now: ${Math.round(S.coverage * 100)}%.`, 'Hire support people so customers get answers, and keep shipping releases.'], tipBtn('hire', '🧑‍💼 Open Hiring')],
  furn: () => [['Buy it in the Office catalog, then place it with 🔨 Build. Work and decor items only help the desks inside their circle.'], tipBtn('build', '🏢 Open Office')],
  campaign: () => [[`A paid campaign costs ${money(campaignCost())} and gives buzz right away. Buzz brings leads every day.`], tipBtn('market', '📣 Open Market')],
  priv: () => [['Open 🔨 Build, surround a desk with walls and add a door. Glass walls count too.'], tipBtn('build', '🏢 Open Office')],
  move: () => [['The Office window lists what the next office needs (team, MRR, profit…) and the moving cost.'], tipBtn('build', '🏢 Open Office')],
};
function goalTipHTML(q) {
  const t = QTIPS[q.id]; if (!t) return '';
  const [lines, btn] = t(q);
  return `<div class="qtip">${lines.map(l => `<p>💡 ${l}</p>`).join('')}${btn || ''}</div>`;
}
goalsBox.addEventListener('click', e => {
  const w = e.target.closest('[data-w2]'); if (w) { openWin(w.dataset.w2); return; }
  if (e.target.closest('[data-claim]') || e.target.closest('.qtip')) return;
  const q = e.target.closest('.quest[data-q]'); if (!q) return;
  // 【UI 适配层 Step 2】原直接操作 S.quests / tipQ，现统一派发 FWUI.act
  FWUI.act('goals:toggle_tip', { index: +q.dataset.q });
});
function refresh() {
  // 【UI 适配层 Step 1｜#tb 顶栏与 #dock 红点解耦】
  // 怎么考虑：原 refresh() 一边刷新 DOM（#tb 指标、[data-v]/[data-bar]、#dock 红点），一边多处直接读取 S.cash / S.last / S.quests / S.staff / S.price；
  // 做了什么改变：把只读数据读取全部切到 FWUI.hud() 与 FWUI.dock()，只保留尚未迁移的周期检查（checkChallenge / checkUnlocks / mentorUpdate）；
  // 为什么：让 #tb 与 #dock 面板不再直接依赖 FW 全局账本字段，方便后续平滑替换成服务端状态投影。
  const hud = typeof FWUI !== 'undefined' ? FWUI.hud() : null;
  if (!hud) return;
  const V = hud.vals, B = hud.bars;
  document.querySelectorAll('[data-v]').forEach(el => {
    const v = V[el.dataset.v]; if (v === undefined || el.dataset.raw === String(v)) return;
    // 顶栏关键数字变动时给一个涨绿/跌红的缩放脉冲（纯 CSS 动画，不占渲染预算）
    if (['cash', 'mrr', 'cust', 'val'].includes(el.dataset.v) && el.dataset.raw !== undefined) {
      const num = s => { s = String(s); return parseFloat(s.replace(/[^\d.]/g, '')) * (s.includes('−') ? -1 : 1) || 0; };
      const up = num(v) >= num(el.dataset.raw), cls = up ? 'tick-up' : 'tick-down';
      el.classList.remove('tick-up', 'tick-down'); void el.offsetWidth; el.classList.add(cls);
      setTimeout(() => el.classList.remove('tick-up', 'tick-down'), 850);
    }
    el.dataset.raw = String(v); el.textContent = v;
  });
  document.querySelectorAll('[data-bar]').forEach(el => el.style.width = clamp(B[el.dataset.bar] || 0, 0, 100) + '%');
  document.querySelectorAll('[data-cost]').forEach(el => { if (!el.dataset.lock) el.disabled = hud.cash < +el.dataset.cost; });
  document.querySelectorAll('[data-v=lnet]').forEach(el => el.style.color = hud.lastNet >= 0 ? 'var(--good)' : 'var(--bad)');
  // HUD 单元可被部署方隐藏（ui.hide），这里必须有存在性守卫——否则隐藏一项就把整个刷新打断。
  const cashCell = document.querySelector('#tb [data-v=cash]');
  if (cashCell) cashCell.style.color = hud.cash < 0 ? 'var(--bad)' : '';
  flowTick(hud);
  document.querySelectorAll('[data-req]').forEach(el => { const k = el.dataset.req, n = +el.dataset.n; el.classList.toggle('ok', hud.checkReq(k, n)); });
  document.querySelectorAll('[data-move]').forEach(el => el.disabled = !hud.nextMoveOk);
  hud.quests.forEach(q => {
    const b = goalsBox.querySelector(`[data-claim="${q.index}"]`);
    if (b && b.hidden === q.done) { b.hidden = !q.done; b.closest('.quest').classList.toggle('done', q.done); }
  });
  checkChallenge(false);
  // dock badges: a gentle nudge toward what needs attention
  const dockView = typeof FWUI !== 'undefined' ? FWUI.dock() : null;
  const badges = dockView ? dockView.badges : {};
  const badge = (k, on) => { const b = document.querySelector(`[data-badge=${k}]`); if (b && b.hidden === !!on) b.hidden = !on; };
  ['finance', 'market', 'team', 'hire', 'build'].forEach(k => badge(k, badges[k]));
  checkUnlocks(); syncFeats();
  mentorUpdate();
}
winLayer.addEventListener('click', e => {
  const w2 = e.target.closest('[data-w2]'); if (w2) return openWin(w2.dataset.w2);
  const el = e.target.closest('[data-act]'); if (!el || el.disabled) return;
  // 【UI 适配层 Step 2｜浮窗按钮统一动作分发】
  // 怎么考虑：原 switch-case 在界面监听里直接写 S.cash / S.staff / S.loan / S.style 并混合调用 save()；
  // 做了什么改变：统一封装参数并交给 FWUI.act('win:' + el.dataset.act, ...)，保持原 save()/弹窗语义完全不变；
  // 为什么：UI 点击层只负责采集用户意图，不直接更改账本，Phase 3 可无缝替换为幂等 /api/sim/action 请求。
  FWUI.act('win:' + el.dataset.act, {
    id: +el.dataset.id,
    rawId: el.dataset.id,
    key: el.dataset.k,
    mid: el.dataset.mid,
    mo: el.dataset.mo,
    checked: el.checked,
    el,
  });
});
function selectPerson(id) { selectedId = id; openWin('person'); dirty = true; }
function copyPitch() {
  const [V] = vals(), c = S.cfg;
  const txt = `${S.name} (${I().n})\n"${S.pitch}"\nProblem: ${S.problem}\nTarget customer: ${S.customer}\n\nSimulated in Still in Business (${PRESET_LABEL[S.preset]}, ${COUNTRIES[c.country].n}, day ${S.day}):\n- MRR: ${V.mrr}\n- Customers: ${V.cust}\n- 7-day growth: ${V.g7}\n- Satisfaction: ${V.sat}\n- Team: ${V.team}\n- Simulated valuation: ${V.val}\n\n(Simulation: these are not real results.)`;
  try { navigator.clipboard.writeText(trMD(txt)).then(() => toast('📋 Pitch copied'), () => toast('Could not copy. Your browser blocked the clipboard.', 'bad')); }
  catch { toast('Could not copy. Your browser blocked the clipboard.', 'bad'); }
}

// ---------- top bar: speed, dropdown menus, info views ----------
function togglePause() { paused = !paused; syncPause(); }
function syncPause() { const b = document.getElementById('pause'); if (!b) return; b.textContent = paused ? '▶︎' : '⏸'; b.classList.toggle('on', paused); b.title = paused ? 'Resume (Space)' : 'Pause (Space)';
  document.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', !paused && +x.dataset.s === speed));
  document.body.classList.toggle('paused', paused);
}
const pauseButton = document.getElementById('pause');
if (pauseButton) pauseButton.onclick = togglePause;
document.getElementById('skipw').onclick = () => {
  if (!S || build.on || S.over || !document.getElementById('modal').hidden) return;
  const end = S.day + 7; let n = 0;
  while (S.day < end && !modalQ.length && !S.over && n++ < 60000) simStep(.25);
  paused = false; syncPause(); dirty = true; render();
  toast(S.day >= end ? '⏭ A week went by' : '⏭ Stopped early: something needs your attention', S.day >= end ? '' : 'bad');
};
document.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { speed = +b.dataset.s; paused = false; syncPause(); document.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); });
function closeMenus() { document.querySelectorAll('.dd .menu').forEach(m => m.hidden = true); }
document.querySelectorAll('.dd').forEach(dd => dd.querySelector('.ddb').addEventListener('click', e => {
  e.stopPropagation(); const m = dd.querySelector('.menu'), was = !m.hidden; closeMenus(); m.hidden = was; syncMenus();
}));
addEventListener('pointerdown', e => { if (!e.target.closest('.dd')) closeMenus(); });
function syncMenus() {
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === ui.view));
  // 菜单项与图例都可能被部署方隐藏或不在这一屏：每一项都单独守卫，不能假设它一定在。
  for (const [key, on] of [['names', ui.names], ['walls', !!ui.wallsDown], ['multiwin', !!ui.multiWin]]) {
    const button = document.querySelector(`[data-m=${key}]`);
    if (button) button.classList.toggle('on', on);
  }
  const lg = document.getElementById('legend');
  if (!lg) return;
  lg.hidden = ui.view === 'normal';
  if (ui.view === 'role') lg.innerHTML = Object.keys(ROLES).map(r => `<span><i style="background:${ROLES[r].c}"></i>${S ? roleName(r) : r}</span>`).join('');
  else if (ui.view !== 'normal') lg.innerHTML = `<b>${ui.view === 'energy' ? '⚡ Energy' : '😊 Morale'}</b><span><i style="background:#3fbf8a"></i>High</span><span><i style="background:#f2c94c"></i>OK</span><span><i style="background:#e0573f"></i>Low</span>`;
}
document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { ui.view = b.dataset.view; saveUI(); syncMenus(); closeMenus(); });
document.querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
  const m = b.dataset.m; closeMenus();
  if (m === 'names') { ui.names = !ui.names; saveUI(); syncMenus(); }
  else if (m === 'cam') focusOffice();
  else if (m === 'walls') { ui.wallsDown = !ui.wallsDown; saveUI(); syncMenus(); }
  else if (m === 'multiwin') { ui.multiWin = !ui.multiWin; saveUI(); syncMenus(); toast(ui.multiWin ? '🪟 Several windows can stay open' : '🪟 Opening a window folds the others'); }
  else if (m === 'layout') {
    if (!Object.keys(wins).length) return toast('🪟 No windows are open yet');
    ui.pos = {}; ui.min = {}; const open = Object.keys(wins).filter(k => k !== 'person'); Object.keys(wins).forEach(k => { wins[k].remove(); delete wins[k]; }); open.forEach(k => openWin(k)); saveUI();
  }
  else if (m === 'closeall') Object.keys(wins).forEach(closeWin);
  else if (m === 'guide') openGuide();
  else if (m === 'settings') openSettings();
  else if (m === 'exit') { if (!(typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled)) { save(); toast('💾 Game saved', 'good'); } showTitle(); }
  // [已删: FW 原生引导 15 步重播教程菜单入口（m === 'tutorial'）] 停用。
  else { save(); if (build.on) exitBuild(); homeTab = m; showHome(); }
});
addEventListener('keydown', e => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  if (titleOpen()) { if (e.code === 'Escape') document.getElementById('tset').hidden = true; return; }
  if (e.code === 'Escape' && deskPick != null) { deskPick = null; document.body.classList.remove('picking'); toast('🪑 Cancelled'); return; }
  if (build.on) {
    if (e.code === 'Escape') { e.preventDefault(); build.hold ? cancelHold() : exitBuild(); return; }
    if (e.code === 'KeyR' && build.hold) { rotateHold(); return; }
    if ((e.code === 'Delete' || e.code === 'Backspace') && build.hold) { sellHold(); return; }
  }
  if (e.code === 'Space') { e.preventDefault(); togglePause(); }
  else if (e.code === 'KeyB' && S) build.on ? exitBuild() : enterBuild();
  else if (e.code === 'KeyM') toggleMute();
  else if (e.code === 'Escape') { const top = Object.entries(wins).sort((a, b) => b[1].style.zIndex - a[1].style.zIndex)[0]; if (top) closeWin(top[0]); closeMenus(); }
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());
const keys = new Set();
setTimeout(() => { document.getElementById('hint').style.opacity = 0; }, 22000);
if (matchMedia('(pointer: coarse)').matches) document.getElementById('hint').textContent = 'Drag to move · Pinch to zoom and rotate · Tap a person';

// =====================================================================
// MAIN MENU: PROJECTS, NEW PROJECT (presets + advanced settings), LEADERBOARD
// =====================================================================
const homebox = document.getElementById('homebox');
let homeTab = 'projects', rankFilter = 'all';
// Advanced settings definition: [key, label, help, type, options]
const SETTINGS = [
  ['h', 'Economy & taxes'],
  ['country', 'Cost profile', 'Salaries, rent, tax rates and loan rates (approximate).', 'select', Object.entries(COUNTRIES).map(([k, c]) => [k, c.n])],
  ['cash', 'Starting capital (USD)', 'Your savings or pre-seed money.', 'number', [6660, 3330000, 1000]],
  ['vat', 'Sales tax / VAT', 'Part of each sale goes to the government.', 'check'],
  ['payroll', 'Employer payroll taxes', 'Social security and similar on top of salaries.', 'check'],
  ['incTax', 'Corporate income tax', 'Paid every 30 days on profit.', 'check'],
  ['cogs', 'Cost of goods sold', 'Each sale has a direct cost (ingredients, stock, servers…).', 'check'],
  ['loans', 'Bank loans available', 'Borrow with interest, repaid daily.', 'check'],
  ['h', 'Market'],
  ['lead', 'Lead generation', 'How easily people find you.', 'range', [.3, 2, .05]],
  ['conv', 'Conversion', 'How easily leads buy.', 'range', [.3, 2, .05]],
  ['churn', 'Churn', 'How quickly customers leave. Higher = harder.', 'range', [.3, 3, .05]],
  ['market', 'Market size', 'Total number of potential customers.', 'range', [.2, 3, .05]],
  ['h', 'Risk & people'],
  ['events', 'Random events', 'How often things happen.', 'select', [['off', 'Off'], ['low', 'Rare'], ['normal', 'Normal'], ['high', 'Frequent']]],
  ['bad', 'Share of bad events', '0 = only good news, 1 = only problems.', 'range', [0, 1, .05]],
  ['grace', 'Bankruptcy grace (days)', 'Days you can stay below $0 before closing.', 'number', [0, 30, 1]],
  ['quitting', 'Unhappy employees quit', '', 'check'],
  ['daySec', 'Day length (seconds at 1x)', '', 'select', [[25, '25 s'], [30, '30 s'], [45, '45 s'], [60, '60 s'], [90, '90 s']]],
  ['h', 'Help'],
  ['mentor', 'Mentor (Mentor)', 'Tutorial, tips when something goes wrong, and an explanation for every window.', 'check'],
  ['progressive', 'Unlock features gradually', 'Start with the basics; windows and items open as your company grows.', 'check'],
  ['arcade', 'Arcade bonuses', 'Tap bubbles, goals with rewards, timed challenges, VIP ratings and monthly prize money. Off = pure simulation.', 'check'],
];
function settingsHTML(c) {
  return '<div class="sgrid">' + SETTINGS.map(([k, l, help, type, o]) => {
    if (k === 'h') return `<h5>${l}</h5>`;
    const v = c[k], sm = help ? `<small>${help}</small>` : '', id = 'cfg-' + k;
    if (type === 'check') return `<label class="s chk"><input type="checkbox" id="${id}" data-cfg="${k}" ${v ? 'checked' : ''}><span>${l}${sm}</span></label>`;
    if (type === 'select') return `<label class="s"><span>${l}</span><select id="${id}" data-cfg="${k}">${o.map(([ov, ol]) => `<option value="${ov}" ${String(ov) === String(v) ? 'selected' : ''}>${ol}</option>`).join('')}</select>${sm}</label>`;
    if (type === 'number') return `<label class="s"><span>${l}</span><input type="number" id="${id}" data-cfg="${k}" min="${k === 'cash' ? curIn(o[0]) : o[0]}" max="${k === 'cash' ? curIn(o[1]) : o[1]}" step="${k === 'cash' ? curIn(o[2]) : o[2]}" value="${k === 'cash' ? curIn(v) : v}">${sm}</label>`;
    return `<label class="s"><span>${l}: <b data-rv="${k}">×${v}</b></span><input type="range" id="${id}" data-cfg="${k}" min="${o[0]}" max="${o[1]}" step="${o[2]}" value="${v}">${sm}</label>`;
  }).join('') + '</div>';
}
function readCfg(form) {
  const c = {};
  form.querySelectorAll('[data-cfg]').forEach(el => {
    const k = el.dataset.cfg;
    c[k] = el.type === 'checkbox' ? el.checked : (k === 'country' || k === 'events') ? el.value : +el.value;
  });
  c.cash = clamp(curOut(c.cash) || 6660, 6660, 3330000); c.grace = clamp(Math.round(c.grace || 0), 0, 30);
  return c;
}
function showHome() {
  // Server mode hides #home entirely (fw-shell.css: body.server-mode #home): opening it would show nothing,
  // only pausing the simulation and spinning the camera. The menu entries are removed there; this covers the rest.
  if (typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled) return toast('☁️ Progress lives on the server — there is no local projects page.');
  document.getElementById('modal').hidden = true; modalQ = [];
  document.getElementById('home').hidden = false;
  if (!['projects', 'new', 'scout', 'profile', 'ranking', 'trials'].includes(homeTab)) homeTab = 'projects';
  const all = Object.values(allProjects());
  const tabBtn = (k, l) => `<button class="btn ${homeTab === k ? '' : 'sec'}" data-h="${k}">${l}</button>`;
  // [已注释: FW Challenges / Profile / Leaderboard 三个标签页]
  // 原因: 已商议将其注释留存；保留「My projects 我的项目」「New project 新建项目」「Scout 侦察模式」。
  let h = `<p class="logo">Still <span>in Business</span></p><p class="sub">Start in a garage, grow your company, and see whether the idea could work in real life.</p>
  <div class="hometabs">${tabBtn('projects', '🗂️ My projects')}${tabBtn('new', '➕ New project')}${tabBtn('scout', '🕵️ Scout')}${tabBtn('profile', '🪪 Profile')}${tabBtn('ranking', '🏆 Leaderboard')}${tabBtn('trials', '🎯 Challenges')}</div>`;
  if (homeTab === 'projects') {
    h += all.length ? all.sort((a, b) => b.created - a.created).map(p => `<div class="proj"><div class="grow"><b>${esc(p.name)}</b> <span class="diff d-${p.preset}">${PRESET_LABEL[p.preset]}</span>${p.over ? ' 💸' : p.won ? ' 🦄' : ''}
      <small>${esc(INDUSTRIES[p.industry].n)} · ${COUNTRIES[p.cfg.country].n} · day ${p.day} · ${p.customers} customers</small></div>
      ${p.over ? '' : `<button class="btn" data-open="${p.id}">Play</button>`}<button class="btn red" data-del="${p.id}" title="Delete">🗑</button></div>`).join('')
      : '<p class="note">No projects yet. Create your first one.</p>';
    h += `<div class="mbtns" style="margin-top:12px"><button class="btn sec" data-fwx>📦 Export save</button><button class="btn sec" data-fwimp>📥 Import save</button></div>`;
  } else if (homeTab === 'scout') h += scoutHTML();
  else if (homeTab === 'profile') h += profileHTML();
  else if (homeTab === 'trials') h += trialsHTML();
  else if (homeTab === 'ranking') {
    // 🏆 本地排行榜（已恢复）：全部项目按 最佳估值 × 难度乘数 排序，纯本地数据。
    const list = all.filter(p => rankFilter === 'all' || p.preset === rankFilter).sort((a, b) => score(b) - score(a));
    h += `<div class="rfilter">${[['all', 'All'], ...Object.entries(PRESET_LABEL)].map(([k, l]) => `<button class="btn ${rankFilter === k ? '' : 'sec'}" data-rf="${k}">${l}</button>`).join('')}</div>`;
    h += list.length ? `<div class="rankwrap"><table class="rank"><tr><th>#</th><th>Project</th><th>Mode</th><th>Best valuation</th><th class="n">Score</th></tr>` +
      list.map((p, i) => `<tr><td>${i + 1}</td><td><b>${esc(p.name)}</b>${p.realInterest ? ' 🌱' : ''}<br><span class="note">${esc(INDUSTRIES[p.industry].n)} · ${COUNTRIES[p.cfg.country].n}</span></td><td><span class="diff d-${p.preset}">${PRESET_LABEL[p.preset]}</span><br><span class="note">×${p.mult}</span></td><td>${money(p.best || 0)}</td><td class="n"><b>${score(p)}</b></td></tr>`).join('') + '</table></div>'
      : '<p class="note">No projects here yet.</p>';
    h += '<p class="note">Score = best valuation (in thousands) × difficulty multiplier. 🌱 = the founder wants to build it for real. This leaderboard is local; the global leaderboard comes with the online portal.';
  }
  else if (homeTab === 'new') {
    h += newGameHTML();
  }
  // [已删: trials / profile / ranking 标签页内容渲染] 停用 TRIALS / Profile / Leaderboard。
  h += `<div class="mbtns">${S && !S.over ? `<button class="btn sec" data-close>← Back to ${esc(S.name)}</button>` : ''}<button class="btn sec" data-title>🏠 Title screen</button></div>`;
  homebox.innerHTML = h;
  const nf = document.getElementById('nf');
  if (nf) wireNewForm(nf);
}

// ===== 存档导出/导入（.fwsave）：单机备份与跨浏览器迁移（fw-save-port.js 提供纯函数）=====
// 服务端模式没有本地项目页（showHome 已拦截），这里只服务单机形态。受限 iframe 里
// a[download] 可能被宿主拦下且不报错——所以导出弹窗把「下载」与「复制 JSON」并列为两个
// 选项，不把下载当唯一通道。导入语义：同 id 覆盖、其余保留（parse 只认带壳格式）。
function exportSave() {
  if (typeof FW_SAVE_PORT === 'undefined') return toast('📦 Export unavailable');
  const all = allProjects(), n = Object.keys(all).length;
  const text = FW_SAVE_PORT.serialize(all);
  const box = text.length > 200000 ? '' : `<textarea class="note" readonly style="width:100%;height:180px">${esc(text)}</textarea>`;
  modal('📦 Export save', `<p class="note">All ${n} project${n === 1 ? '' : 's'} as one .fwsave file. Keep a copy somewhere safe — you can import it back later.</p>${box}`,
    [{ t: '⬇️ Download .fwsave', f: () => downloadSave(text) }, { t: '📋 Copy JSON', sec: 1, f: () => copySave(text) }]);
}
function downloadSave(text) {
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = 'still-in-business-' + new Date().toISOString().slice(0, 10) + '.fwsave';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('📦 Download started', 'good');
  } catch { toast('📦 Download blocked here — use Copy JSON', 'bad'); }
}
function copySave(text) {
  try { navigator.clipboard.writeText(text).then(() => toast('📋 Save JSON copied', 'good'), () => toast('📋 Clipboard blocked by the browser', 'bad')); }
  catch { toast('📋 Clipboard blocked by the browser', 'bad'); }
}
function importSavePick() {
  if (typeof FW_SAVE_PORT === 'undefined') return toast('📦 Import unavailable');
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.fwsave,.json,application/json';
  inp.onchange = () => { const f = inp.files && inp.files[0]; if (f) f.text().then(importSaveText, () => toast('📥 Could not read the file', 'bad')); };
  inp.click();
}
function importSaveText(text) {
  const r = FW_SAVE_PORT.parse(text);
  if (!r.ok) return toast(({ empty: 'Nothing to import', 'not-json': 'Not a valid .fwsave file', 'too-large': 'File is too large', 'bad-version': 'Unsupported save version', 'bad-payload': 'Corrupted save file' })[r.error] || 'Import failed', 'bad');
  const s = FW_SAVE_PORT.summarize(r.payload);
  modal('📥 Import save', `<p>Found <b>${s.count}</b> project${s.count === 1 ? '' : 's'}${s.names.length ? ': <b>' + esc(s.names.join(', ')) + '</b>' : ''}.</p><p class="note">Projects with the same id are replaced; your other projects are kept.</p>`,
    [{ t: '📥 Import', f: () => applyImport(r.payload) }, { t: '✖ Cancel', sec: 1 }]);
}
function applyImport(payload) {
  const all = allProjects(); let n = 0;
  for (const [id, p] of Object.entries(payload)) if (p && typeof p === 'object' && p.id === id) { all[id] = p; n++; }
  store.set(STORE, all);                        // FW_SYNC 会排队落盘（宿主形态）
  if (S && payload[S.id]) loadProject(S.id);    // 正在玩的这局被覆盖 → 从导入副本重载
  toast('📥 Import complete', 'good');
  showHome();
}
// New game: a short wizard. "Just play" skips Mentor's questions; learners and founders answer them.
let wzSkipProfile = false;   // set when Mentor's welcome already asked who you are
const FUN_NAMES = ['车库实验室', '火箭工位', '点子公司', '小巨人', '像素合伙人', '下一个风口', '咖啡创业社'];
const PROFILE_PRESET = { player: 'casual', learner: 'student', founder: 'founder' };
function newGameHTML() {
  const prof = ui.profile || 'player', pre = PROFILE_PRESET[prof];
  const preferredIndustry = typeof FW_MODEL !== 'undefined' ? FW_MODEL.scenario().industry : null;
  const radios = (name, opts, d) => `<div class="qopts">${opts.map(([v, l]) => `<label><input type="radio" name="${name}" value="${v}" ${v === d ? 'checked' : ''}>${l}</label>`).join('')}</div>`;
  const qs = INTAKE.map(q => q.k === 'price' ? `<div class="q"><p>What price do you have in mind? <small class="note" id="wz-unit"></small></p><input type="number" name="price" id="wz-price" min="1" step="any" inputmode="decimal"></div>`
    : q.k === 'channels' ? `<div class="q"><p>How will customers find you? <small class="note">(up to 3)</small></p><div class="qopts" id="wz-ch">${CHANNELS.map(([v, l]) => `<label><input type="checkbox" name="ch" value="${v}" ${['ads', 'community'].includes(v) ? 'checked' : ''}>${l}</label>`).join('')}</div></div>`
    : `<div class="q"><p>${q.q}</p>${radios('q_' + q.k, q.o, q.d)}</div>`).join('');
  const card = (v, t, d) => `<label><input type="radio" name="profile" value="${v}" ${prof === v ? 'checked' : ''}><b>${t}</b><small>${d}</small></label>`;
  return `<form class="form wz ${prof}" id="nf" novalidate>
  <div class="wzsteps"></div>
  <section data-step="0"><h4>Who are you?</h4><div class="presets prof">
    ${card('player', '🎮 I just want to play', 'A classic tycoon. Pick a name and go: no forms, no homework.')}
    ${card('learner', '🎓 I\'m here to learn', 'Learn how a business really works. Mentor explains everything and you get a learning report.')}
    ${card('founder', '🚀 I have a real idea', 'Test it like a founder: your own numbers, real-world data and an investor memo.')}</div></section>
  <section data-step="1" hidden><h4>Your company</h4>
    <label class="f" for="nf-name">Company name</label><input type="text" id="nf-name" name="name" maxlength="40" placeholder="e.g. ${pick(FUN_NAMES)}">
    <div class="deep"><label class="f" for="nf-pitch">One-line pitch</label><input type="text" id="nf-pitch" name="pitch" maxlength="140" placeholder="e.g. Digital menus with WhatsApp ordering for neighborhood cafés">
    <label class="f" for="nf-problem">What problem does it solve?</label><textarea id="nf-problem" name="problem" maxlength="400" placeholder="e.g. Small cafés lose orders during rush hour…"></textarea>
    <label class="f" for="nf-customer">Who is your customer?</label><input type="text" id="nf-customer" name="customer" maxlength="140" placeholder="e.g. Owners of cafés with fewer than 10 tables"></div>
    <label class="f" for="nf-industry">Business type</label><select id="nf-industry" name="industry">${Object.entries(INDUSTRIES).map(([k, v]) => `<option value="${k}"${k === preferredIndustry ? ' selected' : ''}>${v.n}</option>`).join('')}</select>
    <div class="deep"><label class="f">Who pays?</label>${radios('aud', [['b2c', '🧑 People (B2C)'], ['b2b', '🏢 Businesses (B2B)']], 'b2c')}</div></section>
  <section data-step="2" hidden><div class="docq"><div class="mav" aria-hidden="true">🧑‍🏫</div><p>A few questions about <b class="wz-name">your idea</b>. Answer what you can; I'll fill the rest with typical numbers for this kind of business. <span class="fonly">You can type your own estimates at the end.</span></p></div>${qs}
    <div class="fonly"><h4>Your own numbers (optional)</h4>
      <label class="f" for="nf-mkt">How many potential customers can you reach?</label><input type="number" id="nf-mkt" name="mkt" min="0" step="1" placeholder="e.g. 4000">
      <label class="f">Price range customers would accept (min – max)</label><div class="two"><input type="number" name="pmin" min="0" step="any" placeholder="min" aria-label="Minimum price"><input type="number" name="pmax" min="0" step="any" placeholder="max" aria-label="Maximum price"></div>
      <label class="f" for="nf-churn">Expected monthly churn (%)</label><input type="number" id="nf-churn" name="churn" min="0" max="80" step="any" placeholder="e.g. 5"></div></section>
  <section data-step="3" hidden><h4>You and the rules</h4>
    <label class="f" for="nf-founder">Your name (founder)</label><input type="text" id="nf-founder" name="founder" maxlength="16" placeholder="You">
    <label class="f">Your character</label><div id="nf-look"></div>
    <label class="f">Difficulty</label>
    <div class="presets">${Object.entries(PRESETS).map(([k, p]) => `<label><input type="radio" name="preset" value="${k}" ${k === pre ? 'checked' : ''}><b>${p.n}</b><small>${p.desc}</small></label>`).join('')}
      <label><input type="radio" name="preset" value="custom"><b>⚙️ Custom</b><small>Set every rule yourself below.</small></label></div>
    <label class="f">Pace</label>${radios('pace', [['90', '🐢 Relaxed'], ['45', '🚶 Normal'], ['25', '🏃 Fast']], '45')}
    <p class="note">You can always pause, speed up or skip a week (⏭) while playing.</p>
    <details class="adv" id="adv"><summary>Advanced settings (real-life rules)</summary><div id="sets">${settingsHTML(PRESETS[pre].cfg)}</div>
      <p class="note">Country figures are rough averages for gameplay, not tax or legal advice.</p></details>
    <div class="multbox"><span>Leaderboard score multiplier</span><b id="multv">×${multOf(PRESETS[pre].cfg)}</b></div></section>
  <div class="mbtns wznav"><button type="button" class="btn sec" data-wz="back">← Back</button><button type="button" class="btn" data-wz="next">Next →</button><button class="btn go" data-wz="go">🚀 Found the company</button></div></form>`;
}
function wireNewForm(nf) {
  const sets = nf.querySelector('#sets'), multv = nf.querySelector('#multv'), lk = nf.querySelector('#nf-look');
  const back = nf.querySelector('[data-wz=back]'), next = nf.querySelector('[data-wz=next]'), go = nf.querySelector('[data-wz=go]'), price = nf.querySelector('#wz-price');
  nf.look = randomLook(true); lk.innerHTML = creatorHTML(); wireCreator(lk, nf.look);
  const prof = () => nf.querySelector('[name=profile]:checked').value;
  const order = () => prof() === 'player' ? [0, 1, 3] : [0, 1, 2, 3];
  const LBL = ['You', 'Company', "Mentor's questions", 'Play'];
  let at = 0;
  const syncPace = () => { const sel = nf.querySelector('#cfg-daySec'); if (sel) sel.value = nf.querySelector('[name=pace]:checked').value; };
  const upd = () => { const c = readCfg(nf); multv.textContent = '×' + multOf(c); nf.querySelectorAll('[data-rv]').forEach(el => el.textContent = '×' + c[el.dataset.rv]); };
  const setPreset = k => { nf.querySelector(`[name=preset][value=${k}]`).checked = true; sets.innerHTML = settingsHTML(PRESETS[k].cfg); syncPace(); upd(); };
  const show = () => {
    const o = order();
    nf.querySelectorAll('section[data-step]').forEach(sct => sct.hidden = +sct.dataset.step !== o[at]);
    nf.querySelector('.wzsteps').innerHTML = o.map((st, i) => `<span class="${i === at ? 'on' : i < at ? 'done' : ''}">${i + 1}. ${LBL[st]}</span>`).join('');
    back.hidden = at === 0; next.hidden = at === o.length - 1; go.hidden = at !== o.length - 1;
    nf.className = 'form wz ' + prof(); homebox.scrollTop = 0; document.getElementById('home').scrollTop = 0;
  };
  const prefill = () => {
    const ind = nf.querySelector('[name=industry]').value, aud = nf.querySelector('[name=aud]:checked').value, B = BENCH[ind + '-' + aud];
    if (!price.dataset.touched) price.value = Math.round(curIn(geo(B.wtp)));
    nf.querySelector('#wz-unit').textContent = `(USD ${INDUSTRIES[ind].unit}; typical: ${money(B.wtp[0])} – ${money(B.wtp[1])})`;
    nf.querySelector('.wz-name').textContent = nf.querySelector('[name=name]').value.trim() || 'your idea';
  };
  const step = d => {
    const o = order();
    if (d > 0 && o[at] === 1 && prof() !== 'player' && !nf.querySelector('[name=name]').value.trim()) { nf.querySelector('[name=name]').focus(); return toast('Give your company a name', 'bad'); }
    at = clamp(at + d, 0, o.length - 1);
    if (o[at] === 2) prefill();
    show();
  };
  back.onclick = () => step(-1); next.onclick = () => step(1);
  price.oninput = () => price.dataset.touched = 1;
  nf.querySelectorAll('[name=profile]').forEach(r => r.onchange = () => { setPreset(PROFILE_PRESET[prof()]); show(); });
  nf.querySelectorAll('[name=industry],[name=aud]').forEach(r => r.onchange = () => { delete price.dataset.touched; });
  nf.querySelector('#wz-ch').addEventListener('change', e => { if (nf.querySelectorAll('[name=ch]:checked').length > 3) { e.target.checked = false; toast('Pick up to 3 channels'); } });
  nf.querySelectorAll('[name=pace]').forEach(r => r.onchange = () => { syncPace(); upd(); });
  nf.querySelectorAll('[name=preset]').forEach(r => r.onchange = () => {
    if (r.value === 'custom') { nf.querySelector('#adv').open = true; return upd(); }
    sets.innerHTML = settingsHTML(PRESETS[r.value].cfg); syncPace(); upd();
  });
  sets.addEventListener('input', () => { nf.querySelector('[name=preset][value=custom]').checked = true; upd(); });
  nf.onsubmit = e => {
    e.preventDefault();
    if (at < order().length - 1) return step(1);   // Enter moves to the next step
    const fd = new FormData(nf), f = Object.fromEntries(fd);
    f.ch = fd.getAll('ch'); f.look = nf.look;
    f.name = (f.name || '').trim() || nf.querySelector('[name=name]').placeholder.replace(/^e\.g\. /, '');
    // 金额输入框按当前语言显示，提交时换算回内部口径（人民币），否则英文用户输入的 25 会被当成 ¥25。
    ['price', 'pmin', 'pmax'].forEach(k => { if (f[k] !== '' && f[k] != null) f[k] = curOut(+f[k]); });
    if (f.profile === 'player') { f.pitch = f.problem = f.customer = ''; }
    ui.profile = f.profile; saveUI();
    newProject(f, readCfg(nf), f.preset); save();
  };
  if (wzSkipProfile) { wzSkipProfile = false; at = 1; }
  syncPace(); show();
}
homebox.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.h) { homeTab = t.dataset.h; showHome(); }
  else if (t.dataset.rf) { rankFilter = t.dataset.rf; showHome(); }
  else if (t.dataset.open) loadProject(t.dataset.open);
  else if (t.dataset.del) {
    const all = allProjects(), p = all[t.dataset.del];
    // two-click confirm: confirm() is blocked when the game runs embedded
    if (!t.dataset.sure) { t.dataset.sure = 1; t.textContent = 'Delete?'; return; }
    delete all[t.dataset.del]; store.set(STORE, all);
    if (S && S.id === p.id) { S = null; Object.keys(wins).forEach(k => { wins[k].remove(); delete wins[k]; }); clearChars(); document.body.classList.add('nogame'); worldDirty = true; }
    showHome();
  } else if (t.dataset.fwx) exportSave();
  else if (t.dataset.fwimp) importSavePick();
  else if ('close' in t.dataset) document.getElementById('home').hidden = true;
  else if ('title' in t.dataset) showTitle();
});

// =====================================================================
// BUILD MODE (move, rotate, buy and sell furniture)
// =====================================================================
const build = { on: false, hold: null, isNew: false, valid: false };
const bbtext = document.getElementById('bbtext');
function enterBuild() {
  if (!S) return;
  if (!hasFeat('build')) return toast('🔒 ' + FEATS.build.why);
  document.getElementById('buildBtn').classList.remove('fresh');
  build.on = true; document.body.classList.add('building'); document.getElementById('buildbar').hidden = false;
  openWin('build'); syncBuild(); syncDock(); dirty = true;
}
function exitBuild() {
  cancelHold(); build.on = false; document.body.classList.remove('building'); document.getElementById('buildbar').hidden = true;
  syncDock(); dirty = true; worldDirty = true;
}
function syncBuild() {
  const h = build.hold;
  document.body.classList.toggle('placing', !!h);   // a clear view of the floor while you hold something
  document.getElementById('bbRot').hidden = !h; document.getElementById('bbCancel').hidden = !h;
  const sell = document.getElementById('bbSell'); sell.hidden = !h || build.isNew;
  if (h && !build.isNew) sell.textContent = `💰 Sell (+${money(CAT[h.k].cost / 2)})`;
  bbtext.classList.toggle('bad', !!h && !build.valid);
  bbtext.textContent = !h ? '🔨 Build mode · time is paused. Click furniture to move it, or buy more in 🏢 Office.'
    : !build.valid ? `${CAT[h.k].ic} Blocked here: it overlaps something or cuts off a path`
    : `${CAT[h.k].ic} Click to place${build.isNew ? ` (${money(CAT[h.k].cost)})` : ''}${placeHint(h)}${build.isNew && repeatable(h.k) ? ' · drag to draw a line · Esc or right-click to stop' : ''}`;
}
function placeHint(h) {   // what this spot would do for the team
  const c = CAT[h.k];
  if (c.aura) {
    const [x, z] = itemCenter(h), n = allSeats().filter(({ s: { tile: t } }) => Math.hypot(x - t[0] - .5, z - t[1] - .5) <= c.aura.r).length;
    return n ? ` · boosts ${n} desk${n > 1 ? 's' : ''} here` : ' · no desks in range here';
  }
  if (deskLike(h.k)) { const b = sumAura(auraHits(S, seatsOf(h)[0].tile)); return ` · this spot: +${Math.round(b.eff * 100)}% work, +${b.mor} morale`; }
  return '';
}
function buyItem(k) {
  if (!build.on) enterBuild();
  const O = OFFICES[S.office];
  startHold({ k, x: Math.floor(O.w / 2) - 1, z: Math.floor(O.d / 2) - 1, r: 0 }, true);
}
function startHold(f, isNew, quiet) {
  cancelHold();
  build.hold = { ...f }; build.isNew = isNew; build.orig = isNew ? null : { ...f }; if (!quiet) sfx(isNew ? 'pop' : 'lift');
  makeGhost(); updateGhost(); worldDirty = true; syncBuild();
}
function cancelHold() { if (!build.hold) return; build.hold = null; removeGhost(); worldDirty = true; syncBuild(); }
function rotateHold() { if (!build.hold) return; build.hold.r = (build.hold.r + 1) % 4; updateGhost(); sfx('rotate'); }
function sellHold() {
  const h = build.hold; if (!h) return;
  if (build.isNew) return cancelHold();
  if (deskLike(h.k)) { const sitting = S.staff.filter(e => e.desk != null && Math.floor(e.desk / 10) === h.id).length, spare = allSeats().filter(x => x.f.id !== h.id && !S.staff.some(e => e.desk === x.key)).length; if (sitting > spare) return toast('People work here and there aren\'t enough free seats elsewhere.', 'bad'); }
  S.furn = S.furn.filter(f => f.id !== h.id); S.cash += CAT[h.k].cost / 2; sfx('cash');
  toast(`💰 Sold the ${CAT[h.k].n.toLowerCase()} for ${money(CAT[h.k].cost / 2)}`);
  build.hold = null; removeGhost(); layoutChanged(); syncBuild();
}
// Walls, glass and cubicle panels stay in your hand after you place one, and a mouse drag draws a straight line of them.
const repeatable = k => !!CAT[k].fam && k !== 'door';
// 「购买并自动落位」一体入口：buyItem 只把家具举成幽灵
// （要玩家拖拽选位），这里补上落位一半——用游戏自己的合法性判定（updateGhost→canPlace，含
// 重叠与堵路检查）扫格找位，tryPlace 落位扣款，最后退出装修模式。规则只存在于游戏这一份。
function buyAndPlace(k) {
  const c = CAT[k];
  if (!c) return { ok: false, why: 'unknown item: ' + k };
  if (!build.on) enterBuild();
  const O = OFFICES[S.office];
  startHold({ k, x: Math.floor(O.w / 2) - 1, z: Math.floor(O.d / 2) - 1, r: 0 }, true, true);
  if (S.cash < c.cost) { cancelHold(); return { ok: false, why: 'Not enough cash: this needs ' + money(c.cost) + ', cash: ' + money(S.cash) + '.' }; }
  var placed = false;
  for (var z = 0; z < O.d && !placed; z++) {
    for (var x = 0; x < O.w && !placed; x++) {
      build.hold.x = x; build.hold.z = z; build.hold.r = 0; updateGhost();
      if (build.valid && tryPlace(true)) placed = true;
    }
  }
  if (!placed) { cancelHold(); return { ok: false, why: 'No valid spot found (space too tight or a path would be blocked).' }; }
  exitBuild();
  return { ok: true, cost: c.cost };
}
function tryPlace(quiet) {
  const h = build.hold; if (!h) return false;
  if (!build.valid) { if (!quiet) { sfx('deny'); toast(`Can't place it there: it overlaps something or blocks a path.`, 'bad'); } return false; }
  const c = CAT[h.k];
  if (build.isNew) {
    if (S.cash < c.cost) { if (!quiet) toast('Not enough cash.', 'bad'); return false; }
    S.cash -= c.cost; S.furn.push({ k: h.k, x: h.x, z: h.z, r: h.r, id: S.fid++ });
    log(`${c.ic} Bought: ${c.n}.`);
  } else Object.assign(S.furn.find(f => f.id === h.id), { x: h.x, z: h.z, r: h.r });
  const again = build.isNew && repeatable(h.k) && S.cash >= c.cost * 2;
  sfx('place'); build.hold = null; removeGhost(); layoutChanged();
  if (again) startHold({ k: h.k, x: h.x, z: h.z, r: h.r }, true, true); else syncBuild();
  return true;
}
function paintTo(drag, cx, cy) {   // straight line along the axis you drag the most
  const t = tileAt(cx, cy); if (!t || !build.hold) return;
  const [sx, sz] = drag.start, horiz = Math.abs(t[0] - sx) >= Math.abs(t[1] - sz);
  const ex = horiz ? t[0] : sx, ez = horiz ? sz : t[1], n = Math.max(Math.abs(ex - sx), Math.abs(ez - sz));
  for (let i = 0; i <= n && build.hold; i++) {
    const x = sx + Math.sign(ex - sx) * i, z = sz + Math.sign(ez - sz) * i, key = x + ',' + z;
    if (drag.done.has(key)) continue; drag.done.add(key);
    holdAt(x, z); tryPlace(true);
  }
  if (build.hold) holdAt(ex, ez);
}
function holdAt(tx, tz) {
  const h = build.hold, [w, d] = rdim(CAT[h.k], h.r);
  h.x = tx - Math.floor((w - 1) / 2); h.z = tz - Math.floor((d - 1) / 2);
  updateGhost();
}
document.getElementById('bbRot').onclick = rotateHold;
document.getElementById('bbSell').onclick = sellHold;
document.getElementById('bbCancel').onclick = cancelHold;
document.getElementById('bbDone').onclick = exitBuild;
document.getElementById('buildBtn').onclick = () => build.on ? exitBuild() : enterBuild();

