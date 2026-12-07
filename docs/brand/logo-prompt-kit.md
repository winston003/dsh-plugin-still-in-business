# Still in Business · Logo 提示词包（ChatGPT 版）

> **状态（2026-12-03）**：最终方案已手绘落地——「还挂着的店招」，见 [logo-spec.md](./logo-spec.md)。
> 本文档保留为**方法**：想再开一轮方向、或者要把方案交给别的模型出草稿时用。
>
> 目标：让 ChatGPT 出**多个可选方案**（一轮 9 个隐喻 × 一轮 9 种画法 ≈ 81 个候选），
> 人只做两件事——挑，和重绘。最终产物落到插件市场需要的 `assets/icon-180.png`。
> 写作时市场快照：awesome-dsh-plugin 共 14,434 条条目，declared `icon` 的只有 2,684 条（18.6%），
> `fun` 分类 484 条里 146 条有图标（30%）。**其余卡片回退到作者 GitHub 头像**——这是最容易拿到的一次差异化。

---

## 一、先定三件事（不然模型会给你一堆通用图形）

### 1. 它出现在哪

| 位置 | 尺寸 | 约束 |
| :--- | :--- | :--- |
| 插件市场卡片 | 96 px 渲染，交 180×180 PNG | 方形、单图形、2 色以内 |
| DSH 侧栏入口 | **18 px** SVG | 只剩 1 个形状，笔画不能细于 1.5 px |
| 游戏标题页 | 组合标 | 可与 `STILL / in Business` 文字并用 |
| 之后：Web / 小游戏 / 桌面 | 任意 | 不做渐变、不做 3D、不绑定光效 |

**一条铁律：先过 18 px，再谈好看。** 一个 96 px 好看、18 px 糊成一团的标，等于没有。

### 2. 不要做什么（这是本游戏的产品论点）

游戏自己写了两句话，它们直接决定 logo 该反哪些俗：

> *"Still in business after a year."*
> *"Most real companies die from running out of money, not out of ideas."*

所以：**忌灯泡、忌火箭、忌独角兽、忌握手、忌上升箭头、忌心电图、忌 $ 硬币。**
这些是"创业"的通用符号，而且第一条就把本作的主题说反了——缺的不是点子，是现金。
市场里这些图标已经泛滥成默认头像级别，不构成识别。

### 3. 跟着游戏自己的配色

`browser/fw-shell.css` 里的调色板，logo 直接继承，卡片和游戏里才像一家人：

| 用途 | 色值 |
| :--- | :--- |
| 主墨色 | `#1F2A44` |
| 纸色 | `#F6F8FC` |
| 金（奖赏/进度） | `#E6B422` |
| 正绿 / 负红 | `#2A9D63` / `#D9533B` |

显示字体是 Pixelify Sans（像素风），正文字体 Nunito。**像素风是这个项目现成的、别人没有的资产**，
第 3 轮会专门试。

---

## 二、怎么用（ChatGPT 实操）

1. 新开一个对话，先把下面「品牌简报」整块粘进去，**这一轮先不要它出图**，它会回一句"明白了"。
2. 然后按轮次发提示词。模型每次可能只出一张，没关系——它是九宫格。
3. **全程留在同一个对话里**。换对话它就不记得风格约束了。
4. 它擅自加文字 / 阴影 / 渐变 / 手机样机时，别重写提示，只回一句：
   `Redo the same concept, remove the text, shadow and gradient, keep everything else identical.`
5. 想要更多同方向变体，用：`Same idea, same rules — give me 4 more variants that differ only in silhouette weight.`
6. 图到手**立刻下载原图**（别截图），文件名用 `SIB-<隐喻>-<画法>-v<n>.png`，后面挑的时候你会感谢自己。
7. 提示词文本本身也留着（存进 `docs/brand/`）——这是 AI 版权争议里唯一能拿出来的过程证据，见第九节。

---

## 三、第 0 轮：品牌简报（每次新对话先粘这一块，它本身不出图）

```text
ROLE: You are a senior identity designer at a small studio. You deliver a mark, not a picture.

PROJECT: "Still in Business" (SIB) — a DSH plugin that installs a business-simulation game.
The player runs one garage company for 365 days and survives on cash. The game's own line:
"most real companies die from running out of money, not out of ideas."

WHERE IT LIVES: a plugin-market tile drawn at ~96 px, an 18 px sidebar glyph, and a title
screen. Later: a web page, a WeChat mini-game, a desktop build. Design for the smallest.

MOOD: a weathered survivor — warm, honest, a bit scrappy, quietly proud. NOT startup hype,
NOT corporate consulting, NOT a cutesy mascot.

STYLE RULES (hard):
- flat vector, max 2 colors, no gradients, no shadows, no glow, no 3D, no mockups, no photo texture
- one centered mark, plain white background, one square canvas, mark inside ~70% of the frame
- no words or letters in the mark (digits only where a concept explicitly asks for them; the
  wordmark is set later by a human)
- the silhouette must read at 96 px and still be legible at 18 px

PALETTE (one per concept):
A) ink #1F2A44 on paper #F6F8FC
B) gold #E6B422 on ink #1F2A44
C) single ink #1F2A44 on white

FORBIDDEN IDEAS: lightbulb, rocket, unicorn, handshake, trophy, upward chart, ECG heartbeat,
dollar-sign coin, brain, gear, infinity loop.

BANNED STYLES: "in the style of <any living designer or brand>".

Rule of thumb for every concept: if it is the first icon anyone would draw for "business" —
a house, a chart, a briefcase — it is too generic for this. If it needs an arrow to explain
itself, delete the arrow.

Acknowledge the brief in two sentences. Do not generate an image yet.
```

> 为什么要"先确认再出图"：直接要图，模型倾向于一次堆风格；先让它复述约束，后面九宫格的漂移会小很多。

---

## 四、第 1 轮：九个隐喻（一图九格，这是"多方案"的第一层）

```text
Generate ONE image: a 3×3 contact sheet with nine different logo concepts, equal square
cells, thin light-gray grid lines, no captions, no numbers, no text anywhere.

All nine obey the brief above and are rendered in the SAME flat 2-color style, so that only
the IDEA differs. Row-major order:

1. a hanging shop sign, slightly crooked, on a small chain
2. a rubber stamp / seal, ink edge slightly uneven, a negative-space tick inside
3. a small doorplate with "365" pressed into it — set the digits as chunky geometric shapes
4. a key on a keyring (the lease you keep paying)
5. an open cash drawer / till with a coin slot
6. a lifebuoy with one patch and visible stitches
7. a burnt-down match that is still lit
8. one continuous roofline that steps up, drawn as a single stroke
9. a strip of gaffer tape patching a crack

Per cell: mark centered, ~70% of the cell, one flat background, no shadow, no extra props.
Each concept gets exactly one idea. If a concept needs a letter to work, drop the letter and
keep the shape.

If nine cells at once start to degrade, produce three images of three, keeping the identical
rules, and keep the same order.
```

**这九个不是随便凑的**，它们各自对应游戏里真实存在的一条机制（租约、现金抽屉、门牌地址、营业吊牌、修补求生），
所以玩家看到会"认得"，而不是"又一个创业图标"。

| # | 隐喻 | 它说的那句话 | 风险 |
| :--- | :--- | :--- | :--- |
| 1 | 营业吊牌 | 我们还开着 | 和"店铺图标"太近，侧栏现有图标就是遮阳棚 |
| 2 | 幸存印章 | 年检过了，仍有效 | 印章靠文字立住，可能要后配字 |
| 3 | 门牌 365 | 一年了，还在同一个地址 | 两个数字在 18 px 会糊 |
| 4 | 钥匙串 | 租约还在续 | 想表达"付得起房租"，得靠语境 |
| 5 | 收银抽屉 | 钱还在柜里 | 容易滑向"零售"，而非"经营" |
| 6 | 补丁救生圈 | 靠着补丁漂着 | 偏"获救"，情绪是负的 |
| 7 | 半截火柴 | 跑道快烧完了，但还亮着 | 诚实，但"烧钱"是负联想 |
| 8 | 屋顶线 | 从车库到街面 | 太容易变成通用折线图 |
| 9 | 胶带补丁 | 拿胶带粘着也活着 | 草根感足，精致度低 |

---

## 五、第 2 轮：定方向后，九种画法（"多方案"的第二层）

挑 2–3 个隐喻，每个都跑一遍这个。**同一个想法，只换画法**——这样你比较的是风格，不是想法，
决策会快很多。

```text
Keep concept #<N> from the sheet — the same idea and silhouette logic — and redraw it nine
times in a 3×3 sheet, one rendering style per cell, nothing else changed:

1. bold geometric flat, 2 fills only
2. mono-line, uniform 6-unit rounded stroke, no fill
3. pixel art on a 16×16 grid, nearest-neighbor, no anti-aliasing, scaled up crisply
4. negative space: the mark cut out of a solid rounded-square tile
5. sticker: thick white keyline around the mark, one color only
6. circular emblem / badge, mark centered inside a ring
7. single-color stamp impression, rough ink edges, still vector, still flat
8. two-tone with one 45° hatch band, no gradient
9. oversized crop: the mark so large it bleeds out of the square

Same palette family, white background, no text, no captions, no shadows.
Cell 3 (pixel) matters most: it must survive being 16 px wide.
```

> **认真考虑第 3 格。** 市场里 96 px 的卡片绝大多数是渐变圆角 + 一个通用物件；
> 一个 16×16 的像素标在这个货架上几乎不可能被误认，而且它天然满足 18 px 侧栏、
> 和 Pixelify Sans 标题同源、将来上微信小游戏和 Steam 都不违和。
> 像素风的唯一代价是"显得不严肃"——但这是个经营游戏，不严肃正好。

---

## 六、第 3 轮：96 / 18 px 与反白压力测试（挑完再跑，淘汰率很高）

```text
Take the winning mark and make ONE 2×2 sheet:

top-left:     the mark large, on paper #F6F8FC
top-right:    the same file scaled to 96 px, centered in a large empty area
bottom-left:  the same file scaled to 18 px, sitting on a light-gray UI bar (#E9EFF8)
bottom-right: inverted — paper-colored mark on ink #1F2A44

Do not redraw the logo differently in any cell. Scale it. No captions, no arrows, no device mockups.

Then answer in text, not in the image:
1. which single element is lost first at 18 px, and what should be deleted to fix it
2. whether the inverted version still has the same weight, and if not, which shape needs thickening
3. the one place where the mark is thinner than 1.5 px at 18 px
```

第二条最容易被忽略：反白之后细笔画会"发胖"，一个正面好看的标经常在深色界面里糊掉。
DSH 有浅色/深色两套主题，这条早晚要过。

---

## 七、第 4 轮：组合与字标（**别让模型写字**）

图像模型写 "STILL IN BUSINESS" 几乎一定出错（多字母、少字母、字形崩）。
正确做法：**让它只排版式，字你自己打。**

```text
Layout only, no lettering. Design a horizontal lockup of the mark plus an empty text zone.

Left: the mark at ~1.4× cap height. Right: a blank rectangle where the words
"STILL IN BUSINESS" will be set later. Show two options side by side: one-line and two-line.
Draw the guides: x-height, baseline, and clear space = one mark-width around the whole lockup.
Ink #1F2A44 on paper #F6F8FC, flat, no shadow, no sample type, no placeholder letters.
```

字怎么定，单独问它（这条不出图，出的是一段判断）：

```text
Do not draw. Describe three typographic directions for the words "STILL IN BUSINESS":

a. a sturdy grotesque, slightly condensed caps, tracking +4%
b. a slab with warm rounded serifs
c. a bitmap/pixel face on a 5×7 grid

For each: what it says about the brand, where it fails at 96 px, and name one open-licensed
font that fits (state the license). Then pick one for a plugin-market tile and defend it in
two sentences.
```

我的预判：`a` 最稳，`c` 和像素标同源但小字会牺牲可读性，`b` 适合"老店"叙事但和 DSH 界面不像。
最终字标建议手工排：单行、全大写、字距略松，`STILL IN` 用墨色、`BUSINESS` 用金色，一句读完重音落在最后一个词上。

---

## 八、第 5 轮：让它当评委（不出图，专治"我挑花眼了"）

把九宫格或入围的 2–3 张一起发过去：

```text
Do not generate an image. Act as a brand critic who has reviewed ten thousand open-source
plugin icons. Here is my shortlist (attached). Score each 1–5 on:

1. reads as ONE silhouette at 96 px
2. survives 18 px as a sidebar glyph
3. owns an idea no other plugin icon has (that shelf is full of gradients, whales and pets)
4. says "survived a year on cash" without any words
5. safe distance from the upstream Founder's Way logo and its mentor character
6. reproducible by hand in 2 flat colors, in SVG, with no gradients or masks

Then: name the top 2 with one line of reasoning each; for the top 1, list the three changes
that buy the most clarity; list every element that should be deleted.
Be blunt. I would rather throw away a drawing than publish a forgettable one.
```

---

## 九、第 6 轮：落地成 SVG（要"难不住人"的草稿，不是炫技）

```text
Reconstruct the chosen mark as one hand-authored SVG:

- a single <svg viewBox="0 0 512 512">, no <text>, no filters, no clip-path, no embedded images
- at most 2 fill colors, even-odd fill for negative space
- coordinates on an 8-unit grid, minimum stroke 16 units at this size
- one comment line stating the grid, the optical center, and the clear-space value

Then output a short construction spec: grid, corner radii, stroke widths, spacing ratios.
I will redraw this in a vector editor, so optimize for being easy to redraw, not for being clever.
```

它给的 SVG **不要直接用**。目的有两个：拿到几何参数（半径、角度、留白比例），以及逼它把
"这张图到底由几个形状组成"说清楚——这句话往往直接告诉你怎么手工重绘。

---

## 十、人肉选型：六道闸门（任何一道不过就换）

1. **眯眼测试**：缩到 18 px，眯眼看。只剩一个形状且认得出 → 过。
2. **反白测试**：纯黑底反白后，重量感不变 → 过。
3. **两色测试**：转成纯黑白，中间调全没了还成立 → 过。
4. **猜谜测试**：给一个没玩过的人看三秒，问"这是干嘛的"。答"开店/做生意/活着" → 过；答"医院/健身/游戏机" → 换。
5. **距离测试**：和 Founders Way 的 logo、Doc 角色放一起，一眼能分开 → 过（这条不过，合规直接死）。
6. **五年测试**：这图形 2031 年看会不会土？门牌、印章、像素、屋顶线耐久；3D 渐变、玻璃拟态、AI 光效三年就旧。

---

## 十一、落地清单（选完照着改，一步不多）

| 动作 | 位置 | 说明 |
| :--- | :--- | :--- |
| 母版 | `assets/brand/mark.svg` | 手工矢量，2 色，64 网格 |
| 市场图 | `assets/icon-180.png` | 180×180，PNG；市场按 ~96 px 画，方形最清楚 |
| 高清 | `assets/icon-1024.png` | README / 商店详情页用 |
| 组合标 | `assets/brand/lockup.png` / `-dark.png` | 横版，字标见规格第 6 节 |
| 市场截图 | 仓库根 `screenshots.json` | 1–8 张相对路径，已有 4 张截图可直接列 |
| README 首屏 | `README.md` 顶部 | 组合标 + 一句中文定义，别只放四张截图 |
| 侧栏图标 | `client.js` 的 `Icon()` | 18 px 简化版 `<path>`，替换现在的遮阳棚线稿 |
| 标题页 | `browser/fw.html` 的 `.tlogo` | 图形 + `Still / in Business` 并置 |
| 许可证 | `NOTICE` | 加一行 logo 出处（见下节） |

市场条目（`data/plugins/winston003__dsh-plugin-still-in-business.yml`）：

```yaml
url: https://github.com/winston003/dsh-plugin-still-in-business
name: winston003/dsh-plugin-still-in-business
category: fun
description:
  en: 'One-line, accurate, ends with a period.'
  zh: '一句话，以句号结尾。'
icon: https://raw.githubusercontent.com/winston003/dsh-plugin-still-in-business/main/assets/icon-180.png
```

硬规则（来自 [contributing.md](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)）：

- `icon` 必须是 **GitHub 托管的位图**，`png`/`jpg`/`jpeg`/`webp`；**SVG 和第三方图床一律拒收**。
- 市场卡片约 96 px 显示，**方形图最清楚**；不写 `icon` 就回退到你的 GitHub 头像。
- 截图写在自己仓库的 `screenshots.json` 里（1–8 张、相对路径），改图不用再提 PR。
- 一个 PR 只加一个文件；`category` 目前这位游戏插件用 `fun`。

---

## 十二、合规：三件必须做的事

1. **上游商标（硬约束）。** `refs/founders-way/TRADEMARKS.md` 原文：
   > *"If you fork the game, rename it and **replace the logo** before you publish it."*
   本项目已更名为 Still in Business / 活过第一年；**logo 也必须换掉**，并且不能出现 Founder's Way
   的 logo、启动动画，也不能沿用导师 "Doc" 的名字与形象。提示词里已经把"和上游保持距离"写成评分项（第 5 节第 5 条）。
2. **AI 生成物的版权边界。** 纯 AI 生成的图像在不少法域拿不到著作权保护（人类作者原则）。
   本项目是 MIT + AGPL 开源，风险可控，但要做两件事：
   - 保留提示词与过程记录（就放这个文件旁边），
   - **最终 SVG 由人手工重绘**——选择、编排、重绘这三步是人类贡献，也是这份资产能主张权利的部分。
   别在 README 里吹"独家原创设计"，也别去注册商标后声称纯人工作品。
3. **别抄风格。** 提示词里不写"某某设计师/某某品牌风格"，不把第三方 logo 贴给它当参考；
   否则产出的相似度风险由你承担，而市场维护者会真的点开来看。

`NOTICE` 里加这一行即可：

```text
Logo: original mark created for this fork; the upstream Founder's Way logo, splash
animation and the mentor character "Doc" are not used (see upstream TRADEMARKS.md).
```

---

## 十三、一句话总结

**先用九个隐喻找到"说的是什么"，再用九种画法找到"长什么样"，然后让 18 px 淘汰一半，
最后人手工重绘成一个 2 色的 SVG。** 市场里只有 18.6% 的插件有图标，这一步做完，
你的卡片就已经赢在起跑线上了。
