// Guards the security promises README §6 makes that the host bridge test does not lock down:
// the rental approval address filter, the mutation guards (Origin / JSON / size), the upstream
// response fence, the deployment config file, and URL scheme hygiene.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { apply } from '../index.js';

const dataDir = mkdtempSync(path.join(tmpdir(), 'sib-guards-'));
process.env.SIB_ADVISER_DATA_DIR = dataDir;

const ENV_KEYS = [
  'SIB_SERVICE_URL', 'SIB_INSTANCE_TOKEN', 'SIB_PANEL_ORIGIN',
  'SIB_RENTAL_CONFIRM_URL', 'STILL_IN_BUSINESS_CONFIG', 'STILL_IN_BUSINESS_CONFIG_FILE',
];

async function listen(t, handler) {
  const server = createServer(handler);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

// Mount the plugin on a fake host. `rejection` is the host's admission answer; the default
// (undefined) means "authenticated", which is what lets these tests isolate the plugin's own checks.
async function mount(t, env = {}, rejection = () => undefined) {
  for (const key of ENV_KEYS) delete process.env[key];
  Object.assign(process.env, env);
  t.after(() => { for (const key of ENV_KEYS) delete process.env[key]; });
  const routes = [];
  const base = await listen(t, (request, response) => {
    const target = routes.find((item) => request.url === item.path || request.url.startsWith(item.path + '/'));
    return (target ?? routes[0]).handler(request, response);
  });
  apply({
    connection: { requestRejection: rejection },
    effect(register) { register(); },
    webServer: { register(route) { routes.push(route); } },
  });
  return { base, api: (suffix) => base + '/api/still-in-business' + suffix };
}

test('确认地址只在 https/回环、与实例不同主机、无凭据无查询时下发', async (t) => {
  const cases = [
    ['https://approval.example/rental', true],
    ['http://localhost:8080/rental', true],
    ['http://[::1]/rental', true],
    ['http://approval.example/rental', false],
    ['http://127.0.0.1/rental', false],
    ['https://127.0.0.1/rental', false],
    ['https://user:pass@approval.example/rental', false],
    ['https://approval.example/rental?x=1', false],
    ['https://approval.example/rental#f', false],
    ['https://approval.example/rental/', false],
    ['https://approval.example/other', false],
    ['//approval.example/rental', false],
    ['javascript:alert(1)', false],
    ['data:text/html,x', false],
  ];
  for (const [value, visible] of cases) {
    const { api } = await mount(t, { SIB_RENTAL_CONFIRM_URL: value });
    const body = await (await fetch(api('/rental/config'))).json();
    assert.equal(body.confirmationUrl !== null, visible, value);
  }
});

test('变更请求：Origin 缺失/跨源、非 JSON、超限都在插件侧被拒，合法请求才到上游', async (t) => {
  const received = [];
  const upstream = await listen(t, async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    received.push({ path: request.url, headers: request.headers, body: Buffer.concat(chunks).toString() });
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end('{"ok":true}');
  });
  // The host admission here does NO origin fence on purpose: every 403 below must come from index.js.
  const { base, api } = await mount(t, {
    SIB_SERVICE_URL: upstream,
    SIB_INSTANCE_TOKEN: 'c'.repeat(40),
  });
  const post = (headers, body) => fetch(api('/action'), { method: 'POST', headers, body });

  assert.equal((await post({ 'content-type': 'application/json' }, '{}')).status, 403, '缺少 Origin');
  assert.equal((await post({ origin: 'https://evil.example', 'content-type': 'application/json' }, '{}')).status, 403, '跨源 Origin');
  assert.equal((await post({ origin: base, 'content-type': 'text/plain' }, '{}')).status, 415, '非 JSON');
  const declared = await post({ origin: base, 'content-type': 'application/json' }, 'x'.repeat(17 * 1024));
  assert.equal(declared.status, 413, 'Content-Length 超限');
  assert.equal((await declared.json()).error, 'TOO_LARGE');
  const chunked = await fetch(api('/action'), {
    method: 'POST',
    duplex: 'half',
    headers: { origin: base, 'content-type': 'application/json' },
    body: new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('x'.repeat(9000)));
        controller.enqueue(new TextEncoder().encode('x'.repeat(9000)));
        controller.close();
      },
    }),
  });
  assert.equal(chunked.status, 413, '分块传输超限');
  assert.equal(received.length, 0, '被拒的请求不应触达上游');

  const accepted = await post({ origin: base, 'content-type': 'application/json' }, '{"action":"rename"}');
  assert.equal(accepted.status, 200);
  assert.equal(received.length, 1);
  assert.equal(received[0].headers.origin, upstream, '上游 Origin 必须是实例 origin，而不是浏览器声明的 Origin');
  assert.equal(received[0].body, '{"action":"rename"}');
});

test('上游响应围栏：非 JSON 与重定向一律 502，JSON 原样透传', async (t) => {
  let reply = { status: 200, type: 'application/json', body: '{"ok":true}' };
  const upstream = await listen(t, (request, response) => {
    response.writeHead(reply.status, { 'Content-Type': reply.type, ...(reply.location ? { Location: reply.location } : {}) });
    response.end(reply.body);
  });
  const { api } = await mount(t, { SIB_SERVICE_URL: upstream, SIB_INSTANCE_TOKEN: 'd'.repeat(40) });

  reply = { status: 200, type: 'text/html', body: '<script>alert(1)</script>' };
  const html = await fetch(api('/state'));
  assert.equal(html.status, 502);
  assert.equal((await html.json()).error, 'SIB_RESPONSE');

  reply = { status: 302, type: 'application/json', body: '{}', location: 'https://elsewhere.example/' };
  assert.equal((await fetch(api('/state'))).status, 502, '重定向不得被跟随');

  reply = { status: 201, type: 'application/json; charset=utf-8', body: '{"created":1}' };
  const created = await fetch(api('/state'));
  assert.equal(created.status, 201);
  assert.equal(await created.text(), '{"created":1}');
});

test('部署裁剪：配置文件同样直达 fw-features.js，坏文件 fail-open 到全量', async (t) => {
  const configPath = path.join(dataDir, 'fw.config.json');
  writeFileSync(configPath, '{"disabledModules":["log"],"lockedFeatures":["mentor"]}', 'utf8');
  const first = await mount(t, { STILL_IN_BUSINESS_CONFIG_FILE: configPath });
  const text = await (await fetch(first.base + '/fw/fw-features.js')).text();
  assert.match(text, /^window\.__FW_CONFIG__=\{"disabledFeatures":\[\],"disabledModules":\["log"\],"lockedFeatures":\["mentor"\],"lockedModules":\[\]\};/);

  const missing = await mount(t, { STILL_IN_BUSINESS_CONFIG_FILE: path.join(dataDir, 'absent.json') });
  const fallback = await (await fetch(missing.base + '/fw/fw-features.js')).text();
  assert.match(fallback, /^window\.__FW_CONFIG__=\{"disabledFeatures":\[\],"disabledModules":\[\],"lockedFeatures":\[\],"lockedModules":\[\]\};/);
});

test('面板地址只产出 http(s)：x-forwarded-proto 不能改写 scheme', async (t) => {
  const { api } = await mount(t, {});
  const body = await (await fetch(api('/panel/config'), { headers: { 'x-forwarded-proto': 'javascript' } })).json();
  assert.equal(body.mode, 'local');
  assert.match(body.panelUrl, /^http:\/\//);
  const comma = await (await fetch(api('/panel/config'), { headers: { 'x-forwarded-proto': 'https, http' } })).json();
  assert.match(comma.panelUrl, /^https:\/\//);
});
