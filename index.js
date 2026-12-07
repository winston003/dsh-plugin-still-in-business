import path from 'node:path';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {loadDeployment} from './lib/deployment.mjs';
import {openStore} from './lib/store.mjs';
import {persistenceRoutes, mountPersistence} from './lib/routes/persistence.mjs';
import {FRONT_FEATURE_KEYS, FRONT_MODULE_KEYS, resolveFrontConfig} from './lib/front-config.mjs';
import {COPY_KEYS, MAX_COPY_LENGTH, resolveUiConfig} from './lib/ui-config.mjs';


// 《活过第一年（Still in Business）》DSH 插件宿主侧：纯单机（随包前端 + 本地引擎 + 磁盘存档仓，
// 零配置零依赖）；部署方配置 SIB_* 后，同一份代码升级为远程运行时模式——动作代理到运行时账本、
// 组织确认网关，经济与身份在运行时侧裁决。两种形态共用同一份前端。
//
// 部署裁剪配置与文案覆盖的解析都在 lib/：开关类 fail-open（配错别让部署起不来），
// 文案类逐条丢弃（配错别整份静默清空）。
export {FRONT_FEATURE_KEYS, FRONT_MODULE_KEYS, resolveFrontConfig, COPY_KEYS, MAX_COPY_LENGTH, resolveUiConfig};

export const name = 'still-in-business';
// 依赖声明（本版 cordis 无「可选依赖」写法）：
//   webServer / connection —— 路由与准入（必需）
export const inject = ['webServer', 'connection'];

const route = '/api/still-in-business';
const PACKAGE_VERSION = JSON.parse(readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), 'package.json'), 'utf8')).version;
const frontRoute = '/fw';
// 体积分级：一刀切 16KB 曾把合法大信封 413 掉——/save 存档整键 JSON 可以长到存档仓上限
// （lib/store.mjs MAX_ENTRIES_BYTES = 8MB），超 16KB 后 /save 永久 413、权威副本静默停更。
const maxBodyBytes = 16 * 1024;        // 默认闸：小提交（配置/动作参数等）
const saveBodyBytes = 9 * 1024 * 1024; // /save：≥ 存档仓 8MB + JSON 信封余量
const bodyLimitFor = local => local === 'saveWrite' ? saveBodyBytes : maxBodyBytes;
const responseHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

function reply(response, status, code, message, extra) {
  response.writeHead(status, responseHeaders);
  response.end(JSON.stringify({ ok: false, error: code, message, ...(extra || {}) }));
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

/**
 * The browser-facing panel origin, optionally with ONE path prefix — the shape
 * a trusted-app gateway mount produces (`http://console:3199/bizsim`). Same-host
 * prefix mounting is what lets the panel iframe share the console's session
 * cookie: a cross-host iframe never sends SameSite=Lax credentials, so the
 * panel would bounce to the login page forever. The prefix is a deployment
 * routing fact, not free-form text: a single lowercase slug segment, no
 * trailing slash, no query, no credentials. Anything else stays closed — the
 * panel must never guess.
 */
function panelMountOrigin(value) {
  try {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (url.search || url.hash || url.username || url.password) return null;
    const path = url.pathname.replace(/\/+$/, '');
    if (path === '') return url.origin;
    if (!/^\/[a-z0-9][a-z0-9-]*$/.test(path)) return null;
    return url.origin + path;
  } catch {
    return null;
  }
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
  if (!rawPath?.startsWith(route + '/')) return null;
  const querysplit = String(rawPath).split(/[?#]/);
  const hasQuery = querysplit.length > 1;
  const path = querysplit[0].slice(route.length);
  // 只读轮询端点允许 since 查询串；其余端点维持既有禁 query 姿态。
  if (hasQuery) return null;
  if (path === '/action') return { method: 'POST', path };
  // 领域路由模块（P1 划边界）：路由表由模块导出，handler 由模块 mount。
  for (const [prefix, spec] of Object.entries({...persistenceRoutes})) {
    if (path === prefix && (Array.isArray(spec.method) ? spec.method : [spec.method]).includes(method)) {
      return {method, path, local: spec.local(method)};
    }
  }
  if (path === '/observations') return { method: 'POST', path };
  if (path === '/panel/config') return { method: 'GET', path, local: 'panelConfig' };
  if (path === '/rental/config') return { method: 'GET', path, local: 'config' };
  if (path === '/customer/config') return { method: 'GET', path, local: 'customerConfig' };
  // 广场/信箱已退役：插件不再代理 plaza/inbox/posts。
  if (path === '/state') return { method: 'GET', path };
  return null;
}

async function readBody(request, limit = maxBodyBytes) {
  if (Number(request.headers['content-length']) > limit) {
    request.resume();
    return null;
  }
  const chunks = [];
  let length = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    length += chunk.length;
    if (length > limit) {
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
  'fw.html', 'action-names.js', 'fw-adapter.js', 'fw-citizens.js', 'fw-config.js', 'fw-content-mentor.js', 'fw-coroner.js', 'fw-economy.js',
  'fw-features.js', 'fw-save-port.js', 'fw-title-slots.js', 'fw-grid.js', 'fw-hud-menus.js', 'fw-i18n.js', 'fw-i18n-dict.js', 'fw-i18n-zh.js', 'fw-i18n-es.js', 'fw-i18n-pt.js', 'fw-i18n-fr.js', 'fw-i18n-de.js', 'fw-idea-career.js', 'fw-loop.js',
  'fw-operating-model.js', 'fw-postmortem.js', 'fw-scene3d.js', 'fw-scene-market.js', 'fw-server-state.js', 'fw-shell.css',
  'fw-sim-world.js', 'fw-sound.js', 'fw-state.js', 'fw-three.min.js', 'fw-voice.js', 'fw-windows.js',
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
  // SIB_PANEL_ORIGIN may carry the gateway mount's single path prefix (0.1.1);
  // fall back to SIB_SERVICE_URL's bare origin when unset.
  const panelOrigin = panelConfigured ? panelMountOrigin(rawPanelOrigin.trim()) : origin;
  const token = env.SIB_INSTANCE_TOKEN;
  const confirmationAddress = env.SIB_RENTAL_CONFIRM_URL;
  const available = Boolean(origin) && /^[a-zA-Z0-9_-]{32,256}$/.test(token ?? '');
  const dshHome = env.DSH_HOME;
  // ── 唯一数据根（零配置）──
  // 玩家只需：市场下载 → 开始玩。所有持久状态（存档）都在这一棵目录树下，由宿主定位后传给存档仓。
  // 目录优先落在宿主 DSH_HOME（实例私有、与其他安装隔离）；无宿主时回落插件自己的 data/。
  const dataRoot = dshHome
    ? path.join(dshHome, 'still-in-business')
    : path.join(path.dirname(fileURLToPath(import.meta.url)), 'data');
  const savesRoot = path.join(dataRoot, 'saves');                       // 游戏存档
  // 游戏存档仓（方案 A）：权威副本在磁盘，iframe 的 localStorage 只是加速缓存。
  const saveStoreFile = path.join(savesRoot, 'local-storage.json');
  let saveStoreP = null;
  function saveStore() {
    if (!saveStoreP) saveStoreP = openStore({filePath: saveStoreFile}).catch(error => { saveStoreP = null; throw error; });
    return saveStoreP;
  }
  // 领域路由 mount（P1）：handler 实现来自领域模块，依赖显式注入。
  const persistenceHandlers = mountPersistence({saveStore});
  const domainHandlers = {...persistenceHandlers};
  // 守卫：路由表声明的每个 local 名都必须有对应 handler，否则请求会静默落到 404（拼错也测不出来）。
  for (const spec of Object.values({...persistenceRoutes})) {
    for (const m of (Array.isArray(spec.method) ? spec.method : [spec.method])) {
      const local = spec.local(m);
      if (typeof domainHandlers[local] !== 'function') throw new Error('路由 ' + local + ' 在路由表声明但无 handler（拼错或漏 mount）');
    }
  }
  const instanceHeaders = {Authorization: 'Bearer ' + token, Accept: 'application/json'};
  // 部署裁剪配置：解析一次，生成随部署生效的 fw-features.js（前端按开关收起入口与模块）。
  const frontConfig = resolveFrontConfig(env);
  if (frontConfig.error) {
    console.warn('[still-in-business] ' + frontConfig.error + ': feature configuration ignored, everything stays on.');
  }
  // 文案覆盖：坏条目逐条丢弃（保留其余），与开关的 fail-open 相反——文案坏了不该静默清空全站定制。
  const uiConfig = resolveUiConfig(env);
  for (const warning of uiConfig.warnings) {
    console.warn('[still-in-business] ' + warning + ': that copy override is ignored.');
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
      Buffer.from('window.__FW_UI__=' + JSON.stringify(uiConfig.config) + ';\n'),
      bootstrap.body,
    ]);
    featuresCache = {
      body,
      etag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 32) + '"',
      type: frontTypes['.js'],
    };
    return featuresCache;
  }

  // 语言词典按需改发：fw.html 静态引用 fw-i18n-dict.js（桩），这里按 fw-lang cookie 原样改发
  // 对应内置词典（正则只认白名单五个值）。defer 顺序保证 fw-i18n.js 启动时词典已就位；
  // 首访无 cookie 时前端动态补载并写 cookie（见 fw-i18n.js 尾部），本侧不感知。
  async function dictAsset(request) {
    const m = /(?:^|;\s*)fw-lang=(zh|es|pt|fr|de)(?:;|$)/.exec(String(request.headers.cookie || ''));
    return frontAsset(m ? 'fw-i18n-' + m[1] + '.js' : 'fw-i18n-dict.js');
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
        : name === 'fw-i18n-dict.js'
          ? await dictAsset(request)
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
    if (!available && !['panelConfig', 'config', 'customerConfig', 'saveWrite', 'saveRead'].includes(endpoint.local)) {
      return reply(response, 503, 'SIB_UNCONFIGURED', '当前 DSH 实例尚未连接远程运行时。');
    }

    // Derive authentication from this Host instance. No browser identity, credential or cookie is forwarded.
    const headers = {...instanceHeaders};
    let body;
    try {
      if (endpoint.method === 'POST' || endpoint.method === 'PUT') {
        // 宿主准入已做同源围栏；这里再要一次「Origin 存在且与 Host 同源」，
        // 避免宿主换成不带围栏的适配器时，跨站提交被当成实例动作转发出去。
        if (!sameOrigin(request)) return reply(response, 403, 'ORIGIN', '请从《活过第一年》面板提交操作。');
        const contentType = request.headers['content-type']?.split(';')[0].trim().toLowerCase();
        if (contentType !== 'application/json') return reply(response, 415, 'TYPE', '请使用 JSON 提交。');
        body = await readBody(request, bodyLimitFor(endpoint.local));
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
      // 领域路由分派：匹配则交给模块 handler，不匹配落到下面的内联分支。
      if (domainHandlers[endpoint.local]) return domainHandlers[endpoint.local]({request, response, body, endpoint});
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
    };
  }, 'still-in-business: authenticated player API and bundled front end');
}
