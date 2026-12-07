// 标题页槽位注册表（模块化的第一个切口）。
// 内建条目在此注册；恢复模块与社区模块走同一入口：
//   FW_TITLE_SLOTS.add({ id, icon, label, sub?, main?, section?, order?, feature?, when?(state), onSelect?(id) })
//   - feature : FW_FEATURES 开关键，关闭后条目隐藏
//   - when    : (state) => bool，动态可见性（如 continue 仅在有存档时出现）
//   - onSelect: 自有处理器；未提供时交回宿主的 data-t 分发
// 渲染是纯字符串函数（无 DOM），可在 Node 里单测。
(function (global) {
  'use strict';
  const registry = [];
  function add(entry) {
    if (!entry || !entry.id) return null;
    const i = registry.findIndex(x => x.id === entry.id);
    if (i !== -1) registry[i] = entry; else registry.push(entry);
    return entry;
  }
  function remove(id) {
    const i = registry.findIndex(x => x.id === id);
    if (i !== -1) registry.splice(i, 1);
  }
  function all() { return registry.slice(); }
  function visible(feat, state) {
    return registry
      .filter(e => !(e.feature && feat && feat.off && feat.off(e.feature)))
      .filter(e => !e.when || e.when(state))
      .sort((a, b) => (a.order ?? 50) - (b.order ?? 50));
  }
  function render(entries, state) {
    const btn = e => {
      const sub = typeof e.sub === 'function' ? e.sub(state) : e.sub;
      const main = typeof e.main === 'function' ? e.main(state) : e.main;
      return `<button class="tb${main ? ' main' : ''}" data-t="${e.id}"><i>${e.icon}</i><span>${e.label}${sub ? `<small>${sub}</small>` : ''}</span></button>`;
    };
    const mini = entries.filter(e => e.section === 'mini').map(e => `<button data-t="${e.id}">${typeof e.label === 'function' ? e.label(state) : e.label}</button>`).join('');
    return entries.filter(e => e.section !== 'mini').map(btn).join('') + `<div class="tmini">${mini}</div>`;
  }
  function dispatch(id) {
    const e = registry.find(x => x.id === id);
    if (e && typeof e.onSelect === 'function') { e.onSelect(id); return true; }
    return false;
  }
  global.FW_TITLE_SLOTS = { add, remove, all, visible, render, dispatch };
})(typeof window !== 'undefined' ? window : globalThis);

// 内建条目：与上游原版标题菜单一一对应。
// 被停用的 Daily / 挑战 / 个人资料 / 排行榜恢复时，按同构条目注册（feature 键接入开关体系）。
(function () {
  'use strict';
  const S = globalThis.FW_TITLE_SLOTS;
  S.add({ id: 'resume', icon: '▶️', label: '▶️ Back to your company', main: true, section: 'main', order: 5,
    when: st => !!st.server,   // 远程运行时模式专用：从开局页回到经营视图（进度在服务端）
    // hideTitle 定义在后面加载的脚本里，调用时才解析；没有 onSelect 时宿主的 data-t 分发没有 resume 分支，按钮会是死的
    onSelect: () => { if (typeof hideTitle === 'function') hideTitle(); } });
  S.add({ id: 'continue', icon: '▶️', label: 'Continue', main: true, section: 'main', order: 10,
    when: st => !!st.g,
    sub: st => `${st.esc(st.g.name)} · day ${st.g.day} · ${st.money(st.g.cash)}` });
  S.add({ id: 'quick', icon: '⚡', label: 'Test my idea', sub: 'Is it profitable in 100 futures?', section: 'main', order: 20,
    feature: 'ideaLab', main: st => !st.g });
  S.add({ id: 'daily', icon: '📅', label: 'Daily', sub: 'Guess: alive in 12 months?', section: 'main', order: 25, feature: 'daily' });
  S.add({ id: 'new', icon: '➕', label: 'New game', section: 'main', order: 30,
    sub: st => st.g ? '' : 'Start your first company' });
  S.add({ id: 'scout', icon: '🕵️', label: 'Scout mode', sub: 'Judge startups like an investor', section: 'main', order: 40, feature: 'scout' });
  S.add({ id: 'load', label: '🗂️ Load', section: 'mini', order: 60, when: st => st.n > 0 });
  S.add({ id: 'profile', label: '🪪 Profile', section: 'mini', order: 65, feature: 'profile' });
  S.add({ id: 'settings', label: '⚙️ Settings', section: 'mini', order: 70 });
  S.add({ id: 'howto', label: '❓ How to play', section: 'mini', order: 80, feature: 'mentor' });
})();
