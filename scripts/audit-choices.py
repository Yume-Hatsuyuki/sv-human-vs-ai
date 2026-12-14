#!/usr/bin/env python3
"""Inventory catalogue text; candidates are not proof of engine encoding."""
import argparse,json,re
from pathlib import Path
p=argparse.ArgumentParser()
p.add_argument("catalogue",type=Path)
p.add_argument("output",type=Path)
a=p.parse_args()
cards=json.loads(a.catalogue.read_text(encoding="utf-8"))
patterns={
 "mode":r"【模式】选择\d+个",
 "multi_mode":r"【模式】选择[2-9]\d*个",
 "multi_target":r"选择(?:自己的|对手的|战场上的)(?:战场上的|手牌中的)?[2-9]\d*[个张]",
 "hand":r"选择自己的(?:手牌中的)?\d+张(?:手牌|[^，。\n]+)",
 "both_sides":r"选择战场上的",
 "multi_step":r"选择(?:自己的|对手的|战场上)[^\n]*选择(?:自己的|对手的|战场上)",
 "pre_effect":r"(?:抽取|随机)[^\n]*选择(?:自己的|对手的|战场上)",
}
groups={k:[] for k in patterns}
for id,c in cards.items():
 text="\n".join(dict.fromkeys([c[4] or "",c[7] or ""]))
 for k,r in patterns.items():
  if re.search(r,text):groups[k].append({"id":id,"name":c[0],"base":c[4],"evolved":c[7]})
result={"catalogue":len(cards),"uniqueCandidates":len({c["id"] for g in groups.values() for c in g}),"counts":{k:len(g) for k,g in groups.items()},"groups":groups,"note":"Text candidates, overlapping groups; not exhaustive engine verification."}
a.output.write_text(json.dumps(result,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
print(json.dumps(result["counts"],ensure_ascii=False))
