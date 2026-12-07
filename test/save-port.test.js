// 存档导出/导入端口（.fwsave）：格式往返、坏输入拒绝与 /fw 静态白名单契约。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { frontFiles } from '../index.js';

const src = readFileSync(new URL('../browser/fw-save-port.js', import.meta.url), 'utf8');
const port = () => {
  const g = {};
  new Function('globalThis', src)(g);
  return g.FW_SAVE_PORT;
};

test('白名单契约：fw-save-port.js 必须在 frontFiles，缺了 /fw 会 404', () => {
  assert.ok(frontFiles.has('fw-save-port.js'));
});

test('serialize：包壳（fwsave 版本 + exportedAt），payload 原样保留', () => {
  const P = port();
  const projects = { p1: { id: 'p1', name: '青禾', day: 28 } };
  const data = JSON.parse(P.serialize(projects));
  assert.equal(data.fwsave, 1);
  assert.match(data.exportedAt, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(data.payload, projects);
});

test('parse：合法档往返一致，exportedAt 透出', () => {
  const P = port();
  const r = P.parse(P.serialize({ p1: { id: 'p1', name: '青禾' } }));
  assert.equal(r.ok, true);
  assert.equal(r.payload.p1.name, '青禾');
  assert.match(r.exportedAt, /^\d{4}-\d{2}-\d{2}T/);
});

test('parse：拒绝空串 / 非 JSON / 裸存档（无壳）/ 版本不符 / payload 非对象', () => {
  const P = port();
  assert.equal(P.parse('').ok, false);
  assert.equal(P.parse('   ').ok, false);
  assert.equal(P.parse('not json at all').ok, false);
  assert.equal(P.parse('{"p1":{"id":"p1"}}').ok, false);
  assert.equal(P.parse('{"fwsave":99,"payload":{}}').ok, false);
  assert.equal(P.parse('{"fwsave":1,"payload":[1,2]}').ok, false);
  assert.equal(P.parse('{"fwsave":1}').ok, false);
  assert.equal(P.parse('{"fwsave":1,"payload":"x"}').ok, false);
});

test('parse：超过 MAX_BYTES 直接拒绝，不进 JSON.parse', () => {
  const P = port();
  assert.equal(P.parse('x'.repeat(P.MAX_BYTES + 1)).ok, false);
});

test('summarize：计数与名称预览（最多 5 个、跳过残缺条目）', () => {
  const P = port();
  const s = P.summarize({ p1: { id: 'p1', name: 'A' }, p2: { id: 'p2', name: 'B' }, bad: null });
  assert.equal(s.count, 2);
  assert.deepEqual(s.names, ['A', 'B']);
  assert.deepEqual(P.summarize(null), { count: 0, names: [] });
});
