// 宿主侧真实加载门禁。
// 背景：node --check 遇到语法错误时退出码仍为 0（2026-12-07 实测），不可信；
// index.js 曾因「非 async 函数内 await」「createRequire import 被误删」等在宿主里编译/加载失败，
// 而单测全绿——因为单测没有真正 import 这些文件。本测试对宿主侧每个入口做真实加载。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('宿主侧入口 index.js 可被真实加载（语法 + 顶层标识符）', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'index.js')).href);
  assert.equal(mod.name, 'still-in-business');
  assert.ok(Array.isArray(mod.inject) && mod.inject.includes('webServer'));
  assert.equal(typeof mod.apply, 'function');
});

test('lib/ 下全部宿主侧模块可被真实加载', async () => {
  const dir = path.join(ROOT, 'lib');
  const files = readdirSync(dir).filter(f => f.endsWith('.mjs') || f.endsWith('.js'));
  assert.ok(files.length >= 4, 'lib 文件数异常');
  for (const file of files) {
    await assert.doesNotReject(() => import(pathToFileURL(path.join(dir, file)).href), undefined, '加载失败: lib/' + file);
  }
});

test('index.js 顶层未定义标识符扫描（针对被调用且无定义/无 import 的名字）', async () => {
  const {readFileSync} = await import('node:fs');
  const src = readFileSync(path.join(ROOT, 'index.js'), 'utf8');
  // 去注释 + 去字符串字面量（否则字符串里的 "r.json()" 之类会被误判为调用）
  const noComments = src.split('\n').filter(l => !l.trim().startsWith('//') && !l.trim().startsWith('*') && !l.trim().startsWith('/*')).join('\n');
  let code = noComments.replace(/'(?:\\.|[^'\\])*'/g, "''").replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/`(?:\\.|[^`\\])*`/g, '``');
  // 再剔除正则字面量（如 /^application\/json(?:...)/ 里的 "json(" 会被误判为调用）
  code = code.replace(/\/((?!\/)[^\\\n]|\\.)+\/[gimsuy]*/g, '/RE/');
  const defined = new Set();
  for (const m of code.matchAll(/(?:const|let|var)\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);
  for (const m of code.matchAll(/function\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);
  for (const m of code.matchAll(/import\s*\{([^}]*)\}\s*from/g)) for (const p of m[1].split(',')) { const id = p.trim().split(/\s+as\s+/).pop().trim(); if (id) defined.add(id); }
  for (const m of code.matchAll(/import\s+([A-Za-z_$][\w$]*)\s+from/g)) defined.add(m[1]);
  for (const m of code.matchAll(/export\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/g)) defined.add(m[1]);
  for (const m of code.matchAll(/export\s*\{([^}]*)\}/g)) for (const p of m[1].split(',')) { const id = p.trim().split(/\s+as\s+/).pop().trim(); if (id) defined.add(id); }
  for (const m of code.matchAll(/[,(]\s*([A-Za-z_$][\w$]*)\s*(?:[,)=:])/g)) defined.add(m[1]);
  for (const m of code.matchAll(/\bcatch\s*\(\s*([\w$]+)/g)) defined.add(m[1]);
  for (const m of code.matchAll(/(?:const|let)\s*\{([^}]*)\}/g)) for (const p of m[1].split(',')) { const id = p.trim().split(/[:=]/)[0].trim().replace(/^\.\.\./, ''); if (/^[A-Za-z_$][\w$]*$/.test(id)) defined.add(id); }
  for (const m of code.matchAll(/for\s*\(\s*(?:const|let)\s+(?:\{([^}]*)\}|([A-Za-z_$][\w$]*))/g)) { if (m[2]) defined.add(m[2]); else for (const p of m[1].split(',')) { const id = p.trim().split(/[:=]/)[0].trim(); if (/^[A-Za-z_$][\w$]*$/.test(id)) defined.add(id); } }
  const builtins = new Set(['process','console','Buffer','URL','URLSearchParams','fetch','setTimeout','clearTimeout','setInterval','clearInterval','String','Number','Boolean','Array','Object','JSON','Math','Date','Promise','Error','TypeError','RangeError','Map','Set','WeakSet','WeakMap','Symbol','RegExp','parseInt','parseFloat','isNaN','encodeURIComponent','decodeURIComponent','AbortSignal','AbortController','TextEncoder','TextDecoder','Intl','Function','require','Request','Response','Headers','FormData','if','for','while','switch','catch','return','typeof','await','async','function','import','export','new','delete','void','throw','else','do','try','of','in','with','yield','let','const','var','class','extends','super','this','null','true','false','undefined','NaN','Infinity']);
  const called = new Set();
  for (const m of code.matchAll(/(?<![.\w$"'`])([A-Za-z_$][\w$]*)\s*\(/g)) called.add(m[1]);
  const missing = [...called].filter(id => !defined.has(id) && !builtins.has(id)).sort();
  assert.deepEqual(missing, [], '被调用但未定义/未导入: ' + missing.join(', '));
});

test('inject 必须是字符串数组（本版 cordis 无「可选依赖」写法；对象形式会让插件永久 pending）', async () => {
  const mod = await import(pathToFileURL(path.join(ROOT, 'index.js')).href + '?inject-guard-' + Date.now());
  assert.ok(Array.isArray(mod.inject), 'inject 必须是数组');
  for (const item of mod.inject) assert.equal(typeof item, 'string', 'inject 只能含字符串，发现: ' + JSON.stringify(item));
  // 2026-12-07 实测：inject 含对象时宿主报 pending (waiting for service: [object Object])，插件整体不激活、首页 404
});

test('P1 划边界：领域路由表声明的每个 local 名都必须有 handler（拼错会在 apply 时炸，而非请求时静默 404）', async () => {
  const {persistenceRoutes, mountPersistence} = await import(new URL('../lib/routes/persistence.mjs', import.meta.url).href);
  const handlers = mountPersistence({saveStore: async () => ({}), currentGame: async () => null, traceFor: () => null});
  for (const spec of Object.values(persistenceRoutes)) {
    for (const m of (Array.isArray(spec.method) ? spec.method : [spec.method])) {
      const local = spec.local(m);
      assert.equal(typeof handlers[local], 'function', '路由 ' + local + ' 必须有 handler');
    }
  }
  // 领域模块不得 import 宿主 env/配置：依赖全由 mount 注入（这是它能独立测试的前提）
  const src = readFileSync(new URL('../lib/routes/persistence.mjs', import.meta.url), 'utf8');
  assert.ok(!/process\.env|loadDeployment|readFileSync\(/.test(src), '领域路由模块不得读 env/配置/文件');
});
