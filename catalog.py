"""Build the CHS card catalogue with Japanese name aliases for action logs."""
import json
import re
import time
from urllib.request import urlopen, Request
from pathlib import Path

def fetch_catalog(lang):
    cards = {}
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
