import json,re,urllib.request
url='https://sv-hm-vs-ai.yume-hatsuyuki.moe/cards.json'
with urllib.request.urlopen(url,timeout=30) as r:
    cards=json.load(r)
assert isinstance(cards,dict) and len(cards)>800, 'Incomplete catalogue'
print('CATALOG_COUNT',len(cards),flush=True)
pat=re.compile(r'(?:不会|无法|不能)[^。；！？\n「」『』]{0,40}被[^。；！？\n「」『』]{0,30}破坏|(?:免疫|不受)[^。；！？\n]{0,20}破坏')
for id,c in cards.items():
    meta=c[9] if len(c)>9 and isinstance(c[9],dict) else {}
    skills=list(dict.fromkeys(re.sub(r'<[^>]*>','',s or '') for s in [c[4],c[7] if len(c)>7 else '',meta.get('skillText'),meta.get('evoSkillText')]))
    matches=[s for s in skills if pat.search(s) or re.search(r'(?:【|〖)土之印(?:】|〗)(?:\s|$)',s)]
    if matches: print('MATCH',json.dumps({'id':id,'name':c[0],'text':matches},ensure_ascii=False),flush=True)
