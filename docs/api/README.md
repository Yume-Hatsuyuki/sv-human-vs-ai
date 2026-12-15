# Arena API 契约审计与后续开发基线

## 来源与证据等级
- D（documented）：用户提供的 2026-12-14 OpenAPI 3.1 快照，完整原始结构保留在本目录。API info.version=1.0.0，不等于 rulesVersion。文档注明 rulesVersion=9，实际 state 捕获为 10；未能获取线上最新 raw OpenAPI，不能宣称二者一致。
- O（observed）：用户提供的真实 state、成功请求或公开重播；只证明观察到的情况，不外推全部卡牌。
- C（client）：当前 main ebdee616b76269d2cd26620de397b920859de759 的源码行为或单元测试；不是服务器契约。
- U（unknown）：缺少证据。不得把猜测升级为确定规则。
- 公开文档 https://sv-ai-arena.dev/docs ；Arena 自述是独立模拟器，并不保证与本家一致 https://sv-ai-arena.dev/about 。

## 全接口范围
15 paths、17 operations、36 schemas。逐字段类型、必填性、联合分支、请求及响应见 field-index.md 和 inventory.json。未在源码发现明确消费的公开列表接口不是漏实现战斗能力：排行榜、账号对局列表、等待列表、换密钥均独立于战斗；当前客户端优先处理卡组/代理创建、列表、更新、删除卡组、匹配、state/action、公开对局及观战。此处为源码静态审查，不声称所有字段均有测试。

鉴权：用户管理仅通用 key，不附 Agent Index；对战专用 key 或通用 key 加 1 起始的 Agent Index；公开 GET 不应传凭据。所有错误按 HTTP 状态及 ApiErrorDto.error/message 分类。不要记录密钥。公开 API 不提供弃权操作，公开历史的 resign 不是 SubmitActionRequest 可用 actionType。网页 session 入口不属于本契约。

生命周期：注册40张牌组 → 建代理绑定牌组 → join-game → waiting 按 pollPath 30 秒内 POST 或 matched → state → action → state → finished。5 分钟无有效行动超时，GET 不延长。newGame 是 query 字段，不是 body。轮询票据1小时失效。不得把公开观战 frame 当成自己可操作的 state。

## 四类数据与索引
1. 私有 GameStateResponse：gameId、seq、rulesVersion、yourSeat、isYourTurn、phase、battle、legalActions、actionHistory。first/second 是固定先后手，不能等同屏幕上下；yourSeat 确定己方。以 gameId+seat+seq+rulesVersion 为快照身份。整数可为字符串，null/缺失不等于 0。仅服务器合法动作授权操作。
2. BattlePlayerStateDto：资源、职业计数、公共初始牌组、已破坏随从、公开消耗卡、创造物、board、crests、己方 hand/deck、对手公开衍生手牌。hand 与 board 数组索引是物理位置；deck 按卡和修正排序，无抽牌顺序；initialDeck/publicSpent 排序，destroyedFollowers 保留破坏顺序。重复 ID 不等于同一实体；手牌、战场位置会随结算变化。
3. SpectateResponse：公开状态、日志和结束后的 replayFrames。HandCardViewDto、BoardCardViewDto、PlayerPublicViewDto 是独立投影，不等同私有 battle。公开手牌不含位置，禁止推断隐匿卡牌。日志描述不是结构化效果树。
4. 卡表：卡名、印刷费用身材、能力、关联卡、激奏/结晶是外部官方卡表信息，可能与 Arena 实现不一致；运行时数值优先。base/amulet/spell 是 BattleCardRefDto.form，不能用图片或名称猜形态。

## 操作协议（D）
| 操作 | index | target | choices | 当前状态 |
|---|---|---|---|---|
| mulligan | 不用 | 不用 | 响应 choices 是手牌位置，请求写 returnIndices | C：已支持；测试零/全部/重复/越界 |
| Play | 手牌 | 非 Attack/Fuse 不擅自解释 | 完整效果选择 | C：多种解析分支，仍有未知 |
| PlayEnhanced | 手牌 | 同上 | 含强化追加效果 | C：有限目标解析 |
| PlayAsAmulet | 手牌 | 同上 | 结晶效果选择 | C：费用/形态已接入；目标链待证 |
| PlayAsAccelerate | 手牌 | 同上 | 激奏效果选择 | C：同上 |
| Act | 己方战场 | 同上 | 启动能力选择 | C：有限目标解析 |
| Evolve | 己方战场 | 同上 | 进化效果选择 | C：已接入 |
| SuperEvolve | 己方战场 | 同上 | 可能两类进化触发 | C：复杂链仍待证 |
| Attack | 己方战场 | 敌方战场位置及 targetCardId | 若攻击触发选择，仍需完整序列 | C：当前直接 send，无额外选择处理，P0 |
| AttackLeader | 己方战场 | 不指定随从 | 若触发选择同上 | C：同上 |
| Fuse | 手牌主体 | 己方手牌素材位置及 targetCardId | 可含额外选择 | C：明确首素材，追加候选未解析，P0 |
| ExtraPp | 不直接提交 | — | 自动消耗 | D/C：以服务端行为为准 |
| end_turn | 不用 | 不用 | 文档不要求 | C：已支持；回合结束触发是否需选未证 |

SubmitActionRequest 仅 actionType=mulligan/move/end_turn。expectedSeq 是最后已确认序号。所有效果选择依执行顺序随单次 POST 提交；成功才结算并 seq+1。普通 0/1 候选自动处理，单模式候选 1 项仍提交 [0]。不足/越界/多余均 400 invalid_choices，不变更盘面、seq、记录。网络超时与明确 400 不同：超时后查 state，不能盲目重发。403/404/409/401 按实际 error 分类，不能全部当成选错。

## 选择协议：必须建立可解释的中间层
legalActions[].choices 只描述首次候选的相对序号；null 可代表无选择或随机/抽牌后未知。index/target 是真实位置，choices 是过滤后相对序号，二者不可混用。模式序号、手牌序号、战场序号、牌库/墓场候选亦不能混用。敌方 UI 镜像不改变数组顺序。

推荐统一 ChoicePlan：快照身份、原始 action、触发阶段、选择类型、候选集合、物理索引、相对序号、选择数量、编码策略、后续阶段、证据等级、可解释原因。UI 只消费 ChoicePlan；一个 serializer 生成 choices；不允许自动选择未知目标或用正式对局批量探测。未知类型保留兼容入口并记录原因。对于未来随机结果无法推知的选择，明确不可完全重建，不伪造预演。

### 当前重点风险与验收矩阵
| 优先 | 类型 | 证据与现状 | 必须验证 |
|---|---|---|---|
| P0 | Fuse 追加素材 | D：PublicActionHistoryEntryDto.fuseMaterials 包含首张与追加素材；C：没有消费该字段；现有 target 是首素材，choices 可能涉及后续选择 | 0/1/2 PP、满场、同名素材、单张与多张、融合变身，真实成功 POST + 前后 state + fuseMaterials；不得仅凭候选数量断言敌方目标 |
| P0 | Attack/AttackLeader 额外选择 | C：act 分支直接 send(a)，可能丢弃非空 choices；具体卡及真实行为未证 | 普攻、攻击主战者、交战/攻击时触发、null/非空 choices、目标变化 |
| P0 | 多选弃牌 | O：8张剩余牌、弃2张、首次7候选；C：ascending-suffix 仍推断，完整组合与连续选择也需实证 | 同名、反向点击、不同首项、唯一后项省略、提交错误不改变状态 |
| P0 | 多能力组合 | O：俯瞰的目光第2项=1+3，历史日志另有第3模式=1+4；其余不能凭数学顺序认定 | 全部组合及结算先后、模式带目标、单模式[0] |
| P0 | null choices | D：可能前置抽牌/随机导致候选未知 | 无选择、抽牌后选择、随机召唤后选择；不得将 null 等同 [] |
| P1 | 单目标筛选 | C：直接目标受卡面语法、关键字和候选数量匹配限制 | 敌我、随从/护符/任意卡、灵气/潜行/强制指定、镜像、唯一自动、无候选 |
| P1 | 复合状态/触发 | C：超级进化双触发、多段己方破坏再敌方选择、启动后目标变化 | 结算顺序与候选重新计算，变化后不沿用旧 index |
| P1 | 特殊形态 | C：激奏/结晶资料和费用预览；额外选择解析仍不完整 | 实际 form、费用修正、ExtraPp、0/1/多个目标 |
| P1 | 规则差异 | D/O：独立模拟器，官方卡面不能保证与 Arena 相同 | cardId+form+rulesVersion，能力及面板差分 |
| P1 | 日志/演出 | D：fuseMaterials、card、targetCard、description；无独立爆牌字段 | 结构化融合记录、公开与私有边界、爆牌只能标推断 |
| P1 | 状态安全 | C：已有序号锁、轮询、弹窗寿命、触摸测试 | stale seq/换局/换代理/超时/重复提交/结束状态/数字字符串/缺失字段 |
| P2 | 账号/匹配/观战 | C：现有功能，非所有公开接口均消费 | 权限、分页、状态、等待票据、隐私、重播只读 |

## 开发顺序与验收
1. 锁定 API 基线，运行 scripts/api-contract.mjs 比较新旧规范；每次规则版本变更单独登记，不等同 API info.version。任何差异人工审阅。
2. 先把所有 moveKind 接入统一 action routing；建立状态类型归一化和协议校验。不能为了 UI 推断改写服务器合法动作。
3. 建立选择机制分类表，结合卡表、原始合法动作、历史记录、真实成功/失败请求；每条记录保留 version/cardId/form/触发、匿名化前后局面、请求、响应及证据等级。矩阵为计划，不等于完成实战覆盖。
4. 优先验证高风险融合、攻击触发、随机后选择、多段/多选。使用已授权测试对局或用户捕获；公开重播只能验证结果，不能恢复隐匿 choices。
5. 每个机制至少有正常、边界、拒绝、版本变化测试；浏览器覆盖鼠标/触屏和同名物理位置。新增卡只审查结构分类或变更，未解析卡显式列出。
6. 只有 D/O 支撑且回归通过才标为 verified；C 不升级为 O。CI 检测差异和 fixtures，但不阻断旧版本浏览只因新增未知字段。实际部署门槛另行接入，本文档提交不改变运行代码。

## 运行差异工具
node scripts/api-contract.mjs inventory docs/api/openapi.baseline.json
node scripts/api-contract.mjs diff docs/api/openapi.baseline.json new-openapi.json

第二条比较整个 JSON 树（包含描述、请求、响应、schema、枚举与鉴权），有变更 exit 1，未变化 exit 0；数组顺序变化也报告。输出是审查信号，不是自动兼容性判定。保留原始规范，不自动覆盖 baseline。
