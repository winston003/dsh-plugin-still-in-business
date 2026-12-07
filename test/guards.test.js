// Guards the security promises README §6 makes that the host bridge test does not lock down:
// the rental approval address filter, the mutation guards (Origin / JSON / size), the upstream
// response fence, the deployment config file, and URL scheme hygiene.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { loadDeployment } from '../lib/deployment.mjs';
import { resolveFrontConfig } from '../lib/front-config.mjs';
import { apply } from '../index.js';

const dataDir = mkdtempSync(path.join(tmpdir(), 'sib-guards-'));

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

test('deployment.json 兜底：无文件零影响，service 填默认值，env 永远优先，坏文件 fail-open', () => {
  const read = (file) => readFileSync(file, 'utf8');
  const root = mkdtempSync(path.join(tmpdir(), 'sib-deploy-test-'));
  const load = (env) => loadDeployment(env, { root, read });

  // 无文件：原 env 原样返回，零副作用。
  const none = load({ SIB_INSTANCE_TOKEN: 't'.repeat(40) });
  assert.deepEqual(none, { env: { SIB_INSTANCE_TOKEN: 't'.repeat(40) } });

  // service 段只填未设置的键；env 已设的键永远优先。
  writeFileSync(path.join(root, 'deployment.json'), JSON.stringify({
    service: { url: 'https://runtime.example', token: 'dep-token', panelOrigin: 'https://panel.example' },
  }), 'utf8');
  const filled = load({});
  assert.deepEqual(
    { url: filled.env.SIB_SERVICE_URL, token: filled.env.SIB_INSTANCE_TOKEN, panel: filled.env.SIB_PANEL_ORIGIN },
    { url: 'https://runtime.example', token: 'dep-token', panel: 'https://panel.example' },
  );
  const overridden = load({ SIB_SERVICE_URL: 'https://override.example' });
  assert.equal(overridden.env.SIB_SERVICE_URL, 'https://override.example', 'env 覆盖 deployment');
  assert.equal(overridden.env.SIB_PANEL_ORIGIN, 'https://panel.example', '未覆盖的键继续用 deployment');

  // features 段在没有更优先来源时序列化为 STILL_IN_BUSINESS_CONFIG，校验复用 resolveFrontConfig。
  writeFileSync(path.join(root, 'deployment.json'), JSON.stringify({
    features: { disabledFeatures: ['ideaLab'], lockedModules: ['finance'] },
  }), 'utf8');
  const features = load({});
  assert.equal(features.error, undefined);
  const resolved = resolveFrontConfig(features.env);
  assert.deepEqual(resolved.config.disabledFeatures, ['ideaLab']);
  assert.deepEqual(resolved.config.lockedModules, ['finance']);
  // env 已有 STILL_IN_BUSINESS_CONFIG_FILE 时不注入 features。
  const withFile = load({ STILL_IN_BUSINESS_CONFIG_FILE: '/elsewhere.json' });
  assert.equal(withFile.env.STILL_IN_BUSINESS_CONFIG, undefined);

  // 坏文件 fail-open：返回 error 码并回落原 env。
  writeFileSync(path.join(root, 'deployment.json'), '{not json', 'utf8');
  assert.equal(load({}).error, 'DEPLOYMENT_UNREADABLE');
  writeFileSync(path.join(root, 'deployment.json'), '[]', 'utf8');
  assert.equal(load({}).error, 'DEPLOYMENT_NOT_OBJECT');
  writeFileSync(path.join(root, 'deployment.json'), '{"mystery":{}}', 'utf8');
  assert.equal(load({}).error, 'DEPLOYMENT_UNKNOWN_KEY');
  writeFileSync(path.join(root, 'deployment.json'), '{"service":"https://x"}', 'utf8');
  assert.equal(load({}).error, 'DEPLOYMENT_NOT_OBJECT');
});

test('远程运行时模式：回开局页不是死胡同——CSS 不整页隐藏 #title，renderTitle 保留客户端工具入口', () => {
  const css = readFileSync(new URL('../browser/fw-shell.css', import.meta.url), 'utf8');
  assert.ok(!/body\.server-mode #title[,{}]/.test(css), 'server-mode 不得整页隐藏 #title（回开局页会卡死在纯楼层）');
  assert.match(css, /body\.server-mode #title \.tver\{display:none\}/, 'server 模式须藏「进度存浏览器」版本行（文案失实）');
  const mentor = readFileSync(new URL('../browser/fw-content-mentor.js', import.meta.url), 'utf8');
  assert.match(mentor, /FW_SERVER\.enabled[\s\S]{0,400}id === 'resume' \|\| e\.id === 'daily'/, 'renderTitle 必须有 server 变体（回到经营/每日/设置/指南）');
  assert.match(mentor, /trHTML\('☁️ Remote runtime mode/, 'server 变体必须带提示行（走 i18n）');
  const i18n = readFileSync(new URL('../browser/fw-i18n-zh.js', import.meta.url), 'utf8');   // zh 词典已拆分独立成文件
  assert.ok(i18n.includes('"🏠 开局页"') && i18n.includes('"💾 保存并回到开局页"'), 'zh 词典须用「开局页」命名');
});

test('服务端模式菜单：「我的项目 / 新项目」随 #home 一起收起，showHome 兜底，顶栏与功能坞不被经营面板盖住', () => {
  const html = readFileSync(new URL('../browser/fw.html', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../browser/fw-shell.css', import.meta.url), 'utf8');
  const menus = readFileSync(new URL('../browser/fw-hud-menus.js', import.meta.url), 'utf8');

  // #home 在 server 模式下被整层隐藏：打开它的两个入口必须一起收起，分隔线带 .local 以免留下双线。
  assert.match(html, /<hr class="local">\s*<button data-m="projects">/, '本地项目入口前的分隔线须标 .local');
  assert.match(css, /body\.server-mode \.menu hr\.local,body\.server-mode \.menu \[data-m="projects"\],body\.server-mode \.menu \[data-m="new"\]\{display:none!important\}/,
    'server 模式须整组收起「我的项目 / 新项目」及其分隔线');
  // 其余调用点（破产菜单、挑战赛返回）仍可能打开 #home：showHome 开头必须有 server 守卫，否则画面冻结、镜头空转。
  const showHome = menus.slice(menus.indexOf('function showHome() {')).split('\n').slice(1, 4).join('\n');
  assert.match(showHome, /FW_SERVER\.enabled\) return toast\(/, 'showHome 在 server 模式必须直接返回');

  // 顶栏/功能坞靠 left + translateX(-50%) 居中：给它们写 right 不起作用（功能坞还会被挤成细条），
  // 须改用 --smw（抽屉宽）在面板左侧居中；面板收起后回到全宽。
  assert.match(css, /body\.server-mode:not\(\.server-panel-closed\)\{--smw:min\(520px,46vw\)\}/, '抽屉宽度须声明为 --smw，取值与 #serverMode 一致');
  assert.match(css, /#serverMode\{[^}]*width:min\(520px,46vw\)/);
  for (const sel of ['#tb', '#dock']) {
    assert.match(css, new RegExp(sel + '\\{[^}]*left:calc\\(50% - var\\(--smw,0px\\)/2\\)'), sel + ' 须在面板左侧居中');
    assert.match(css, new RegExp(sel + '\\{[^}]*max-width:calc\\(100vw - var\\(--smw,0px\\) - 16px\\)'), sel + ' 的最大宽度须扣掉抽屉');
  }
  assert.doesNotMatch(css, /body\.server-mode[^{}]*#dock\{[^}]*right:/, '不得再给 #dock 写 right（会把居中功能坞挤成细条）');
  assert.doesNotMatch(css, /body\.server-mode[^{}]*#tb\{[^{}]*right:/, '不得再给 #tb 写 right（对 left 居中的顶栏不起作用）');

  // 浮窗的默认落点与拖动夹取按面板左侧的可用宽度算：重置窗口布局后窗口不能落到面板底下。
  assert.match(menus, /const freeW = \(\) => Math\.max\(innerWidth \/ 2, innerWidth - \(document\.getElementById\('serverMode'\)\?\.getBoundingClientRect\(\)\.width \|\| 0\)\)/,
    'freeW 须读取经营面板的实际宽度');
  assert.match(menus, /x = clamp\(x, 60 - w, freeW\(\) - 60\)/, '拖动夹取须以可用宽度为右界');
  assert.match(menus, /Math\.floor\(\(vw - x0 - 16\) \/ \(w \+ 16\)\)/, '默认落点的列数须按可用宽度计算');
  assert.match(menus, /new MutationObserver\(\(\) => \{ const now = freeW\(\) < innerWidth;[^\n]*rePlaceWins\(\); \} \}\)/, '面板开合（无 resize 事件）后浮窗须重新夹取位置');
});

test('设置入口前置：经营页菜单可开设置——tset 独立于 #title，菜单有 settings 项与分发', () => {
  const html = readFileSync(new URL('../browser/fw.html', import.meta.url), 'utf8');
  const tset = html.indexOf('<div id="tset"');
  assert.ok(tset > -1, 'tset 必须存在');
  // #title 的配对闭合（括号深度计数），tset 必须不在其区间内
  const start = html.indexOf('<div id="title"');
  let depth = 0, end = -1;
  for (let i = start; i < html.length; i++) {
    if (html.startsWith('<div', i)) depth++;
    else if (html.startsWith('</div>', i)) { depth--; if (depth === 0) { end = i; break; } }
  }
  assert.ok(end > start, '#title 闭合可解析');
  assert.ok(!(tset > start && tset < end), 'tset 不得在 #title 内（经营态开不了设置）');
  assert.match(html, /data-m="settings"/, '顶栏菜单必须有设置项');
  const menus = readFileSync(new URL('../browser/fw-hud-menus.js', import.meta.url), 'utf8');
  assert.match(menus, /m === 'settings'\) openSettings\(\)/, '菜单分发必须接 openSettings');
  const mentor = readFileSync(new URL('../browser/fw-content-mentor.js', import.meta.url), 'utf8');
  assert.match(mentor, /function openSettings\(\)/, 'openSettings 必须是全局函数（跨文件菜单调用）');
  const css = readFileSync(new URL('../browser/fw-shell.css', import.meta.url), 'utf8');
  assert.match(css, /#tset\{position:fixed[^}]*z-index:1000\}/, '设置 overlay 必须压过经营窗口（zTop 无限爬升）');
});

test('体积分级（K3-2）：默认闸 16KB 不变，超限 413', async (t) => {
  const upstream = await listen(t, async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    response.writeHead(200, { 'Content-Type': 'application/json' });
    response.end('{"ok":true}');
  });
  const { base, api } = await mount(t, { SIB_SERVICE_URL: upstream, SIB_INSTANCE_TOKEN: 'c'.repeat(40) });
  // 默认闸仍在：普通端点（/action 走上游代理，bodyLimitFor 落默认档）17KB 照旧 413
  const stillTight = await fetch(api('/action'), { method: 'POST', headers: { origin: base, 'content-type': 'application/json' }, body: 'x'.repeat(17 * 1024) });
  assert.equal(stillTight.status, 413, '默认 16KB 闸不得放宽');
});

