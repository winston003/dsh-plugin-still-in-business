// FW 服务端模式：服务端投影 + 幂等动作桥接。
//
// ?server=1 时停用本地 S / simStep / save。现金、订单、机会、交付全部来自 /api/sim/state，
// 报价、开工、提交、验收、返工、收款、推进日都走 /api/sim/action，并带独立 requestId。
const FW_SERVER = (() => {
  const params = new URLSearchParams(location.search);
  const enabled = params.get('server') === '1';
  const CAP_LABELS = {
    company: '主体', cash: '现金', communication: '沟通', premises: '场地',
    sales: '客户', fulfillment: '交付', workforce: '团队', governance: '制度', time: '时钟',
  };
  const STATUS_LABELS = {
    pending_approval: '待审批', working: '进行中', submitted: '待验收',
    revision_required: '需返工', accepted: '已验收待收款', paid: '已收款', stopped: '已停止',
  };
  const MODE_LABELS = {self: '本人', delegate: '委托', hire: '增雇'};
  // 事件来源显式给中文，不依赖全局翻译层（否则 company 会被翻成什么由词表决定）。
  const EVENT_SOURCE_LABELS = {
    season: '经营季', lease: '租约', customer: '客户', plaza: '广场', company: '公司', inbox: '信箱',
  };
  let state = null;
  let view = null;
  let busy = false;
  let error = '';
  let tab = 'overview';
  // 同一动作与同一载荷的重试必须复用 requestId：网络超时后换新 ID 会绕过服务端幂等，
  // 造成重复推进或重复扣款。成功提交后才清除，失败时保留给下一次“重试”。
  const pendingRequests = new Map();
  // 服务端原生场景快照：办公室、家具、员工与公司身份。
  // 现金/经营日不进入快照，始终以账本和 clock 投影为准。
  let appliedSceneRevision = 0;
  let lastSavedScene = '';
  let sceneSaving = false;
  let sceneDirty = false;
  let sceneSaveTimer = null;
  // 原生经营状态快照：产品进度、验证假设与证据、招聘与市场事实。
  // 与场景快照同构：客户端上报、服务端存储，现金/经营日/订单/租约一律不进。
  let appliedNativeRevision = 0;
  let lastSavedNative = '';
  let nativeSaving = false;
  let nativeDirty = false;
  let nativeSaveTimer = null;

  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[char]);
  const num = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const money = value => num(value).toLocaleString('zh-CN') + ' WCR';
  const capText = ids => ids.length ? ids.map(id => CAP_LABELS[id] || id).join(' · ') : '未声明';
  const shortHash = hash => hash ? String(hash).slice(0, 12) + '…' : '—';

  function requestId() {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
    return 'fw-server-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function project(raw) {
    const source = raw && typeof raw === 'object' ? raw : {};
    const native = source.fwScene?.scene && typeof source.fwScene.scene === 'object' ? source.fwScene.scene : null;
    const customer = source.customer && typeof source.customer === 'object' ? source.customer : {};
    const season = source.season && typeof source.season === 'object' ? source.season : null;
    const model = source.operatingModel && typeof source.operatingModel === 'object' ? source.operatingModel : {};
    const capabilities = Array.isArray(model.capabilities)
      ? model.capabilities.map(item => typeof item === 'string' ? item : item && item.id).filter(Boolean)
      : [];
    // 时钟以服务端 clock 投影为准；season 只是兼容旧响应的回退，UI 不自行推算经营日。
    const clock = source.clock && typeof source.clock === 'object' ? source.clock : null;
    const clockDay = clock && Number.isFinite(Number(clock.day)) ? Number(clock.day) : null;
    const clockDaysTotal = clock && Number.isFinite(Number(clock.daysTotal)) ? Number(clock.daysTotal) : null;
    const day = clockDay !== null
      ? clockDay
      : season && Number.isFinite(Number(season.day)) ? Number(season.day) : null;
    const daysTotal = clockDaysTotal !== null
      ? clockDaysTotal
      : season && Number.isFinite(Number(season.daysTotal)) ? Number(season.daysTotal) : null;
    const rawOrders = Array.isArray(customer.orders) ? customer.orders : [];
    const orderTitleById = new Map(rawOrders.map(order => [String(order.id || ''), String(order.title || order.opportunity?.title || '客户订单')]));
    const deliveries = (Array.isArray(customer.deliveries) ? customer.deliveries : []).map(delivery => ({
      id: String(delivery.id || ''),
      orderId: String(delivery.orderId || ''),
      orderTitle: orderTitleById.get(String(delivery.orderId || '')) || '客户订单',
      version: num(delivery.version),
      round: num(delivery.round),
      source: String(delivery.source || ''),
      text: String(delivery.text || ''),
      hash: String(delivery.hash || ''),
      review: delivery.review && typeof delivery.review === 'object' ? {
        accepted: delivery.review.accepted === true,
        message: String(delivery.review.message || ''),
        checks: Array.isArray(delivery.review.checks) ? delivery.review.checks : [],
      } : null,
      createdAt: String(delivery.createdAt || ''),
    }));
    const deliveryById = new Map(deliveries.map(delivery => [delivery.id, delivery]));
    const orders = rawOrders.map(order => {
      const governance = order.governance && typeof order.governance === 'object' ? order.governance : {};
      const dueRaw = governance.collectionDueDay;
      const due = dueRaw === null || dueRaw === undefined
        ? null
        : Number.isFinite(Number(dueRaw)) ? Number(dueRaw) : null;
      const receivable = num(order.receivable);
      const status = String(order.status || '');
      const latest = deliveryById.get(String(order.latestDeliveryId || '')) || null;
      const mode = String(order.mode || '');
      const canCollect = status === 'accepted' && receivable > 0 && (due === null || (day !== null && day >= due));
      return {
        id: String(order.id || ''),
        opportunityId: String(order.opportunityId || order.opportunity_id || ''),
        title: String(order.title || order.opportunity?.title || '客户订单'),
        client: String(order.client || order.opportunity?.client || ''),
        status,
        statusLabel: STATUS_LABELS[status] || status || '未知',
        mode,
        modeLabel: MODE_LABELS[mode] || mode,
        costs: num(order.costs),
        round: num(order.round) || 1,
        receivable,
        received: num(order.received),
        collectionDueDay: due,
        governance: {
          approvalRequired: governance.approvalRequired === true,
          approvalStages: num(governance.approvalStages),
          approvalsCompleted: num(governance.approvalsCompleted),
          approvalDelayDays: num(governance.approvalDelayDays),
          nextApprovalDay: num(governance.nextApprovalDay),
          workReadyDay: num(governance.workReadyDay),
          collectionDueDay: due,
        },
        latestDeliveryId: String(order.latestDeliveryId || ''),
        latestDelivery: latest,
        feedback: order.feedback && typeof order.feedback === 'object' ? String(order.feedback.message || '') : '',
        criteria: Array.isArray(order.criteria) ? order.criteria.map(item => ({id: String(item.id || ''), label: String(item.label || '')})) : [],
        deliverableBrief: String(order.opportunity?.deliverableBrief || ''),
        canApprove: status === 'pending_approval',
        // 返工不是“再交一版”：服务端只接受 working 状态的交付。
        // revision_required 必须先执行 customerRevise，回到 working 后才出现交付表单。
        canDeliver: status === 'working' && mode === 'self',
        requiresAdviser: status === 'working' && mode !== 'self',
        canRevise: status === 'revision_required',
        canReview: status === 'submitted' && !!latest,
        canCollect,
        collectHint: status === 'accepted' && due !== null && day !== null && day < due ? '第 ' + due + ' 天可收款' : '',
      };
    });
    const opportunities = (Array.isArray(customer.opportunities) ? customer.opportunities : []).map(item => ({
      id: String(item.id || ''),
      title: String(item.title || '客户需求'),
      client: String(item.client || ''),
      budget: num(item.budget),
      suggestedPrice: num(item.suggestedPrice),
      requiredCapability: num(item.requiredCapability),
      description: String(item.description || ''),
      deliverableBrief: String(item.deliverableBrief || ''),
    }));
    const modes = (Array.isArray(customer.modes) ? customer.modes : []).map(mode => ({
      id: String(mode.id || ''),
      label: MODE_LABELS[mode.id] || String(mode.label || mode.id || ''),
      cost: num(mode.cost),
      capability: num(mode.capability),
      workDays: num(mode.workDays),
      revisionCost: num(mode.revisionCost),
    }));
    // 客户报价是“待玩家确认的成交条件”，不自动等于开工。
    // 店长还价时 price 是原报价、dealPrice 是实际成交价；界面必须把两者同时说清。
    const customerQuotes = (Array.isArray(customer.quotes) ? customer.quotes : []).map(quote => {
      const opportunityId = String(quote.opportunityId || quote.opportunity_id || '');
      const opportunity = opportunities.find(item => item.id === opportunityId);
      return {
        id: String(quote.id || ''),
        opportunityId,
        opportunityTitle: String(quote.title || opportunity?.title || '客户机会'),
        price: num(quote.price),
        dealPrice: num(quote.dealPrice ?? quote.price),
        cost: num(quote.cost),
        mode: String(quote.mode || ''),
        modeLabel: MODE_LABELS[quote.mode] || String(quote.mode || ''),
        status: String(quote.status || ''),
        message: String(quote.message || ''),
        expiresAt: String(quote.expiresAt || ''),
        cashAfter: num(quote.cashAfter),
      };
    });
    const evidence = Array.isArray(source.scenario?.evidence) ? source.scenario.evidence : [];
    const moneyView = {
      cash: num(source.money?.cash ?? source.balance),
      deposit: num(source.money?.deposit),
      prepaidRent: num(source.money?.prepaidRent),
      prepaidProperty: num(source.money?.prepaidProperty),
    };
    const summary = season?.summary && typeof season.summary === 'object' ? season.summary : {};
    const listings = (Array.isArray(source.listings) ? source.listings : []).map(listing => ({
      id: String(listing.id || ''),
      title: String(listing.title || '经营场所'),
      location: String(listing.location || ''),
      area: num(listing.area),
      monthlyRent: num(listing.monthlyRent),
      depositMonths: num(listing.depositMonths),
      prepayMonths: num(listing.prepayMonths),
      propertyMonthly: num(listing.propertyMonthly),
      leaseMonths: num(listing.leaseMonths),
      allowedUses: String(listing.allowedUses || ''),
      description: String(listing.description || ''),
      landlord: String(listing.landlord || ''),
      available: listing.available !== false,
      status: String(listing.status || ''),
      revision: num(listing.revision),
    }));
    const quotes = (Array.isArray(source.quotes) ? source.quotes : []).map(quote => ({
      id: String(quote.id || ''),
      listingId: String(quote.listingId || ''),
      listingTitle: String(quote.listingTitle || quote.listing_id || '场所报价'),
      monthlyRent: num(quote.monthlyRent),
      deposit: num(quote.deposit),
      prepaidRent: num(quote.prepaidRent),
      prepaidProperty: num(quote.prepaidProperty),
      total: num(quote.total),
      status: String(quote.status || ''),
      expiresAt: String(quote.expiresAt || ''),
      cashAfter: num(quote.cashAfter),
    }));
    const leases = (Array.isArray(source.leases) ? source.leases : []).map(lease => ({
      id: String(lease.id || ''),
      listingId: String(lease.listingId || ''),
      listingTitle: String(lease.listingTitle || lease.listing_id || '租约'),
      status: String(lease.status || ''),
      monthlyRent: num(lease.monthlyRent),
      deposit: num(lease.deposit),
      nextDueAt: String(lease.nextDueAt || ''),
      periodIndex: num(lease.periodIndex),
      periodsTotal: num(lease.periodsTotal),
      prepaidThrough: num(lease.prepaidThrough),
      arrearsSince: String(lease.arrearsSince || ''),
    }));
    const team = {
      specialistHired: customer.team?.specialistHired === true,
      dailyOverhead: num(customer.team?.dailyOverhead),
    };
    const inbox = (Array.isArray(source.inbox) ? source.inbox : []).map(message => ({
      id: String(message.id || ''),
      kind: String(message.kind || ''),
      title: String(message.title || '经营消息'),
      body: String(message.body || ''),
      sourceType: String(message.sourceType || ''),
      sourceId: String(message.sourceId || ''),
      read: message.read === true,
      createdAt: String(message.createdAt || ''),
    }));
    const outcomeLabels = {
      running: '经营中', survived: '本季经营完成',
      bankrupt_net_positive: '黑字倒闭', bankrupt_net_negative: '赤字倒闭',
    };
    const finance = {
      outcome: String(summary.outcome || ''),
      rulesVersion: String(summary.rulesVersion || ''),
      netPosition: num(summary.netPosition),
      netChange: num(summary.netChange),
      totalFixedPaid: num(summary.totalFixedPaid),
      totalWorkCosts: num(summary.totalWorkCosts),
      totalApprovalFees: num(summary.totalApprovalFees),
      totalCollected: num(summary.totalCollected),
      defaultedReceivable: num(summary.defaultedReceivable),
      outstandingReceivable: num(summary.outstandingReceivable),
      worstDay: summary.worstDay && typeof summary.worstDay === 'object' ? {
        day: num(summary.worstDay.day),
        cashAfter: num(summary.worstDay.cashAfter),
      } : null,
    };
    return {
      // FW 原生场景优先：服务端经济种子不应覆盖玩家自己的公司与办公室身份。
      title: String(native?.company?.name || source.scenario?.title || '服务端经营'),
      summary: String(native?.company?.pitch || source.scenario?.summary || ''),
      releaseId: String(source.scenario?.releaseId || ''),
      company: String(native?.company?.name || source.company?.name || '我的公司'),
      companyId: String(source.company?.id || ''),
      nativeGoals: Array.isArray(native?.goals) ? native.goals.map(String) : [],
      nativeSceneRevision: Number(source.fwScene?.revision || 0),
      objectives: Array.isArray(source.scenario?.objectives) ? source.scenario.objectives.map(String) : [],
      debrief: source.scenario?.debrief && typeof source.scenario.debrief === 'object' ? {
        reflection: String(source.scenario.debrief.reflection || ''),
        transfer: String(source.scenario.debrief.transfer || ''),
      } : null,
      inbox,
      inboxUnread: num(source.inboxUnread),
      // 统一事件流：回答“为什么变成这样”，与快照互补。
      events: Array.isArray(source.events) ? source.events.map(event => ({
        seq: num(event.seq),
        kind: String(event.kind || ''),
        source: String(event.source || ''),
        summary: String(event.summary || ''),
        at: String(event.at || ''),
      })) : [],
      eventSeq: num(source.eventSeq),
      cash: moneyView.cash,
      deposit: moneyView.deposit,
      prepaidRent: moneyView.prepaidRent,
      money: moneyView,
      finance,
      receivable: num(customer.receivable),
      day,
      daysTotal,
      clock: {
        unit: String(clock?.unit || 'day'),
        economyTick: String(clock?.economyTick || 'day'),
        economyAction: String(clock?.economyAction || 'advanceDay'),
        advanceBy: String(clock?.advanceBy || 'player'),
        settlementBy: String(clock?.settlementBy || 'server'),
        presentationTickAccepted: clock?.presentationTickAccepted === true,
        status: String(clock?.status || (season ? season.status : 'none') || 'none'),
        day,
        daysTotal,
      },
      seasonStatus: season ? String(season.status || '') : '',
      dailyCost: season ? num(season.effectiveDailyCost ?? season.dailyCost) : 0,
      seasonOutcome: String(summary.outcome || ''),
      outcomeLabel: outcomeLabels[summary.outcome] || String(summary.outcome || '经营中'),
      orders,
      opportunities,
      customerQuotes,
      deliveries,
      modes,
      team,
      listings,
      quotes,
      leases,
      evidence,
      hasPrediction: evidence.includes('decision-prediction'),
      capabilities,
      modelVersion: String(model.version || ''),
      modelSource: model.id ? 'server-state' : 'missing',
      updatedAt: new Date().toISOString(),
      state: source,
    };
  }

  function sceneSnapshot() {
    if (typeof S === 'undefined' || !S) return null;
    const style = S.style || {};
    return {
      version: 1,
      company: {
        name: S.name,
        founder: S.founder,
        pitch: S.pitch,
        problem: S.problem,
        customer: S.customer,
        industry: S.industry,
        aud: S.aud,
      },
      preset: S.preset,
      goals: (Array.isArray(S.quests) ? S.quests : []).map(quest => String(quest.label || '')).filter(Boolean).slice(0, 12),
      office: Number.isInteger(S.office) ? S.office : 0,
      style: {floor: style.floor, wall: style.wall, desk: style.desk, sign: style.sign},
      furn: (Array.isArray(S.furn) ? S.furn : []).map(item => ({id: item.id, k: item.k, x: item.x, z: item.z, r: item.r || 0})),
      staff: (Array.isArray(S.staff) ? S.staff : []).map(person => ({
        id: person.id,
        name: person.name,
        founder: person.founder === true,
        role: person.role,
        skill: person.skill,
        salary: person.salary || 0,
        desk: person.desk,
        skin: person.skin,
        hair: person.hair,
        style: person.style,
        shirt: person.shirt,
        acc: person.acc,
      })),
    };
  }

  // 原生经营状态采集：从 FW 本地状态读取产品、验证、招聘与市场事实。
  // 只取可观测事实，不含现金、经营日、订单与租约——那些一律以服务端账本为准。
  function nativeSnapshot() {
    if (typeof S === 'undefined' || !S) return null;
    const idea = S.idea || null;
    const sources = {prior: 0, test: 0, real: 0};
    const assumptions = [];
    let testedCount = 0;
    if (idea && typeof AKEYS !== 'undefined') {
      for (const key of AKEYS) {
        const known = Array.isArray(idea.known?.[key]) ? idea.known[key] : null;
        const prior = Array.isArray(idea.prior?.[key]) ? idea.prior[key] : null;
        if (!known || !prior) continue;
        const src = ['prior', 'test', 'real'].includes(idea.src?.[key]) ? idea.src[key] : 'prior';
        sources[src] += 1;
        if (src !== 'prior') testedCount += 1;
        assumptions.push({
          key,
          label: typeof ASSUME !== 'undefined' && ASSUME[key]?.n
            ? (typeof tr === 'function' ? tr(ASSUME[key].n) : ASSUME[key].n)
            : key,
          prior: [Number(prior[0]) || 0, Number(prior[1]) || 0],
          known: [Number(known[0]) || 0, Number(known[1]) || 0],
          src,
        });
      }
    }
    const evidence = [];
    if (idea && Array.isArray(idea.evidence)) {
      for (const item of idea.evidence.slice(0, 40)) {
        evidence.push({
          day: Number(item?.d) || 0,
          kind: item?.kind === 'real' ? 'real' : 'test',
          title: String(item?.t || ''),
          lines: (Array.isArray(item?.lines) ? item.lines : []).map(line => String(line)).slice(0, 12),
        });
      }
    }
    const staff = (Array.isArray(S.staff) ? S.staff : []).map(person => ({
      id: Number(person.id) || 0,
      name: String(person.name || ''),
      role: String(person.role || 'dev'),
      skill: Number(person.skill) || 1,
      salary: Number(person.salary) || 0,
      founder: person.founder === true,
    }));
    const candidates = (Array.isArray(S.candidates) ? S.candidates : []).map(person => ({
      id: Number(person.id) || 0,
      name: String(person.name || ''),
      role: String(person.role || 'dev'),
      skill: Number(person.skill) || 1,
      salary: Number(person.salary) || 0,
      founder: false,
    }));
    const offers = Object.keys(S.offers || {}).filter(key => S.offers[key] === true);
    return {
      version: 1,
      product: {
        version: Number(S.version) || 0,
        quality: Number(S.quality) || 0,
        devProgress: Math.round(Number(S.devProg) || 0),
        polish: Math.round(Number(S.polish) || 0),
        supportPoints: Math.round(Number(S.supportPts) || 0),
        coverage: Number(S.coverage) || 0,
        satisfaction: Number(S.sat) || 0,
        buzz: Number(S.buzz) || 0,
      },
      validation: {
        assumptionCount: assumptions.length,
        testedCount,
        runningCount: idea && Array.isArray(idea.running) ? idea.running.length : 0,
        evidenceCount: evidence.length,
        stress: !!(idea && idea.stress),
        sources,
        assumptions,
        evidence,
      },
      hiring: {
        staffCount: staff.length,
        candidateCount: candidates.length,
        offerCount: offers.length,
        staff,
        candidates,
        offers,
      },
      market: {
        price: Number(S.price) || 0,
        campaigns: Number(S.campaigns) || 0,
      },
    };
  }

  function applyScene(snapshot) {
    if (!snapshot?.scene || typeof S === 'undefined' || !S) return false;
    const scene = snapshot.scene;
    const company = scene.company || {};
    Object.assign(S, {
      name: company.name || S.name,
      founder: company.founder || S.founder,
      pitch: company.pitch ?? S.pitch,
      problem: company.problem ?? S.problem,
      customer: company.customer ?? S.customer,
      industry: company.industry || S.industry,
      aud: company.aud || S.aud,
      preset: scene.preset || S.preset,
      office: Number.isInteger(scene.office) ? scene.office : S.office,
      style: {...S.style, ...(scene.style || {})},
      furn: Array.isArray(scene.furn) ? scene.furn.map(item => ({...item})) : S.furn,
      staff: Array.isArray(scene.staff)
        ? scene.staff.map(person => {
          const local = (S.staff || []).find(item => item.id === person.id);
          // 精力与士气是运行态，不进场景快照；恢复时沿用本地当前值，避免每帧抖动都产生新版本。
          return {...person, energy: local?.energy, morale: local?.morale};
        })
        : S.staff,
    });
    S.fid = Math.max(1, ...(S.furn || []).map(item => Number(item.id) || 0)) + 1;
    appliedSceneRevision = Number(snapshot.revision) || 0;
    if (typeof startProject === 'function') startProject();
    lastSavedScene = JSON.stringify(sceneSnapshot());
    return true;
  }

  function setState(next) {
    state = next;
    view = project(next);
    if (typeof FW_MODEL !== 'undefined') FW_MODEL.adopt(next);
    const revision = Number(next?.fwScene?.revision || 0);
    // 场景快照只在版本变化时恢复，避免每个订单动作都把正在走动的员工重置回工位。
    if (next?.fwScene && revision !== appliedSceneRevision) applyScene(next.fwScene);
    if (typeof S !== 'undefined' && S && view.company && S.name !== view.company) S.name = view.company;
    render();
    // 原生左侧 Goals 与右侧抽屉共用同一份服务端目标，不再显示本地骨架的任务。
    if (typeof renderGoals === 'function' && typeof document !== 'undefined') renderGoals();
    // 第一次接服务端时把本地办公室迁移进服务端；已有快照则不再覆盖。
    if (!next?.fwScene && typeof S !== 'undefined' && S) queueSceneSave(300);
    // 服务端返回了原生状态快照时，记录其版本以便下一次上报做 CAS。
    if (next?.fwNative) appliedNativeRevision = Number(next.fwNative.revision) || appliedNativeRevision;
    // 原生经营日跟随服务端权威时钟：服务端推进经营日时，本地原生层同步推进，
    // 否则验证实验永不完成、候选人不刷新、员工精力只减不增，上报的就是静止快照。
    syncNativeDay();
    // 原生经营状态随经营推进而变化：每次拿到服务端状态后排队上报一次。
    if (typeof S !== 'undefined' && S) queueNativeSave(600);
  }

  // 把服务端经营日换算成本地原生日。
  // 服务端 day 是唯一权威时钟（时钟契约：界面不自己累加经营日）。
  // 这里只做**对齐**：服务端领先几日本地就补几次原生日推进，绝不多推。
  function syncNativeDay() {
    if (typeof S === 'undefined' || !S) return;
    const serverDay = Number(view?.day);
    if (!Number.isInteger(serverDay) || serverDay < 1) return;
    const localDay = Number(S.day) || 0;
    if (serverDay <= localDay) return;
    if (typeof nativeDayAdvance !== 'function') return;
    for (let step = localDay; step < serverDay; step++) nativeDayAdvance();
  }

  async function persistScene(force = false) {
    if (!enabled || !view || typeof S === 'undefined' || !S) return;
    const snapshot = sceneSnapshot();
    if (!snapshot) return;
    const json = JSON.stringify(snapshot);
    if (!force && json === lastSavedScene) return;
    if (sceneSaving) { sceneDirty = true; return; }
    sceneSaving = true;
    const revision = Number(state?.fwScene?.revision || appliedSceneRevision || 0);
    try {
      const response = await fetch('/api/sim/action', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'content-type': 'application/json', accept: 'application/json'},
        body: JSON.stringify({action: 'saveFwScene', requestId: requestId(), revision, scene: snapshot}),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409) {
        await load();
      } else if (!response.ok || data.ok === false) {
        console.warn('server scene save failed', data.message || response.status);
      } else {
        const nextRevision = Number(data.result?.revision || revision + 1);
        if (state) {
          state.fwScene = {revision: nextRevision, scene: snapshot, updatedAt: new Date().toISOString()};
          // 首次迁移后必须重新投影：否则抽屉仍显示经济种子的标题，原生 Goals 也还是空。
          view = project(state);
          render();
          if (typeof renderGoals === 'function' && typeof document !== 'undefined') renderGoals();
        }
        appliedSceneRevision = nextRevision;
        lastSavedScene = json;
      }
    } catch (reason) {
      console.warn('server scene save failed', reason);
    } finally {
      sceneSaving = false;
      if (sceneDirty) { sceneDirty = false; queueSceneSave(300); }
    }
  }

  function queueSceneSave(delay = 900) {
    if (!enabled) return;
    clearTimeout(sceneSaveTimer);
    sceneSaveTimer = setTimeout(() => { persistScene().catch(() => {}); }, delay);
  }

  // 原生经营状态上报：与场景快照同构（幂等 requestId + revision CAS + 防抖）。
  // 冲突时重新读取服务端状态再重试，避免多标签页静默互相覆盖。
  async function persistNative(force = false) {
    if (!enabled || !view || typeof S === 'undefined' || !S) return;
    const snapshot = nativeSnapshot();
    if (!snapshot) return;
    const json = JSON.stringify(snapshot);
    if (!force && json === lastSavedNative) return;
    if (nativeSaving) { nativeDirty = true; return; }
    nativeSaving = true;
    const revision = Number(state?.fwNative?.revision || appliedNativeRevision || 0);
    try {
      const response = await fetch('/api/sim/action', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {'content-type': 'application/json', accept: 'application/json'},
        body: JSON.stringify({action: 'saveFwNative', requestId: requestId(), revision, native: snapshot}),
      });
      const data = await response.json().catch(() => ({}));
      if (response.status === 409) {
        await load();
      } else if (!response.ok || data.ok === false) {
        console.warn('server native save failed', data.message || response.status);
      } else {
        const nextRevision = Number(data.result?.revision || revision + 1);
        if (state) state.fwNative = {revision: nextRevision, native: snapshot, updatedAt: new Date().toISOString()};
        appliedNativeRevision = nextRevision;
        lastSavedNative = json;
      }
    } catch (reason) {
      console.warn('server native save failed', reason);
    } finally {
      nativeSaving = false;
      if (nativeDirty) { nativeDirty = false; queueNativeSave(400); }
    }
  }

  function queueNativeSave(delay = 1200) {
    if (!enabled) return;
    clearTimeout(nativeSaveTimer);
    nativeSaveTimer = setTimeout(() => { persistNative().catch(() => {}); }, delay);
  }

  // 服务端模式下禁止的本地假融资动作：避免向本地假银行借钱、与顶栏服务端 WCR 账本冲突。
  const SERVER_BLOCKED_ACTIONS = new Set(['win:loan']);
  // 会改动办公室布局、风格或员工名册的原生动作：统一补齐场景快照排队上报。
  const SCENE_MUTATING_ACTIONS = new Set([
    'win:set_founder_role', 'win:hire', 'win:raise', 'win:fire',
    'win:move', 'win:buy', 'win:floor', 'win:wall', 'win:deskfin', 'win:sign',
  ]);
  // 会改动产品、验证、招聘或市场原生状态的动作：补齐未调用 save() 的动作上报断口。
  const NATIVE_MUTATING_ACTIONS = new Set([
    'win:set_price', 'win:set_founder_role', 'win:hire', 'win:cands', 'win:raise', 'win:fire',
    'win:test', 'win:realdata', 'win:realpick', 'win:stress', 'win:mknew', 'win:mkstop', 'win:campaign',
  ]);

  function installGoalsProvider() {
    if (typeof FWUI === 'undefined' || typeof FWUI.setProvider !== 'function') return;
    FWUI.setProvider({
      goals: () => ({
        title: '🎯 经营目标',
        count: view ? '服务端' : '读取中',
        trial: null,
        challenge: null,
        quests: [],
        objectives: view ? (view.nativeGoals.length ? view.nativeGoals : view.objectives) : [],
        empty: view ? '本场景没有声明经营目标。' : '正在读取服务端经营目标…',
      }),
      act: (action, payload = {}, meta = {}) => {
        if (SERVER_BLOCKED_ACTIONS.has(action)) {
          if (typeof toast === 'function') toast('服务端经营模式不支持本地银行贷款，资金请以右侧经营面板为准。', 'bad');
          return {ok: false, blocked: 'server-mode', action, requestId: meta.requestId};
        }
        const out = typeof FWUI.defaultAct === 'function'
          ? FWUI.defaultAct(action, payload, meta)
          : {ok: false, unknown: action, requestId: meta.requestId};
        if (out && out.ok) {
          if (SCENE_MUTATING_ACTIONS.has(action)) queueSceneSave();
          if (NATIVE_MUTATING_ACTIONS.has(action)) queueNativeSave();
        }
        return out;
      },
    });
  }

  async function load(fetchImpl = typeof fetch === 'function' ? fetch : null) {
    if (!fetchImpl) throw new Error('当前环境无法请求服务端状态。');
    error = '';
    const response = await fetchImpl('/api/sim/state', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {accept: 'application/json'},
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      throw new Error(response.status === 401 ? '请先登录后再打开服务端经营模式。' : (data.message || '读取服务端状态失败。'));
    }
    setState(data);
    return data;
  }

  async function act(action, payload = {}, options = {}) {
    const fetchImpl = options.fetch || (typeof fetch === 'function' ? fetch : null);
    if (!fetchImpl) throw new Error('当前环境无法提交服务端动作。');
    const signature = action + '|' + JSON.stringify(payload);
    const tracked = !options.requestId;
    let rid = options.requestId || pendingRequests.get(signature);
    if (!rid) {
      rid = requestId();
      pendingRequests.set(signature, rid);
    }
    const body = {...payload, action, requestId: rid};
    const response = await fetchImpl('/api/sim/action', {
      method: 'POST',
      credentials: 'same-origin',
      headers: {'content-type': 'application/json', accept: 'application/json'},
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.ok === false) {
      throw new Error(data.message || data.error || '服务端动作未完成。');
    }
    if (tracked) pendingRequests.delete(signature);
    if (data.state) setState(data.state);
    else await load(fetchImpl);
    return data;
  }

  async function runTask(task) {
    if (busy) return;
    busy = true; error = ''; render();
    try {
      await task();
    } catch (reason) {
      error = reason?.message || String(reason);
    } finally {
      busy = false; render();
    }
  }

  function statusTag(status) {
    return '<span class="sm-status sm-status-' + esc(status) + '">' + esc(STATUS_LABELS[status] || status || '未知') + '</span>';
  }

  function tabButton(id, label, count) {
    return '<button class="sm-tab' + (tab === id ? ' on' : '') + '" data-sm-tab="' + id + '">' + esc(label) + '<span>' + count + '</span></button>';
  }

  function reviewLine(review) {
    if (!review) return '';
    return '<p class="sm-review ' + (review.accepted ? 'ok' : 'bad') + '">' + (review.accepted ? '审阅通过' : '需修改') + (review.message ? ' · ' + esc(review.message) : '') + '</p>';
  }

  function quoteForm(item) {
    if (!view.modes.length) return '<p class="sm-hint">当前场景没有可用的分工方式。</p>';
    const modeOptions = view.modes.map(mode =>
      '<option value="' + esc(mode.id) + '">' + esc(mode.label) + ' · 成本 ' + money(mode.cost) + ' · 能力 ' + mode.capability + '</option>'
    ).join('');
    return `<details class="sm-form">
      <summary>提交报价，等待客户回应</summary>
      <form data-sm-form="quote" data-opportunity="${esc(item.id)}">
        <div class="sm-fields">
          <label>报价（WCR）<input name="price" type="number" min="1" max="1000000" step="1" value="${item.suggestedPrice}" required></label>
          <label>分工<select name="mode">${modeOptions}</select></label>
        </div>
        ${view.hasPrediction ? '<label>事前判断<textarea name="prediction" maxlength="1000" required placeholder="预计客户会怎样回应？交付能否通过？"></textarea></label>' : ''}
        <label>决策理由<textarea name="reason" maxlength="1000" required placeholder="为什么选这个价格和分工？"></textarea></label>
        <button class="sm-action" type="submit" ${busy ? 'disabled' : ''}>提交报价</button>
      </form>
    </details>`;
  }

  function customerQuoteCard(quote, opportunity) {
    const negotiated = quote.dealPrice < quote.price;
    return `<article class="sm-card sm-quote">
      <div class="sm-card-head"><h3>${esc(opportunity.title)}</h3><span class="sm-status">待你确认</span></div>
      <p class="sm-meta"><span>你的报价 ${money(quote.price)}</span><span>实际成交 ${money(quote.dealPrice)}</span><span>${esc(quote.modeLabel || quote.mode || '')}</span></p>
      <p>${negotiated
        ? '客户没有接受原报价，愿意按 ' + money(quote.dealPrice) + ' 成交。确认后才支付工作成本 ' + money(quote.cost) + '。'
        : '客户已接受报价。确认后才支付工作成本 ' + money(quote.cost) + '，开工不等于收入。'}</p>
      <div class="sm-meta"><span>预计开工后现金 ${money(quote.cashAfter)}</span><span>报价有效至 ${esc(quote.expiresAt ? new Date(quote.expiresAt).toLocaleString('zh-CN', {hour12: false}) : '以服务端为准')}</span></div>
      ${quote.message ? '<p class="sm-brief">' + esc(quote.message) + '</p>' : ''}
      <div class="sm-actions">
        <button class="sm-action" data-sm-start-quote="${esc(quote.id)}" ${busy ? 'disabled' : ''}>确认成交并开工</button>
      </div>
    </article>`;
  }

  function deliverForm(order) {
    const criteria = order.criteria.length ? '审阅要点：' + order.criteria.map(item => item.label).join(' · ') : '';
    return `<details class="sm-form" ${order.canDeliver ? 'open' : ''}>
      <summary>提交交付</summary>
      <form data-sm-form="deliver" data-order="${esc(order.id)}">
        <label>交付内容<textarea name="text" minlength="20" maxlength="120000" required placeholder="${esc(order.deliverableBrief || criteria || '写出目标客群、时间流程、预算数字和风险备选。')}"></textarea></label>
        <p class="sm-brief">${esc(criteria)}</p>
        <button class="sm-action" type="submit" ${busy ? 'disabled' : ''}>提交交付并等待验收</button>
      </form>
    </details>`;
  }

  function orderCard(order) {
    const governance = order.governance;
    const approval = order.canApprove && governance.approvalStages
      ? '<p class="sm-hint">审批进度 ' + governance.approvalsCompleted + ' / ' + governance.approvalStages + ' 级' + (governance.nextApprovalDay ? ' · 下一级第 ' + governance.nextApprovalDay + ' 天' : '') + '</p>'
      : '';
    const actions = [];
    if (order.canApprove) actions.push(`<button class="sm-action" data-sm-do="customerApprove" data-order="${esc(order.id)}" ${busy ? 'disabled' : ''}>签批本级</button>`);
    if (order.canRevise) actions.push(`<button class="sm-action ghost" data-sm-do="customerRevise" data-order="${esc(order.id)}" ${busy ? 'disabled' : ''}>开始返工</button>`);
    if (order.canReview) actions.push(`<button class="sm-action" data-sm-do="customerReview" data-order="${esc(order.id)}" data-delivery="${esc(order.latestDeliveryId)}" ${busy ? 'disabled' : ''}>验收当前交付</button>`);
    if (order.canCollect) actions.push(`<button class="sm-action" data-sm-collect="${esc(order.id)}" ${busy ? 'disabled' : ''}>确认收款 ${money(order.receivable)}</button>`);
    const adviser = order.requiresAdviser
      ? '<p class="sm-hint">此分工需要经服务端验证的幕僚产物，请在 DSH 幕僚面板提交（本面板不代笔工作产物）。</p>'
      : '';
    return `<article class="sm-card">
      <div class="sm-card-head"><h3>${esc(order.title)}</h3>${statusTag(order.status)}</div>
      <p class="sm-meta">${esc(order.client)}${order.modeLabel ? ' · ' + esc(order.modeLabel) : ''}${order.round ? ' · 第 ' + order.round + ' 轮' : ''}</p>
      <div class="sm-meta"><span>投入 ${money(order.costs)}</span><span>应收 ${money(order.receivable)}</span><span>已收 ${money(order.received)}</span></div>
      ${approval}
      ${order.canDeliver ? deliverForm(order) : ''}
      ${adviser}
      ${order.latestDelivery?.review ? reviewLine(order.latestDelivery.review) : order.feedback ? '<p class="sm-review">' + esc(order.feedback) + '</p>' : ''}
      ${actions.length ? '<div class="sm-actions">' + actions.join('') + '</div>' : ''}
      ${order.canCollect || order.collectHint ? '' : order.status === 'accepted' ? '<p class="sm-hint">等待应收到账。</p>' : ''}
      ${order.collectHint ? '<p class="sm-hint">' + esc(order.collectHint) + '</p>' : ''}
    </article>`;
  }

  function deliveryCard(delivery) {
    return `<article class="sm-card">
      <div class="sm-card-head"><h3>${esc(delivery.orderTitle)}</h3><span>v${delivery.version} · 第 ${delivery.round} 轮</span></div>
      <p class="sm-meta"><span>${esc(delivery.source === 'dsh' ? '幕僚产物' : '人工交付')}</span><span>${esc(shortHash(delivery.hash))}</span><span>${esc(delivery.createdAt ? new Date(delivery.createdAt).toLocaleString('zh-CN', {hour12: false}) : '')}</span></p>
      ${reviewLine(delivery.review)}
      <details class="sm-delivery"><summary>查看交付内容</summary><pre>${esc(delivery.text)}</pre></details>
    </article>`;
  }

  function overviewHtml() {
    const working = view.orders.filter(order => order.status === 'working' || order.status === 'pending_approval').length;
    const submitted = view.orders.filter(order => order.status === 'submitted').length;
    const recent = view.orders.slice(0, 3).map(order => `<div class="sm-row"><b>${esc(order.title)}</b><span>${esc(order.statusLabel)} · ${money(order.receivable)}</span></div>`).join('');
    return `<div class="sm-grid">
      <section class="sm-panel"><div class="sm-panel-head"><h2>经营模块</h2><span>逐项写入服务端</span></div>
        <div class="sm-modules">
          <button data-sm-tab="opportunities"><b>客户机会</b><span>${view.opportunities.length} 项待评估</span></button>
          <button data-sm-tab="orders"><b>订单</b><span>${view.orders.length} 单 · ${working} 进行中</span></button>
          <button data-sm-tab="deliveries"><b>交付</b><span>${view.deliveries.length} 个版本 · ${submitted} 待验收</span></button>
          <button data-sm-tab="finance"><b>财务</b><span>现金 ${money(view.money.cash)} · 应收 ${money(view.receivable)}</span></button>
          <button data-sm-tab="premises"><b>场地</b><span>${view.listings.length} 处房源 · ${view.leases.length} 份租约</span></button>
          <button data-sm-tab="team"><b>团队</b><span>${view.team.specialistHired ? '已增雇 · ' + money(view.team.dailyOverhead) + '/日' : '按单分工'}</span></button>
          <button data-sm-tab="company"><b>公司</b><span>${esc(view.company)} · ${esc(view.outcomeLabel)}</span></button>
          <button data-sm-tab="inbox"><b>信箱</b><span>${view.inboxUnread} 未读 · ${view.inbox.length} 条</span></button>
        </div>
      </section>
      <section class="sm-panel"><div class="sm-panel-head"><h2>最近订单</h2><span>${view.orders.length} 单</span></div>${recent || '<p class="sm-empty">还没有订单。从客户机会报价并开工后，这里会出现订单。</p>'}</section>
    </div>
    <div class="sm-grid">
      <section class="sm-panel"><div class="sm-panel-head"><h2>场地与租约</h2><span>${view.leases.length} 份</span></div>${view.leases.length ? view.leases.map(lease => `<div class="sm-lease"><b>${esc(lease.listingTitle || lease.listingId || '租约')}</b><span>${esc(lease.status || '')}</span></div>`).join('') : '<p class="sm-empty">尚未签约场地。</p>'}</section>
      <section class="sm-panel"><div class="sm-panel-head"><h2>经营事件</h2><span>${view.eventSeq ? '#' + view.eventSeq : '暂无'}</span></div>${view.events.length ? view.events.slice(-6).reverse().map(event => `<div class="sm-row"><b>${esc(event.summary || event.kind)}</b><span>#${event.seq} · ${esc(EVENT_SOURCE_LABELS[event.source] || event.source)}</span></div>`).join('') : '<p class="sm-empty">还没有经营事件。提交任何动作后，会按发生顺序记录在这里。</p>'}</section>
    </div>
    <div class="sm-grid">
      <section class="sm-panel sm-note"><h2>这条链路怎么走</h2><p>所有数值来自服务端 <code>/api/sim/state</code>；报价、开工、交付、验收、收款和推进日都走 <code>/api/sim/action</code>，每次带独立 <code>requestId</code>。</p><p class="sm-empty">当前模式不运行本地 FW 经济循环，也不写入本地存档。</p></section>
      <section class="sm-panel sm-note"><h2>事件流怎么读</h2><p><code>/api/sim/events?since=&lt;seq&gt;</code> 是只读增量接口，不初始化、不结算，可以安全轮询。重放同一 <code>requestId</code> 不会产生第二条事件，被拒绝的动作也不留痕。</p></section>
    </div>`;
  }

  function financeHtml() {
    const f = view.finance;
    const worst = f.worstDay ? '第 ' + f.worstDay.day + ' 天 · ' + money(f.worstDay.cashAfter) : '—';
    return `<div class="sm-grid">
      <section class="sm-panel"><div class="sm-panel-head"><h2>资金科目</h2><span>服务端账本</span></div>
        <div class="sm-ledger">
          <div><span>可用现金</span><b>${money(view.money.cash)}</b></div>
          <div><span>租赁押金</span><b>${money(view.money.deposit)}</b></div>
          <div><span>预付租金</span><b>${money(view.money.prepaidRent)}</b></div>
          <div><span>预付物业</span><b>${money(view.money.prepaidProperty)}</b></div>
        </div>
      </section>
      <section class="sm-panel"><div class="sm-panel-head"><h2>经营季口径</h2><span>${esc(f.rulesVersion || '未启用')}</span></div>
        <div class="sm-ledger">
          <div><span>净头寸</span><b>${money(f.netPosition)}</b></div>
          <div><span>净变化</span><b>${money(f.netChange)}</b></div>
          <div><span>已付固定成本</span><b>${money(f.totalFixedPaid)}</b></div>
          <div><span>工作成本</span><b>${money(f.totalWorkCosts)}</b></div>
          <div><span>审批协调费</span><b>${money(f.totalApprovalFees)}</b></div>
          <div><span>已收款</span><b>${money(f.totalCollected)}</b></div>
          <div><span>未收应收</span><b>${money(f.outstandingReceivable)}</b></div>
          <div><span>最低现金日</span><b>${esc(worst)}</b></div>
        </div>
        ${f.defaultedReceivable ? `<p class="sm-hint">季末核销应收 ${money(f.defaultedReceivable)}，已单独记入坏账证据。</p>` : ''}
      </section>
    </div>
    <section class="sm-panel sm-note"><h2>口径说明</h2><p>本页只展示服务端 <code>season.summary</code> 与账本科目；不把预付租金计入净头寸，不把应收当作可用现金。推进经营日仍使用页首按钮。</p></section>`;
  }

  function premisesHtml() {
    const listingCards = view.listings.length ? view.listings.map(listing => {
      const quote = view.quotes.find(item => item.listingId === listing.id && item.status === 'valid');
      const changed = view.quotes.find(item => item.listingId === listing.id && item.status === 'changed');
      const activeLease = view.leases.find(item => item.listingId === listing.id && ['active', 'awaiting_handover', 'expired', 'arrears'].includes(item.status));
      const action = !listing.available || activeLease
        ? '<span class="sm-status">已占用</span>'
        : quote
          ? `<button class="sm-action" data-sm-accept-quote="${esc(quote.id)}" ${busy ? 'disabled' : ''}>签约 ${money(quote.total)}</button>`
          : `<button class="sm-action ghost" data-sm-quote-listing="${esc(listing.id)}" ${busy ? 'disabled' : ''}>申请正式报价</button>`;
      return `<article class="sm-card">
        <div class="sm-card-head"><h3>${esc(listing.title)}</h3><span>${esc(listing.location)}${listing.area ? ' · ' + listing.area + '㎡' : ''}</span></div>
        <div class="sm-meta"><span>月租 ${money(listing.monthlyRent)}</span><span>押 ${listing.depositMonths} 付 ${listing.prepayMonths}</span><span>物业 ${money(listing.propertyMonthly)}/月</span></div>
        <p>${esc(listing.allowedUses || listing.description)}</p>
        ${quote ? `<p class="sm-brief">正式报价：首期 ${money(quote.total)}（押金 ${money(quote.deposit)} · 预付租金 ${money(quote.prepaidRent)} · 预付物业 ${money(quote.prepaidProperty)}），签约后余额 ${money(quote.cashAfter)}</p>` : ''}
        ${changed ? '<p class="sm-hint">房源条件已变化，请重新询价。</p>' : ''}
        <div class="sm-actions">${action}</div>
      </article>`;
    }).join('') : '<p class="sm-empty">本场景没有公开房源。</p>';
    const quoteCards = view.quotes.length ? view.quotes.map(quote => `<div class="sm-row"><b>${esc(quote.listingTitle)}</b><span>${esc(quote.status)} · 首期 ${money(quote.total)}</span></div>`).join('') : '<p class="sm-empty">还没有正式报价。申请后需要等服务端规则商家回复。</p>';
    const leaseCards = view.leases.length ? view.leases.map(lease => `<div class="sm-lease"><b>${esc(lease.listingTitle)}</b><span>${esc(lease.status)} · 第 ${lease.periodIndex}/${lease.periodsTotal} 期${lease.nextDueAt ? ' · 下次 ' + esc(lease.nextDueAt.slice(0, 10)) : ''}</span></div>`).join('') : '<p class="sm-empty">尚未签约租约。</p>';
    return `<div class="sm-grid">
      <section class="sm-panel"><div class="sm-panel-head"><h2>公开房源与报价</h2><span>${view.listings.length} 处</span></div>${listingCards}</section>
      <div class="side-stack">
        <section class="sm-panel"><div class="sm-panel-head"><h2>我的报价</h2><span>${view.quotes.length} 份</span></div>${quoteCards}</section>
        <section class="sm-panel"><div class="sm-panel-head"><h2>租约</h2><span>${view.leases.length} 份</span></div>${leaseCards}</section>
      </div>
    </div>`;
  }

  function teamHtml() {
    const modeCards = view.modes.length ? view.modes.map(mode => `<article class="sm-card"><div class="sm-card-head"><h3>${esc(mode.label)}</h3><span>能力 ${mode.capability}</span></div><div class="sm-meta"><span>首单成本 ${money(mode.cost)}</span><span>返工 ${money(mode.revisionCost)}</span><span>工作耗时 ${mode.workDays} 天</span></div></article>`).join('') : '<p class="sm-empty">本场景没有可用的客户分工方式。</p>';
    return `<div class="sm-grid">
      <section class="sm-panel"><div class="sm-panel-head"><h2>当前团队状态</h2><span>服务端持久字段</span></div>
        <div class="sm-ledger">
          <div><span>是否已增雇岗位</span><b>${view.team.specialistHired ? '是' : '否'}</b></div>
          <div><span>团队日固定开销</span><b>${money(view.team.dailyOverhead)}</b></div>
          <div><span>可选分工</span><b>${view.modes.length} 种</b></div>
          <div><span>客户订单团队状态</span><b>${view.team.specialistHired ? '持续保留' : '按单选择'}</b></div>
        </div>
        <p class="sm-hint">当前服务端只持久化“是否增雇 + 日开销 + 分工方式”，没有完整人员名册、工位或产能日历；本页不编造这些数据。</p>
      </section>
      <section class="sm-panel"><div class="sm-panel-head"><h2>分工方式</h2><span>来自客户规则</span></div>${modeCards}</section>
    </div>`;
  }

  function companyHtml() {
    const objectiveHtml = view.objectives.length
      ? '<ul class="sm-objectives">' + view.objectives.map(item => '<li>' + esc(item) + '</li>').join('') + '</ul>'
      : '<p class="sm-empty">本场景没有可机读的经营目标。</p>';
    const debrief = view.debrief
      ? `<div class="sm-debrief"><p><b>复盘：</b>${esc(view.debrief.reflection)}</p><p><b>迁移：</b>${esc(view.debrief.transfer)}</p></div>`
      : '';
    return `<div class="sm-grid">
      <section class="sm-panel"><div class="sm-panel-head"><h2>公司身份</h2><span>服务端主体</span></div>
        <form data-sm-form="rename">
          <label>公司名称<input name="name" value="${esc(view.company)}" maxlength="40" required></label>
          <button class="sm-action" type="submit" ${busy ? 'disabled' : ''}>保存名称</button>
        </form>
        <p class="sm-meta">主体编号 ${esc(view.companyId || '—')} · 发布版本 ${esc(view.releaseId || '—')}</p>
        <p class="sm-hint">名称修改走服务端 <code>renameCompany</code>；公司主体、账本和承诺不因改名而变化。</p>
      </section>
      <section class="sm-panel"><div class="sm-panel-head"><h2>经营目标与季末口径</h2><span>${esc(view.outcomeLabel)}</span></div>
        ${objectiveHtml}
        ${debrief}
        <div class="sm-ledger" style="margin-top:10px">
          <div><span>经营季状态</span><b>${esc(view.seasonStatus || '未启用')}</b></div>
          <div><span>当前 / 总天数</span><b>${view.day === null ? '—' : '第 ' + view.day + ' / ' + (view.daysTotal ?? '—') + ' 天'}</b></div>
        </div>
      </section>
    </div>`;
  }

  function inboxHtml() {
    const kindLabels = {reply: '回复', lease: '租约', customer: '客户', notice: '通知'};
    const messages = view.inbox.length ? view.inbox.map(message => `<article class="sm-card">
      <div class="sm-card-head"><h3>${esc(message.title)}</h3><span>${message.read ? '已读' : '未读'}</span></div>
      <p class="sm-meta">${esc(kindLabels[message.kind] || message.kind || '消息')}${message.createdAt ? ' · ' + esc(new Date(message.createdAt).toLocaleString('zh-CN', {hour12: false})) : ''}</p>
      <p>${esc(message.body)}</p>
      <div class="sm-actions">
        ${message.read ? '' : `<button class="sm-action ghost" data-sm-read="${esc(message.id)}" ${busy ? 'disabled' : ''}>标记已读</button>`}
      </div>
    </article>`).join('') : '<p class="sm-empty">信箱为空。租约、客户或规则商家回复会出现在这里。</p>';
    return `<section class="sm-panel"><div class="sm-panel-head"><h2>信箱</h2><span>${view.inboxUnread} 未读 · ${view.inbox.length} 条</span></div>${messages}</section>`;
  }

  function render() {
    if (typeof document === 'undefined') return;
    const panel = document.getElementById('serverMode');
    if (!panel) return;
    if (!view) {
      panel.innerHTML = error
        ? '<div class="sm-shell"><div class="sm-error">' + esc(error) + '</div><p class="sm-empty">请确认已登录，并检查服务端是否可用。</p><button class="sm-action" data-sm-refresh>重试</button></div>'
        : '<div class="sm-shell"><p class="sm-empty">正在读取服务端经营状态…</p></div>';
      return;
    }
    if (!['overview', 'opportunities', 'orders', 'deliveries', 'finance', 'premises', 'team', 'company', 'inbox'].includes(tab)) tab = 'overview';
    const season = view.day === null
      ? '<div><span>经营时钟</span><b>未启用</b></div>'
      : '<div><span>经营日</span><b>第 ' + view.day + ' / ' + (view.daysTotal ?? '—') + ' 天</b></div>';
    const collectable = view.orders.filter(order => order.canCollect).length;
    const advance = view.seasonStatus === 'running'
      ? `<button class="sm-action" data-sm-action="advanceDay" ${busy ? 'disabled' : ''}>推进一日${view.dailyCost ? '（' + money(view.dailyCost) + '）' : ''}</button>`
      : '';
    const tabBody = tab === 'opportunities'
      ? (view.opportunities.length ? view.opportunities.map(item => {
        const activeOrder = view.orders.find(order => order.opportunityId === item.id);
        const quote = view.customerQuotes.find(entry => entry.opportunityId === item.id && entry.status === 'valid');
        const next = activeOrder
          ? '<p class="sm-hint">已开工：' + esc(activeOrder.statusLabel) + '。请到“订单”继续处理。</p>'
          : quote ? customerQuoteCard(quote, item) : quoteForm(item);
        return `<article class="sm-card"><div class="sm-card-head"><h3>${esc(item.title)}</h3><span>${esc(item.client)}</span></div><p>${esc(item.description)}</p><div class="sm-meta"><span>预算 ${money(item.budget)}</span><span>建议报价 ${money(item.suggestedPrice)}</span><span>能力门槛 ${item.requiredCapability}</span></div><p class="sm-brief">${esc(item.deliverableBrief)}</p>${next}</article>`;
      }).join('') : '<p class="sm-empty">本场景没有客户机会。</p>')
      : tab === 'orders'
        ? (view.orders.length ? view.orders.map(orderCard).join('') : '<p class="sm-empty">还没有订单。到客户机会报价并开工后，这里会出现订单与应收。</p>')
        : tab === 'deliveries'
          ? (view.deliveries.length ? view.deliveries.map(deliveryCard).join('') : '<p class="sm-empty">还没有交付版本。订单进入进行中后，可以在这里提交并审阅。</p>')
          : tab === 'finance'
            ? financeHtml()
            : tab === 'premises'
              ? premisesHtml()
              : tab === 'team'
                ? teamHtml()
                : tab === 'company'
                  ? companyHtml()
                  : tab === 'inbox'
                    ? inboxHtml()
                    : overviewHtml();
    panel.innerHTML = `
      <div class="sm-shell">
        <header class="sm-head">
          <div>
            <p class="sm-kicker">服务端经营 · ${esc(view.modelVersion || '模型未声明')} · ${esc(view.releaseId || view.company)}</p>
            <h1>${esc(view.title)}</h1>
            <p class="sm-summary">${esc(view.summary)}</p>
          </div>
          <div class="sm-head-actions">
            <button class="sm-action ghost" data-sm-panel="close">回到办公室</button>
            <button class="sm-action ghost" data-sm-refresh ${busy ? 'disabled' : ''}>刷新</button>
            ${advance}
          </div>
        </header>
        <section class="sm-stats" aria-label="服务端经营概览">
          <div><span>可用现金</span><b>${money(view.cash)}</b></div>
          ${season}
          <div><span>应收</span><b>${money(view.receivable)}</b></div>
          <div><span>可收款订单</span><b>${collectable}</b></div>
          <div><span>启用能力</span><b class="sm-caps">${esc(capText(view.capabilities))}</b></div>
        </section>
        ${error ? `<div class="sm-error">${esc(error)}</div>` : ''}
        <nav class="sm-tabs" aria-label="服务端经营模块">
          ${tabButton('overview', '概览', view.orders.length)}
          ${tabButton('opportunities', '客户机会', view.opportunities.length)}
          ${tabButton('orders', '订单', view.orders.length)}
          ${tabButton('deliveries', '交付', view.deliveries.length)}
          ${tabButton('finance', '财务', '账本')}
          ${tabButton('premises', '场地', view.leases.length)}
          ${tabButton('team', '团队', view.modes.length)}
          ${tabButton('company', '公司', '主体')}
          ${tabButton('inbox', '信箱', view.inboxUnread)}
        </nav>
        <section class="sm-panel sm-tab-body">${tabBody}</section>
        <footer class="sm-foot">更新于 ${esc(new Date(view.updatedAt).toLocaleTimeString('zh-CN', {hour12: false}))} · ${esc(view.company)}</footer>
      </div>`;
  }

  function handleClick(event) {
    const tabTarget = event.target.closest('[data-sm-tab]');
    if (tabTarget) { tab = tabTarget.dataset.smTab; render(); return; }
    const target = event.target.closest('[data-sm-action],[data-sm-refresh],[data-sm-panel],[data-sm-collect],[data-sm-do],[data-sm-quote-listing],[data-sm-start-quote],[data-sm-accept-quote],[data-sm-read]');
    if (!target) return;
    if (target.dataset.smPanel === 'close') {
      document.body.classList.add('server-panel-closed');
      return;
    }
    if (target.dataset.smRefresh !== undefined) { runTask(() => load()); return; }
    if (target.dataset.smRead) { runTask(() => act('read', {inboxId: target.dataset.smRead})); return; }
    if (target.dataset.smStartQuote) {
      runTask(async () => {
        await act('customerStart', {quoteId: target.dataset.smStartQuote});
        tab = 'orders';
      });
      return;
    }
    if (target.dataset.smQuoteListing) {
      runTask(async () => {
        await act('requestQuote', {listingId: target.dataset.smQuoteListing});
        tab = 'premises';
        setTimeout(() => load().catch(reason => { error = reason.message; render(); }), 1800);
      });
      return;
    }
    if (target.dataset.smAcceptQuote) { runTask(() => act('acceptLease', {quoteId: target.dataset.smAcceptQuote})); return; }
    if (target.dataset.smAction === 'advanceDay') { runTask(() => act('advanceDay')); return; }
    if (target.dataset.smCollect) { runTask(() => act('customerCollect', {orderId: target.dataset.smCollect})); return; }
    const action = target.dataset.smDo;
    const orderId = target.dataset.order;
    if (action === 'customerApprove') { runTask(() => act('customerApprove', {orderId})); return; }
    if (action === 'customerRevise') { runTask(() => act('customerRevise', {orderId})); return; }
    if (action === 'customerReview') { runTask(() => act('customerReview', {orderId, deliveryId: target.dataset.delivery})); }
  }

  function handleSubmit(event) {
    const form = event.target.closest('form[data-sm-form]');
    if (!form) return;
    event.preventDefault();
    const kind = form.dataset.smForm;
    const fields = new FormData(form);
    if (kind === 'quote') {
      const opportunityId = form.dataset.opportunity;
      const price = Number(fields.get('price'));
      const mode = String(fields.get('mode') || 'self');
      const prediction = String(fields.get('prediction') || '').trim();
      const reason = String(fields.get('reason') || '').trim();
      if (!Number.isSafeInteger(price) || price < 1) { error = '报价须为正整数。'; render(); return; }
      if (!reason) { error = '请填写决策理由。'; render(); return; }
      if (view.hasPrediction && !prediction) { error = '请填写事前判断。'; render(); return; }
      runTask(async () => {
        const quoted = await act('customerQuote', {opportunityId, price, mode, prediction, reason});
        const quote = quoted.result || {};
        const row = (quoted.state?.customer?.quotes || []).find(item => item.id === quote.id);
        if (row && row.status !== 'valid') throw new Error(quote.message || '报价未被客户接受。');
        // 报价只是成交条件：必须由玩家核对还价、成本和现金后再确认开工。
        tab = 'opportunities';
      });
      return;
    }
    if (kind === 'deliver') {
      const orderId = form.dataset.order;
      const text = String(fields.get('text') || '').trim();
      if (text.length < 20) { error = '交付内容至少需要 20 个字符。'; render(); return; }
      runTask(async () => {
        await act('customerSubmit', {orderId, text});
        tab = 'orders';
      });
      return;
    }
    if (kind === 'rename') {
      const name = String(fields.get('name') || '').trim();
      if (!name || name.length > 40) { error = '公司名称须为 1 至 40 个字符。'; render(); return; }
      runTask(async () => {
        await act('renameCompany', {name});
        tab = 'company';
      });
    }
  }

  function mount() {
    if (typeof document === 'undefined') return;
    let panel = document.getElementById('serverMode');
    if (!panel) {
      panel = document.createElement('div');
      panel.id = 'serverMode';
      document.body.appendChild(panel);
    }
    if (!panel.dataset.wired) {
      panel.dataset.wired = '1';
      panel.addEventListener('click', handleClick);
      panel.addEventListener('submit', handleSubmit);
    }
    let open = document.getElementById('smPanelOpen');
    if (!open) {
      open = document.createElement('button');
      open.id = 'smPanelOpen';
      open.type = 'button';
      open.textContent = '经营面板';
      open.addEventListener('click', () => document.body.classList.remove('server-panel-closed'));
      document.body.appendChild(open);
    }
    render();
  }

  // 服务端模式需要一局本地"渲染骨架"：办公室布局、员工形象、家具位置。
  // 骨架不参与任何结算——现金、订单、经营日一律以服务端为准，本地也不写存档。
  // 没有存档时按当前场景造一个最小局，保证打开就能看到 3D 画面。
  function bootShell() {
    if (typeof S === 'undefined' || S) return false;
    if (typeof newProject !== 'function' || typeof INDUSTRIES === 'undefined' || typeof PRESETS === 'undefined') return false;
    const scene = typeof FW_MODEL !== 'undefined' ? FW_MODEL.scenario() : null;
    const industry = scene && scene.industry && INDUSTRIES[scene.industry] ? scene.industry : 'services';
    // 用现成 preset 的完整配置（country / 税率 / 市场参数齐备），只关掉导师说教。
    const preset = 'student';
    const cfg = {...PRESETS[preset].cfg, mentor: false, arcade: true};
    newProject({
      name: (scene && scene.title) || '我的公司',
      founder: '你',
      pitch: (scene && scene.tagline) || '',
      problem: '',
      customer: '本地客户',
      industry,
      aud: 'b2c',
      price: 0,
      profile: 'player',
    }, cfg, preset);
    return true;
  }

  function start() {
    if (!enabled) return false;
    if (typeof document !== 'undefined') {
      document.body.classList.add('server-mode');
      installGoalsProvider();
      // 3D 场景需要一个本地局做渲染骨架：优先复用存档，没有就造一个最小局。
      try {
        if (typeof S !== 'undefined' && !S && typeof lastGame === 'function' && typeof loadProject === 'function') {
          const shell = lastGame();
          if (shell) loadProject(shell.id);
          else bootShell();
        }
      } catch (reason) {
        console.warn('server mode: 无法建立本地渲染骨架', reason);
      }
      mount();
    }
    load().catch(reason => { error = reason?.message || String(reason); render(); });
    return true;
  }

  return {
    enabled,
    start,
    load,
    act,
    queueSceneSave,
    queueNativeSave,
    nativeSnapshot,
    project,
    render,
    get state() { return state; },
    get view() { return view; },
  };
})();
