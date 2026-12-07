// 存档路由：/save（面板 ⇄ 存档仓）。
// 依赖由 mount 注入（存档仓）——本模块不读 env、不碰配置，只管 HTTP 语义。
import {reply, json, parseJson} from './shared.mjs';

export const persistenceRoutes = {
  '/save': {method: ['GET', 'POST'], local: (m) => m === 'POST' ? 'saveWrite' : 'saveRead'},
};

/**
 * @param {object} deps
 * @param {() => Promise<{read(): Promise<{rev,updatedAt,entries}>, patch(input): Promise<object>}>} deps.saveStore
 */
export function mountPersistence(deps) {
  return {
    async saveWrite({response, body}) {
      let store;
      try { store = await deps.saveStore(); }
      catch (error) { return reply(response, 503, 'SAVE_UNAVAILABLE', '存档仓不可用：' + (error?.message || error)); }
      const parsed = parseJson(body);
      if (!parsed.ok) return reply(response, 400, parsed.error, parsed.message);
      const outcome = await store.patch(parsed.value);
      if (!outcome.ok) {
        if (outcome.error === 'STALE') return reply(response, 409, 'STALE', '存档已被别处更新，请以版本 ' + outcome.rev + ' 为基重试。', {rev: outcome.rev});
        return reply(response, 400, outcome.error || 'BAD_REQUEST', outcome.message || '存档写入被拒绝。');
      }
      return json(response, {ok: true, rev: outcome.rev, updatedAt: outcome.updatedAt, duplicate: !!outcome.duplicate});
    },
    async saveRead({response}) {
      let store;
      try { store = await deps.saveStore(); }
      catch (error) { return reply(response, 503, 'SAVE_UNAVAILABLE', '存档仓不可用：' + (error?.message || error)); }
      const doc = await store.read();
      return json(response, {ok: true, rev: doc.rev, updatedAt: doc.updatedAt, entries: doc.entries});
    },
  };
}
