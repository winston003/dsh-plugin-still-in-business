// 装配清单门禁：fw.html 的 defer 脚本清单是全部前端依赖关系的唯一载体（零模块系统，
// 顺序即依赖图）。此前它只活在 HTML 和人的记忆里——本测试把它钉成显式 manifest：
// ① 任何增删/重排必须显式过闸（改这里的钉死清单并在 commit 里说明顺序依据）；
// ② 清单与 index.js 分发白名单（frontFiles）必须一致——清单里的文件若不在白名单，
//    真机上 404，front-chain-load（直接读盘）却照样绿，属测试够不到的静默断裂。
// 执行语义（链能否跑通）由 front-chain-load.test.js 回归；本文件只管「清单本身被知情地改」。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BROWSER = path.join(ROOT, 'browser');

// 钉死的装配顺序（2026-12-07 自 fw.html 抄录，27 个 defer 脚本，真实顺序）。
// 已知的顺序依据（抽查）：fw-config.js（第 5）必须先于 fw-loop.js（末位）的 restore→boot（FW_SYNC 跨脚本
// const 词法全局，front-chain-load 专验）；fw-adapter.js（FWUI 定义方）先于 fw-hud-menus.js；
// fw-state.js（S/CAT）先于规则与 UI 文件；fw-three.min.js 先于 fw-scene3d.js；fw-i18n-dict.js 先于 fw-i18n.js。
const MANIFEST = [
  'fw-features.js', 'fw-title-slots.js', 'fw-save-port.js', 'fw-three.min.js', 'fw-config.js',
  'fw-operating-model.js', 'fw-grid.js', 'fw-state.js', 'fw-economy.js', 'fw-adapter.js',
  'fw-server-state.js', 'action-names.js', 'fw-sim-world.js', 'fw-citizens.js',
  'fw-windows.js', 'fw-postmortem.js', 'fw-voice.js', 'fw-coroner.js', 'fw-i18n-dict.js',
  'fw-i18n.js', 'fw-hud-menus.js', 'fw-scene3d.js', 'fw-scene-market.js', 'fw-sound.js',
  'fw-content-mentor.js', 'fw-idea-career.js', 'fw-loop.js',
];

test('fw.html defer 清单与钉死 manifest 一致（改装配顺序必须过闸）', () => {
  const html = readFileSync(path.join(BROWSER, 'fw.html'), 'utf8');
  const files = [...html.matchAll(/<script\s+defer\s+src="([^"]+)"><\/script>/g)].map(m => m[1]);
  // 精确相等：多一个、少一个、换一个位置都会失败。失败时先回答「为什么动顺序」，再更新 MANIFEST。
  assert.deepEqual(files, MANIFEST, 'fw.html 装配清单被改动。顺序即依赖图（零模块系统）：'
    + '先确认新顺序满足跨脚本符号依赖（const 词法全局共享，见 front-chain-load.test.js 的说明），'
    + '再同步更新本文件的 MANIFEST 并在提交说明里写明依据。');
  for (const f of MANIFEST) {
    assert.ok(readFileSync(path.join(BROWSER, f), 'utf8').length > 0, '清单文件存在且非空: ' + f);
  }
});

test('fw.html 脚本清单 ⊆ index.js 分发白名单（清单外文件真机 404）', async () => {
  const html = readFileSync(path.join(BROWSER, 'fw.html'), 'utf8');
  const files = [...html.matchAll(/<script\s+defer\s+src="([^"]+)"><\/script>/g)].map(m => m[1]);
  const indexSrc = readFileSync(path.join(ROOT, 'index.js'), 'utf8');
  // frontFiles 白名单定义在 index.js 的 Set([...]) 里；静态抽出来对表（避免为测试 import 整个宿主适配器）。
  const m = indexSrc.match(/const frontFiles = new Set\(\[([\s\S]*?)\]\);/);
  assert.ok(m, 'index.js 应保留 frontFiles 白名单定义');
  const whitelist = new Set([...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]));
  const missing = files.filter(f => !whitelist.has(f));
  assert.deepEqual(missing, [], '清单中不在 frontFiles 白名单的文件（真机会 404，front-chain-load 直读磁盘发现不了）: '
    + missing.join(', '));
});
