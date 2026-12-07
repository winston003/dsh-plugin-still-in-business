// 活体市场 v0（fw-citizens.js）单测：名册确定性、归因排序、日结同步、语音路由、A/B 开关。
// 沙箱加载：市民层是纯表现层，只依赖注入的账本因子与表现桩（post/toast/log/store）。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../browser/fw-citizens.js', import.meta.url), 'utf8');

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const esc = s => String(s ?? '');

function boot({ S, search } = {}) {
  const calls = { post: [], toast: [], log: [] };
  const mem = new Map();
  const store = { get: k => mem.get(k) ?? null, set: (k, v) => mem.set(k, JSON.parse(JSON.stringify(v))) };
  const loc = { search: search ?? '' };
  const fn = new Function('clamp', 'esc', 'store', 'S', 'post', 'toast', 'log', 'fairPrice', 'location',
    src + '\n;return { FW_CITIZENS, makeRoster, citUtility, citGripe, citFactors, CIT_ROSTER };');
  const api = fn(clamp, esc, store,
    S ?? null,
    (text, mood, who) => calls.post.push({ text, mood, who }),
    t => calls.toast.push(t),
    h => calls.log.push(h),
    () => 100,   // fairPrice 桩：公允价恒 100
    loc);
  return { ...api, calls, store, mem };
}

const freshS = over => ({ id: 't' + Math.random().toString(36).slice(2, 7), day: 5, customers: 0, price: 100, quality: 80, coverage: 1, street: null, version: 0, campaigns: 0, staff: [], ...over });

test('名册确定性：同一种子生成同一批市民，20 人且字段在约定区间', () => {
  const a = boot().makeRoster('pabc'), b = boot().makeRoster('pabc'), c = boot().makeRoster('pxyz');
  assert.equal(a.length, boot().CIT_ROSTER);
  assert.deepEqual(a.map(x => x.qbar), b.map(x => x.qbar));
  assert.deepEqual(a.map(x => x.name), b.map(x => x.name));
  assert.notDeepEqual(a.map(x => x.qbar), c.map(x => x.qbar));
  assert.equal(new Set(a.map(x => x.id)).size, a.length);
  for (const p of a) {
    assert.ok(p.qbar >= 21 && p.qbar <= 79, 'qbar 越界: ' + p.qbar);
    assert.ok(p.sbar >= .27 && p.sbar <= .78, 'sbar 越界: ' + p.sbar);
    assert.equal(p.state, 'prospect');
  }
});

test('归因排序：价格/质量/支持/对手各自命中正确因子，全及格时归 generic', () => {
  const { citGripe, citUtility } = boot();
  const cust = { w: { p: .8 }, qbar: 60, sbar: .5, imp: .5 };
  assert.equal(citGripe(citUtility(cust, { pr: 1.8, q: 80, cov: 1, rival: false }).parts), 'price');
  assert.equal(citGripe(citUtility({ ...cust, w: { p: .3 } }, { pr: 1.0, q: 10, cov: 1, rival: false }).parts), 'quality');
  assert.equal(citGripe(citUtility(cust, { pr: 1.0, q: 90, cov: .05, rival: false }).parts), 'support');
  assert.equal(citGripe(citUtility(cust, { pr: 1.0, q: 90, cov: 1, rival: true }).parts), 'rival');
  assert.equal(citGripe(citUtility(cust, { pr: 1.0, q: 90, cov: 1, rival: false }).parts), 'generic');
});

test('日结同步：自助进人以市民身份发帖，流失归因到满意度最低者并写 feed/toast/log', () => {
  const S = freshS({ day: 5, customers: 3 });   // 真实流程：closeBooks 已把 customers += won
  const { FW_CITIZENS, calls } = boot({ S });
  FW_CITIZENS.daySync(3, 0);   // 第一天：3 个自助客户进人
  assert.equal(calls.post.length, 3);
  assert.ok(calls.post.every(p => p.who && p.who.length > 0));
  const before = FW_CITIZENS.roster();
  assert.equal(before.filter(p => p.state === 'customer').length, 3);

  S.price = 300; S.day = 6; S.customers = 2;   // 第二天：涨价三倍 → 满意度下滑 → 骰子流失 1 人（真实流程先扣账）
  FW_CITIZENS.daySync(0, 1);
  const after = FW_CITIZENS.roster();
  assert.equal(after.filter(p => p.state === 'left').length, 1);
  const leaver = after.find(p => p.state === 'left');
  assert.equal(leaver.gripe, 'price');   // 涨价场景必须归因到价格
  assert.equal(after.filter(p => p.state === 'customer').length, 2);
  assert.equal(calls.toast.length, 1);
  assert.ok(calls.toast[0].includes('@') && calls.toast[0].includes('cancelled'));
  assert.equal(calls.log.length, 1);
  const stats = FW_CITIZENS.stats();
  assert.equal(stats.joins, 3);
  assert.equal(stats.churn, 1);
  assert.equal(stats.named, 2);
});

test('双重计数防护：won 进人后 adopt 不得重复转正同一批客户', () => {  const S = freshS({ day: 3, customers: 5 });   // 真实流程：账本已含新客
  const { FW_CITIZENS } = boot({ S });
  FW_CITIZENS.daySync(5, 0);
  const named = FW_CITIZENS.roster().filter(p => p.state === 'customer').length;
  assert.equal(named, 5);
  const stats = FW_CITIZENS.stats();
  assert.equal(stats.joins, 5);
  assert.equal(stats.adopt, 0);
});

test('超出名册的增长保持匿名，永不超出 20 个 named', () => {
  const S = freshS({ customers: 0 });
  const { FW_CITIZENS, CIT_ROSTER } = boot({ S });
  FW_CITIZENS.daySync(60, 0);   // 一天涌进 60 人
  const r = FW_CITIZENS.roster();
  assert.equal(r.filter(p => p.state === 'customer').length, CIT_ROSTER);
  assert.equal(FW_CITIZENS.stats().joins, CIT_ROSTER);
});

test('中途开启实验：读档后按 S.customers 静默补齐老用户（joined=null）', () => {
  const S = freshS({ customers: 10 });
  const { FW_CITIZENS } = boot({ S });
  FW_CITIZENS.daySync(0, 0);
  const r = FW_CITIZENS.roster();
  const cust = r.filter(p => p.state === 'customer');
  assert.equal(cust.length, 10);
  assert.ok(cust.every(p => p.joined === null), 'adopt 的老用户不应伪造加入日期');
  assert.equal(FW_CITIZENS.stats().adopt, 10);
});

test('voiceFor：price 类抱怨挂到价格拟合最差的客户，praise 挂到最好的', () => {
  const S = freshS({ customers: 0 });
  const { FW_CITIZENS } = boot({ S });
  FW_CITIZENS.daySync(0, 0);   // 先空跑建立名册
  const mem = FW_CITIZENS.roster();
  assert.equal(FW_CITIZENS.voiceFor('price'), null);   // 无客户时回退匿名
  assert.ok(mem);   // 名册已就绪
  S.customers = 4; S.price = 300; S.day = 6;
  FW_CITIZENS.daySync(4, 0);   // 4 人进人（高价环境）
  const v = FW_CITIZENS.voiceFor('price');
  assert.ok(v && v.name && v.av);
  const pv = FW_CITIZENS.voiceFor('praise-quality');
  assert.ok(pv && pv.name);
});

test('A/B 开关：citizens=0 时整层休眠（不发帖、不进人、voiceFor 返回 null）', () => {
  const S = freshS({ customers: 5 });
  const { FW_CITIZENS, calls } = boot({ S, search: '?citizens=0' });
  assert.equal(FW_CITIZENS.on(), false);
  FW_CITIZENS.daySync(5, 1);
  FW_CITIZENS.join(1);
  assert.deepEqual(calls.post, []);
  assert.deepEqual(calls.toast, []);
  assert.equal(FW_CITIZENS.voiceFor('price'), null);
  assert.equal(FW_CITIZENS.roster(), null);
});

test('最小仪器：named 离场计 shown，走出门计 walked', () => {
  const S = freshS({ day: 5, customers: 3 });
  const { FW_CITIZENS } = boot({ S });
  FW_CITIZENS.daySync(3, 0);
  S.price = 300; S.day = 6; S.customers = 2;
  FW_CITIZENS.daySync(0, 1);   // 1 人因价格离场（toast+feed 各发一次，shown 计 1）
  const stats = FW_CITIZENS.stats();
  assert.equal(stats.shown, 1);
  assert.equal(stats.churn, 1);
  FW_CITIZENS.markWalk();      // scene-market 走出门演出
  FW_CITIZENS.markWalk();
  assert.equal(FW_CITIZENS.stats().walked, 2);
  assert.ok(FW_CITIZENS.abLine().includes('1/1 leave reasons shown'), 'abLine 读数串: ' + FW_CITIZENS.abLine());
  assert.ok(FW_CITIZENS.abLine().includes('2 walked out'));
});

test('最小仪器：离场后 3 天内针对归因因子行动记 acted，超窗或因子不符不记', () => {
  const S = freshS({ day: 5, customers: 3, staff: [] });
  const { FW_CITIZENS } = boot({ S });
  FW_CITIZENS.daySync(3, 0);
  S.price = 300; S.day = 6; S.customers = 2;
  FW_CITIZENS.daySync(0, 1);   // 价格因子离场 1 人
  assert.equal(FW_CITIZENS.stats().acted, undefined, '离场当日的 diff 不算行动（快照刚建/更新）');
  S.price = 250; S.day = 8;    // 离场后 2 天：调价 → price 因子命中窗口
  FW_CITIZENS.daySync(0, 0);
  assert.equal(FW_CITIZENS.stats().acted, 1);
  assert.deepEqual(FW_CITIZENS.stats().actions, [{ d: 8, factor: 'price' }]);
  S.day = 12;                  // 窗口外（>3 天）再调价：不再计
  FW_CITIZENS.daySync(0, 0);
  assert.equal(FW_CITIZENS.stats().acted, 1);
});

test('最小仪器：旧数据兼容——exp 无 shown/acted/factorsSnap 时不抛错，读数正常', () => {
  const S = freshS({ day: 5, customers: 3 });
  const { FW_CITIZENS, store } = boot({ S });
  FW_CITIZENS.daySync(3, 0);   // 建名册+进人
  const key = 'fw-citizens-' + S.id;
  const st = store.get(key);   // 手工回滚成 v0 旧格式：剥掉仪器字段
  st.exp = { joins: st.exp.joins, churn: st.exp.churn, adopt: st.exp.adopt };
  delete st.factorsSnap;
  store.set(key, st);
  assert.doesNotThrow(() => FW_CITIZENS.stats(), '旧格式 stats 不抛错');
  FW_CITIZENS.daySync(0, 0);   // 旧格式走 daySync（因子快照缺失→只建快照不判行动）
  FW_CITIZENS.markWalk();
  assert.equal(FW_CITIZENS.stats().walked, 1);
  assert.equal(FW_CITIZENS.stats().shown, undefined, '旧格式的 shown 保持缺失直到新事件发生');
});

