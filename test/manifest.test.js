// Manifest guard: the facts marketplaces and `dsh plugin add` rely on —
// the dsh.bundle manifest, the cordis patch, the client module id, the file
// list, and the pinned DSH engine generation — cannot silently drift.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const pkg = JSON.parse(read('package.json'));

test('dsh.bundle manifest 与 cordis.patch.yml 存在且互相一致', () => {
  const patchPath = pkg.dsh?.bundle?.patch;
  assert.ok(patchPath, 'package.json 必须声明 dsh.bundle.patch（这是 dsh plugin add 可安装的依据）');
  const patch = read(patchPath);
  assert.match(patch, /- insert:/, 'cordis.patch.yml 必须提供 insert 段');
  assert.match(patch, new RegExp(`- id: [\\w-]+\\n\\s+name: ${pkg.name}`), 'insert 的 name 必须等于包名');
});

test('宿主侧插件导出名与 cordis insert id 一致，客户端模块 id 与包名一致', async () => {
  const plugin = await import('../index.js');
  const insertId = /- insert:\s*\n\s*- id: ([\w-]+)/.exec(read('cordis.patch.yml'))?.[1];
  assert.equal(insertId, 'still-in-business');
  assert.equal(plugin.name, insertId, 'index.js 的导出名必须等于 insert id');
  assert.ok(plugin.inject.includes('webServer'), '必须声明依赖宿主 webServer');
  assert.ok(plugin.inject.includes('connection'), '必须声明依赖宿主 connection');
  const client = read('client.js');
  assert.match(client, new RegExp(`id: '${pkg.name}'`), 'client.js 的 ModuleLoader id 必须等于包名');
  assert.match(client, /iframe/, '托管壳必须以 iframe 承载 FW 前端');
  assert.match(client, /api\/still-in-business\/panel\/config/, '面板地址必须取自宿主侧配置端点，不得自行拼接');
});

test('files 清单与 engines 声明真实且与代码一致', () => {
  // deployment.json 是部署方烘进私有产物的注入点：允许在 files 清单里，但公开发行（本仓与 npm 包）不得携带——
  // 它不存在时默认形态就是纯单机，这是发行承诺。
  for (const file of pkg.files) {
    if (file === 'deployment.json') {
      assert.ok(!existsSync(fileURLToPath(new URL(file, root))), '公开仓不得包含 deployment.json（默认单机是发行承诺）');
      continue;
    }
    assert.ok(existsSync(fileURLToPath(new URL(file, root))), `files 缺文件：${file}`);
  }
  assert.ok(pkg.files.includes('browser'), 'files 必须包含随包前端目录 browser/');
  assert.equal(pkg.engines?.node, '>=24', '必须声明 Node >= 24');
  // engines.dsh 由宿主 plugin-compatibility 用 semver.satisfies(含 prerelease) 单独裁决：精确钉死会让
  // 其它一切版本（含 0.2.2-rc.x 与 0.2.1 正式版）在安装/启动时被 IncompatiblePlugin 拒装。
  // 下限 = 真机验证过的最低世代；上限排除 0.3.0（下一主世代需重新验证后再放宽）。
  assert.match(pkg.engines?.dsh ?? '', /^>=0\.2\.1-rc\.\d+ <0\.3\.0$/, 'engines.dsh 必须是 semver 范围（>=已验证版本 <0.3.0），不得精确钉死');
});

test('files 清单覆盖入口代码的本地 import（npm pack 不得缺文件）', () => {
  const imports = [...read('index.js').matchAll(/from '(\.[^']+)'/g)].map((match) => match[1]);
  assert.ok(imports.length >= 1, '应能从 index.js 找到本地导入');
  for (const spec of imports) {
    const target = fileURLToPath(new URL(spec, new URL('./index.js', root)));
    assert.ok(existsSync(target), `index.js 导入的本地模块不存在：${spec}`);
    assert.ok(
      pkg.files.some((entry) => target.startsWith(fileURLToPath(new URL(entry, root)))),
      `files 清单未覆盖本地导入：${spec}（npm pack 会缺文件，装上即崩）`,
    );
  }
});

test('随包前端：入口页引用相对路径，资产齐全，且与 index.js 白名单一致', async () => {
  const page = read('browser/fw.html');
  const refs = [...page.matchAll(/(?:src|href)="([^"]+)"/g)].map((match) => match[1]);
  assert.ok(refs.length >= 15, '入口页应引用完整的前端资产集');
  for (const ref of refs) {
    assert.ok(!ref.startsWith('/'), '资产引用必须是相对路径（随 /fw 前缀挂载）：' + ref);
    assert.ok(existsSync(fileURLToPath(new URL('browser/' + ref, root))), 'browser/ 缺少被引用资产：' + ref);
  }
  for (const required of ['fw-shell.css', 'fw-three.min.js']) {
    assert.ok(refs.includes(required), '入口页缺少关键资产：' + required);
  }
  // index.js 的分发白名单必须覆盖入口页引用的每个文件（白名单外 404 是安全边界）。
  const plugin = await import('../index.js');
  const whitelist = plugin.frontFiles ?? null;
  assert.ok(whitelist, 'index.js 必须导出 frontFiles 白名单供守卫核对');
  for (const ref of refs) assert.ok(whitelist.has(ref), '分发白名单缺少入口页引用：' + ref);
  assert.ok(whitelist.has('fw.html'), '白名单必须包含入口页 fw.html');
  const firstScript = /<script defer src="([^"]+)"><\/script>/.exec(page)?.[1];
  assert.equal(firstScript, 'fw-features.js', 'fw-features.js 必须是第一个脚本（先于所有消费方加载）');
});

test('部署裁剪配置解析：默认全量、非法输入 fail-open、合法键收敛', async () => {
  const { resolveFrontConfig } = await import('../index.js');
  const none = resolveFrontConfig({});
  assert.deepEqual(none.config, { disabledFeatures: [], disabledModules: [], lockedFeatures: [], lockedModules: [] });
  assert.equal(none.error, undefined);
  const ok = resolveFrontConfig({ STILL_IN_BUSINESS_CONFIG: '{"disabledFeatures":["ideaLab"],"disabledModules":["pitch","log"]}' });
  assert.deepEqual(ok.config, { disabledFeatures: ['ideaLab'], disabledModules: ['pitch', 'log'], lockedFeatures: [], lockedModules: [] });
  const locked = resolveFrontConfig({ STILL_IN_BUSINESS_CONFIG: '{"lockedModules":["finance"]}' });
  assert.deepEqual(locked.config.lockedModules, ['finance']);
  assert.deepEqual(locked.config.disabledModules, []);
  for (const bad of ['not-json', '{"disabledFeatures":["nope"]}', '{"disabledModules":"log"}', '{"unknown":[]}']) {
    const r = resolveFrontConfig({ STILL_IN_BUSINESS_CONFIG: bad });
    assert.ok(r.error, '非法配置应报错：' + bad);
    assert.deepEqual(r.config, { disabledFeatures: [], disabledModules: [], lockedFeatures: [], lockedModules: [] });
  }
  const missing = resolveFrontConfig({ STILL_IN_BUSINESS_CONFIG_FILE: '/nonexistent/fw.config.json' });
  assert.equal(missing.error, 'CONFIG_FILE_UNREADABLE');
  assert.deepEqual(missing.config, { disabledFeatures: [], disabledModules: [], lockedFeatures: [], lockedModules: [] });
});
