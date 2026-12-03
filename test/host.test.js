// Host test: a fake DSH host asserting that the plugin authenticates the browser,
// serves the bundled front end with a strict whitelist, and answers the panel
// config with the standalone (local engine) mode. There is no upstream to proxy:
// this edition only serves the bundled front end.
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import test from 'node:test';
import { apply } from '../index.js';

async function listen(t, handler) {
  const server = createServer(handler);
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise(resolve => server.close(resolve)));
  return `http://127.0.0.1:${server.address().port}`;
}

// The plugin registers two prefix routes: the panel config and the bundled front end.
function hostWithRoutes(t) {
  const routes = [];
  const promise = listen(t, (request, response) => {
    const target = routes.find(item => request.url === item.path || request.url.startsWith(item.path + '/'));
    return (target ?? routes[0]).handler(request, response);
  });
  return { promise, routes };
}

test('单机面板：认证后应答本地模式，静态白名单分发，入口外一律拒绝', async t => {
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

  assert.deepEqual(routes.map(item => item.path), ['/api/still-in-business', '/fw']);
  const panel = await fetch(host + '/api/still-in-business/panel/config', { headers: { Cookie: 'dsh=authenticated' } });
  assert.equal(panel.status, 200);
  assert.deepEqual(await panel.json(), { ok: true, mode: 'local', panelUrl: host + '/fw/fw.html' });

  // 未认证一律 401（宿主准入门）。
  const anonPanel = await fetch(host + '/api/still-in-business/panel/config');
  assert.equal(anonPanel.status, 401);
  const anonFront = await fetch(host + '/fw/fw.html');
  assert.equal(anonFront.status, 401);

  // 随包前端：入口页与白名单资产可取；条件请求 304；白名单外与目录穿越 404。
  const page = await fetch(host + '/fw/fw.html', { headers: { Cookie: 'dsh=authenticated' } });
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-type'), /^text\/html/);
  const html = await page.text();
  assert.match(html, /src="fw-loop\.js"/);
  const asset = await fetch(host + '/fw/fw-loop.js', { headers: { Cookie: 'dsh=authenticated' } });
  assert.equal(asset.status, 200);
  assert.match(asset.headers.get('content-type'), /^text\/javascript/);
  const etag = asset.headers.get('etag');
  await asset.text();
  const conditional = await fetch(host + '/fw/fw-loop.js', { headers: { 'if-none-match': etag, Cookie: 'dsh=authenticated' } });
  assert.equal(conditional.status, 304);
  await conditional.text();
  const unknown = await fetch(host + '/fw/unknown.js', { headers: { Cookie: 'dsh=authenticated' } });
  assert.equal(unknown.status, 404);
  await unknown.text();
  const traversal = await fetch(host + '/fw/..%2Findex.js', { headers: { Cookie: 'dsh=authenticated' } });
  assert.equal(traversal.status, 404);
  await traversal.text();
  const wrongMethod = await fetch(host + '/fw/fw.html', { method: 'POST', headers: { Cookie: 'dsh=authenticated' } });
  assert.equal(wrongMethod.status, 405);
});
