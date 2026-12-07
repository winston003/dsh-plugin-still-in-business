// Layer 3f (Coroner): 验尸官只提问——复盘不给结论，只从冻结 receipt 的候选池里挑 3 个问题问玩家。
// =====================================================================
// 宪法（方向G-Agent/04-愿望书C，owner 已点头两前置）：
//   - 不评价、不反事实、不给建议（旧"下一步/What to take away"块已删）；
//   - 每问必须引用存在的条目（假设键 / stress.tornado / lessons 时间戳 / real 记录）；
//   - LLM 只能从候选池选（fw-voice.js），池外 ID 或弄丢数字的措辞一律判非法 → 降级固定优先级；
//   - 回答只进复盘单与"上一局你说"卡片，不计分、不改变下一局任何初始条件；
//   - 快照冻结进 FWX（不入档）；跨局携带只有玩家自己写的话。
// 硬约定：只读 S；运行时状态放 FWX；新 UI 词条走 i18n 词典。
// =====================================================================
const FW_CORONER = (() => {
  // ---------- 问题模板（模板即 i18n 词典键，{} 占位与 v 数组按序对应；prio 小者优先） ----------
  const T = {
    stress:   ['🎯 {} — your stress test tied {}% of the survival gap to it. What did you change after that day?', 0],
    untested: ['You never spent a cent testing {}. It ended up far from what you assumed. What made you trust the first guess?', 1],
    drift:    ['You assumed {} was {}–{}. It was {}. On which day did you first doubt it?', 2],
    lesson:   ['The game flagged "{}" on day {}. What did you do about it at the time?', 3],
    realdata: ['On day {} you recorded real data — {} = {}. Which decision did you change after that?', 4],
    noStress: ['You reached day {} without ever running a stress test. What were you afraid it would say?', 5],
  };
  const PLACEHOLDER = 'Your answer (stays in your receipt)';
  const SKIP_NOTE = 'Leave an answer blank to skip it. Skipping costs nothing.';
  const CARRY_KEY = 'fw-coroner-carry';
  const DRAFT_KEY = 'fw-coroner-draft';

  // ---------- 纯函数区（node 单测经 _test 直测；不碰 DOM） ----------
  const fill = (tpl, vals) => { let i = 0; return String(tpl).replace(/\{\}/g, () => String(vals[i++] ?? '')); };
  const canonNums = s => (String(s).match(/\d+(?:\.\d+)?/g) || []).sort().join(',');
  // LLM 改写行不得弄丢代码给的数字（宪法：LLM 不产生数字，只能搬运）
  const lineOk = (line, canon) => canonNums(canon).split(',').filter(Boolean).every(n => String(line || '').includes(n));

  // 候选池：只引用存在的条目。rc = 冻结快照，meta = ASSUME 子集，metaLessons = LESSONS 子集
  function buildPool(rc, meta, metaLessons, keys) {
    const out = [];
    const driftOff = k => {
      const A = meta[k], t = rc.truth[k], lo = rc.prior[k][0], hi = rc.prior[k][1];
      if (!(hi > lo * 1.02 + 1e-6) && !A.abs) return null;   // 区间退化（与 truthRows 同口径）
      const mid = A.log ? Math.sqrt(lo * hi) : (lo + hi) / 2;
      return A.log ? Math.abs(Math.log(t / mid)) : Math.abs(t - mid) / Math.max(Math.abs(mid), 1e-6);
    };
    const outside = k => { const t = rc.truth[k], lo = rc.prior[k][0], hi = rc.prior[k][1]; return t < lo * .98 || t > hi * 1.02; };
    keys.forEach(k => {
      const A = meta[k], o = driftOff(k);
      if (o == null || !outside(k)) return;
      if (!rc.src[k]) out.push({ id: 'untested:' + k, k, prio: T.untested[1], tpl: T.untested[0], off: o, v: [A.ic + ' ' + A.n] });
      else out.push({ id: 'drift:' + k, k, prio: T.drift[1], tpl: T.drift[0], off: o, v: [A.ic + ' ' + A.n, A.f(rc.prior[k][0]), A.f(rc.prior[k][1]), A.f(rc.truth[k])] });
      const r = rc.real && rc.real[k];
      if (r) out.push({ id: 'realdata:' + k, k, prio: T.realdata[1], tpl: T.realdata[0], off: o, v: [r.d, A.ic + ' ' + A.n, A.f(r.v)] });
    });
    const tor = rc.stress && rc.stress.tornado && rc.stress.tornado[0];
    if (tor && meta[tor.k] && Math.abs(tor.rho) >= .2)
      out.push({ id: 'stress_top', k: tor.k, prio: T.stress[1], tpl: T.stress[0], off: Math.abs(tor.rho), v: [meta[tor.k].ic + ' ' + meta[tor.k].n, Math.round(tor.rho * tor.rho * 100)] });
    else if (!rc.stress || !rc.stress.tornado || !rc.stress.tornado.length)
      out.push({ id: 'noStress', k: null, prio: T.noStress[1], tpl: T.noStress[0], off: 0, v: [rc.day] });
    Object.entries(rc.lessons || {}).forEach(([key, d]) => {
      const L = metaLessons && metaLessons[key];
      if (typeof d === 'number' && L) out.push({ id: 'lesson:' + key, k: null, prio: T.lesson[1], tpl: T.lesson[0], off: 0, v: [L[0], d] });
    });
    return out;
  }

  // 无钥匙固定优先级：prio 升序、off 降序；同假设的"证据族"问（没测过/漂移/真实数据）只留最尖一问，
  // 死因问（stress_top）、没测压（noStress）、教训（lesson）不参与去重——它们问的是另一件事。
  function pickPriority(pool, n = 3) {
    const seen = new Set(), out = [];
    const fam = q => /^(untested|drift|realdata):/.test(q.id) ? q.k : null;
    pool.slice().sort((a, b) => a.prio - b.prio || b.off - a.off).forEach(q => {
      const f = fam(q);
      if (f && seen.has(f)) return;
      if (f) seen.add(f);
      out.push(q);
    });
    return out.slice(0, n);
  }

  // AI 挑题校验：ID 必须在池内且数字不得丢失；任何非法 → 全量回退固定优先级
  function validatePicks(picks, pool, canonOf) {
    const byId = {}; pool.forEach(q => { byId[q.id] = q; });
    const ok = (picks || []).filter(p => p && byId[p.id] && lineOk(p.line, canonOf(byId[p.id])));
    return { ok, illegal: (picks || []).length - ok.length };
  }

  const carryExtract = qa => (qa || []).filter(x => x && x.a && String(x.a).trim()).map(x => ({ q: x.q, a: String(x.a).trim() }));   // 跨局只带原话

  function receiptBody(c) {
    const qa = c.qs.map((q, i) => { const a = (c.qa[i] || '').trim(); return { q: fill(q.tpl, q.v), line: c.picked && c.picked[i] ? c.picked[i].line : null, a: a || null }; });
    const stats = { dwell_s: Math.max(0, Math.round((Date.now() - c.openedAt) / 1000)), answer_chars: qa.reduce((s, x) => s + (x.a ? x.a.length : 0), 0) };
    return {
      fmt: 'sib-receipt/1',
      game: { name: c.rc.name, day: c.rc.day, customers: c.rc.customers, seed: c.rc.seed, profile: c.rc.profile, cash: c.rc.cash, preset: c.rc.preset },
      truth: { prior: c.rc.prior, truth: c.rc.truth, known: c.rc.known, src: c.rc.src, real: c.rc.real },
      evidence: c.rc.evidence,
      lessons: c.rc.lessons,
      stress: c.rc.stress,
      coroner: { pool_ids: c.pool_ids, picked_by: c.voice.picked_by, illegal_rejected: c.voice.illegal, voice_error: c.voice.error, qa, stats },
      voice: { calls: c.voiceBudget.calls, chars: c.voiceBudget.chars, caps: (typeof FW_VOICE !== 'undefined' ? FW_VOICE.CAP : null) },
      exported_at: new Date().toISOString(),
    };
  }

  // ---------- 浏览器侧 ----------
  function init() {
    if (typeof S === 'undefined' || !S || !S.idea || !S.idea.truth) return null;
    const id = S.idea;
    const rc = JSON.parse(JSON.stringify({
      name: S.name, day: S.day, customers: S.customers, seed: id.seed, profile: S.profile, cash: S.cash, preset: S.preset,
      prior: id.prior, truth: id.truth, known: id.known, src: id.src, real: id.real,
      evidence: (id.evidence || []).slice(0, 12), lessons: id.lessons || {}, stress: id.stress || null,
    }));
    const keys = AKEYS.slice();
    const meta = {}; keys.forEach(k => { const A = ASSUME[k]; meta[k] = { n: A.n, ic: A.ic, f: A.f, abs: A.abs, log: A.log }; });
    const metaLessons = {}; Object.entries(LESSONS || {}).forEach(([k, L]) => { metaLessons[k] = [L[0], L[1]]; });
    const pool = buildPool(rc, meta, metaLessons, keys);
    const budget = { calls: 0, chars: 0 };
    FWX.coroner = {
      rc, meta, keys, metaLessons, pool, pool_ids: pool.map(q => q.id),
      qs: pickPriority(pool, 3), qa: [null, null, null], picked: null,
      voice: { picked_by: 'priority', illegal: 0, error: null }, voiceBudget: budget,
      openedAt: Date.now(),
    };
    // 同一局刷新回来：找回刚打的草稿
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
      if (d && d.gid === S.id && d.qa) FWX.coroner.qa = d.qa.slice(0, 3);
    } catch (e) { /* 无草稿 */ }
    return FWX.coroner;
  }

  const canon = q => fill(q.tpl, q.v);

  function qHTML(q, i) {
    const val = (FWX.coroner.qa[i] || '').replace(/"/g, '&quot;');
    return `<div class="${i === 0 ? 'risk' : 'award'}"><span class="ai">${i === 0 ? '🎯' : '❓'}</span><div><b>${esc(canon(q))}</b>`
      + `<br><textarea data-cor-a="${i}" maxlength="280" placeholder="${esc(PLACEHOLDER)}">${val}</textarea></div></div>`;
  }

  function voiceHTML() {
    if (typeof FW_VOICE === 'undefined') return '';
    if (!FW_VOICE.available()) return `<details class="sec"><summary>🔑 Voice (optional)</summary>`
      + `<p class="note">Paste any OpenAI-compatible endpoint. Everything stays in your browser; the game plays the same without it.</p>`
      + `<input type="text" id="cor-base" placeholder="https://api.openai.com/v1">`
      + `<input type="text" id="cor-key" placeholder="API Key" style="margin-top:4px">`
      + `<input type="text" id="cor-model" placeholder="Model" style="margin-top:4px">`
      + `<button data-cor-act="voice-save" style="margin-top:6px;width:100%">Save</button></details>`;
    if (FWX.coroner.picked) return '';
    return `<button data-cor-act="ai-pick" style="margin-top:6px;width:100%">🤖 Let AI pick &amp; rephrase</button>`;
  }

  function sectionHTML() {
    if (!FWX.coroner || !FWX.coroner.qs.length) return '';
    return '<div class="cat">The coroner asks</div>'
      + FWX.coroner.qs.map((q, i) => qHTML(q, i)).join('')
      + `<p class="note">${esc(SKIP_NOTE)}</p>` + voiceHTML();
  }

  function refreshQuestions() {
    const box = document.getElementById('cor-qs');
    if (box && FWX.coroner) box.innerHTML = FWX.coroner.qs.map((q, i) => qHTML(q, i)).join('')
      + `<p class="note">${esc(SKIP_NOTE)}</p>` + voiceHTML();
  }

  function exportReceipt() {
    const c = FWX.coroner;
    const rec = receiptBody(c || { rc: {}, qs: [], qa: [], voice: { picked_by: 'none', illegal: 0, error: null }, voiceBudget: { calls: 0, chars: 0 }, openedAt: Date.now() });
    if (typeof copyText === 'function') copyText(JSON.stringify(rec, null, 2), 'Receipt');
    try { localStorage.setItem(CARRY_KEY, JSON.stringify({ from: c && c.rc.name || '', items: carryExtract(rec.coroner.qa) })); } catch (e) { /* 私隐模式 */ }
    return rec;
  }

  async function aiPick() {
    const c = FWX.coroner;
    if (!c || typeof FW_VOICE === 'undefined' || !FW_VOICE.available()) return;
    const lang = typeof LANG !== 'undefined' ? LANG : 'en';
    const sys = 'You are the postmortem coroner of a business simulation. Pick exactly 3 questions from the given pool and rephrase each in language code "' + lang + '", max 22 words each. Rules: keep every number and fact exactly as given; no advice, no evaluation, no counterfactuals, no new numbers. Output strict JSON: {"picks":[{"id":"<pool id>","line":"<rephrased question>"}]}.';
    const user = JSON.stringify({ pool: c.qs.map(q => ({ id: q.id, q: canon(q) })), context: { day: c.rc.day, cash_left: c.rc.cash, customers: c.rc.customers } });
    try {
      const raw = await FW_VOICE.chat([{ role: 'system', content: sys }, { role: 'user', content: user }], { maxTokens: 900, json: true });
      let parsed; try { parsed = JSON.parse(raw); } catch (e) { parsed = null; }
      const picks = parsed && parsed.picks;
      const canonOf = q => canon(q);
      const v = validatePicks(picks, c.qs, canonOf);
      c.voice.illegal += v.illegal;
      if (v.ok.length === c.qs.length) { c.picked = v.ok; c.voice.picked_by = 'ai'; }
      else { c.voice.error = 'ai picks rejected: ' + v.illegal + ' illegal'; }   // 降级：保持固定优先级，不重试
    } catch (e) { c.voice.error = String(e.message || e); }
    refreshQuestions();
  }

  function saveVoice() {
    if (typeof FW_VOICE === 'undefined') return;
    const g = id => { const el = document.getElementById(id); return el ? el.value.trim() : ''; };
    FW_VOICE.saveCfg({ base: g('cor-base'), key: g('cor-key'), model: g('cor-model') });
    refreshQuestions();
  }

  function carryCard() {
    if (typeof S === 'undefined' || !S) return;
    let c; try { c = JSON.parse(localStorage.getItem(CARRY_KEY) || 'null'); } catch (e) { return; }
    if (!c || !c.items || !c.items.length) return;
    try {
      if (localStorage.getItem('fw-coroner-carry-seen') === S.id) return;
      localStorage.setItem('fw-coroner-carry-seen', S.id);
    } catch (e) { return; }
    const div = document.createElement('div');
    div.setAttribute('data-cor-carry', '1');
    div.style.cssText = 'position:fixed;left:12px;bottom:12px;z-index:60;max-width:300px;background:var(--card,#fff);color:var(--ink,#111);border:1px solid var(--line,#ccc);border-radius:12px;padding:10px 12px;font:inherit;font-size:12.5px;box-shadow:0 6px 18px rgba(0,0,0,.12)';
    div.innerHTML = `<b>📜 You said last time</b><button data-cor-act="carry-close" style="float:right;border:0;background:none;cursor:pointer;color:inherit;font:inherit">×</button>`
      + c.items.slice(0, 3).map(it => `<p style="margin:6px 0 0"><b>${esc(it.q)}</b><br>${esc(it.a)}</p>`).join('')
      + `<p class="note" style="margin:6px 0 0">— ${esc(c.from || '')}</p>`;
    document.body.appendChild(div);
  }

  // 事件委托：回答即存草稿（防丢）；按钮按 data-cor-act 分发
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('input', e => {
      const t = e.target && e.target.getAttribute && e.target.getAttribute('data-cor-a');
      if (t == null || !FWX.coroner) return;
      FWX.coroner.qa[+t] = e.target.value;
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify({ gid: S && S.id, qa: FWX.coroner.qa })); } catch (err) { /* 私隐模式 */ }
    });
    document.addEventListener('click', e => {
      const el = e.target.closest && e.target.closest('[data-cor-act]');
      if (!el) return;
      const act = el.getAttribute('data-cor-act');
      if (act === 'voice-save') saveVoice();
      else if (act === 'ai-pick') aiPick();
      else if (act === 'carry-close') { const d = el.closest('[data-cor-carry]'); if (d) d.remove(); }
    });
  }

  return { init, sectionHTML, exportReceipt, carryCard, _test: { T, PLACEHOLDER, SKIP_NOTE, fill, lineOk, buildPool, pickPriority, validatePicks, carryExtract, receiptBody } };
})();
