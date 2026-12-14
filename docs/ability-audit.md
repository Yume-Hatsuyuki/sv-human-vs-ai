# All-class ability audit

Run `node ability-audit.mjs public/cards.json ability-audit-matrix.json` after catalog build. Inventory includes all eight classes (neutral plus seven), base and evolution text, supported preview rows and lines needing review. It does not claim rule-engine completeness.

- 精灵: combo including current play, spell and fanfare; X preview for exact combo definition.
- 皇家护卫: rally from API; conditional spells; evidence activation boolean. Sequential rally changes remain a review item.
- 巫师: per-card boosts, exact linear X, 10/20 thresholds, soil from confirmed soil amulet stackCount. Mode branches not automatically highlighted.
- 龙族: awakening from maxPp, including spells.
- 梦魇: graveyard threshold, HP comparison, resurrection candidate selection not predicted.
- 主教: countdown and legal activation already rendered; no automatic timing prediction.
- 超越者: artifactKinds threshold and exact X, tokens via publicHand; fusion and sequential targets remain review items.
- 中立/通用: faith shown including zero, no false inference that spending faith is a threshold. Ougi gauge is not documented on hand DTO; no fabricated value. Enhance uses current PP, not unconfirmed extra PP. Hidden state not guessed.

Blue: legal play. Gold: recognized immediate condition met and legal play. Mode-only rows are advisory. API legalActions remains authoritative; never manufacture actions. The audit is a static inventory, not real-match verification.
