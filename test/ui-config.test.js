// 部署方文案覆盖（ui 段）：解析、失败分级、以及"钩子与白名单不漂移"的一致性守卫。
// 业务后果导向命名：坏配置不该让界面文案整份消失，也不该把开关一起带走。
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { apply } from '../index.js';
import { COPY_KEYS, MAX_COPY_LENGTH, resolveUiConfig } from '../lib/ui-config.mjs';
import { loadDeployment } from '../lib/deployment.mjs';

const root = new URL('..', import.meta.url);

test('默认零配置：前端文字原样显示，没有覆盖也没有告警', () => {
  const none = resolveUiConfig({});
  assert.deepEqual(none.config, { copy: {}, hide: [] });
  assert.deepEqual(none.warnings, []);
});

test('写错一条文案不会连累其它条目：非法键、非字符串、超长值逐条丢弃并各自报警', () => {
  const mixed = resolveUiConfig({
    STILL_IN_BUSINESS_UI: JSON.stringify({
      copy: {
        'title.tag': '活过第一年：一家公司的 365 天',
        'no.such.key': 'x',
        'title.line1': 42,
        'title.line2': 'x'.repeat(MAX_COPY_LENGTH + 1),
        cash: '现金余额',
      },
    }),
  });
  assert.deepEqual(mixed.config.copy, { 'title.tag': '活过第一年：一家公司的 365 天', cash: '现金余额' });
  assert.deepEqual(mixed.config.hide, []);
  assert.deepEqual(mixed.warnings, ['UI_UNKNOWN_KEY:no.such.key', 'UI_BAD_VALUE:title.line1', 'UI_BAD_VALUE:title.line2']);
  // 这条守卫的实际后果：管理员写坏两行品牌字，副标题与现金标签照样生效，标题页不会半截空白。
});

test('整份文案配置损坏时退回默认文案，不把设定生效一半', () => {
  for (const bad of ['not-json', '[]', 'null', '"text"']) {
    const result = resolveUiConfig({ STILL_IN_BUSINESS_UI: bad });
    assert.deepEqual(result.config, { copy: {}, hide: [] });
    assert.ok(result.warnings.length > 0, '损坏的配置必须留一条可查的告警：' + bad);
  }
  const badSection = resolveUiConfig({ STILL_IN_BUSINESS_UI: JSON.stringify({ copy: 'title.tag=x', other: {} }) });
  assert.deepEqual(badSection.config, { copy: {}, hide: [] });
  assert.deepEqual(badSection.warnings, ['UI_UNKNOWN_SECTION:other', 'UI_BAD_COPY']);
});

test('deployment.json 的 ui 段与 features 段各走一条来源，进程 env 永远优先', () => {
  const dir = mkdtempSync(path.join(tmpdir(), 'sib-ui-deploy-'));
  const file = path.join(dir, 'deployment.json');
  writeFileSync(file, JSON.stringify({
    features: { disabledModules: ['log'] },
    ui: { copy: { 'title.tag': '校内部署' } },
  }), 'utf8');
  const loaded = loadDeployment({}, { root: dir, read: (target) => readFileSync(target, 'utf8') });
  assert.equal(loaded.error, undefined);
  assert.equal(loaded.env.STILL_IN_BUSINESS_CONFIG, '{"disabledModules":["log"]}');
  assert.equal(loaded.env.STILL_IN_BUSINESS_UI, '{"copy":{"title.tag":"校内部署"}}');
  // 两者互不覆盖：改动文案不会把开关配置顶掉，反之亦然。
  assert.deepEqual(resolveUiConfig(loaded.env).config.copy, { 'title.tag': '校内部署' });

  const overridden = loadDeployment({ STILL_IN_BUSINESS_UI: '{"copy":{"cash":"余额"}}' }, {
    root: dir,
    read: (target) => readFileSync(target, 'utf8'),
  });
  assert.equal(overridden.env.STILL_IN_BUSINESS_UI, '{"copy":{"cash":"余额"}}', 'env 覆盖 deployment.json');
});

test('页面上每个文案钩子都在白名单里，白名单里每个钩子页面上都有——两边不会漂移', () => {
  const page = readFileSync(new URL('browser/fw.html', root), 'utf8');
  const model = readFileSync(new URL('browser/fw-operating-model.js', root), 'utf8');
  const consumers = ['fw-hud-menus.js', 'fw-adapter.js']
    .map((name) => readFileSync(new URL('browser/' + name, root), 'utf8')).join('\n');
  const hooks = new Set([...page.matchAll(/data-fw-label="([^"]+)"/g)].map((match) => match[1]));
  // 三类键不走静态 data-* 钩子：副标题与文档标题在 applyLabels 里赋值，win.* 按 'win.' + key 动态取键。
  const specials = new Set(['title.tag', 'document.title']);
  const expected = COPY_KEYS.filter((key) => !specials.has(key) && !key.startsWith('win.'));
  assert.deepEqual([...hooks].sort(), [...expected].sort(), '白名单与页面钩子必须一一对应');
  for (const special of specials) {
    assert.ok(model.includes(`'${special}'`), '特例键必须在 applyLabels 里真的被消费：' + special);
  }
  const dynamic = COPY_KEYS.filter((key) => key.startsWith('win.'));
  assert.ok(dynamic.length > 0, '窗口标题键不得从白名单消失');
  assert.ok(consumers.includes("label('win.' +"), 'win.* 键必须仍由 FW_MODEL.label 动态消费');
});

test('引导资产把文案覆盖放在开关行之后：既有读取顺序不变，开关仍然第一行', async (t) => {  const routes = [];
  const server = createServer((request, response) => {
    const target = routes.find(item => request.url === item.path || request.url.startsWith(item.path + '/')) ?? routes[0];
    return target.handler(request, response);
  });
  const ready = once(server, 'listening');
  server.listen(0, '127.0.0.1');
  await ready;
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}`;

  const prior = process.env.STILL_IN_BUSINESS_UI;
  process.env.STILL_IN_BUSINESS_UI = '{"copy":{"title.tag":"部署版"}}';
  try {
    apply({
      connection: { requestRejection() {} },
      effect(register) { register(); },
      webServer: { register(value) { routes.push(value); } },
    });
  } finally {
    if (prior === undefined) delete process.env.STILL_IN_BUSINESS_UI;
    else process.env.STILL_IN_BUSINESS_UI = prior;
  }

  const text = await (await fetch(base + '/fw/fw-features.js')).text();
  const lines = text.split('\n');
  assert.match(lines[0], /^window\.__FW_CONFIG__=/, '开关行必须仍在第一行');
  assert.equal(lines[1], 'window.__FW_UI__={"copy":{"title.tag":"部署版"},"hide":[]};');
});

test('内联包与 /fw 用同一条配置行：MCP 应用里的文字覆盖不会掉队', async () => {
  const { buildUiHtml } = await import('../lib/ui-bundle.mjs');
  const { fileURLToPath } = await import('node:url');
  const { html } = await buildUiHtml({
    frontDir: fileURLToPath(new URL('browser', root)),
    config: {},
    ui: { copy: { 'title.tag': '部署版' } },
  });
  assert.ok(html.includes('window.__FW_UI__={"copy":{"title.tag":"部署版"}};'), '内联包必须带上同一份文案覆盖');
  const configAt = html.indexOf('window.__FW_CONFIG__=');
  const uiAt = html.indexOf('window.__FW_UI__=');
  assert.ok(configAt !== -1 && uiAt > configAt, '文案行仍排在开关行之后');
});

test('隐藏一项统计条不会让其余项消失，也不会让刷新链路抛错', () => {
  const hidden = resolveUiConfig({ STILL_IN_BUSINESS_UI: JSON.stringify({ hide: ['cash', 'cash', 'nope', 7] }) });
  assert.deepEqual(hidden.config.hide, ['cash'], '重复与未知 id 不进入结果');
  assert.deepEqual(hidden.warnings, ['UI_UNKNOWN_HIDE:nope', 'UI_UNKNOWN_HIDE:7']);
  // 后果：部署方只想收掉现金一栏，估值与天数照常显示，未知项被忽略而不是整份失效。
  const bad = resolveUiConfig({ STILL_IN_BUSINESS_UI: JSON.stringify({ hide: 'cash' }) });
  assert.deepEqual(bad.config.hide, []);
  assert.deepEqual(bad.warnings, ['UI_BAD_HIDE']);
});

test('可隐藏的统计单元与页面上的 data-v 取值一一对应——不会出现配了但不存在的项', async () => {
  const { HIDE_KEYS } = await import('../lib/ui-config.mjs');
  const page = readFileSync(new URL('browser/fw.html', root), 'utf8');
  const cells = new Set([...page.matchAll(/data-v="([^"]+)"/g)].map((match) => match[1]));
  for (const key of HIDE_KEYS) assert.ok(cells.has(key), '白名单里的统计单元页面上必须存在：' + key);
  // 反向：页面上只开放这 7 项，新增的 HUD 单元默认不可隐藏，必须先登记再放行。
  assert.deepEqual([...cells].filter((key) => key !== 'lnet').sort(), [...HIDE_KEYS].sort());
});
