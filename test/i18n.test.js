// 多语言层：词典完整度、品牌清洗、浏览器语言自动识别、社区注册 API。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

// 拆分后机制与词典分文件：测试按入口页顺序拼接（桩 + 五份词典 + 机制），与浏览器装载等价。
const I18N_FILES = ['fw-i18n-dict.js', 'fw-i18n-zh.js', 'fw-i18n-es.js', 'fw-i18n-pt.js', 'fw-i18n-fr.js', 'fw-i18n-de.js', 'fw-i18n.js'];
const src = I18N_FILES.map(f => readFileSync(new URL('../browser/' + f, import.meta.url), 'utf8')).join('\n');

function boot({ navigatorLanguage, savedLang } = {}) {
  const window = { __trMiss: null };
  const document = { documentElement: { lang: '' }, title: '' };
  const navigator = { language: navigatorLanguage ?? 'zh-CN' };
  const ui = savedLang ? { lang: savedLang } : {};
  const g = {};
  const fn = new Function('globalThis', 'window', 'document', 'navigator', 'ui', 'saveUI', 'save', 'S',
    src + `\n;return { get LANG() { return LANG; }, I18N, LANGS, FW_I18N: globalThis.FW_I18N, tr };`);
  const api = fn(g, window, document, navigator, ui, () => { }, () => { }, undefined);
  return { ...api, document };
}

test('词典恢复：五种语言齐全且主力词典规模完整', () => {
  const { I18N } = boot();
  for (const lang of ['zh', 'es', 'pt', 'fr', 'de']) {
    assert.ok(I18N[lang], '缺少词典: ' + lang);
    assert.ok(Object.keys(I18N[lang]).length >= 2000, lang + ' 词条数不足 2000');
  }
});

test('品牌清洗：词典中不残留上游品牌与人名', () => {
  const { I18N } = boot();
  const all = JSON.stringify(I18N);
  assert.ok(!/Founder\x27s Way/.test(all), '残留 Founder\'s Way');
  assert.ok(!/FOUNDER\x27S WAY/.test(all), '残留 FOUNDER\'S WAY');
  for (const dict of Object.values(I18N)) {
    for (const [k, v] of Object.entries(dict)) {
      assert.ok(!/\bDoc\b/.test(k), '词典键残留 Doc: ' + k.slice(0, 40));
      if (typeof v === 'string') assert.ok(!/\bDoc\b/.test(v), '词典值残留 Doc: ' + k.slice(0, 40));
    }
  }
});

test('自动识别：浏览器语言映射到词典，显式设置优先', () => {
  assert.equal(boot({ navigatorLanguage: 'zh-CN' }).LANG, 'zh');
  assert.equal(boot({ navigatorLanguage: 'de-DE' }).LANG, 'de');
  assert.equal(boot({ navigatorLanguage: 'pt-BR' }).LANG, 'pt');
  assert.equal(boot({ navigatorLanguage: 'en-US' }).LANG, 'en');
  assert.equal(boot({ navigatorLanguage: 'ko-KR' }).LANG, 'en', '不支持的语言回落英文');
  assert.equal(boot({ navigatorLanguage: 'de-DE', savedLang: 'zh' }).LANG, 'zh', '手选语言优先于浏览器');
});

test('翻译生效：zh 下 Continue 被翻译', () => {
  const { tr } = boot({ navigatorLanguage: 'zh-CN' });
  assert.notEqual(tr('Continue'), 'Continue');
});

test('FW_I18N.register：社区自定义语言包', () => {
  const { FW_I18N, I18N } = boot();
  assert.equal(FW_I18N.register('ko', { Continue: '계속' }), true);
  assert.equal(I18N.ko.Continue, '계속');
  assert.deepEqual(FW_I18N.langs().sort(), ['de', 'es', 'fr', 'ko', 'pt', 'zh']);
  assert.equal(FW_I18N.register('ko', null), false, '非法输入拒绝');
});
