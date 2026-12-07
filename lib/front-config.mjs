// 部署裁剪配置（DSH 插件与 MCP 应用共用同一份解析）：社区默认全量（什么都不配）；
// 部署方可通过配置屏蔽部分入口与模块，或把某些入口锁定为常开（用户不可关闭）。
// 配置来源（按序）：STILL_IN_BUSINESS_CONFIG（内联 JSON）→ STILL_IN_BUSINESS_CONFIG_FILE（文件路径）。
// 非法配置一律 fail-open 到全量并打日志——裁剪是运营偏好，不该让部署起不来。
import {readFileSync} from 'node:fs';

export const FRONT_FEATURE_KEYS = Object.freeze(['profile', 'daily', 'ideaLab', 'scout', 'goals', 'mentor']);
export const FRONT_MODULE_KEYS = Object.freeze(['product', 'validate', 'market', 'finance', 'team', 'hire', 'office', 'build', 'pitch', 'log']);
// A fresh object per call: the arrays are shared state otherwise (Object.freeze is shallow).
const emptyFrontConfig = () => ({disabledFeatures: [], disabledModules: [], lockedFeatures: [], lockedModules: []});

export function resolveFrontConfig(env) {
  const empty = emptyFrontConfig;
  let source = null;
  if (typeof env.STILL_IN_BUSINESS_CONFIG === 'string' && env.STILL_IN_BUSINESS_CONFIG.trim() !== '') {
    source = env.STILL_IN_BUSINESS_CONFIG;
  } else if (typeof env.STILL_IN_BUSINESS_CONFIG_FILE === 'string' && env.STILL_IN_BUSINESS_CONFIG_FILE.trim() !== '') {
    try {
      source = readFileSync(env.STILL_IN_BUSINESS_CONFIG_FILE, 'utf8');
    } catch {
      return {config: empty(), error: 'CONFIG_FILE_UNREADABLE'};
    }
  }
  if (source === null) return {config: empty()};
  let parsed;
  try {
    parsed = JSON.parse(source);
  } catch {
    return {config: empty(), error: 'CONFIG_NOT_JSON'};
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {config: empty(), error: 'CONFIG_NOT_OBJECT'};
  for (const key of Object.keys(parsed)) {
    if (key !== 'disabledFeatures' && key !== 'disabledModules' && key !== 'lockedFeatures' && key !== 'lockedModules') {
      return {config: empty(), error: 'CONFIG_UNKNOWN_KEY'};
    }
  }
  const pick = (key, allowed) => {
    const list = parsed?.[key];
    if (list === undefined) return [];
    if (!Array.isArray(list) || list.some(item => typeof item !== 'string' || !allowed.includes(item))) return null;
    return [...list];
  };
  const disabledFeatures = pick('disabledFeatures', FRONT_FEATURE_KEYS);
  const disabledModules = pick('disabledModules', FRONT_MODULE_KEYS);
  const lockedFeatures = pick('lockedFeatures', FRONT_FEATURE_KEYS);
  const lockedModules = pick('lockedModules', FRONT_MODULE_KEYS);
  if (disabledFeatures === null || disabledModules === null || lockedFeatures === null || lockedModules === null) {
    return {config: empty(), error: 'CONFIG_UNKNOWN_KEY'};
  }
  return {config: {disabledFeatures, disabledModules, lockedFeatures, lockedModules}};
}
