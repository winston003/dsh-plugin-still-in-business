// 路由层共享工具：所有领域路由模块（lib/routes/*.mjs）复用，保证回包形状/围栏一致。
// 2026-12-07 P1 划边界：从 index.js 的 apply() 抽出——此前 558 行的 apply() 混了 12 种路由职责。
import {readFile} from 'node:fs/promises';

export const ROUTE = '/api/still-in-business';
export const BRIDGE_ROUTE = '/agent/tools/call';
export const MAX_BODY_BYTES = 16 * 1024;

export const responseHeaders = {
  'Content-Type': 'application/json; charset=utf-8',
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
};

/** 统一错误回包。extra 可带结构化字段（如 STALE 的 rev）——调用方不得把数字塞进 message 让客户端去抠。 */
export function reply(response, status, code, message, extra) {
  response.writeHead(status, responseHeaders);
  response.end(JSON.stringify({ok: false, error: code, message, ...(extra || {})}));
}

export function json(response, payload, status = 200) {
  response.writeHead(status, responseHeaders);
  response.end(JSON.stringify(payload));
}

/** 读请求体（带上限）。超限返回 null；调用方回 413。 */
export async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** 解析 JSON 体；失败返回 {ok:false,error:'BAD_JSON'} 由调用方 reply。 */
export function parseJson(body) {
  try { return {ok: true, value: JSON.parse(body.toString('utf8'))}; }
  catch { return {ok: false, error: 'BAD_JSON', message: '提交的不是有效的 JSON。'}; }
}

/** 同源围栏（宿主 fence 之外的二次防线：换适配器也不会把跨站提交当成实例动作）。 */
export function sameOrigin(request) {
  try {
    return new URL(request.headers.origin).host === request.headers.host;
  } catch {
    return false;
  }
}

export const readPackageVersion = async (pluginRoot) => {
  try { return JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')).version; }
  catch { return ''; }
};
