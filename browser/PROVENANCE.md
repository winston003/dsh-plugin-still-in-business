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
