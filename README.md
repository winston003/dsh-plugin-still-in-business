# dsh-plugin-still-in-business

<p align="center"><img src="assets/brand/lockup.png" alt="Still in Business — a shop sign, still hanging on" width="520"></p>

[![CI](https://github.com/winston003/dsh-plugin-still-in-business/actions/workflows/ci.yml/badge.svg)](https://github.com/winston003/dsh-plugin-still-in-business/actions/workflows/ci.yml)
[![License: MIT (bridge) / AGPL-3.0 (game)](https://img.shields.io/badge/License-MIT%20%2B%20AGPL--3.0-blue.svg)](#-许可与商标)
![Node](https://img.shields.io/badge/node-%E2%89%A524-brightgreen)
![DSH](https://img.shields.io/badge/DSH-%E2%89%A50.2.1--rc.5%20%3C0.3.0-blue)

**活过第一年（Still in Business）** 的 DSH 插件：**装上即玩的单机经营模拟**——游戏前端与本地引擎随包分发，进度存浏览器，不需要任何后端、账号与配置。

**EN**: DSH plugin for **Still in Business (活过第一年)**, a business simulation game. Play standalone out of the box — the front end and local engine ship with the plugin, saves live in the browser. Zero configuration, zero dependencies, zero accounts.

> 🗺️ **路线图**：一个确定性模拟内核，多种表面——DSH 插件 → Web/PWA → 微信小游戏 → 桌面端；内容包、模块 API、确定性回放与排行。见 [ROADMAP.md](./ROADMAP.md)。
>
> 📦 **发行形态**：本仓库是 SIB 插件的上游主干——**纯单机形态**（社区零配置即玩）。本插件不包含幕僚（AI adviser）运行时，也不包含远程数据源之外的任何 AI 桥接面。

| 🏠 标题 | 🏢 经营中 | 🧩 可裁剪 | 🌐 多语言 |
| :---: | :---: | :---: | :---: |
| ![标题](assets/screenshot-title.png) | ![经营](assets/screenshot-game.png) | ![开关](assets/screenshot-modules.png) | ![西语](assets/screenshot-spanish.png) |

## ✨ 特性

- 🎒 **单机即玩**：随包前端 + 本地引擎 + 浏览器存档，零配置零依赖零账号
- 🏢 **远程数据源（可选）**：支持接入远程权威服务，配置自担；未配置时相关路由如实报「未连接」
- 🧩 **特性开关**：硬关 / 锁定常开 / 玩家自选三态，fail-open 到全量
- 🕹️ **用户侧开关**：玩家可在设置中自选入口与模块（部署锁定优先）
- 🗣️ **多语言**：中文 / English / Español / Português / Français / Deutsch，浏览器语言自动识别，`FW_I18N.register` 社区语言包 API；词典按语言按需加载（首屏脚本 ~790KB → zh 约 172KB / en 约 11KB）
- 📅 **每日猜生死**：每天三家创业公司（全网同一批），读完数字猜 12 个月后谁还活着——纯客户端模拟，独立于经营存档
- 🪪 **创始人档案**：玩法统计 → 能力雷达 → 可复制/打印的创始人 CV
- 💾 **存档导出/导入**：`.fwsave` 一键备份/恢复（Projects 页导出下载或复制 JSON、导入合并），单机进度可跨浏览器迁移
- 🎨 **体块美术**：three.js 低模办公室与街区，程序化生成，零外部素材
- 🔒 **安全默认**：宿主准入门、静态资产精确白名单、fail-open 配置
- 🧪 **113 项测试守卫**：零依赖零构建，`npm test` 即跑

## 1. 它是什么

活过第一年（Still in Business）是一个经营模拟游戏：一家车库公司的 365 天，在现金、
订单与客户交付之间做取舍。你只有一笔积蓄和一个想法——把它变成能活过第一年的公司。

插件把整份游戏装进 DSH：侧栏「活过第一年」面板的受限 iframe 里，就是完整的游戏——
前端、本地引擎与存档全部随包分发，运行在浏览器里。

```
DSH 控制台
 ├─ 侧栏「活过第一年」 ─ main 区受限 iframe ─► /fw/fw.html（随包前端）
 │     ├─ 本地引擎：经济结算、经营日、事件（全部浏览器内）
 │     └─ 存档：localStorage（刷新与重开都在；Projects 页可导出/导入 .fwsave）
 ├─ 插件路由 /fw 静态白名单 ─► 精确文件名分发随包前端资产（ETag/304）
 └─ 插件路由 /api/still-in-business/panel/config ─► 面板地址下发
```

## 2. 装进来的是什么

| 文件 | 内容 |
| :--- | :--- |
| `index.js` | `/fw/*` 静态白名单分发（精确文件名，白名单外 404；`fw-features.js` 随请求生成）+ `/api/still-in-business/*` 端点：面板配置、存档读写（路由表在 `lib/routes/`）+ 远程数据源代理（`/action` `/observations` `/state`，配置后） |
| `client.js` | 浏览器托管壳：侧栏入口 + main 区 iframe，面板地址取自 `/panel/config`，不自行拼接 |
| `browser/` | 随包的完整游戏前端（AGPL-3.0）：前端、本地引擎与全部素材；快照与改动见 [browser/PROVENANCE.md](./browser/PROVENANCE.md) |
| `fw-features.js`（生成） | 部署裁剪配置行 + 引导脚本，随请求生成 |
| `cordis.patch.yml` | cordis 插入配置（`dsh plugin add` 依据） |

## 3. 前置条件

**没有前置条件**——装上就能玩。游戏不需要后端、账号、密钥或任何外部资源：
美术程序化生成，音效由浏览器实时合成。

## 4. 安装

```sh
dsh plugin add https://github.com/winston003/dsh-plugin-still-in-business
```

或手动安装本地目录，并在宿主配置里加一段 `cordis.patch.yml`：

```yaml
- insert:
    - id: still-in-business
      name: dsh-plugin-still-in-business
```

**装完需要重启宿主**——插件在 `apply()` 阶段注册路由与面板，不是热加载。

## 5. 配置（全部可缺省）

### 特性开关与文案覆盖（可选）

玩家可在设置面板自选入口与模块（偏好存浏览器）；标题页与界面标签的文字可整体替换、
顶部统计条单元可隐藏。这些属于集成配置范畴：键表见 `lib/front-config.mjs` 与
`lib/ui-config.mjs`，非法配置一律 fail-open 到全量并打日志。

| 键 | 位置 |
| :--- | :--- |
| `title.line1` / `title.line2` | 开局页品牌字两行 |
| `title.tag` | 开局页副标题 |
| `title.version` | 版本行（`Prototype v19 · …`） |
| `splash.tag` / `document.title` | 开屏标语 / 浏览器标签 |
| `cash` `mrr` `customers` `quality` `valuation` | 顶部统计条 |
| `product` `validate` `market` `finance` `team` `hire` `office` `build` `pitch` `log` | dock 与统计条标签 |
| `win.product` `win.finance` … （按窗口键） | 窗口标题（含 `win.person` / `win.flow`） |

**失败语义与开关相反**：文案是内容，坏一条只丢那一条（其余照常生效），并在宿主日志里留
`UI_UNKNOWN_KEY:` / `UI_BAD_VALUE:` 告警；整份 JSON 损坏时退回默认文案。
文案一律按纯文本写入（`textContent`），不解析 HTML——想换行请用 `title.line1` / `title.line2` 两个键。

### 隐藏统计条单元（可选）

```json
{"ui": {"hide": ["cash", "mrr"]}}
```

| id | 位置 |
| :--- | :--- |
| `cash` `mrr` `cust` `val` `q` `day` `clock` | 顶部统计条：现金 / 月收入 / 客户 / 估值 / 目标 / 天数 / 时钟 |

只开放顶部统计条——**dock 的显隐仍由 `disabledModules` 决定**，两套机制各管一处，不重复。
隐藏用 `hidden` 收起、不删节点，所以其余刷新逻辑不受影响；未知 id 丢弃并留 `UI_UNKNOWN_HIDE:` 告警。

### 多语言（自动识别 + 社区语言包）

内置语言：**English**（源语言）、**中文**、**Español**、**Português**、**Français**、**Deutsch**。

- **自动识别**：首次访问按浏览器语言自动选择界面语言（不支持的语言回落英文）；在设置里手选后以手选为准（存浏览器）。
- **社区语言包**：注册即可用——`FW_I18N.register(lang, dict)`（运行时）或直接向本仓提交词典 PR；未翻译条目自动回落英文。
- 词典随包分发（无网络请求）；词条键为英文源串，含 `{}` 的模板可重排语序。

## 6. 安全模型

- **复用宿主准入门**：每个请求先过宿主的 `connection.requestRejection`；
  不从浏览器接收任何身份、凭据或 Cookie。
- **静态资产白名单**：随包前端只按精确文件名从 `browser/` 分发（带 ETag
  条件请求），白名单外与目录穿越一律 404（有测试断言）。
- **fail-open 配置**：裁剪配置损坏时回落全量并打日志，不让部署起不来。
- **变更请求三重围栏**：POST 一律先过宿主准入门、再要「Origin 与 Host
  同源」、请求体按端点分级限长（默认 16KB，`/save` 9MB，代管桥 256KB，见下）
  且必须是 JSON；上游应答非 JSON 或重定向一律 502，浏览器声明的
  Origin 不会透传（全部有测试断言）。
- **同源前端的信任边界**：单机模式下 `/fw` 与宿主同源，随包前端因此拥有与控制台
  相同的 DOM / 同源 RPC 权限（会话 Cookie 是 `HttpOnly`，读不到）。升级 `browser/`
  等同于发布宿主代码；需要更强隔离时把面板放到独立 origin，而不是加 `sandbox`
  （同源 iframe 的 sandbox 等于没有，去掉 `allow-same-origin` 又会弄坏单机存档）。

## 7. 开发与测试

零依赖、零构建：原生 ES modules + 经典脚本，`npm test` 直接跑（Node ≥ 24）。

```
index.js client.js                                 插件桥接层（MIT）：/fw 静态白名单 + API 端点；托管壳
browser/                                           游戏前端（AGPL-3.0，随包分发）
  ├─ fw-economy.js fw-state.js fw-grid.js          模拟：经济/状态/网格
  ├─ fw-idea-career.js                             想法模型 · 创意实验室 · 侦察
  ├─ fw-title-slots.js                             标题槽位注册表（模块化切口）
  ├─ fw-server-state.js                            服务端数据源桥（可选启用）
  ├─ fw-features.js                                特性开关引导（部署配置 + 用户偏好）
  ├─ fw-i18n.js                                    多语言（zh/es/pt/fr/de + 注册 API）
  └─ fw-scene3d.js fw-shell.css …                  3D 场景与界面
lib/                                               配置解析与领域路由（部署裁剪 + deployment 兜底 + 存档仓）
test/                                              测试（零依赖）
docs/                                              架构文档
```

- **模块化切口**：标题页按钮走 `FW_TITLE_SLOTS` 注册表（`add/visible/render/dispatch`），
  新入口 = 注册一个条目；特性开关经 `FW_FEATURES` 统一生效；
  社区语言包经 `FW_I18N.register` 注册。扩展协议详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。
- 提交前：`npm test` 全绿 + README 声明与代码一致（这是收录评审的硬标准）。

## 8. 已验证 / 未验证

跑 `npm test`，113 项全过（本地 Node 24）。

| 已验证 | 方法 |
| :--- | :--- |
| 静态白名单：精确文件名分发、ETag 条件请求 304、未知路径与目录穿越 404 | 断言 |
| 面板配置：单机直达随包前端、可选远程模式返回面板地址、scheme 只认 http(s) | 挂载矩阵断言 |
| 部署裁剪配置：内联与配置文件直达 `fw-features.js`，坏文件 fail-open 到全量 | 断言 |
| 兜底配置：包内默认值、env 覆盖、坏文件 fail-open | 断言 |
| 变更请求围栏：Origin 同源、JSON 类型、16KB 限、上游 JSON 围栏与重定向拒绝 | 假上游断言 |
| 确认网关地址过滤：仅 https/回环、异主机、无凭据无查询的地址才下发 | 矩阵断言 |
| 宿主准入门：未认证 401，POST 拒绝 | 断言 |
| manifest 一致性：`dsh.bundle`、cordis insert id、客户端模块 id、`files` 清单、入口页资产引用与分发白名单一致 | manifest 守卫测试 |
| 标题槽位注册表：可见性条件、特性过滤、渲染分区、同 id 覆盖、派发协议 | 注册表契约测试 |
| 用户开关：偏好持久化与合并、损坏存档视为空 | 引导脚本沙盒断言 |
| 多语言：词典规模、品牌清洗、自动识别矩阵、注册 API | 沙盒断言 |
| 单机模式已在本地 DSH 实例真机跑通（新开局、经营时钟、每日结算、刷新后存档恢复） | 真机验证 |

**未验证（装完请当成自检清单）**：Windows 宿主；大型存档（多项目 + 长历史）
在 localStorage 配额下的表现。

### 安装后自检

1. 重启宿主后侧栏出现「活过第一年」；
2. 打开面板：自动进入单机模式（`/fw/fw.html`，本地引擎）；
3. 开一局经营并刷新页面，进度应仍在（localStorage）；
4. 从 cordis 配置移除本插件后重启，「活过第一年」不再出现。

> 🏢 远程数据源：本插件为纯单机形态，不包含幕僚（AI adviser）工作区、AI 原生会话桥
> 接面与代管队列；上述能力已从本仓剔除。

## 9. 路线图

**一个确定性模拟内核，多种表面**——DSH 插件 → Web/PWA → 微信小游戏 → 桌面端；
内容包、模块 API、确定性回放与排行。完整版（含不做清单）见 [ROADMAP.md](./ROADMAP.md)。

## 10. 参与贡献

欢迎一切形式的参与：模块与窗口、内容与事件、语言包、文档、安全反馈。
开发环境、目录结构、扩展协议与贡献规范见 [CONTRIBUTING.md](./CONTRIBUTING.md)，
架构与扩展协议详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。

## 11. 许可与商标

- 插件桥接代码（仓库根的 `index.js` / `client.js`）：**MIT**，见 [LICENSE](./LICENSE)。
- 随包前端 `browser/`（游戏前端）：**AGPL-3.0**，见
  [browser/LICENSE](./browser/LICENSE)；其中 `fw-three.min.js` 上游为 MIT。
  来源快照、衍生链与改动清单见 [browser/PROVENANCE.md](./browser/PROVENANCE.md)。
- **商标**：`Founder's Way`、其 logo 与导师角色 "Doc" 是 Felipe Callejas 的商标，
  **不受 AGPL 覆盖**；上游要求衍生分支使用不同名称。因此本插件及随包前端以
  **Still in Business / 活过第一年** 之名发布，与上游品牌无关联。

## 12. 鸣谢 · Acknowledgements

- 本游戏基于 [tobeficv/founders-way](https://github.com/tobeficv/founders-way)（AGPL-3.0）的衍生分支——
  感谢上游的原创设计与持续开发。按上游 [TRADEMARKS.md](https://github.com/tobeficv/founders-way/blob/main/TRADEMARKS.md)
  的政策（"Forks must use a different name"），本分支更名为 **Still in Business / 活过第一年**，
  简称 **SIB**（历史环境变量前缀 `STILL_IN_BUSINESS_*` 即由此而来）。
- 来源快照、衍生链与改动清单见 [browser/PROVENANCE.md](./browser/PROVENANCE.md)；商标与许可细节见上节「许可与商标」。
