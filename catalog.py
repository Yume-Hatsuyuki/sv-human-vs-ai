"""Build a Simplified Chinese lookup table from the public card list."""
import json
import re
import time
from urllib.request import urlopen, Request
from pathlib import Path

cards = {}
offset = 0
while True:
    url = f'https://shadowverse-wb.com/web/CardList/cardList?offset={offset}'
    for attempt in range(3):
        try:
            with urlopen(Request(url, headers={'Lang':'chs'}), timeout=20) as response:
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
                      re.sub(r'<[^>]+>', '', evo.get('skill_text') or '')]
    size = len(data['sort_card_id_list'])
    if not size:
        raise ValueError('Empty page')
    offset += size
    if offset >= data['count']:
        break
    time.sleep(.35)
if len(cards) < offset:
    raise ValueError('Incomplete catalogue')
Path('public/cards.json').write_text(json.dumps(cards, ensure_ascii=False),encoding='utf8')
print(len(cards))
