// 存档仓：把游戏面板的 localStorage 条目落成一个 JSON 文件（插件数据目录下），带版本号与幂等记录。
//
// 【怎么考虑】
// - 沙箱 iframe 没有可靠的持久存储（宿主通常按会话换 origin），存档的权威副本只能在服务端文件里。
// - 乐观并发：每次写入带上读到的版本号 baseRev；对不上就回 STALE 和当前版本，由面板把改动叠上去
//   重写——两个视图同时开着一局时，不会悄悄互相覆盖。
// - 幂等：requestId 记在文件里（保留最近若干个），宿主重发同一次保存不会重复推进版本。
// - 坏档不覆盖：读不出来就另存一份留证，从空白起步并如实报告。
import {mkdir, readFile, rename, stat, writeFile} from 'node:fs/promises';
import path from 'node:path';

export const STORE_VERSION = 1;
export const PROJECTS_KEY = 'founder-tycoon-projects';
export const LAST_PROJECT_KEY = 'founder-tycoon-projects-last';
// 余量留得很足：README 自己写着"大型存档在 localStorage 配额下的表现"尚未验证，这里不替它设更紧的闸。
const MAX_ENTRIES_BYTES = 8 * 1024 * 1024;
const MAX_KEY_LENGTH = 256;
const REMEMBERED_REQUESTS = 64;
const DAY_OF_YEAR = 365;

export function emptyDoc() {
  return {version: STORE_VERSION, rev: 0, updatedAt: 0, entries: {}, applied: {}};
}

export function validDoc(value) {
  return !!(value && typeof value === 'object' && !Array.isArray(value)
    && Number.isInteger(value.rev) && value.rev >= 0 && Number.isFinite(value.updatedAt)
    && value.entries && typeof value.entries === 'object' && !Array.isArray(value.entries));
}

// 面板写什么键都收，只挡两类：适配层自己的保留前缀，以及会改写对象原型的那一个键。
export function validEntryKey(key) {
  return typeof key === 'string' && key.length > 0 && key.length <= MAX_KEY_LENGTH
    && !key.startsWith('__sib_') && key !== '__proto__';
}

function badRequest(message) {
  return {ok: false, error: 'BAD_REQUEST', message};
}

// 与游戏 HUD 同口径的金额写法（¥ + B/M/k），保证简报里的数字和玩家屏幕上看到的一致。
export function yen(amount) {
  if (typeof amount !== 'number' || !Number.isFinite(amount)) return '—';
  const sign = amount < 0 ? '−¥' : '¥';
  const absolute = Math.abs(amount);
  if (absolute >= 1e9) return sign + (absolute / 1e9).toFixed(2) + 'B';
  if (absolute >= 1e6) return sign + (absolute / 1e6).toFixed(2) + 'M';
  if (absolute >= 1e4) return sign + (absolute / 1e4).toFixed(1) + 'k';
  return sign + Math.round(absolute).toLocaleString('en-US');
}

function parseJson(text, backstop) {
  try { const parsed = JSON.parse(text); return parsed ?? backstop; } catch { return backstop; }
}
function pick(source, keys) {
  const out = {};
  if (!source || typeof source !== 'object') return out;
  for (const key of keys) if (source[key] !== undefined) out[key] = source[key];
  return out;
}

// 从存档条目读出"现在玩到哪了"。只做只读汇总，不碰条目本身；任何字段缺失都降级成"未知"，
// 因为旧档、别处导入的档都可能缺字段。
export function describeSave(entries, updatedAt = 0) {
  const projects = parseJson(entries[PROJECTS_KEY], {});
  const table = projects && typeof projects === 'object' && !Array.isArray(projects) ? projects : {};
  const ids = Object.keys(table);
  const lastId = parseJson(entries[LAST_PROJECT_KEY], null);
  const currentId = typeof lastId === 'string' && table[lastId] ? lastId : ids.at(-1) ?? null;
  const project = currentId ? table[currentId] : null;
  const summary = {
    projectCount: ids.length,
    updatedAt,
    current: null,
  };
  if (project && typeof project === 'object') {
    const cfg = project.cfg && typeof project.cfg === 'object' ? project.cfg : {};
    const staff = Array.isArray(project.staff) ? project.staff : null;
    summary.current = {
      ...pick(project, ['name', 'industry', 'preset', 'day', 'cash', 'customers', 'price', 'quality', 'won', 'over', 'best']),
      country: cfg.country,
      staffCount: staff ? staff.length : null,
      // 游戏里的月度经常性收入就是客户数 × 定价（fw-economy.js: const mrr = () => S.customers * S.price）。
      mrr: Number.isFinite(project.customers) && Number.isFinite(project.price) ? project.customers * project.price : null,
    };
  }
  return {...summary, text: describeSaveText(summary)};
}

function describeSaveText(summary) {
  if (!summary.projectCount) return '还没有存档：一局都没开过。调用 open_game 让用户从标题页开一局。';
  const lines = ['《活过第一年》存档概览：共 ' + summary.projectCount + ' 个项目。'];
  const current = summary.current;
  if (!current) {
    lines.push('最近玩的项目读不出来（存档可能来自别的版本）。');
    return lines.join('\n');
  }
  const state = current.won ? '已获胜（估值达到目标）' : current.over ? '已破产离场' : '经营中';
  lines.push('最近的项目「' + (current.name ?? '未命名') + '」：第 ' + (current.day ?? '?') + '/' + DAY_OF_YEAR + ' 天，'
    + '现金 ' + yen(current.cash) + '，客户 ' + (current.customers ?? '?') + '，月度经常性收入 ' + yen(current.mrr)
    + '，团队 ' + (current.staffCount ?? '?') + ' 人；状态：' + state + '。');
  const extras = [];
  if (current.industry) extras.push('行业 ' + current.industry);
  if (current.preset) extras.push('预设 ' + current.preset);
  if (current.country) extras.push('地区 ' + current.country);
  if (Number.isFinite(current.best) && current.best > 0) extras.push('历史最高估值 ' + yen(current.best));
  if (extras.length) lines.push(extras.join(' · ') + '。');
  return lines.join('\n');
}

export async function openStore({filePath, now = () => Date.now(), log = () => {}}) {
  await mkdir(path.dirname(filePath), {recursive: true});
  let doc = emptyDoc();
  let sig = null;   // 上次读进内存时的文件签名（mtimeMs+size）。变了就重读：两个 stdio 进程只共享这个文件。

  async function currentSig() {
    try { const s = await stat(filePath); return {mtimeMs: s.mtimeMs, size: s.size}; } catch { return null; }
  }

  // 签名复核：读前读后签名一致才把内容钉上签名。否则（读的窗口里文件又变了）重读——
  // 绝不把别人的新签名钉在自己的旧内容上，那会让之后的 load 全部误判「没变」、CAS 对着陈旧档判定。
  async function load() {
    for (let attempt = 0; attempt < 4; attempt++) {
      const before = await currentSig();
      if (before === null && sig === null) return;   // 文件缺席且内存也是空白起步：无事可做
      if (before !== null && sig !== null && before.mtimeMs === sig.mtimeMs && before.size === sig.size) return;
      let parsed;
      try {
        parsed = JSON.parse(await readFile(filePath, 'utf8'));
        if (!validDoc(parsed)) throw new Error('不是认得的存档格式');
      } catch (error) {
        if (error.code === 'ENOENT') { doc = emptyDoc(); sig = null; return; }
        log('存档文件读不出来，另存备份后从空白开始：' + error.message);
        // 留证优先于整理：备份失败就原样留着，下一次启动还会再报一次。
        await rename(filePath, filePath + '.corrupt-' + now()).catch(() => {});
        doc = emptyDoc();
        sig = null;
        return;
      }
      const after = await currentSig();
      if (after !== null && before !== null && after.mtimeMs === before.mtimeMs && after.size === before.size) {
        doc = parsed;
        sig = after;
        return;
      }
      // 窗口内有并发写入：再来一轮
    }
    sig = null;   // 放弃钉签名：宁可下次多读一遍，不可冒充
  }

  // 落盘后不钉自己的签名（sig=null 强制下次 load 重读一遍）：存档是「丢了才致命」的面，
  // 多一次小文件读取换来「本进程内存永远以磁盘为准」。其他写入方用较松的写后复核。
  async function persist() {
    const temp = filePath + '.tmp';
    await writeFile(temp, JSON.stringify(doc));
    await rename(temp, filePath);
    sig = null;
  }

  async function read() {
    await load();
    return doc;
  }

  // 幂等记录只保留最近 REMEMBERED_REQUESTS 个：按写入先后挤出旧的。
  function remember(applied, requestId, rev) {
    const next = {...applied, [requestId]: rev};
    const keys = Object.keys(next);
    for (const stale of keys.slice(0, Math.max(0, keys.length - REMEMBERED_REQUESTS))) delete next[stale];
    return next;
  }

  // 参数先验（纯形状，不碰状态），然后带写后复核的 CAS：落盘后强制重读，
  // rev 与自己写入的一致才算稳；被并发写覆盖就基于最新档重算（entries 补丁可重放），最多 5 轮。
  async function patch(input) {
    const requestId = input?.requestId;
    const baseRev = input?.baseRev;
    const entries = input?.entries;
    if (typeof requestId !== 'string' || requestId.length === 0 || requestId.length > 128) return badRequest('缺少 requestId');
    if (!Number.isInteger(baseRev) || baseRev < 0) return badRequest('baseRev 必须是非负整数');
    if (!entries || typeof entries !== 'object' || Array.isArray(entries)) return badRequest('entries 必须是键值对象');
    for (const [key, value] of Object.entries(entries)) {
      if (!validEntryKey(key)) return badRequest('不接受的存档键：' + key.slice(0, 40));
      if (value !== null && typeof value !== 'string') return badRequest('存档值必须是字符串或 null');
    }
    let last = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      await load();
      if (Object.prototype.hasOwnProperty.call(doc.applied, requestId)) {
        return {ok: true, rev: doc.applied[requestId], updatedAt: doc.updatedAt, duplicate: true};
      }
      if (baseRev !== doc.rev) return {ok: false, error: 'STALE', rev: doc.rev};
      const next = {...doc.entries};
      for (const [key, value] of Object.entries(entries)) {
        if (value === null) delete next[key];
        else next[key] = value;
      }
      if (Buffer.byteLength(JSON.stringify(next)) > MAX_ENTRIES_BYTES) {
        return {ok: false, error: 'TOO_LARGE', message: '存档超过 ' + MAX_ENTRIES_BYTES + ' 字节上限'};
      }
      const appliedRev = doc.rev + 1;
      const appliedAt = now();
      doc = {...doc, rev: appliedRev, updatedAt: appliedAt, entries: next, applied: remember(doc.applied, requestId, appliedRev)};
      await persist();
      await load();   // sig=null → 强制重读刚落盘的文件；读到自己的 rev 才算稳
      if (doc.rev === appliedRev) return {ok: true, rev: appliedRev, updatedAt: doc.updatedAt};
      last = {ok: false, error: 'STALE', rev: doc.rev};
    }
    return last;
  }

  // 面板读的就是文档本体；幂等记录是实现细节，不外发。
  async function snapshot() {
    const current = await read();
    return {version: current.version, rev: current.rev, updatedAt: current.updatedAt, entries: current.entries};
  }

  return {filePath, read, snapshot, patch};
}
