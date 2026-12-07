// User-side feature toggles: the bootstrap (browser/fw-features.js) merges the
// deployment config with per-user preferences from localStorage — deployment
// disabled/locked always wins over the user.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const src = readFileSync(new URL('../browser/fw-features.js', import.meta.url), 'utf8');
const KEY = 'founder-tycoon-user-features';

function boot(config = {}, stored = null) {
  const bag = new Map(stored === null ? [] : [[KEY, stored]]);
  const window = { __FW_CONFIG__: config };
  const localStorage = { getItem: k => bag.get(k) ?? null, setItem: (k, v) => bag.set(k, v) };
  const fw = new Function('window', 'localStorage', src + '\n;return window.FW_FEATURES;')(window, localStorage);
  const dump = () => JSON.parse(bag.get(KEY) ?? 'null');
  return { fw, dump };
}

test('无配置全量开放；用户关闭与恢复均持久化', () => {
  const { fw, dump } = boot();
  assert.equal(fw.off('goals'), false);
  assert.equal(fw.moduleOff('pitch'), false);
  assert.equal(fw.set('goals', false), true);
  assert.equal(fw.off('goals'), true);
  assert.deepEqual(dump(), { features: ['goals'], modules: [] });
  assert.equal(fw.set('goals', true), true);
  assert.equal(fw.off('goals'), false);
  assert.equal(fw.setModule('pitch', false), true);
  assert.equal(fw.moduleOff('pitch'), true);
  assert.deepEqual(dump(), { features: [], modules: ['pitch'] });
});

test('部署 disabled 硬关：set 拒绝且不落盘', () => {
  const { fw, dump } = boot({ disabledFeatures: ['mentor'], disabledModules: ['log'] });
  assert.equal(fw.off('mentor'), true);
  assert.equal(fw.set('mentor', true), false);
  assert.equal(fw.moduleOff('log'), true);
  assert.equal(fw.setModule('log', true), false);
  assert.equal(dump(), null);
});

test('部署 locked 强制常开：用户无法关闭', () => {
  const { fw, dump } = boot({ lockedFeatures: ['finance'], lockedModules: ['team'] });
  assert.equal(fw.off('finance'), false);
  assert.equal(fw.set('finance', false), false);
  assert.equal(fw.off('finance'), false);
  assert.equal(fw.moduleOff('team'), false);
  assert.equal(fw.setModule('team', false), false);
  assert.equal(dump(), null);
});

test('用户偏好持久化并在下次启动时合并生效', () => {
  const stored = JSON.stringify({ features: ['scout'], modules: ['market'] });
  const { fw } = boot({}, stored);
  assert.equal(fw.off('scout'), true);
  assert.equal(fw.moduleOff('market'), true);
  assert.equal(fw.off('mentor'), false);
});

test('损坏的 localStorage 视为空偏好', () => {
  const { fw } = boot({}, '{corrupted');
  assert.equal(fw.off('goals'), false);
  assert.equal(fw.moduleOff('pitch'), false);
});
