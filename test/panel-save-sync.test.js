// 面板存档落盘同步（方案 A）：用真实 fw-config.js（FW_SYNC）+ 真实宿主路由走完整闭环。
// 回归点（均为 2026-12-07 真实执行才发现的 bug，语法/标识符门禁抓不到）：
//  1) 面板在 /fw/fw.html 子路径，save URL 曾拼成 /fw/api/… → 405，落盘静默失败
//  2) localStorage 存的是字符串化 JSON；磁盘原样保存，读档方 parseJson 一次（两侧格式必须一致）
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {apply} from '../index.js';

const BROWSER = fileURLToPath(new URL('../browser/', import.meta.url));

function makeBrowser(store, host, src) {
  const ctx = {
    localStorage: {getItem: k => k in store ? store[k] : null, setItem: (k, v) => { store[k] = String(v); }},
    document: {baseURI: host + '/fw/fw.html', addEventListener() {}, visibilityState: 'visible'},
    window: {addEventListener() {}},
    console, setTimeout, clearTimeout, Date, Math, Map, Promise, JSON, Object, Array, String, Number, RegExp, Error, URL,
    // 浏览器对同源 POST 自动带 Origin；沙箱显式补，模拟真实页面
    fetch: (url, init) => { const h = new Headers((init && init.headers) || {}); h.set('Origin', host); return fetch(url, {...init, headers: h}); },
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);   // const（store/FW_SYNC）不挂 context，后续须在上下文内调用
  return ctx;
}

test('面板存档 → 磁盘 → 换浏览器恢复（真实同步器 + 真实路由）', async t => {
  const home = mkdtempSync(path.join(tmpdir(), 'sib-panelsave-'));
  const saved = process.env.DSH_HOME; process.env.DSH_HOME = home;
  t.after(() => { if (saved === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = saved; });
  const routes = [];
  const server = createServer((req, res) => { const tg = routes.find(i => req.url === i.path || req.url.startsWith(i.path + '/')); return (tg ?? routes[0]).handler(req, res); });
  const ready = once(server, 'listening'); server.listen(0, '127.0.0.1'); await ready;
  t.after(() => new Promise(r => server.close(r)));
  const host = 'http://127.0.0.1:' + server.address().port;
  apply({connection: {requestRejection() {}}, effect(r) { r(); }, webServer: {register(v) { routes.push(v); }}});
  const src = readFileSync(path.join(BROWSER, 'fw-config.js'), 'utf8');

  // 面板 A 存档（store.set 是面板所有持久化的唯一出口）
  const storeA = {}; const A = makeBrowser(storeA, host, src);
  vm.runInContext("store.set('founder-tycoon-projects', {p1: {name: '落盘回归', day: 7, cash: 99000}}); store.set('founder-tycoon-projects-last', 'p1');", A);
  await new Promise(r => setTimeout(r, 1500));
  await vm.runInContext('FW_SYNC.flushNow()', A);
  await new Promise(r => setTimeout(r, 300));

  const file = path.join(home, 'still-in-business', 'saves', 'local-storage.json');
  assert.ok(existsSync(file), '存档应落在统一数据根（URL 拼错会 405 且静默失败）');
  const doc = JSON.parse(readFileSync(file, 'utf8'));
  const project = JSON.parse(doc.entries['founder-tycoon-projects']).p1;   // 读档方同款：parse 一次
  assert.equal(project.name, '落盘回归');
  assert.equal(project.cash, 99000);

  // 浏览器 B：空 localStorage → 从磁盘恢复
  const storeB = {}; const B = makeBrowser(storeB, host, src);
  const restored = await vm.runInContext('FW_SYNC.restore()', B);
  assert.equal(restored, true);
  assert.equal(JSON.parse(storeB['founder-tycoon-projects']).p1.name, '落盘回归');
});

test('静态守卫：save URL 必须从 /fw/ 子路径回到根（不得拼出 /fw/api）', () => {
  const src = readFileSync(path.join(BROWSER, 'fw-config.js'), 'utf8');
  assert.ok(src.includes("'../api/still-in-business/save'"), 'SAVE_URL 应为 ../api/…（面板页在 /fw/ 下，宿主 API 在根）');
  assert.ok(!/new URL\('\.', document\.baseURI\)/.test(src), '不得用 new URL(\'.\', baseURI)（会得到 /fw/ 前缀）');
});

test('K3-3：落盘失败回队退避重试；STALE 不再无声 rebase（可见化路径）', async t => {
  const home = mkdtempSync(path.join(tmpdir(), 'sib-panelsave-k33-'));
  const saved = process.env.DSH_HOME; process.env.DSH_HOME = home;
  t.after(() => { if (saved === undefined) delete process.env.DSH_HOME; else process.env.DSH_HOME = saved; });
  const routes = [];
  const server = createServer((req, res) => { const tg = routes.find(i => req.url === i.path || req.url.startsWith(i.path + '/')); return (tg ?? routes[0]).handler(req, res); });
  const ready = once(server, 'listening'); server.listen(0, '127.0.0.1'); await ready;
  t.after(() => new Promise(r => server.close(r)));
  const host = 'http://127.0.0.1:' + server.address().port;
  apply({connection: {requestRejection() {}}, effect(r) { r(); }, webServer: {register(v) { routes.push(v); }}});
  const src = readFileSync(path.join(BROWSER, 'fw-config.js'), 'utf8');

  const storeA = {}; const A = makeBrowser(storeA, host, src);
  vm.runInContext("store.set('founder-tycoon-projects', {p1: {name: '断网回归', day: 2, cash: 1000}})", A);
  // 注入传输故障：post 的 fetch 抛错（网络断）
  const realFetch = A.fetch;
  A.fetch = () => Promise.reject(new Error('网络断了'));
  await vm.runInContext('FW_SYNC.flushNow()', A);
  let st = vm.runInContext('FW_SYNC.state()', A);
  assert.equal(st.failures, 1, '失败计数 =1（即时断言，800ms 退避定时器不可能先到）');
  assert.equal(st.pending, 1, '失败批次必须回队（不许静默丢档）');
  assert.ok(!existsSync(path.join(home, 'still-in-business', 'saves', 'local-storage.json')), '失败期间磁盘上还没有档');
  // 网络恢复：退避定时器被 flushNow 清掉，立刻重试成功
  A.fetch = realFetch;
  await vm.runInContext('FW_SYNC.flushNow()', A);
  st = vm.runInContext('FW_SYNC.state()', A);
  assert.equal(st.failures, 0, '恢复后失败计数清零');
  assert.equal(st.pending, 0);
  const doc = JSON.parse(readFileSync(path.join(home, 'still-in-business', 'saves', 'local-storage.json'), 'utf8'));
  assert.equal(JSON.parse(doc.entries['founder-tycoon-projects']).p1.name, '断网回归');

  // STALE 路径：视图 B 拿旧 baseRev 写 → 409 → 回队（failures 不涨）→ 二次 flush 以新 rev 覆盖成功
  const storeB = {}; const B = makeBrowser(storeB, host, src);
  vm.runInContext("store.set('founder-tycoon-projects', {p1: {name: 'B 视图', day: 9, cash: 8000}})", B);
  await vm.runInContext('FW_SYNC.flushNow()', B);   // baseRev=0，服务端已是 rev1 → 409
  st = vm.runInContext('FW_SYNC.state()', B);
  assert.equal(st.failures, 0, 'STALE 不是失败：不得计入失败计数');
  assert.equal(st.pending, 1, 'STALE 后批次回队等待以新 rev 重写');
  await vm.runInContext('FW_SYNC.flushNow()', B);
  st = vm.runInContext('FW_SYNC.state()', B);
  assert.equal(st.pending, 0);
  assert.ok(st.baseRev >= 2, '覆盖写后版本推进: ' + st.baseRev);
  const doc2 = JSON.parse(readFileSync(path.join(home, 'still-in-business', 'saves', 'local-storage.json'), 'utf8'));
  assert.equal(JSON.parse(doc2.entries['founder-tycoon-projects']).p1.name, 'B 视图');
});
