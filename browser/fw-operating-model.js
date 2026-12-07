// FW 场景模型绑定层：把公司经营模型的“能力”变成界面开关。
//
// 边界：
// - 这里不计算现金、订单、租金或验收，经济结果仍由 FW 本地引擎或服务端持有；
// - 这里只决定“本场景有哪些入口、入口叫什么”，避免按行业名写死 UI；
// - 服务端投影通过 FW_MODEL.adopt(state) / ?server=1 注入，默认不自动请求，
//   因为 GET /api/sim/state 会初始化并结算到期事项，不能当纯只读轮询。
const FW_MODEL = (() => {
  const MODEL_ID = 'company-operating-model';
  const FALLBACK_VERSION = 'company-operating-model/0.2';
  const DEFAULT_SCENARIO = 'saas-baseline';

  const WINDOW_CAPABILITY = Object.freeze({
    product: 'fulfillment',
    validate: null,
    market: 'sales',
    finance: 'cash',
    team: 'workforce',
    hire: 'workforce',
    build: 'premises',
    pitch: null,
    log: null,
    person: null,
    flow: 'cash',
  });

  const SCENARIOS = Object.freeze({
    'saas-baseline': Object.freeze({
      id: 'saas-baseline',
      title: 'Software startup',
      tagline: 'From a garage to a headquarters downtown.',
      industry: 'saas',
      capabilities: Object.freeze([
        'company', 'cash', 'communication', 'premises', 'sales',
        'fulfillment', 'workforce', 'governance', 'time',
      ]),
      labels: Object.freeze({
        cash: 'Cash', mrr: 'MRR', customers: 'Customers', quality: 'Quality', valuation: 'Valuation',
        product: 'Product', validate: 'Validate', market: 'Market', finance: 'Finance', team: 'Team',
        hire: 'Hire', office: 'Office', build: 'Build', pitch: 'Memo', log: 'Log',
        'win.product': 'Product', 'win.validate': 'Validate experiment', 'win.market': 'Marketing',
        'win.finance': 'Finance', 'win.team': 'Team', 'win.hire': 'Hiring',
        'win.build': 'Build', 'win.pitch': 'Memo', 'win.log': 'Log',
        'win.person': 'Members', 'win.flow': 'Cash flow',
        industryName: 'Software & subscriptions',
        offering: 'Product versions',
      }),
    }),

    // 非 SaaS 替换试穿：社区助餐点。只改场景包与能力组合，不改界面代码。
    // 能力与正式服务端模板保持一致，避免同一场景在 /fw 与 /play 出现不同的组织能力。
    'community-meal': Object.freeze({
      id: 'community-meal',
      title: 'Community meal',
      tagline: 'A weekly menu for the neighbourhood, served while protecting cash.',
      industry: 'food',
      capabilities: Object.freeze([
        'company', 'cash', 'communication', 'premises', 'sales',
        'fulfillment', 'workforce', 'governance', 'time',
      ]),
      labels: Object.freeze({
        cash: 'Cash', mrr: 'Monthly revenue', customers: 'Dining residents', quality: 'Meal quality', valuation: 'Valuation',
        product: 'Weekly menu', validate: 'Demand validation', market: 'Orders & pickup', finance: 'Finances',
        team: 'Team', hire: 'Hiring', office: 'Pickup point', build: 'Setup', pitch: 'Ops notes', log: 'Ops log',
        'win.product': 'Weekly menu', 'win.validate': 'Demand validation', 'win.market': 'Orders & pickup',
        'win.finance': 'Finances', 'win.team': 'Team', 'win.hire': 'Hiring',
        'win.build': 'Setup', 'win.pitch': 'Ops notes', 'win.log': 'Ops log',
        'win.person': 'Members', 'win.flow': 'Cash flow',
        industryName: 'Community meal service',
        offering: 'Weekly menus',
      }),
    }),
  });

  const params = new URLSearchParams(location.search);
  const requested = params.get('scenario') || DEFAULT_SCENARIO;
  const initial = SCENARIOS[requested] ? SCENARIOS[requested] : SCENARIOS[DEFAULT_SCENARIO];
  let active = initial;
  let capabilities = new Set(initial.capabilities);
  let version = FALLBACK_VERSION;
  let source = 'local-scenario';

  function has(capability) {
    return !capability || capabilities.has(capability);
  }

  function canOpen(windowKey) {
    if (window.FW_FEATURES && FW_FEATURES.moduleOff(windowKey)) return false;
    return has(WINDOW_CAPABILITY[windowKey]);
  }

  // 部署方文案覆盖（window.__FW_UI__ 由 fw-features.js 引导资产前置注入）。
  // 优先级：部署覆盖 → 场景包 labels → 页面原有文案。每次调用现读，允许运行期替换。
  function uiCopy() {
    if (typeof window === 'undefined') return {};
    const ui = window.__FW_UI__;
    return ui && typeof ui.copy === 'object' && ui.copy ? ui.copy : {};
  }

  // 部署方隐藏的统计单元（ui.hide）。只认服务端校验过的白名单 id，这里不再做二次判断。
  function uiHide() {
    if (typeof window === 'undefined') return [];
    const ui = window.__FW_UI__;
    return ui && Array.isArray(ui.hide) ? ui.hide : [];
  }

  function label(key, fallback = '') {
    const override = uiCopy()[key];
    if (typeof override === 'string' && override !== '') return override;
    const value = active.labels[key];
    return value === undefined ? fallback : value;
  }

  function scenario() {
    return {
      id: active.id,
      title: active.title,
      tagline: active.tagline,
      industry: active.industry,
      capabilities: [...capabilities],
      version,
      source,
    };
  }

  function snapshot() {
    return {
      id: MODEL_ID,
      version,
      source,
      capabilities: [...capabilities].map(id => ({id})),
      scenario: scenario(),
    };
  }

  function adopt(payload) {
    const model = payload && payload.operatingModel ? payload.operatingModel : payload;
    if (!model || model.id !== MODEL_ID || !Array.isArray(model.capabilities)) return false;
    const ids = model.capabilities
      .map(item => typeof item === 'string' ? item : item && item.id)
      .filter(id => typeof id === 'string' && id);
    if (!ids.length) return false;
    capabilities = new Set(ids);
    version = typeof model.version === 'string' ? model.version : FALLBACK_VERSION;
    source = 'server-state';
    applyLabels();
    syncSurfaces();
    return true;
  }

  async function loadFromServer(options = {}) {
    if (typeof fetch !== 'function') return false;
    try {
      const response = await fetch(options.url || '/api/sim/state', {
        credentials: 'same-origin',
        headers: {accept: 'application/json'},
      });
      if (!response.ok) return false;
      return adopt(await response.json());
    } catch {
      return false;
    }
  }

  function applyLabels(root) {
    if (typeof document === 'undefined') return;
    const scope = root && typeof root.querySelectorAll === 'function' ? root : document;
    scope.querySelectorAll('[data-fw-label]').forEach(element => {
      const next = label(element.dataset.fwLabel, element.textContent);
      if (next && element.textContent !== next) element.textContent = next;
    });
    if (scope === document) {
      const copy = uiCopy();
      const tagline = document.querySelector('#title .ttag');
      const nextTagline = typeof copy['title.tag'] === 'string' && copy['title.tag'] !== '' ? copy['title.tag'] : (typeof tr === 'function' ? tr(active.tagline) : active.tagline);
      if (tagline && nextTagline && tagline.textContent !== nextTagline) tagline.textContent = nextTagline;
      const nextTitle = typeof copy['document.title'] === 'string' && copy['document.title'] !== ''
        ? copy['document.title']
        : (typeof tr === 'function' ? tr(active.title) : active.title) + " · Still in Business";
      if (document.title !== nextTitle) document.title = nextTitle;
    }
  }

  function syncSurfaces() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-w]').forEach(element => {
      const key = element.dataset.w;
      if (window.FW_FEATURES && FW_FEATURES.moduleOff(key)) { element.hidden = true; return; }
      if (WINDOW_CAPABILITY[key] !== undefined) element.hidden = !canOpen(key);
    });
    const buildBtn = document.getElementById('buildBtn');
    if (buildBtn) buildBtn.hidden = !canOpen('build');
    if (typeof wins !== 'undefined' && wins) {
      Object.keys(wins).forEach(key => {
        if (!canOpen(key) && typeof closeWin === 'function') closeWin(key);
      });
    }
    // 隐藏用 hidden 收起、不删节点：refresh() 仍按选择器更新它们，也不会因为少一个节点而抛错。
    const hidden = uiHide();
    if (hidden.length) {
      document.querySelectorAll('[data-v]').forEach(element => {
        if (hidden.indexOf(element.dataset.v) !== -1) element.hidden = true;
      });
    }
  }

  function reset() {
    active = initial;
    capabilities = new Set(initial.capabilities);
    version = FALLBACK_VERSION;
    source = 'local-scenario';
    applyLabels();
    syncSurfaces();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', () => { applyLabels(); syncSurfaces(); }, {once: true});
    } else {
      applyLabels();
      syncSurfaces();
    }
  }

  return {
    MODEL_ID,
    VERSION: FALLBACK_VERSION,
    has,
    canOpen,
    label,
    scenario,
    snapshot,
    adopt,
    loadFromServer,
    applyLabels,
    syncSurfaces,
    reset,
  };
})();
