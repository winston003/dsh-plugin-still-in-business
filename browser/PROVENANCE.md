# browser/ 来源与改动说明（PROVENANCE）

本目录是 **活过第一年（Still in Business）游戏前端**的随包分发副本，供单机模式在 DSH 内
直接运行（本地引擎 + 浏览器存档，无需后端）。

## 衍生链（真实来源）

```
tobeficv/founders-way          原版游戏（AGPL-3.0，© Felipe Callejas）
  └─ founders-way-zh           中文分支（AGPL-3.0，https://github.com/winston003/founders-way-zh）
      └─ 本仓 browser/         随包分发副本（上游代码的模块化整理 + 下述改动）
```

- `fw-three.min.js`：[three.js](https://github.com/mrdoob/three.js)，MIT License。

## 与上游的差异

本目录把上游的单文件前端整理为 `fw-*.js` 模块，并做了以下改动：

- `fw.html`：资产引用由根绝对路径（`/fw-*.js`、`/fw-shell.css`）改为相对路径，
  使本前端可挂载在插件的 `/fw` 路由前缀下；新增第一个脚本引用 `fw-features.js`。
- `fw-features.js`（**本插件新增**）：部署特性开关的引导脚本；插件在分发时于该文件
  前拼接 `window.__FW_CONFIG__` 配置行（由 `STILL_IN_BUSINESS_CONFIG` /
  `STILL_IN_BUSINESS_CONFIG_FILE` 生成）。不配置即全量开放。
- `fw-title-slots.js`（**本插件新增**）：标题页槽位注册表——内建条目与后续恢复模块、
  社区模块走同一注册/渲染/派发协议（`add/visible/render/dispatch`）。
- **i18n 词典恢复**（上游原版同源）：es / pt / fr / de 词典自上游恢复并做品牌清洗
  （"Founder's Way" → "Still in Business"、"Doc" → "Mentor"）；上游 it 词典仅 8 条，
  按上游本地化完成度口径未收录。浏览器语言自动识别（`pickLang`）一并恢复；
  社区语言包可经 `FW_I18N.register` 注册（zh 词典为本线维护版，未使用上游版）。
- **个人资料模块恢复**（上游原版同构）：`computeSkills` / `radarSVG` 骨架接线为完整
  模块（能力雷达 + 创始人 CV + 资金就绪清单），数据全部本地存取（`STORE + '-profile'`），
  无任何网络行为；挑战/每日计分通道留待对应模块恢复时接入。
- **provider 接缝保留**：前端保留上游的 provider 扩展点（`FW_SERVER` / `loadFromServer` 等约 7 处引用，均有 `typeof` 守卫、单机下不会执行）。本仓随附 Local（本地引擎），不随附任何远程连接器；需要在线/联机形态时由此扩展点接入。
- 消费点：`fw-operating-model.js`（`canOpen`/`syncSurfaces` 模块显隐）、
  `fw-content-mentor.js`（标题页入口按钮）、`fw-sim-world.js`（目标面板）按
  `FW_FEATURES` 开关收起对应入口；开关关闭时仅隐藏入口，不改经济逻辑。
- 品牌更名（**不改变任何运行行为**）：页面标题、标题页 logo、启动动画逐词、
  3D 招牌与运镜字幕、分享模板、制作名单与 i18n 词典键值统一更名为
  **Still in Business / 活过第一年**——按上游 TRADEMARKS.md 政策
  （"Forks must use a different name"）执行；原版署名在制作名单中完整保留。
- **表现层增厚（"让世界活起来"批次，2026-12-04）**：以下改动全部位于渲染/音频/文案等
  开放圈，**不改动经济结算与存档格式**（新增运行时对象 `FWX` / `FW_MEM` 均不入档）：
  - 角色姿态机（`fw-scene3d.js` `updateChar`）：士气/精力低落的垂头慢步、成单与发版的
    欢呼小跳举手、离职围观者停手转头（`fw-sim-world.js` `lookYawAt`）；
  - 创始人外出（`stepOut`/`stepBack` + `founderAway`）：跑验证测试时小人真的走出大门
    （隐藏），归来播报结果；读档时状态一致（`fw-state.js` `startProject`）；
  - 离职告别（`fire`）：按士气说告别词，周围同事冒反应 emoji；
  - 合成音频扩展（`fw-sound.js`）：连击成交音（五声音阶升调）、前台门铃（VIP/入职）、
    关门声、破产终止式（dirge）、Simlish 角色气泡微语调、办公室键盘环境音、雨天
    低通白噪雨声（`ambienceTick`，随音乐定时器驱动）；
  - 戏剧演出：事件弹窗情绪分级 `tone`（good/bad/crisis/choice → 色条 + 抖动 + 专属
    音效，`fw-windows.js` + `fw-shell.css`）；破产"熄灯"演出（`lightsOut`/`darkTick`：
    灯暗、屏幕熄灭、镜头推近、"现金烧光了"大字，随后才弹复盘，主循环无条件驱动）；
  - 环境表现（`fw-scene3d.js` FX 层）：雨天雨线粒子（LineSegments，避开室内）+ 行人
    打伞、鱼缸活鱼游动（不入合批）、咖啡机蒸汽、产出光点飞向白板、宕机当天屏幕
    花屏闪红（`scrErr` 材质，`FWX.outageDay` 运行时标记）；高 gfx 档启用蒸汽与光点；
  - HUD 微动效（`fw-hud-menus.js` + css）：顶栏现金/MRR/客户/估值数字涨跌脉冲、
    现金续航 <30 天琥珀呼吸边框、现金为负红色脉冲（`flowTick` 判定）；
  - 叙事层（`FW_MEM` 记忆环，由 `log()` 喂入）：员工闲聊 45% 概率聊最近 4 天真实事件
    （`MEM_CHATS` 模板）、每月 30 天月度旁白（`monthlyNote`：MRR 变化 + 本月亮点/坎坷）、
    人物卡"今日小记"（`personNote`）与 👀 Follow 跟随视角（`win:follow` + `followTick`，
    拖动/滚轮取消）；
  - i18n：上述新文案补充 31 条 zh 词典条目（含 `{}` 模板键），其余语言按既定策略回落英文。
  - 修复批次（创始人外出状态机，2026-12-04 晚）：`layoutChanged` 与 `startMeeting`
    此前会把外出跑测试的创始人拉回工位/拉进会议但不清 `hiddenOut` 标记，造成"名牌
    悬空、椅子空"的隐身人；现 `layoutChanged` 跳过外出者、`startMeeting` 不再拉人、
    `moveOffice` 重建后保持外出标记，并在 `Actor.update` 加自愈双保险（外出标记与
    测试状态不一致时立即纠正，兜住一切未知路径）；`startTest` 出门时补告别气泡与
    "创始人离开 N 天"的 toast。
- **活体市场（2026-12-04，本插件新增 `fw-citizens.js`）**：20 位具名市民影子名册（按存档 id
  确定性生成，独立 localStorage 键，不入存档）+ 流失真因归因（价格/质量/支持/对手，
  理由必须引用真实账本因子）。流失骰子一行未动；URL `?citizens=0` 关闭。日结钩子在
  `fw-economy.js`（typeof 守卫）。
- **破产复盘（2026-12-05，本插件新增 `fw-postmortem.js`）**：破产弹窗由一句安慰改为四块
  复盘（真实假设区间 / 死因 / 离场名单 / 教训）+「同一个世界再来一次」（种子重开）；
  `buildIdea` 新增 `own` 字段留存玩家自填数值。真相只在死后显示。
- **验尸官只提问（2026-12-05，本插件新增 `fw-coroner.js` + `fw-voice.js`，愿6）**：复盘
  改为"不给结论、只提问"——局末把 truth/prior/evidence 快照冻结进 FWX（不入档），候选
  问题池只引用存在的条目（假设键 / stress.tornado / lessons 时间戳 / real 记录），无钥匙
  按固定优先级出 3 问；BYO-key（`fw-voice.js`，OpenAI 兼容端点，localStorage 存配置，
  每局 3 次调用 / 12k 字符硬顶）可让 LLM 在池内挑 3 问并改写措辞，池外 ID 或丢失数字
  一律判非法并回退固定优先级。三问三答只进复盘单（`📋 Copy receipt`，`sib-receipt/1`
  JSON），跨局仅携带玩家自己写的话（"上一局你说"角卡，可关）。**同步删除原四块中的
  死因结论块与"What to take away"教训块**（建议=替玩家决策，与宪法冲突）；真相块折叠
  为可展开证据。回答不计分、不改变下一局任何初始条件。i18n：补 15 条 zh 词条（含 {}
  模板键），`test/coroner.test.js` 单测守卫（池引用/去重/校验/快照冻结/i18n）。
- **白板演信念（2026-12-05）**：`fw-scene3d.js` 白板由 MRR 折线改为 100 futures 结果分布
  （读已存档的 `S.idea.stress`，零计算），信号经 `FWUI.scene()` 投影。
- **存档同步自愈与可见化（2026-12-07，`fw-config.js` FW_SYNC 扩展）**：落盘失败批次回队
  + 指数退避自动重试（800ms 起步、15s 封顶；连续 8 次暂停自动重试、下次写入再试；
  4xx 明确拒绝不重试只提示）；STALE（另一视图推进过存档）覆盖写入前、连续 3 次失败、
  恢复成功三类状态经 `toast` 面板可见（typeof 守卫 + 30s 限频），不再只进 console——
  同机制 `fw-host.js`（MCP 面）已有角标+退避范本，本条把 DSH 面补齐（EGM 审核 K3-3）。
  新增 `FW_SYNC.state()` 观测点（failures/pending/baseRev）。存档格式、`store.set`
  唯一持久化出口与游戏逻辑均未改动；i18n 未加词条（提示文案为中文，已知取舍）。
- **市民离场演出（2026-12-05，本插件新增 `fw-scene-market.js`）**：流失的具名客户以街景
  轻量通道走出街口（每日 ≤3、同屏 ≤6，`?bodies=0` 关闭），不进 Actor 状态机。
- **傍晚夜景（2026-12-05）**：`fw-scene3d.js` 窗玻璃/灯具傍晚自发光（独立材质）。
- **货币口径（2026-12-05）**：内部数值统一人民币口径；`money()` 按语言分符号
  （非中文按 6.66 折算美元显示），输入侧 6 处成对换算。
- **最小仪器（2026-12-05，`fw-citizens.js` 扩展）**：离场展示/走出门/针对归因因子行动
  三类本地计数，随破产复盘导出一行读数；只读账本、不入存档。
- **新手引导停用（沿袭首次导入，2026-12-05 补记）**：上游的 15 步引导与主动弹窗提示在
  首次导入时有意停用（`fw-content-mentor.js` 保留原代码注释与调用点），理由当时未记录；
  B 类引导缺口由 lessons 逐课提示方案替代（规划中）。设置面板的 mentor 开关文案仍
  提及教程，为已知不一致。
- 注释保留（**不改变任何运行行为**）：源码里仍能看到整理过程中留下的
  `Layer …` / `Phase …` / `[已删: …]` 等结构注释，本次未做注释级清洗（已知收尾项）。
  游戏机制文案（含 i18n 词典的游戏条目）未改动。
- 未包含上游的 `ops.*`（运营/观测台）——那属于部署侧的运营工具，不属于玩家前端。
- 标识符说明：`fw-*` 文件名、`FW_` 前缀的浏览器全局变量、`/fw` 路由与
  `STILL_IN_BUSINESS_*` 环境变量是部署契约的一部分，与上游品牌无关，故保留。

## 商标

`Founder's Way`、其 logo 与导师角色 "Doc" 是 Felipe Callejas 的商标，**不受
AGPL 覆盖**；上游要求衍生分支使用不同名称。本衍生版因此以 **Still in Business /
活过第一年** 之名发布。原版署名见游戏内 Credits 与上游仓库
[tobeficv/founders-way](https://github.com/tobeficv/founders-way)。

## 许可

- 本目录代码按 **GNU AGPL-3.0** 发布（见 [LICENSE](./LICENSE)）；
  `fw-three.min.js` 上游为 MIT。
- 插件桥接代码（仓库根的 `index.js` / `client.js`）与本文件按 **MIT** 发布，
  见仓库根 [LICENSE](../LICENSE)。
- 游戏内 Credits 提供 **Corresponding Source** 链接（AGPL-3.0 §13 对网络分发的要求）。
- 上游的完整第三方声明见 [上游仓库的 THIRD-PARTY-NOTICES.md](https://github.com/tobeficv/founders-way/blob/main/THIRD-PARTY-NOTICES.md)。

## 升级流程

上游前端更新后：复制对应前端文件、重跑 `fw.html` 的相对路径改写与品牌更名、
更新本说明的改动清单、核对 `frontFiles` 白名单与 `test/manifest.test.js` 的
资产完整性守卫，一次性提交。
