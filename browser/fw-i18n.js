// Layer 4a (I18N): FW translation mechanism & DOM translator（词典按语言拆分，见 fw-i18n-<lang>.js）.
// @@I18N-START
// 词典按需加载：fw-i18n.js 只带机制，五份内置词典拆到 fw-i18n-<lang>.js（合并式注入
// globalThis.__FW_I18N_DICTS__）。入口页在 fw-i18n.js 之前静态引用 fw-i18n-dict.js 桩：
// 宿主按 fw-lang cookie 原样改发对应词典（无 cookie 或语言不在白名单 → 原样返回桩），
// defer 顺序保证机制启动时词典已就位，无闪烁。首次访问没有 cookie：按 pickLang() 动态
// 补一份（本轮先用英文渲染，词典到达后全量重刷），并写 cookie——之后都走静态通道。
const I18N = Object.assign({}, globalThis.__FW_I18N_DICTS__ || {});
// =====================================================================
// LANGUAGES: the game is written in English; every visible text node (and title / placeholder / aria-label)
// is looked up in a hand-made dictionary before icons are drawn. Keys with {} are templates for text that
// contains numbers or names; a translation can reorder them with {0} {1}…
// =====================================================================
// 怎么考虑 / 做了什么改变 / 为什么：
// - 保持词条键仍是 FW 原文（英文）以便复用 I18N.zh 现成 ~2,200 条翻译，避免一次性手改全部 UI 文件引入漏翻；
// - v0.1 曾仅保留 zh；现恢复 es/pt/fr/de（上游同源、品牌清洗）并启用浏览器语言自动识别；
// - LANGS 与 langSelect 结构保留：设置面板（tLang）与主菜单（mLang）的语言下拉按 LANGS 自动枚举；
const LANGS = {
  en: 'English',
  zh: '中文',
  es: 'Español',
  pt: 'Português',
  fr: 'Français',
  de: 'Deutsch',
};
const pickLang = () => {   // auto-detect browser language on first visit; a manual pick in Settings wins
  const n = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return I18N[n] || LANGS[n] ? n : 'en';
};
let LANG = LANGS[ui.lang] ? ui.lang : pickLang();
const TRX = { ex: new Map(), tpl: new Map(), wild: [], cache: new Map(), done: new WeakMap(), miss: window.__trMiss ? new Set() : null };
const normTxt = s => s.replace(/\s+/g, ' ').trim();
const LEAD_EMO = /^(?:(?:[\u{1F1E6}-\u{1F1FF}]{2}|[\u{1F000}-\u{1FAFF}☀-➿⬀-⯿⏩-⏿⌚⌛⌨←→↩️⟳]️?(?:‍[\u{1F000}-\u{1FAFF}☀-➿]️?)*)\s*)+/u;
function trSetup() {
  document.documentElement.lang = LANG === 'pt' ? 'pt-BR' : LANG;
  const D = I18N[LANG]; if (!D) return;
  const lc = x => x.charAt(0).toLowerCase() + x.slice(1);
  for (const k in D) {   // "willingness to pay" in running text uses the same words as the "Willingness to pay" label
    if (/^[A-Z][a-z]/.test(k) && !k.includes('{}') && !D[lc(k)]) TRX.ex.set(normTxt(lc(k)), LANG === 'de' ? D[k] : lc(D[k]));
  }
  for (const k in D) {
    const v = D[k];
    if (!k.includes('{}')) { const n = normTxt(k); TRX.ex.set(n, v); const e = n.match(LEAD_EMO); if (e && e[0].length < n.length) { const n2 = n.slice(e[0].length), v2 = v.replace(LEAD_EMO, ''); if (!TRX.ex.has(n2) && !D[n2]) TRX.ex.set(n2, v2); } continue; }
    const parts = normTxt(k).split('{}');
    if (parts.join('').replace(/[^A-Za-z]/g, '').length < 2) continue;   // too generic to match safely
    const rx = new RegExp('^' + parts.map(p => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('([\\s\\S]*?)') + '$');
    const t = { rx, v, n: parts.length - 1, len: parts.join('').length, dot: k.includes(' · ') };
    if (parts[0].length >= 2) { const b = parts[0].slice(0, 2); if (!TRX.tpl.has(b)) TRX.tpl.set(b, []); TRX.tpl.get(b).push(t); }
    else TRX.wild.push(t);
  }
  if (typeof document !== 'undefined') document.title = tr("Still in Business");
}
function trArg(a, plural) {   // translate a piece captured by a template (like " (key people love it)") if we know it
  const m = a.match(/^(\s*)([\s\S]*?)(\s*)$/), n = normTxt(m[2]), x = (plural ? TRX.ex.get(n + 's') : undefined) ?? TRX.ex.get(n) ?? (/[A-Za-z]{2}/.test(n) ? trCore(n, 2) ?? undefined : undefined);
  return x === undefined ? a : m[1] + x + m[3];
}
const SYM_HEAD = /^(?:[^\p{L}\p{N}\s"'“«¿¡$(]+|\d+\.)\s*/u, SYM_TAIL = /\s*[^\p{L}\p{N}\s)\]?!.…"”»'%]+$/u;
function trCore(s, depth = 0) {   // s is normalised; returns the translation or null
  const x = TRX.ex.get(s); if (x !== undefined) return x;
  if (depth === 0) { const c = TRX.cache.get(s); if (c !== undefined) return c; }
  let out = null;
  const list = (TRX.tpl.get(s.slice(0, 2)) || []).concat(TRX.wild);
  for (const t of list) {
    const m = t.rx.exec(s); if (!m) continue;
    const caps = m.slice(1); if (!t.dot && caps.some(c => c.includes(' · '))) continue;   // a template must not swallow glued pieces
    let i = 0;
    out = t.v.replace(/\{(\d?)(p?)\}/g, (_, d, pl) => trArg(caps[d === '' ? i++ : +d] ?? '', !!pl));
    break;
  }
  if (out == null && depth < 4) out = trParts(s, depth + 1);
  if (depth === 0) { if (TRX.cache.size > 4000) TRX.cache.clear(); TRX.cache.set(s, out); }
  return out;
}
function trParts(s, d) {   // pieces glued together by the game: "Developer · $9/mo", "🏅 First launch", "Churn: 3%"…
  for (const sep of [' · ', ' – ']) if (s.includes(sep)) {
    const ps = s.split(sep), rs = ps.map(p => trCore(p, d)); if (rs.some(r => r != null)) return rs.map((r, k) => r ?? ps[k]).join(sep);
  }
  let m = s.match(SYM_HEAD); if (m && m[0].length < s.length) { const r = trCore(s.slice(m[0].length), d); if (r != null) return m[0] + r; }
  m = s.match(SYM_TAIL); if (m && m[0].length < s.length) { const r = trCore(s.slice(0, -m[0].length), d); if (r != null) return r + m[0]; }
  m = s.match(/^(.+?)(\s×\d+)$/); if (m) { const r = trCore(m[1], d); if (r != null) return r + m[2]; }
  m = s.match(/^([A-Z]?\d+\S*\s+)(.+)$/); if (m) { const r = trCore(m[2], d); if (r != null) return m[1] + r; }
  m = s.match(/^\((.+)\)$/); if (m) { const r = trCore(m[1], d); if (r != null) return '(' + r + ')'; }
  m = s.match(/^([^:]{2,40}):\s+(.+)$/);
  if (m) { const l = trCore(m[1] + ':', d) ?? (trCore(m[1], d) != null ? trCore(m[1], d) + ':' : null); if (l != null) return l + ' ' + (/[A-Za-z]/.test(m[2]) ? trCore(m[2], d) ?? m[2] : m[2]); }
  return null;
}
function tr(s) {
  if (LANG === 'en' || s == null) return s;
  s = String(s); if (!/[A-Za-z]/.test(s)) return s;
  const m = s.match(/^(\s*)([\s\S]*?)(\s*)$/), r = trCore(normTxt(m[2]));
  if (r == null) { TRX.miss?.add(normTxt(m[2])); return s; }
  return m[1] + r + m[3];
}
const TR_ATTRS = ['title', 'placeholder', 'aria-label'];
function trNode(root) {
  if (LANG === 'en' || !root) return;
  if (root.nodeType === 3) { root = root.parentNode; if (!root) return; }
  if (root.nodeType !== 1 || root.closest('svg,script,style,[data-notr]')) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: t => t.parentNode.closest('svg,script,style,[data-notr]') ? 2 : 1 });
  const nodes = []; while (w.nextNode()) nodes.push(w.currentNode);
  for (const t of nodes) {
    const v = t.nodeValue; if (TRX.done.get(t) === v) continue;
    const r = tr(v); TRX.done.set(t, r);
    if (r !== v) t.nodeValue = r;
  }
  const els = root.querySelectorAll('[title],[placeholder],[aria-label]');
  for (const el of [root, ...els]) for (const a of TR_ATTRS) {
    const v = el.getAttribute?.(a), dk = 'tr' + a.replace('-', ''); if (!v || !el.dataset || el.dataset[dk] === v) continue;
    const r = tr(v); el.dataset[dk] = r; if (r !== v) el.setAttribute(a, r);
  }
}
function trHTML(html) {   // translate an HTML string (the mentor types plain text, so it needs the translation up front)
  if (LANG === 'en') return html;
  const tmp = document.createElement('div'); tmp.innerHTML = html; trNode(tmp); return tmp.innerHTML;
}
function setLang(l) {   // switching rebuilds the page, so every static label is translated from scratch
  try { document.cookie = 'fw-lang=' + l + ';path=/fw;max-age=31536000;samesite=strict'; } catch (e) { }
  ui.lang = l; saveUI(); save();
  try { sessionStorage.setItem('fw-resume', S && document.getElementById('title').hidden ? '1' : ''); } catch (e) { }
  location.reload();
}
const langSelect = id => `<select id="${id}" data-notr style="width:auto">${Object.entries(LANGS).map(([k, v]) => `<option value="${k}"${k === LANG ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
globalThis.FW_I18N = {
  // 社区自定义语言包：注册后可在设置中选用；切换到该语言即时重建词典
  langs: () => Object.keys(I18N),
  register(lang, dict) {
    if (!lang || !dict || typeof dict !== 'object') return false;
    I18N[lang] = { ...dict }; if (!LANGS[lang]) LANGS[lang] = lang;
    if (LANG === lang) { TRX.ex.clear(); TRX.tpl.clear(); TRX.wild.length = 0; TRX.cache.clear(); trSetup(); }
    return true;
  }
};
// 词典换血后的全量重刷：TRX.done 与 data-tr* 标记记住的是「已按旧词典翻过」，
// 不清掉的话已渲染节点会被跳过，永远停在英文（仅首访动态补载路径需要）。
function i18nLateWalk() {
  TRX.ex.clear(); TRX.tpl.clear(); TRX.wild.length = 0; TRX.cache.clear();
  TRX.done = new WeakMap();
  trSetup();
  [...TRX.tpl.values(), TRX.wild].forEach(l => l.sort((a, b) => b.len - a.len));
  try {
    document.querySelectorAll('[data-trtitle],[data-trplaceholder],[data-trarialabel]')
      .forEach(el => { delete el.dataset.trtitle; delete el.dataset.trplaceholder; delete el.dataset.trarialabel; });
  } catch (e) { }
  trNode(document.body);
}
function i18nBoot() {
  trSetup();
  [...TRX.tpl.values(), TRX.wild].forEach(l => l.sort((a, b) => b.len - a.len));   // the most specific template wins
}
if (!I18N[LANG] && LANG !== 'en' && typeof document !== 'undefined' && document.createElement && document.head) {
  try { document.cookie = 'fw-lang=' + LANG + ';path=/fw;max-age=31536000;samesite=strict'; } catch (e) { }
  try {
    const s = document.createElement('script');
    s.src = 'fw-i18n-' + LANG + '.js';
    s.onload = () => {
      if (globalThis.__FW_I18N_DICTS__ && globalThis.__FW_I18N_DICTS__[LANG]) {
        I18N[LANG] = globalThis.__FW_I18N_DICTS__[LANG];
        i18nLateWalk();
      }
    };
    document.head.appendChild(s);
  } catch (e) { i18nBoot(); }
} else {
  i18nBoot();
}
// @@I18N-END
