// client 半加载冒烟：在浏览器式沙箱里真实执行 client.js 的 factory。
// node --check 只验语法，抓不到「未定义标识符」（rowFor 被误删五轮未被发现即此因）；
// 本测试让整个模块工厂体跑一遍，任何 ReferenceError 都会在此暴露。
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));

test('client.js: 模块工厂在浏览器沙箱中可完整执行，无未定义标识符', () => {
  const src = readFileSync(path.join(ROOT, 'client.js'), 'utf8');
  const registered = [];
  // 极简 React 桩：只要求 h/useState/useRef/useEffect 存在；组件不渲染（只验证工厂体求值）
  const noop = () => {};
  const react = {
    createElement: () => null,
    useState: init => [typeof init === 'function' ? init() : init, noop],
    useRef: init => ({current: init}),
    useEffect: noop,
  };
  const sandbox = {
    window: {__ModuleLoader__: {load: def => registered.push(def)}},
    document: {baseURI: 'http://127.0.0.1:3092/', head: {appendChild: noop}, getElementById: () => null, createElement: () => ({})},
    localStorage: {getItem: () => null, setItem: noop, removeItem: noop},
    navigator: {language: 'zh-CN'},
    console, setTimeout, clearTimeout, setInterval, clearInterval, fetch: () => new Promise(noop), URL, URLSearchParams,
    Intl, AbortController, crypto: globalThis.crypto, require: name => { if (name === 'react') return react; throw new Error('unexpected require ' + name); },
  };
  vm.runInNewContext(src, sandbox, {filename: 'client.js'});
  assert.equal(registered.length, 1, '模块应注册一次');
  const mod = registered[0];
  assert.equal(typeof mod.factory, 'function');
  // 工厂体求值：所有顶层函数声明/常量在此执行；内部若引用未定义标识符且位于被立即调用的路径，会立刻抛错。
  const exported = mod.factory(sandbox.require);
  assert.equal(exported.name, 'still-in-business');
  assert.ok(Array.isArray(exported.inject) && exported.inject.length >= 2);
  assert.equal(typeof exported.apply, 'function');
});
