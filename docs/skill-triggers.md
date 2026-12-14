# Skill voice trigger audit

## Scope

The versioned [skill-triggers.json](skill-triggers.json) is an exact inventory of
all skill/evo_skill/skill_* and act slots (including alternate art) in
`public/voices.json`. Asset names do not prove a specific effect is audible.

Run `python3 catalog.py` then `python3 scripts/build-skill-triggers.py`.
The resulting `public/skill-trigger-candidates.json` joins Chinese/Japanese
card names and official base/evolved effect text, with candidate event tags
and observable signals. This is an audit report only, not a runtime policy.
Missing catalogue IDs are explicit. Review multi-effect cards by clause and
verify exact voice assignment using recorded gameplay before enabling.

## Presentation ordering

| Event | Timing | Evidence |
|---|---|---|
| Play / fanfare | entrance, then settlement | confirmed action or aligned log; skill only with verified mapping |
| Act | activation, then settlement | confirmed Act / explicit activation |
| Attack / clash | attack cue, then contact / settlement | identified attacker and target |
| Evolution | evolution clip, then verified skill at settlement | evolution action and actual state |
| Last words | destruction, then verified skill at settlement | destruction delta, not mere board disappearance |
| Turn start/end | corresponding turn boundary then effect settlement | known turn seat, exact boundary, source and effect delta |
| Passive damage/heal/summon | effect settlement | card-specific predicate, correct source and visible delta |
| Crest / hidden state / chained effects | explicit event or independently verified rule only | otherwise unresolved |

Priority: explicit effect event > reviewed card-specific inference > silence.
Do not treat play, evolve, destroy, or every stat change as generic skill.
Do not invent intermediate effects when multiple actions are merged.
Ordinary act takes its own clip where available; evolved skill is selected
only with a known source state. The actual engine order among simultaneously
triggered abilities is not exposed by Arena; do not claim an inferred order
is exact.

Ceres (10854120) is the existing runtime rule: own turn ends, surviving source,
positive observed leader heal, at an exact one-action boundary. Zero-net
heals and hidden/intermediate effects are not confirmed by state differences.
The remaining inventory is deliberately not marked implemented.

## Deployment audit (run 49355010954)

The actual Pages artifact has 982 catalogue entries, 126/126 matched, no missing or extra skill-related card IDs. 109 base skill cards, 111 including skins, 15 act-only. Each entry now has manually reviewed candidate event categories, not an exact engine voice mapping. The first classifier missed stat increase (10361120, 10812110, 10814120), banish (11052110, 11053110, 11054110, 11064120), spell play and amulet act distinctions. 10854120 also has a clash ability, not yet covered by the existing heal rule. Runtime now covers 29 reviewed own-turn-end cards with visible evidence (including Ceres); no claim that each clip assignment has been verified in the official game. Remaining P1: triggered entry (10224120, 10824120, 10834120), Act reactions (11031110, 11032110, 11033110, 11034110), clash (10854120), banish (11064120, 11052110, 11053110, 11054110); P2 stat/damage/draw/evolution, fusion, crest (10574110), once-per-turn tracking and hidden hand conditions. Other cards retain explicit-only fallback. Skin-only clips remain unresolved until style identity is available. Net effects can cancel out or be hidden; rules skip ambiguous duplicate sources, missing evidence and merged actions. Multiple independent effects may share one delta; no intermediate order is known. No new runtime rule for skill_crest until the crest source and consumption can be observed.
