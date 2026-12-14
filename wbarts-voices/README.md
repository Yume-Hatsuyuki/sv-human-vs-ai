# WBArts 卡牌语音索引

来源：[WBArts](https://sva.hypd.asia/) 的公开卡牌库。只读取 JSON 元数据；没有下载、镜像或分发音频。不使用登录、令牌、代理绕行或未公开接口。WBArts 的[用户协议](https://sva.hypd.asia/terms)禁止高频抓取影响服务；默认不并发，所有请求（含重定向）至少间隔两秒，遇到拒绝或限流即停止，不自动重试。

## 复现

Python 3.9+。不要求额外依赖；环境已安装 `requests` 时会自动复用 HTTPS 连接以提速。

```sh
python extract-voices.py --limit 10 --output sample
python extract-voices.py --output .
python extract-voices.py --offline --output .
```

默认快照目录 `.wbarts-metadata/` 用于续跑；不提交它。使用新目录（`--cache .wbarts-metadata-new`）更新整个站点快照，保存不同版本。不要并行启动多个实例。只看到部分资料时，数据标为 `partial`，不得当作没有语音；正常 404 与尚未请求分别可见。保留目录与详情的来源地址、重定向最终地址和内容哈希。

## 数据

- `voices.raw.json`：WBArts 原始语音项、音频路径、语言、卡面版本、触发和分组字段，在保留范围内不改写原始字段；不复制无关的卡文、风味文本或社区录入的台词。台词从独立的 `/api/voice-lines/{card_id}` 按卡提供，单卡验证表明它返回槽位台词及语言覆盖，不是音频索引。
- `voices.json`：`cards[card_id].variants[variant][language][slot]`。只导出 `jpn` 音频，不纳入英语或其他音频。WBArts 将各语言放在同一个详情响应，因此过滤发生在本地。多语言触发名、原始标签与分组仍保留，它们不代表其他语言音频。URL 根据 WBArts 站根解析；`source_fields` 保留原词条及相对路径。一个 URL 可对应多个槽位；统计分别计算槽位条目和不同 URL，不合并触发条件。
- `voice_triggers`、`voice_groups` 原样保留。前端用 `play_pair_*`、`play_cross_*`、`play_token_*` 区分联动槽。对每个槽保留其条件和所属分组，分组未合并的原始条目依然存在。源字段可以表达指定同伴在场、己方场上、两位同伴同时在场、排除异画等条件；条件缺失时保持缺失，不推测游戏内部优先级。覆盖率以 WBArts 公开目录为分母，不代表游戏客户端全资产。

## 跨域及缓存

以对局客户端的 Origin 对一个公开日语 MP3 作 HEAD 测试（未下载音频）：入口 302，`Cache-Control: private, max-age=60, must-revalidate`；最终对象 200 `audio/mpeg`，`Cache-Control: public, max-age=31536000, immutable`，`Accept-Ranges: bytes`。入口和目标都返回 `Access-Control-Allow-Origin: *`，最终对象返回 `Cross-Origin-Resource-Policy: cross-origin`。该样本的响应头支持无凭据跨域访问和浏览器按需缓存，未实测浏览器播放、206 或重复访问命中，也不代表整个站点、所有音频或第三方镜像的表现。先使用浏览器 HTTP 缓存；不预取全量文件，不假设 HEAD 或 206 可直接拿去做离线缓存，不把示例哈希 URL 硬编码为永久地址。跨域接入和再分发应分别确认站方与权利人许可，技术可行不等于获得授权。

## 本次目录核对与样本

首页加载 `data/cards_core.json`。公开的 `data/cards.json` 含相同批次的 982 张卡，但扩充的是卡牌文案而非音频路径。`data/cards_stubs.json` 的 78 个 ID 本次全部已在核心目录内；与前端的按 ID 合并规则一致，不重复计入。对同时有普通详情和官方预览详情的公开样本 `11001110` 比较，普通详情包含音频、联动及触发字段，官方预览详情没有相同的语音覆盖。全量统计以两份成品的 `stats` 为准。在全量获取完成前，不能把样本结果当成覆盖率。

单卡验证：`10461210` 的日语提供普通打出与启动槽。`11001110` 的详情提供 2 条日语联动槽触发记录。对这两个样本验证了字段保真和 URL 解析。

## 独立语音状态和异画

`python build-voice-states.py voices.json --output voices.states.json` 从标准化映射生成反查表，不请求网络。普通打出、攻击、破坏、启动、进化、超进化和站点记录的专用槽都保留。使用 `by_slot[slot]` 读取去重卡牌数、卡牌/异画条目数、音频条目和去重地址；使用 `by_card[card_id]` 查询每张卡有哪些卡面和专用槽；使用 `by_variant[variant]` 比较异画覆盖。

- `evolve`／`super_evolve` 指进化动作瞬间。若站点提供 `evo_attack`、`evo_destroy` 等，才计作进化后动作的单独槽。缺槽不代表一定沿用普通语音。
- 显式对照项只比较地址：同址、异址、缺普通槽或缺专用地址。异址不证实音频内容不同，未下载音频进行对比。对异画另比较与基础卡面同槽位的地址。
- 触发条件不从路名反推。沿索引回到 `voices.json` 的 `voice_triggers` 与 `voice_groups` 保存原始条件和分组；索引也列出只在触发数据中出现、无任何日语音频槽的键。

## 本次结果

- 公开目录 982 张：成功读取详情 982；未请求 0；404 0。
- 有日语音频 892 张；已读取详情但无日语地址 90 张。
- 日语音频条目 5537，不同音频地址 5517。导出只含日语音频地址。
- 来源触发记录 812；有联动槽名但没有对应触发条目的卡牌/槽位 0 组。
- 特殊槽条目：cross 9、pair 851、token 55。

| 槽位 | 卡牌数 | 音频条目 | 去重地址 |
| --- | ---: | ---: | ---: |
| `play` | 873 | 991 | 987 |
| `attack` | 694 | 800 | 796 |
| `destroy` | 694 | 800 | 796 |
| `evolve` | 693 | 798 | 794 |
| `super_evolve` | 693 | 798 | 794 |
| `evo_attack` | 27 | 27 | 27 |
| `evo_destroy` | 21 | 21 | 21 |
| `act` | 16 | 18 | 18 |
| `skill` | 108 | 125 | 125 |
| `play_enhance` | 50 | 60 | 60 |
| `play_sky` | 10 | 13 | 13 |
| `play_super_sky` | 10 | 11 | 11 |

异画和其他原始槽位完整明细见 `voices.states.json`。
