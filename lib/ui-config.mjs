// 部署方文案覆盖（ui 段）：严格白名单 + 逐条校验。
//
// 与 front-config（特性开关）并列、**不共用**——两者失败方向相反：
// - 开关是运营偏好：配错了宁可全量放行，别让部署起不来（fail-open）；
// - 文案是内容：配错了只丢那一条，其余照常生效，并回 warnings 供部署方排查（逐条丢弃）。
// 若把 copy 塞进 features 段，front-config 遇未知键会整份作废，开关会跟着一起丢。
//
// 键集合与前端钩子一一对应：
// - title.line1 / title.line2 / title.version / splash.tag → browser/fw.html 的 data-fw-label
// - title.tag / document.title → fw-operating-model.js 的 applyLabels 特例
// - 其余 15 个 → 页面既有的 data-fw-label（HUD 与 dock 标签），不另起一套 id
// - win.* → 窗口标题按 'win.' + key 动态取键（fw-hud-menus.js / fw-adapter.js）
// test/ui-config.test.js 会断言这份清单与 fw.html 里的钩子集合一致，防止手抄漂移。

export const COPY_KEYS = Object.freeze([
  'title.line1', 'title.line2', 'title.tag', 'title.version', 'splash.tag', 'document.title',
  'cash', 'mrr', 'customers', 'quality', 'valuation',
  'product', 'validate', 'market', 'finance', 'team', 'hire', 'office', 'build', 'pitch', 'log',
  // 窗口标题走 FW_MODEL.label('win.' + key) 动态取键，页面上没有静态 data-fw-label，单独列出。
  'win.product', 'win.validate', 'win.market', 'win.finance', 'win.team', 'win.hire',
  'win.build', 'win.pitch', 'win.log', 'win.person', 'win.flow',
]);

// 可隐藏的顶部统计单元：与 browser/fw.html 里 [data-v] 的取值一一对应（短名，非 label 键）。
// 只开放统计条——dock 的显隐已由 features 的 disabledModules 负责，不在这里重复一套。
export const HIDE_KEYS = Object.freeze(['cash', 'mrr', 'cust', 'val', 'q', 'day', 'clock']);

// 文案上限：标题页是单行排版，超长会撑破布局；这里先挡住荒谬输入，不做排版自适应。
export const MAX_COPY_LENGTH = 200;

const emptyUiConfig = () => ({copy: {}, hide: []});

export function resolveUiConfig(env = process.env) {
  const warnings = [];
  const source = env.STILL_IN_BUSINESS_UI;
  if (typeof source !== 'string' || source.trim() === '') return {config: emptyUiConfig(), warnings};
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    return {config: emptyUiConfig(), warnings: ['UI_NOT_JSON']};
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {config: emptyUiConfig(), warnings: ['UI_NOT_OBJECT']};
  }
  for (const key of Object.keys(parsed)) {
    if (key !== 'copy' && key !== 'hide') warnings.push('UI_UNKNOWN_SECTION:' + key);
  }
  const copy = {};
  const raw = parsed.copy;
  if (raw !== undefined) {
    if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
      warnings.push('UI_BAD_COPY');
    } else {
      for (const [key, value] of Object.entries(raw)) {
        if (!COPY_KEYS.includes(key)) { warnings.push('UI_UNKNOWN_KEY:' + key); continue; }
        if (typeof value !== 'string' || value.length > MAX_COPY_LENGTH) { warnings.push('UI_BAD_VALUE:' + key); continue; }
        copy[key] = value;
      }
    }
  }
  // 隐藏项：同一条 jsonb 里的第二段。未知 id 只丢该条——隐藏写错的后果是"某项还在"，
  // 比整份丢弃导致"什么都没隐藏"更接近部署方的本意。
  const hide = [];
  const rawHide = parsed.hide;
  if (rawHide !== undefined) {
    if (!Array.isArray(rawHide)) {
      warnings.push('UI_BAD_HIDE');
    } else {
      for (const id of rawHide) {
        if (typeof id !== 'string' || !HIDE_KEYS.includes(id)) { warnings.push('UI_UNKNOWN_HIDE:' + String(id)); continue; }
        if (!hide.includes(id)) hide.push(id);
      }
    }
  }
  return {config: {copy, hide}, warnings};
}
