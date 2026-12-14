#!/usr/bin/env python3
"""Build a Japanese voice-state lookup from voices.json without downloading media."""
import argparse
from collections import Counter, defaultdict
import json
from pathlib import Path
import re

# Compare like events only. 'evolve' and 'super_evolve' are transition events,
# not the evolved/super-evolved form of a later attack or destruction.
PAIRS = {'evo_attack':'attack', 'evo_destroy':'destroy',
         'super_evo_attack':'attack', 'super_evo_destroy':'destroy',
         'super_evolve_attack':'attack', 'super_evolve_destroy':'destroy',
         'play_enhance':'play', 'play_sky':'play', 'play_super_sky':'play'}
CORE = {'play', 'attack', 'destroy', 'evolve', 'super_evolve'}

def counterpart(key):
    if key in PAIRS:
        return PAIRS[key]
    if re.fullmatch(r'play_(?:enhance_\d+|mode\d+)', key):
        return 'play'
    return None

def sound_url(slots,key):
    return (slots.get(key) or {}).get('url')

def group(key):
    if key in ('evolve','super_evolve'):
        return 'evolution_event'
    if key in ('attack','destroy','play','act','skill'):
        return 'named_event'
    if re.match(r'^play_(pair|cross|token)_', key):
        return 'interaction_as_named_by_source'
    if counterpart(key):
        return 'state_specific_name'
    return 'other_source_slot'

def row(entry, url, result=None):
    r={'card_id':entry[0], 'variant':entry[1]}
    if url is None:
        r['missing_audio_url']=True
    if result:
        r['comparison_to_base_slot']=result
    return r

def build(data):
    if data.get('audio_language')!='jpn':
        raise ValueError('Expected a Japanese voices.json export')
    slots=defaultdict(list)
    variants=defaultdict(list)
    families=defaultdict(set)
    variants_per_card={}
    for card_id,c in data['cards'].items():
        card_variants=[]; all_keys=set()
        for version,langs in c['variants'].items():
            if set(langs)!={'jpn'}:
                raise ValueError(f'Unexpected languages on {card_id}/{version}')
            items=langs['jpn']; all_keys.update(items)
            with_urls=0
            for key,entry in items.items():
                url=entry.get('url')
                base=counterpart(key)
                base_url=sound_url(items,base) if base else None
                cmp=None
                if base:
                    cmp=('state_url_missing' if not url else 'base_slot_or_url_missing' if not base_url
                         else 'same_url' if base_url==url else 'different_url')
                slots[key].append((card_id,version,url,cmp))
                with_urls+=bool(url)
                families[group(key)].add(key)
            base_items=c['variants'].get('base',{}).get('jpn',{})
            same, different, variant_only=0,0,0
            if version!='base':
                for key,e in items.items():
                    if not e.get('url'): continue
                    base_url=sound_url(base_items,key)
                    if not base_url: variant_only+=1
                    elif base_url==e['url']: same+=1
                    else: different+=1
            record={'variant':version,'slot_count':len(items),'slots_with_audio':with_urls,
                    'slots_outside_standard_event_names':sorted(set(items)-CORE)}
            if version!='base':
                record.update(same_url_as_base=same,different_url_than_base=different,
                              no_matching_base_url=variant_only)
            card_variants.append(record)
            variants[version].append((card_id,record))
        missing_trigger_slots=sorted(set(c['voice_triggers'])-all_keys)
        if card_variants or c['voice_triggers'] or c['voice_groups']:
            variants_per_card[card_id]={'variants':card_variants,
                                       'trigger_keys_without_any_jpn_slot':missing_trigger_slots,
                                       'has_source_voice_groups':bool(c['voice_groups'])}

    out={}
    for key, entries in sorted(slots.items()):
        comparison=Counter(x[-1] for x in entries if x[-1])
        with_url=[x for x in entries if x[2]]
        out[key]={'family':group(key), 'compare_against_same_variant_slot':counterpart(key),
                  'card_count':len({a[0] for a in entries}),
                  'cards_with_audio':len({a[0] for a in with_url}),
                  'card_variant_count':len(entries),
                  'audio_entries':len(with_url),
                  'distinct_urls':len({a[2] for a in with_url}),
                  'comparisons':dict(sorted(comparison.items())),
                  'references':[row((a,b),u,c) for a,b,u,c in entries]}
    if sum(x['audio_entries'] for x in out.values()) != data['stats']['audio_slots']:
        raise ValueError('Slot totals do not reconcile with voices.json')
    versions={}
    for v,entries in sorted(variants.items()):
        versions[v]=dict(card_count=len(entries),
            cards_with_audio=sum(x['slots_with_audio']>0 for _,x in entries),
            audio_entries=sum(x['slots_with_audio'] for _,x in entries),
            cards=[k for k,_ in entries])
    catalog=data['stats']
    return {'schema':1, 'audio_language':'jpn','state':data['state'],
            'coverage':{k:catalog[k] for k in ('catalog_cards','success_details','not_requested','not_found')},
            'rules':{'pointer':'voices.json → cards[card_id].variants[variant].jpn[slot]',
                     'trigger_pointer':'voices.json → cards[card_id].voice_triggers / voice_groups',
                     'comparison':'URL comparison only, no listening or binary content comparison; absence does not imply a fallback.',
                     'card_variants':'Card style, not an on-board state. State is represented by source slots.',
                     'labels':'family is for navigation only. Raw keys and conditions are in voices.json.'},
            'groups':{k:sorted(v) for k,v in sorted(families.items())},
            'by_slot':out,'by_variant':versions,'by_card':variants_per_card}

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('voices',nargs='?',default='voices.json',type=Path)
    p.add_argument('--output',default='voices.states.json',type=Path)
    a=p.parse_args()
    data=json.loads(a.voices.read_text(encoding='utf-8'))
    result=build(data)
    temp=a.output.with_suffix(a.output.suffix+'.tmp')
    temp.write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n',encoding='utf-8')
    temp.replace(a.output)

if __name__=='__main__':
    main()
