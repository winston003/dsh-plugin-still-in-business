# 路线图 · Roadmap

> **English TL;DR** — *Still in Business (活过第一年)* is a standalone-playable business simulation built around a deterministic kernel. The plan: **one deterministic simulation kernel, many surfaces** — DSH plugin today; Web/PWA, WeChat Mini Game, and desktop next; community content packs, a versioned module API, deterministic replay and verified leaderboards on the way. Scope guardrails at the bottom — we say no as loudly as we say yes.

## 北极星

**一个确定性模拟内核，多种表面。**
新平台 = 新的渲染适配器，而不是新的游戏。内容与模块由社区共建；AI 不替你裁决，只替你叙事。

---

## 已交付（v0.1，数字为该版本时点）

- **DSH 插件**：装上即玩的单机模式（随包前端 + 本地引擎 + 浏览器存档），零配置零依赖
- **远程数据源形态**（可选，配置自担）：接入远程权威服务后，动作代理到服务端账本；未配置时这些路由如实报「未连接」
- **部署裁剪**：特性开关（`STILL_IN_BUSINESS_CONFIG` / `STILL_IN_BUSINESS_CONFIG_FILE` / 包内 `deployment.json`），部署方按需收起入口与模块
- **测试守卫**：宿主准入门、静态资产白名单、面板 URL scheme 守卫、部署裁剪配置、manifest 一致性、槽位注册表、用户开关合并语义与多语言矩阵，22 项断言
- **真机验证**：本地 DSH 实例单机模式跑通（新开局、经营时钟、每日结算、刷新后存档恢复）
- **✅ 用户侧模块开关**：设置面板「Modules」节，玩家可自选入口与模块；部署方三态定政策（硬关 / 锁定常开 🔒 / 用户自选），偏好存浏览器
- **✅ 每日猜生死恢复**：Category B 注释留存 → 槽位注册表条目（feature: daily）+ 设置面板开关，纯客户端模拟两形态可玩
- **✅ 标题槽位注册表**：`fw-title-slots.js`——内建条目与恢复模块、社区模块走同一注册/渲染/派发协议（模块化切口；每日/挑战/个人资料/排行榜恢复时按同构条目注册）

## Now · v0.2 方向（内核与存档的信用）

模拟可以被证明的那部分，先做实：

- **模拟内核契约**：`start / dispatch（requestId 幂等）/ advanceTo（唯一时间入口）/ select（只读投影）`——本地引擎与服务端各是一个实现，共用同一套一致性测试
- **确定性**：seed + 命令日志 + **规则快照入档**（老存档按老规则结算，标记兼容模式）；模拟路径的随机数全部收口到命名种子流
- **存档版本化**：显式版本号 + 迁移链 + 旧档 fixtures（待做）+ ✅ 导出/导入（`.fwsave` v1：Projects 页「Export/Import save」，带壳格式 `{fwsave, exportedAt, payload}`，导入同 id 覆盖、其余保留，schema 兼容仍走 `migrate()`）
- **平衡 harness**：每个行业定义 reference / naive 两种策略，多 seed 断言胜率区间——"认真玩能赢、无脑玩会输"要能被机器证明

## Next · 内容与社区（把贡献门槛降到"放一个文件"）

- **内容包**：行业、事件、场景、家具目录迁出代码，JSON + schema 校验；坏包只禁用自己，不崩游戏
- **Web 版**：PWA 静态部署（manifest + service worker）、离线可玩、IndexedDB 大存档——同一份内核，第二个表面
- **本地化工作流**：✅ 词典恢复（zh/es/pt/fr/de）+ 浏览器语言自动识别 + `FW_I18N.register` 社区语言包 + ✅ 词典按语言拆分按需加载（`fw-i18n-dict.js` 桩按 `fw-lang` cookie 改发单份词典，机制侧首访动态补载兜底）；待做：词典外置 JSON + 每语言完成度报告 + 占位符校验（有入口就要有翻译）
- **可解释评分与交付时效**：输赢可归因（分项加减一目了然）、迟到有价格（时效折价乘数）
- **贡献者即角色**：社区提交创始人 / 事件 / 公司 JSON，schema 通过即进游戏，自动鸣谢

## Later · 平台与竞技（野心部分，按依赖顺序排）

| 平台 | 形态 | 技术路径 | 前置 |
| :--- | :--- | :--- | :--- |
| **Web / PWA** | 浏览器直玩 + 云同步（在线形态，远期） | 同一份前端静态部署 | 内核契约 |
| **微信小游戏** | Canvas/WebGL 渲染适配器，2D 版先行、3D 版探索 | 模拟内核移植到小游戏运行时，渲染层重写为小游戏 Canvas API；UI 层去 DOM 化 | 内核与渲染解耦；境内平台上线需评估相应资质与备案流程 |
| **桌面端** | Tauri 壳，可选上架 Steam / 商店 | Web 版打包 + 存档跨端导出导入 | Web 版 |
| **竞技排行** | 在线排行榜 + 回放校验（在线形态，远期） | 排行榜提交"结果 + 回放哈希"，服务端抽检重算 | 确定性内核 |

同一条主线在不同平台的卖点不同：**DSH 里它是插件，浏览器里它是网页游戏，微信里它是小游戏，桌面上它是正经买断制品**——但经济裁决与存档格式是同一个。

## AI 原生（贯穿，不设阶段）

> 注：本仓已收敛为纯单机，**不包含幕僚（AI adviser）运行时与代管桥**；以下仅是内容层的远期方向，不构成当前能力。

- **边界**：结算归内核（确定性规则），叙事归内容层（模板先行，LLM 可选）——AI 不碰账本
- **客户访谈 / NPC**：方向是"带信念区间的角色 + 先结算后叙事"，作为内容层模块探索
- **多 Agent 独立进场**：MCP Apps 宿主侧（dev-host 方向）让多个 agent 各自经营一家店、同场共存——agent 的实验场与围观者的乐趣是同一件事，「有趣和工作共存」

## 不做清单（说 no 和说 yes 一样响）

- ❌ 体力 / VIP / 通行证 / 抽卡式付费闸门——开源、免费、无账号是产品底线
- ❌ 开放世界 / 城市规模——一个办公室与一条街的边界守住
- ❌ MMO / 实时多人——单机深度 + 异步竞技排行，不做即时联机
- ❌ 全量重写 / 换引擎——绞杀式演进，每个切片独立可发布
- ❌ 未经来源审核的 AI 生成资产直接进正式包

## 治理

- 路线图调整走 issue / 讨论区提案；模拟内核的变更需要附带一致性测试
- 每个大项一个 tracking issue，落地后在本文档标记 ✅ 与证据链接
- 内容与模块的贡献规范随对应切片一起发布

---

*本文档是路线图的唯一事实源；里程碑完成后在对应条目标记 ✅，不另开新文档。*
