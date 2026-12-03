# dsh-plugin-still-in-business

[![CI](https://github.com/winston003/dsh-plugin-still-in-business/actions/workflows/ci.yml/badge.svg)](https://github.com/winston003/dsh-plugin-still-in-business/actions/workflows/ci.yml)
[![License: MIT (bridge) / AGPL-3.0 (game)](https://img.shields.io/badge/License-MIT%20%2B%20AGPL--3.0-blue.svg)](#-许可与商标)
![Node](https://img.shields.io/badge/node-%E2%89%A524-brightgreen)
![DSH](https://img.shields.io/badge/DSH-0.2.1--rc.5-blue)

**活过第一年（Still in Business）** 的 DSH 插件：**装上即玩的单机经营模拟**——游戏前端与本地引擎随包分发，进度存浏览器，不需要任何后端；也可选接入由部署方提供的远程运行时（由运行时权威裁决），此时插件承担「已认证的代理 + 幕僚桥」。

**EN**: DSH plugin for **Still in Business (活过第一年)**, a business simulation game. Play standalone out of the box — the front end and local engine ship with the plugin, saves live in the browser. Optionally connect a remote runtime for server-authoritative play; the plugin then proxies actions, state and adviser artifacts, and never owns the economy.

> 品牌与术语：本游戏基于 [tobeficv/founders-way](https://github.com/tobeficv/founders-way)（AGPL-3.0）的衍生分支，按上游 [TRADEMARKS.md](https://github.com/tobeficv/founders-way/blob/main/TRADEMARKS.md) 的政策（"Forks must use a different name"）更名为 **Still in Business / 活过第一年**，简称 **SIB**（环境变量前缀 `SIB_*` 即由此而来）。详见下文「许可与商标」。
>
> 🗺️ **路线图**：一个确定性模拟内核，多种表面——DSH 插件 → Web/PWA → 微信小游戏 → 桌面端；内容包、模块 API、确定性回放与竞技排行。见 [ROADMAP.md](./ROADMAP.md)。
>
> 📦 **发行形态**：本仓库是 SIB 插件的上游主干。单机形态开箱即用；远程运行时形态由各部署方自行接入（环境变量见下）。上游主干上验证过的改进，会被各部署形态持续继承。

| 🏠 标题 | 🏢 经营中 | 🧩 可裁剪 | 🌐 多语言 |
| :---: | :---: | :---: | :---: |
| ![标题](assets/screenshot-title.png) | ![经营](assets/screenshot-game.png) | ![开关](assets/screenshot-modules.png) | ![西语](assets/screenshot-spanish.png) |

## ✨ 特性

- 🎒 **单机即玩**：随包前端 + 本地引擎 + 浏览器存档，零配置零依赖零账号
- 🏛️ **远程运行时模式**（可选）：现金、订单、交付的裁决全在运行时，浏览器只是投影
- 🧩 **部署裁剪**：部署方特性开关——硬关 / 锁定常开 / 用户自选三态，fail-open 到全量
- 🕹️ **用户侧开关**：玩家可在设置中自选入口与模块（部署锁定优先）
- 🗣️ **多语言**：中文 / English / Español / Português / Français / Deutsch，浏览器语言自动识别，`FW_I18N.register` 社区语言包 API
- 🪪 **创始人档案**：玩法统计 → 能力雷达 → 可复制/打印的创始人 CV
- 🤖 **AI 幕僚桥**（可选）：任务队列、交付物 SHA-256 存证、配额与失败分类
- 🔒 **安全默认**：访问凭据永不过浏览器、静态资产白名单、fail-closed
- 🧪 **28 项测试守卫**：零依赖零构建，`npm test` 即跑

## 1. 它是什么

活过第一年（Still in Business）是一个经营模拟游戏：一家车库公司的 365 天，在现金、租约、
订单与客户交付之间做取舍。判定就写在玩法里——创意实验室直接输出
*"Still in business after a year"*，而破产结算语是 *"most real companies die from
running out of money, not out of ideas"*。插件有两种运行模式：

| | 单机模式（默认） | 远程运行时模式（可选） |
| :--- | :--- | :--- |
| 需要什么 | 只需 DSH | 远程运行时 + 访问凭据 |
| 前端来源 | 插件自带 `browser/`（`/fw/fw.html`） | 远程运行时（`/fw?server=1`） |
| 经济引擎 | 本地引擎（浏览器内） | 运行时唯一权威 |
| 进度存档 | 浏览器 localStorage | 运行时账本 |
| 幕僚与租约确认 | 不可用 | 可用 |

单机模式**装上即可玩**：面板 iframe 加载随包前端，本地引擎跑经济，存档在
浏览器里，什么环境变量都不用配。远程运行时模式下经营裁决全在运行时，浏览器
只是投影；插件不自绘经营界面，只做「已认证的代理 + 幕僚桥」：

- 在 DSH 侧栏注册「商业模拟」面板，`main` 区用受限 iframe 加载
  `/fw/fw.html`（单机）或远程运行时的 `/fw?server=1`（可选）；
- 在宿主注册 `/api/still-in-business/*` 路由，把玩家的动作、观测、状态与幕僚产物
  用**访问凭据**代理到运行时；凭据只在宿主侧拼接。

```
DSH 控制台
 ├─ 侧栏「商业模拟」 ─ main 区 iframe ─┬─► 插件自带前端 /fw/fw.html      （单机，默认）
 │                                     └─► 远程运行时 /fw?server=1     ← SIB_PANEL_ORIGIN（可选）
 └─ 插件路由 /api/still-in-business/* ─ 访问凭据 ─► 远程运行时          ← SIB_SERVICE_URL（可选）
       └─ 白名单端点：动作 / 观测 / 状态 / 面板与配置 / 幕僚任务与产物
```

## 2. 装进来的是什么

| 文件 | 内容 |
| :--- | :--- |
| `index.js` | 宿主路由：端点白名单分发、访问凭据代理、面板配置下发、幕僚桥装配 |
| `client.js` | 浏览器托管壳（约 50 行）：侧栏入口 + main 区 iframe，面板地址取自 `/panel/config`，不自行拼接 |
| `adviser.js` | 幕僚桥：任务队列（落盘 + 幂等收据）、人设读写、交付物 SHA-256 冻结与下载 |
| `native-runner.js` | 幕僚任务的原生执行器：spawn 宿主 `dsh headless`，配额失败与执行失败分类、超时/中断不自动重跑 |
| `browser/` | 随包的完整游戏前端（AGPL-3.0）：单机模式的完整游戏；快照与改动见 [browser/PROVENANCE.md](./browser/PROVENANCE.md) |
| `docs/ARCHITECTURE.md` | 架构文档：分层、运行模式、模块化切口与演进原则 |
| `cordis.patch.yml` | cordis 插入配置（`dsh plugin add` 依据） |

## 3. 前置条件

**单机模式无需任何前置条件**——装上就能玩。只有远程运行时模式需要连一个
可访问的运行时（由部署方自行部署）。未配置运行时插件如实降级：面板进入单机模式，
代理类端点返回 503 `SIB_UNCONFIGURED`，不会装作已连接。只配置 `SIB_PANEL_ORIGIN`
（没有 `SIB_SERVICE_URL` / `SIB_INSTANCE_TOKEN`）时，面板仍按远程运行时模式加载，
但插件侧的代理与幕僚保持关闭（503）——**面板模式看前端来源，代理与幕僚能力看访问凭据**。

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

## 5. 配置（环境变量）

全部变量都可缺省——**什么都不配就是单机模式**。远程运行时模式需要前两项：

| 变量 | 必填 | 说明 |
| :--- | :--- | :--- |
| `SIB_SERVICE_URL` | 是 | 远程运行时地址（由部署方提供）。必须是纯 origin（http/https，无路径） |
| `SIB_INSTANCE_TOKEN` | 是 | 该运行时的访问凭据（32–256 位 `A-Za-z0-9_-`） |
| `SIB_PANEL_ORIGIN` | 建议 | 浏览器可达的面板 origin（iframe 加载 `<origin>/fw?server=1`）。容器内 `SIB_SERVICE_URL` 常是内网地址，浏览器打不开时必须显式配置；非法值（带路径/非 http 协议）fail-closed 503 |
| `SIB_RENTAL_CONFIRM_URL` | 否 | 可选的外部确认地址（路径需以 `/rental` 结尾；面板的其它入口按同前缀推导）；仅在接受 https 或本机回环、且主机名与运行时不同、无凭据无查询串时下发给面板 |
| `SIB_ADVISER_DATA_DIR` | 否 | 幕僚工作区目录；缺省用 `$DSH_HOME/still-in-business/rental-adviser`。两者都没有时幕僚面板关闭并打日志说明 |

幕僚工作（可选，不配就是关闭）另有一组变量。宿主进程里的 `OPENAI_API_KEY` /
`OPENAI_BASE_URL` **不会**被读取——这两个是插件注入给子进程的值：

| 变量 | 必填 | 说明 |
| :--- | :--- | :--- |
| `SIB_ADVISER_API_URL` | 幕僚必填 | 模型服务的 OpenAI 兼容 baseURL（会作为子进程的 `OPENAI_BASE_URL`）；不配则幕僚桥返回 503 `DSH_NOT_CONFIGURED` |
| `SIB_ADVISER_API_KEY` | 否 | 模型服务的 API key（会作为子进程的 `OPENAI_API_KEY`；缺省占位值 `player-route`） |
| `SIB_ADVISER_BIN` / `SIB_ADVISER_MODEL` | 否 | 幕僚原生执行的二进制与模型（缺省 `dsh` / `codex-gpt-6.1-sol`；`dsh --version` 必须是 `0.2.1-rc.5`） |

### 部署裁剪（特性开关，可选）

同一份前端，部署方按需屏蔽入口与模块——**不配就是全量**（社区默认形态）：

```sh
# 内联 JSON
STILL_IN_BUSINESS_CONFIG='{"disabledFeatures":["ideaLab","scout"],"disabledModules":["pitch","log"]}'
# 或配置文件
STILL_IN_BUSINESS_CONFIG_FILE=/path/to/config.json
```

| 键 | 可选值 | 屏蔽什么 |
| :--- | :--- | :--- |
| `disabledFeatures` | `profile` `ideaLab` `scout` `goals` `mentor` | 创始人资料 / 测试我的想法 / 侦察模式 / 目标面板 / 玩法说明 |
| `disabledModules` | `product` `validate` `market` `finance` `team` `hire` `office` `build` `pitch` `log` | 对应经营模块的入口（dock 与统计条同步收起） |
| `lockedFeatures` / `lockedModules` | 同上键位 | 锁定为**常开**：玩家无法在客户端关闭（托管部署、竞技场景用） |

非法配置（坏 JSON、未知键）一律 **fail-open 到全量**并打日志——裁剪是运营偏好，
不该让部署起不来，也不能让拼写错误悄悄失效。开关以 `fw-features.js` 随请求生成
（配置行 + 引导脚本），改配置重启宿主即生效。后续回归的内容
（引导剧情、每日挑战、求职档案等）会注册为新的开关键，默认开放。

**玩家也可以自己开关**：标题页「⚙️ Settings → 🧩 Modules」里，未被部署锁定的入口
与模块可由玩家自由开/关（偏好存浏览器，部署锁定优先 🔒）。开关只影响入口可见性，
经济与判定不受影响。

### 多语言（自动识别 + 社区语言包）

内置语言：**English**（源语言）、**中文**、**Español**、**Português**、**Français**、**Deutsch**。

- **自动识别**：首次访问按浏览器语言自动选择界面语言（不支持的语言回落英文）；在设置里手选后以手选为准（存浏览器）。
- **社区语言包**：注册即可用——`FW_I18N.register(lang, dict)`（运行时）或直接向本仓提交词典 PR；未翻译条目自动回落英文。
- 词典随包分发（无网络请求）；词条键为英文源串，含 `{}` 的模板可重排语序。

## 6. 安全模型

- **复用宿主准入门**：每个请求先过宿主的 `connection.requestRejection`；
  不从浏览器接收任何身份、凭据或 Cookie。
- **访问凭据只在宿主侧拼接**：浏览器伪造的 `Authorization`、
  `oai-authenticated-*`、`X-Foreign-Market` 一律不透传（有测试断言）。
- **变更动作从严**：仅 POST + JSON（`415` 否决其它类型）、要求 `Origin` 存在且与
  `Host` 同源（`403`；宿主准入也做同一道围栏，插件侧不依赖它）、body 上限 16 KB
  （`413`）、上游超时 10 秒。
- **上游响应白名单**：非 `application/json` 一律 502，不转发未知内容。
- **确认地址不乱发**：`SIB_RENTAL_CONFIRM_URL` 只有在
  https（或本机回环 http）、主机名与运行时不同、且无凭据/查询串时才下发。
- **静态资产白名单**：随包前端只按精确文件名从 `browser/` 分发（带 ETag
  条件请求），白名单外与目录穿越一律 404（有测试断言）；代理类端点在
  未配置运行时如实 503，不装作已连接。
- **同源前端的信任边界**：单机模式下 `/fw` 与宿主同源，随包前端因此拥有与控制台
  相同的 DOM / 同源 RPC 权限（会话 Cookie 是 `HttpOnly`，读不到）。升级 `browser/`
  等同于发布宿主代码；需要更强隔离时把面板放到独立 origin，而不是加 `sandbox`
  （同源 iframe 的 sandbox 等于没有，去掉 `allow-same-origin` 又会弄坏单机存档）。

## 7. 开发与测试

零依赖、零构建：原生 ES modules + 经典脚本，`npm test` 直接跑（Node ≥ 24）。

```
index.js client.js adviser.js native-runner.js   插件桥接层（MIT）
browser/                                          游戏前端（AGPL-3.0，随包分发）
  ├─ fw-economy.js fw-state.js fw-grid.js         模拟：经济/状态/网格
  ├─ fw-idea-career.js                            想法模型 · 创意实验室 · 侦察
  ├─ fw-title-slots.js                            标题槽位注册表（模块化切口）
  ├─ fw-features.js                               特性开关引导（部署配置 + 用户偏好）
  ├─ fw-i18n.js                                   多语言（zh/es/pt/fr/de + 注册 API）
  └─ fw-scene3d.js fw-shell.css …                 3D 场景与界面
test/                                             28 项测试（零依赖）
```

- **模块化切口**：标题页按钮走 `FW_TITLE_SLOTS` 注册表（`add/visible/render/dispatch`），
  新入口 = 注册一个条目；特性开关经 `FW_FEATURES` 统一生效；
  社区语言包经 `FW_I18N.register` 注册。扩展协议详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。
- 提交前：`npm test` 全绿 + README 声明与代码一致（这是收录评审的硬标准）。

## 8. 已验证 / 未验证

跑 `npm test`，28 项全过（本地 Node 24，CI 同绿；6 个测试文件：宿主代理 4、代理守卫 5、manifest 5、标题槽位 4、用户开关 5、多语言 5）。

| 已验证 | 方法 |
| :--- | :--- |
| 只代理白名单端点；已退役地址（广场/信箱等）404 且上游零调用 | 假上游收包断言 |
| 浏览器伪造身份头不透传；上游只收到插件侧的 `Bearer`；Cookie 不转发 | 逐头断言 |
| `SIB_PANEL_ORIGIN` 与内网 `SIB_SERVICE_URL` 解耦；非法值 fail-closed 503 | 挂载矩阵断言 |
| 单机双模：未配运行时 `panel/config` 落到随包前端、代理端点如实 503、配置端点照常应答 | 挂载矩阵断言 |
| 随包前端：精确文件名白名单分发、ETag 条件请求 304、未知路径与目录穿越 404 | 断言 |
| 部署裁剪配置直达生成的 `fw-features.js`；配置不进入口页 | 断言 |
| manifest 一致性：`dsh.bundle`、cordis insert id、客户端模块 id、`files` 清单、`engines.dsh` 与代码钉住版本、入口页资产引用与分发白名单一致 | manifest 守卫测试 |
| 标题槽位注册表：可见性条件、特性过滤、渲染分区、同 id 覆盖、派发协议 | 注册表契约测试 |
| 用户开关：部署锁优先、用户偏好持久化与合并、损坏存档视为空 | 引导脚本沙盒断言 |
| 远程运行时模式在本地 DSH 实例 + 兼容运行时拓扑跑通（面板加载、动作代理、幕僚桥） | 真机验证 |
| 单机模式已在本地 DSH 实例真机跑通（新开局、经营时钟、每日结算、刷新后存档恢复） | 真机验证 |

**未验证（装完请当成自检清单）**：Windows 宿主；大型存档（多项目 + 长历史）
在 localStorage 配额下的表现；`STILL_IN_BUSINESS_*` 在部分宿主启动管线里不注入——
此时部署裁剪会 fail-open 到全量，自检办法是看一眼生成的开关文件
（`/fw/fw-features.js` 的第一行应是 `window.__FW_CONFIG__=…`，且不是全空）。

### 安装后自检

1. 重启宿主后侧栏出现「商业模拟」；
2. 打开面板：未配置运行时即进入单机模式（`/fw/fw.html`，本地引擎）；配置后加载 `/fw?server=1`；
3. 单机：开一局经营并刷新页面，进度应仍在（localStorage）；远程运行时：做一次无害动作（如改公司名），运行时账本出现对应分录；
4. 从 cordis 配置移除本插件后重启，「商业模拟」不再出现。

## 9. 路线图

**一个确定性模拟内核，多种表面**——DSH 插件 → Web/PWA → 微信小游戏 → 桌面端；
内容包、模块 API、确定性回放与竞技排行。完整版见 [ROADMAP.md](./ROADMAP.md)（含不做清单）。

## 10. 参与贡献

欢迎一切形式的参与：模块与窗口、内容与事件、语言包、文档、安全反馈。
开发环境、目录结构、扩展协议与贡献规范见 [CONTRIBUTING.md](./CONTRIBUTING.md)，
架构与扩展协议详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。

## 11. 许可与商标

- 插件桥接代码（仓库根的 `index.js` / `client.js` / `adviser.js` /
  `native-runner.js`）：**MIT**，见 [LICENSE](./LICENSE)。
- 随包前端 `browser/`（游戏前端）：**AGPL-3.0**，见
  [browser/LICENSE](./browser/LICENSE)；其中 `fw-three.min.js` 上游为 MIT。
  衍生链与改动清单见 [browser/PROVENANCE.md](./browser/PROVENANCE.md)。
- **商标**：`Founder's Way`、其 logo 与导师角色 "Doc" 是 Felipe Callejas 的商标，
  **不受 AGPL 覆盖**；上游要求衍生分支使用不同名称。因此本插件及随包前端以
  **Still in Business / 活过第一年** 之名发布，导师角色改称 **Mentor**（中文界面
  为「引导」），页面标题、logo、启动动画与 3D 招牌均已替换，与上游品牌无关联。
- **包的许可元数据**：`package.json` 的 SPDX 表达式为 `(MIT AND AGPL-3.0-only)`，
  目录级许可见 [NOTICE](./NOTICE)；游戏内 Credits 提供 Corresponding Source 链接
  （AGPL-3.0 §13）。
- 远程运行时的实现不在本仓库内；其部署、许可与商标由部署方自行负责。
