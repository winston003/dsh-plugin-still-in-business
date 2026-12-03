// MCP 应用服务端（stdio，零依赖）：把随包前端作为 MCP Apps 的 UI 资源交给宿主渲染，存档落插件数据目录。
//
// 【怎么考虑】
// - index.js 在 DSH 里做的两件事——分发随包前端、给面板一个入口——在这里换成标准件：
//   resources/read 交出单文件 UI 资源（lib/ui-bundle.mjs 内联），tools/call open_game 让宿主渲染它。
//   任何实现了 MCP Apps（io.modelcontextprotocol/ui）的宿主都能用，不绑某一家。
// - 手写 JSON-RPC 而不引 SDK：传输只有换行分隔的 stdio，方法只有六个，仓库的口径是零依赖零构建。
// - 模拟留在面板里跑（浏览器内本地引擎），服务端只管三件事：开局、读档、存档。面板发起的每次
//   tools/call 宿主都可能要用户授权，所以存档由面板节流批量写，绝不逐动作往返。
// - 文本降级是硬要求：规范要求带 UI 的工具也必须给出有意义的 content。在不渲染面板的宿主
//   （终端、不支持的 IDE）里，插件就是两个只读文本工具，agent 照样能当幕僚。
import {writeSync} from 'node:fs';
import {readFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadDeployment} from '../lib/deployment.mjs';
import {resolveFrontConfig} from '../lib/front-config.mjs';
import {buildUiHtml} from '../lib/ui-bundle.mjs';
import {describeSave, openStore} from './store.mjs';

export const SERVER_NAME = 'still-in-business';
export const UI_URI = 'ui://still-in-business/app';
export const UI_MIME = 'text/html;profile=mcp-app';
export const STORE_URI = 'fwsave://still-in-business/local-storage';
export const SAVE_TOOL = 'save_local_storage';
// 协商口径：宿主要的版本在表里就原样回，否则回表里最新的一个（MCP initialize 的约定）。
export const PROTOCOL_VERSIONS = Object.freeze(['2026-07-28', '2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']);

// 不声明任何外部域名：包内零外链、零连接（CSP connect-src 'none'）。剪贴板写入是给"复制文案"用的，
// 宿主可能给也可能不给——面板自己有失败提示，不依赖它。
const UI_RESOURCE_META = Object.freeze({
  ui: {prefersBorder: false, permissions: {clipboardWrite: {}}, csp: {}},
});

// 初始化时回给宿主的服务器指令。Codex 的文档提醒过"前 512 个字符要自成一体"，所以先说结论。
const INSTRUCTIONS = '《活过第一年（Still in Business）》是一个在本机运行的经营模拟游戏（一家车库公司的 365 天）。'
  + '用户想玩或继续上一局：调用 open_game，宿主会渲染交互面板。'
  + '想知道玩家经营到哪了：调用 get_status，只读返回存档简报。'
  + '存档由游戏面板自己写入，不要替玩家调用保存工具；简报里没有的数据就说没有，不要臆造。';

const GAME_TITLE = '打开游戏';
const GAME_DESCRIPTION = '打开《活过第一年（Still in Business）》——一家车库公司 365 天的经营模拟：3D 办公室、'
  + '多窗口经营面板，全程在本机运行。用户想玩、想继续上一局、或想亲眼看看一个经营决策的后果时调用；'
  + '宿主会渲染交互面板，返回值附带当前存档概览。Open the Still in Business business-simulation game as an interactive panel.';
const STATUS_DESCRIPTION = '读取《活过第一年》的存档简报（只读）：最近一个项目玩到第几天、现金、客户、月度经常性收入、'
  + '团队人数与经营状态。用户问"我玩到哪了""帮我看看这局经营得怎么样"时调用，可据此陪他复盘。';
const SAVE_DESCRIPTION = '把游戏面板的存档条目写入存档文件（带版本号与幂等键）。仅供游戏面板自己调用，模型不需要也不应调用。';

function result(id, value) { return {jsonrpc: '2.0', id, result: value}; }
function error(id, code, message, data) {
  return {jsonrpc: '2.0', id: id ?? null, error: data === undefined ? {code, message} : {code, message, data}};
}
function toolResult(text, structuredContent, extra = {}) {
  return {content: [{type: 'text', text}], structuredContent, ...extra};
}
function failed(text, payload = {}) {
  return toolResult(text, {ok: false, ...payload}, {isError: true});
}
function negotiate(protocolVersion) {
  return PROTOCOL_VERSIONS.includes(protocolVersion) ? protocolVersion : PROTOCOL_VERSIONS[0];
}
function optionalString(value) { return typeof value === 'string' ? value : undefined; }

export function toolDefinitions() {
  return [
    {
      name: 'open_game',
      title: GAME_TITLE,
      description: GAME_DESCRIPTION,
      inputSchema: {type: 'object', properties: {}, additionalProperties: false},
      annotations: {readOnlyHint: true, openWorldHint: false},
      // 关键标记：宿主见到 _meta.ui.resourceUri 就用这个 UI 资源渲染工具结果（MCP Apps）。
      _meta: {ui: {resourceUri: UI_URI}},
    },
    {
      name: 'get_status',
      title: '查看存档简报',
      description: STATUS_DESCRIPTION,
      inputSchema: {type: 'object', properties: {}, additionalProperties: false},
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    {
      name: SAVE_TOOL,
      title: '写入存档',
      description: SAVE_DESCRIPTION,
      inputSchema: {
        type: 'object',
        properties: {
          requestId: {type: 'string', description: '幂等键：同一次保存重发时用同一个值。'},
          baseRev: {type: 'integer', minimum: 0, description: '面板读到存档时的版本号；与服务端不一致会返回 STALE。'},
          entries: {type: 'object', additionalProperties: {type: ['string', 'null']}, description: '要写入的条目；值为 null 表示删除该键。'},
        },
        required: ['requestId', 'baseRev', 'entries'],
      },
      annotations: {readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false},
      // visibility 只留 "app"：宿主不得把它列给模型，只允许本面板经桥调用。
      _meta: {ui: {resourceUri: UI_URI, visibility: ['app']}},
    },
  ];
}

export function resourceDefinitions() {
  return [
    {uri: UI_URI, name: 'still-in-business', description: '《活过第一年》游戏面板（单文件 HTML，本机运行）', mimeType: UI_MIME, _meta: UI_RESOURCE_META},
    {uri: STORE_URI, name: 'still-in-business-save', description: '游戏面板的存档条目（JSON）', mimeType: 'application/json'},
  ];
}

export function resolvePaths({pluginRoot, dataDir, env = process.env} = {}) {
  // 插件根：WorkBuddy 给 CODEBUDDY_PLUGIN_ROOT，Agent 插件惯例是 PLUGIN_ROOT；直接从仓库运行时按本文件的位置推。
  const root = pluginRoot || env.CODEBUDDY_PLUGIN_ROOT || env.PLUGIN_ROOT
    || path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  // 持久数据目录：WorkBuddy 给 CODEBUDDY_PLUGIN_DATA，Agent 插件惯例是 PLUGIN_DATA；都没有时用用户目录下的专属文件夹。
  const data = dataDir || env.CODEBUDDY_PLUGIN_DATA || env.PLUGIN_DATA || path.join(os.homedir(), '.still-in-business');
  return {root, data};
}

export async function createMcpApp({
  pluginRoot, dataDir, env = process.env, now = () => Date.now(),
  log = message => console.error('[' + SERVER_NAME + '] ' + message),
} = {}) {
  const {root, data} = resolvePaths({pluginRoot, dataDir, env});
  const pkg = await readFile(path.join(root, 'package.json'), 'utf8').then(JSON.parse).catch(() => ({}));
  const version = typeof pkg.version === 'string' ? pkg.version : '0.0.0';
  // 部署配置兜底 + 裁剪：与 DSH 插件同一份 deployment.json / 环境变量、同一套 fail-open 语义，直接烘进内联包。
  const deployment = loadDeployment(env, {root});
  if (deployment.error) log(deployment.error + ': deployment file ignored, falling back to the environment.');
  const frontConfig = resolveFrontConfig(deployment.env);
  if (frontConfig.error) log(frontConfig.error + ': feature configuration ignored, everything stays on.');
  const hostScript = await readFile(path.join(root, 'mcp-app', 'fw-host.js'), 'utf8');
  const bundle = await buildUiHtml({
    frontDir: path.join(root, 'browser'), config: frontConfig.config, hostScript, version,
  });
  const store = await openStore({filePath: path.join(data, 'saves', 'local-storage.json'), now, log});

  async function openGame(withUi) {
    const doc = await store.read();
    const save = describeSave(doc.entries, doc.updatedAt);
    const text = [
      '已请求打开《活过第一年》面板（3D 经营模拟，本机运行）。',
      '当前界面若不渲染交互面板（终端、不支持的 IDE），本工具只返回下面的存档概览：可据此陪用户复盘，或提示他换到能渲染面板的界面。',
      save.text,
    ].join('\n');
    return toolResult(text, {mode: 'local', save}, withUi ? {_meta: {ui: {resourceUri: UI_URI}}} : {});
  }

  const handlers = {
    open_game: () => openGame(true),
    get_status: async () => {
      const doc = await store.read();
      const save = describeSave(doc.entries, doc.updatedAt);
      return toolResult(save.text, {save});
    },
    save_local_storage: async args => {
      const outcome = await store.patch(args);
      if (!outcome.ok) {
        if (outcome.error === 'STALE') return failed('STALE：存档已被别处更新，请以版本 ' + outcome.rev + ' 为基重试。', outcome);
        return failed(outcome.message || outcome.error, outcome);
      }
      return toolResult('已写入存档（版本 ' + outcome.rev + '）。', {ok: true, rev: outcome.rev, updatedAt: outcome.updatedAt});
    },
  };

  async function readResource(uri) {
    if (uri === UI_URI) {
      return {contents: [{uri: UI_URI, mimeType: UI_MIME, text: bundle.html, _meta: UI_RESOURCE_META}]};
    }
    if (uri === STORE_URI) {
      return {contents: [{uri: STORE_URI, mimeType: 'application/json', text: JSON.stringify(await store.snapshot())}]};
    }
    throw Object.assign(new Error('Resource not found: ' + String(uri)), {code: -32602});
  }

  async function callTool(params) {
    const name = optionalString(params?.name);
    const handler = Object.prototype.hasOwnProperty.call(handlers, name) ? handlers[name] : undefined;
    if (!handler) throw Object.assign(new Error('Unknown tool: ' + String(name)), {code: -32602});
    const args = params?.arguments;
    if (args !== undefined && (args === null || typeof args !== 'object' || Array.isArray(args))) {
      throw Object.assign(new Error('arguments 必须是对象'), {code: -32602});
    }
    return handler(args ?? {});
  }

  // 单条消息 → 应答；通知与未知通知返回 undefined（不应答）。
  async function handle(message) {
    const id = message?.id;
    const method = message?.method;
    const isNotification = id === undefined || id === null;
    try {
      switch (method) {
        case 'initialize':
          if (isNotification) return undefined;
          return result(id, {
            protocolVersion: negotiate(message.params?.protocolVersion),
            capabilities: {tools: {listChanged: false}, resources: {subscribe: false, listChanged: false}},
            serverInfo: {name: SERVER_NAME, version},
            instructions: INSTRUCTIONS,
          });
        case 'notifications/initialized':
        case 'initialized':
          return undefined;
        case 'ping':
          return isNotification ? undefined : result(id, {});
        case 'tools/list':
          return isNotification ? undefined : result(id, {tools: toolDefinitions()});
        case 'resources/list':
          return isNotification ? undefined : result(id, {resources: resourceDefinitions()});
        case 'resources/read': {
          if (isNotification) return undefined;
          return result(id, await readResource(message.params?.uri));
        }
        case 'tools/call': {
          if (isNotification) return undefined;
          return result(id, await callTool(message.params));
        }
        default:
          return isNotification ? undefined : error(id, -32601, 'Method not found: ' + String(method));
      }
    } catch (failure) {
      const detail = failure instanceof Error ? failure.message : String(failure);
      log('method ' + String(method) + ' failed: ' + detail);
      return error(id, failure?.code ?? -32603, detail);
    }
  }

  // 一行 = 一条 JSON-RPC 消息（也兼容数组批量）。返回该写的应答行，没应答返回 undefined。
  async function handleLine(line) {
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      return JSON.stringify(error(null, -32700, 'Parse error'));
    }
    const batch = Array.isArray(parsed);
    const responses = [];
    for (const message of batch ? parsed : [parsed]) {
      const response = await handle(message);
      if (response) responses.push(response);
    }
    if (!responses.length) return undefined;
    return JSON.stringify(batch ? responses : responses[0]);
  }

  return {
    name: SERVER_NAME, version, pluginRoot: root, dataDir: data, store,
    bundle: {bytes: bundle.bytes, sha256: bundle.sha256, scripts: bundle.scripts, styles: bundle.styles},
    handle, handleLine,
  };
}

// stdio 入口。写回应答用同步写：stdin 关闭时进程要立刻退出，异步写可能被截断。
export async function startStdio({input = process.stdin, write = text => writeSync(1, text)} = {}) {
  const app = await createMcpApp();
  let buffer = '';
  input.setEncoding('utf8');
  input.on('data', chunk => {
    buffer += chunk;
    let index;
    while ((index = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (!line) continue;
      app.handleLine(line).then(response => { if (response) write(response + '\n'); });
    }
  });
  input.on('end', () => process.exit(0));
  return app;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startStdio().catch(failure => {
    console.error('[' + SERVER_NAME + '] 启动失败：' + (failure instanceof Error ? failure.message : failure));
    process.exit(1);
  });
}
