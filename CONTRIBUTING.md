# 参与贡献 · Contributing

欢迎！这个仓库是《活过第一年》（Still in Business）DSH 插件的上游主干。
我们尤其欢迎四类贡献：**模块与窗口**、**内容与事件**、**语言包**、**文档与测试**。

## 快速开始

```sh
git clone https://github.com/winston003/dsh-plugin-still-in-business.git
cd dsh-plugin-still-in-business
npm test          # 零依赖零构建，Node ≥ 24 直接跑
```

装进本地 DSH 实例试玩：`dsh plugin add <本仓库路径或 URL>`，重启宿主。
不配置任何环境变量就是单机模式（本地引擎 + 浏览器存档）。

## 仓库结构

```
index.js client.js                                插件桥接层（MIT）
browser/                                          游戏前端（AGPL-3.0）
  ├─ fw-economy.js fw-state.js fw-grid.js         模拟：经济/状态/网格
  ├─ fw-idea-career.js                            想法模型 · 创意实验室 · 侦察
  ├─ fw-title-slots.js                            标题槽位注册表（模块化切口）
  ├─ fw-features.js                               特性开关引导（部署配置 + 用户偏好）
  ├─ fw-i18n.js                                   多语言（词典 + 注册 API）
  └─ fw-scene3d.js fw-shell.css …                 3D 场景与界面
test/                                             测试（零依赖）
docs/                                             架构文档
```

## 贡献路径

### A. 模块与窗口

标题页入口与 dock 模块走**槽位注册表**：`browser/fw-title-slots.js`
（`FW_TITLE_SLOTS.add/visible/render/dispatch`）。新增入口 = 注册一个条目，
不要往硬编码模板里塞。要求：

- 条目带 `feature` 键（接入部署裁剪与用户开关）或明确说明为何常开；
- 视觉/文案改动同步 README 声明（描述必须与代码一致）；
- 附测试（注册表契约 + 行为断言）。

### B. 内容：行业、事件、场景

内容数据化（JSON + schema）在路线图上（见 ROADMAP.md「Next」）。
在该切片落地前，大颗粒内容改动请先开 issue 讨论，避免与主线漂移。

### C. 翻译 / 语言包

- 词典按语言拆在 `browser/fw-i18n-<lang>.js`（键 = 英文源串，值 = 译文；`{}` 为模板占位；
  合并式注入 `globalThis.__FW_I18N_DICTS__`，按需加载见 `fw-i18n.js` 头部注释）。
- 运行时注册：`FW_I18N.register(lang, dict)`。
- 收录门槛：主力词条 ≥ 2,000 或明确标注 beta；品牌词条（游戏名、导师名）
  统一为 Still in Business / Mentor，不使用上游品牌与人名。

### D. 文档与测试

- README 的每个声明都会被对照代码核验（包括数字）——改动行为请同步文档。
- 测试放在 `test/`，零依赖，`node --test` 直跑。

## 代码与文案规范

- 原生 ES modules / 经典脚本，**零依赖零构建**——不引入打包器与运行时依赖。
- 本仓是上游衍生分支：不得使用上游品牌（游戏原名、导师原名、logo），
  全部以 Still in Business / Mentor 指代；衍生链见 `browser/PROVENANCE.md`。
- 安全模型是硬边界：宿主准入门、静态资产白名单、fail-open 配置——
  改动前先读 README「安全模型」一节与 `test/host.test.js`。

## 提交检查清单

- [ ] `npm test` 全绿（Node ≥ 24）
- [ ] `node --check` 每个改动的 js 文件
- [ ] 行为变化同步了 README（含数字与端点清单）
- [ ] 新增入口/模块注册了 feature 键与测试断言
- [ ] 不含上游品牌、硬编码凭据、网络外呼（插件纯本地运行，不发起外部网络请求）

## 许可

- 桥接代码贡献以 **MIT** 授权；`browser/` 游戏前端以 **AGPL-3.0** 授权。
- 提交即表示你同意以上述许可发布你的贡献。
