// 愿6「验尸官只提问」（fw-coroner.js）单测：候选池条目引用、固定优先级去重、AI 挑题校验（池外/丢数字）、
// receipt 组装（回答 verbatim、空白=未答）、跨局携带只带原话、快照冻结。
// 沙箱加载：模块只依赖注入的全局（FWX/esc/localStorage/document/S/ASSUME/AKEYS/LESSONS），无 DOM 依赖。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../browser/fw-coroner.js', import.meta.url), 'utf8');

const esc = s => String(s ?? '');

function boot({ S = null, drafts = {} } = {}) {
  const mem = new Map(Object.entries(drafts));
  const store = { getItem: k => mem.has(k) ? mem.get(k) : null, setItem: (k, v) => mem.set(k, String(v)) };
  const doc = { addEventListener: () => {}, getElementById: () => null, createElement: () => ({ setAttribute() {}, style: {} }), body: { appendChild() {} } };
  const FWX = {};
  const fn = new Function('FWX', 'esc', 'localStorage', 'document', 'S', 'ASSUME', 'AKEYS', 'LESSONS', 'LANG',
    src + '\n;return { FW_CORONER };');
  const api = fn(FWX, esc, store, doc, S, META, KEYS, LESSONS_META, 'en');
  return { FW_CORONER: api.FW_CORONER, FWX, store };
}

// ASSUME 子集（与 fw-idea-career.js 元数据同构：n/ic/f/abs/log）
const META = {
  wtp:   { n: 'Willingness to pay', ic: '💰', f: v => '¥' + v, abs: false, log: false },
  churn: { n: 'Churn', ic: '🪣', f: v => Math.round(v * 100) + '%', abs: false, log: false },
  cpl:   { n: 'Cost per lead', ic: '📣', f: v => '¥' + v, abs: false, log: false },
};
const KEYS = ['wtp', 'churn', 'cpl'];
const LESSONS_META = { mom: ['🗣️ Opinions aren\'t money', 'Ask for money, not opinions.'] };

const RC = {
  name: 'Acme', day: 120, customers: 40, seed: 7, profile: 'player', cash: -1200, preset: 'founder',
  prior: { wtp: [30, 50], churn: [.02, .06], cpl: [5, 9] },
  truth: { wtp: 66, churn: .035, cpl: 14 },
  known: {}, src: { churn: 'test', cpl: 'test' },
  real: { cpl: { v: 12, d: 80, note: '' } },
  evidence: [{ d: 80, kind: 'test', t: '📣 ads test', lines: [] }],
  lessons: { mom: 64 },
  stress: { tornado: [{ k: 'wtp', rho: .6 }] },
};

test('候选池：只引用存在的条目，漂出区间才成题', () => {
  const { FW_CORONER } = boot();
  const pool = FW_CORONER._test.buildPool(RC, META, LESSONS_META, KEYS);
  const ids = pool.map(q => q.id).sort();
  // wtp：区间外且从未测过 → untested；churn：区间内 → 无题；cpl：区间外且测过 → drift + realdata
  assert.deepEqual(ids, ['drift:cpl', 'lesson:mom', 'realdata:cpl', 'stress_top', 'untested:wtp']);
});

test('固定优先级：死因问豁免去重，同假设证据族只留最尖一问', () => {
  const { FW_CORONER } = boot();
  const pool = FW_CORONER._test.buildPool(RC, META, LESSONS_META, KEYS);
  const qs = FW_CORONER._test.pickPriority(pool, 3);
  assert.deepEqual(qs.map(q => q.id), ['stress_top', 'untested:wtp', 'drift:cpl']);
});

test('没跑过压力测试 → noStress 成题；跑过但信号弱 → 两类都不出', () => {
  const { FW_CORONER } = boot();
  const no = FW_CORONER._test.buildPool({ ...RC, stress: null }, META, LESSONS_META, KEYS);
  assert.ok(no.some(q => q.id === 'noStress'));
  assert.ok(!no.some(q => q.id === 'stress_top'));
  const weak = FW_CORONER._test.buildPool({ ...RC, stress: { tornado: [{ k: 'wtp', rho: .1 }] } }, META, LESSONS_META, KEYS);
  assert.ok(!weak.some(q => q.id === 'stress_top'));
  assert.ok(!weak.some(q => q.id === 'noStress'));
});

test('AI 挑题校验：池外 ID 判非法', () => {
  const { FW_CORONER } = boot();
  const pool = FW_CORONER._test.buildPool(RC, META, LESSONS_META, KEYS);
  const canonOf = q => FW_CORONER._test.fill(q.tpl, q.v);
  const v = FW_CORONER._test.validatePicks(
    [{ id: 'stress_top', line: '压力测试把 36% 的生死差归到 💰 Willingness to pay 头上，你改了什么？' }, { id: 'junk:1', line: 'y' }], pool, canonOf);
  assert.equal(v.ok.length, 1);
  assert.equal(v.illegal, 1);
});

test('老存档废弃键：tornado 引用不存在的假设 → 不出死因题、不抛错', () => {
  const { FW_CORONER } = boot();
  const pool = FW_CORONER._test.buildPool({ ...RC, stress: { tornado: [{ k: 'legacyKey', rho: .9 }] } }, META, LESSONS_META, KEYS);
  assert.ok(!pool.some(q => q.id === 'stress_top'));
  assert.ok(!pool.some(q => q.id === 'noStress'), '跑过压力测试（tornado 在），不能问"你怕它说什么"');
});

test('AI 措辞不得弄丢代码给的数字', () => {
  const { FW_CORONER } = boot();
  const { lineOk } = FW_CORONER._test;
  assert.equal(lineOk('假设 30–50，实际 66，哪天起疑？', 'You assumed ¥30 was ¥30–¥50. It was ¥66. On which day did you first doubt it?'), true);
  assert.equal(lineOk('哪天你开始怀疑定价？', 'You assumed ¥30 was ¥30–¥50. It was ¥66. On which day did you first doubt it?'), false);
  assert.equal(lineOk('没有数字的问题', 'You never spent a cent testing 💰 Willingness to pay.'), true);
});

test('跨局携带：只带原话，空白回答被剥掉', () => {
  const { FW_CORONER } = boot();
  const items = FW_CORONER._test.carryExtract([
    { q: 'Q1', a: '我信了访谈' }, { q: 'Q2', a: null }, { q: 'Q3', a: '  ' },
  ]);
  assert.deepEqual(items, [{ q: 'Q1', a: '我信了访谈' }]);
});

test('receipt：回答 verbatim、空白=未答、stats 只计作答字数', () => {
  const { FW_CORONER } = boot();
  const c = {
    rc: RC, qs: [
      { id: 'stress_top', tpl: 'Q{}?', v: ['A', 1] },
      { id: 'untested:wtp', tpl: 'Q{}?', v: ['B'] },
      { id: 'drift:cpl', tpl: 'Q{}?', v: ['C'] },
    ],
    qa: ['我信了访谈', null, '   '],
    picked: null,
    voice: { picked_by: 'priority', illegal: 0, error: null },
    voiceBudget: { calls: 1, chars: 200 },
    pool_ids: ['a', 'b'],
    openedAt: Date.now() - 65000,
  };
  const rec = FW_CORONER._test.receiptBody(c);
  assert.equal(rec.coroner.qa[0].a, '我信了访谈');
  assert.equal(rec.coroner.qa[1].a, null);
  assert.equal(rec.coroner.qa[2].a, null);
  assert.equal(rec.coroner.stats.answer_chars, 5);
  assert.ok(rec.coroner.stats.dwell_s >= 64);
  assert.equal(rec.coroner.picked_by, 'priority');
  assert.equal(rec.voice.calls, 1);
  assert.equal(rec.fmt, 'sib-receipt/1');
});

test('init：快照深冻结——事后改 S.idea.truth 不影响 receipt；草稿按局号找回', () => {
  const id = {
    seed: 7, prior: JSON.parse(JSON.stringify(RC.prior)), truth: { wtp: 66, churn: .035, cpl: 14 },
    known: {}, src: { churn: 'test', cpl: 'test' }, real: {}, evidence: [], lessons: {}, stress: null,
  };
  const S = { id: 'g1', name: 'Acme', day: 90, customers: 12, profile: 'player', cash: 500, preset: 'founder', idea: id };
  const drafts = { 'fw-coroner-draft': JSON.stringify({ gid: 'g1', qa: ['草稿一', null, null] }) };
  const { FW_CORONER, FWX } = boot({ S, drafts });
  const c = FW_CORONER.init();
  assert.ok(c && c.qs.length >= 0);
  id.truth.wtp = 999; S.day = 1000;   // 死后世界继续变，receipt 不许变
  assert.equal(FWX.coroner.rc.truth.wtp, 66);
  assert.equal(FWX.coroner.rc.day, 90);
  assert.deepEqual(FWX.coroner.qa, ['草稿一', null, null]);
});

test('init：无 idea 模型（?profile 纯预设）→ 返回 null，不抛错', () => {
  const S = { id: 'g2', name: 'x', day: 3, customers: 0, cash: 1, preset: 'p', idea: null };
  const { FW_CORONER, FWX } = boot({ S });
  assert.equal(FW_CORONER.init(), null);
  assert.equal(FWX.coroner, undefined);
});

// =====================================================================
// i18n 守卫：验尸官的全部用户可见串必须在 zh 词典有键（精确或 {} 模板）。
// =====================================================================
// 词典拆分后按入口页顺序拼接（桩 + 五份词典 + 机制），与浏览器装载等价。
const i18nSrc = ['fw-i18n-dict.js', 'fw-i18n-zh.js', 'fw-i18n-es.js', 'fw-i18n-pt.js', 'fw-i18n-fr.js', 'fw-i18n-de.js', 'fw-i18n.js']
  .map(f => readFileSync(new URL('../browser/' + f, import.meta.url), 'utf8')).join('\n');

function bootI18n() {
  const window = { __trMiss: null };
  const document = { documentElement: { lang: '' }, title: '' };
  const navigator = { language: 'zh-CN' };
  const g = {};
  const fn = new Function('globalThis', 'window', 'document', 'navigator', 'ui', 'saveUI', 'save', 'S',
    i18nSrc + '\n;return { I18N, tr };');
  return fn(g, window, document, navigator, {}, () => { }, () => { }, undefined);
}

test('i18n 守卫：验尸官全部用户可见串在 zh 词典有键（含 {} 模板）', () => {
  const { FW_CORONER } = boot();
  const { I18N } = bootI18n();
  const { T, PLACEHOLDER, SKIP_NOTE } = FW_CORONER._test;
  const keys = [...Object.values(T).map(t => t[0]), PLACEHOLDER, SKIP_NOTE,
    'The coroner asks', '📋 Copy receipt', '🔑 Voice (optional)', '🤖 Let AI pick & rephrase', 'You said last time'];
  for (const k of keys) assert.ok(k in I18N.zh, 'zh 词典缺少验尸官词条: ' + k.slice(0, 50));
});

test('i18n 命中：验尸官问题模板对真实插值句生效', () => {
  const { FW_CORONER } = boot();
  const { tr } = bootI18n();
  const { fill, buildPool } = FW_CORONER._test;
  const pool = buildPool(RC, META, LESSONS_META, KEYS);
  const zhDrift = tr(fill(pool.find(x => x.id === 'drift:cpl').tpl, pool.find(x => x.id === 'drift:cpl').v));
  assert.ok(zhDrift.includes('哪一天你第一次起疑'), 'drift 模板未命中: ' + zhDrift);
  const zhUntested = tr(fill(pool.find(x => x.id === 'untested:wtp').tpl, pool.find(x => x.id === 'untested:wtp').v));
  assert.ok(zhUntested.includes('没花一分钱'), 'untested 模板未命中: ' + zhUntested);
  const zhStress = tr(fill(pool.find(x => x.id === 'stress_top').tpl, pool.find(x => x.id === 'stress_top').v));
  assert.ok(zhStress.includes('生死差距'), 'stress 模板未命中: ' + zhStress);
});
