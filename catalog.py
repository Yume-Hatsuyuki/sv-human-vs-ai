"""Build the CHS card catalogue with Japanese name aliases for action logs."""
import json
import re
import time
from urllib.request import urlopen, Request
from pathlib import Path

def fetch_catalog(lang):
    cards = {}
    details = {}
    relations = {}
    specific_ids = set()
    offset = 0
    while True:
        url = f'https://shadowverse-wb.com/web/CardList/cardList?offset={offset}'
        for attempt in range(3):
            try:
                with urlopen(Request(url, headers={'Lang':lang}), timeout=20) as response:
                    data = json.load(response)['data']
                break
            except Exception:
                if attempt == 2:
                    raise
                time.sleep(2)
        details.update({str(k): v for k,v in data['card_details'].items()})
        relations.update({str(k): v for k,v in data.get('cards', {}).items()})
        specific = data.get('specific_effect_card_info') or []
        if isinstance(specific, list):
            specific_ids.update(str(v) for v in specific if isinstance(v, (str,int)))
        elif isinstance(specific, dict):
            specific_ids.update(map(str,specific))
            for k,v in specific.items():
                if isinstance(v,dict) and isinstance(v.get('common'),dict):
                    details[str(k)] = v
        for key, detail in data['card_details'].items():
            base = detail['common']
            evo = detail.get('evo') or {}
            cards[key] = [base['name'], base['cost'], base['atk'], base['life'],
                          re.sub(r'<[^>]+>', '', base['skill_text'] or ''),
                          base['card_image_hash'], evo.get('card_image_hash'),
                          re.sub(r'<[^>]+>', '', evo.get('skill_text') or ''),
                          None, {'skillText': base.get('skill_text') or '',
                                 'evoSkillText': evo.get('skill_text') or '',
                                 'relatedCardIds': detail.get('related_card_ids') or base.get('related_card_ids') or []}]
        size = len(data['sort_card_id_list'])
        if not size:
            raise ValueError('Empty page')
        offset += size
        if offset >= data['count']:
            break
        time.sleep(.35)
    if len(cards) < offset:
        raise ValueError(f'Incomplete {lang} catalogue')
    # Resolve after all pages: a special-effect reference can appear before
    # its detail. Never use unrelated tokens or infer from name alone.
    unresolved = []
    for key, card in cards.items():
        detail = details.get(key,{})
        info = relations.get(key,{})
        refs = info.get('specific_effect_card_ids') or detail.get('specific_effect_card_ids') or []
        related = info.get('related_card_ids') or card[9]['relatedCardIds']
        card[9]['relatedCardIds'] = related
        card[9]['specificEffectCardIds'] = [str(v) for v in refs]
        modes = []
        for ref in refs:
            variant = details.get(str(ref),{})
            common = variant.get('common') or {}
            type_id = str(common.get('type'))
            kind = {'4':'accelerate','2':'crystallize','3':'crystallize'}.get(type_id)
            cost = common.get('cost')
            if not kind or not isinstance(cost,(int,str)) or not str(cost).isdigit() or int(cost)>=int(card[1]) or not common.get('skill_text'):
                unresolved.append({'cardId':key,'ref':str(ref),'type':type_id,'cost':cost})
                continue
            modes.append({'kind':kind,'cost':int(cost),'text':common['skill_text'],
                          'imageHash':common.get('card_image_hash'),'cardId':str(ref),'source':'official-specific-effect'})
        # Some API snapshots identify the original card using base_card_id.
        # Only use this fallback for explicitly designated special-effect IDs.
        for ref in specific_ids:
            common = (details.get(ref) or {}).get('common') or {}
            if str(common.get('base_card_id')) != key or ref == key or any(m['cardId']==ref for m in modes):
                continue
            kind = {'4':'accelerate','2':'crystallize','3':'crystallize'}.get(str(common.get('type')))
            cost = common.get('cost')
            if kind and str(cost).isdigit() and int(cost)<int(card[1]) and common.get('skill_text'):
                modes.append({'kind':kind,'cost':int(cost),'text':common['skill_text'],'imageHash':common.get('card_image_hash'),'cardId':ref,'source':'official-specific-effect'})
        if modes:
            card[9]['alternateModes'] = sorted(modes,key=lambda m:(m['kind'],m['cost'],m['cardId']))
    # Verified card-specific stopgap, only until the official reference resolves.
    if lang == 'chs' and '10844120' in cards:
        meta = cards['10844120'][9]
        if not any(m['kind']=='accelerate' for m in meta.get('alternateModes',[])):
            meta.setdefault('alternateModes',[]).append({'kind':'accelerate','cost':3,'text':'使自己的能量点最大值+1。','source':'verified-card-description'})
    if lang == 'chs':
        audit = {'cards':len(cards),'specificEffectIds':sorted(specific_ids),'unresolved':unresolved,
                 'modes':[{'cardId':key,**m} for key,card in cards.items() for m in card[9].get('alternateModes',[])]}
        Path('public/alternate-mode-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2),encoding='utf8')
        print('Alternate modes:',len(audit['modes']),'unresolved references:',len(unresolved),flush=True)
    return cards

cards = fetch_catalog('chs')
# Japanese aliases are optional; a localization failure must not prevent
# publishing an otherwise working battle client.
try:
    japanese = fetch_catalog('ja')
    matched = 0
    for key, card in cards.items():
        if key in japanese and japanese[key][0]:
            card[8] = japanese[key][0]
            matched += 1
    print(f'Japanese aliases: {matched}/{len(cards)}')
except Exception as exc:
    print(f'WARNING: Japanese aliases unavailable: {exc}')
Path('public/cards.json').write_text(json.dumps(cards, ensure_ascii=False),encoding='utf8')
print(len(cards))
