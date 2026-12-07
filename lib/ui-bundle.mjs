// 单文件内联打包：把 browser/ 的入口页（1 个样式表 + 一组 defer 脚本，全部相对路径）
// 收成一份自包含 HTML——MCP Apps 的 UI 资源就是这个形态。
//
// 【怎么考虑】
// - UI 资源是一段 HTML 字符串，由宿主装进异源沙箱 iframe；默认 CSP 禁止一切外部资源，
//   相对路径在这里无处可解，所以样式与脚本必须内联。
// - 游戏脚本不直接内联成可执行 <script>，而是放进惰性块（type 为非 JS 的 script 元素），
//   由宿主侧在存档就绪后按原顺序注入执行——游戏的 store.get 是
//   同步读，必须先灌好存档再启动，否则标题页会拿空存档起跑。
// - browser/ 一行不改：这里只做文本变换。DSH 的 /fw 静态分发与这份内联包，是同一份
//   前端的两种分发方式。
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import path from 'node:path';

// 惰性块类型：浏览器不执行，只当文本容器；宿主脚本按文档顺序取出并注入。
export const INERT_SCRIPT_TYPE = 'application/x-sib-script';
// 第一个脚本永远是特性开关引导（与 index.js 的分发一致）：部署配置行前置在它前面。
export const FEATURE_BOOTSTRAP = 'fw-features.js';

// 沙箱内联包的 CSP。比 browser/fw.html 的同源策略更紧：包内没有任何同源资源可取，连接一律禁止。
// 唯一放宽是脚本改走 'unsafe-inline'（全部内联，且宿主脚本注入的也是内联块）——这正是 MCP Apps
// 规范给宿主的默认策略（script-src 'self' 'unsafe-inline'），跨宿主最不容易被各自的注入逻辑打断。
export const SANDBOX_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline'",
  "style-src 'unsafe-inline'",
  "font-src data:",
  "img-src data: blob:",
  "media-src data: blob:",
  "connect-src 'none'",
  "worker-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

const STYLE_TAG = /<link\s+rel="stylesheet"\s+href="([^"]+)">/g;
const SCRIPT_TAG = /<script\s+defer\s+src="([^"]+)"><\/script>/g;
const CSP_TAG = /<meta\s+http-equiv="Content-Security-Policy"\s+content="[^"]*">/;

// 入口页引用的资产（文档顺序）。样式表在前、脚本在后，各自保持页面里的顺序。
export function listEntryRefs(template) {
  return {
    styles: [...template.matchAll(STYLE_TAG)].map(match => match[1]),
    scripts: [...template.matchAll(SCRIPT_TAG)].map(match => match[1]),
  };
}

// 与 index.js 的静态白名单同一口径：只认精确文件名，任何带路径或分隔符的引用都不收。
function assertBareFileName(name) {
  if (!/^[\w.-]+$/.test(name) || name.startsWith('.')) {
    throw new Error('入口页引用必须是纯文件名（内联包不接受路径）：' + name);
  }
}

// script 元素的内容是原始文本：遇到 </script> 会被截断，遇到 <!-- 可能让解析器进入双重转义状态。
// JS 里把 </script 写成 <\/script 在字符串、模板、正则、注释里语义都不变；<!-- 没有等价的
// 安全改写，直接拒绝——宁可打包失败，不交付一个被静默截断的包。
function inlineJs(code, label) {
  if (/<!--/.test(code)) throw new Error(label + '：含有 <!--，无法安全内联到 <script>');
  return code.replace(/<\/script/gi, '<\\/script');
}

function inlineCss(code, label) {
  if (/<\/(script|style)/i.test(code) || /<!--/.test(code)) {
    throw new Error(label + '：含有 </script、</style 或 <!--，无法安全内联到 <style>');
  }
  return code;
}

export async function buildUiHtml({frontDir, config = {}, ui = {}, hostScript = '', version = ''}) {
  let template = await readFile(path.join(frontDir, 'fw.html'), 'utf8');
  // 词典按需拆分后，入口页只引用 fw-i18n-dict.js 桩。内联包没有按 cookie 挑档的通道
  // （沙箱里没有同源请求），与单文件形态保持同效：五份词典全部内联进桩的位置。
  const DICT_STUB = '<script defer src="fw-i18n-dict.js"></script>';
  if (template.includes(DICT_STUB)) {
    template = template.replace(DICT_STUB,
      ['zh', 'es', 'pt', 'fr', 'de'].map(l => `<script defer src="fw-i18n-${l}.js"></script>`).join('\n')
      + '\n' + DICT_STUB);
  }
  const refs = listEntryRefs(template);
  const assets = new Map();
  for (const name of new Set([...refs.styles, ...refs.scripts])) {
    assertBareFileName(name);
    assets.set(name, await readFile(path.join(frontDir, name), 'utf8'));
  }
  return assembleUiHtml({template, assets, config, ui, hostScript, version});
}

export function assembleUiHtml({template, assets, config = {}, ui = {}, hostScript = '', version = ''}) {
  const refs = listEntryRefs(template);
  if (refs.scripts[0] !== FEATURE_BOOTSTRAP) {
    throw new Error('入口页第一个脚本必须是 ' + FEATURE_BOOTSTRAP + '（先于所有消费方加载）');
  }
  const take = name => {
    if (!assets.has(name)) throw new Error('缺少入口页引用的资产：' + name);
    return assets.get(name);
  };

  let html = template.replace(STYLE_TAG, (tag, name) =>
    `<style data-sib-src="${name}">\n${inlineCss(take(name), name)}\n</style>`);
  // 构建指纹：内容（含宿主脚本）任何变化都会换号。面板执行器用它与服务端互认——
  // 同盘多面板并存时，旧构建的面板会自动退役，不再抢领动作、回执降级。
  const buildId = createHash('sha256')
    .update(hostScript + '\n\u0000\n' + refs.scripts.map(name => name + ':' + assets.get(name)).join('\n'))
    .digest('hex').slice(0, 12);
  html = html.replace(SCRIPT_TAG, (tag, name) => {
    // 部署配置行前置到特性开关引导脚本：与 index.js 生成 fw-features.js 的做法逐字一致。
    // 文案覆盖跟在开关行之后（同一条引导资产、同一个读取点），不另起第二份产物。
    const prelude = name === FEATURE_BOOTSTRAP
      ? 'window.__FW_CONFIG__=' + JSON.stringify(config) + ';\n'
        + 'window.__FW_UI__=' + JSON.stringify(ui) + ';\n'
        + 'window.__SIB_BUILD__=' + JSON.stringify(buildId) + ';\n'
      : '';
    return `<script type="${INERT_SCRIPT_TYPE}" data-sib-src="${name}">\n${inlineJs(prelude + take(name), name)}\n</script>`;
  });

  if (!CSP_TAG.test(html)) throw new Error('入口页缺少 Content-Security-Policy meta，无法替换为沙箱策略');
  html = html.replace(CSP_TAG, () => `<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}">`);
  // 版本号供宿主脚本在 ui/initialize 里上报 appInfo，排障时能对上是哪一份包。
  html = html.replace(/<meta charset="utf-8">/, () =>
    `<meta charset="utf-8">\n<meta name="still-in-business-version" content="${version}">`);
  if (!/<\/body>/.test(html)) throw new Error('入口页缺少 </body>，宿主脚本无处安放');
  html = html.replace(/<\/body>/, () => `<script>\n${inlineJs(hostScript, 'hostScript')}\n</script>\n</body>`);

  // 替换完链接与脚本标签后，骨架里不应再有任何 src/href 引用——漏掉一个就是沙箱里的 404。
  const skeleton = template.replace(STYLE_TAG, '').replace(SCRIPT_TAG, '');
  if (/\s(?:src|href)="/.test(skeleton)) throw new Error('入口页存在未内联的 src/href 引用');

  return {
    html,
    sha256: createHash('sha256').update(html).digest('hex'),
    buildId,
    bytes: Buffer.byteLength(html),
    styles: refs.styles,
    scripts: refs.scripts,
  };
}
