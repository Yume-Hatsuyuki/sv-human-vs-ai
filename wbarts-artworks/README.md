# WBArts 独立卡牌插画索引

`artworks.json` 直接解析 [WBArts 的公开 cards_core.json](https://sva.hypd.asia/data/cards_core.json) 的 `textures` 字段。不猜测不存在的异画，不收录整卡截图、卡框、费用、名称、攻击或生命覆盖层；不会请求任何图片来生成索引。

```sh
python build-artworks.py path/to/cards_core.json --output artworks.json
```

也可用语音提取器的 `.wbarts-metadata/catalog.json`。文件按 WBArts 卡牌 ID 索引，保留 `base_card_id`、卡包、异画名、原始路径和可请求 URL。`base` / `evo` 是普通/进化；`skin1` / `skin1e`、`skin2` / `skin2e` 是第一、第二套异画及各自的进化状态。当前命名全部匹配 `data/textures/{card_id}{0..5}.png`。按目录字段收录，不能仅凭文件名推定另外的超进化插画存在。

## 实测

- 982 张卡有独立纹理，共 1,912 个不同路径：普通 982、进化 694、异画一 126、异画一进化 102、异画二 4、异画二进化 4。
- 对卡牌 `10001120` 的 [普通](https://sva.hypd.asia/data/textures/100011200.png)、[进化](https://sva.hypd.asia/data/textures/100011201.png)、[联动异画二](https://sva.hypd.asia/data/textures/100011204.png) 各打开一张，肉眼确认均为无费用、无名称、无攻防标记、无卡框的独立插画，Chrome 读到 PNG 848×1024。站内另有同画面的 `data/medium/*.webp`，页面样本为 640×773；它不是本索引所指原文件。
- 目录没有逐图尺寸；未实测的只记录路径格式，分辨率设为 `null`，不会统一填为 848×1024。没有批量下载或逐张请求图片，因此目录记录不等于验证过每条 URL 存活。
- HEAD 请求使用对局客户端 Origin。样本入口返回 302（私有缓存 60 秒，需重新验证），跳到内容哈希对象；最终返回 200 `image/png`，`public, max-age=31536000, immutable`。两跳均 `Access-Control-Allow-Origin: *`，最终对象 `Cross-Origin-Resource-Policy: cross-origin`。样本技术上可无凭据跨域引用、按需利用浏览器 HTTP 缓存。未从对局客户端实测重复命中，不保证所有路径和未来部署一致。优先用目录里的逻辑 URL，不推导未记录的哈希对象地址。未启用预取、缓存镜像或站外热链。
- [用户协议](https://sva.hypd.asia/terms)禁止影响服务的高频抓取；[免责声明](https://sva.hypd.asia/disclaimer)声明游戏图像归各自权利人。未找到公开的热链、镜像或再分发授权；CORS 与 HTTP 缓存设置不是使用许可。此目录仅索引公开路径，不包含图片文件。
