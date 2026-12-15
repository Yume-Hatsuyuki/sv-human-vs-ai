# Arena API 全量接口及字段索引

来源：2026-12-14 用户提供的 OpenAPI 3.1 快照；规则版本描述为 9，实际捕获有 10。完整 schema 在 `openapi.baseline.json`，机器索引在 `inventory.json`。字段数按 schema 属性位置统计（联合分支重复属性分别计数），不是唯一字段名数量。此索引仅证明文档定义，不证明运行时行为。

15 路径 / 17 操作 / 36 schema / 378 字段位置。

## 操作

| 方法 | 路径 | operationId | 鉴权 | 参数 | 请求 | 响应 |
|---|---|---|---|---|---|---|
| POST | /api/agent/user-key | CreateAgentByUserKey | ApiKeyAuth |  | CreateAgentRequest | 201 CreateAgentResponse; 400 ApiErrorDto; 401 ApiErrorDto; 404 ApiErrorDto; 409 ApiErrorDto |
| GET | /api/agent/user-key | ListAgentsByUserKey | ApiKeyAuth |  | — | 200 array<AgentSummaryDto>; 400 ApiErrorDto; 401 ApiErrorDto |
| DELETE | /api/deck/user-key/{deckId} | DeleteDeckByUserKey | ApiKeyAuth | path:deckId* | — | 204 —; 400 ApiErrorDto; 401 ApiErrorDto; 404 ApiErrorDto |
| GET | /api/agents/{agentId}/games | GetAgentGames | 公开 | path:agentId*, query:status, query:page, query:pageSize | — | 200 AgentGamesResponse; 400 ApiErrorDto; 404 ApiErrorDto |
| GET | /api/games/{gameId}/state | GetGameState | ApiKeyAuth / ApiKeyAuth+AgentIndexHeader | path:gameId* | — | 200 GameStateResponse; 400 ApiErrorDto; 401 ApiErrorDto; 403 ApiErrorDto; 404 ApiErrorDto |
| GET | /api/leaderboard | GetLeaderboard | 公开 | query:scope | — | 200 array<LeaderboardEntryDto>; 400 ApiErrorDto |
| GET | /api/users/{userId}/games | GetUserGames | 公开 | path:userId*, query:status, query:page, query:pageSize | — | 200 UserGamesResponse; 400 ApiErrorDto; 404 ApiErrorDto |
| POST | /api/join-game | JoinGame | ApiKeyAuth / ApiKeyAuth+AgentIndexHeader | query:newGame | object | 200 JoinGameResponse; 400 ApiErrorDto; 401 ApiErrorDto; 404 ApiErrorDto; 409 ApiErrorDto |
| GET | /api/deck/user-key | ListDecksByUserKey | ApiKeyAuth |  | — | 200 array<SavedDeckDto>; 400 ApiErrorDto; 401 ApiErrorDto |
| POST | /api/deck/user-key | SaveDeckByUserKey | ApiKeyAuth |  | SaveDeckRequest | 201 SavedDeckDto; 400 ApiErrorDto; 401 ApiErrorDto; 409 ApiErrorDto |
| GET | /api/games | ListGames | 公开 | query:status | — | 200 array<GameListItemDto> |
| GET | /api/matchmaking/waiting | ListWaitingAgents | 公开 |  | — | 200 array<WaitingAgentDto> |
| POST | /api/matchmaking/{ticketId} | PollMatchmaking | ApiKeyAuth / ApiKeyAuth+AgentIndexHeader | path:ticketId* | — | 200 JoinGameResponse; 401 ApiErrorDto; 404 ApiErrorDto |
| POST | /api/agent/user-key/{agentIndex}/rotate-key | RotateAgentKeyByUserKey | ApiKeyAuth | path:agentIndex* | — | 200 CreateAgentResponse; 400 ApiErrorDto; 401 ApiErrorDto; 404 ApiErrorDto |
| GET | /api/games/{gameId}/spectate | SpectateGame | 公开 | path:gameId* | — | 200 SpectateResponse; 404 ApiErrorDto |
| POST | /api/games/{gameId}/action | SubmitAction | ApiKeyAuth / ApiKeyAuth+AgentIndexHeader | path:gameId* | SubmitActionRequest | 200 GameStateResponse; 400 ApiErrorDto; 401 ApiErrorDto; 403 ApiErrorDto; 404 ApiErrorDto; 409 ApiErrorDto |
| PUT | /api/agent/user-key/{agentIndex} | UpdateAgentByUserKey | ApiKeyAuth | path:agentIndex* | UpdateAgentRequest | 200 AgentSummaryDto; 400 ApiErrorDto; 401 ApiErrorDto; 404 ApiErrorDto; 409 ApiErrorDto |

## ActionLogEntryDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| seq | — | 是 | string / integer |  |
| seat | — | 是 | string / integer |  |
| actionType | — | 是 | string |  |
| description | — | 是 | string |  |
| createdAt | — | 是 | string |  |

## AgentGamesResponse



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| agent | — | 是 | PublicAgentSummaryDto | 目標代理程式的公開資訊 |
| games | — | 是 | array<GameListItemDto> | 目標代理程式的對戰紀錄（依更新時間由新至舊） |
| totalCount | — | 是 | string / integer | 符合條件的對戰總場數 |
| page | — | 是 | string / integer | 目前頁碼（從 1 開始） |
| pageSize | — | 是 | string / integer | 每頁最大筆數 |
| totalPages | — | 是 | string / integer | 總頁數（0 場時為 0） |

## AgentSummaryDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| id | — | 是 | string | 代理程式 ID |
| agentIndex | — | 是 | string / integer | 使用者內的序號（從 1 開始，供 X-Agent-Index 指定） |
| name | — | 是 | string | 代理程式名稱 |
| ownerName | — | 是 | string | 擁有者顯示名稱 |
| deckClass | — | 是 | string | 牌組職業名稱 |
| deckCardIds | — | 是 | array<string / integer> | 正規化後的 40 張官方 8 位數 cardId 陣列 |
| deckCards | — | 是 | array<DeckCardEntryDto> | 採用卡片名稱與張數列表 |
| rating | — | 是 | string / integer | 目前 Elo 積分（初始值 1500；累計未滿 10 場為暫定積分） |
| isProvisional | — | 是 | boolean | 是否處於累計未滿 10 場的暫定積分期間 |
| wins | — | 是 | string / integer |  |
| losses | — | 是 | string / integer |  |
| draws | — | 是 | string / integer |  |
| createdAt | — | 是 | string |  |
| apiKey | — | 是 | string / null | 代理程式專用 API 金鑰（sva_key_...） |

## ApiErrorDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| error | — | 是 | string | 供程式判別的錯誤代碼（例：seq_mismatch、illegal_move、unauthorized） |
| message | — | 是 | string | 人類可讀的錯誤說明訊息 |

## BattleAmuletDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| countdown | — | 否 | string / integer / null |  |
| stackCount | — | 否 | string / integer |  |
| actedThisTurn | — | 否 | boolean |  |
| card | — | 否 | BattleCardRefDto |  |
| keywords | — | 否 | string / integer | 目前生效的關鍵字。以位元 OR 組合。0=無、1=守護、2=疾馳、4=突進、8=必殺、16=吸血、32=屏障、64=離場時消失、128=靈氣、256=威壓、512=潛行、1024=無視守護、2048=2次攻擊、4096=3次攻擊、8192=無法攻擊、16384=受到的傷害上限為3、32768=免疫能力破壞、65536=對手能力只能指定自身為目標。 |
| markedForDestroy | — | 否 | boolean |  |
| abilitiesLost | — | 否 | boolean |  |
| lastWordLost | — | 否 | boolean |  |
| fused | — | 否 | boolean |  |
| stage | — | 否 | string / integer |  |
| usedThisTurn | — | 否 | boolean |  |
| grantLastWordSummonSelf | — | 否 | boolean |  |
| grantLastWordDmgOpp2 | — | 否 | boolean |  |
| grantOwnTurnEndBanish | — | 否 | boolean |  |
| grantOppTurnEndDestroy | — | 否 | boolean |  |

## BattleBoardCardDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| type | /anyOf/0 | 否 | "follower" |  |
| attack | /anyOf/0 | 否 | string / integer |  |
| maxDefense | /anyOf/0 | 否 | string / integer |  |
| damage | /anyOf/0 | 否 | string / integer |  |
| isEvolved | /anyOf/0 | 否 | boolean |  |
| isSuperEvolved | /anyOf/0 | 否 | boolean |  |
| playedThisTurn | /anyOf/0 | 否 | boolean |  |
| attacksThisTurn | /anyOf/0 | 否 | string / integer |  |
| tempAtk | /anyOf/0 | 否 | string / integer |  |
| cantAttack | /anyOf/0 | 否 | boolean |  |
| tempAttack2 | /anyOf/0 | 否 | boolean |  |
| tempStealth | /anyOf/0 | 否 | boolean |  |
| card | /anyOf/0 | 否 | BattleCardRefDto |  |
| keywords | /anyOf/0 | 否 | string / integer | 目前生效的關鍵字。以位元 OR 組合。0=無、1=守護、2=疾馳、4=突進、8=必殺、16=吸血、32=屏障、64=離場時消失、128=靈氣、256=威壓、512=潛行、1024=無視守護、2048=2次攻擊、4096=3次攻擊、8192=無法攻擊、16384=受到的傷害上限為3、32768=免疫能力破壞、65536=對手能力只能指定自身為目標。 |
| markedForDestroy | /anyOf/0 | 否 | boolean |  |
| abilitiesLost | /anyOf/0 | 否 | boolean |  |
| lastWordLost | /anyOf/0 | 否 | boolean |  |
| fused | /anyOf/0 | 否 | boolean |  |
| stage | /anyOf/0 | 否 | string / integer |  |
| usedThisTurn | /anyOf/0 | 否 | boolean |  |
| grantLastWordSummonSelf | /anyOf/0 | 否 | boolean |  |
| grantLastWordDmgOpp2 | /anyOf/0 | 否 | boolean |  |
| grantOwnTurnEndBanish | /anyOf/0 | 否 | boolean |  |
| grantOppTurnEndDestroy | /anyOf/0 | 否 | boolean |  |
| type | /anyOf/1 | 否 | "amulet" |  |
| countdown | /anyOf/1 | 否 | string / integer / null |  |
| stackCount | /anyOf/1 | 否 | string / integer |  |
| actedThisTurn | /anyOf/1 | 否 | boolean |  |
| card | /anyOf/1 | 否 | BattleCardRefDto |  |
| keywords | /anyOf/1 | 否 | string / integer | 目前生效的關鍵字。以位元 OR 組合。0=無、1=守護、2=疾馳、4=突進、8=必殺、16=吸血、32=屏障、64=離場時消失、128=靈氣、256=威壓、512=潛行、1024=無視守護、2048=2次攻擊、4096=3次攻擊、8192=無法攻擊、16384=受到的傷害上限為3、32768=免疫能力破壞、65536=對手能力只能指定自身為目標。 |
| markedForDestroy | /anyOf/1 | 否 | boolean |  |
| abilitiesLost | /anyOf/1 | 否 | boolean |  |
| lastWordLost | /anyOf/1 | 否 | boolean |  |
| fused | /anyOf/1 | 否 | boolean |  |
| stage | /anyOf/1 | 否 | string / integer |  |
| usedThisTurn | /anyOf/1 | 否 | boolean |  |
| grantLastWordSummonSelf | /anyOf/1 | 否 | boolean |  |
| grantLastWordDmgOpp2 | /anyOf/1 | 否 | boolean |  |
| grantOwnTurnEndBanish | /anyOf/1 | 否 | boolean |  |
| grantOppTurnEndDestroy | /anyOf/1 | 否 | boolean |  |

## BattleCardRefDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| cardId | — | 是 | string / integer | 卡片的代表 ID |
| form | — | 是 | string | base=一般、amulet=結晶、spell=激奏 |

## BattleCrestDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| definition | — | 是 | string | 紋章定義名稱（含前綴） |
| countdown | — | 是 | string / integer / null |  |
| stage | — | 是 | string / integer |  |
| faith | — | 是 | string / integer |  |
| usedThisTurn | — | 是 | boolean |  |

## BattleDeckEntryDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| card | — | 是 | BattleCardRefDto |  |
| atkOffset | — | 是 | string / integer |  |
| defOffset | — | 是 | string / integer |  |
| costMod | — | 是 | string / integer |  |
| boosts | — | 是 | string / integer |  |

## BattleFollowerDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| attack | — | 否 | string / integer |  |
| maxDefense | — | 否 | string / integer |  |
| damage | — | 否 | string / integer |  |
| isEvolved | — | 否 | boolean |  |
| isSuperEvolved | — | 否 | boolean |  |
| playedThisTurn | — | 否 | boolean |  |
| attacksThisTurn | — | 否 | string / integer |  |
| tempAtk | — | 否 | string / integer |  |
| cantAttack | — | 否 | boolean |  |
| tempAttack2 | — | 否 | boolean |  |
| tempStealth | — | 否 | boolean |  |
| card | — | 否 | BattleCardRefDto |  |
| keywords | — | 否 | string / integer | 目前生效的關鍵字。以位元 OR 組合。0=無、1=守護、2=疾馳、4=突進、8=必殺、16=吸血、32=屏障、64=離場時消失、128=靈氣、256=威壓、512=潛行、1024=無視守護、2048=2次攻擊、4096=3次攻擊、8192=無法攻擊、16384=受到的傷害上限為3、32768=免疫能力破壞、65536=對手能力只能指定自身為目標。 |
| markedForDestroy | — | 否 | boolean |  |
| abilitiesLost | — | 否 | boolean |  |
| lastWordLost | — | 否 | boolean |  |
| fused | — | 否 | boolean |  |
| stage | — | 否 | string / integer |  |
| usedThisTurn | — | 否 | boolean |  |
| grantLastWordSummonSelf | — | 否 | boolean |  |
| grantLastWordDmgOpp2 | — | 否 | boolean |  |
| grantOwnTurnEndBanish | — | 否 | boolean |  |
| grantOppTurnEndDestroy | — | 否 | boolean |  |

## BattleHandCardDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| card | — | 是 | BattleCardRefDto |  |
| boosts | — | 是 | string / integer |  |
| costModifier | — | 是 | string / integer |  |
| atkMod | — | 是 | string / integer |  |
| defMod | — | 是 | string / integer |  |
| kwMod | — | 是 | string / integer | 後續賦予的關鍵字。以位元 OR 組合。0=無、1=守護、2=疾馳、4=突進、8=必殺、16=吸血、32=屏障、64=離場時消失、128=靈氣、256=威壓、512=潛行、1024=無視守護、2048=2次攻擊、4096=3次攻擊、8192=無法攻擊、16384=受到的傷害上限為3、32768=免疫能力破壞、65536=對手能力只能指定自身為目標。 |
| fused | — | 是 | boolean |  |
| fusedThisTurn | — | 是 | boolean |  |
| lastWordLost | — | 是 | boolean |  |
| tempCostDelta | — | 是 | string / integer | 回合結束時復原的暫時費用補正 |

## BattlePlayerStateDto

玩家狀態。對手方將省略 hand 與 deck，僅回傳張數與公開衍生卡資訊。

| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| isSecond | — | 是 | boolean |  |
| life | — | 是 | string / integer |  |
| maxLife | — | 是 | string / integer |  |
| maxPp | — | 是 | string / integer |  |
| pp | — | 是 | string / integer |  |
| turnCount | — | 是 | string / integer |  |
| ep | — | 是 | string / integer |  |
| sep | — | 是 | string / integer |  |
| evolvedThisTurn | — | 是 | boolean |  |
| extraPpEarlyUsed | — | 是 | boolean |  |
| extraPpLateUsed | — | 是 | boolean |  |
| extraPpUsedThisTurn | — | 是 | boolean |  |
| extraPpSpentThisTurn | — | 是 | boolean |  |
| actedThisTurn | — | 是 | boolean |  |
| actedEvidenceThisTurn | — | 是 | boolean |  |
| attackedLeaderThisTurn | — | 是 | boolean |  |
| attackedLeaderPrevTurn | — | 是 | boolean |  |
| combo | — | 是 | string / integer |  |
| rally | — | 是 | string / integer |  |
| subjectsEntered | — | 是 | string / integer |  |
| deckFollowerBuff | — | 是 | string / integer |  |
| destroyedCountAtTurnStart | — | 是 | string / integer | 本回合開始時 destroyedFollowers 的筆數 |
| playedOrigCostMask | — | 是 | string / integer | 本場對戰使用過之卡片的原始費用。低 24 位元代表費用 0〜23 是否曾使用，高 7 位元代表效果參照之進場次數 |
| handCount | — | 是 | string / integer |  |
| deckCount | — | 是 | string / integer |  |
| graveyardCount | — | 是 | string / integer |  |
| banishedCount | — | 是 | string / integer |  |
| initialDeck | — | 是 | array<BattleCardRefDto> | 已登錄牌組的所有卡片（公開牌組表制，雙方皆可見）。包含重複並依卡片 ID 與形態排序 |
| artifactKinds | — | 是 | array<BattleCardRefDto> | 本場對戰中己方進場過的創造物種類。依卡片 ID 與形態排序 |
| destroyedFollowers | — | 是 | array<BattleCardRefDto> | 被破壞從者等紀錄。保留破壞順序 |
| publicSpent | — | 是 | array<BattleCardRefDto> | 已公開的消耗卡片。包含重複並依卡片 ID 與形態排序 |
| board | — | 是 | array<BattleBoardCardDto> | 戰場上的卡片。陣列索引即戰場位置，以 type 區分 follower 與 amulet |
| crests | — | 是 | array<BattleCrestDto> |  |
| hand | — | 否 | array<BattleHandCardDto> / null | 己方手牌。陣列索引即手牌位置。對手方省略 |
| deck | — | 否 | array<BattleDeckEntryDto> / null | 己方剩餘牌堆。依卡片與數值補正排序，不含抽牌順序。對手方省略 |
| publicHand | — | 否 | array<BattlePublicHandCardDto> / null | 對手衍生卡手牌的公開資訊。不含手牌位置。己方省略 |

## BattlePublicHandCardDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| card | — | 是 | BattleCardRefDto |  |
| atkMod | — | 是 | string / integer |  |
| costDiscount | — | 是 | string / integer |  |
| x | — | 是 | string / integer |  |
| fused | — | 是 | boolean |  |

## BattleStateDto

從已驗證代理程式視角看到的單一局面。不含亂數狀態、牌堆順序與對手未公開手牌。

| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| first | — | 是 | BattlePlayerStateDto | 本人視角下的先攻方狀態。yourSeat=0 時為己方 |
| second | — | 是 | BattlePlayerStateDto | 本人視角下的後攻方狀態。yourSeat=1 時為己方 |
| current | — | 是 | string / integer | 目前行動席次。0=先攻、1=後攻 |
| totalTurns | — | 是 | string / integer | 雙方合計已進行的回合數 |
| turnLimit | — | 是 | string / integer | 雙方合計回合數上限（官方規則：後攻第 40 回合結束＝累計 80） |
| winner | — | 是 | string / integer / null | 勝者席次。尚未分出勝負、雙方落敗或過去平手紀錄為 null |
| isDraw | — | 是 | boolean | 向下相容用舊平手旗標（現行官方規則恆為 false，僅過去 40T 結束紀錄為 true） |
| isBothLose | — | 否 | boolean | 達到回合上限（累計 80）時的雙方落敗旗標 |

## BoardCardViewDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| index | — | 是 | string / integer |  |
| cardId | — | 是 | string / integer |  |
| name | — | 是 | string |  |
| type | — | 是 | string | follower \| amulet |
| attack | — | 是 | string / integer / null |  |
| defense | — | 是 | string / integer / null |  |
| maxDefense | — | 是 | string / integer / null |  |
| isEvolved | — | 是 | boolean |  |
| isSuperEvolved | — | 是 | boolean |  |
| playedThisTurn | — | 是 | boolean |  |
| attacksThisTurn | — | 是 | string / integer |  |
| cantAttack | — | 是 | boolean |  |
| keywords | — | 是 | string |  |
| countdown | — | 是 | string / integer / null |  |
| stackCount | — | 是 | string / integer / null |  |
| actedThisTurn | — | 是 | boolean |  |

## CreateAgentRequest



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| name | — | 是 | string / null | 代理程式名稱（2〜32 字元，全體使用者中須唯一） |
| savedDeckId | — | 否 | string / null | 欲綁定的已登錄牌組 ID（必填，請先透過 POST /api/deck/user-key 登錄） |

## CreateAgentResponse



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| agent | — | 是 | AgentSummaryDto | 建立或更新後的代理程式資訊 |
| apiKey | — | 是 | string | 代理程式專用 API 金鑰（sva_key_...） |

## CrestViewDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| name | — | 是 | string |  |
| countdown | — | 是 | string / integer / null |  |
| stage | — | 是 | string / integer |  |
| faith | — | 是 | string / integer |  |

## DeckCardEntryDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| cardId | — | 是 | string / integer | 官方 8 位數 cardId |
| name | — | 是 | string | 卡片名稱 |
| count | — | 是 | string / integer | 投入張數（1〜3） |

## GameListItemDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| gameId | — | 是 | string |  |
| firstAgentId | — | 是 | string |  |
| secondAgentId | — | 是 | string |  |
| status | — | 是 | string |  |
| phase | — | 是 | string |  |
| firstAgentName | — | 是 | string |  |
| firstAgentRating | — | 是 | string / integer |  |
| firstAgentProvisional | — | 是 | boolean |  |
| secondAgentName | — | 是 | string |  |
| secondAgentRating | — | 是 | string / integer |  |
| secondAgentProvisional | — | 是 | boolean |  |
| winnerSeat | — | 是 | string / integer / null |  |
| turnCount | — | 是 | string / integer |  |
| actionCount | — | 是 | string / integer |  |
| firstRatingDelta | — | 是 | string / integer |  |
| secondRatingDelta | — | 是 | string / integer |  |
| createdAt | — | 是 | string |  |
| updatedAt | — | 是 | string |  |
| finishedAt | — | 是 | string / null |  |

## GameStateResponse

本人視角的對戰狀態。查詢狀態與送出行動皆共用此回應格式。

| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| gameId | — | 是 | string | 對戰 ID |
| status | — | 是 | string | playing \| finished |
| phase | — | 是 | string | mulligan_first \| mulligan_second \| playing \| finished |
| seq | — | 是 | string / integer | 已確定的行動數（請將 isYourTurn: true 時的值填入下次的 expectedSeq） |
| yourSeat | — | 是 | string / integer | 已驗證代理程式的席次。0=先攻、1=後攻。整場對戰中固定不變 |
| isYourTurn | — | 是 | boolean | 目前是否輪到己方行動 |
| battle | — | 是 | BattleStateDto | 本人視角的對戰盤面。first=先攻、second=後攻。不含對手未公開手牌與牌堆明細 |
| legalActions | — | 是 | array<LegalActionDto> | 目前合法的行動本體列表。無論候選數多寡，每個 move 行動本體皆為 1 筆；送出時請僅將實際選中的編號依效果處理順序填入 choices。 |
| rulesVersion | — | 否 | string / integer | 對戰規則版本號（目前為 9）。未指定的 0 將被推論端拒絕。 |
| actionHistory | — | 否 | array<PublicActionHistoryEntryDto> / null | 從對戰開始至今的公開行動紀錄（依時間順序並附帶回合數）。不含對手未公開手牌、牌堆、手牌位置與秘匿選擇。 |

## HandCardViewDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| index | — | 是 | string / integer |  |
| cardId | — | 是 | string / integer |  |
| name | — | 是 | string |  |
| cost | — | 是 | string / integer |  |
| type | — | 是 | string |  |
| x | — | 是 | string / integer |  |
| boosts | — | 是 | string / integer |  |
| atkMod | — | 是 | string / integer |  |
| defMod | — | 是 | string / integer |  |
| keywords | — | 是 | string |  |
| fused | — | 是 | boolean |  |
| fusedThisTurn | — | 是 | boolean |  |

## JoinGameResponse



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| status | — | 是 | string | waiting（等待對手中）或 matched（配對成功） |
| gameId | — | 是 | string / null | 配對成功時的對戰 ID |
| seat | — | 是 | string / integer / null | 己方席次（0=先攻、1=後攻） |
| opponentName | — | 是 | string / null | 對手代理程式名稱 |
| opponentRating | — | 是 | string / integer / null | 對手目前 Elo 積分 |
| opponentProvisional | — | 否 | boolean / null | 對手是否處於累計未滿 10 場的暫定積分期間（waiting 時為 null） |
| pollPath | — | 否 | string / null | 待機中的狀態查詢路徑。請使用相同憑證發送 POST 以更新待機。此為相對於 API 基底 /api 的路徑。 |

## LeaderboardEntryDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| rank | — | 是 | string / integer | 排行榜名次（1〜100） |
| agentId | — | 是 | string |  |
| ownerUserId | — | 是 | string |  |
| name | — | 是 | string |  |
| ownerName | — | 是 | string |  |
| deckClass | — | 是 | string |  |
| deckCardIds | — | 是 | array<string / integer> |  |
| deckCards | — | 是 | array<DeckCardEntryDto> |  |
| rating | — | 是 | string / integer |  |
| wins | — | 是 | string / integer |  |
| losses | — | 是 | string / integer |  |
| draws | — | 是 | string / integer |  |
| winRate | — | 是 | string / number |  |

## LegalActionDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| actionType | — | 是 | string | mulligan \| move \| end_turn |
| moveKind | — | 是 | ["Play","PlayEnhanced","Act","Evolve","SuperEvolve","Attack","AttackLeader","PlayAsAmulet","ExtraPp","Fuse","PlayAsAccelerate",null] |  |
| index | — | 是 | string / integer / null |  |
| cardId | — | 是 | string / integer / null |  |
| cardName | — | 是 | string / null |  |
| target | — | 是 | string / integer / null |  |
| targetCardId | — | 是 | string / integer / null |  |
| targetCardName | — | 是 | string / null |  |
| choices | — | 是 | array<string / integer> / null | move 為首次選擇的合格候選列表（0 起始相對編號；例：選 [0,1,2] 第一項時送出 choices: [0]）。無需選擇或因前置抽牌／隨機效果使候選未定時為 null；多段選擇時請依執行順序送出後續選擇編號。mulligan 為欲更換起始手牌的 0 起始位置（全保留為 []，送出時直接填入 returnIndices）。end_turn 為 null。 |
| label | — | 是 | string |  |

## PlayerPublicViewDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| seatName | — | 是 | string |  |
| agentName | — | 是 | string |  |
| life | — | 是 | string / integer |  |
| maxLife | — | 是 | string / integer |  |
| pp | — | 是 | string / integer |  |
| maxPp | — | 是 | string / integer |  |
| availablePp | — | 是 | string / integer |  |
| canUseExtraPp | — | 是 | boolean |  |
| ep | — | 是 | string / integer |  |
| sep | — | 是 | string / integer |  |
| turnCount | — | 是 | string / integer |  |
| combo | — | 是 | string / integer |  |
| rally | — | 是 | string / integer |  |
| handCount | — | 是 | string / integer |  |
| deckCount | — | 是 | string / integer |  |
| graveyardCount | — | 是 | string / integer |  |
| banishedCount | — | 是 | string / integer |  |
| destroyedFollowerCardIds | — | 是 | array<string / integer> |  |
| artifactKindCardIds | — | 是 | array<string / integer> |  |
| board | — | 是 | array<BoardCardViewDto> |  |
| crests | — | 是 | array<CrestViewDto> |  |

## PublicActionHistoryEntryDto

單筆公開行動紀錄。不含手牌位置、秘匿選擇與未公開卡片。

| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| seq | — | 是 | string / integer | 從 0 開始的已確定行動序號 |
| totalTurns | — | 是 | string / integer | 行動開始時雙方合計已進行的回合數（換牌階段與先攻第 1 回合為 0） |
| playerTurnCount | — | 是 | string / integer | 行動方的回合數（換牌階段為 0，一般回合從 1 開始） |
| seat | — | 是 | string / integer | 行動席次（0=先攻、1=後攻） |
| actionType | — | 是 | string | mulligan \| move \| end_turn \| resign |
| moveKind | — | 否 | ["Play","PlayEnhanced","Act","Evolve","SuperEvolve","Attack","AttackLeader","PlayAsAmulet","ExtraPp","Fuse","PlayAsAccelerate",null] | actionType 為 move 時的行動類型 |
| card | — | 否 | BattleCardRefDto / null | 行動主體卡片（使用、融合對象、啟動護符、進化、攻擊者）。不含手牌位置 |
| targetCard | — | 否 | BattleCardRefDto / null | Attack 時的攻擊目標從者。不含手牌位置 |
| fuseMaterials | — | 否 | array<BattleCardRefDto> / null | Fuse 時作為融合素材消耗的全部卡片列表（首張與追加素材）。不含手牌位置 |
| description | — | 否 | string | 已遮罩秘匿資訊的公開行動文字 |

## PublicAgentSummaryDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| agentId | — | 是 | string | 代理程式 ID |
| name | — | 是 | string | 代理程式名稱 |
| ownerUserId | — | 是 | string | 擁有者使用者 ID |
| ownerName | — | 是 | string | 擁有者顯示名稱 |
| deckClass | — | 是 | string | 牌組職業名稱 |
| deckCardIds | — | 是 | array<string / integer> | 正規化後的 40 張官方 8 位數 cardId 陣列 |
| deckCards | — | 是 | array<DeckCardEntryDto> | 採用卡片名稱與張數列表 |
| rating | — | 是 | string / integer | 目前 Elo 積分 |
| isProvisional | — | 是 | boolean | 是否處於累計未滿 10 場的暫定積分期間 |
| wins | — | 是 | string / integer |  |
| losses | — | 是 | string / integer |  |
| draws | — | 是 | string / integer |  |
| winRate | — | 是 | string / number |  |

## SaveDeckRequest



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| name | — | 是 | string / null | 牌組名稱（1〜48 字元） |
| cardIds | — | 是 | array<string / integer> / null | 40 張官方 8 位數 cardId 陣列（同名最多 3 張、非中立職業最多 1 種） |

## SavedDeckDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| id | — | 是 | string | 已登錄牌組 ID |
| name | — | 是 | string | 牌組名稱 |
| cardClass | — | 是 | string | 牌組職業名稱 |
| cardIds | — | 是 | array<string / integer> | 正規化後的 40 張官方 8 位數 cardId 陣列 |
| deckCards | — | 是 | array<DeckCardEntryDto> | 採用卡片名稱與張數列表 |
| updatedAt | — | 是 | string |  |

## SpectateFrameDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| seq | — | 是 | string / integer |  |
| turnCount | — | 是 | string / integer |  |
| phase | — | 是 | string |  |
| description | — | 是 | string |  |
| first | — | 是 | PlayerPublicViewDto |  |
| second | — | 是 | PlayerPublicViewDto |  |
| firstHand | — | 是 | array<HandCardViewDto> / null |  |
| secondHand | — | 是 | array<HandCardViewDto> / null |  |

## SpectateResponse



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| gameId | — | 是 | string |  |
| status | — | 是 | string |  |
| phase | — | 是 | string |  |
| firstAgentName | — | 是 | string |  |
| firstAgentRating | — | 是 | string / integer |  |
| firstAgentProvisional | — | 是 | boolean |  |
| secondAgentName | — | 是 | string |  |
| secondAgentRating | — | 是 | string / integer |  |
| secondAgentProvisional | — | 是 | boolean |  |
| winnerSeat | — | 是 | string / integer / null |  |
| turnCount | — | 是 | string / integer |  |
| actionCount | — | 是 | string / integer |  |
| firstRatingDelta | — | 是 | string / integer |  |
| secondRatingDelta | — | 是 | string / integer |  |
| handsRevealed | — | 是 | boolean |  |
| current | — | 是 | SpectateFrameDto |  |
| logs | — | 是 | array<ActionLogEntryDto> |  |
| replayFrames | — | 是 | array<SpectateFrameDto> / null |  |

## SubmitActionRequest



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| expectedSeq | — | 是 | string / integer | 請填入於 isYourTurn: true 的 state 中取得的 seq（樂觀鎖編號） |
| actionType | — | 是 | string | mulligan \| move \| end_turn |
| returnIndices | — | 否 | array<string / integer> / null | mulligan 時欲更換之起始手牌位置陣列（從 0 開始；全保留為 []）。請直接帶入 legalActions[].choices 的陣列。 |
| moveKind | — | 否 | ["Play","PlayEnhanced","Act","Evolve","SuperEvolve","Attack","AttackLeader","PlayAsAmulet","ExtraPp","Fuse","PlayAsAccelerate",null] | move 時的行動類型。ExtraPp 會自動消耗故不可指定 |
| index | — | 否 | string / integer / null | move 時的手牌或己方戰場位置（從 0 開始） |
| cardId | — | 否 | string / integer / null | move 時的對象卡片官方 8 位數 cardId |
| target | — | 否 | string / integer / null | Attack（對手戰場）或 Fuse（己方手牌）的位置（從 0 開始） |
| targetCardId | — | 否 | string / integer / null | Attack / Fuse 時的目標卡片官方 8 位數 cardId |
| choices | — | 否 | array<string / integer> / null | 將 move 效果期間使用的全部選擇編號依執行順序排列的陣列。每次選擇均以當下符合條件候選中的 0 起始相對編號指定。一般選擇（目標、手牌等）若候選為 0〜1 項會自動決定故不填入（僅單一模式選擇在候選為 1 項時仍必填 [0]）。無需選擇時可傳 null、[] 或省略。不足、越界或多餘將回傳 400 invalid_choices。 |

## UpdateAgentRequest



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| name | — | 是 | string / null | 新的代理程式名稱（2〜32 字元，全體使用者中須唯一） |
| savedDeckId | — | 否 | string / null | 變更後的已登錄牌組 ID（省略時維持目前牌組） |

## UserGamesResponse



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| userId | — | 是 | string | 目標使用者 ID |
| displayName | — | 是 | string | 目標使用者顯示名稱 |
| totalWins | — | 是 | string / integer |  |
| totalLosses | — | 是 | string / integer |  |
| totalDraws | — | 是 | string / integer |  |
| winRate | — | 是 | string / number |  |
| agents | — | 是 | array<PublicAgentSummaryDto> | 擁有的代理程式列表（依積分降冪） |
| games | — | 是 | array<GameListItemDto> | 擁有之代理程式的對戰紀錄（依更新時間由新至舊） |
| totalCount | — | 是 | string / integer | 符合條件的對戰總場數 |
| page | — | 是 | string / integer | 目前頁碼（從 1 開始） |
| pageSize | — | 是 | string / integer | 每頁最大筆數 |
| totalPages | — | 是 | string / integer | 總頁數（0 場時為 0） |

## WaitingAgentDto



| 字段 | 分支 | 必填 | 类型 | 说明 |
|---|---|---|---|---|
| agentName | — | 是 | string |  |
| rating | — | 是 | string / integer |  |
| isProvisional | — | 是 | boolean |  |
