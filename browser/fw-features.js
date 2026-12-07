// Deployment feature switches + per-user toggles (plugin edition).
// The plugin serves this file with `window.__FW_CONFIG__ = {...}` prepended,
// generated from the deployment configuration (STILL_IN_BUSINESS_CONFIG or
// STILL_IN_BUSINESS_CONFIG_FILE). Without configuration everything stays on —
// the community default is the complete game.
//
// Two layers, deployment wins:
//   1. deployment config — disabledFeatures / disabledModules (hard off),
//                          lockedFeatures / lockedModules   (hard on)
//   2. user toggles      — persisted in localStorage, effective only for
//                          keys the deployment has not locked
(function () {
  'use strict';
  const cfg = window.__FW_CONFIG__ || {};
  const list = v => Array.isArray(v) ? v.filter(x => typeof x === 'string') : [];
  const depF = list(cfg.disabledFeatures);
  const depM = list(cfg.disabledModules);
  const lockF = list(cfg.lockedFeatures);
  const lockM = list(cfg.lockedModules);
  const STORE_KEY = 'founder-tycoon-user-features';
  let userF = [];
  let userM = [];
  try {
    const saved = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
    if (saved) { userF = list(saved.features); userM = list(saved.modules); }
  } catch { /* a corrupted store behaves as empty */ }
  const has = (l, name) => l.indexOf(name) !== -1;
  function persist() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify({ features: userF, modules: userM })); } catch { }
  }
  function setUser(list, name, on) {
    if (has(list, name)) return on ? list.filter(x => x !== name) : list;
    return on ? list : list.concat(name);
  }
  window.FW_FEATURES = {
    off: name => has(depF, name) || (has(userF, name) && !has(lockF, name)),
    moduleOff: key => has(depM, key) || (has(userM, key) && !has(lockM, key)),
    canToggle: name => !has(depF, name) && !has(lockF, name),
    canToggleModule: key => !has(depM, key) && !has(lockM, key),
    set(name, on) {
      if (has(depF, name) || has(lockF, name)) return false;
      userF = setUser(userF, name, on); persist(); return true;
    },
    setModule(key, on) {
      if (has(depM, key) || has(lockM, key)) return false;
      userM = setUser(userM, key, on); persist(); return true;
    }
  };
})();
