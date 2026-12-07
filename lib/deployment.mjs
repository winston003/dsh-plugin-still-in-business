// 部署配置兜底（私有部署产物的注入点）：deployment.json 由部署方在打包 tgz / 构建镜像时
// 写入插件根——用户零配置，装上即指向本部署的远程运行时。公开发行的包不含此文件
// （files 清单允许缺失，仓库与 npm 包里都没有），默认形态即纯单机。
// 优先级：进程 env 永远覆盖 deployment.json——同一份产物换地址不用重打包，编排层 env 即可。
// 坏文件一律 fail-open（忽略部署文件，回落 env/单机）并返回 error 码，由调用方打日志。
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

export const DEPLOYMENT_FILE = 'deployment.json';

// deployment.json 的 service 段 → SIB_* env 的映射。
const SERVICE_KEYS = Object.freeze({
  url: 'SIB_SERVICE_URL',
  token: 'SIB_INSTANCE_TOKEN',
  panelOrigin: 'SIB_PANEL_ORIGIN',
  rentalConfirmUrl: 'SIB_RENTAL_CONFIRM_URL',
});

// 返回展开后的 env 视图（不修改 process.env）。service.* 只填未设置的 env 键；
// features 段在没有更优先的 STILL_IN_BUSINESS_CONFIG(_FILE) 时序列化为 STILL_IN_BUSINESS_CONFIG，
// 校验复用 resolveFrontConfig 的现有规则，这里不做第二套白名单。
export function loadDeployment(env = process.env, {root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), read = readFileSync} = {}) {
  let parsed;
  try {
    parsed = JSON.parse(read(path.join(root, DEPLOYMENT_FILE), 'utf8'));
  } catch (failure) {
    if (failure?.code === 'ENOENT') return {env};
    return {env, error: 'DEPLOYMENT_UNREADABLE'};
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {env, error: 'DEPLOYMENT_NOT_OBJECT'};
  }
  for (const key of Object.keys(parsed)) {
    if (key !== 'service' && key !== 'features' && key !== 'ui') return {env, error: 'DEPLOYMENT_UNKNOWN_KEY'};
  }
  const view = {...env};
  const service = parsed.service;
  if (service !== undefined) {
    if (service === null || typeof service !== 'object' || Array.isArray(service)) {
      return {env, error: 'DEPLOYMENT_NOT_OBJECT'};
    }
    for (const [name, key] of Object.entries(SERVICE_KEYS)) {
      const value = service[name];
      if (value === undefined) continue;
      if (typeof value !== 'string' || view[key] !== undefined) continue;
      view[key] = value;
    }
  }
  const features = parsed.features;
  if (features !== undefined && view.STILL_IN_BUSINESS_CONFIG === undefined && view.STILL_IN_BUSINESS_CONFIG_FILE === undefined) {
    view.STILL_IN_BUSINESS_CONFIG = JSON.stringify(features);
  }
  // ui 段（部署方文案覆盖）单独一条来源，绝不并进 features——两者失败方向相反，见 lib/ui-config.mjs。
  const ui = parsed.ui;
  if (ui !== undefined && view.STILL_IN_BUSINESS_UI === undefined) {
    view.STILL_IN_BUSINESS_UI = JSON.stringify(ui);
  }
  return {env: view};
}
