# dsh-plugin-still-in-business

<p align="center"><img src="assets/brand/lockup.png" alt="Still in Business — a shop sign, still hanging on" width="520"></p>

[![CI](https://github.com/winston003/dsh-plugin-still-in-business/actions/workflows/ci.yml/badge.svg)](https://github.com/winston003/dsh-plugin-still-in-business/actions/workflows/ci.yml)
[![License: MIT (bridge) / AGPL-3.0 (game)](https://img.shields.io/badge/License-MIT%20%2B%20AGPL--3.0-blue.svg)](#-许可与商标)
![Node](https://img.shields.io/badge/node-%E2%89%A524-brightgreen)
![DSH](https://img.shields.io/badge/DSH-0.2.1--rc.5-blue)

**活过第一年（Still in Business）** 的 DSH 插件：**装上即玩的单机经营模拟**——游戏前端与本地引擎随包分发，进度存浏览器，不需要任何服务端、账号与配置。

**EN**: DSH plugin for **Still in Business (活过第一年)**, a business simulation game. Play standalone out of the box — the front end and local engine ship with the plugin, saves live in the browser. Zero configuration, zero dependencies, zero accounts.

> 品牌与术语：本游戏基于 [tobeficv/founders-way](https://github.com/tobeficv/founders-way)（AGPL-3.0）的衍生分支，按上游 [TRADEMARKS.md](https://github.com/tobeficv/founders-way/blob/main/TRADEMARKS.md) 的政策（"Forks must use a different name"）更名为 **Still in Business / 活过第一年**，简称 **SIB**（历史环境变量前缀 `STILL_IN_BUSINESS_*` 即由此而来）。详见下文「许可与商标」。
>
> 🗺️ **路线图**：一个确定性模拟内核，多种表面——DSH 插件 → Web/PWA → 微信小游戏 → 桌面端；内容包、模块 API、确定性回放与排行。见 [ROADMAP.md](./ROADMAP.md)。
>
> 📦 **发行形态**：本仓库是 SIB 插件的上游主干，聚焦**单机形态**。上游主干上验证过的改进，会被各部署形态持续继承；在线形态在路线图上（确定性内核与命令日志已为其预留架构）。

| 🏠 标题 | 🏢 经营中 | 🧩 可裁剪 | 🌐 多语言 |
| :---: | :---: | :---: | :---: |
| ![标题](assets/screenshot-title.png) | ![经营](assets/screenshot-game.png) | ![开关](assets/screenshot-modules.png) | ![西语](assets/screenshot-spanish.png) |

## ✨ 特性

- 🎒 **单机即玩**：随包前端 + 本地引擎 + 浏览器存档，零配置零依赖零账号
- 🧩 **部署裁剪**：部署方特性开关——硬关 / 锁定常开 / 用户自选三态，fail-open 到全量
- 🕹️ **用户侧开关**：玩家可在设置中自选入口与模块（部署锁定优先）
- 🗣️ **多语言**：中文 / English / Español / Português / Français / Deutsch，浏览器语言自动识别，`FW_I18N.register` 社区语言包 API
- 🪪 **创始人档案**：玩法统计 → 能力雷达 → 可复制/打印的创始人 CV
- 🎨 **体块美术**：three.js 低模办公室与街区，程序化生成，零外部素材
- 🔒 **安全默认**：宿主准入门、静态资产精确白名单、fail-open 配置
- 🧪 **22 项测试守卫**：零依赖零构建，`npm test` 即跑

## 1. 它是什么

活过第一年（Still in Business）是一个经营模拟游戏：一家车库公司的 365 天，在现金、
订单与客户交付之间做取舍。你只有一笔积蓄和一个想法——把它变成能活过第一年的公司。

插件把整份游戏装进 DSH：侧栏「商业模拟」面板的受限 iframe 里，就是完整的游戏——
前端、本地引擎与存档全部随包分发，运行在浏览器里。

```
DSH 控制台
 ├─ 侧栏「商业模拟」 ─ main 区受限 iframe ─► /fw/fw.html（随包前端）
 │     ├─ 本地引擎：经济结算、经营日、事件（全部浏览器内）
 │     └─ 存档：localStorage（刷新与重开都在）
 ├─ 插件路由 /fw 静态白名单 ─► 精确文件名分发随包前端资产（ETag/304）
 └─ 插件路由 /api/still-in-business/panel/config ─► 面板地址下发
```

## 2. 装进来的是什么

| 文件 | 内容 |
| :--- | :--- |
| `index.js` | 静态白名单分发（`/fw/*`）+ 面板配置端点（`/api/still-in-business/panel/config`） |
| `client.js` | 浏览器托管壳（约 60 行）：侧栏入口 + main 区 iframe，面板地址取自 `/panel/config`，不自行拼接 |
| `browser/` | 随包的完整游戏前端（AGPL-3.0）：前端、本地引擎与全部素材；快照与改动见 [browser/PROVENANCE.md](./browser/PROVENANCE.md) |
| `fw-features.js`（生成） | 部署裁剪配置行 + 引导脚本，随请求生成 |
| `cordis.patch.yml` | cordis 插入配置（`dsh plugin add` 依据） |

## 3. 前置条件

**没有前置条件**——装上就能玩。游戏不需要服务端、账号、密钥或任何外部资源：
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
（配置行 + 引导脚本），改配置重启宿主即生效。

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
- **同源前端的信任边界**：单机模式下 `/fw` 与宿主同源，随包前端因此拥有与控制台
  相同的 DOM / 同源 RPC 权限（会话 Cookie 是 `HttpOnly`，读不到）。升级 `browser/`
  等同于发布宿主代码；需要更强隔离时把面板放到独立 origin，而不是加 `sandbox`
  （同源 iframe 的 sandbox 等于没有，去掉 `allow-same-origin` 又会弄坏单机存档）。

## 7. 开发与测试

零依赖、零构建：原生 ES modules + 经典脚本，`npm test` 直接跑（Node ≥ 24）。

```
index.js client.js                                 插件桥接层（MIT）：静态白名单 + 面板配置
browser/                                           游戏前端（AGPL-3.0，随包分发）
  ├─ fw-economy.js fw-state.js fw-grid.js          模拟：经济/状态/网格
  ├─ fw-idea-career.js                             想法模型 · 创意实验室 · 侦察
  ├─ fw-title-slots.js                             标题槽位注册表（模块化切口）
  ├─ fw-features.js                                特性开关引导（部署配置 + 用户偏好）
  ├─ fw-i18n.js                                    多语言（zh/es/pt/fr/de + 注册 API）
  └─ fw-scene3d.js fw-shell.css …                  3D 场景与界面
test/                                              测试（零依赖）
docs/                                              架构文档
```

- **模块化切口**：标题页按钮走 `FW_TITLE_SLOTS` 注册表（`add/visible/render/dispatch`），
  新入口 = 注册一个条目；特性开关经 `FW_FEATURES` 统一生效；
  社区语言包经 `FW_I18N.register` 注册。扩展协议详见 [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md)。
- 提交前：`npm test` 全绿 + README 声明与代码一致（这是收录评审的硬标准）。

## 8. 已验证 / 未验证

跑 `npm test`，22 项全过（本地 Node 24，CI 同绿）。

| 已验证 | 方法 |
| :--- | :--- |
| 静态白名单：精确文件名分发、ETag 条件请求 304、未知路径与目录穿越 404 | 断言 |
| 面板配置：单机模式直达随包前端、面板 scheme 只认 http(s) | 挂载矩阵断言 |
| 部署裁剪配置：内联与配置文件直达 `fw-features.js`，坏文件 fail-open 到全量 | 断言 |
| 宿主准入门：未认证 401，POST 拒绝 | 断言 |
| manifest 一致性：`dsh.bundle`、cordis insert id、客户端模块 id、`files` 清单、入口页资产引用与分发白名单一致 | manifest 守卫测试 |
| 标题槽位注册表：可见性条件、特性过滤、渲染分区、同 id 覆盖、派发协议 | 注册表契约测试 |
| 用户开关：偏好持久化与合并、损坏存档视为空 | 引导脚本沙盒断言 |
| 多语言：词典规模、品牌清洗、自动识别矩阵、注册 API | 沙盒断言 |
| 单机模式已在本地 DSH 实例真机跑通（新开局、经营时钟、每日结算、刷新后存档恢复） | 真机验证 |

**未验证（装完请当成自检清单）**：Windows 宿主；大型存档（多项目 + 长历史）
在 localStorage 配额下的表现。

### 安装后自检

1. 重启宿主后侧栏出现「商业模拟」；
2. 打开面板：自动进入单机模式（`/fw/fw.html`，本地引擎）；
3. 开一局经营并刷新页面，进度应仍在（localStorage）；
4. 从 cordis 配置移除本插件后重启，「商业模拟」不再出现。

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
