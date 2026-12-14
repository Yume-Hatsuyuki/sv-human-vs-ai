#!/usr/bin/env python3
"""Join verified audio inventory with official catalogue; generate review candidates, never runtime rules."""
import argparse
import json
import re
from pathlib import Path
from collections import Counter

ROOT = Path(__file__).resolve().parents[1]
PATTERNS = {
    "own_turn_end": r"(?:自己的|我方的?|自身的)回合结束时|自分のターン終了時|自分のターンの終了時",
    "opponent_turn_end": r"(?:对手的?|敌方的?)回合结束时|相手のターン終了時",
    "own_turn_start": r"(?:自己的|我方的?|自身的)回合开始时|自分のターン開始時",
    "opponent_turn_start": r"(?:对手的?|敌方的?)回合开始时|相手のターン開始時",
    "attack": r"攻击时|攻击主战者时|攻撃時|攻撃する時",
    "clash": r"交战时|交戦時",
    "fanfare": r"入场曲|入場曲|ファンファーレ",
    "last_words": r"谢幕曲|謝幕曲|ラストワード",
    "evolution": r"进化时|進化時",
    "super_evolution": r"超进化时|超進化時",
    "act": r"(?m)^(?:费用\d+)?【启动】|(?m:^[【\[]?アクト)",
    "other_card_enters": r"(?:随从|从者|卡牌|护符).{0,18}(?:登场|进入战场|进入场上|召唤)时|(?:フォロワー|アミュレット).{0,18}場に出たとき",
    "other_card_played": r"(?:使用|打出).{0,18}(?:卡牌|随从|法术|护符)时|(?:カード|フォロワー|スペル).{0,18}プレイしたとき",
    "destruction": r"被破坏时|被破壞時|破坏了.{0,15}时|破壊されたとき",
    "damage": r"受到伤害时|受到伤害的?时候|ダメージを受けたとき",
    "heal": r"(?:回复|恢复|回復).{0,15}时|回復したとき",
    "draw": r"抽取.{0,12}时|カードを引いたとき",
    "crest": r"纹章|紋章|クレスト",
    "countdown": r"倒数|倒數|カウントダウン",
    "fusion": r"融合",
    "stat_increase": r"(?:攻击力|生命值).{0,8}增加时|(?:攻撃力|体力).{0,8}増加したとき",
    "banish": r"(?:在战场上消失|被消灭)时|消滅したとき",
    "spell_played": r"(?:自己|对手)使用法术时|スペルをプレイしたとき",
    "amulet_activated": r"(?:自己|对手)【启动】护符时|アミュレットをアクトしたとき",
    "other_evolves": r"(?:随从|从者)(?:超)?进化时|フォロワーが(?:超)?進化したとき",
    "surviving_damage": r"受到伤害且没被破坏时|ダメージを受けて破壊されなかったとき",
    "leader_healed": r"主战者回复时|リーダーが回復したとき",
    "enemy_hp_reduced": r"生命值在战场上被减少时|体力が減少したとき",
    "once_per_turn": r"每个回合.{0,10}次|每回合.{0,10}次|ターンに.{0,8}回",
}
# Negative lookbehind prevents the evolution matcher from swallowing super-evolution.
PATTERNS["evolution"] = r"(?<!超)(?:进化时|進化時)"
SIGNALS = {
    "leader_heal": r"(?:主战者|主戰者|リーダー).{0,30}(?:回复|恢复|回復)|(?:回复|恢复|回復).{0,30}(?:主战者|主戰者|リーダー)",
    "damage": r"伤害|傷害|ダメージ",
    "summon": r"召唤|召喚|登场|登場|場に出す",
    "destroy": r"破坏|破壞|破壊",
    "banish": r"消失|消滅",
    "draw_or_hand": r"抽取|加入手牌|手札",
    "stats": r"攻击力|生命值|攻撃力|体力|[+＋]\\d",
}
def matches(text, patterns):
    return [key for key, pattern in patterns.items() if re.search(pattern, text)]
def build(inventory, catalogue):
    cards = {}
    for card_id, entry in inventory["cards"].items():
        card = catalogue.get(card_id)
        if not isinstance(card, list) or len(card) < 8:
            cards[card_id] = {**entry, "catalogueStatus": "missing", "candidates": []}
            continue
        forms = {}
        for form, i in (("base", 4), ("evolved", 7)):
            text = str(card[i] or "")
            forms[form] = {"text": text, "candidateEvents": matches(text, PATTERNS),
                           "observableSignals": matches(text, SIGNALS)}
        cards[card_id] = {**entry, "catalogueStatus": "matched", "name": card[0],
                          "japaneseName": card[8] if len(card)>8 else None, "forms": forms}
    return {"schema": 1, "source": inventory["source"], "catalogue": inventory["catalogue"],
            "note": "Candidate tags are text heuristics, not verified audio timing or executable conditions.",
            "stats": {**inventory["stats"], "catalogueMatched": sum(x["catalogueStatus"]=="matched" for x in cards.values()),
                      "candidateEvents": dict(sorted(Counter(event for x in cards.values() for event in set(e for f in x.get("forms",{}).values() for e in f["candidateEvents"])).items()))},
            "cards": cards}
def main():
    p = argparse.ArgumentParser()
    p.add_argument("--catalogue", type=Path, default=ROOT/"public/cards.json")
    p.add_argument("--inventory", type=Path, default=ROOT/"docs/skill-triggers.json")
    p.add_argument("--output", type=Path, default=ROOT/"public/skill-trigger-candidates.json")
    args = p.parse_args()
    result = build(json.loads(args.inventory.read_text(encoding="utf-8")), json.loads(args.catalogue.read_text(encoding="utf-8")))
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(result, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
    print(json.dumps(result["stats"], ensure_ascii=False))
if __name__ == "__main__":
    main()
