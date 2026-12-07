// 货币口径：内部数值一律人民币，非中文语言按固定汇率 6.66 显示美元。
// 守卫三件事：换算系数对全部内部金额常量成立、money() 按语言给符号与量纲、输入侧换算与显示成对。
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../browser/fw-config.js', import.meta.url), 'utf8');

// 只取货币相关的几个纯函数，避免加载整份配置（依赖 S / DOM）。
// 用区间切片而不是单行正则：useUSD 体内含分号，单行匹配会被截断。
const start = src.indexOf('const FX_USD');
const end = src.indexOf('const pct =');
assert.ok(start > 0 && end > start, 'fw-config.js 找不到货币区间（FX_USD … pct）');
const BLOCK = src.slice(start, end);
const FX = BLOCK.match(/const FX_USD = ([\d.]+);/);
assert.ok(FX, 'fw-config.js 缺少 FX_USD');
const RATE = +FX[1];

function boot(lang) {
  const code = BLOCK + `\nconst LANG = ${JSON.stringify(lang)};\nreturn { useUSD, curIn, curOut, curSym, money };`;
  return new Function(code)();
}

test('汇率：6.66 让全部内部金额常量落在整数美元上', () => {
  assert.equal(RATE, 6.66);
  // 胜利线、三档初始资金、里程碑阈值、三轮融资、租金与造价、贷款基数、家具价、grant
  const values = [66600000, 399600, 199800, 99900, 13320, 133200, 13320000,
    333000, 2664000, 19980000, 7992, 23310, 59940, 146520, 366300,
    53280, 199800, 599400, 1998000, 33300, 2331, 7326, 1665, 16650, 666, 6660];
  for (const v of values) {
    const usd = v / RATE;
    assert.ok(Math.abs(usd - Math.round(usd)) < 1e-6, `${v} / ${RATE} = ${usd} 不是整数美元`);
  }
});

test('中文：原样人民币，不换算', () => {
  const m = boot('zh');
  assert.equal(m.useUSD(), false);
  assert.equal(m.curIn(13320), 13320);
  assert.equal(m.curOut(25), 25);
  assert.equal(m.curSym(), '¥');
  assert.equal(m.money(13320), '¥13.3k');
  assert.equal(m.money(66600000), '¥66.60M');
  assert.equal(m.money(-500), '−¥500');
});

test('非中文：换算成美元并用 $ 符号', () => {
  for (const lang of ['en', 'es', 'pt', 'fr', 'de']) {
    const m = boot(lang);
    assert.equal(m.useUSD(), true, lang + ' 应走美元');
    assert.equal(m.curSym(), '$');
    assert.equal(m.money(13320), '$2,000', lang + ' 里程碑应显示 $2k 口径');
    assert.equal(m.money(66600000), '$10.00M');
    assert.equal(m.money(199800), '$30.0k');   // money() 既有规则：≥1e4 用 k
    assert.equal(m.money(-500), '−$75');
  }
});

test('显示与输入成对：curOut(curIn(v)) 往返不丢值', () => {
  const m = boot('en');
  for (const v of [1, 25, 13320, 199800, 66600000]) {
    assert.ok(Math.abs(m.curOut(m.curIn(v)) - v) < 1e-6, `往返失真: ${v}`);
  }
});

test('英文源串里的美元数字与内部值一致（无需改词典）', () => {
  const m = boot('en');
  // 源串 "$2k MRR" / "$30k, no equity given" / "$10M in this game" 对应的内部阈值
  assert.equal(m.money(13320), '$2,000');
  assert.equal(m.money(199800), '$30.0k');
  assert.equal(m.money(66600000), '$10.00M');
});

test('LANG 未定义时回落人民币（配置早于 i18n 加载）', () => {
  const m = new Function(BLOCK + '\nreturn { useUSD, curSym, money };')();
  assert.equal(m.useUSD(), false);
  assert.equal(m.curSym(), '¥');
  assert.equal(m.money(13320), '¥13.3k');
});
