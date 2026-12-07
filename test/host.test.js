// Host bridge test: a fake DSH host + a fake FW upstream, asserting that the
// plugin authenticates the browser, proxies only the player scope with
// instance credentials, never forwards browser identity, and falls back to
// the bundled front end (standalone mode) when no server is configured.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { apply } from '../index.js';

// 存档仓路径优先落 DSH_HOME；测试里把 DSH_HOME 指到临时目录，保证 npm test 不碰真实 $DSH_HOME。
process.env.DSH_HOME = mkdtempSync(path.join(tmpdir(), 'sib-host-test-'));

async function listen(t, handler) {
  const server = createServer(handler);
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

// The plugin registers two prefix routes: the player API and the bundled front end.
function hostWithRoutes(t) {
  const routes = [];
  const promise = listen(t, (request, response) => {
    const target = routes.find(item => request.url === item.path || request.url.startsWith(item.path + '/'));
    return (target ?? routes[0]).handler(request, response);
  });
  return { promise, routes };
}

test('DSH Host authenticates the browser and proxies only the player scope with instance credentials', async t => {
  const token = 'synthetic-instance-fixture-alpha';
  const received = [];
  const service = await listen(t, async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    received.push({ method: request.method, path: request.url, headers: request.headers, body: Buffer.concat(chunks).toString() });
    response.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': 'upstream=private' });
    response.end(JSON.stringify({ ok: true }));
  });
  const { promise: hostPromise, routes } = hostWithRoutes(t);
  const host = await hostPromise;
  const priorService = process.env.SIB_SERVICE_URL;
  const priorToken = process.env.SIB_INSTANCE_TOKEN;
  const priorConfirmation = process.env.SIB_RENTAL_CONFIRM_URL;
  try {
    process.env.SIB_SERVICE_URL = service;
    process.env.SIB_INSTANCE_TOKEN = token;
    process.env.SIB_RENTAL_CONFIRM_URL = 'https://approval.example/gw/rental';
    apply({
      connection: {
        requestRejection(request) {
          if (request.headers.origin && request.headers.origin !== host) return 403;
          if (request.headers.cookie !== 'dsh=authenticated') return 401;
        },
      },
      effect(register) { register(); },
      webServer: { register(value) { routes.push(value); } },
    });
  } finally {
    if (priorService === undefined) delete process.env.SIB_SERVICE_URL;
    else process.env.SIB_SERVICE_URL = priorService;
    if (priorToken === undefined) delete process.env.SIB_INSTANCE_TOKEN;
    else process.env.SIB_INSTANCE_TOKEN = priorToken;
    if (priorConfirmation === undefined) delete process.env.SIB_RENTAL_CONFIRM_URL;
    else process.env.SIB_RENTAL_CONFIRM_URL = priorConfirmation;
  }

  assert.deepEqual(routes.map(item => item.path), ['/api/still-in-business', '/fw']);
  const api = routes[0];
  const request = (path, init) => fetch(host + api.path + path, init);
  const forged = {
    Authorization: 'Bearer supplied-by-browser',
    'oai-authenticated-user-id': 'other-user',
    'X-Foreign-Market': 'other-market',
  };
  const rejecting = await request('/state', { headers: forged });
  assert.equal(rejecting.status, 401);
  await rejecting.json();
  const headers = { ...forged, Cookie: 'dsh=authenticated' };
  const config = await request('/rental/config', {headers});
  assert.deepEqual(await config.json(), {ok: true, confirmationUrl: 'https://approval.example/gw/rental'});
  // 远程运行时模式：panel/config 下发运行时可信 origin（fw?server=1 的宿主）。
  const panel = await request('/panel/config', {headers});
  assert.deepEqual(await panel.json(), {ok: true, mode: 'server', panelUrl: service + '/fw?server=1'});
  // 静态分发走精确白名单：随包前端之外的资产地址一律 404。
  for (const asset of ['atlas-board.css', 'building-art.js', 'atlas-board.js']) {
    const response = await fetch(host + '/fw/' + asset, {headers});
    assert.equal(response.status, 404, asset);
    await response.text();
  }
  const mutation = { method: 'POST', body: JSON.stringify({ action: 'renameCompany', requestId: 'host-test', name: '青禾商贸' }) };
  for (const [path, init, status] of [
    ['/panel/config', {headers: forged}, 401],
    ['/panel/config', {headers, method: 'POST'}, 405],
    ['/assets/atlas-board.js', {headers}, 404],
    ['/legacy', { headers }, 404],
    ['/rental/confirm', { headers }, 404],
    ['/posts/a%2Fb', { headers }, 404],
    ['/plaza', { headers }, 404],
    ['/inbox', { headers }, 404],
    ['/action', { ...mutation, headers: { ...headers, 'Content-Type': 'application/json' } }, 403],
    ['/action', { ...mutation, headers: { ...headers, 'Content-Type': 'application/json', Origin: 'https://outside.example' } }, 403],
  ]) {
    const denied = await request(path, init);
    assert.equal(denied.status, status, path);
    await denied.json();
  }
  assert.equal(received.length, 0);

  // 已退役的广场/信箱地址不再代理：旧地址一律 404（上游不被调用）。
  const post = await request('/posts/demand%3Aopening', { headers });
  assert.equal(post.status, 404);
  const action = await request('/action', { ...mutation, headers: { ...headers, Origin: host, 'Content-Type': 'application/json' } });
  assert.equal(action.status, 200);
  assert.deepEqual(await action.json(), { ok: true });
  assert.deepEqual(received.map(item => [item.method, item.path]), [
    ['POST', '/api/sim/action'],
  ]);
  for (const { headers: upstreamHeaders } of received) {
    assert.equal(upstreamHeaders.authorization, `Bearer ${token}`);
    assert.equal(upstreamHeaders.cookie, undefined);
    assert.equal(upstreamHeaders['oai-authenticated-user-id'], undefined);
    assert.equal(upstreamHeaders['x-foreign-market'], undefined);
  }
  assert.equal(received[0].headers.origin, service);
  assert.equal(received[0].body, mutation.body);
});

test('SIB_PANEL_ORIGIN decouples browser iframe origin from internal SIB_SERVICE_URL and fails closed when invalid', async t => {
  const token = 'synthetic-instance-fixture-panel-origin';
  const mount = async (panelEnv) => {
    const { promise: hostPromise, routes } = hostWithRoutes(t);
    const host = await hostPromise;
    const saved = {
      service: process.env.SIB_SERVICE_URL,
      token: process.env.SIB_INSTANCE_TOKEN,
      panel: process.env.SIB_PANEL_ORIGIN,
    };
    try {
      process.env.SIB_SERVICE_URL = 'http://host.docker.internal:19522';
      process.env.SIB_INSTANCE_TOKEN = token;
      if (panelEnv === undefined) delete process.env.SIB_PANEL_ORIGIN;
      else process.env.SIB_PANEL_ORIGIN = panelEnv;
      apply({
        connection: {
          requestRejection(request) {
            if (request.headers.cookie !== 'dsh=authenticated') return 401;
          },
        },
        effect(register) { register(); },
        webServer: { register(value) { routes.push(value); } },
      });
    } finally {
      if (saved.service === undefined) delete process.env.SIB_SERVICE_URL;
      else process.env.SIB_SERVICE_URL = saved.service;
      if (saved.token === undefined) delete process.env.SIB_INSTANCE_TOKEN;
      else process.env.SIB_INSTANCE_TOKEN = saved.token;
      if (saved.panel === undefined) delete process.env.SIB_PANEL_ORIGIN;
      else process.env.SIB_PANEL_ORIGIN = saved.panel;
    }
    return host + routes[0].path;
  };

  // 显式配置浏览器可达的公网/本机面板域：与容器内 SIB_SERVICE_URL 解耦。
  const decoupled = await mount('http://127.0.0.1:47099');
  const okRes = await fetch(decoupled + '/panel/config', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(okRes.status, 200);
  assert.deepEqual(await okRes.json(), {ok: true, mode: 'server', panelUrl: 'http://127.0.0.1:47099/fw?server=1'});

  // 0.1.1：网关挂载形态允许携带单段路径前缀（同 Host iframe 共享会话 Cookie 的前提）。
  const prefixed = await mount('http://127.0.0.1:3199/bizsim');
  const prefixedRes = await fetch(prefixed + '/panel/config', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(prefixedRes.status, 200);
  assert.deepEqual(await prefixedRes.json(), {ok: true, mode: 'server', panelUrl: 'http://127.0.0.1:3199/bizsim/fw?server=1'});

  // 非法 SIB_PANEL_ORIGIN 必须 fail-closed 503，不可悄悄回落到内网地址。
  // 0.1.1 允许 origin + 单段 slug 前缀，所以非法样例是：非 http 协议、多段
  // 路径、携带查询串、以及整体不可解析。
  for (const bad of ['javascript:alert(1)', 'https://evil.example/a/b', 'http://host:3199/bizsim?q=1', 'not-a-url']) {
    const broken = await mount(bad);
    const badRes = await fetch(broken + '/panel/config', {headers: {Cookie: 'dsh=authenticated'}});
    assert.equal(badRes.status, 503, bad);
    const body = await badRes.json();
    assert.equal(body.ok, false);
    assert.equal(body.error, 'PANEL_UNCONFIGURED');
  }
});

test('standalone mode: the bundled front end is served with a strict whitelist and the proxy fails closed', async t => {
  const saved = {
    service: process.env.SIB_SERVICE_URL,
    token: process.env.SIB_INSTANCE_TOKEN,
    panel: process.env.SIB_PANEL_ORIGIN,
  };
  for (const key of Object.keys(saved)) delete process.env[`SIB_${{service: 'SERVICE_URL', token: 'INSTANCE_TOKEN', panel: 'PANEL_ORIGIN'}[key]}`];
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      const env = `SIB_${{service: 'SERVICE_URL', token: 'INSTANCE_TOKEN', panel: 'PANEL_ORIGIN'}[key]}`;
      if (value === undefined) delete process.env[env];
      else process.env[env] = value;
    }
  });
  const { promise: hostPromise, routes } = hostWithRoutes(t);
  const host = await hostPromise;
  apply({
    connection: {
      requestRejection(request) {
        if (request.headers.cookie !== 'dsh=authenticated') return 401;
      },
    },
    effect(register) { register(); },
    webServer: { register(value) { routes.push(value); } },
  });

  // 未配置运行时：面板配置仍应答，落到随包前端的单机模式。
  const panel = await fetch(host + '/api/still-in-business/panel/config', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(panel.status, 200);
  assert.deepEqual(await panel.json(), {ok: true, mode: 'local', panelUrl: host + '/fw/fw.html'});

  // 代理端点如实 503；租约配置端点不依赖上游，照常应答。
  const state = await fetch(host + '/api/still-in-business/state', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(state.status, 503);
  assert.equal((await state.json()).error, 'SIB_UNCONFIGURED');
  const rental = await fetch(host + '/api/still-in-business/rental/config', {headers: {Cookie: 'dsh=authenticated'}});
  assert.deepEqual(await rental.json(), {ok: true, confirmationUrl: null});

  // 随包前端：未认证 401；入口页与白名单资产可取；条件请求 304；白名单外与目录穿越 404。
  const anon = await fetch(host + '/fw/fw.html');
  assert.equal(anon.status, 401);
  const page = await fetch(host + '/fw/fw.html', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  assert.match(await page.text(), /src="fw-loop\.js"/);
  const asset = await fetch(host + '/fw/fw-loop.js', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /^text\/javascript/);
  const etag = asset.headers.get('etag');
  await asset.text();
  const conditional = await fetch(host + '/fw/fw-loop.js', {headers: {'if-none-match': etag, Cookie: 'dsh=authenticated'}});
  assert.equal(conditional.status, 304);
  await conditional.text();
  const unknown = await fetch(host + '/fw/unknown.js', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(unknown.status, 404);
  await unknown.text();
  const traversal = await fetch(host + '/fw/..%2Findex.js', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(traversal.status, 404);
  await traversal.text();

  // 特性开关文件：默认配置为空（全量），配置行在前、引导脚本在后。
  const features = await fetch(host + '/fw/fw-features.js', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(features.status, 200);
  const featuresText = await features.text();
  assert.match(featuresText, /^window\.__FW_CONFIG__=\{"disabledFeatures":\[\],"disabledModules":\[\],"lockedFeatures":\[\],"lockedModules":\[\]\};/);
  assert.match(featuresText, /FW_FEATURES/);
});

test('deployment config: STILL_IN_BUSINESS_CONFIG reaches the generated features file', async t => {
  const saved = process.env.STILL_IN_BUSINESS_CONFIG;
  process.env.STILL_IN_BUSINESS_CONFIG = '{"disabledFeatures":["ideaLab","scout"],"disabledModules":["pitch"]}'; 
  t.after(() => {
    if (saved === undefined) delete process.env.STILL_IN_BUSINESS_CONFIG;
    else process.env.STILL_IN_BUSINESS_CONFIG = saved;
  });
  const { promise: hostPromise, routes } = hostWithRoutes(t);
  const host = await hostPromise;
  apply({
    connection: {
      requestRejection(request) {
        if (request.headers.cookie !== 'dsh=authenticated') return 401;
      },
    },
    effect(register) { register(); },
    webServer: { register(value) { routes.push(value); } },
  });
  const features = await fetch(host + '/fw/fw-features.js', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(features.status, 200);
  const text = await features.text();
  assert.match(text, /window\.__FW_CONFIG__=\{"disabledFeatures":\["ideaLab","scout"\],"disabledModules":\["pitch"\],"lockedFeatures":\[\],"lockedModules":\[\]\};/);
  assert.match(text, /FW_FEATURES/);
  // 配置只进开关文件；入口页保持静态。
  const page = await fetch(host + '/fw/fw.html', {headers: {Cookie: 'dsh=authenticated'}});
  assert.equal(page.status, 200);
  const html = await page.text();
  assert.ok(!html.includes('__FW_CONFIG__'), '入口页不应被注入配置');
  assert.match(html, /src="fw-features\.js"/);
});
