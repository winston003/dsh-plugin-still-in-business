// Layer 2.5 (UI Adapter Boundary / Step 1 + Step 2): 最小读写 UI 适配层。
//
// 【怎么考虑】
// - Step 1 已将 `#tb`、`#goals`、`#feed`、`#dock`、`#scene` 帧读取及 `#wins` 外壳调度接入 `FWUI`；
// - Step 2 在不改变任何现有可玩逻辑与视觉布局的前提下，继续把 10+1 个浮窗（`product` / `market` / `finance` /
//   `team` / `hire` / `build` / `validate` / `pitch` / `log` / `person` / `flow`）内部的数据读取全部收入 `FWUI.winModel(k)`，
//   并把浮窗按钮点击、调价滑块、创始人角色切换、目标领取/提示切换全部收口到统一的写入通道 `FWUI.act(action, payload)`。
//
// 【做了什么改变】
// 1. 新增 `FWUI.winModel(k)`（底层分发至 `WIN_MODELS` 表）：返回各浮窗渲染所需的纯视图模型，使 `rProduct`..`rPerson`、
//    `rValidate`、`rFlow` 与 `teamSections()` 不再直接读取全局 `S.*` 字段；
// 2. 新增 `FWUI.act(action, payload)`（自动生成跨会话唯一的 `requestId` 并分发至 `WIN_ACTIONS` 表）：统一承接窗口 `[data-act]`、
//    `#price`/`#frole` 表单修改与 `#goals` 点击事件；
// 3. `FWUI.setProvider(...)` 支持局部覆写 `winModel` / `act`，Phase 3 只需注入服务端适配实现即可接管 `/api/sim/state` 与 `/api/sim/action`。
//
// 【为什么】
// - 避免把状态字段散落在数百行拼接 HTML 与事件回调中；
// - 与 `FW 服务端` 的“服务端唯一权威 + 幂等 `requestId`”架构对齐，保持 Step 2 零行为回归、随时可验证。

const FWUI = (() => {
  // 幂等键必须跨刷新与跨标签页唯一。自增序号在刷新后归零、双标签页各自从 1 起，
  // 接后端 /api/sim/action 后会让服务端误判重复提交、吞掉合法动作。
  const nextRequestId = () => {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    // vm/旧环境降级：时间戳 + 随机数，仍保证跨会话唯一。
    return `fw-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  };

  // 构造单条市场假设区间视图模型（供 validate 与 pitch 两个窗口共同复用，避免重复计算进度条百分比）
  function buildAssumeItem(k) {
    const id = S.idea, A = ASSUME[k], [plo, phi] = id.prior[k], [lo, hi] = id.known[k], src = id.src[k] || 'prior';
    const dlo = Math.min(plo, lo) * (A.log ? .9 : 1), dhi = Math.max(phi, hi) * (A.log ? 1.1 : 1);
    const pos = v => A.log ? Math.log(v / Math.max(dlo, .01)) / Math.log(dhi / Math.max(dlo, .01)) * 100 : (dhi === dlo ? 50 : (v - dlo) / (dhi - dlo) * 100);
    const segStyle = (a, b) => `left:${clamp(pos(a), 0, 100).toFixed(1)}%;width:${Math.max(2.5, pos(b) - pos(a)).toFixed(1)}%`;
    return {
      key: k,
      ic: A.ic,
      name: A.n,
      help: A.help,
      loStr: A.f(lo),
      hiStr: A.f(hi),
      src,
      srcLabel: SRC_LABEL[src],
      priorStyle: segStyle(plo, phi),
      knownStyle: segStyle(lo, hi),
      showPrice: k === 'wtp',
      priceLeftPct: clamp(pos(S.price), 0, 100).toFixed(1),
    };
  }

  function buildPersonSummary(e) {
    const R = ROLES[e.role];
    return {
      id: e.id,
      name: e.name,
      founder: !!e.founder,
      role: e.role,
      roleName: roleName(e.role),
      roleColor: R.c,
      roleEmoji: R.e,
      skill: e.skill,
      salary: e.salary,
      desk: e.desk,
    };
  }

  const WIN_MODELS = {
    product() {
      return {
        prodName: typeof FW_MODEL !== 'undefined' ? FW_MODEL.label('offering', I().prod) : I().prod,
        devRole: roleName('dev'),
        designRole: roleName('design'),
        supportRole: roleName('support'),
        arcadeOn: arcade(),
      };
    },
    market() {
      const c = CFG();
      return {
        vat: !!c.vat,
        step: tv('wtp', I().ref) >= 300 ? 10 : 1,
        pmax: Math.max(Math.round(S.idea ? S.idea.prior.wtp[1] * 2.5 : I().ref * 4), S.price),
        price: S.price,
        campaignsHtml: mkSection(),
        last: S.last ? { won: S.last.won, churned: S.last.churned } : null,
      };
    },
    finance() {
      const c = CFG();
      return {
        vat: !!c.vat,
        cogs: !!c.cogs,
        payrollTax: !!c.payroll,
        hist: S.hist.slice(),
        histLen: S.hist.length,
        last: S.last ? { mkt: !!S.last.mkt, loan: !!S.last.loan, tax: !!S.last.tax } : null,
        loansEnabled: !!(c.loans && hasFeat('loans')),
        loan: S.loan ? { daily: S.loan.daily, rate: S.loan.rate } : null,
        loanAprPct: pct(CTRY().loan),
        goalMoney: money(GOAL),
        presetLabel: PRESET_LABEL[S.preset],
        countryName: CTRY().n,
        mult: S.mult,
      };
    },
    team() {
      const T = computeTeam(), ms = S.meetings || [];
      return {
        selectedId,
        staff: S.staff.map(buildPersonSummary),
        quitting: !!CFG().quitting,
        prodName: I().prod,
        devRole: roleName('dev'),
        designRole: roleName('design'),
        mktRole: roleName('mkt'),
        salesRole: roleName('sales'),
        supportRole: roleName('support'),
        teamStats: {
          staffCount: S.staff.length,
          tw: T.tw,
          ps: T.ps,
          todayWeekday: weekday(),
          todayMeetings: ms.filter(mtgToday).sort((a, b) => a.time - b.time).map(m => ({
            id: m.id,
            timeStr: fmtMin(m.time),
            label: m.name || MTG[m.type].n.replace(/^\S+ /, ''),
          })),
          meetings: ms.slice().sort((a, b) => a.time - b.time).map(m => ({
            id: m.id,
            title: m.name || MTG[m.type].n,
            rangeStr: `${fmtMin(m.time)}–${fmtMin(m.time + m.dur)}`,
            freqStr: FREQ[m.freq],
            peopleCount: m.who.filter(id => S.staff.some(e => e.id === id)).length,
            inProgress: !!((S.mtgRun || {})[m.id]),
          })),
          hasMeetingTable: MEETS.length > 0,
        },
      };
    },
    hire() {
      return {
        full: freeDesk() < 0,
        deskCount: deskCount(),
        deskCap: deskCap(),
        candidates: S.candidates.map(buildPersonSummary),
        rerollCost: 1998,
      };
    },
    build() {
      const O = OFFICES[S.office], N = nextOffice();
      const cats = {};
      Object.entries(CAT).forEach(([k, c]) => {
        const feat = c.cat === 'Walls' ? 'walls' : c.cat === 'Work' && !deskLike(k) ? 'work' : null;
        const fl = !!(feat && !hasFeat(feat));
        const lock = (c.lvl || 0) > S.office || fl;
        const capped = deskLike(k) && deskCount() + c.seats > deskCap();
        (cats[c.cat] ||= []).push({
          k,
          ic: c.ic,
          n: c.n,
          cost: c.cost,
          desc: c.desc,
          lock,
          fl,
          featWhy: fl && FEATS[feat] ? FEATS[feat].why : '',
          needOfficeName: OFFICES[c.lvl] ? OFFICES[c.lvl].n : '',
          capped,
          count: count(k),
        });
      });
      return {
        buildOn: !!build.on,
        officeIndex: S.office,
        currentOffice: { ic: O.ic, n: O.n, w: O.w, d: O.d, rent: rentNow() },
        nextOffice: N ? {
          ic: N.ic,
          n: N.n,
          w: N.w,
          d: N.d,
          desks: N.desks,
          rent: officeRent(N),
          moveCost: moveCost(N),
          reqs: N.req.map(([k, n]) => ({ k, n, label: REQ[k].l(n) })),
        } : null,
        cats,
        style: {
          floor: S.style.floor,
          wall: S.style.wall,
          desk: S.style.desk || 'oak',
          sign: S.style.sign || '#2f7de1',
        },
        styleCost: STYLE_COST,
      };
    },
    validate() {
      const id = S.idea;
      if (!id) return { hasIdea: false };
      return {
        hasIdea: true,
        isPlayerProfile: S.profile === 'player',
        isFounderProfile: S.profile === 'founder',
        running: id.running.map(r => ({ name: TESTS[r.id].n, end: r.end })),
        tests: Object.entries(TESTS).map(([k, T]) => ({
          k,
          n: T.n,
          desc: T.desc,
          days: T.days,
          founder: !!T.founder,
          doneCount: id.done[k] || 0,
          revNames: Object.keys(T.rev).map(x => ASSUME[x].ic + ' ' + ASSUME[x].n.toLowerCase()),
          season: !!T.season,
          platform: !!T.platform,
          why: T.req ? T.req() : '',
          going: id.running.some(r => r.id === k),
          busy: !!(T.founder && founderBusy()),
          cost: T.cost(),
        })),
        assumptions: AKEYS.map(buildAssumeItem),
      };
    },
    pitch() {
      const id = S.idea;
      return {
        name: S.name,
        industryName: typeof FW_MODEL !== 'undefined' ? FW_MODEL.label('industryName', I().n) : I().n,
        day: S.day,
        pitch: S.pitch,
        problem: S.problem,
        customer: S.customer,
        hasIdea: !!id,
        isFounderProfile: S.profile === 'founder',
        isFounderPreset: S.preset === 'founder',
        assumptions: id ? AKEYS.map(buildAssumeItem) : [],
        stressHtml: id ? stressHTML() : '',
        decisions: id ? decisions() : [],
        lessons: id ? Object.keys(id.lessons).map(l => ({ title: LESSONS[l][0], body: LESSONS[l][1] })) : [],
        evidence: id ? id.evidence.slice(0, 12) : [],
        cfg: S.cfg,
        realInterest: !!S.realInterest,
      };
    },
    log() {
      return { entries: S.log.map(l => ({ d: l.d, t: l.t, html: l.html })) };
    },
    person() {
      const p = S.staff.find(e => e.id === selectedId);
      if (!p) return { person: null };
      let deskBonusInfo = null;
      if (p.desk != null) {
        const b = deskBonus(p);
        deskBonusInfo = {
          eff: b.eff,
          mor: b.mor,
          nearby: (BONUS[p.desk] || []).map(f => CAT[f.k].ic).join(' '),
          priv: !!b.priv,
          isKeyPerson: !!(p.founder || p.skill >= 4),
        };
      }
      return {
        person: {
          ...buildPersonSummary(p),
          deskBonus: deskBonusInfo,
          rolesList: Object.keys(ROLES).map(r => ({ key: r, icon: ROLES[r].e, label: roleName(r) })),
        },
      };
    },
    flow() {
      return { flow: flows() };
    },
  };

  // 统一写入动作表（Step 2 先由默认本地引擎执行，保持与原开关逻辑与 save() 语义逐项一致）
  const WIN_ACTIONS = {
    'goals:claim'(p) {
      if (tipQ === S.quests[p.index]?.id) tipQ = null;
      claimQuest(p.index);
    },
    'goals:toggle_tip'(p) {
      const id = S.quests[p.index]?.id;
      tipQ = tipQ === id ? null : id;
      sfx('click');
      renderGoals();
    },
    'win:set_price'(p) {
      S.price = +p.value;
      refresh();
    },
    'win:set_founder_role'(p) {
      if (S.staff[0]) S.staff[0].role = p.role;
      dirty = true;
    },
    'win:sel'(p) { selectPerson(p.id); },
    'win:locate'(p) {
      const a = actors.find(x => x.emp.id === p.id);
      if (a) cam.goal = { x: a.x + .5, z: a.y + .5, dist: Math.min(cam.dist, 16) };
    },
    'win:follow'(p) {
      const a = actors.find(x => x.emp.id === p.id);
      cam.follow = cam.follow === a ? null : (a || null);   // 再点一次取消跟随
      if (cam.follow) cam.goal = { x: a.x + .5, z: a.y + .5, dist: Math.min(cam.dist, 15) };
    },
    'win:hire'(p) { hire(p.id); save(); },
    'win:look'(p) { editLook(p.id); },
    'win:mtgnew'() { editMeeting(); },
    'win:mtgedit'(p) { editMeeting(p.mid); },
    'win:test'(p) { startTest(p.key); save(); },
    'win:realdata'(p) { addRealData(p.key); },
    'win:realpick'() { pickRealData(); },
    'win:stress'(p) {
      if (p.el) p.el.textContent = '⏳ Running…';
      setTimeout(() => { S.idea.stress = stressTest(+p.mo); dirty = true; render(); sfx('good'); }, 20);
    },
    'win:copymemo'() { copyMemo(); },
    'win:printmemo'() { printMemo(); },
    'win:deck'() {
      modal('🎤 Pitch deck', '<p>A 13-slide outline built from your memo: problem, market, business model, traction, validation, team, risks and the ask. Real data is marked as real.</p><p class="note">Paste it into Google Slides, PowerPoint or Canva, or print it (one slide per page).</p>', [
        { t: '📋 Copy (Markdown)', f() { copyText(deckMarkdown(), 'Pitch deck'); } },
        { t: '🖨️ Print / PDF', f() { setTimeout(() => printMarkdown(deckMarkdown(), true), 60); } },
        { t: 'Close', sec: true },
      ]);
    },
    'win:desk'(p) { startDeskPick(p.id); },
    'win:cands'() { S.cash -= 1998; refreshCandidates(); save(); },
    'win:raise'(p) {
      const emp = S.staff.find(x => x.id === p.id); if (!emp) return;
      emp.salary = Math.round(emp.salary * 1.1 / 10) * 10;
      emp.morale = Math.min(100, emp.morale + 25);
      toast(`💸 ${esc(emp.name)} is happy`, 'good');
      dirty = true;
      save();
    },
    'win:fire'(p) {
      const emp = S.staff.find(x => x.id === p.id); if (!emp) return;
      modal(`Let ${esc(emp.name)} go?`, '<p class="note">The rest of the team loses some morale.</p>', [
        { t: 'Yes, let go', f() { fire(emp); } },
        { t: 'Cancel', sec: true },
      ]);
      save();
    },
    'win:mknew'() { campaignStudio(); },
    'win:mkstop'(p) {
      const c = mkActive().find(x => String(x.id) === String(p.rawId));
      if (c) { mkEnd(c); toast(`Stopped: ${esc(c.name)}`); }
      save();
    },
    'win:campaign'() {
      S.cash -= campaignCost(); S.buzz += 10 * (S.office + 1) * camEff(); S.pipeline += camLeads(); S.campaigns++; act('campaign', 1);
      toast('📣 Campaign launched'); log(`📣 Paid campaign (${money(campaignCost())}).`); post('Saw an ad for {P} three times today 👀');
      save();
    },
    'win:loan'() {
      const amt = loanMax(), r = CTRY().loan, n = 365, dr = r / 365, daily = amt * dr / (1 - Math.pow(1 + dr, -n));
      modal('🏦 Bank loan', `<p>Borrow <b>${money(amt)}</b> at ${pct(r)} APR, repaid daily over 12 months (${money(daily)}/day, ${money(daily * 30)}/mo).</p><p class="note">Total repaid ≈ ${money(daily * n)}. The debt is subtracted from your valuation.</p>`, [
        { t: 'Take the loan', f() { takeLoan(); } },
        { t: 'Cancel', sec: true },
      ]);
      save();
    },
    'win:move'() {
      const N = nextOffice(), O = OFFICES[S.office];
      modal(`🚚 Move to the ${N.n}?`, `<p>${N.w} × ${N.d} tiles and room for up to <b>${N.desks} desks</b>.</p>
        <p>Moving costs <b>${money(moveCost(N))}</b> (fit-out plus a two-month deposit). Rent goes from ${money(rentNow())} to <b>${money(officeRent(N))}</b> per month.</p>
        <p class="note">Your furniture comes with you and is arranged automatically. You can rearrange it with 🔨 Build.</p>`, [
        { t: `Move (${money(moveCost(N))})`, cost: moveCost(N), f: moveOffice },
        { t: `Stay in the ${O.n}`, sec: true },
      ]);
    },
    'win:buildmode'() { build.on ? exitBuild() : enterBuild(); },
    'win:buy'(p) { buyItem(p.key); },
    'win:floor'(p) { applyStyle('floor', p.key); },
    'win:wall'(p) { applyStyle('wall', p.key); },
    'win:deskfin'(p) { applyStyle('desk', p.key); },
    'win:sign'(p) { applyStyle('sign', p.key); },
    'win:real'(p) { S.realInterest = !!p.checked; save(); },
    'win:copy'() { copyPitch(); },
  };

  function applyStyle(field, key) {
    S.cash -= STYLE_COST; S.style[field] = key; worldDirty = true; dirty = true; save();
  }

  const fwDefaultProvider = {
    hud() {
      if (!S) return null;
      const [V, B] = vals();
      // 服务端模式：#tb 的现金与经营日一律显示服务端值，本地 S 只提供渲染骨架。
      const sv = typeof FW_SERVER !== 'undefined' && FW_SERVER.enabled ? FW_SERVER.view : null;
      if (sv) {
        V.cash = money(sv.cash);
        if (sv.day !== null && sv.day !== undefined) {
          V.day = 'Day ' + sv.day + (sv.daysTotal ? ' / ' + sv.daysTotal : '');
        }
      }
      const flow = typeof flows === 'function' ? flows() : null;
      const checkReq = (k, n) => (k === 'cash' ? (sv ? sv.cash : S.cash) >= n : REQ[k].ok(n));
      const quests = (S.quests || []).map((q, i) => ({
        index: i,
        id: q.id,
        done: QUESTS[q.id].cur(q) >= q.target,
      }));
      return {
        vals: V,
        bars: B,
        cash: sv ? sv.cash : S.cash,
        lastNet: S.last ? S.last.net : 0,
        nextMoveOk: canMove() && S.cash >= moveCost(nextOffice()),
        checkReq,
        quests,
        flow,
        staffCount: S.staff.length,
        hasFlowWin: !!wins.flow,
      };
    },

    goals() {
      if (!S) return null;
      const tr = S.trial && !S.trial.done && typeof TRIALS !== 'undefined'
        ? TRIALS.find(t => t.id === S.trial.id) || null
        : null;
      return {
        trial: tr,
        challenge: S.challenge || null,
        quests: (S.quests || []).map((q, i) => ({
          index: i,
          id: q.id,
          label: q.label,
          reward: q.reward,
          tipHtml: tipQ === q.id && typeof goalTipHTML === 'function' ? goalTipHTML(q) : '',
          tipOpen: tipQ === q.id,
        })),
        qdone: S.qdone || 0,
      };
    },

    feed() {
      if (!S) return null;
      return {
        posts: (S.feed || []).slice(0, 4).map(p => ({
          who: p.who,
          av: p.av,
          text: p.text,
          mood: p.mood || '',
        })),
      };
    },

    dock() {
      const mentorActive = typeof mentorOn === 'function' ? mentorOn() : false;
      const badges = S ? {
        finance: mentorActive && S.cash < 0,
        market: mentorActive && ((S.staff.some(e => e.role === 'sales') && S.pipeline < 1) || S.price > fairPrice() * 1.4),
        team: mentorActive && S.staff.some(e => e.morale < 30),
        hire: mentorActive && employees().length === 0 && freeDesk() >= 0,
        build: mentorActive && canMove() && S.cash >= moveCost(nextOffice()),
      } : { finance: false, market: false, team: false, hire: false, build: false };
      return {
        badges,
        openWins: Object.keys(wins || {}),
        minWins: { ...(ui?.min || {}) },
        buildOn: !!(typeof build !== 'undefined' && build.on),
      };
    },

    win(k) {
      if (!S || !WIN[k]) return null;
      const def = WIN[k];
      const person = k === 'person' ? S.staff.find(e => e.id === selectedId) : null;
      const baseTitle = k === 'person' ? (person ? person.name : def.t) : def.t;
      const title = k === 'person' || typeof FW_MODEL === 'undefined'
        ? baseTitle
        : FW_MODEL.label('win.' + k, baseTitle);
      return {
        key: k,
        icon: def.ic,
        title,
        width: def.w,
        renderHtml: () => def.r(),
        price: S.price,
        founderRole: S.staff[0]?.role || null,
      };
    },

    winModel(k) {
      if (!S || !WIN_MODELS[k]) return null;
      return WIN_MODELS[k]();
    },

    act(action, payload = {}, meta = {}) {
      const fn = WIN_ACTIONS[action];
      if (!fn) return { ok: false, unknown: action, requestId: meta.requestId };
      fn(payload, meta);
      return { ok: true, action, requestId: meta.requestId };
    },

    scene() {
      const menuSt = typeof MENU_ST !== 'undefined' ? MENU_ST : null;
      const active = S || menuSt;
      const tUp = typeof titleOpen === 'function' ? titleOpen() : false;
      const worldState = tUp || !S ? menuSt : S;
      // 仅当存在进行中的经营会话 S 时读取街景事件与推广活动，避免标题页 S === null 时 streetEv() 读取 S.street 报错
      const activeEvent = S && typeof streetEv === 'function' ? streetEv() : null;
      const activeCampaigns = S && typeof mkActive === 'function' ? mkActive() : [];
      return {
        hasSession: !!S,
        isTitle: tUp,
        activeState: S || null,
        worldState,
        day: S ? S.day : 0,
        min: tUp ? 960 : (S ? S.min : 760),
        brand: S ? (S.name || 'Our startup') : tr("Still in Business"),
        officeIndex: S ? S.office : (menuSt ? menuSt.office : 0),
        buzz: S ? S.buzz : 0,
        hist: active && active.hist ? active.hist.slice(-12) : [],
        // 「你还不知道的事」：隐藏真相模型的存在与压力测试结果。白板读它画 100 futures 分布，
        // 走投影而不是直读 S.idea，服务端模式与将来的 2D 表面才能共用同一组信号。
        hasIdea: !!(S && S.idea),
        stress: S && S.idea && S.idea.stress ? S.idea.stress : null,
        streetEvent: activeEvent,
        activeCampaigns,
        isLiveWorld: st => !!S && st === S,
        findFurn: fid => (S && S.furn ? S.furn.find(f => f.id === fid) : null),
      };
    },
  };

  let activeProvider = fwDefaultProvider;

  return {
    hud: () => activeProvider.hud(),
    goals: () => activeProvider.goals(),
    feed: () => activeProvider.feed(),
    dock: () => activeProvider.dock(),
    win: k => activeProvider.win(k),
    winModel: k => activeProvider.winModel(k),
    // 统一写入口：所有玩家动作都经此。
    act: (action, payload = {}, via = 'player') => {
      const meta = { requestId: nextRequestId() };
      const result = activeProvider.act(action, payload, meta);
      return result;
    },
    defaultAct: (action, payload = {}, meta = {}) => fwDefaultProvider.act(action, payload, meta),
    scene: () => activeProvider.scene(),
    // 保留注入点，供后续 Phase 2 单测与 Phase 3 切换至服务端状态投影与 /api/sim/action 使用
    setProvider(customProvider) {
      activeProvider = Object.assign({}, fwDefaultProvider, customProvider || {});
    },
    resetProvider() {
      activeProvider = fwDefaultProvider;
    },
  };
})();

