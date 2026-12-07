// Layer 5 (Main Loop): seats, team stats, meetings, pixel icons & frame/boot.
// =====================================================================
// SEATS: a desk has one seat, shared tables have several. A seat key = furniture id × 10 + seat index.
// =====================================================================
const deskLike = k => !!(CAT[k] && CAT[k].seats);
const seatsOf = f => spotsOf(f).filter(s => s.desk);
const allSeats = (st = S) => st.furn.filter(f => deskLike(f.k)).flatMap(f => seatsOf(f).map((s, i) => ({ key: f.id * 10 + i, f, s })));
const seatFurn = k => k == null ? null : S.furn.find(f => f.id === Math.floor(k / 10));

// =====================================================================
// TEAM STATS: teamwork and problem solving come from shared tables, meetings, whiteboards and the mix of people
// =====================================================================
let TEAM = { tw: 0, ps: 0 };
function tableMates(e) { const f = seatFurn(e.desk); return f && CAT[f.k].seats > 1 ? S.staff.filter(o => o !== e && o.desk != null && Math.floor(o.desk / 10) === f.id) : []; }
function tableBonus(e) {   // sitting together at a shared table: a little faster, a little happier, more if roles mix
  const m = tableMates(e); if (!m.length) return { eff: 0, mor: 0 };
  const roles = new Set([e.role, ...m.map(o => o.role)]);
  return { eff: .04 + (roles.size > 1 ? .04 : 0), mor: 2 };
}
function computeTeam() {
  if (!S || S.staff.length < 2) { TEAM = { tw: 0, ps: 0, n: S ? S.staff.length : 0 }; return TEAM; }
  const n = S.staff.length, buf = S.teamBuf || { tw: 0, ps: 0 };
  const shared = S.staff.filter(e => tableMates(e).length).length / n;
  const roles = new Set(S.staff.map(e => e.role)).size, avgSkill = S.staff.reduce((s, e) => s + e.skill, 0) / n;
  TEAM = { n,
    tw: Math.round(clamp(shared * 45 + Math.min(n, 6) * 2.5 + buf.tw, 0, 100)),
    ps: Math.round(clamp(avgSkill * 8 + roles * 4 + Math.min(2, count('board')) * 6 + buf.ps, 0, 100)) };
  return TEAM;
}
const teamFactor = () => 1 + (TEAM.tw || 0) / 1000;   // up to +10% for everyone

// =====================================================================
// MEETINGS: scheduled, repeating, with the people you choose. People walk to the meeting table (or stand by the whiteboard).
// =====================================================================
const MTG = {
  standup: { n: '☕ Daily stand-up', dur: 15, desc: 'A quick check-in: what everyone is doing and what blocks them.', fx: 'Teamwork ↑ · attendees focus better for the rest of the day' },
  planning: { n: '🧩 Planning & problem solving', dur: 45, desc: 'Work through problems and plan the next release together.', fx: 'Problem solving ↑ · the next release improves quality more' },
  sync: { n: '🤝 Team sync', dur: 30, desc: 'Share wins, fix friction, keep people close.', fx: 'Morale ↑ for attendees · teamwork ↑' },
  pipeline: { n: '📊 Pipeline review', dur: 30, desc: 'Sales and marketing review leads and campaigns together.', fx: 'Conversion ↑ for the rest of the day' },
};
const FREQ = { daily: 'Every day', alt: 'Every other day', weekly: 'Once a week (Mon)' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const weekday = (d = S.day) => WEEKDAYS[(d - 1) % 7];
const fmtMin = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.round(m % 60)).padStart(2, '0');
const mtgToday = m => m.freq === 'daily' || (m.freq === 'alt' && S.day % 2 === 1) || (m.freq === 'weekly' && (S.day - 1) % 7 === 0);
let MEETS = [];   // meeting-table seats in the current layout
function meetingTiles(n) {   // where people meet: meeting-table chairs first, then standing around a whiteboard or the middle of the room
  const free = MEETS.filter(s => !s.busy), out = free.slice(0, n).map(s => ({ spot: s, tile: s.tile, face: s.face }));
  if (out.length >= n) return out;
  const b = S.furn.find(f => f.k === 'board'), [cx, cz] = b ? itemCenter(b) : [GW / 2, GD / 2];
  const cand = [];
  for (let z = 0; z < GD; z++) for (let x = 0; x < GW; x++) if (!solid[z][x] && !(x === DOOR[0] && z === DOOR[1])) cand.push([x, z, Math.hypot(x + .5 - cx, z + .5 - cz)]);
  cand.sort((p, q) => p[2] - q[2]);
  const taken = new Set(actors.filter(a => a.task === 'meet' && !a.meetSpot).map(a => key(a.tx, a.ty)));
  for (const [x, z] of cand) { if (out.length >= n) break; if (taken.has(key(x, z)) || out.some(o => o.tile[0] === x && o.tile[1] === z)) continue; const dx = cx - x - .5, dz = cz - z - .5; out.push({ spot: null, tile: [x, z], face: dirOf(Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz) || 1]) }); }
  return out;
}
const MEET_LINES = [['What are you working on today?', 'Finishing the signup flow.'], ['Anything blocking you?', 'The payment API…', 'I can pair with you after this.'], ['Numbers are up this week 📈', '🎉'], ['Customers keep asking for exports', 'Let\'s plan it for the next release'], ['Who owns this?', 'I\'ll take it 🙋'], ['Quick one: how\'s the pipeline?', '12 warm leads 🔥']];
function meetingTick(dt) {
  if (!S.meetings || !S.meetings.length) return;
  S.mtgRun ||= {}; S.mtgDone ||= {};
  for (const m of S.meetings) {
    const runKey = m.id + '@' + S.day, live = S.mtgRun[m.id];
    // people leave their desks a few minutes early, like in a real office
    if (!live && mtgToday(m) && S.min >= m.time - 40 && S.min < m.time + m.dur && !S.mtgDone[runKey]) startMeeting(m, runKey);
    else if (live) { live.age += dt; if (S.min >= m.time + m.dur && live.age >= 9) endMeeting(m); }   // and it lasts long enough to actually sit down
  }
}
function startMeeting(m, runKey) {
  S.mtgDone[runKey] = 1;
  const people = actors.filter(a => !a.gone && !a.emp.visitor && a.task !== 'leave' && a.task !== 'out' && !(a.emp.founder && a.hiddenOut) && m.who.includes(a.emp.id) && a.task !== 'meet');   // 外出跑测试的创始人不参会
  if (people.length < 2) return;
  const tiles = meetingTiles(people.length);
  people.forEach((a, i) => a.goMeet(m, tiles[i]));
  S.mtgRun[m.id] = { who: people.map(a => a.emp.id), age: 0 };
  toast(`🗓️ ${esc(m.name || MTG[m.type].n)} at ${fmtMin(m.time)} · ${people.length} people heading over`);
  timers.push({ t: 4, f: () => { const ls = pick(MEET_LINES), sp = people.filter(a => a.task === 'meet' && a.state === 'idle'); ls.forEach((l, i) => sp.length && timers.push({ t: i * 1.9, f: () => sp[i % sp.length].say(l, 2.2) })); } });
}
function endMeeting(m) {
  const run = S.mtgRun[m.id]; delete S.mtgRun[m.id];
  const ppl = actors.filter(a => a.task === 'meet' && a.meeting === m.id);
  ppl.forEach(a => { a.meeting = null; a.goDesk(); });
  const emps = S.staff.filter(e => run && run.who.includes(e.id)), share = emps.length / Math.max(1, S.staff.length), buf = S.teamBuf ||= { tw: 0, ps: 0 };
  emps.forEach(e => e.mtgMin = (e.mtgMin || 0) + m.dur);
  if (m.type === 'standup') { buf.tw = Math.min(40, buf.tw + 5 * share + 1.5); emps.forEach(e => e.focus = S.day); }
  if (m.type === 'planning') { buf.ps = Math.min(40, buf.ps + 7 * share + 2); S.planBoost = Math.min(.25, (S.planBoost || 0) + .04); }
  if (m.type === 'sync') { buf.tw = Math.min(40, buf.tw + 3 * share + 1); emps.forEach(e => e.morale = Math.min(100, e.morale + 6)); }
  if (m.type === 'pipeline') S.salesBoost = S.day;
  computeTeam(); dirty = true;
}
function meetingsNewDay() {   // too many meetings hurt; the effects of meetings fade if you stop having them
  const buf = S.teamBuf ||= { tw: 0, ps: 0 };
  buf.tw *= .9; buf.ps *= .92;
  let over = 0;
  S.staff.forEach(e => { if ((e.mtgMin || 0) > 135) { e.morale = Math.max(0, e.morale - 8); over++; } e.mtgMin = 0; });
  if (over) { toast(`🗓️ ${over} ${over > 1 ? 'people spent' : 'person spent'} over a quarter of the day in meetings. Morale dropped.`, 'bad'); }
  S.mtgDone = {}; S.mtgRun = {};
  computeTeam();
}
// 会议的「保存/更新/删除」内层（原 editMeeting 弹窗按钮体）：提取成具名函数供两处共用——
// 弹窗走同一份校验与落账，规则只在游戏里存在一份。
function addMeeting(v) {
  const T = MTG[v.type];
  if (!T) return { ok: false, why: 'unknown meeting type' };
  const who = (v.who || []).filter(id => S.staff.some(e => e.id === id));
  if (who.length < 2) return { ok: false, why: 'A meeting needs at least 2 attendees' };
  const time = clamp(Math.round(v.time || 570), 540, 1050);
  const dur = [15, 30, 45, 60, 90].includes(v.dur) ? v.dur : T.dur;
  const name = (v.name || '').trim();
  const freq = FREQ[v.freq] ? v.freq : 'daily';
  const m = { id: 'm' + Date.now().toString(36), type: v.type, name, time, dur, freq, who };
  S.meetings.push(m);
  log(`🗓️ Scheduled: ${esc(name || T.n)} at ${fmtMin(time)} (${FREQ[freq].toLowerCase()}).`); dirty = true;
  return { ok: true, meeting: m };
}
function updateMeeting(id, v) {
  const m = S.meetings.find(x => x.id === id);
  if (!m) return { ok: false, why: 'no such meeting' };
  if (v.type !== undefined && !MTG[v.type]) return { ok: false, why: 'unknown meeting type' };
  const who = v.who === undefined ? m.who : v.who.filter(id2 => S.staff.some(e => e.id === id2));
  if (who.length < 2) return { ok: false, why: 'A meeting needs at least 2 attendees' };
  Object.assign(m, {
    type: v.type !== undefined ? v.type : m.type,
    name: v.name !== undefined ? (v.name || '').trim() : m.name,
    time: v.time !== undefined ? clamp(Math.round(v.time), 540, 1050) : m.time,
    dur: v.dur !== undefined && [15, 30, 45, 60, 90].includes(v.dur) ? v.dur : m.dur,
    freq: v.freq !== undefined && FREQ[v.freq] ? v.freq : m.freq,
    who,
  });
  log(`🗓️ Updated: ${esc(m.name || MTG[m.type].n)} at ${fmtMin(m.time)} (${FREQ[m.freq].toLowerCase()}).`); dirty = true;
  return { ok: true, meeting: m };
}
function deleteMeeting(id) {
  const before = S.meetings.length;
  S.meetings = S.meetings.filter(x => x.id !== id);
  if (S.meetings.length === before) return { ok: false, why: 'no such meeting' };
  delete (S.mtgRun || {})[id];
  actors.filter(a => a.meeting === id).forEach(a => { a.meeting = null; a.goDesk(); });
  dirty = true;
  return { ok: true };
}
function editMeeting(id) {
  const m = id ? S.meetings.find(x => x.id === id) : { id: null, type: 'standup', name: '', time: 570, dur: 15, freq: 'daily', who: S.staff.map(e => e.id) };
  const times = []; for (let t = 540; t <= 1050; t += 15) times.push(t);
  const html = `<label class="f" for="mt-type">Type</label><select id="mt-type">${Object.entries(MTG).map(([k, t]) => `<option value="${k}" ${k === m.type ? 'selected' : ''}>${t.n}</option>`).join('')}</select>
    <p class="note" id="mt-desc"></p>
    <label class="f" for="mt-name">Name (optional)</label><input type="text" id="mt-name" maxlength="40" value="${esc(m.name)}" placeholder="e.g. Product team stand-up">
    <div class="two"><div style="flex:1"><label class="f" for="mt-time">Starts at</label><select id="mt-time">${times.map(t => `<option value="${t}" ${t === m.time ? 'selected' : ''}>${fmtMin(t)}</option>`).join('')}</select></div>
    <div style="flex:1"><label class="f" for="mt-dur">Length</label><select id="mt-dur">${[15, 30, 45, 60, 90].map(d => `<option value="${d}" ${d === m.dur ? 'selected' : ''}>${d} min</option>`).join('')}</select></div></div>
    <label class="f" for="mt-freq">Repeats</label><select id="mt-freq">${Object.entries(FREQ).map(([k, l]) => `<option value="${k}" ${k === m.freq ? 'selected' : ''}>${l}</option>`).join('')}</select>
    <label class="f">Who attends</label><div class="lk-opts" style="margin-bottom:6px"><button type="button" class="chip" data-mq="all">Everyone</button><button type="button" class="chip" data-mq="none">Nobody</button>${Object.keys(ROLES).filter(r => S.staff.some(e => e.role === r)).map(r => `<button type="button" class="chip" data-mq="${r}">${ROLES[r].e} ${roleName(r)}</button>`).join('')}</div>
    <div class="mt-who">${S.staff.map(e => `<label class="chk"><input type="checkbox" data-mw="${e.id}" ${m.who.includes(e.id) ? 'checked' : ''}> <span>${ROLES[e.role].e} ${esc(e.name)}${e.founder ? ' ⭐' : ''}</span></label>`).join('')}</div>
    <p class="note">Tip: keep stand-ups short and daily; meetings longer than a quarter of someone's day make them unhappy.</p>`;
  const btns = [{ t: id ? 'Save meeting' : 'Add meeting', f() {
    const who = [...document.querySelectorAll('[data-mw]')].filter(c => c.checked).map(c => +c.dataset.mw);
    if (who.length < 2) { toast('A meeting needs at least 2 people', 'bad'); return; }
    const v = { type: document.getElementById('mt-type').value, name: document.getElementById('mt-name').value.trim(), time: +document.getElementById('mt-time').value, dur: +document.getElementById('mt-dur').value, freq: document.getElementById('mt-freq').value, who };
    if (id) Object.assign(m, v); else S.meetings.push({ id: 'm' + Date.now().toString(36), ...v });
    log(`🗓️ ${id ? 'Updated' : 'Scheduled'}: ${esc(v.name || MTG[v.type].n)} at ${fmtMin(v.time)} (${FREQ[v.freq].toLowerCase()}).`); dirty = true;
  } }];
  if (id) btns.push({ t: 'Delete meeting', sec: true, f() { S.meetings = S.meetings.filter(x => x.id !== id); delete (S.mtgRun || {})[id]; actors.filter(a => a.meeting === id).forEach(a => { a.meeting = null; a.goDesk(); }); dirty = true; } });
  btns.push({ t: 'Cancel', sec: true });
  modal(id ? '🗓️ Edit meeting' : '🗓️ New meeting', html, btns);
  setTimeout(() => {
    const mb = document.getElementById('mb'), type = mb.querySelector('#mt-type'), dur = mb.querySelector('#mt-dur'), desc = mb.querySelector('#mt-desc');
    if (!type) return;
    const syncDesc = () => { const T = MTG[type.value]; desc.innerHTML = `${T.desc}<br><b>Effect:</b> ${T.fx}`; };
    type.onchange = () => { dur.value = MTG[type.value].dur; syncDesc(); }; syncDesc();
    mb.querySelectorAll('[data-mq]').forEach(b => b.onclick = () => mb.querySelectorAll('[data-mw]').forEach(c => { const e = S.staff.find(x => x.id === +c.dataset.mw); c.checked = b.dataset.mq === 'all' ? true : b.dataset.mq === 'none' ? false : (e.role === b.dataset.mq || c.checked); }));
  }, 0);
}
function teamSections() {
  // 【UI 适配层 Step 2｜团队窗口会议与协作统计解耦】
  // 怎么考虑：rTeam() 内嵌的 teamSections() 原本直接读 S.meetings / S.staff / MEETS；
  // 做了什么改变：通过 FWUI.winModel('team')?.teamStats 获取已整理好的指标与今日日程；
  // 为什么：让团队窗口完全基于只读模型渲染，不直接触碰全局 S。
  const vm = typeof FWUI !== 'undefined' ? FWUI.winModel('team') : null;
  const t = vm ? vm.teamStats : null;
  if (!t) return '';
  const statRow = (ic, n, v, hint, c) => `<div class="kv"><span>${ic} ${n}</span><b>${t.staffCount < 2 ? '—' : v + '/100'}</b></div>${t.staffCount < 2 ? '' : `<div class="bar"><i style="width:${v}%;background:${c}"></i></div>`}<p class="note" style="margin-top:-4px">${hint}</p>`;
  const stats = statRow('🤝', 'Teamwork', t.tw, 'Shared tables, stand-ups and team syncs. Everyone works up to 10% faster.', '#2a9d63')
    + statRow('🧩', 'Problem solving', t.ps, 'Skilled, varied people, whiteboards and planning meetings. Releases improve quality more and fewer customers leave.', '#6d5a8c');
  const list = t.meetings.length ? t.meetings.map(m => `<div class="item"><div style="flex:1;min-width:0"><b>${esc(m.title)}</b><small>${m.rangeStr} · ${m.freqStr} · ${m.peopleCount} people${m.inProgress ? ' · <b style="color:var(--good)">in progress</b>' : ''}</small></div><button class="btn sec" data-act="mtgedit" data-mid="${m.id}">Edit</button></div>`).join('')
    : '<p class="note" style="margin-top:0">No meetings yet. A short daily stand-up is a good start.</p>';
  return sec('team:stats', 'Team stats', stats)
    + sec('team:meet', `Meetings · today ${t.todayWeekday}`, `${t.todayMeetings.length ? `<p class="note" style="margin-top:0">Today: ${t.todayMeetings.map(m => `${m.timeStr} ${esc(m.label)}`).join(' · ')}</p>` : ''}${list}
      <button class="btn wide" data-act="mtgnew" ${t.staffCount < 2 ? 'disabled data-lock="1"' : ''}>🗓️ Schedule a meeting</button>${t.hasMeetingTable ? '' : '<p class="note">No meeting table: people will meet standing by the whiteboard. Buy a 🪑 meeting table in 🏢 Office.</p>'}`);
}

// Pixelarticons 1.8.1 by Gerrit Halfmann, MIT License (https://github.com/halfmage/pixelarticons): paths embedded below.
const PA = {"archive":"M22 4H2v6h2v10h16V10h2V4zM6 10h12v8H6v-8zm14-4v2H4V6h16zm-5 6H9v2h6v-2z","article":"M5 3H3v18h18V3H5zm14 2v14H5V5h14zm-2 2H7v2h10V7zM7 11h10v2H7v-2zm7 4H7v2h7v-2z","book":"M8 2h12v20H4V2h4zm4 8h-2v2H8V4H6v16h12V4h-4v8h-2v-2z","book-open":"M3 3h8v2H3v12h8V5h2v12h8V5h-8V3h10v16H13v2h-2v-2H1V3h2zm16 7h-4v2h4v-2zm-4-3h4v2h-4V7zm2 6h-2v2h2v-2z","briefcase":"M8 3h8v4h6v14H2V7h6V3zm2 4h4V5h-4v2zM4 9v10h16V9H4z","briefcase-account":"M16 3H8v4H2v14h20V7h-6V3zm-2 4h-4V5h4v2zM4 19V9h16v10H4zm6-8h4v3h-4v-3zm-2 4h8v2H8v-2z","bug":"M8 2h2v4h4V2h2v4h2v3h2v2h-2v2h4v2h-4v2h2v2h-2v3H6v-3H4v-2h2v-2H2v-2h4v-2H4V9h2V6h2V2Zm8 6H8v3h8V8Zm-5 5H8v7h3v-7Zm2 7h3v-7h-3v7ZM4 9H2V7h2v2Zm0 10v2H2v-2h2Zm16 0h2v2h-2v-2Zm0-10V7h2v2h-2Z","building-skyscraper":"M10 2h4v5h2v2h-2v11h4v-9h2v9h2v2H2v-2h2V8h2v12h6V4h-2V2zM8 6V4h2v2H8zm0 0H6v2h2V6zm10 5h-2V9h2v2zm-8-1H8v2h2v-2zm-2 4h2v2H8v-2z","buildings":"M2 2h14v4h6v16H2V2zm18 6h-4v2h2v2h-2v2h2v2h-2v2h2v2h2V8zm-6-4H4v16h2v-2h6v2h2V4zM6 6h2v2H6V6zm6 0h-2v2h2V6zm-6 4h2v2H6v-2zm6 0h-2v2h2v-2zm-6 4h2v2H6v-2zm6 0h-2v2h2v-2z","bullseye":"M18 2H6v2H4v2H2v12h2v2h2v2h12v-2h2v-2h2V6h-2V4h-2V2zm0 2v2h2v12h-2v2H6v-2H4V6h2V4h12zm-8 6h4v4h-4v-4zM8 6h8v2H8V6zm0 10H6V8h2v8zm8 0v2H8v-2h8zm0 0h2V8h-2v8z","calendar":"M15 2h2v2h4v18H3V4h4V2h2v2h6V2zM5 8h14V6H5v2zm0 2v10h14V10H5z","calendar-month":"M15 2h2v2h4v18H3V4h4V2h2v2h6V2zM9 6H5v2h14V6H9zm-4 4v10h14V10H5zm2 2h2v2H7v-2zm6 0h-2v2h2v-2zm2 0h2v2h-2v-2zm-6 4H7v2h2v-2zm2 0h2v2h-2v-2zm6 0h-2v2h2v-2z","camera":"M9 3H7v2H2v16h20V5h-5V3H9zm8 4h3v12H4V7h5V5h6v2h2zm-7 2h4v2h-4V9zm4 6h-4v2h4v-2h2v-4h-2v4zm-6-4h2v4H8v-4z","car":"M17 4H7v2H5v2H3v12h4v-2h10v2h4V8h-2V6h-2V4zm0 2v2h2v2H5V8h2V6h10zm2 10H5v-4h14v4zm-2-3h-2v2h2v-2zM7 13h2v2H7v-2z","card-id":"M2 4h20v16H2V4zm2 2v4h16V6H4zm16 6H10v2h10v-2zm0 4h-4v2h4v-2zm-6 2v-2H4v2h10zM4 14h4v-2H4v2z","card-stack":"M4 4h18v12H2V4h2zm16 10V6H4v8h16zm2 4H2v2h20v-2z","cart":"M2 2h4v4h16v11H4V4H2V2zm4 13h14V8H6v7zm0 4h3v3H6v-3zm14 0h-3v3h3v-3z","chart-bar":"M13 5h2v14h-2V5zm-2 4H9v10h2V9zm-4 4H5v6h2v-6zm12 0h-2v6h2v-6z","check":"M18 6h2v2h-2V6zm-2 4V8h2v2h-2zm-2 2v-2h2v2h-2zm-2 2h2v-2h-2v2zm-2 2h2v-2h-2v2zm-2 0v2h2v-2H8zm-2-2h2v2H6v-2zm0 0H4v-2h2v2z","checkbox-on":"M3 3h18v18H3V3zm16 16V5H5v14h14z","clipboard":"M10 2h6v2h4v18H4V4h4V2h2zm6 4v2H8V6H6v14h12V6h-2zm-2 0V4h-4v2h4z","clock":"M19 3H5v2H3v14h2v2h14v-2h2V5h-2V3zm0 2v14H5V5h14zm-8 2h2v6h4v2h-6V7z","close":"M5 5h2v2H5V5zm4 4H7V7h2v2zm2 2H9V9h2v2zm2 0h-2v2H9v2H7v2H5v2h2v-2h2v-2h2v-2h2v2h2v2h2v2h2v-2h-2v-2h-2v-2h-2v-2zm2-2v2h-2V9h2zm2-2v2h-2V7h2zm0 0V5h2v2h-2z","cloud":"M16 4h-6v2H8v2H4v2H2v2H0v6h2v2h20v-2h2v-6h-2v-2h-2V8h-2V6h-2V4zm2 8h4v6H2v-6h2v-2h4v2h2v-2H8V8h2V6h6v2h2v4zm0 0v2h-2v-2h2z","coffee":"M4 4h18v7h-4v5H4V4zm14 5h2V6h-2v3zm-2-3H6v8h10V6zm3 14H3v-2h16v2z","colors-swatch":"M14 2h8v20H12V2h2zm6 2h-6v16h6V4zM10 20H4v-6h6v-2H6v-2H4V8h2V6h2V4h2V2H8v2H6v2H4v2H2v2h2v2H2v10h8v-2zm8-4h-2v2h2v-2z","deskphone":"M3 3h18v18H3V3zm2 2v6h8V5H5zm10 0v14h4V5h-4zm-2 14v-2h-3v2h3zm-5 0v-2H5v2h3zm-3-4h3v-2H5v2zm5-2v2h3v-2h-3z","device-laptop":"M6 4H4v12h16V4H6zm12 2v8H6V6h12zm4 12H2v2h20v-2z","device-phone":"M6 3h12v18H6V3zm10 16V5h-2v2h-4V5H8v14h8zm-5-4h2v2h-2v-2z","dice":"M5 3H3v18h18V3H5zm14 2v14H5V5h14zM9 7H7v2h2V7zm6 0h2v2h-2V7zm-6 8H7v2h2v-2zm6 0h2v2h-2v-2zm-2-4h-2v2h2v-2z","dollar":"M11 2h2v4h6v2H7v3H5V6h6V2zM5 18h6v4h2v-4h6v-2H5v2zm14-7H5v2h12v3h2v-5z","drop":"M13 2h-2v2H9v4H7v4H5v6h2v2h2v2h6v-2h2v-2h2v-6h-2V8h-2V4h-2V2zm0 2v4h2v4h2v6h-2v2H9v-2H7v-6h2V8h2V4h2z","edit":"M18 2h-2v2h-2v2h-2v2h-2v2H8v2H6v2H4v2H2v6h6v-2h2v-2h2v-2h2v-2h2v-2h2v-2h2V8h2V6h-2V4h-2V2zm0 8h-2v2h-2v2h-2v2h-2v2H8v-2H6v-2h2v-2h2v-2h2V8h2V6h2v2h2v2zM6 16H4v4h4v-2H6v-2z","eye":"M8 6h8v2H8V6zm-4 4V8h4v2H4zm-2 2v-2h2v2H2zm0 2v-2H0v2h2zm2 2H2v-2h2v2zm4 2H4v-2h4v2zm8 0v2H8v-2h8zm4-2v2h-4v-2h4zm2-2v2h-2v-2h2zm0-2h2v2h-2v-2zm-2-2h2v2h-2v-2zm0 0V8h-4v2h4zm-10 1h4v4h-4v-4z","file":"M3 22h18V8h-2V6h-2v2h-2V6h2V4h-2V2H3v20zm2-2V4h8v6h6v10H5z","flag":"M3 2h10v2h8v14H11v-2H5v6H3V2zm2 12h8v2h6V6h-8V4H5v10z","folder":"M4 4h8v2h10v14H2V4h2zm16 4H10V6H4v12h16V8z","forward":"M14 5h-2v4H6v2H4v6h2v-2h6v4h2v-2h2v-2h2v-2h2v-2h-2V9h-2V7h-2V5z","gamepad":"M2 5h20v14H2V5zm18 12V7H4v10h16zM8 9h2v2h2v2h-2v2H8v-2H6v-2h2V9zm6 0h2v2h-2V9zm4 4h-2v2h2v-2z","gift":"M19 12v8h-7m7-8h2V8h-3m1 4H5m13-4V4h-6m6 4H6m0 0V4h6M6 8H3v4h2m0 0v8h7m0 0V4","headphone":"M19 4H5v2H3v14h7v-8H5V6h14v6h-5v8h7V6h-2V4zm-3 10h3v4h-3v-4zm-8 0v4H5v-4h3z","heart":"M9 2H5v2H3v2H1v6h2v2h2v2h2v2h2v2h2v2h2v-2h2v-2h2v-2h2v-2h2v-2h2V6h-2V4h-2V2h-4v2h-2v2h-2V4H9V2zm0 2v2h2v2h2V6h2V4h4v2h2v6h-2v2h-2v2h-2v2h-2v2h-2v-2H9v-2H7v-2H5v-2H3V6h2V4h4z","home":"M14 2h-4v2H8v2H6v2H4v2H2v2h2v10h7v-6h2v6h7V12h2v-2h-2V8h-2V6h-2V4h-2V2zm0 2v2h2v2h2v2h2v2h-2v8h-3v-6H9v6H6v-8H4v-2h2V8h2V6h2V4h4z","hourglass":"M18 2H6v6h2v2h2v4H8v2H6v6h12v-6h-2v-2h-2v-4h2V8h2V2zm-2 6h-2v2h-4V8H8V4h8v4zm-2 6v2h2v4H8v-4h2v-2h4z","hq":"M3 7h2v4h4V7h2v10H9v-4H5v4H3V7zm10 2h2v6h-2V9zm6 6h-4v2h8v-2h-2V9h-2V7h-4v2h4v6z","human":"M10 2h4v4h-4V2zM3 7h18v2h-6v13h-2v-6h-2v6H9V9H3V7z","human-handsup":"M10 2h4v4h-4V2zM7 7h10v2h-2v13h-2v-6h-2v6H9V9H7V7zM5 5v2h2V5H5zm0 0H3V3h2v2zm14 0v2h-2V5h2zm0 0V3h2v2h-2z","human-run":"M10 3H8v2H6v2h2V5h2v2h2v2h-2v2H8v2H6v2H4v-2H2v2h2v2h2v-2h4v2h2v2h-2v2h2v-2h2v-2h-2v-4h2v-2h2v2h2v2h2v-2h2v-2h-2v2h-2v-2h-2V9h2V5h-4v2h-2V5h-2V3z","keyboard":"M21 3H3v18h18V3zM5 19V5h14v14H5zM9 7H7v2h2V7zm8 8H7v2h10v-2zm-2-8h2v2h-2V7zm-2 0h-2v2h2V7zm-6 4h2v2H7v-2zm10 0h-2v2h2v-2zm-6 0h2v2h-2v-2z","label":"M12 2H2v10h2v2h2v2h2v2h2v2h2v2h2v-2h2v-2h2v-2h2v-2h2v-2h-2v-2h-2V8h-2V6h-2V4h-2V2zm0 2v2h2v2h2v2h2v2h2v2h-2v2h-2v2h-2v2h-2v-2h-2v-2H8v-2H6v-2H4V4h8zM6 6h2v2H6V6z","lightbulb-on":"M13 2h-2v4h2V2Zm2 6H9v2H7v4h2v4h6v-4h2v-4h-2V8Zm0 2v4h-2v2h-2v-2H9v-4h6ZM9 20h6v2H9v-2Zm14-9v2h-4v-2h4ZM5 13v-2H1v2h4Zm12-7h2v2h-2V6Zm2 0h2V4h-2v2ZM5 6h2v2H5V6Zm0 0V4H3v2h2Z","link":"M4 6h7v2H4v8h7v2H2V6h2zm16 0h-7v2h7v8h-7v2h9V6h-2zm-3 5H7v2h10v-2z","lock":"M15 2H9v2H7v4H4v14h16V8h-3V4h-2V2zm0 2v4H9V4h6zm-6 6h9v10H6V10h3zm4 3h-2v4h2v-4z","lock-open":"M15 2H9v2H7v2h2V4h6v4H4v14h16V8h-3V4h-2V2zm0 8h3v10H6V10h9zm-2 3h-2v4h2v-4z","mail":"M22 4H2v16h20V4zM4 18V6h16v12H4zM8 8H6v2h2v2h2v2h4v-2h2v-2h2V8h-2v2h-2v2h-4v-2H8V8z","map":"M8 2h2v2h2v2h-2v10H8V6H6V4h2V2zM4 8V6h2v2H4zm2 10v2H4v2H2V8h2v10h2zm0 0h2v-2H6v2zm6 0h-2v-2h2v2zm2-10V6h-2v2h2zm2 0h-2v10h-2v2h2v2h2v-2h2v-2h2v-2h2V2h-2v2h-2v2h-2v2zm0 0h2V6h2v10h-2v2h-2V8z","message-processing":"M4 2h18v16H6v2H4v-2h2v-2h14V4H4v18H2V2h2zm5 7H7v2h2V9zm2 0h2v2h-2V9zm6 0h-2v2h2V9z","message-text":"M20 2H2v20h2V4h16v12H6v2H4v2h2v-2h16V2h-2zM6 7h12v2H6V7zm8 4H6v2h8v-2z","money":"M16 4H2v12h4v4h16V8h-4V4h-2zm0 2v2H6v6H4V6h12zm-8 4h12v8H8v-8zm8 2h-4v4h4v-4z","monitor":"M20 3H2v14h8v2H8v2h8v-2h-2v-2h8V3h-2zm-6 12H4V5h16v10h-6z","mood-happy":"M5 3h14v2H5V3zm0 16H3V5h2v14zm14 0v2H5v-2h14zm0 0h2V5h-2v14zM10 8H8v2h2V8zm4 0h2v2h-2V8zm-5 6v-2H7v2h2zm6 0v2H9v-2h6zm0 0h2v-2h-2v2z","mood-neutral":"M5 3h14v2H5V3zm0 16H3V5h2v14zm14 0v2H5v-2h14zm0 0h2V5h-2v14zM10 8H8v2h2V8zm4 0h2v2h-2V8zm1 5H9v2h6v-2z","mood-sad":"M5 3h14v2H5V3zm0 16H3V5h2v14zm14 0v2H5v-2h14zm0 0h2V5h-2v14zM10 8H8v2h2V8zm4 0h2v2h-2V8zm-5 8v-2h6v2h2v-2h-2v-2H9v2H7v2h2z","moon":"M6 2h8v2h-2v2h-2V4H6V2ZM4 6V4h2v2H4Zm0 10H2V6h2v10Zm2 2H4v-2h2v2Zm2 2H6v-2h2v2Zm10 0v2H8v-2h10Zm2-2v2h-2v-2h2Zm-2-4h2v4h2v-8h-2v2h-2v2Zm-6 0v2h6v-2h-6Zm-2-2h2v2h-2v-2Zm0 0V6H8v6h2Z","movie":"M3 3h18v18H3V3zm2 2v2h2V5H5zm4 0v6h6V5H9zm8 0v2h2V5h-2zm2 4h-2v2h2V9zm0 4h-2v2h2v-2zm0 4h-2v2h2v-2zm-4 2v-6H9v6h6zm-8 0v-2H5v2h2zm-2-4h2v-2H5v2zm0-4h2V9H5v2z","music":"M8 4h12v16h-8v-8h6V8h-8v12H2v-8h6V4zm0 10H4v4h4v-4zm10 0h-4v4h4v-4z","next":"M6 4h2v2h2v2h2v2h2v4h-2v2h-2v2H8v2H6V4zm12 0h-2v16h2V4z","notes":"M5 2h16v20H3V2h2zm14 18V4H5v16h14zM7 6h10v2H7V6zm10 4H7v2h10v-2zM7 14h7v2H7v-2z","paint-bucket":"M8 3h8v2H8V3zm0 2H6v4H4v12h16V9h-2V5h-2v4H8V5zm8 6h2v8H6v-8h2v6h2v-4h2v2h2v-2h2v-2z","pause":"M10 4H5v16h5V4zm9 0h-5v16h5V4z","pin":"M7 2h10v2H7V2zM5 6V4h2v2H5zm0 8H3V6h2v8zm2 2H5v-2h2v2zm2 2H7v-2h2v2zm2 2H9v-2h2v2zm2 0v2h-2v-2h2zm2-2v2h-2v-2h2zm2-2v2h-2v-2h2zm2-2v2h-2v-2h2zm0-8h2v8h-2V6zm0 0V4h-2v2h2zm-5 2h-4v4h4V8z","play":"M10 20H8V4h2v2h2v3h2v2h2v2h-2v2h-2v3h-2v2z","plus":"M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7V4z","power":"M20 2h-2v4H6v2H4v8h2v2h2v4h8v-2h4v-2h-4v-2h4v-2h-4v-2H8v4H6V8h12V6h2V2zm-6 18h-4v-6h4v6z","print":"M6 2h12v6h4v10h-4v4H6v-4H2V8h4V2zm2 6h8V4H8v4zm-2 8v-4h12v4h2v-6H4v6h2zm2-2v6h8v-6H8z","radio-tower":"M22 2h-2v2h2v12h-2v2h2v-2h2V4h-2V2ZM2 4H0v12h2v2h2v-2H2V4Zm0 0V2h2v2H2Zm4 2H4v8h2V6Zm0 0V4h2v2H6Zm4 0h4v2h-4V6Zm0 6H8V8h2v4Zm4 0h-4v2H8v4H6v4h2v-4h2v-4h4v4h2v4h2v-4h-2v-4h-2v-2Zm0 0h2V8h-2v4Zm6-6h-2V4h-2v2h2v8h2V6Z","reciept":"M3 2h2v2h2v2H5v14h14V6h-2V4h2V2h2v20H3V2zm12 2V2h2v2h-2zm-2 0h2v2h-2V4zm-2 0V2h2v2h-2zM9 4h2v2H9V4zm0 0V2H7v2h2zm8 4H7v2h10V8zM7 12h10v2H7v-2zm10 6v-2h-4v2h4z","repeat":"M11 1H9v2h2v2H5v2H3v10h2v2h2v-2H5V7h6v2H9v2h2V9h2V7h2V5h-2V3h-2V1zm8 4h-2v2h2v10h-6v-2h2v-2h-2v2h-2v2H9v2h2v2h2v2h2v-2h-2v-2h6v-2h2V7h-2V5z","save":"M4 2h14v2H4v16h2v-6h12v6h2V6h2v16H2V2h2zm4 18h8v-4H8v4zM20 6h-2V4h2v2zM6 6h9v4H6V6z","scale":"M21 3h-8v2h4v2h2v4h2V3zm-4 4h-2v2h-2v2h2V9h2V7zm-8 8h2v-2H9v2H7v2h2v-2zm-4-2v4h2v2H5h6v2H3v-8h2z","script-text":"M6 3h14v2h2v6h-2v8h-2V5H6V3zm8 14v-2H6V5H4v10H2v4h2v2h14v-2h-2v-2h-2zm0 0v2H4v-2h10zM8 7h8v2H8V7zm8 4H8v2h8v-2z","search":"M6 2h8v2H6V2zM4 6V4h2v2H4zm0 8H2V6h2v8zm2 2H4v-2h2v2zm8 0v2H6v-2h8zm2-2h-2v2h2v2h2v2h2v2h2v-2h-2v-2h-2v-2h-2v-2zm0-8h2v8h-2V6zm0 0V4h-2v2h2z","server":"M3 3h18v18H3V3zm2 2v6h14V5H5zm14 8H5v6h14v-6zM7 7h2v2H7V7zm2 8H7v2h2v-2z","shopping-bag":"M9 2h6v2H9V2zm6 4V4h2v2h4v16H3V6h4V4h2v2h6zm0 2H9v2H7V8H5v12h14V8h-2v2h-2V8z","sliders":"M17 4h2v10h-2V4zm0 12h-2v2h2v2h2v-2h2v-2h-4zm-4-6h-2v10h2V10zm-8 2H3v2h2v6h2v-6h2v-2H5zm8-8h-2v2H9v2h6V6h-2V4zM5 4h2v6H5V4z","sort-alphabetic":"M11 2h2v2h-2V2zm0 2v2H9V4h2zm2 0h2v2h-2V4zM9 18v2h2v2h2v-2h2v-2h-2v2h-2v-2H9zM8 8H2v8h2v-2h2v2h2V8zm-2 4H4v-2h2v2zm6-1v-1h2v1h-2zm4-3h-6v8h6V8zm-4 6v-1h2v1h-2zm10-6h-4v8h4v-2h-2v-4h2V8z","speed-fast":"M15 5H9v2H5v2H3v2H1v6h2v2h2v-2H3v-6h2V9h4V7h6V5zm8 6h-2v6h-2v2h2v-2h2v-6zm-13 2h4v4h-4v-4zm6-2h-2v2h2v-2zm2-2v2h-2V9h2zm0 0V7h2v2h-2z","speed-slow":"M9 5h6v2H9V5zm10 4h-4V7h4v2zm2 2h-2V9h2v2zm0 6v-6h2v6h-2zm0 0v2h-2v-2h2zM1 11h2v6H1v-6zm2 6h2v2H3v-2zm11-4h-4v-2H8V9H6V7H4v2h2v2h2v2h2v4h4v-4z","sun":"M13 3h-2v2h2V3zm4 2h2v2h-2V5zm-6 6h2v2h-2v-2zm-8 0h2v2H3v-2zm18 0h-2v2h2v-2zM5 5h2v2H5V5zm14 14h-2v-2h2v2zm-8 2h2v-2h-2v2zm-4-2H5v-2h2v2zM9 7h6v2H9V7zm0 8H7V9h2v6zm0 0v2h6v-2h2V9h-2v6H9z","teach":"M9 2H5v4h4V2zm7 7V7H2v9h2v6h2v-6h2v6h2V9h6zm-5-7h11v14H11v-2h9V4h-9V2z","trash":"M16 2v4h6v2h-2v14H4V8H2V6h6V2h8zm-2 2h-4v2h4V4zm0 4H6v12h12V8h-4zm-5 2h2v8H9v-8zm6 0h-2v8h2v-8z","trending-down":"M2 8h2v2h2v2h2v2h2v-2h2v-2h2v2h2v2h2v2h-4v2h8v-8h-2v4h-2v-2h-2v-2h-2V8h-2v2h-2v2H8v-2H6V8H4V6H2v2z","trending-up":"M14 6h8v8h-2v-4h-2V8h-4V6zm2 6v-2h2v2h-2zm-2 2v-2h2v2h-2zm-2 0h2v2h-2v-2zm-2-2h2v2h-2v-2zm-2 0v-2h2v2H8zm-2 2v-2h2v2H6zm-2 2v-2h2v2H4zm0 0v2H2v-2h2z","trophy":"M16 3H6v2H2v10h6V5h8v10h6V5h-4V3h-2zm4 4v6h-2V7h2zM6 13H4V7h2v6zm12 2H6v2h12v-2zm-7 2h2v2h3v2H8v-2h3v-2z","truck":"M2 4h14v4h4v2h-4v6h6v-4h2v6h-4v2h-4v-2H8v2H4v-2H0V4h2zm20 8h-2v-2h2v2zm-8-2V6H2v10h12v-6z","upload":"M11 5V3h2v2h2v2h2v2h-2V7h-2v10h-2V7H9v2H7V7h2V5h2zM3 15v6h18v-6h-2v4H5v-4H3z","user":"M15 2H9v2H7v6h2V4h6V2zm0 8H9v2h6v-2zm0-6h2v6h-2V4zM4 16h2v-2h12v2H6v4h12v-4h2v6H4v-6z","users":"M11 0H5v2H3v6h2v2h6V8H5V2h6V0zm0 2h2v6h-2V2zM0 14h2v4h12v2H0v-6zm2 0h12v-2H2v2zm14 0h-2v6h2v-6zM15 0h4v2h-4V0zm4 8h-4v2h4V8zm0-6h2v6h-2V2zm5 12h-2v4h-4v2h6v-6zm-6-2h4v2h-4v-2z","video":"M2 5h14v4h2V7h2V5h2v14h-2v-2h-2v-2h-2v4H2V5zm2 12h10V7H4v10z","volume-3":"M11 2H9v2H7v2H5v2H1v8h4v2h2v2h2v2h2V2zM7 18v-2H5v-2H3v-4h2V8h2V6h2v12H7zm6-8h2v4h-2v-4zm8-6h-2V2h-6v2h6v2h2v12h-2v2h-6v2h6v-2h2v-2h2V6h-2V4zm-2 4h-2V6h-4v2h4v8h-4v2h4v-2h2V8z","volume-x":"M13 2h-2v2H9v2H7v2H3v8h4v2h2v2h2v2h2V2zM9 18v-2H7v-2H5v-4h2V8h2V6h2v12H9zm10-6.777h-2v-2h-2v2h2v2h-2v2h2v-2h2v2h2v-2h-2v-2zm0 0h2v-2h-2v2z","wallet":"M18 3H2v18h18v-4h2V7h-2V3h-2zm0 14v2H4V5h14v2h-8v10h8zm2-2h-8V9h8v6zm-4-4h-2v2h2v-2z","warning-box":"M3 3h16v2H5v14h14v2H3V3zm18 0h-2v18h2V3zM11 15h2v2h-2v-2zm2-8h-2v6h2V7z"};
const PA_COL = {"blue":"#2f7de1","green":"#2a9d63","gold":"#d9a514","orange":"#ef8f1f","red":"#e0573f","violet":"#8a63d2","gray":"#6b7183","ink":"#1f2a44","pink":"#e86a92","cyan":"#1fa2d6","brown":"#8a5a36"};
const EMOJI = {"💰":"pa:wallet:gold","💵":"pa:money:green","💸":"pa:money:green","🤑":"pa:money:green","💲":"pa:dollar:gold","📈":"pa:trending-up:green","📉":"pa:trending-down:red","📊":"pa:chart-bar:blue","🙂":"pa:mood-happy:gold","😊":"pa:mood-happy:gold","😌":"pa:mood-happy:gold","😂":"pa:mood-happy:gold","🤤":"pa:mood-happy:gold","😍":"pa:mood-happy:pink","😅":"pa:mood-neutral:gold","😬":"pa:mood-neutral:gold","🤔":"pa:mood-neutral:gold","🤨":"pa:mood-neutral:gold","🧐":"pa:mood-neutral:gold","🤷":"pa:mood-neutral:gold","😕":"pa:mood-neutral:gold","😴":"pa:mood-neutral:violet","😞":"pa:mood-sad:blue","👎":"pa:mood-sad:gray","😤":"pa:mood-sad:red","😡":"pa:mood-sad:red","🏢":"pa:building-skyscraper:blue","🏙️":"pa:building-skyscraper:blue","🏟️":"pa:buildings:blue","🏦":"pa:hq:gold","🏛️":"pa:hq:gray","🏠":"pa:home:blue","🏭":"pa:buildings:gray","🚗":"pa:car:red","📄":"pa:file:ink","📜":"pa:script-text:brown","📝":"pa:notes:ink","📰":"pa:article:ink","🧾":"pa:reciept:ink","📋":"pa:clipboard:brown","🗓️":"pa:calendar:red","📅":"pa:calendar-month:red","🎯":"pa:bullseye:red","👥":"pa:users:blue","🧑‍🤝‍🧑":"pa:users:green","🏆":"pa:trophy:gold","🏅":"pa:trophy:orange","💼":"pa:briefcase:brown","🪪":"pa:card-id:blue","🎓":"pa:teach:violet","☕":"pa:coffee:brown","👀":"pa:eye:ink","👁":"pa:eye:ink","💡":"pa:lightbulb-on:gold","🔒":"pa:lock:ink","🔐":"pa:lock:red","🔓":"pa:lock-open:green","🖨️":"pa:print:gray","🎮":"pa:gamepad:violet","🕹️":"pa:gamepad:violet","⏳":"pa:hourglass:gold","⏱️":"pa:clock:red","🐢":"pa:speed-slow:green","🚶":"pa:human-run:blue","🏃":"pa:speed-fast:orange","🔊":"pa:volume-3:ink","🔇":"pa:volume-x:red","🎵":"pa:music:violet","💬":"pa:message-text:blue","🗣️":"pa:message-processing:blue","🚚":"pa:truck:orange","🛵":"pa:truck:orange","📖":"pa:book-open:violet","📚":"pa:book:violet","✅":"pa:checkbox-on:green","✏️":"pa:edit:orange","🎧":"pa:headphone:ink","🖥️":"pa:monitor:ink","💻":"pa:device-laptop:ink","⌨️":"pa:keyboard:ink","📱":"pa:device-phone:ink","📲":"pa:device-phone:blue","📞":"pa:deskphone:ink","📵":"pa:device-phone:red","📦":"pa:archive:brown","🛍️":"pa:shopping-bag:pink","🛒":"pa:cart:ink","🔤":"pa:sort-alphabetic:ink","🎲":"pa:dice:ink","🃏":"pa:card-stack:ink","🗂️":"pa:folder:gold","➕":"pa:plus:green","🏷️":"pa:label:gold","💾":"pa:save:blue","🐛":"pa:bug:green","🎨":"pa:colors-swatch:pink","📸":"pa:camera:ink","🎬":"pa:movie:ink","🎥":"pa:video:ink","💧":"pa:drop:cyan","🌙":"pa:moon:gold","🎁":"pa:gift:red","💝":"pa:gift:pink","💜":"pa:heart:violet","💚":"pa:heart:green","💌":"pa:mail:pink","🔎":"pa:search:ink","🔍":"pa:search:ink","📍":"pa:pin:red","⚖️":"pa:scale:ink","🌍":"pa:map:green","🌐":"pa:map:blue","🗄️":"pa:server:gray","🏁":"pa:flag:ink","⚠️":"pa:warning-box:gold","📧":"pa:mail:blue","📤":"pa:upload:blue","🗑":"pa:trash:gray","🔌":"pa:power:orange","☁️":"pa:cloud:gray","🌞":"pa:sun:gold","🌧️":"pa:cloud:blue","🪣":"pa:paint-bucket:blue","📡":"pa:radio-tower:ink","🔗":"pa:link:ink","🔁":"pa:repeat:ink","❌":"pa:close:red","⏩":"pa:forward:ink","⏭":"pa:next:ink","▶️":"pa:play:ink","⏸":"pa:pause:ink","🧑‍💼":"pa:briefcase-account:blue","👩‍💼":"pa:briefcase-account:blue","🕴️":"pa:briefcase-account:ink","🧑":"pa:user:ink","👩":"pa:user:ink","👵":"pa:user:gray","🧔":"pa:user:brown","🧍":"pa:human:ink","🙋":"pa:human-handsup:blue","👨‍💻":"pa:device-laptop:blue","🧑‍🎨":"pa:colors-swatch:pink","👨‍🍳":"pa:user:orange","👋":"pa:human-handsup:gold","🙌":"pa:human-handsup:gold","👏":"pa:human-handsup:gold","👍":"pa:check:green","🤞":"pa:human-handsup:gold","🙏":"pa:human-handsup:violet","👌":"pa:check:green","🛠️":"pa:sliders:gray","🔧":"pa:sliders:gray","⚙️":"pa:sliders:ink","📏":"pa:scale:gold","⭐":"star","🌟":"star","💯":"star","✨":"sparkle","🚀":"rocket","📣":"mega","🔨":"hammer","🔬":"flask","🧪":"flask","🤝":"hands","🥇":"gold","🥈":"silver","🥉":"bronze","🦄":"unicorn","🕵️":"spy","🧑‍🏫":"doc","🔥":"fire","🪑":"chair","🚪":"door","🎤":"mic","🎙️":"mic","🧱":"brick","⚔️":"swords","🏓":"pingpong","🌱":"plant","🌿":"plant","🪴":"plant","🪟":"window","🍫":"candy","🎉":"party","🎪":"tent","🍽️":"food","🥞":"food","🍕":"food","🥑":"food","🧩":"puzzle","🎽":"shirt","🛋️":"sofa","🟥":"rug","🐠":"fish","🟠":"dot","🟦":"panel","💎":"gem","🧢":"cap","👓":"glasses","🕶️":"glasses","❓":"question","🎣":"hook","🧑‍⚕️":"medic"};
// =====================================================================
// PIXEL ICONS: the game's own 12×12 art replaces emoji everywhere (same palette and spirit as the pixel office)
// =====================================================================
const PXPAL = { k: '#1f2a44', w: '#ffffff', g: '#b9c0cf', G: '#6b7183', y: '#ffd27e', Y: '#e6b422', o: '#f2a632', O: '#b8642a', r: '#e0573f', R: '#a8341f', p: '#ff9ab8',
  b: '#2f7de1', B: '#1d4f9a', c: '#8fdcff', n: '#3fbf8a', N: '#21875a', v: '#a77bf0', V: '#5b4a8a', s: '#f1c7a5', S: '#c98f6a', h: '#5a3d26', m: '#c08a55', M: '#7f5634', l: '#dff4ff', e: '#9aa3b5' };
const ICONS = {
  bag: ['....kkkk....', '.....kk.....', '...kkYYkk...', '..kyyyyyyk..', '.kyyyykyyyk.', '.kyyykkkyyk.', '.kyyyykyyyk.', '.kyyykkkyyk.', '.kyyyykyyyk.', '..kyyyyyyk..', '...kkkkkk...'],
  bill: ['', '', 'kkkkkkkkkkkk', 'knnnnnnnnnnk', 'knNnnkknnNnk', 'knnnkNNknnnk', 'knnnkNNknnnk', 'knNnnkknnNnk', 'knnnnnnnnnnk', 'kkkkkkkkkkkk'],
  coin: ['...kkkkkk...', '..kYYYYYYk..', '.kYyyykyyYk.', 'kYyykkkkyyYk', 'kYyykyyyyyYk', 'kYyyykkkyyYk', 'kYyyyyyykyYk', 'kYyykkkkyyYk', '.kYyyykyyYk.', '..kYYYYYYk..', '...kkkkkk...'],
  up: ['k...........', 'k.......nnnn', 'k........nnn', 'k.......nnnn', 'k......nnn.n', 'k..n..nnn...', 'k.nnnnnn....', 'k.nnnnn.....', 'k.nnn.......', 'k...........', 'kkkkkkkkkkkk'],
  down: ['k...........', 'k.rrr.......', 'k.rrrrr.....', 'k.rrrrrr....', 'k..r..rrr...', 'k......rrr.r', 'k.......rrrr', 'k........rrr', 'k.......rrrr', 'k...........', 'kkkkkkkkkkkk'],
  bars: ['', '.........kk.', '........kbbk', '........kbbk', '.....kk.kbbk', '....knnkkbbk', '.kk.knnkkbbk', 'kook.knnkkbbk', 'kook.knnkkbbk', 'kook.knnkkbbk', 'kkkkkkkkkkkk'],
  smile: ['...kkkkkk...', '..kyyyyyyk..', '.kyyyyyyyyk.', 'kyyykyykyyyk', 'kyyykyykyyyk', 'kyyyyyyyyyyk', 'kyykyyyykyyk', 'kyyykkkkyyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kkkkkk...'],
  love: ['...kkkkkk...', '..kyyyyyyk..', '.kyyyyyyyyk.', 'kyrryyyrryyk', 'kyrryyyrryyk', 'kyyyyyyyyyyk', 'kyykyyyykyyk', 'kyyykkkkyyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kkkkkk...'],
  meh: ['...kkkkkk...', '..kyyyyyyk..', '.kyyyyyyyyk.', 'kyyykyykyyyk', 'kyyykyykyyyk', 'kyyyyyyyyyyk', 'kyyyyyyyyyyk', 'kyyykkkkkyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kkkkkk...'],
  sad: ['...kkkkkk...', '..kyyyyyyk..', '.kyyyyyyyyk.', 'kyyykyykyyyk', 'kyyykyykyyyk', 'kyyyyyyyyyyk', 'kyyykkkkyyyk', 'kyykyyyykyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kkkkkk...'],
  angry: ['...kkkkkk...', '..krrrrrrk..', '.krrrrrrrrk.', 'krkkrrrrkkrk', 'krrrkrrkrrrk', 'krrrrrrrrrrk', 'krrrkkkkrrrk', 'krrkrrrrkrrk', '.krrrrrrrrk.', '..krrrrrrk..', '...kkkkkk...'],
  heart: ['', '.kkk...kkk..', 'krrrk.krrrk.', 'krwrrkrrrrk.', 'krrrrrrrrrk.', 'krrrrrrrrrk.', '.krrrrrrrk..', '..krrrrrk...', '...krrrk....', '....krk.....', '.....k......'],
  star: ['.....kk.....', '....kyyk....', '....kyyk....', 'kkkkyyyykkkk', 'kyyyyyyyyyyk', '.kyyyyyyyyk.', '..kyyyyyyk..', '..kyyykyyyk.', '.kyyk..kyyk.', '.kyk....kyk.', '.kk......kk.'],
  sparkle: ['.....k......', '....kyk.....', '....kyk...k.', '.kkkyyykkkyk', 'kyyyywyyyk.k', '.kkkyyykk...', '....kyk.....', '....kyk..k..', '.....k..kyk.', '.......kyyyk', '........kyk.', '.........k..'],
  tower: ['...kkkkkk...', '...kbbbbk...', '..kkkkkkkk..', '..kbcbbcbk..', '..kbbbbbbk..', '..kbcbbcbk..', '..kbbbbbbk..', '..kbcbbcbk..', '..kbbbbbbk..', '..kbbkkbbk..', '..kbbkkbbk..', 'kkkkkkkkkkkk'],
  bank: ['.....kk.....', '...kkwwkk...', '.kkwwwwwwkk.', 'kkkkkkkkkkkk', '.kwk.kwk.kwk', '.kwk.kwk.kwk', '.kwk.kwk.kwk', '.kwk.kwk.kwk', 'kkkkkkkkkkkk', 'kggggggggggk', 'kkkkkkkkkkkk'],
  house: ['.....kk.....', '....krrk....', '...krrrrk...', '..krrrrrrk..', '.krrrrrrrrk.', 'kkkkkkkkkkkk', '.kwwwwwwwwk.', '.kwcckwwwwk.', '.kwcckwmmwk.', '.kwwwwwmmwk.', '.kkkkkkkkkk.'],
  factory: ['.kk.........', '.kGk........', '.kGk..k...k.', '.kGk.kGk.kGk', 'kkGkkGGkkGGk', 'kggggggggggk', 'kgcgcgcgcggk', 'kggggggggggk', 'kgcgcgggMMgk', 'kggggggggMgk', 'kkkkkkkkkkkk'],
  car: ['', '', '...kkkkkk...', '..kcckrrrrk.', '.kccckrrrrk.', 'kkkkkkkkkkkk', 'krrrrrrrrrrk', 'krrrrrrrrrrk', 'kkkkkkkkkkkk', '.kGk....kGk.', '..k......k..'],
  rocket: ['.....kk.....', '....kwwk....', '...kwwwwk...', '...kwbbwk...', '...kwbbwk...', '...kwwwwk...', '..kkwwwwkk..', '.krkwwwwkrk.', '.krkkkkkkrk.', '..kk.ko.kk..', '.....oy.....', '.....y......'],
  mega: ['..........k.', '........kkk.', '......kkrrk.', '..kkkkrrrrk.', '.kwwwkrrrrk.', '.kwwwkrrrrk.', '..kkkkrrrrk.', '...kk.kkrrk.', '...kk...kkk.', '...kk.....k.'],
  hammer: ['.kkkkk......', 'kgggggk.....', 'kgggggkk....', '.kkkkkMk....', '.....kMk....', '.....kMk....', '.....kMk....', '.....kMk....', '.....kMk....', '.....kMk....', '.....kkk....'],
  wrench: ['........kk..', '.......kgk.k', '......kggkgk', '......kgggk.', '.....kggkk..', '....kggk....', '...kggk.....', '..kggk......', '.kggk.......', 'kggk........', 'kgk.........', '.k..........'],
  flask: ['....kkkk....', '....kwwk....', '....kwwk....', '....kwwk....', '...kwwwwk...', '..kwwwwwwk..', '.kcccccccck.', 'kcccncccncck', 'kcnccccccnck', 'kcccccncccck', '.kcccccccck.', '..kkkkkkkk..'],
  page: ['.kkkkkkkk...', '.kwwwwwwkk..', '.kwkkkkwkwk.', '.kwwwwwwkkk.', '.kwkkkkkkwk.', '.kwwwwwwwwk.', '.kwkkkkkkwk.', '.kwwwwwwwwk.', '.kwkkkkwwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.'],
  clip: ['....kkkk....', '.kkkkggkkkk.', '.kmmkkkkmmk.', '.kmwwwwwwmk.', '.kmwkkkkwmk.', '.kmwwwwwwmk.', '.kmwkkkkwmk.', '.kmwwwwwwmk.', '.kmwkkwwwmk.', '.kmwwwwwwmk.', '.kmmmmmmmmk.', '.kkkkkkkkkk.'],
  cal: ['..k....k....', '.kkkkkkkkkk.', '.krrrrrrrrk.', '.krrrrrrrrk.', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwkwkwkwwk.', '.kwwwwwwwwk.', '.kwkwkwkwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.'],
  target: ['...kkkkkk...', '..krrrrrrk..', '.krrwwwwrrk.', 'krrwrrrrwrrk', 'krwrrwwrrwrk', 'krwrwrrwrwrk', 'krwrwrrwrwrk', 'krwrrwwrrwrk', 'krrwrrrrwrrk', '.krrwwwwrrk.', '..krrrrrrk..', '...kkkkkk...'],
  people: ['', '..kk....kk..', '.kssk..kssk.', '.kssk..kssk.', '..kk....kk..', '.kbbk..knnk.', 'kbbbbkknnnnk', 'kbbbbkknnnnk', 'kbbbbkknnnnk', '.kkkk..kkkk.'],
  person: ['....kkkk....', '...khhhhk...', '...kssssk...', '...kskksk...', '...kssssk...', '....kkkk....', '..kbbbbbbk..', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kkkkkkkkkk.'],
  suit: ['....kkkk....', '...kGGGGk...', '...kssssk...', '...kskksk...', '...kssssk...', '....kkkk....', '..kGGwwGGk..', '.kGGGwrGGGk.', '.kGGGwrGGGk.', '.kGGGGGGGGk.', '.kkkkkkkkkk.'],
  medic: ['....kkkk....', '...kwwrwk...', '...kssssk...', '...kskksk...', '...kssssk...', '....kkkk....', '..kwwwwwwk..', '.kwwwrwwwwk.', '.kwwrrrwwwk.', '.kwwwrwwwwk.', '.kkkkkkkkkk.'],
  doc: ['....kkkkk...', '...kGGGGGk..', '..kGsssssk..', '..ksssssssk.', '..kskkskksk.', '..kskwskwsk.', '..ksssssssk.', '..kssskkssk.', '...ksssssk..', '..kkkkkkkk..', '.kmmmwwmmmk.', '.kmmmwbmmmk.'],
  hands: ['', '', '.kk......kk.', 'kssk....kssk', 'ksssk..ksssk', 'kssssskssssk', '.kssssssssk.', '..kssssssk..', '...kkkkkk...', '..kbbk.kbbk.', '..kbbk.kbbk.'],
  trophy: ['.kkkkkkkkkk.', 'kYkyyyyyykYk', 'kYkyyyyyykYk', '.kkyyyyyykk.', '..kyyyyyyk..', '...kyyyyk...', '....kyyk....', '....kYYk....', '...kkkkkk...', '..kMMMMMMk..', '..kkkkkkkk..'],
  gold: ['.kRk..kRk...', '..kRkkRk....', '...kRRk.....', '..kkkkkk....', '.kYYyyYYk...', 'kYyyyyyyYk..', 'kYyykkyyYk..', 'kYyyykyyYk..', 'kYyyykyyYk..', '.kYYyyYYk...', '..kkkkkk....'],
  silver: ['.kBk..kBk...', '..kBkkBk....', '...kBBk.....', '..kkkkkk....', '.keewweek...', 'kewwwwwwek..', 'kewwkkwwek..', 'kewwwwkwek..', 'kewwkkwwek..', '.keewweek...', '..kkkkkk....'],
  bronze: ['.kNk..kNk...', '..kNkkNk....', '...kNNk.....', '..kkkkkk....', '.kOOooOOk...', 'kOooooooOk..', 'kOookkooOk..', 'kOoooookOk..', 'kOookkooOk..', '.kOOooOOk...', '..kkkkkk....'],
  unicorn: ['........k...', '.......kyk..', '....kkkkk...', '...kwwwwvk..', '..kwwkwwwvk.', '..kwwwwwwvvk', '...kkwwwwvk.', '.....kwwwk..', '....kwwwwk..', '...kwwwwwk..', '...kwk.kwk..', '...kk..kk...'],
  case: ['', '....kkkk....', '....k..k....', 'kkkkkkkkkkkk', 'kMMMMMMMMMMk', 'kMMMMMMMMMMk', 'kkkkkYYkkkkk', 'kMMMMMMMMMMk', 'kMMMMMMMMMMk', 'kMMMMMMMMMMk', 'kkkkkkkkkkkk'],
  spy: ['...kkkkkk...', '..kGGGGGGk..', '.kkkkkkkkkk.', 'kGGGGGGGGGGk', '.kkkkkkkkkk.', '..kssssssk..', '..kkkkkkkk..', '..kckkkkck..', '..kssssssk..', '...kssssk...', '..kGGkkGGk..', '.kGGGGGGGGk.'],
  idcard: ['', 'kkkkkkkkkkkk', 'kbbbbbbbbbbk', 'kwwwwwwwwwwk', 'kwkkwkkkkkwk', 'kwsskwwwwwwk', 'kwsskkkkkkwk', 'kwbbkwwwwwwk', 'kwbbkkkkwwwk', 'kwwwwwwwwwwk', 'kkkkkkkkkkkk'],
  grad: ['', '.....kk.....', '...kkkkkk...', '.kkkkkkkkkk.', 'kkkkkkkkkkYk', '.kkkkkkkkkY.', '..kkkkkkk.Y.', '..kGGGGGk.Y.', '..kGGGGGk.YY', '...kkkkk....'],
  coffee: ['...k..k.....', '....k..k....', '...k..k.....', '.kkkkkkkk...', '.kwwwwwwkkk.', '.kwMMMMwk.k.', '.kwwwwwwk.k.', '.kwwwwwwkkk.', '..kwwwwk....', 'kkkkkkkkkkk.', '.kkkkkkkkk..'],
  fire: ['.....k......', '....kok.....', '...koook..k.', '...koooook.k', '..kooyoook.k', '.koooyyyook.', '.kooyyyyyok.', 'kooyywwyyook', 'koyywwwwyyok', '.koywwwwyok.', '..kkkkkkkk..'],
  eyes: ['', '', '.kkkk..kkkk.', 'kwwwwkkwwwwk', 'kwwkkwkwwkkk', 'kwwkkwkwwkkk', 'kwwwwkkwwwwk', '.kkkk..kkkk.'],
  chair: ['...kkkkkk...', '..kGGGGGGk..', '..kGGGGGGk..', '..kGGGGGGk..', '..kGGGGGGk..', '.kkkkkkkkkk.', '.kGGGGGGGGk.', '.kkkkkkkkkk.', '.....kk.....', '....kkkk....', '..kk.kk.kk..'],
  bulb: ['...kkkkkk...', '..kyyyyyyk..', '.kyywyyyyyk.', '.kywyyyyyyk.', '.kyyyyyyyyk.', '.kyyyyyyyyk.', '..kyyyyyyk..', '...kyyyyk...', '...kkkkkk...', '...kggggk...', '...kkkkkk...', '....kggk....'],
  lock: ['...kkkkk....', '..kgggggk...', '..kgk.kgk...', '..kgk.kgk...', '.kkkkkkkkk..', '.kYYYYYYYk..', '.kYYYkYYYk..', '.kYYkkkYYk..', '.kYYYkYYYk..', '.kYYYYYYYk..', '.kkkkkkkkk..'],
  unlock: ['...kkkkk....', '..kgggggk...', '..kgk.kgk...', '......kgk...', '.kkkkkkkkk..', '.kYYYYYYYk..', '.kYYYkYYYk..', '.kYYkkkYYk..', '.kYYYkYYYk..', '.kYYYYYYYk..', '.kkkkkkkkk..'],
  door: ['..kkkkkkkk..', '..kMMMMMMk..', '..kMmmmmMk..', '..kMmmmmMk..', '..kMmmmmMk..', '..kMmmmYMk..', '..kMmmmmMk..', '..kMmmmmMk..', '..kMmmmmMk..', '..kMMMMMMk..', 'kkkkkkkkkkkk'],
  printer: ['...kkkkkk...', '...kwwwwk...', '...kwkkwk...', '.kkkkkkkkkk.', 'kggggggggggk', 'kggggggggnGk', 'kggggggggggk', 'kkkkkkkkkkkk', '..kwwwwwwk..', '..kwkkkkwk..', '..kkkkkkkk..'],
  pad: ['', '', '..kkkkkkkk..', '.kvvvvvvvvk.', 'kvvkvvvvrvvk', 'kvkkkvvrvrvk', 'kvvkvvvvrvvk', 'kvvvvvvvvvvk', 'kvvkkkkkkvvk', '.kk......kk.'],
  mic: ['....kkkk....', '...kGGGGk...', '...kGgGGk...', '...kGGGGk...', '...kGgGGk...', '.k.kGGGGk.k.', '.k..kkkk..k.', '..k......k..', '...kkkkkk...', '.....kk.....', '...kkkkkk...'],
  hourglass: ['.kkkkkkkkkk.', '.kMMMMMMMMk.', '..kyyyyyyk..', '...kyyyyk...', '....kyyk....', '....kyyk....', '...kwwywk...', '..kwwyyywk..', '.kMMMMMMMMk.', '.kkkkkkkkkk.'],
  turtle: ['', '', '....kkkk....', '...kNnnNk...', '..kNnNNnNk..', '.kNnNnnNnNkk', 'kNNNNNNNNNsk', 'kkkkkkkkkkkk', '.ksk...ksk..', '..k.....k...'],
  walk: ['.....kkk....', '....ksssk...', '....ksssk...', '.....kkk....', '....kbbbk...', '...kbbbbkk..', '..kkbbbbk...', '....kbbk....', '...kGkkGk...', '..kGk..kGk..', '..kk....kk..'],
  speaker: ['......k.....', '.....kk...k.', '....kgk..k..', 'kkkkggk.k..k', 'kggkggk.k.k.', 'kggkggk.k.k.', 'kkkkggk.k..k', '....kgk..k..', '.....kk...k.', '......k.....'],
  mute: ['......k.....', '.....kk.....', '....kgk.....', 'kkkkggk.r..r', 'kggkggk..rr.', 'kggkggk..rr.', 'kkkkggk.r..r', '....kgk.....', '.....kk.....', '......k.....'],
  note: ['....kkkkkkk.', '....kvvvvvk.', '....kkkkkvk.', '....k....vk.', '....k....vk.', '....k....vk.', '..kkk..kkvk.', '.kvvk.kvvvk.', '.kvvk.kvvk..', '..kk...kk...'],
  brick: ['', 'kkkkkkkkkkkk', 'krrrrkrrrrrk', 'krrrrkrrrrrk', 'kkkkkkkkkkkk', 'krrkrrrrrkrk', 'krrkrrrrrkrk', 'kkkkkkkkkkkk', 'krrrrkrrrrrk', 'krrrrkrrrrrk', 'kkkkkkkkkkkk'],
  gear: ['....kkkk....', '.kk.kggk.kk.', 'kggkkggkkggk', '.kggggggggk.', '.kggkkkkggk.', 'kkggk..kggkk', 'kggk....kggk', 'kkggk..kggkk', '.kggkkkkggk.', '.kggggggggk.', 'kggkkggkkggk', '.kk.kggk.kk.'],
  chat: ['.kkkkkkkkkk.', 'kwwwwwwwwwwk', 'kwkkwkkkkwwk', 'kwwwwwwwwwwk', 'kwkkkkwkkwwk', 'kwwwwwwwwwwk', '.kkkwkkkkkk.', '...kwk......', '...kk.......'],
  swords: ['k.........k.', 'kgk......kgk', '.kgk....kgk.', '..kgk..kgk..', '...kgkkgk...', '....kggk....', '...kgkkgk...', '.kMkk..kkMk.', '.kMk....kMk.', 'kMk......kMk', 'kk........kk'],
  hand: ['.....kk.....', '..kk.ksk.kk.', '.ksk.ksk.ksk', '.ksk.ksk.ksk', '.kskkkskksk.', '.kssssssssk.', 'kkkssssssssk', 'ksskssssssk.', '.kssssssssk.', '..ksssssssk.', '...kkkkkkk..'],
  truck: ['', '', 'kkkkkkkk....', 'kwwwwwwkkkk.', 'kwwwwwwkcck.', 'kwwwwwwkcckk', 'kwwwwwwkrrrk', 'kkkkkkkkkkkk', '.kGk....kGk.', '..k......k..'],
  ruler: ['', '', '', 'kkkkkkkkkkkk', 'kykykykykyyk', 'kykykykykyyk', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk'],
  book: ['', '.kkkk..kkkk.', 'kwwwwkkwwwwk', 'kwkkwkkwkkwk', 'kwwwwkkwwwwk', 'kwkkwkkwkkwk', 'kwwwwkkwwwwk', 'kwkkwkkwkkwk', 'kwwwwkkwwwwk', 'kbbbbkkbbbbk', '.kkkkkkkkkk.'],
  check: ['', 'kkkkkkkkkkk.', 'knnnnnnnnwk.', 'knnnnnnnwwk.', 'knnnnnnwwnk.', 'knwnnnwwnnk.', 'knwwnwwnnnk.', 'knnwwwnnnnk.', 'knnnwnnnnnk.', 'kkkkkkkkkkk.'],
  pencil: ['........kk..', '.......kprk.', '......kyykk.', '.....kyyyk..', '....kyyyk...', '...kyyyk....', '..kyyyk.....', '.kwyyk......', '.kkwk.......', '.kkk........'],
  phones: ['...kkkkkk...', '..kGGGGGGk..', '.kGk....kGk.', '.kk......kk.', 'kGGk....kGGk', 'kGGk....kGGk', 'kGGk....kGGk', '.kk......kk.'],
  monitor: ['kkkkkkkkkkkk', 'kGGGGGGGGGGk', 'kGcbbbbbbcGk', 'kGbcnnoobbGk', 'kGbbbbbbbbGk', 'kGbvvvcbbbGk', 'kGGGGGGGGGGk', 'kkkkkkkkkkkk', '....kGGk....', '..kkkkkkkk..'],
  phone: ['..kkkkkkk...', '..kGGGGGk...', '..kcccccck..', '..kcbbbcck..', '..kcccccck..', '..kcnncbck..', '..kcccccck..', '..kccccccK..', '..kGGkGGGk..', '..kkkkkkkk..'],
  pingpong: ['.....kkkk...', '....krrrrk..', '...krrrrrrk.', '...krrrrrrk.', '...krrrrrrk.', '....krrrrk..', '...kMkkkk...', '..kMk...kwk.', '.kMk...kwwwk', 'kMk.....kwk.', 'kk..........'],
  plant: ['.....k......', '..kk.knk.kk.', '.knnkknkknnk', '..knnknknnk.', '...knnnnnk..', '....knnnk...', '..kkkkkkkk..', '..kOOOOOOk..', '...kOOOOk...', '...kOOOOk...', '...kkkkkk...'],
  box: ['', '..kkkkkkkk..', '.kmmmmmmmmk.', 'kkkkkkkkkkkk', 'kmmmmyymmmmk', 'kmmmmyymmmmk', 'kmmmmmmmmmmk', 'kmmmmmmmmmmk', 'kmmmmmmmmmmk', 'kkkkkkkkkkkk'],
  abc: ['', '', 'kkkkkkkkkkkk', 'kwkwwkkwwkkk', 'kkwkwkwkwkwk', 'kkkkwkkwwkwk', 'kkwkwkwkwkwk', 'kkwkwkkwwkkk', 'kkkkkkkkkkkk'],
  dice: ['', 'kkkkkkkkkk..', 'kwwwwwwwwk..', 'kwkwwwwkwk..', 'kwwwwwwwwk..', 'kwwwkkwwwk..', 'kwwwwwwwwk..', 'kwkwwwwkwk..', 'kwwwwwwwwk..', 'kkkkkkkkkk..'],
  folder: ['', 'kkkkk.......', 'kyyyykkkkkkk', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk', 'kyyyyyyyyyyk', 'kyyyyyyyyyyk', 'kyyyyyyyyyyk', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk'],
  plus: ['', '....kkkk....', '....knnk....', '....knnk....', 'kkkkknnkkkkk', 'knnnnnnnnnnk', 'knnnnnnnnnnk', 'kkkkknnkkkkk', '....knnk....', '....knnk....', '....kkkk....'],
  window: ['kkkkkkkkkkkk', 'kllllkllllkk', 'klcllkllclk.', 'kllllkllllk.', 'kkkkkkkkkkk.', 'kllllkllllk.', 'klllckllllk.', 'kllllkllllk.', 'kkkkkkkkkkk.'],
  tag: ['', '.kkkkkk.....', 'kyyyyyykk...', 'kykyyyyyykk.', 'kyyyyyyyyyyk', 'kyyyyyyyyyk.', 'kyyyyyyykk..', '.kkkkkkk....'],
  floppy: ['kkkkkkkkkkk.', 'kbbwwwwwbbkk', 'kbbwwwwwbbbk', 'kbbwwwwwbbbk', 'kbbbbbbbbbbk', 'kbbbbbbbbbbk', 'kbwwwwwwwwbk', 'kbwkkkkkkwbk', 'kbwwwwwwwwbk', 'kkkkkkkkkkkk'],
  bug: ['..k......k..', '...k.kk.k...', '....kGGk....', '.k.kkkkkk.k.', '..knnknnnk..', 'kkknnknnnkkk', '..knnknnnk..', 'kkknnknnnkkk', '..knnknnnk..', '.k.kkkkkk.k.'],
  palette: ['...kkkkkk...', '.kkmmmmmmkk.', 'kmmrmmmmbmmk', 'kmmmmmmmmmmk', 'kmnmmmmmmmyk', 'kmmmmmkkmmmk', 'kmmvmk..kmk.', '.kmmmk..kk..', '..kkk.......'],
  camera: ['', '...kkkk.....', 'kkkkGGkkkkkk', 'kGGGGGGGGGGk', 'kGGGkkkkGGrk', 'kGGkcbbckGGk', 'kGGkbbbbkGGk', 'kGGkcbbckGGk', 'kGGGkkkkGGGk', 'kkkkkkkkkkkk'],
  drop: ['.....kk.....', '....kcck....', '...kcccck...', '..kccccccck.', '..kcwccccck.', '.kcwcccccck.', '.kcwcccccck.', '.kcccccccck.', '..kcccccck..', '...kkkkkk...'],
  candy: ['', '', '..kkkkkkkk..', '.kMMhMMhMMk.', '.kMMhMMhMMk.', '.kkkkkkkkkk.', '.kMMhMMhMMk.', '.kMMhMMhMMk.', '.kkrrrrrrkk.', '..krrrrrrk..', '..kkkkkkkk..'],
  party: ['.......k.k..', '..k...k...k.', '.k.k.....k..', '....kk..v...', '...kyyk...p.', '..kyrryk....', '..kyyyyyk...', '.kyrryrryk..', '.kyyyyyyyk..', 'kyrryrryyk..', 'kkkkkkkkkk..'],
  tent: ['.....kk.....', '....krrk....', '...kwrrwk...', '..kwwrrwwk..', '..krrrrrrk..', '.kwwwkkwwwk.', '.krrrk.krrk.', 'kwwwwk..kwwk', 'kkkkkkkkkkkk'],
  moon: ['....kkkk....', '..kkyyyk....', '.kyyyyk.....', '.kyyyk......', 'kyyyk.......', 'kyyyk.......', 'kyyyyk......', '.kyyyyk...k.', '.kyyyyykkyk.', '..kkyyyyyk..', '....kkkkk...'],
  gift: ['..kk..kk....', '..krkkrk....', 'kkkkkrkkkkk.', 'kbbbbrbbbbk.', 'kkkkkrkkkkk.', '.kbbbrbbbk..', '.kbbbrbbbk..', '.kbbbrbbbk..', '.kbbbrbbbk..', '.kkkkkkkkk..'],
  search: ['..kkkkk.....', '.kcccccK....', 'kccwccccK...', 'kcwcccccK...', 'kcccccccK...', 'kcccccccK...', '.kcccccK....', '..kkkkkkk...', '.......kGk..', '........kGk.', '.........kGk', '..........k.'],
  pin: ['...kkkkkk...', '..krrrrrrk..', '.krrwwrrrrk.', '.krwwrrrrrk.', '.krrrrrrrrk.', '..krrrrrrk..', '...krrrrk...', '....krrk....', '.....kk.....', '.....kk.....'],
  food: ['', '..k.kkkk.k..', '.kwkyyyyykwk', '.kwkyoyyokwk', '.kwkyyyyykwk', '.kkkkkkkkkk.', 'kwwwwwwwwwwk', '.kwwwwwwwwk.', '..kkkkkkkk..'],
  scale: ['.....kk.....', 'kkkkkkkkkkkk', '.k...kk...k.', '.k...kk...k.', 'kyk..kk..kyk', 'kkk..kk..kkk', '.....kk.....', '.....kk.....', '...kkkkkk...', '..kMMMMMMk..', '..kkkkkkkk..'],
  puzzle: ['....kk......', '...kbbk.....', 'kkkkbbkkkk..', 'kbbbbbbbbk..', 'kbbbbbbbbkk.', 'kbbbbbbbbbbk', 'kbbbbbbbbbbk', 'kbbbbbbbbkk.', 'kbbbbbbbbk..', 'kkkkkkkkkk..'],
  shirt: ['', '..kkk..kkk..', '.kbbbkkbbbk.', 'kbbbbbbbbbbk', 'kkkbbbbbbkkk', '..kbbbbbbk..', '..kbbbbbbk..', '..kbbbbbbk..', '..kbbbbbbk..', '..kkkkkkkk..'],
  globe: ['...kkkkkk...', '..kbbnnbbk..', '.kbnnnbbbbk.', 'kbbnnnbbnnbk', 'kbbbnbbnnnbk', 'kbbbbbbnnbbk', 'kbnnbbbbbbbk', 'kbnnnbbbnbbk', '.kbnbbbbnnk.', '..kbbbbbbk..', '...kkkkkk...'],
  server: ['.kkkkkkkkkk.', '.kGGGGGGGGk.', '.kGnkkkkkGk.', '.kGGGGGGGGk.', '.kGckkkkkGk.', '.kGGGGGGGGk.', '.kGnkkkkkGk.', '.kGGGGGGGGk.', '.kGckkkkkGk.', '.kGGGGGGGGk.', '.kkkkkkkkkk.'],
  sofa: ['', '', '..kkkkkkkk..', '.kvvvvvvvvk.', 'kkvvvvvvvvkk', 'kVkvvvvvvkVk', 'kVkkkkkkkkVk', 'kVvvvvvvvvVk', 'kkkkkkkkkkkk', '.k........k.'],
  rug: ['', '', '', 'kkkkkkkkkkkk', 'krrrrrrrrrrk', 'krwwwwwwwwrk', 'krwrrrrrrwrk', 'krwwwwwwwwrk', 'krrrrrrrrrrk', 'kkkkkkkkkkkk'],
  fish: ['', '', '..kkkkk.....', '.kooooook..k', 'kookooooookk', 'kooooooooook', 'kooooooooookk', '.kooooook..k', '..kkkkk.....'],
  dot: ['', '', '...kkkkkk...', '..koooooook.', '.koooooooook', '.koywooooook', '.kooooooooook', '..koooooook.', '...kkkkkk...'],
  panel: ['', '.kkkkkkkkkk.', '.kbbbbbbbbk.', '.kbBbbbbBbk.', '.kbbbbbbbbk.', '.kbBbbbbBbk.', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', '..kk....kk..'],
  flag: ['k...........', 'kkkkkkkkkk..', 'kwkkwwkkwk..', 'kkwwkkwwkk..', 'kwkkwwkkwk..', 'kkkkkkkkkk..', 'k...........', 'k...........', 'k...........', 'k...........', 'kk..........'],
  warn: ['.....kk.....', '....kyyk....', '....kyyk....', '...kyykyk...', '...kyykyk...', '..kyyykyyk..', '..kyyykyyk..', '.kyyyyyyyyk.', '.kyyyykyyyk.', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk'],
  mail: ['', '', 'kkkkkkkkkkkk', 'kkwwwwwwwwkk', 'kwkwwwwwwkwk', 'kwwkwwwwkwwk', 'kwwwkkkkwwwk', 'kwwwwwwwwwwk', 'kkkkkkkkkkkk'],
  gem: ['', '..kkkkkkkk..', '.kccwcccccck', 'kkkkkkkkkkkk', '.kcccwcccck.', '..kcccwcck..', '...kccwck...', '....kcck....', '.....kk.....'],
  trash: ['....kkkk....', '.kkkkkkkkkk.', '.kggggggggk.', '.kkkkkkkkkk.', '..kgkgkgkk..', '..kgkgkgkk..', '..kgkgkgkk..', '..kgkgkgkk..', '..kgkgkgkk..', '..kkkkkkkk..'],
  plug: ['...k..k.....', '...k..k.....', '..kkkkkk....', '..kGGGGk....', '..kGGGGk....', '...kGGk.....', '....kk......', '....k.......', '.....kkk....', '........kk..'],
  cloud: ['', '', '....kkkk....', '..kkwwwwk...', '.kwwwwwwwkk.', 'kwwwwwwwwwwk', 'kwwwwwwwwwwk', '.kkkkkkkkkk.'],
  sun: ['.....y......', '.y...y...y..', '..y.kkk.y...', '...kyyyk....', 'yykyyyyykyy.', '...kyyyk....', '..y.kkk.y...', '.y...y...y..', '.....y......'],
  rain: ['', '...kkkk.....', '.kkggggkk...', 'kgggggggggk.', 'kgggggggggk.', '.kkkkkkkkk..', '..b..b..b...', '.b..b..b....', 'b..b..b.....'],
  bucket: ['', '..kkkkkkkk..', '.k........k.', 'kkkkkkkkkkkk', 'kbbbbbbbbbbk', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '..kbbbbbbk..', '..kbbbbbbk..', '..kkkkkkkk..'],
  antenna: ['.k........k.', 'k.k......k.k', '.k.k....k.k.', '...k.kk.k...', '.....kk.....', '.....kk.....', '....kGGk....', '....kGGk....', '...kGGGGk...', '..kkkkkkkk..'],
  link: ['', '', '.kkkk.......', 'k....k......', 'k..kkkkk....', 'k..k.k..k...', '.kkkkk..k...', '....k.kkkk..', '....k.....k.', '.....kkkkk..'],
  cap: ['', '', '...kkkkk....', '..kbbbbbk...', '.kbbbbbbbk..', '.kbbbbbbbkkk', '.kkkkkkkkbbk', '........kkk.'],
  glasses: ['', '', '', 'kkkkk..kkkkk', 'kcccckkkccck', 'kcccck.kccck', 'kcccck.kccck', '.kkkk...kkk.'],
  question: ['..kkkkkk....', '.kbbbbbbk...', 'kbbkkkkbbk..', '.kk....kbbk.', '......kbbk..', '.....kbbk...', '....kbbk....', '....kbbk....', '.....kk.....', '....kbbk....', '....kbbk....', '.....kk.....'],
  repeat: ['', '.kkkkkkkk.k.', 'k........kk.', 'k.......kkk.', 'k...........', '...........k', '.kkk.......k', '.kk........k', '.k.kkkkkkkk.'],
  cross: ['', 'kk......kk..', 'krk....krk..', '.krk..krk...', '..krkkrk....', '...krrk.....', '..krkkrk....', '.krk..krk...', 'krk....krk..', 'kk......kk..'],
  ff: ['', '', 'kk...kk.....', 'kbk..kbk....', 'kbbk.kbbk...', 'kbbbkkbbbk..', 'kbbk.kbbk...', 'kbk..kbk....', 'kk...kk.....'],
  play: ['', '', '.kk.........', '.kbk........', '.kbbk.......', '.kbbbk......', '.kbbk.......', '.kbk........', '.kk.........'],
  pause: ['', '', '.kkk..kkk...', '.kbk..kbk...', '.kbk..kbk...', '.kbk..kbk...', '.kbk..kbk...', '.kbk..kbk...', '.kkk..kkk...'],
  hook: ['......k.....', '......k.....', '......k.....', '......k.....', '......k.....', '......k.....', '..k...k.....', '..kk..k.....', '...kkk......', '............'],
};
const EMO_RE = /[\u{1F1E6}-\u{1F1FF}]{2}|(?:[\u{1F000}-\u{1FAFF}☀-➿⬀-⯿⏩-⏿⌚⌛⌨](?:️)?(?:‍[\u{1F000}-\u{1FAFF}☀-➿](?:️)?)*)/gu;
const EMO_KEEP = new Set(['★', '✔', '✖', '✕', '✓', '☰', '▾', '▸', '▶', '✦']);
const PXURL = {};
function pxIcon(name) {   // "pa:icon:colour" = Pixelarticons glyph in a game colour; anything else = our own colour pixel art
  if (PXURL[name]) return PXURL[name];
  let svg;
  if (name.startsWith('pa:')) { const [, n, c] = name.split(':'); svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" shape-rendering="crispEdges"><path d="${PA[n]}" fill="${PA_COL[c] || c}"/></svg>`; }
  else {
    const g = ICONS[name] || ICONS.star, off = Math.floor((12 - g.length) / 2); let r = '';
    g.forEach((row, y) => [...row].forEach((ch, x) => { const c = PXPAL[ch]; if (c && x < 12) r += `<rect x="${x}" y="${y + off}" width="1.04" height="1.04" fill="${c}"/>`; }));
    svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12" shape-rendering="crispEdges">${r}</svg>`;
  }
  return PXURL[name] = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}
const emoName = m => EMOJI[m] || EMOJI[m.replace(/️/g, '')] || EMOJI[m + '️'];
const stripEmoji = s => s.replace(EMO_RE, m => EMO_KEEP.has(m) ? m : '').replace(/^\s+/, '');
const trDone = x => { const n = document.createTextNode(x); TRX.done.set(n, x); return n; };
function iconize(root) {
  if (!root) return;
  if (root.nodeType === 3) { if (root.parentNode) iconize(root.parentNode); return; }
  if (root.nodeType !== 1 || root.closest?.('svg,script,style')) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
  while (w.nextNode()) { const t = w.currentNode; EMO_RE.lastIndex = 0; if (EMO_RE.test(t.nodeValue)) nodes.push(t); }
  for (const t of nodes) {
    const par = t.parentNode; if (!par) continue;
    if (/^(OPTION|TITLE|TEXTAREA|SCRIPT|STYLE)$/.test(par.nodeName)) { t.nodeValue = stripEmoji(t.nodeValue); continue; }
    const s = t.nodeValue, frag = document.createDocumentFragment(); let last = 0; EMO_RE.lastIndex = 0;
    for (const m of s.matchAll(EMO_RE)) {
      if (EMO_KEEP.has(m[0])) continue;
      if (m.index > last) frag.append(trDone(s.slice(last, m.index)));
      const n = emoName(m[0]);
      if (n) { const el = document.createElement('i'); el.className = 'px px-' + n.replace(/[^a-z0-9-]/gi, '-'); el.style.backgroundImage = pxIcon(n); el.setAttribute('aria-hidden', 'true'); frag.append(el); }
      last = m.index + m[0].length;
      if (!n && s[last] === ' ') last++;   // unknown symbols (like flags) disappear with their space
    }
    if (last === 0) continue;
    if (last < s.length) frag.append(trDone(s.slice(last)));
    par.replaceChild(frag, t);
  }
}
new MutationObserver(ms => { for (const m of ms) { if (m.type === 'characterData') { trNode(m.target); iconize(m.target); } else m.addedNodes.forEach(n => { trNode(n); iconize(n); }); } })
  .observe(document.body, { childList: true, subtree: true, characterData: true });
trNode(document.body); iconize(document.body);
if (typeof FW_MODEL !== 'undefined') { FW_MODEL.applyLabels(); FW_MODEL.syncSurfaces(); }

// =====================================================================
// LOOP
// =====================================================================
function simStep(dt, economy = true) {
  const mins = dt * minPerSec(), h = mins / 60;
  S.min += mins;
  // 服务端模式：只跑表现，不跑经济。现金、订单、经营日一律由服务端结算，
  // 本地这段仅负责角色走动、杯子、外卖、飘字等画面。
  if (economy) S.pipeline = Math.min(400, S.pipeline + leadsPerDay() / 9 * h);
  actors.forEach(a => a.update(dt, h));
  actors.filter(a => a.gone && a.emp.visitor).forEach(finishVisit);
  actors = actors.filter(a => !a.gone);
  meetingTick(dt);
  timers.forEach(t => { if ((t.t -= dt) <= 0) t.f(); }); timers = timers.filter(t => t.t > 0);
  floats.forEach(f => { f.t -= dt; f.h += .55 * dt; }); floats = floats.filter(f => f.t > 0);
  if (economy) { if ((pickT -= dt) <= 0) { pickT = rand(12, 26); spawnPick(); } }
  if ((feedT -= dt) <= 0) { feedT = rand(14, 28); if (economy) autoPost(); }
  // [已注释] 停用主动弹窗说教；如需引导性提示可再启用。
  // if ((tipT -= dt) <= 0) { tipT = 7; tipCheck(); }
  if (economy && S.min >= 18 * 60) endDay();
}
function deskOwner(id) { return actors.find(a => !a.gone && a.task !== 'leave' && a.emp.desk === id); }
let last = performance.now(), uiT = 0, shadowTick = 0, lastInput = 0;
// 功耗门控：无上限的 rAF 在高刷屏（ProMotion 120Hz）上满帧重绘，是这块 3D 最主要的耗电来源。
// 满载（最近 2 秒有输入、镜头飞行、建造模式、飘字、有人在走）30fps 足够平滑；
// 完全静止降到 10fps；服务端模式右侧抽屉打开时 3D 只是背景骨架，固定 15fps。
// 低帧率下 real 上限放宽到 .15，世界时长仍按真实时间累计——经济结算与动画速度都不受影响。
const markInput = () => { lastInput = performance.now(); };
addEventListener('pointerdown', markInput, {passive: true});
addEventListener('pointermove', markInput, {passive: true});
addEventListener('wheel', markInput, {passive: true});
addEventListener('keydown', markInput);
function frameBudgetMs(tUp, homeOpen) {
  if (typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled && !document.body.classList.contains('server-panel-closed')) return 1000 / 15;
  if (tUp || homeOpen) return 1000 / 30;
  const active = performance.now() - lastInput < 2000 || cam.goal || build.on || nightT > 0 || floats.length
    || actors.some(a => !a.gone && a.task !== 'desk');
  return active ? 1000 / 30 : 1000 / 10;
}
function frame(now) {
  requestAnimationFrame(frame);
  const homeOpen = !document.getElementById('home').hidden, tUp = titleOpen();
  if (now - last < frameBudgetMs(tUp, homeOpen) - 1) return;
  const real = Math.min(.15, (now - last) / 1000); last = now;
  if (S) {
    const blocked = tUp || !guideEl.hidden || paused || build.on || !document.getElementById('modal').hidden || homeOpen || S.over || mentorHolds();
    // 服务端模式下 S 只是渲染骨架：不结算、不推进经营日，只驱动画面。
    const serverMode = typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled;
    if (!blocked) simStep(real * speed, !serverMode);
    if (!tUp && (uiT -= real) <= 0) { uiT = .25; if (dirty) render(); else refresh(); }
  }
  mentorTick(real);
  if (nightT > 0) nightT -= real;
  const night = nightT > 0 ? Math.min(1, nightT / .6) : 0;
  const sceneView = typeof FWUI !== 'undefined' ? FWUI.scene() : null;
  const hasSession = sceneView ? sceneView.hasSession : !!S;
  const ov = document.getElementById('dayov'), ovT = ovText || (hasSession ? 'Day ' + (sceneView ? sceneView.day : S.day) : '');
  ov.style.opacity = hasSession ? night : 0; if (hasSession && night > 0 && ov.textContent !== ovT) ov.textContent = ovT;
  if (gl) {
    // 【UI 适配层 Step 1｜#scene 帧投影解耦】
    // 怎么考虑：主渲染循环每帧原本直接读取 S / S.day / S.min / MENU_ST；
    // 做了什么改变：通过 FWUI.scene() 取当前应渲染的场景状态、时刻（min）与天数文本；
    // 为什么：3D 办公室场景与昼夜光照不再强耦合 FW 模拟器内部字段，Phase 3 可直接驱动。
    const st = sceneView ? sceneView.worldState : (tUp || !S ? MENU_ST : S), t = now / 1000;
    const scMin = sceneView ? sceneView.min : (tUp ? 960 : S ? S.min : 760);
    if (worldDirty || builtFor !== st) { buildWorld(st); worldDirty = false; builtFor = st; }
    if (homeOpen || tUp) cam.yaw += real * (tUp ? .03 : .05);
    keyCam(real);
    if (cam.goal) {
      const k = 1 - Math.exp(-real * 4); ['x', 'z', 'dist'].forEach(p => cam[p] += (cam.goal[p] - cam[p]) * k);
      if (Math.abs(cam.goal.x - cam.x) + Math.abs(cam.goal.z - cam.z) + Math.abs(cam.goal.dist - cam.dist) < .05) cam.goal = null;
    }
    if (!tUp) followTick(real);   // 跟随视角在相机落位前微调目标
    if (tUp && ui.titleBg !== 'tower') cinemaTick(); else { applyCam(); cineLast = 0; }
    if (tUp) { const pt = innerHeight > innerWidth; camera.setViewOffset(innerWidth, innerHeight, pt ? 0 : -innerWidth * .17, pt ? innerHeight * .22 : 0, innerWidth, innerHeight); }   // keep the office clear of the title menu
    else if (camera.view && camera.view.enabled) camera.clearViewOffset();
    walls.forEach(w => { const target = w.test() ? .1 : 1; w.g.scale.y += (target - w.g.scale.y) * Math.min(1, real * 8); });
    const iw = (build.on || ui.wallsDown) && !tUp ? .12 : 1;
    (dyn.iwalls || []).forEach(g => { g.scale.y += (iw - g.scale.y) * Math.min(1, real * 8); });
    dayLight(scMin, night);
    darkTick(real);   // 破产熄灯演出：独立于 sim 推进，任何画面状态下都能走完
    drawBoard(); drawClock(scMin);
    chars.visible = !tUp; menuChars.visible = tUp;
    if (tUp) { crewTick(t, real); }
    dyn.grid.visible = build.on; dyn.doorMark.visible = build.on;
    dyn.leds.forEach(l => l.visible = Math.sin(t * 3) > 0);
    const outage = S && !tUp && FWX.outageDay === S.day;   // 宕机当天：屏幕花屏闪红（纯表现）
    Object.entries(deskViz).forEach(([id, dv]) => {
      const own = tUp ? crewDesk[id] : S && deskOwner(+id), on = own && own.state === 'idle' && own.task === 'desk' && !FWX.dark;
      dv.screen.material = outage && Math.sin(t * 12) > 0 ? scrErr : on ? scrOn : scrOff;
      dv.mug.visible = !!own && !FWX.dark; if (own) dv.mug.material.color.set(ROLES[own.emp.role].c);
    });
    Object.entries(dyn.balls).forEach(([fid, ball]) => {
      const ps = POIS.filter(p => p.fid === +fid), ok = p => p && p.busy && p.busy.state === 'idle' && p.busy.task === 'break';
      if (S && !tUp && ps.length === 2 && ok(ps[0]) && ok(ps[1])) {
        const tt = (now / 700) % 2, k = tt < 1 ? tt : 2 - tt, [a, b] = ps.map(p => [p.tile[0] + .5, p.tile[1] + .5]);
        const x = a[0] + (b[0] - a[0]) * (.15 + k * .7), z = a[1] + (b[1] - a[1]) * (.15 + k * .7);
        ball.position.set(x, .82 + Math.abs(Math.sin(k * Math.PI * 2)) * .4, z);
      } else ball.position.y = -5;
    });
    if (S && !tUp) { syncChars(); actors.forEach(a => a.mesh && updateChar(a, t, real)); overlays(); streetTick(t, real); fxTick(t, real); if (typeof FW_SCENE_MARKET !== 'undefined') FW_SCENE_MARKET.tick(t, real); }
    if (street) street.g.visible = !tUp;
    // shadows refresh every other frame: about half the GPU work, invisible at 60 fps
    gl.shadowMap.autoUpdate = false; shadowTick = (shadowTick + 1) % 2; if (shadowTick === 0 || worldDirty) gl.shadowMap.needsUpdate = true;
    gl.render(scene, camera);
  }
}
addEventListener('beforeunload', save);
setInterval(save, 15000);
(() => {   // resume the last project, or open the menu
  if (typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled) { FW_SERVER.start(); return; }
  // 存档落盘（方案 A）：启动先对齐磁盘——本地无档而磁盘有档则恢复（换浏览器/清缓存进度不丢），
  // 然后再走原有标题/续档流程。恢复失败不影响游戏（localStorage 仍是可用缓存）。
  const boot = () => { syncMenus(); applyGfx();
  document.getElementById('langSlot').innerHTML = langSelect('mLang');
  document.getElementById('mLang').onchange = ev => setLang(ev.target.value);
  showTitle();
  let resume = ''; try { resume = sessionStorage.getItem('fw-resume'); sessionStorage.removeItem('fw-resume'); } catch (e) { }
  if (resume && lastGame()) document.querySelector('#tbtns [data-t=continue]')?.click();
  const deep = new URLSearchParams(location.search);
  track(location.pathname + (deep.has('try') ? '?try' : deep.has('daily') ? '?daily' : ''));
  if (resume && lastGame()) return;
  // [已注释] 原深链接 ?daily 直接弹出 FW 每日三选一猜生死；原因：已停用 Daily 副玩法
  if (deep.has('try')) quickPanel(); /* else if (deep.has('daily')) dailyPanel(); */ else if (!ui.splashSeen) playSplash();
  };
  (typeof FW_SYNC !== 'undefined' && FW_SYNC.restore ? FW_SYNC.restore().catch(() => false) : Promise.resolve(false)).then(() => boot(), () => boot());
})();
// 两种模式都要渲染 3D：服务端模式只是不跑经济，不影响画面。
requestAnimationFrame(frame);

