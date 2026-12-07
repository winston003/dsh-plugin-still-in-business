// 存档落盘（方案 A）：iframe ⇄ 宿主存档仓共用同一份文件。
// 回归点：
//  1) /save 写入带乐观并发（STALE 返回 409 + 真实 rev）与幂等（同 requestId 不重复推进 rev）
//  2) /save 读回返回 rev 与 entries（换浏览器恢复用）
//  3) 存档文件落在统一数据根的 saves/ 下（不再各玩各的）
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, existsSync} from 'node:fs';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {apply} from '../index.js';

async function mount(t) {
  const home = mkdtempSync(path.join(tmpdir(), 'sib-save-'));
  const saved = process.env.DSH_HOME;
  process.env.DSH_HOME = home;
  t.after(() => { if (saved === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = saved; });
  const routes = [];
  const server = createServer((req, res) => { const target = routes.find(i => req.url === i.path || req.url.startsWith(i.path + '/')); return (target ?? routes[0]).handler(req, res); });
  const ready = once(server, 'listening'); server.listen(0, '127.0.0.1'); await ready;
  t.after(() => new Promise(resolve => server.close(resolve)));
  apply({connection: {requestRejection() {}}, effect(register) { register(); }, webServer: {register(value) { routes.push(value); }}});
  const host = 'http://127.0.0.1:' + server.address().port;
  const headers = {'Content-Type': 'application/json', Origin: host, Host: new URL(host).host};
  return {host, headers, saveUrl: host + '/api/still-in-business/save', home};
}

test('/save：写入 → 读回 → STALE → 幂等', async t => {
  const {headers, saveUrl} = await mount(t);
  const entries = {'founder-tycoon-projects': JSON.stringify({p1: {name: '测试公司', day: 3, cash: 52000}}), 'founder-tycoon-projects-last': 'p1'};
  const w1 = await (await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({requestId: 'r1', baseRev: 0, entries})})).json();
  assert.deepEqual(w1, {ok: true, rev: 1, duplicate: false, updatedAt: w1.updatedAt}, '首次写入响应');  // 幂等：同 requestId 重发 → duplicate，不推进 rev
  const w2 = await (await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({requestId: 'r1', baseRev: 0, entries})})).json();
  assert.equal(w2.duplicate, true, '幂等重发响应: ' + JSON.stringify(w2)); assert.equal(w2.rev, 1);
  // 乐观并发：旧 baseRev → 409 STALE + 真实 rev
  const stale = await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({requestId: 'r2', baseRev: 0, entries})});
  assert.equal(stale.status, 409);
  assert.equal((await stale.json()).rev, 1);
  // 读回
  const r = await (await fetch(saveUrl)).json();
  assert.equal(r.ok, true, '读回 ok: ' + JSON.stringify(r).slice(0,200)); assert.equal(r.rev, 1, '读回 rev: ' + JSON.stringify(r).slice(0,200));
  assert.equal(JSON.parse(r.entries['founder-tycoon-projects']).p1.cash, 52000);
  // 非法：缺 requestId
  const bad = await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({baseRev: 1, entries})});
  assert.equal(bad.status, 400);
});

test('/save：存档文件落在统一数据根 saves/ 下（与 iframe 桥同一份）', async t => {
  const {headers, saveUrl, home} = await mount(t);
  await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({requestId: 'r1', baseRev: 0, entries: {'k': 'v'}})});
  const file = path.join(home, 'still-in-business', 'saves', 'local-storage.json');
  assert.ok(existsSync(file), '存档应落在 <DSH_HOME>/still-in-business/saves/local-storage.json');
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  assert.equal(doc.entries.k, 'v');
  assert.equal(path.dirname(file), path.join(home, 'still-in-business', 'saves'));
});

test('/save：大存档不再被 16KB 传输闸 413；9MB 传输闸仍在（K3-2）', async t => {
  const {headers, saveUrl} = await mount(t);
  // 游戏状态是单键全量 JSON，300KB 级完全可能——旧 16KB 闸下权威副本从这里开始静默停更
  const big = {p1: {name: '大存档', day: 3, cash: 52000, blob: 'x'.repeat(300 * 1024)}};
  const ok = await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({requestId: 'big1', baseRev: 0, entries: {'founder-tycoon-projects': JSON.stringify(big)}})});
  assert.equal(ok.status, 200, '数百 KB 存档必须能落盘: ' + ok.status);
  assert.equal((await ok.json()).ok, true);
  // 传输闸没有消失：超过 saveBodyBytes（9MB ≥ 存档仓 8MB + 信封）→ 413
  const huge = await fetch(saveUrl, {method: 'POST', headers, body: JSON.stringify({requestId: 'big2', baseRev: 1, entries: {'founder-tycoon-projects': 'x'.repeat(10 * 1024 * 1024)}})});
  assert.equal(huge.status, 413, '9MB 传输闸不得放宽');
});
