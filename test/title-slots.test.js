// 标题槽位注册表：条目可见性、渲染分区与派发协议（模块化的切口契约）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../browser/fw-title-slots.js', import.meta.url), 'utf8');
const sandbox = () => {
  const g = {};
  new Function('globalThis', src)(g);
  return g.FW_TITLE_SLOTS;
};
const state = (over = {}) => ({ esc: x => x, money: c => '¥' + c, g: null, n: 0, ...over });

test('内建条目：顺序、continue/load 的动态可见性', () => {
  const S = sandbox();
  const empty = S.visible({}, state());
  assert.deepEqual(empty.map(e => e.id), ['quick', 'daily', 'new', 'scout', 'profile', 'settings', 'howto']);
  const withSave = S.visible({}, state({ g: { name: '青禾', day: 28, cash: 47000 }, n: 2 }));
  assert.deepEqual(withSave.map(e => e.id), ['continue', 'quick', 'daily', 'new', 'scout', 'load', 'profile', 'settings', 'howto']);
});

test('特性开关：ideaLab/scout/mentor 关闭后对应条目消失，其余保留', () => {
  const S = sandbox();
  const feat = { off: n => ['ideaLab', 'scout', 'mentor'].includes(n) };
  const ids = S.visible(feat, state()).map(e => e.id);
  assert.ok(!ids.includes('quick') && !ids.includes('scout') && !ids.includes('howto'));
  assert.ok(ids.includes('new') && ids.includes('settings'));
});

test('渲染：main 主按钮、tmini 分区、sub 函数按状态取值', () => {
  const S = sandbox();
  const st = state({ g: { name: '青禾', day: 28, cash: 47000 }, n: 2 });
  const html = S.render(S.visible({}, st), st);
  assert.match(html, /data-t="continue"/);
  assert.match(html, /class="tb main"/);
  assert.match(html, /青禾 · day 28 · ¥47000/);
  assert.match(html, /<div class="tmini">/);
  for (const id of ['load', 'profile', 'settings', 'howto']) assert.match(html, new RegExp(`data-t="${id}"`));
  assert.ok(html.includes('<button class="tb main" data-t="continue">'), '有存档时 continue 是主按钮');
  assert.ok(html.includes('<button class="tb" data-t="quick">'), '无主按钮标记的 quick 呈普通样式');
});

test('注册表扩展：同 id 覆盖、remove、onSelect 派发、内建不受影响', () => {
  const S = sandbox();
  let fired = 0;
  S.add({ id: 'community', label: '🧩 Community module', section: 'mini', order: 90, onSelect: () => { fired++; } });
  S.add({ id: 'community', label: '🧩 Community module v2', section: 'mini', order: 90, onSelect: () => { fired += 10; } });
  assert.equal(S.all().filter(e => e.id === 'community').length, 1);
  assert.equal(S.dispatch('community'), true);
  assert.equal(fired, 10);
  assert.equal(S.dispatch('new'), false, '内建条目未挂 onSelect 时派发返回 false，交回宿主 switch');
  S.remove('community');
  assert.equal(S.all().filter(e => e.id === 'community').length, 0);
  assert.equal(S.visible({}, state()).some(e => e.id === 'community'), false);
});

test('回到经营（远程运行时模式专用）：槽位自带处理器，派发即收起开局页', () => {
  let hidden = 0;
  const g = {};
  new Function('globalThis', 'hideTitle', src)(g, () => { hidden++; });
  const S = g.FW_TITLE_SLOTS;
  assert.equal(S.visible({}, state({ server: true }))[0].id, 'resume', 'server 变体下回到经营排第一');
  // 宿主的 data-t 分支没有 resume：槽位不自带 onSelect 时「回到经营」是个死按钮，开局页成了死胡同。
  assert.equal(S.dispatch('resume'), true);
  assert.equal(hidden, 1, '派发必须调用 hideTitle');
});
