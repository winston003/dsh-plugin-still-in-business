// fw-i18n-dict.js — 语言词典桩（默认空）。
// /fw 静态分发时，宿主（index.js frontHandler）按 fw-lang cookie 原样改发 fw-i18n-<lang>.js；
// 无 cookie、语言不在白名单或内联包直载时，本文件原样生效——机制侧会按需动态补载（见 fw-i18n.js 尾部）。
// 桩保持极小：首屏是否闪英文的唯一变量，是 cookie 是否随这条请求带上。
globalThis.__FW_I18N_DICTS__ = globalThis.__FW_I18N_DICTS__ || {};
