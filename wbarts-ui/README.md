# WBArts 与 Shadowverse: Worlds Beyond 公开卡牌 UI 索引

2026-12-14 核对。这里存的是来源、地址和验证结果，不含任何图片。不登录、不访问客户端包、不枚举未知路径。只记录在公开页面、CSS 或 JavaScript 中出现的资源，或可由明确的前端映射生成的地址。命名规则不是对所有文件逐一验证的保证。

## 找到了什么

| 来源 | 资源 | 判定 |
| --- | --- | --- |
| [WBArts 卡牌合成器](https://sva.hypd.asia/static/js/gamecard.js) | 12 个 `frame2d_{follower,amulet,spell}_{bronze,silver,gold,legend}.png` | 按卡牌**类型 × 稀有度**选框，不按职业或进化状态选框。实测随从铜、护符金、法术虹均为 512 × 512，有透明像素。这是矩形卡面框，不是战场圆拱框。 |
| WBArts 卡牌合成器 | 8 个 `card2d_class_icon_{0..7}.png` | 与边框分开绘制。中立样本 130 × 130，带 alpha。 |
| [WBArts 前端映射](https://sva.hypd.asia/static/js/state.js) | 8 个职业 SVG、11 个费用 WebP | 网站筛选素材，与卡面图标分开。费用 1 样本 90 × 90，有透明像素，数字已在图中。 |
| [WBArts 样式](https://sva.hypd.asia/static/css/style.css) | 稀有度圆点、费用／攻击／生命方形徽章 | CSS 画底，文字通过 DOM 渲染，不是官方游戏贴图。 |
| WBArts 卡牌合成器 | 卡名、PP、攻击、生命数字 | Canvas 按卡数据填字。三个边框样本的左上绿底已画在框中，随从铜框的攻击蓝底和生命红底也在同一张框图里。没找到这些**空底**各自独立的公开地址。 |
| [官方卡牌库](https://shadowverse-wb.com/en/deck/cardslist/) | 8 个职业 SVG、11 个费用筛选 PNG（0–9、10+） | 官方**网站**素材。职业中立样本 `viewBox=0 0 270 412`；费用 1 PNG 为 90 × 90、有透明像素，数字已在图中。普通卡牌图片则是带框带数字的成品，浏览器查看的三张为 530 × 687。 |
| [官方战斗指南](https://shadowverse-wb.com/en/system/cardbattle/battle/) | 7 个状态图标，每个桌面／移动各一个 PNG 地址 | 独立文件，不是图集。含亡语、必杀、吸血、土之印、启动（Engage） 等，JSON 保留原始英文标签。桌面亡语样本 38 × 38、有透明像素。未验证两个平台的每个图标尺寸相同。 |
| 官方战斗指南、[官方周年活动](https://anniv.shadowverse-wb.com/en/) | 战场说明合成图、周年卡背宣传图 | 仅作参考，未验证为可独立复用的战场层或卡背纹理。不将合成素材当成独立图层。 |

## 图集和缺口
 
官方战斗指南还引用 12 张高亮叠层（含手牌、战场、进化点／超进化点等指示）。实看战场层为 1760 × 990 透明 PNG，只含定位框和标号，而不是战场边框或 HUD 零件。总计 95 条记录，其中 72 条为独立位图或 SVG 地址，其余为参考图、指南叠层或网页绘制条目。

在核对的公开站点页面和前端映射中，没找到战场随从圆拱框、护符战场框、进化／超进化框、独立吟唱倒数底图、可用默认卡背或完整卡背清单，也没找到对应战场 Sprite Atlas 坐标表。不要将结果外推为游戏包里不存在这些素材。

`sprite_rect_px: null` 表示没有源图集裁切坐标。WBArts 合成代码的 `GC`／`GC_FULL` 是 **391 × 512／782 × 1024 的输出画布**；`dx/dy/dw/dh` 是放置整张图片的目标矩形，不是源图上的切片。费用和攻血的 `cx/cy` 是文字锚点。其闪卡 WebGL 材质另有 [foil 索引地址](https://sva.hypd.asia/data/foil/index.json)，前端用它映射卡图材质，不是公开战场 Sprite Atlas。官方战斗页 CSS 的角花纹也只装饰网页内容框。

## 样本、跨域与缓存

共验证 9 个样本。PNG／WebP 用解码后的实际 Alpha 范围判断是否含透明像素；SVG 记录原始尺寸属性与 viewBox，不把 viewBox 当像素尺寸。只对样本填写实际尺寸、透明度及响应头，其余保留 `null`。

- WBArts 五个样本用对局客户端 Origin 请求。入口 302：`private, max-age=60, must-revalidate`；最终对象 200：`public, max-age=31536000, immutable`；两跳均返回 `Access-Control-Allow-Origin: *`，最终对象允许跨域嵌入。索引用逻辑地址，不依赖某次重定向的对象哈希。这里验证的是响应头，不声称实测了重复访问缓存命中。
- 官方四个样本返回 200，但没有 `Access-Control-Allow-Origin` 或显式 `Cache-Control`；费用和状态样本有 ETag。普通跨域图片显示与读取 Canvas 像素不是一回事；别假定官方图可用 CORS 读取，也别假定存在一年强缓存。

## 许可与复现

[WBArts 用户协议](https://sva.hypd.asia/en/terms)明确禁止影响服务的自动抓取，并保留相应权利。[官方内容指南](https://shadowverse-wb.com/en/guideline/)与 [Fan Kit](https://shadowverse-wb.com/en/special/fankit/)是有条件使用而不是开放素材授权。Fan Kit 允许的使用受用途、署名、非收费和不得修改等条件约束，不能自动延伸到官方网页素材、WBArts 图片或游戏客户端资源。公开可访问和 CORS 响应不是热链、裁切、再分发或接入项目的许可。

```sh
# 默认只读取公开 HTML/CSS/JS，不请求图片。Python 3.9+。
python extract-ui-assets.py --output ui-assets.json

# 可选，仅验证固定九个样本；需要 Pillow，图片只读入内存，不写入磁盘。
python extract-ui-assets.py --verify-samples --output ui-assets.json
```

仅串行访问，所有请求（含重定向）至少隔两秒，遇到 HTTP 错误即停，不自动重试。可用 `--snapshots` 重新解析保存的源码，配合 `--local-samples` 做离线复验。源文本 SHA-256、样本响应头与字段判定在 JSON 里。样本图片不在仓库内。
