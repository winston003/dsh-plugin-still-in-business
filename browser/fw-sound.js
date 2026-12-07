// Layer 3d: Web Audio synthesized SFX & music.
// =====================================================================
// SOUND: effects and music are synthesized with Web Audio (nothing to download)
// =====================================================================
ui.sfx ??= .7; ui.music ??= .45;
const AU = { ctx: null, last: {}, big: 0, next: 0, step: 0 };
function audioInit() {
  if (AU.ctx) { if (AU.ctx.state === 'suspended') AU.ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try { AU.ctx = new AC(); } catch { return; }
  const c = AU.ctx, comp = c.createDynamicsCompressor();
  comp.connect(c.destination);
  AU.sfx = c.createGain(); AU.sfx.connect(comp);
  AU.mus = c.createGain(); AU.lp = c.createBiquadFilter(); AU.lp.type = 'lowpass'; AU.lp.frequency.value = 2600;
  AU.mus.connect(AU.lp); AU.lp.connect(comp);
  const dl = c.createDelay(), fb = c.createGain(), wet = c.createGain();   // a soft echo gives the music some room
  dl.delayTime.value = .36; fb.gain.value = .3; wet.gain.value = .25;
  AU.mus.connect(dl); dl.connect(fb); fb.connect(dl); dl.connect(wet); wet.connect(AU.lp);
  AU.noise = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = AU.noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  audioLevels();
  AU.next = c.currentTime + .15;
  setInterval(musicTick, 90);
}
['pointerdown', 'keydown'].forEach(ev => addEventListener(ev, audioInit, { capture: true, passive: true }));
function audioLevels() {
  if (AU.ctx) { AU.sfx.gain.value = ui.sfx; AU.mus.gain.value = ui.music * .55; }
  const m = document.getElementById('muteBtn'); m.textContent = ui.sfx || ui.music ? '🔊' : '🔇'; m.classList.toggle('on', !(ui.sfx || ui.music));
  document.querySelectorAll('#volSfx,#tVolSfx').forEach(el => el.value = ui.sfx); document.querySelectorAll('#volMus,#tVolMus').forEach(el => el.value = ui.music);
}
function toggleMute() {
  if (ui.sfx || ui.music) { ui.prevVol = [ui.sfx, ui.music]; ui.sfx = 0; ui.music = 0; }
  else [ui.sfx, ui.music] = ui.prevVol && (ui.prevVol[0] || ui.prevVol[1]) ? ui.prevVol : [.7, .45];
  audioInit(); audioLevels(); saveUI();
}
document.getElementById('muteBtn').onclick = toggleMute;
document.getElementById('volSfx').oninput = e => { ui.sfx = +e.target.value; audioLevels(); saveUI(); sfx('coin'); };
document.getElementById('volMus').oninput = e => { ui.music = +e.target.value; audioLevels(); saveUI(); };
audioLevels();

function tone(t, f, dur, { type = 'sine', vol = .2, att = .005, f2 = 0, lp = 0, out = AU.sfx } = {}) {
  const c = AU.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  let n = o; if (lp) { const fl = c.createBiquadFilter(); fl.type = 'lowpass'; fl.frequency.value = lp; o.connect(fl); n = fl; }
  n.connect(g); g.connect(out); o.start(t); o.stop(t + dur + .05);
}
function noise(t, dur, { vol = .2, f = 4000, type = 'highpass', out = AU.sfx } = {}) {
  const c = AU.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = AU.noise; fl.type = type; fl.frequency.value = f;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
  s.connect(fl); fl.connect(g); g.connect(out); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
}
const mtof = m => 440 * Math.pow(2, (m - 69) / 12);
const arp = (t, notes, gap, o) => notes.forEach((f, i) => tone(t + i * gap, f, o.dur || .25, o));
const SFX = {
  click:  t => tone(t, 1100, .04, { type: 'triangle', vol: .07 }),
  open:   t => { tone(t, 520, .08, { type: 'triangle', vol: .1 }); tone(t + .05, 780, .1, { type: 'triangle', vol: .09 }); },
  close:  t => { tone(t, 700, .07, { type: 'triangle', vol: .08 }); tone(t + .04, 470, .09, { type: 'triangle', vol: .07 }); },
  note:   t => tone(t, 880, .18, { type: 'sine', vol: .12, f2: 990 }),
  pop:    t => tone(t, 380, .14, { vol: .16, f2: 760 }),
  // 成交音：短时间连续成交沿五声音阶逐级升调（连击爽感；参数是 AU.coinN）
  coin:   (t, combo = 0) => { const st = [0, 2, 4, 7, 9][combo % 5] + 12 * Math.floor(combo / 5); tone(t, 1319 * Math.pow(2, st / 12), .07, { type: 'square', vol: .045, lp: 5000 }); tone(t + .065, 1760 * Math.pow(2, st / 12), .22, { type: 'square', vol: .045, lp: 5000 }); },
  cash:   t => { arp(t, [1047, 1319, 1568], .06, { type: 'triangle', vol: .11, dur: .2 }); noise(t + .17, .25, { vol: .07, f: 6000 }); },
  good:   t => arp(t, [523, 659, 784], .07, { type: 'triangle', vol: .1 }),
  bad:    t => { tone(t, 330, .22, { type: 'sawtooth', vol: .06, lp: 1200 }); tone(t + .14, 247, .32, { type: 'sawtooth', vol: .06, lp: 1000 }); },
  deny:   t => tone(t, 170, .15, { type: 'square', vol: .05, lp: 900 }),
  pick:   t => arp(t, [784, 988, 1175, 1568], .045, { vol: .11, dur: .18 }),
  place:  t => { tone(t, 150, .14, { vol: .28, f2: 65 }); noise(t, .07, { vol: .1, f: 1400, type: 'lowpass' }); },
  lift:   t => tone(t, 300, .1, { vol: .13, f2: 540 }),
  rotate: t => tone(t, 600, .06, { type: 'triangle', vol: .09, f2: 820 }),
  hire:   t => arp(t, [392, 523, 659], .1, { type: 'triangle', vol: .11 }),
  launch: t => { tone(t, 180, .55, { type: 'sawtooth', vol: .04, f2: 900, lp: 2000 }); noise(t, .55, { vol: .05, f: 900 }); arp(t + .45, [523, 659, 784, 1047], .08, { type: 'triangle', vol: .11, dur: .35 }); },
  fanfare: t => { [[523, 0], [659, .1], [784, .2], [1047, .32]].forEach(([f, d]) => { tone(t + d, f, .4, { type: 'square', vol: .04, lp: 3000 }); tone(t + d, f / 2, .4, { type: 'triangle', vol: .07 }); }); [1047, 1319, 1568].forEach(f => tone(t + .45, f, .9, { type: 'triangle', vol: .06 })); },
  day:    t => [659, 523].forEach((f, i) => tone(t + i * .22, f, .7, { vol: .13 })),   // ding-dong
  blip:   t => tone(t, rand(480, 640), .035, { type: 'square', vol: .028, lp: 2400 }),
  door:   t => { tone(t, 988, .16, { type: 'triangle', vol: .1 }); tone(t + .18, 659, .3, { type: 'triangle', vol: .1 }); },   // 前台门铃：叮——咚（VIP/新员工进门）
  thud:   t => { tone(t, 120, .12, { vol: .2, f2: 55 }); noise(t, .05, { vol: .1, f: 500, type: 'lowpass' }); },   // 关门声（有人离开）
  dirge:  t => { [[330, 0], [262, .3], [220, .6], [165, .95]].forEach(([f, d]) => { tone(t + d, f, .5, { type: 'sawtooth', vol: .05, lp: 1400 }); tone(t + d, f / 2, .55, { type: 'triangle', vol: .08 }); }); tone(t + 1.25, 82, 1.7, { type: 'triangle', vol: .1, att: .25 }); },   // 破产终止式
};
const BIG = { fanfare: 1, launch: 1, cash: 1, hire: 1, pick: 1 };
function sfx(name) {
  const c = AU.ctx; if (!c || !ui.sfx || c.state !== 'running') return;
  const now = c.currentTime;
  if (name === 'coin') { AU.coinN = now - (AU.coinT || 0) < 4 ? Math.min(6, (AU.coinN || 0) + 1) : 0; AU.coinT = now; }   // 连击计数
  if (AU.last[name] && now - AU.last[name] < .08) return;
  if (!BIG[name] && name !== 'blip' && now - AU.big < .45) return;   // don't pile small sounds on top of a big one
  AU.last[name] = now; if (BIG[name]) AU.big = now;
  try { SFX[name](now + .01, AU.coinN); } catch { }
}
// Simlish：角色冒气泡时的微语调（按角色/士气定音区，零文本零本地化成本）
function simlishSFX(a) {
  const c = AU.ctx; if (!c || !ui.sfx || c.state !== 'running') return;
  const now = c.currentTime;
  if (now - (AU.last.sim || 0) < .2) return; AU.last.sim = now;
  const e = a.emp, base = rand(430, 620) + (e.morale < 35 ? -70 : e.morale > 75 ? 40 : 0) + (e.role === 'support' ? 40 : e.role === 'dev' ? -20 : 0);
  const n = 1 + Math.floor(rand(1, 3));
  for (let i = 0; i < n; i++) tone(now + .02 + i * .09, base * Math.pow(2, pick([-4, -2, 0, 2, 4]) / 12), .07, { type: 'square', vol: .02, lp: 2600 });
}
// 办公室环境音：有人打字时很轻的机械哒哒声 + 下雨事件期间的低通雨声（都是合成，零素材）
function ambienceTick() {
  const c = AU.ctx; if (!c || c.state !== 'running') return;
  const now = c.currentTime;
  const live = S && !paused && !S.over && !titleOpen() && document.getElementById('home').hidden && document.getElementById('modal').hidden;
  const wet = !!live && ui.sfx > 0 && S.street && S.street.k === 'rain';
  if (wet && !AU.rain) {
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = AU.noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 900;
    g.gain.setValueAtTime(0, now); g.gain.linearRampToValueAtTime(.05, now + 1.5);
    s.connect(f); f.connect(g); g.connect(AU.sfx); s.start(now, Math.random() * .5);
    AU.rain = { s, g };
  } else if (!wet && AU.rain) {
    const r = AU.rain; AU.rain = null;
    r.g.gain.setTargetAtTime(0, now, .6); setTimeout(() => { try { r.s.stop(); } catch { } }, 2500);
  }
  if (!live || !ui.sfx) return;
  const typing = actors.filter(a => !a.gone && !a.emp.visitor && a.state === 'idle' && a.task === 'desk').length;
  if (typing && Math.random() < typing * .045) {
    const v = .008 + Math.min(.012, typing * .003), t0 = now + .02;
    noise(t0, .04, { vol: v, f: 3400, type: 'bandpass' });
    if (Math.random() < .6) noise(t0 + .07, .03, { vol: v * .8, f: 3000, type: 'bandpass' });
  }
}
document.addEventListener('click', e => { if (e.target.closest('button:not([data-w]):not(.pick), .stat') && !e.target.closest('#mbtns')) sfx('click'); }, true);

// Music: a calm lo-fi loop (pads, bass, soft drums and a wandering melody). It turns tense when cash runs out.
const CHORDS = {
  C: [36, [55, 59, 60, 64]], Am: [45, [55, 60, 64, 67]], Dm: [38, [57, 60, 62, 65]], G: [43, [53, 59, 62, 65]],
  F: [41, [53, 57, 60, 64]], Em: [40, [55, 59, 62, 64]], E: [40, [56, 59, 62, 64]],
};
const PROGS = { a: ['F', 'Em', 'Dm', 'C'], b: ['C', 'Am', 'Dm', 'G'], tense: ['Am', 'F', 'Dm', 'E'] };
const SCALE = [72, 74, 76, 79, 81, 84];
let melI = 2;
function musicTick() {
  const c = AU.ctx; if (!c || c.state !== 'running') return;
  ambienceTick();
  const homeOpen = !document.getElementById('home').hidden;
  AU.lp.frequency.setTargetAtTime(titleOpen() ? 2600 : homeOpen || !S ? 1500 : paused || build.on ? 1000 : 2600, c.currentTime, .5);
  if (!ui.music) { AU.next = c.currentTime + .1; return; }
  const sd = 60 / 84 / 2;   // eighth notes at 84 bpm
  if (AU.next < c.currentTime - .3) AU.next = c.currentTime + .05;
  while (AU.next < c.currentTime + .3) { musicStep(AU.next, AU.step, sd); AU.next += sd; AU.step++; }
}
function musicStep(t, n, sd) {
  const s = n % 8, bar = Math.floor(n / 8), out = AU.mus;
  const mood = S && S.cash < 0 ? 'tense' : Math.floor(bar / 8) % 2 ? 'b' : 'a';
  const [bass, notes] = CHORDS[PROGS[mood][bar % 4]];
  const sw = s % 2 ? sd * .16 : 0, tt = t + sw;
  if (s === 0) notes.forEach(m => tone(tt, mtof(m), sd * 8.6, { type: 'triangle', vol: .028, att: .35, out }));
  if (s === 3 || s === 6) notes.slice(1).forEach(m => tone(tt, mtof(m + 12), .35, { vol: .018, out }));
  if (s === 0 || s === 4 || (s === 7 && Math.random() < .5)) tone(tt, mtof(bass + 12 * (s === 7 ? 1 : 0)), sd * 1.8, { type: 'triangle', vol: .13, lp: 500, out });
  if (s === 0 || s === 5) tone(tt, 110, .22, { vol: .16, f2: 42, out });
  if (s === 2 || s === 6) noise(tt, .14, { vol: .035, f: 1800, type: 'bandpass', out });
  noise(tt, .035, { vol: s % 2 ? .012 : .02, f: 7500, out });
  if (s % 2 === 0 && Math.random() < (mood === 'tense' ? .2 : .32)) {
    melI = clamp(melI + pick([-2, -1, -1, 1, 1, 2]), 0, SCALE.length - 1);
    tone(tt, mtof(SCALE[melI] - (mood === 'tense' ? 3 : 0)), sd * rand(1.5, 3), { vol: .032, att: .02, out });
  }
}

