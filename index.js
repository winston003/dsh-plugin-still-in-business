import path from 'node:path';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {createRentalAdviser} from './adviser.js';
import {loadDeployment} from './lib/deployment.mjs';
import {FRONT_FEATURE_KEYS, FRONT_MODULE_KEYS, resolveFrontConfig} from './lib/front-config.mjs';


// 《活过第一年（Still in Business）》DSH 插件宿主侧：默认纯单机（随包前端 + 本地引擎 + 浏览器存档，
// 零配置零依赖）；部署方配置 SIB_* 后，同一份代码升级为远程运行时模式——动作代理到运行时账本、
// 幕僚工作区、组织确认网关，经济与身份在运行时侧裁决。两种形态共用同一份前端。
//
// 部署裁剪配置的解析与 MCP 应用（mcp-app/）共用同一份实现，这里原样再导出。
export {FRONT_FEATURE_KEYS, FRONT_MODULE_KEYS, resolveFrontConfig};

export const name = 'still-in-business';
export const inject = ['webServer', 'connection'];

const route = '/api/still-in-business';
const frontRoute = '/fw';
const maxBodyBytes = 16 * 1024;
const responseHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function reply(response, status, code, message) {
  response.writeHead(status, responseHeaders);
  response.end(JSON.stringify({ ok: false, error: code, message }));
}

function serviceOrigin(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && url.href === url.origin + '/') {
      return url.origin;
    }
  } catch {
    // An unavailable configuration leaves the route closed.
  }
  return null;
}

function rentalConfirmationUrl(value, host) {
  try {
    const url = new URL(value);
    const instance = new URL('http://' + host);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
    const secure = url.protocol === 'https:' || (url.protocol === 'http:' && local);
    if (secure && url.hostname !== instance.hostname && url.pathname.endsWith('/rental') &&
        !url.username && !url.password && !url.search && !url.hash) return url.href;
  } catch {
    // No approval link is advertised unless the origin is usable.
  }
  return null;
}

// The host fence already compares Origin with Host (when Origin is present). Repeat it here so a
// custom host adapter that skips the fence cannot turn a cross-site mutation into an instance action.
function sameOrigin(request) {
  try {
    return new URL(request.headers.origin).host === request.headers.host;
  } catch {
    return false;
  }
}

function destination(rawPath, method) {
  if (!rawPath?.startsWith(route + '/') || /[?#]/.test(rawPath)) return null;
  const path = rawPath.slice(route.length);
  if (path === '/action') return { method: 'POST', path };
  if (path === '/observations') return { method: 'POST', path };
  if (path === '/panel/config') return { method: 'GET', path, local: 'panelConfig' };
  if (path === '/rental/config') return { method: 'GET', path, local: 'config' };
  if (path === '/customer/config') return { method: 'GET', path, local: 'customerConfig' };
  if (path === '/adviser/jobs') return { method: method === 'POST' ? 'POST' : 'GET', path, local: 'adviser' };
  if (path === '/adviser/profile') return { method: method === 'POST' ? 'POST' : 'GET', path, local: 'adviser' };
  if (/^\/adviser\/jobs\/[a-f0-9-]{36}\/file$/.test(path)) return { method: 'GET', path, local: 'adviser' };
  if (/^\/adviser\/jobs\/[a-f0-9-]{36}\/stage$/.test(path)) return { method: 'POST', path, local: 'adviser' };
  // 广场/信箱已退役：插件不再代理 plaza/inbox/posts。
  if (path === '/state') return { method: 'GET', path };
  return null;
}

async function readBody(request) {
  if (Number(request.headers['content-length']) > maxBodyBytes) {
    request.resume();
    return null;
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > maxBodyBytes) {
      request.resume();
      return null;
    }
    chunks.push(chunk);
  }
  return Buffer.concat(chunks, length);
}

// 单机前端：browser/ 内随包分发的活过第一年（Still in Business）玩家前端（AGPL-3.0，见 browser/PROVENANCE.md）。
// 只按精确文件名白名单分发；白名单外（含目录穿越与未知路径）一律 404。fw-server-state.js 定义 FW_SERVER
// 远程运行时桥，未启用时前端走本地引擎。
const frontDir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'browser');
export const frontFiles = new Set([
  'fw.html', 'fw-adapter.js', 'fw-config.js', 'fw-content-mentor.js', 'fw-economy.js',
  'fw-features.js', 'fw-title-slots.js', 'fw-grid.js', 'fw-hud-menus.js', 'fw-i18n.js', 'fw-idea-career.js', 'fw-loop.js',
  'fw-operating-model.js', 'fw-scene3d.js', 'fw-server-state.js', 'fw-shell.css',
  'fw-sim-world.js', 'fw-sound.js', 'fw-state.js', 'fw-three.min.js', 'fw-windows.js',
]);
const frontTypes = {'.css': 'text/css; charset=utf-8', '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8'};
const frontCache = new Map();
async function frontAsset(name) {
  if (!frontFiles.has(name)) return null;
  if (!frontCache.has(name)) {
    const body = await readFile(path.join(frontDir, name));
    frontCache.set(name, {
      body,
      etag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 32) + '"',
      type: frontTypes[path.extname(name)] ?? 'application/octet-stream',
    });
  }
  return frontCache.get(name);
}

function frontName(rawRest) {
  const rest = rawRest.split('?')[0];
  if (rest === '' || rest === '/') return 'fw.html';
  if (!rest.startsWith('/') || rest.slice(1).includes('/')) return null;
  try {
    const name = decodeURIComponent(rest.slice(1));
    return name.includes('/') || name.includes('\\') ? null : name;
  } catch {
    return null;
  }
}

export function apply(ctx) {
  // 部署配置兜底：包内 deployment.json（部署方烘入）提供默认值，进程 env 永远覆盖；
  // 都没有就是纯单机——这是社区默认形态，行为与历史版本一致。
  const deployment = loadDeployment(process.env);
  if (deployment.error) {
    console.warn('[still-in-business] ' + deployment.error + ': deployment file ignored, falling back to the environment.');
  }
  const env = deployment.env;
  // 远程运行时配置：service（账本地址+实例凭据）齐了才算 available；panel 是面板地址覆盖。
  const origin = serviceOrigin(env.SIB_SERVICE_URL);
  const rawPanelOrigin = env.SIB_PANEL_ORIGIN;
  const panelConfigured = typeof rawPanelOrigin === 'string' && rawPanelOrigin.trim() !== '';
  const panelOrigin = panelConfigured ? serviceOrigin(rawPanelOrigin.trim()) : origin;
  const token = env.SIB_INSTANCE_TOKEN;
  const confirmationAddress = env.SIB_RENTAL_CONFIRM_URL;
  const available = Boolean(origin) && /^[a-zA-Z0-9_-]{32,256}$/.test(token ?? '');
  const dshHome = env.DSH_HOME;
  const adviserRoot = env.SIB_ADVISER_DATA_DIR || (dshHome && path.join(dshHome, 'still-in-business', 'rental-adviser'));
  const instanceHeaders = {Authorization: 'Bearer ' + token, Accept: 'application/json'};
  async function customerData(endpoint, data) {
    const upstream = await fetch(origin + '/api/sim' + endpoint, {
      method: data ? 'POST' : 'GET',
      headers: data ? {...instanceHeaders, 'Content-Type':'application/json'} : instanceHeaders,
      body: data ? JSON.stringify(data) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    if (!upstream.ok) throw new Error('Business state or draft handoff is not available.');
    return upstream.json();
  }
  if (available && !adviserRoot) {
    // Without an explicit data directory the adviser panel silently disappears; say why.
    console.warn('[still-in-business] adviser disabled: set SIB_ADVISER_DATA_DIR or DSH_HOME to enable the rental adviser.');
  }
  const adviser = available && adviserRoot ? createRentalAdviser({
    dataDir: path.resolve(adviserRoot),
    getState: () => customerData('/state'),
    getCustomerContext: ({orderId}) => customerData('/customer/orders/' + encodeURIComponent(orderId) + '/context'),
    stageCustomerArtifact: ({orderId, round, jobId, text, sha256, execution}) =>
      customerData('/customer/artifacts', {orderId, round, jobId, text, sha256, execution}),
  }) : null;

  // 部署裁剪配置：解析一次，生成随部署生效的 fw-features.js（前端按开关收起入口与模块）。
  const frontConfig = resolveFrontConfig(env);
  if (frontConfig.error) {
    console.warn('[still-in-business] ' + frontConfig.error + ': feature configuration ignored, everything stays on.');
  }
  // Lazy on first request: a missing asset becomes a 503 on this route instead of an unhandled
  // rejection at plugin load.
  let featuresCache = null;
  async function featuresAsset() {
    if (featuresCache) return featuresCache;
    const bootstrap = await frontAsset('fw-features.js');
    if (!bootstrap) return null;
    const body = Buffer.concat([
      Buffer.from('window.__FW_CONFIG__=' + JSON.stringify(frontConfig.config) + ';\n'),
      bootstrap.body,
    ]);
    featuresCache = {
      body,
      etag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 32) + '"',
      type: frontTypes['.js'],
    };
    return featuresCache;
  }

  // 面板地址要给浏览器用：本机回环按 http，其余尊重反代声明的 x-forwarded-proto，默认 https。
  function requestBase(request) {
    const host = request.headers.host || 'localhost';
    let local = true;
    try {
      local = ['localhost', '127.0.0.1', '[::1]'].includes(new URL('http://' + host).hostname);
    } catch {
      local = true;
    }
    const declared = request.headers['x-forwarded-proto']?.split(',')[0].trim();
    const proto = declared === 'http' || declared === 'https' ? declared : (local ? 'http' : 'https');
    return proto + '://' + host;
  }

  async function frontHandler(request, response) {
    try {
      const rejection = ctx.connection.requestRejection(request);
      if (rejection) return reply(response, rejection, 'DSH_ADMISSION', '请通过当前 DSH 登录入口进入《活过第一年》。');
      if (request.method !== 'GET' && request.method !== 'HEAD') return reply(response, 405, 'METHOD', '此接口未提供这种操作。');
      if (!request.url.startsWith(frontRoute) ||
          (request.url.length !== frontRoute.length && request.url[frontRoute.length] !== '/')) {
        return reply(response, 404, 'NOT_FOUND', '找不到这个资源。');
      }
      const name = frontName(request.url.slice(frontRoute.length));
      // 特性开关文件是动态生成的：部署配置 + 静态引导脚本，配置变更即生效（静态部分仍是白名单资源）。
      const asset = name === 'fw-features.js'
        ? await featuresAsset()
        : await frontAsset(name);
      if (!asset) return reply(response, 404, 'NOT_FOUND', '找不到这个资源。');
      if (request.headers['if-none-match'] === asset.etag) {
        response.writeHead(304, {ETag: asset.etag});
        return response.end();
      }
      response.writeHead(200, {
        'Content-Type': asset.type,
        'Content-Length': asset.body.length,
        ETag: asset.etag,
        'Cache-Control': 'no-cache',
      });
      return response.end(request.method === 'HEAD' ? undefined : asset.body);
    } catch {
      if (!response.headersSent) reply(response, 503, 'FRONT_UNAVAILABLE', '随包前端暂时无法读取，请重启宿主后重试。');
    }
  }

  async function handler(request, response) {
    // A custom webServer route does not inherit the native /api carrier's admission check.
    const rejection = ctx.connection.requestRejection(request);
    if (rejection) return reply(response, rejection, 'DSH_ADMISSION', '请通过当前 DSH 登录入口进入《活过第一年》。');

    const endpoint = destination(request.url, request.method);
    if (!endpoint) return reply(response, 404, 'NOT_FOUND', '找不到这个接口。');
    if (request.method !== endpoint.method) return reply(response, 405, 'METHOD', '此接口未提供这种操作。');
    // 单机模式（未配置运行时）下，面板与确认网关配置端点照常应答（不依赖上游）；其余端点如实 503。
    if (!available && !['panelConfig', 'config', 'customerConfig'].includes(endpoint.local)) {
      return reply(response, 503, 'SIB_UNCONFIGURED', '当前 DSH 实例尚未连接远程运行时。');
    }

    // Derive authentication from this Host instance. No browser identity, credential or cookie is forwarded.
    const headers = {...instanceHeaders};
    let body;
    try {
      if (endpoint.method === 'POST') {
        // 宿主准入已做同源围栏；这里再要一次「Origin 存在且与 Host 同源」，
        // 避免宿主换成不带围栏的适配器时，跨站提交被当成实例动作转发出去。
        if (!sameOrigin(request)) return reply(response, 403, 'ORIGIN', '请从《活过第一年》面板提交操作。');
        const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
        if (contentType !== 'application/json') return reply(response, 415, 'TYPE', '请使用 JSON 提交。');
        body = await readBody(request);
        if (body === null) return reply(response, 413, 'TOO_LARGE', '提交的内容过长。');
        headers['Content-Type'] = 'application/json';
        headers.Origin = origin;
      }

      if (['config','customerConfig'].includes(endpoint.local)) {
        const confirmationUrl = rentalConfirmationUrl(confirmationAddress, request.headers.host);
        const root = confirmationUrl && new URL(confirmationUrl).origin;
        const base = root ? new URL(confirmationUrl).pathname.replace(/\/rental$/, '') : '';
        const config = endpoint.local === 'config' ? {confirmationUrl} : {
          confirmationUrl: root ? root + base + '/customer' : null,
        };
        response.writeHead(200, responseHeaders);
        return response.end(JSON.stringify({ok: true, ...config}));
      }
      if (endpoint.local === 'panelConfig') {
        // 面板地址三态：显式配置的 SIB_PANEL_ORIGIN 非法时 fail-closed（不悄悄回落）；
        // 配置了可用运行时就走远程运行时模式（/fw?server=1，经济与身份在运行时）；
        // 什么都没配就是单机模式——用插件自带前端（/fw/fw.html），本地引擎加浏览器存档。
        if (panelConfigured && !panelOrigin) {
          return reply(response, 503, 'PANEL_UNCONFIGURED', '《活过第一年》面板地址配置无效。');
        }
        if (panelOrigin) {
          response.writeHead(200, responseHeaders);
          return response.end(JSON.stringify({ok: true, mode: 'server', panelUrl: panelOrigin + '/fw?server=1'}));
        }
        if (available) {
          response.writeHead(200, responseHeaders);
          return response.end(JSON.stringify({ok: true, mode: 'server', panelUrl: origin + '/fw?server=1'}));
        }
        response.writeHead(200, responseHeaders);
        return response.end(JSON.stringify({ok: true, mode: 'local', panelUrl: requestBase(request) + frontRoute + '/fw.html'}));
      }
      if (endpoint.local === 'adviser') {
        if (!adviser) return reply(response, 503, 'ADVISER_UNCONFIGURED', '当前实例尚未配置幕僚工作区。');
        const input = new Request('https://dsh.still-in-business.invalid' + request.url, {
          method: endpoint.method,
          headers: body ? {'Content-Type': 'application/json'} : {},
          body,
        });
        const output = await adviser.handle(input);
        const contentType = output.headers.get('content-type');
        const artifact = contentType?.startsWith('text/plain') && endpoint.path.endsWith('/file');
        const name = output.headers.get('content-disposition') === 'inline; filename="delivery.md"' ? 'delivery.md' : 'comparison.md';
        response.writeHead(output.status, {
          ...responseHeaders,
          ...(artifact ? {
            'Content-Type': 'text/plain; charset=utf-8',
            'Content-Disposition': `inline; filename="${name}"`,
            'Content-Security-Policy': "default-src 'none'; sandbox",
          } : {}),
        });
        return response.end(Buffer.from(await output.arrayBuffer()));
      }

      const upstream = await fetch(origin + '/api/sim' + endpoint.path, {
        method: endpoint.method,
        headers,
        body,
        redirect: 'error',
        signal: AbortSignal.timeout(10_000),
      });
      if (!/^application\/json(?:\s*;|$)/i.test(upstream.headers.get('content-type') ?? '')) {
        return reply(response, 502, 'SIB_RESPONSE', '《活过第一年》服务返回了无法读取的响应。');
      }
      const text = await upstream.text();
      response.writeHead(upstream.status, responseHeaders);
      response.end(text);
    } catch {
      if (!response.headersSent) reply(response, 502, 'SIB_UNAVAILABLE', '暂时无法连接《活过第一年》，请稍后重试。');
    }
  }

  ctx.effect(() => {
    const unregisterApi = ctx.webServer.register({ kind: 'prefix', path: route, handler });
    const unregisterFront = ctx.webServer.register({ kind: 'prefix', path: frontRoute, handler: frontHandler });
    return () => {
      unregisterApi();
      unregisterFront();
      void adviser?.close();
    };
  }, 'still-in-business: authenticated player API and bundled front end');
}
