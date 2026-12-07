// 存档导出/导入端口（.fwsave）——纯函数，不碰 DOM 与 store；fw-hud-menus.js 负责接线。
// 格式 v1：{"fwsave":1,"exportedAt":"ISO","payload":{<projectId>:<project>…}}，payload 即
// localStorage 'founder-tycoon-projects'（STORE）的整包对象。只认带壳格式：裸 JSON 误导入
// 会明确报错，而不是静默写坏存档仓。导入语义（合并在宿主侧完成，见 fw-hud-menus.applyImport）：
// 同 id 覆盖、其余保留；schema 兼容交给 fw-state.migrate()（既有读档路径，不在此重复）。
(function () {
  'use strict';
  const VERSION = 1;
  const MAX_BYTES = 10 * 1024 * 1024;   // localStorage 配额约 5MB/源；10MB 上限只挡异常输入

  function serialize(payload) {
    const clean = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
    return JSON.stringify({ fwsave: VERSION, exportedAt: new Date().toISOString(), payload: clean });
  }

  function parse(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'empty' };
    if (text.length > MAX_BYTES) return { ok: false, error: 'too-large' };
    let data;
    try { data = JSON.parse(text); } catch { return { ok: false, error: 'not-json' }; }
    if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'not-json' };
    if (data.fwsave !== VERSION) return { ok: false, error: 'bad-version' };
    if (!data.payload || typeof data.payload !== 'object' || Array.isArray(data.payload)) return { ok: false, error: 'bad-payload' };
    return { ok: true, payload: data.payload, exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null };
  }

  function summarize(payload) {
    const list = Object.values(payload || {}).filter(p => p && typeof p === 'object');
    return { count: list.length, names: list.map(p => p.name).filter(n => typeof n === 'string' && n).slice(0, 5) };
  }

  globalThis.FW_SAVE_PORT = { VERSION, MAX_BYTES, serialize, parse, summarize };
})();
