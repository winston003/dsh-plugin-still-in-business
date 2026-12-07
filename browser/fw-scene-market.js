// Layer 3f (experiment): 活体市场「有身体」——流失的具名客户走出街口。
// =====================================================================
// 假设验证：「一个走出门的人」是否比 feed 里的一行字更能让玩家记住谁走了、为什么。
// URL 加 ?bodies=0 可关闭（与 fw-citizens.js 的 ?citizens=0 同构）。
//
// 硬约定：
//   - 表现层不碰账本：谁流失、为什么，仍由 fw-citizens.js 只读账本算出；本模块只负责「画出来」。
//   - 不做成完整 Actor：Actor 的 task 状态机是事故高发区（12-04「隐身人」）。市民走街上行人
//     那条轻量通道——自己的 Group、自己的位置、自己的肢体摆动，不进 actors、不进 chars。
//   - 运行时状态放 FWX，不入档；离场是一次性演出，不写存档。
//   - 规模对不上是已知局限：前 20 个客户是真人，之后是匿名客流（fw-citizens.js:113）。
//     所以每天最多放 3 个离场小人，同时在场上限 6 个——不假装屋里那几个人就是全部客户。
// =====================================================================
const FW_SCENE_MARKET = (() => {
  const MAX_PER_DAY = 3, MAX_ALIVE = 6, WALK = 1.5;
  const bodiesOn = () => typeof location === 'undefined' || !/[?&]bodies=0/.test(location.search);
  // 与 fw-citizens.js 的 CIT_TAILS 首句同源，五种语言词典都已收录，零新增词条。
  const REASON = {
    price: 'the price is too steep 😞', quality: 'too many bugs for my work 🐛', support: 'support kept me waiting too long 😤',
    rival: 'their offer was hard to refuse', generic: 'it stopped fitting my day-to-day',
  };
  let seenDay = null;
  const leavers = [];   // { m, x, z, dir, ph, fl, gone }

  const liveStreet = () => typeof street !== 'undefined' && street && street.g && typeof S !== 'undefined' && S;

  function spawn(c, i) {
    const tower = (S.office ?? 0) >= 3, front = RD + .3 + (tower ? 5 : 1);
    const dir = i % 2 ? 1 : -1, x = RW / 2 + dir * (.6 + i * .7), z = front + (i % 2 ? .25 : -.25);
    const m = streetChar({ name: c.name }, x, street.gy, z);
    m.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    if (typeof FW_CITIZENS !== 'undefined' && FW_CITIZENS.markWalk) FW_CITIZENS.markWalk();   // 最小仪器：走出门演出计数
    const fl = { x, z, h: 2.2, text: tr(REASON[c.gripe] || REASON.generic), color: '#e0573f', t: 9 };
    floats.push(fl);
    leavers.push({ m, x, z, dir, ph: i * 1.7, fl, gone: false });
  }

  // 每天一次：比对名册，把「今天刚走」的人放到街上。数据来自 FW_CITIZENS.roster()，只读。
  function syncDay() {
    if (!bodiesOn() || !liveStreet() || typeof FW_CITIZENS === 'undefined' || !FW_CITIZENS.on()) return;
    const roster = FW_CITIZENS.roster();
    if (!roster) return;
    const fresh = roster.filter(c => c.state === 'left' && c.leftDay === S.day).slice(0, MAX_PER_DAY);
    fresh.forEach((c, i) => { if (leavers.length < MAX_ALIVE) spawn(c, i); });
  }

  function tick(t, dt) {
    if (!bodiesOn() || typeof S === 'undefined' || !S) return;
    if (S.day !== seenDay) { seenDay = S.day; syncDay(); }
    if (!leavers.length) return;
    for (let i = leavers.length - 1; i >= 0; i--) {
      const L = leavers[i];
      L.x += L.dir * WALK * dt; L.ph += dt * 9;
      const edge = L.dir > 0 ? street.x1 + 2 : street.x0 - 2;
      if (L.dir > 0 ? L.x > edge : L.x < edge || !street.g.parent) {
        street.g.remove(L.m); if (typeof disposeChar === 'function') disposeChar(L.m);
        L.fl.t = 0;   // 飘字随人一起消失
        leavers.splice(i, 1); continue;
      }
      const u = L.m.userData, sw = Math.sin(L.ph);
      L.m.position.set(L.x, street.gy, L.z);
      u.legs[0].rotation.x = sw * .6; u.legs[1].rotation.x = -sw * .6;
      u.arms[0].rotation.x = -sw * .5; u.arms[1].rotation.x = sw * .5;
      u.body.position.y = Math.abs(sw) * .035;
      u.head.rotation.x = .32;   // 垂头：走的人不回头
      L.fl.x = L.x; L.fl.z = L.z; L.fl.h = 2.2;   // 飘字跟着人走，不随 floats 的上升逻辑漂走
      L.fl.t = Math.max(L.fl.t, .6);
    }
  }

  return {
    on: bodiesOn,
    tick,
    syncDay,
    // 测试与调试用：当前在场的离场小人数
    alive: () => leavers.length,
    REASON,
  };
})();
