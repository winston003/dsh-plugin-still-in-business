/* 宿主适配（MCP Apps 视图侧）：由 lib/ui-bundle.mjs 内联到单文件包的 </body> 之前，先于游戏脚本运行。
 *
 * 【怎么考虑】
 * - 桥：MCP Apps 的 JSON-RPC over postMessage——ui/initialize 握手、resources/read 取存档、tools/call 写存档、
 *   ui/notifications/size-changed 报尺寸、ui/request-display-mode 要全屏、ui/download-file 代下载。
 *   规范明说 SDK 的 App 类"只是一个便利封装，不是必需"，这里零依赖手写，包里不带任何运行时。
 * - 存档：沙箱 iframe 没有可靠的持久存储（宿主通常按会话换 origin），所以把 window.localStorage /
 *   sessionStorage 换成内存垫片：启动前从服务端文件灌入，写入后节流写回。游戏代码因此一行不用改。
 * - 启动：存档就绪后，把惰性块里的游戏脚本按原顺序注入执行——游戏的 store.get 是同步读，
 *   必须先灌好存档再起跑。没有宿主（直接打开文件预览）时垫片不装，行为与独立网页一致。
 * - 失败要诚实：读不到存档、写入被拒都在角标里说清楚，不静默吞掉。
 */
(function () {
  'use strict';

  var PROTOCOL_VERSION = '2026-01-26';   // MCP Apps 扩展版本（ui/initialize.protocolVersion）
  var INERT_SCRIPT_TYPE = 'application/x-sib-script';   // 须与 lib/ui-bundle.mjs 的 INERT_SCRIPT_TYPE 一致
  var STORE_URI = 'fwsave://still-in-business/local-storage';
  var SAVE_TOOL = 'save_local_storage';
  var MIRROR_KEY = '__sib_host_mirror__';   // 真实 localStorage 里的镜像键（不属于游戏条目）
  var HANDSHAKE_TIMEOUT_MS = 1500;
  var READ_TIMEOUT_MS = 4000;
  var FLUSH_DELAY_MS = 800;
  var FLUSH_TIMEOUT_MS = 15000;
  var INLINE_HEIGHT = 720;                  // 内联卡片申请的高度：装得下 3D 街区与窗口系统
  var APP_NAME = 'still-in-business';
  var version = (document.querySelector('meta[name="still-in-business-version"]') || {}).content || '0';

  var host = null;
  try { host = window.parent && window.parent !== window ? window.parent : null; } catch (e) { host = null; }
  var bridge = null;            // 握手成功后：{hostContext, hostCapabilities}
  var nextId = 1;
  var pending = new Map();      // id → {resolve, reject, timer}
  var hostHandlers = Object.create(null);   // 宿主 → 视图的请求（ui/resource-teardown、ping）
  var local = new Map();        // 游戏可见的 localStorage 条目（字符串 → 字符串）
  var session = new Map();      // 会话条目（如切换语言后的续玩标记），不进服务端
  var rev = 0, updatedAt = 0;
  var dirty = new Set();
  var flushTimer = 0, mirrorTimer = 0, flushing = false;
  var serverWritable = true, firstFlush = true, failures = 0, permanentFailure = false;
  var realLocal = null, realSession = null;
  var ui = null;
  var diagnostics = {app: APP_NAME, version: version, mode: host ? 'handshake' : 'standalone', ready: false, bridge: false, rev: 0, serverWritable: true};
  window.__SIB_HOST__ = diagnostics;

  // ---------- JSON-RPC over postMessage ----------
  function post(message) { host.postMessage(message, '*'); }
  function notify(method, params) { post({jsonrpc: '2.0', method: method, params: params}); }
  function failure(code, message) { var error = new Error(message); error.code = code; return error; }

  function request(method, params, timeoutMs) {
    return new Promise(function (resolve, reject) {
      var id = nextId++;
      var timer = setTimeout(function () {
        pending.delete(id);
        reject(failure('TIMEOUT', method + ' 在 ' + timeoutMs + 'ms 内没有应答'));
      }, timeoutMs);
      pending.set(id, {resolve: resolve, reject: reject, timer: timer});
      post({jsonrpc: '2.0', id: id, method: method, params: params});
    });
  }

  function reply(id, result) { post({jsonrpc: '2.0', id: id, result: result}); }
  function replyError(id, code, message) { post({jsonrpc: '2.0', id: id, error: {code: code, message: message}}); }

  function logToHost(level, data) {
    if (!bridge) return;
    try { notify('notifications/message', {level: level, logger: APP_NAME, data: typeof data === 'string' ? data : JSON.stringify(data)}); } catch (e) { /* 日志丢了不影响游戏 */ }
  }

  window.addEventListener('message', function (event) {
    if (!host || event.source !== host) return;
    var data = event.data;
    if (!data || typeof data !== 'object' || data.jsonrpc !== '2.0') return;
    if (data.id !== undefined && data.id !== null && !data.method) {
      var entry = pending.get(data.id);
      if (!entry) return;
      pending.delete(data.id);
      clearTimeout(entry.timer);
      if (data.error) {
        var rpcError = failure(data.error.code, data.error.message || 'JSON-RPC error');
        // "方法/工具不存在"不是抖动：宿主不放行面板专用的保存工具，重试多少次都一样。
        rpcError.permanent = data.error.code === -32601 || (data.error.code === -32602 && /unknown tool/i.test(rpcError.message));
        entry.reject(rpcError);
      } else entry.resolve(data.result);
      return;
    }
    if (typeof data.method !== 'string') return;
    if (data.id !== undefined && data.id !== null) {
      // 宿主 → 视图的请求：只认规范里的两个，其余如实回"方法不存在"。
      var handler = hostHandlers[data.method];
      if (!handler) return replyError(data.id, -32601, 'Method not found: ' + data.method);
      Promise.resolve().then(function () { return handler(data.params || {}); }).then(function (result) { reply(data.id, result); },
        function (error) { replyError(data.id, -32000, error.message || 'handler failed'); });
      return;
    }
    if (data.method === 'ui/notifications/host-context-changed') mergeHostContext(data.params || {});
  });

  function mergeHostContext(partial) {
    if (!bridge) return;
    bridge.hostContext = Object.assign({}, bridge.hostContext, partial);
    reportSize();
    syncChips();
  }

  // ---------- 启动 ----------
  async function boot() {
    realLocal = openStorage('localStorage');
    realSession = openStorage('sessionStorage');
    if (host) bridge = await handshake();
    diagnostics.mode = bridge ? 'host' : 'standalone';
    diagnostics.bridge = !!bridge;
    if (bridge) {
      ensureUi();   // 先建角标再取存档：取档失败的提示才有地方亮出来
      await hydrate();
      reportSize();
      syncChips();
      wireHostIntegrations();
    }
    installShims();
    diagnostics.rev = rev;
    runGame();
    diagnostics.ready = true;
    document.dispatchEvent(new CustomEvent('sib-host-ready', {detail: diagnostics}));
    logToHost('info', 'ready ' + JSON.stringify({mode: diagnostics.mode, rev: rev, entries: local.size}));
  }

  function openStorage(name) {
    try { var storage = window[name]; var probe = '__sib_probe__'; storage.setItem(probe, '1'); storage.removeItem(probe); return storage; } catch (e) { return null; }
  }

  async function handshake() {
    try {
      var result = await request('ui/initialize', {
        appCapabilities: {availableDisplayModes: ['inline', 'fullscreen']},
        appInfo: {name: APP_NAME, version: version},
        protocolVersion: PROTOCOL_VERSION,
      }, HANDSHAKE_TIMEOUT_MS);
      notify('ui/notifications/initialized');
      return {hostContext: (result && result.hostContext) || {}, hostCapabilities: (result && result.hostCapabilities) || {}};
    } catch (error) {
      // 有父窗口但不是 MCP Apps 宿主：按独立网页处理，不打扰控制台以外的任何人。
      console.warn('[still-in-business] 没有可用的 MCP Apps 宿主，按独立网页启动：' + error.message);
      return null;
    }
  }

  function emptyDoc() { return {rev: 0, updatedAt: 0, entries: {}}; }
  function validDoc(value) {
    return !!(value && Number.isInteger(value.rev) && Number.isFinite(value.updatedAt) && value.entries && typeof value.entries === 'object' && !Array.isArray(value.entries));
  }
  function parseEntries(entries) {
    var map = new Map();
    Object.keys(entries).forEach(function (key) { var value = entries[key]; if (typeof value === 'string') map.set(key, value); });
    return map;
  }

  async function hydrate() {
    var doc = emptyDoc();
    var notice = '';
    try {
      var result = await request('resources/read', {uri: STORE_URI}, READ_TIMEOUT_MS);
      var text = result && Array.isArray(result.contents) && result.contents[0] && result.contents[0].text;
      var parsed = text ? JSON.parse(text) : null;
      if (!validDoc(parsed)) throw failure('BAD_DOC', '存档文件格式不对');
      doc = parsed;
    } catch (error) {
      notice = '未能读取存档，以空白开局';   // 读完再决定要不要亮出来：镜像里可能有更新的进度
      console.warn('[still-in-business] 读取存档失败：' + error.message);
    }
    // 镜像是上次会话写进沙箱 origin 的副本。它比服务端新，说明那次的进度没写进存档文件（比如授权被拒过）——
    // 以镜像为准并补写回服务端；否则以服务端为准。
    var mirror = readMirror();
    if (mirror && mirror.updatedAt > doc.updatedAt) {
      local = parseEntries(mirror.entries);
      rev = doc.rev;
      updatedAt = mirror.updatedAt;
      local.forEach(function (_, key) { dirty.add(key); });
      notice = '已从上次未同步的进度继续';
    } else {
      local = parseEntries(doc.entries);
      rev = doc.rev;
      updatedAt = doc.updatedAt;
    }
    // 切换语言会 reload：续玩标记放在会话存储里，沙箱 origin 若保留会话存储就原样接上。
    if (realSession) {
      for (var index = 0; index < realSession.length; index++) {
        var key = realSession.key(index);
        if (key) session.set(key, realSession.getItem(key));
      }
    }
    if (notice) flashStatus(notice, 'warn', 6000);
  }

  function readMirror() {
    if (!realLocal) return null;
    try { var parsed = JSON.parse(realLocal.getItem(MIRROR_KEY) || 'null'); return validDoc(parsed) ? parsed : null; } catch (e) { return null; }
  }
  function writeMirror() {
    if (!realLocal) return;
    try {
      var entries = {};
      local.forEach(function (value, key) { entries[key] = value; });
      realLocal.setItem(MIRROR_KEY, JSON.stringify({rev: rev, updatedAt: updatedAt || Date.now(), entries: entries}));
    } catch (e) { /* 配额或权限问题：镜像只是兜底，丢了不影响主路径 */ }
  }

  // 存储垫片：实现 Storage 的全部方法。游戏只用到 getItem/setItem/removeItem，其余补齐是为了语义完整。
  function createStorage(map, backend, afterWrite) {
    return {
      get length() { return backend ? backend.length : map.size; },
      key: function (index) {
        if (backend) return backend.key(index);
        return Array.from(map.keys())[index] ?? null;
      },
      getItem: function (key) {
        key = String(key);
        return map.has(key) ? map.get(key) : null;
      },
      setItem: function (key, value) {
        key = String(key); value = String(value);
        if (map.get(key) === value) return;   // 值没变不算写入：别为一次空保存去打扰宿主授权
        map.set(key, value);
        if (backend) backend.setItem(key, value);
        afterWrite(key);
      },
      removeItem: function (key) {
        key = String(key);
        if (!map.delete(key)) return;
        if (backend) backend.removeItem(key);
        afterWrite(key);
      },
      clear: function () {
        var keys = Array.from(map.keys());
        map.clear();
        if (backend) backend.clear();
        keys.forEach(afterWrite);
      },
    };
  }

  function override(name, value) {
    Object.defineProperty(window, name, {configurable: true, enumerable: true, get: function () { return value; }});
  }

  function installShims() {
    if (!bridge) {
      // 独立网页：真实存储可用就原样直通；不可用（隐私模式、file:// 限制）给一份内存垫片让游戏照样能跑。
      if (realLocal) return;
      override('localStorage', createStorage(new Map(), null, function () {}));
      override('sessionStorage', createStorage(new Map(), realSession, function () {}));
      return;
    }
    var markDirty = function (key) { dirty.add(key); scheduleFlush(FLUSH_DELAY_MS); scheduleMirror(); };
    override('localStorage', createStorage(local, null, markDirty));
    override('sessionStorage', createStorage(session, realSession, function () {}));
  }

  // ---------- 写回存档 ----------
  function newRequestId() {
    try { return crypto.randomUUID(); } catch (e) { return 'fw-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
  }
  function scheduleFlush(delay) {
    if (flushTimer || !bridge || !serverWritable) return;
    flushTimer = setTimeout(flush, delay);
  }
  function scheduleMirror() {
    if (mirrorTimer) return;
    mirrorTimer = setTimeout(function () { mirrorTimer = 0; writeMirror(); }, FLUSH_DELAY_MS);
  }
  function snapshotDirty() {
    var patch = {};
    dirty.forEach(function (key) { patch[key] = local.has(key) ? local.get(key) : null; });
    dirty.clear();
    return patch;
  }
  function restoreDirty(patch) { Object.keys(patch).forEach(function (key) { dirty.add(key); }); }

  // 宿主拒绝（用户在授权框点了"不允许"）与临时故障要分开处理：前者重试只会再弹一次框，
  // 该停下来等用户；后者该自动重试。判定依据是工具结果的 isError 与常见拒绝措辞。
  function isDenied(error) {
    if (!error) return false;
    if (error.denied) return true;
    var message = String(error.message || '');
    return /denied|not allowed|reject|拒绝|不允许|取消/i.test(message);
  }

  async function flush() {
    flushTimer = 0;
    if (flushing || !dirty.size || !bridge || !serverWritable) return;
    flushing = true;
    if (firstFlush) setStatus('首次保存若弹出授权，请选「始终允许」', 'warn', 0);
    else setStatus('保存中…', 'busy', 0);
    var patch = snapshotDirty();
    try {
      var result = await request('tools/call', {name: SAVE_TOOL, arguments: {requestId: newRequestId(), baseRev: rev, entries: patch}}, FLUSH_TIMEOUT_MS);
      var payload = (result && result.structuredContent) || {};
      if (result && result.isError) {
        if (payload.error === 'STALE' && typeof payload.rev === 'number') {
          // 别处（另一个视图）改过存档：以服务端当前版本为基，把这次的改动叠上去重写一次。
          if (rev === payload.rev) throw failure('STALE', '存档版本冲突且无法推进');
          rev = payload.rev;
          restoreDirty(patch);
          return;
        }
        var denied = failure('SAVE_FAILED', (result.content && result.content[0] && result.content[0].text) || 'save rejected');
        denied.denied = payload.error === 'DENIED' || payload.error === 'UNKNOWN_TOOL';
        throw denied;
      }
      if (typeof payload.rev !== 'number') throw failure('BAD_RESULT', '保存结果缺少版本号');
      rev = payload.rev;
      updatedAt = payload.updatedAt || Date.now();
      diagnostics.rev = rev;
      failures = 0;
      firstFlush = false;
      setStatus('已保存', 'ok', 1500);
    } catch (error) {
      restoreDirty(patch);
      if (isDenied(error) || error.permanent) {
        serverWritable = false;
        diagnostics.serverWritable = false;
        permanentFailure = !!error.permanent;
        setStatus(permanentFailure ? '此界面不支持写入存档 · 进度只留在本视图' : '存档未写入 · 点击重试', 'error', 0);
      } else {
        failures++;
        setStatus('存档写入失败 · 自动重试中', 'warn', 4000);
      }
      console.warn('[still-in-business] 保存失败：' + error.message);
      logToHost('warning', 'save failed: ' + error.message);
    } finally {
      flushing = false;
      writeMirror();
      if (dirty.size && serverWritable) scheduleFlush(Math.min(FLUSH_DELAY_MS * Math.pow(2, failures), 15000));
    }
  }

  // 宿主要回收视图前会先发 ui/resource-teardown；Antigravity 这类宿主不发，所以平时就按节流积极写。
  hostHandlers['ui/resource-teardown'] = async function () {
    clearTimeout(flushTimer);
    flushTimer = 0;
    await flush();
    writeMirror();
    return {};
  };
  hostHandlers['ping'] = function () { return {}; };
  window.addEventListener('pagehide', function () { writeMirror(); clearTimeout(flushTimer); flushTimer = 0; flush(); });
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') { writeMirror(); } });

  // ---------- 尺寸、显示模式、下载 ----------
  function reportSize() {
    if (!bridge) return;
    var dims = bridge.hostContext.containerDimensions || {};
    if ('height' in dims || 'width' in dims) return;   // 固定尺寸：宿主说了算
    var max = 'maxHeight' in dims && dims.maxHeight ? dims.maxHeight : INLINE_HEIGHT;
    notify('ui/notifications/size-changed', {height: Math.max(320, Math.min(INLINE_HEIGHT, max))});
  }

  function requestFullscreen() {
    if (!bridge) return Promise.resolve(null);
    var context = bridge.hostContext;
    var modes = context.availableDisplayModes || [];
    if (context.displayMode === 'fullscreen' || (modes.length && modes.indexOf('fullscreen') === -1)) return Promise.resolve(context.displayMode || null);
    return request('ui/request-display-mode', {mode: 'fullscreen'}, 3000).then(function (result) {
      if (result && result.mode) { context.displayMode = result.mode; syncChips(); }
      return result && result.mode;
    }, function () { return null; });
  }

  // 沙箱 iframe 里 <a download> 多半被拦；规范给的出口是 ui/download-file，由宿主在沙箱外完成下载。
  // 拦截不到或宿主不支持时，原样放行点击，让浏览器自己决定。
  var blobUrls = new Map();
  var nativeCreateObjectURL = typeof URL.createObjectURL === 'function' ? URL.createObjectURL : null;
  if (nativeCreateObjectURL) {
    URL.createObjectURL = function (object) {
      var url = nativeCreateObjectURL.call(URL, object);
      if (object && typeof object === 'object') blobUrls.set(url, object);
      return url;
    };
  }

  function blobToBase64(blob) {
    return blob.arrayBuffer().then(function (buffer) {
      var bytes = new Uint8Array(buffer), binary = '', chunk = 32768;
      for (var index = 0; index < bytes.length; index += chunk) binary += String.fromCharCode.apply(null, bytes.subarray(index, index + chunk));
      return btoa(binary);
    });
  }

  function wireHostIntegrations() {
    window.addEventListener('resize', reportSize);
    // 第一次点击即申请全屏：内联卡片装不下 3D 经营界面，让玩家点一下就展开，而不是先挤着玩。
    var expanded = false;
    document.addEventListener('pointerdown', function (event) {
      if (expanded || (event.target.closest && event.target.closest('[data-sib-host]'))) return;
      expanded = true;
      requestFullscreen();
    }, true);
    document.addEventListener('click', function (event) {
      var anchor = event.target.closest && event.target.closest('a[download]');
      if (!anchor || anchor.dataset.sibNative !== undefined || !blobUrls.has(anchor.href)) return;
      var blob = blobUrls.get(anchor.href);
      event.preventDefault();
      blobToBase64(blob).then(function (base64) {
        return request('ui/download-file', {contents: [{type: 'resource', resource: {
          uri: 'file:///' + encodeURIComponent(anchor.download || 'download'), mimeType: blob.type || 'application/octet-stream', blob: base64,
        }}]}, 15000);
      }).then(function (result) { if (result && result.isError) throw failure('DENIED', 'download denied'); }, function (error) {
        console.warn('[still-in-business] 宿主未代下载，改回浏览器默认行为：' + error.message);
        anchor.dataset.sibNative = '1';
        anchor.click();
      });
    }, true);
  }

  // ---------- 角标（左下角：游戏自己的 UI 不占这个角） ----------
  var CHIP_CSS = [
    '[data-sib-host]{position:fixed;left:max(12px,env(safe-area-inset-left,0px));bottom:max(12px,env(safe-area-inset-bottom,0px));z-index:2147483000;display:flex;gap:6px;align-items:center;font:600 12px/1.2 system-ui,-apple-system,"PingFang SC","Microsoft YaHei",sans-serif}',
    '[data-sib-host] button,[data-sib-host] span{border:0;border-radius:999px;padding:6px 11px;background:rgba(24,30,48,.78);color:#fff;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.25)}',
    '[data-sib-host] span{cursor:default}',
    '[data-sib-host] [hidden]{display:none}',
    '[data-sib-host] [data-tone=ok]{background:rgba(22,101,52,.9)}',
    '[data-sib-host] [data-tone=warn]{background:rgba(146,64,14,.92)}',
    '[data-sib-host] [data-tone=error]{background:rgba(153,27,27,.95)}',
  ].join('\n');

  function ensureUi() {
    if (ui) return ui;
    var style = document.createElement('style');
    style.setAttribute('data-sib-host-style', '');
    style.textContent = CHIP_CSS;
    var box = document.createElement('div');
    box.setAttribute('data-sib-host', '');
    box.innerHTML = '<button type="button" data-sib-full hidden>⤢ 全屏</button><span data-sib-status role="status" hidden></span>';
    document.body.appendChild(style);
    document.body.appendChild(box);
    ui = {box: box, full: box.querySelector('[data-sib-full]'), status: box.querySelector('[data-sib-status]'), hideTimer: 0};
    ui.full.addEventListener('click', function () { requestFullscreen(); });
    ui.status.addEventListener('click', function () {
      if (serverWritable || permanentFailure) return;
      serverWritable = true;   // 用户主动重试：下一次保存会再弹一次授权
      diagnostics.serverWritable = true;
      failures = 0;
      scheduleFlush(0);
    });
    return ui;
  }

  function setStatus(text, tone, autoHideMs) {
    if (!ui) return;
    clearTimeout(ui.hideTimer);
    ui.status.textContent = text;
    ui.status.setAttribute('data-tone', tone);
    ui.status.hidden = false;
    if (autoHideMs) ui.hideTimer = setTimeout(function () { ui.status.hidden = true; }, autoHideMs);
  }
  function flashStatus(text, tone, autoHideMs) { if (bridge) setStatus(text, tone, autoHideMs); }

  function syncChips() {
    if (!ui || !bridge) return;
    var context = bridge.hostContext;
    var modes = context.availableDisplayModes || [];
    ui.full.hidden = !(context.displayMode === 'inline' && (!modes.length || modes.indexOf('fullscreen') !== -1));
  }

  // ---------- 注入游戏脚本 ----------
  function runGame() {
    var blocks = document.querySelectorAll('script[type="' + INERT_SCRIPT_TYPE + '"]');
    for (var index = 0; index < blocks.length; index++) {
      var block = blocks[index];
      var script = document.createElement('script');
      script.textContent = block.textContent;
      script.setAttribute('data-sib-src', block.getAttribute('data-sib-src') || '');
      try {
        block.replaceWith(script);   // 内联脚本插入即执行：保持文档顺序，等价于原来的 defer 顺序
      } catch (error) {
        showFatal('游戏脚本 ' + script.getAttribute('data-sib-src') + ' 没能启动', error);
        return;
      }
    }
    if (!blocks.length) showFatal('内联包里没有游戏脚本', new Error('no inert scripts'));
  }

  function showFatal(title, error) {
    console.error('[still-in-business] ' + title + ': ' + (error && error.message));
    logToHost('error', title + ': ' + (error && error.message));
    if (!document.querySelector('style[data-sib-host-style]')) {
      var style = document.createElement('style');
      style.setAttribute('data-sib-host-style', '');
      style.textContent = CHIP_CSS;
      document.head.appendChild(style);
    }
    var box = document.createElement('div');
    box.setAttribute('data-sib-host', '');
    box.innerHTML = '<span data-tone="error"></span>';
    box.firstChild.textContent = title + ' — ' + (error && error.message);
    document.body.appendChild(box);
  }

  boot().catch(function (error) { showFatal('游戏没能启动', error); });
})();
