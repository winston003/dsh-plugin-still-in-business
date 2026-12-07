// 市民离场（fw-scene-market.js）单测：开关、每日上限、在场上限、只读、走完即清。
// 沙箱加载：离场是纯表现层，只依赖注入的街景 / 角色 / 飘字 / 活体市场名册桩。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../browser/fw-scene-market.js', import.meta.url), 'utf8');

function boot({ S, roster, search, street } = {}) {
  const removed = [], disposed = [];
  const group = { parent: {}, remove: m => removed.push(m) };
  const st = street === null ? null : { g: group, gy: 0, x0: -20, x1: 40, ...(street || {}) };
  const floats = [];
  const chars = [];
  const fn = new Function('S', 'RW', 'RD', 'street', 'streetChar', 'disposeChar', 'floats', 'tr', 'location', 'FW_CITIZENS',
    src + '\n;return { FW_SCENE_MARKET };');
  const api = fn(
    S ?? null, 10, 8, st,
    (emp, x, y, z) => {
      const m = { emp, position: { set() { } }, rotation: { y: 0 },
        userData: {
          legs: [{ rotation: { x: 0 } }, { rotation: { x: 0 } }],
          arms: [{ rotation: { x: 0 } }, { rotation: { x: 0 } }],
          body: { position: { y: 0 } }, head: { rotation: { x: 0 } },
        } };
      chars.push(m); return m;
    },
    m => disposed.push(m),
    floats,
    s => s,
    { search: search ?? '' },
    { on: () => true, roster: () => roster ?? null });
  return { ...api.FW_SCENE_MARKET ? { pm: api.FW_SCENE_MARKET } : {}, floats, chars, removed, disposed, group, st };
}

const liveS = (day = 5, over = {}) => ({ day, office: 0, ...over });
const leftOn = (day, n) => Array.from({ length: n }, (_, i) => ({ name: 'c' + i, state: 'left', gripe: ['price', 'quality', 'support', 'rival', 'generic'][i % 5], leftDay: day }));

test('开关：?bodies=0 时不生成任何小人', () => {
  const { pm, chars } = boot({ S: liveS(), roster: leftOn(5, 3), search: '?bodies=0' });
  pm.tick(0, .016);
  assert.equal(chars.length, 0);
  assert.equal(pm.alive(), 0);
});

test('每日上限：一天最多放 3 个离场小人', () => {
  const { pm, chars } = boot({ S: liveS(), roster: leftOn(5, 5) });
  pm.tick(0, .016);
  assert.equal(chars.length, 3, '同一天 5 人流失，只放 3 个');
  assert.equal(pm.alive(), 3);
});

test('只放「今天刚走」的人：往日的流失不重复演出', () => {
  const { pm, chars } = boot({ S: liveS(5), roster: [...leftOn(2, 2), ...leftOn(5, 1)] });
  pm.tick(0, .016);
  assert.equal(chars.length, 1, '只有 leftDay === S.day 的才演');
});

test('同一天不重复触发：tick 多次不再新增', () => {
  const { pm, chars } = boot({ S: liveS(), roster: leftOn(5, 2) });
  pm.tick(0, .016); pm.tick(1, .016); pm.tick(2, .016);
  assert.equal(chars.length, 2);
});

test('在场上限：跨天累积不超过 6 个', () => {
  const S = liveS(5);
  const { pm, chars } = boot({ S, roster: leftOn(5, 3) });
  pm.tick(0, .016);
  S.day = 6; pm.tick(1, .016);
  S.day = 7; pm.tick(2, .016);
  assert.ok(chars.length <= 6, '在场上限 6，实际 ' + chars.length);
  assert.ok(pm.alive() <= 6);
});

test('走完即清：走出街口后移除网格、销毁几何、飘字归零', () => {
  const S = liveS();
  const { pm, floats, removed, disposed, st } = boot({ S, roster: leftOn(5, 1) });
  pm.tick(0, .016);
  assert.equal(floats.length, 1, '生成时挂一条理由飘字');
  assert.equal(pm.alive(), 1);
  st.x1 = 12;   // 把街口拉近，让它在几步内走出去
  for (let i = 0; i < 200 && pm.alive(); i++) pm.tick(i * .1, .1);
  assert.equal(pm.alive(), 0, '走完应清空');
  assert.equal(removed.length, 1, '网格要从街景组移除');
  assert.equal(disposed.length, 1, '几何要销毁，否则泄漏');
  assert.equal(floats[0].t, 0, '飘字随人一起消失');
});

test('飘字跟随：位置每帧对齐小人，不随 floats 的上升逻辑漂走', () => {
  const { pm, floats } = boot({ S: liveS(), roster: leftOn(5, 1) });
  pm.tick(0, .016);
  const x0 = floats[0].x;
  pm.tick(1, .5);
  assert.notEqual(floats[0].x, x0, '飘字应跟着人走');
  assert.equal(floats[0].h, 2.2, '高度固定在头顶，不上升');
  assert.ok(floats[0].t >= .6, '走到街口前不淡出');
});

test('无街景或无会话时不生成，不抛错', () => {
  assert.doesNotThrow(() => boot({ S: liveS(), roster: leftOn(5, 2), street: null }).pm.tick(0, .016));
  assert.doesNotThrow(() => boot({ S: null, roster: leftOn(5, 2) }).pm.tick(0, .016));
  assert.doesNotThrow(() => boot({ S: liveS(), roster: null }).pm.tick(0, .016));
});

test('理由文案：五种流失理由各有源串，且与 fw-citizens.js 的 CIT_TAILS 同源', () => {
  const { pm } = boot({});
  const cit = readFileSync(new URL('../browser/fw-citizens.js', import.meta.url), 'utf8');
  for (const k of ['price', 'quality', 'support', 'rival', 'generic']) {
    assert.ok(pm.REASON[k], '缺少理由: ' + k);
    assert.ok(cit.includes(pm.REASON[k].replace(/^[a-z ]+/, m => m)), '应与 CIT_TAILS 同源: ' + k);
  }
});
