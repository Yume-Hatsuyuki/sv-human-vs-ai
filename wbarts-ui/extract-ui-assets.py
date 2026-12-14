#!/usr/bin/env python3
"""Index public website UI references; default run does not request any images."""
import argparse
import hashlib
import html
import io
import json
import re
import time
from pathlib import Path
from urllib.parse import urljoin, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from xml.etree import ElementTree

W = 'https://sva.hypd.asia'
O = 'https://shadowverse-wb.com'
A = 'https://anniv.shadowverse-wb.com'
ORIGIN = 'https://sv-hm-vs-ai.yume-hatsuyuki.moe'
SOURCES = {
    'gamecard.js': W+'/static/js/gamecard.js',
    'state.txt': W+'/static/js/state.js',
    'style.css': W+'/static/css/style.css',
    'foil.js': W+'/static/js/foil.js',
    'official.html': O+'/en/deck/cardslist/',
    'battle.html': O+'/en/system/cardbattle/battle/',
    'anniv.txt': A+'/en/',
}
CLASSES = ('neutral','elf','royal','witch','dragon','nightmare','bishop','nemesis')
WB_TERMS = W+'/en/terms'
OFFICIAL_TERMS = O+'/en/guideline/'
FANKIT = O+'/en/special/fankit/'
BOUNDS = 2_000_000
last_request = 0
KEYS = ('location','content-type','cache-control','access-control-allow-origin','cross-origin-resource-policy','etag','vary')

def headers(status, mapping):
    return {'status':status,**{k:mapping[k] for k in KEYS if k in mapping}}

def tick():
    global last_request
    time.sleep(max(0,2-(time.monotonic()-last_request)))
    last_request=time.monotonic()

def safe(url):
    p=urlsplit(url)
    if p.scheme!='https' or p.netloc not in {'sva.hypd.asia','shadowverse-wb.com','anniv.shadowverse-wb.com'}:
        raise ValueError(f'Unexpected endpoint: {url}')

class Redirect(HTTPRedirectHandler):
    def __init__(self, hops):
        self.hops=hops
    def redirect_request(self, req, fp, code, msg, h, newurl):
        safe(newurl)
        self.hops.append(headers(code,h))
        tick()
        return super().redirect_request(req,fp,code,msg,h,newurl)

def get(url, limit):
    safe(url)
    hops=[]
    tick()
    req=Request(url,headers={'Origin':ORIGIN,'User-Agent':'Public-UI-reference-index/1.0'})
    with build_opener(Redirect(hops)).open(req,timeout=25) as resp:
        b=resp.read(limit+1)
        if len(b)>limit: raise ValueError(f'Response exceeds sample limit: {url}')
        hops.append(headers(resp.status,resp.headers))
        return b,hops

def extract(sources):
    assets={}
    def add(id, *, source, kind, url=None, **extra):
        assert id not in assets
        assets[id]=dict(kind=kind,source=SOURCES[source],url=url,
                        dimensions=None,format=(url.rsplit('.',1)[-1].upper() if url else None),
                        alpha_channel=None, has_transparent_pixels=None,
                        sprite_rect_px=None, http_sample=None,
                        policy_reference=WB_TERMS if SOURCES[source].startswith(W) else OFFICIAL_TERMS,
                        **extra)
    js=sources['gamecard.js']
    path=re.search(r"return '([^']*frame2d_)' \+ getCardKind\(card\) \+ '_' \+ getCardRarityName\(card.rarity\) \+ '\.png'",js)[1]
    classes_path=re.search(r"return '([^']*card2d_class_icon_)' \+ cls \+ '\.png'",js)[1]
    rarity=dict(re.findall(r"(\d+): '([a-z]+)'",re.search(r"RARITY_NAME_MAP = \{([^}]+)\}",js)[1]))
    kind=dict(re.findall(r"card\.type === (\d+)\) return '([a-z]+)'",js))
    assert set(kind.values())=={'follower','amulet','spell'} and len(rarity)==4
    for t,k in kind.items():
        for r,label in rarity.items():
            add(f'wb.frame.{k}.{label}',source='gamecard.js',kind='standalone_raster',
                url=urljoin(W+'/',path+f'{k}_{label}.png'), card_type_id=int(t), rarity_id=int(r),
                context='wbarts_game_card_canvas',
                selection_depends_on=['type','rarity'], evidence='frontend_url_rule')
    state=sources['state.txt']
    class_block=re.search(r'const CLASSES = \[(.*?)\];',state,re.S)[1]
    class_rows=re.findall(r'\{ id: (\d+),.*?icon: "(data/ui/class_([a-z]+)\.svg)"',class_block)
    assert tuple(row[2] for row in class_rows)==CLASSES
    for id,icon,label in class_rows:
        add(f'wb.class.{label}',source='gamecard.js',kind='standalone_raster',
            url=urljoin(W+'/',classes_path+f'{id}.png'),class_id=int(id),evidence='frontend_url_rule')
        add(f'wb.filter.class.{label}',source='state.txt',kind='standalone_vector',
            url=urljoin(W+'/',icon),class_id=int(id),context='wbarts_class_filter',evidence='frontend_mapping')
    cost_block=re.search(r'const COSTS = \[(.*?)\];',state,re.S)[1]
    costs=re.findall(r'\{ value: (\d+), label: "([^"]+)", icon: "([^"]+)"',cost_block)
    assert len(costs)==11
    for id,label,path in costs:
        add(f'wb.filter.cost.{id}',source='state.txt',kind='standalone_raster',
            url=urljoin(W+'/',path),context='wbarts_cost_filter_number_baked_in',label=label,evidence='frontend_mapping')
    official=sources['official.html']
    for x in sorted(set(re.findall(r'"(/assets/images/common/common/class/class_[a-z]+\.svg)"',official))):
        label=x.rsplit('class_',1)[1].split('.')[0]
        add(f'cyg.class.{label}',source='official.html',kind='standalone_vector',
            url=urljoin(O,x),context='official_card_library',evidence='public_html')
    assert sum(i.startswith('cyg.class.') for i in assets)==len(CLASSES)
    for selector,x in re.findall(r'\.cost-([0-9]+)\{background-image:url\((/assets/images/common/common/deck/cost/cost_[^()]+\.png)\)',sources['official-css.txt']):
        add('cyg.filter.cost.'+selector,source='official-css.txt',kind='standalone_raster',
            url=urljoin(O,x),context='deck_portal_cost_filter_number_baked_in',evidence='public_css',selector='.cost-'+selector)
    assert sum(i.startswith('cyg.filter.cost.') for i in assets)==11
    anniv=sources['anniv.txt']
    for x in sorted(set(re.findall(r'"(/_app/immutable/assets/updateinfo6_img\.[\w-]+\.webp)"',anniv))):
        assert re.search(r'Card Sleeve Set',anniv)
        key=x.rsplit('/',1)[1].split('.')[1]
        add('cyg.reference.sleeve_promo.'+key,source='anniv.txt',kind='composite_reference',url=urljoin(A,x),
            context='anniversary_sleeve_promotional_preview_not_isolated_cardback')
    battle=sources['battle.html']
    for m in re.finditer(r'<span class="icon _(\d+)">\s*(<picture>.*?</picture>)(.*?)</span>',battle,re.S):
        i,p,label=m.groups()
        if 'ability_icon'+i+'.' not in p: continue
        for platform,key in [('desktop','srcset'),('mobile','src')]:
            x=re.search(r'\b'+key+r'="([^"]+)"',p)[1]
            add(f'cyg.ability.{i}.{platform}',source='battle.html',kind='standalone_raster',
                url=urljoin(O,x),official_label=html.unescape(label).strip(),
                context='official_battle_guide',evidence='public_html')
    assert sum(i.startswith('cyg.ability.') for i in assets)==14
    for k,sel in [('rarity','rarity-dot'),('cost','deck-cost-badge'),('attack','deck-atk-badge'),('health','deck-life-badge')]:
        assert re.search(r'\.'+sel+r'\s*\{',sources['style.css'])
        add(f'wb.css.{k}',source='style.css',kind='css_drawn',selector='.'+sel,context='wbarts_site_only')
    coords={}
    for name in ('GC','GC_FULL'):
        block=re.search(r'var '+name+r' = \{(.*?)\n\};',js,re.S)[1]
        coords[name]=dict((k,int(v)) for k,v in re.findall(r'(canvas[WH]):\s*(\d+)',block))
        for section,props in re.findall(r'(\w+):\s*\{([^}]+)\}',block):
            coords[name][section]=dict((k,int(v)) for k,v in re.findall(r'(\w+):\s*(\d+)',props))
    assert 'ctx.fillText' in js and 'ctx.drawImage(frameImg, cfg.frame.dx' in js
    add('wb.canvas.card',source='gamecard.js',kind='program_generated',canvas_layout=coords,context='wbarts_site_only')
    mat = re.search(r'fetch\("(data/foil/index\.json)"\)',sources['foil.js'])[1]
    add('wb.foil.card',source='foil.js',kind='program_generated',manifest_url=urljoin(W+'/',mat),
        context='card_art_material_index_not_ui_atlas')
    boards=list(dict.fromkeys(re.findall(r'"(/assets/images/(?:sp/en/system/cardbattle/battle/)?howto(?:\.[\w-]+)?\.(?:jpg|webp))"',battle)))
    for i,x in enumerate(boards):
        add(f'cyg.reference.board.{i+1}',source='battle.html',kind='composite_reference',
            url=urljoin(O,x),context='illustrated_official_guide_not_independent_ui')
    overlay_labels={}
    for n,block in re.findall(r'<li class="js-select" data-number="(\d+)">(.*?)</li>',battle,re.S):
        m=re.search(r'<div class="ttl">(.*?)</div>',block,re.S)
        if m: overlay_labels[n]=' '.join(html.unescape(re.sub(r'<[^>]+>',' ',m[1])).split())
    for id,x in re.findall(r'<li[^>]*><picture><img src="(/assets/images/howto_(\d+)\.[\w-]+\.png)"',battle):
        add('cyg.guide.overlay.'+x,source='battle.html',kind='guide_overlay',
            url=urljoin(O,id),official_label=overlay_labels.get(x),
            context='official_guide_highlight_layer_not_an_individual_hud_sprite',evidence='public_html')
    assert sum(k.startswith('cyg.guide.overlay.') for k in assets)==12
    return assets

SAMPLES = {'frame_follower':'wb.frame.follower.bronze','frame_amulet':'wb.frame.amulet.gold',
           'frame_spell':'wb.frame.spell.legend','class_wb':'wb.class.neutral',
           'class_cyg':'cyg.class.neutral','status_cyg':'cyg.ability.2.desktop',
           'cost_cyg':'cyg.filter.cost.1','cost_wb':'wb.filter.cost.1','guide_overlay':'cyg.guide.overlay.8'}

def image_meta(b):
    if b.lstrip().startswith((b'<svg',b'<?xml')):
        node=ElementTree.fromstring(b)
        assert node.tag.split('}')[-1]=='svg'
        return dict(format='SVG',view_box=node.attrib.get('viewBox'),
                    svg_size_attrs={k:node.attrib[k] for k in ('width','height') if k in node.attrib})
    from PIL import Image
    with Image.open(io.BytesIO(b)) as im:
        assert im.width*im.height<20_000_000
        bands=im.getbands()
        alpha=('A' in bands or 'transparency' in im.info)
        interval=im.convert('RGBA').getchannel('A').getextrema()
        return dict(format=im.format,dimensions=list(im.size),alpha_channel=alpha,
                    alpha_range=list(interval),has_transparent_pixels=interval[0]<255)

def curl_headers(path):
    chain=[]
    for block in re.split(r'\r?\n\r?\n',path.read_text()):
        lines=block.splitlines()
        if not lines or not lines[0].startswith(('HTTP/2 ','HTTP/1.1 ','HTTP/3 ')): continue
        code=int(lines[0].split()[1])
        h={k.strip().lower():v.strip() for l in lines[1:] if ':' in l for k,v in [l.split(':',1)]}
        if 'content-type' in h or 'location' in h: chain.append(headers(code,h))
    assert chain and chain[-1]['status']==200
    return chain

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('--output',default=Path('ui-assets.json'),type=Path)
    p.add_argument('--snapshots',type=Path,help='Read previously saved public source documents, no network')
    g=p.add_mutually_exclusive_group()
    g.add_argument('--verify-samples',action='store_true',help='Request ONLY nine fixed samples for metadata; requires Pillow')
    g.add_argument('--local-samples',type=Path,help='Analyze existing sample binaries and curl headers; requires Pillow')
    args=p.parse_args()
    docs={k:(args.snapshots/k).read_bytes() if args.snapshots else get(url,4_000_000)[0] for k,url in SOURCES.items()}
    css_path=re.search(rb'href="(/assets/css/index\.[\w-]+\.css)"',docs['official.html'])[1].decode('ascii')
    SOURCES['official-css.txt']=urljoin(O,css_path)
    docs['official-css.txt']=(args.snapshots/'official-css.txt').read_bytes() if args.snapshots else get(SOURCES['official-css.txt'],4_000_000)[0]
    assets=extract({k:v.decode('utf-8-sig') for k,v in docs.items()})
    n=0
    if args.verify_samples or args.local_samples:
        for name,key in SAMPLES.items():
            entry=assets[key]
            if args.local_samples:
                b=(args.local_samples/(name+'.bin')).read_bytes()
                h=curl_headers(args.local_samples/(name+'.headers'))
            else:
                b,h=get(entry['url'],BOUNDS)
            entry.update(image_meta(b),http_sample={'origin':ORIGIN,'hops':h}, evidence='sample_decoded')
            n+=1
    report=dict(schema=1,scope='public_web_references_not_a_game_client_asset_dump',
                sources={k:dict(url=SOURCES[k],sha256=hashlib.sha256(v).hexdigest()) for k,v in docs.items()},
                license_references={'wbarts_terms':WB_TERMS,'official_content_guidelines':OFFICIAL_TERMS,'fan_kit_own_terms':FANKIT},
                sample_count=n, assets=assets,
                unverified_or_not_found={
                   'hand_frame_by_class':'WBArts selects by type + rarity; no class-specific client frame verified.',
                   'battle_arch_follower':'Guide composite only; no independent source found on checked surfaces.',
                   'battle_amulet':'WBArts reference is a rectangular card frame, not a battle amulet.',
                   'normal_evolved_super_evolved_frames':'No independent state-based frame set found in checked web sources.',
                   'stat_backgrounds':'PP, attack and health shapes are baked into inspected WBArts frames; CSS badges are separate lookalikes, not original game textures.',
                   'countdown_background':'No independent source found.',
                   'sleeves':'No reusable default cardback or full sleeve index verified.',
                   'sprite_atlas':'No battle-UI atlas or crop map found; canvas positions are destination layout, not atlas rectangles.'
                })
    args.output.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')

if __name__=='__main__': main()
