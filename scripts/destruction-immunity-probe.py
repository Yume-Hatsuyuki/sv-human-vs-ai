import json,re,urllib.request
url='https://sva.hypd.asia/data/cards.json'
with urllib.request.urlopen(url,timeout=30) as r:
    cards=json.load(r)
assert isinstance(cards,list) and len(cards)>800, 'Incomplete catalogue'
print('CATALOG_COUNT',len(cards),flush=True)
pat=re.compile(r'(?:不会|无法|不能)[^。；！？\n「」『』]{0,40}被[^。；！？\n「」『』]{0,30}破坏|(?:免疫|不受)[^。；！？\n]{0,20}破坏')
for c in cards:
    skills=[re.sub(r'<[^>]*>','',x.get('text_chs') or '') for x in c.get('skill_texts',[])]
    matches=[s for s in skills if pat.search(s)]
    if matches or any(re.search(r'【土之印】(?:\n|$)',s) for s in skills):
        print('MATCH',json.dumps({'id':c['card_id'],'name':c['name_chs'],'type':c['type'],'tribe':c.get('tribe_name'),'text':matches or [s for s in skills if '【土之印】' in s]},ensure_ascii=False),flush=True)
