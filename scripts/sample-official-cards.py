import json, io, time
from urllib.request import Request,urlopen
from PIL import Image
def fetch(url,headers={}):
    with urlopen(Request(url,headers={"User-Agent":"SV card sample audit/1.0",**headers}),timeout=25) as r: return r.read()
data=json.loads(fetch("https://shadowverse-wb.com/web/CardList/cardList?offset=0",{"Lang":"chs"}))["data"]
samples=[]
seen=set()
for id,d in data["card_details"].items():
    c=d["common"]
    key=(str(c.get("cost")),str(c.get("atk")),str(c.get("life")))
    if int(c.get("life") or 0)>0 and key not in seen:
        seen.add(key);samples.append((id,c,"base"))
        if len(samples)==4:break
if samples:
    id,c,_=samples[0]
    e=data["card_details"][id].get("evo") or {}
    if e.get("card_image_hash"):samples.append((id,e,"evo"))
# Pick additional large values from the first public page if available.
for id,d in data["card_details"].items():
    c=d["common"]
    if max(int(c.get(k) or 0) for k in ("cost","atk","life"))>=10 and int(c.get("life") or 0)>0:
        samples.append((id,c,"base"));break
images=[]
for id,c,form in samples:
    h=c["card_image_hash"]
    url="https://shadowverse-wb.com/uploads/card_image/chs/card/"+h+".png"
    im=Image.open(io.BytesIO(fetch(url))).convert("RGBA")
    print("SAMPLE",id,form,c.get("name"),"stats",c.get("cost"),c.get("atk"),c.get("life"),"size",im.size,"url",url,flush=True)
    if form=="base":images.append(im)
    w,h=im.size
    for name,box in [("cost",(0,0,.29,.25)),("attack",(0,.77,.29,1)),("health",(.71,.77,1,1))]:
        x1,y1,x2,y2=[round(v*(w if i%2==0 else h)) for i,v in enumerate(box)]
        region=im.crop((x1,y1,x2,y2))
        small=region.resize((36,30),Image.Resampling.BOX)
        print(name,box)
        for y in range(small.height):
            line=""
            for x in range(small.width):
                r,g,b,a=small.getpixel((x,y))
                if a<80: k=" "
                elif min(r,g,b)>165 and max(r,g,b)-min(r,g,b)<65:k="W"
                elif max(r,g,b)<65:k="."
                elif b>r*1.25 and b>g*1.05:k="B"
                elif g>r*1.25 and g>b*1.08:k="G"
                elif r>g*1.23 and r>b*1.15:k="R"
                elif r>b*1.28 and g>b*1.2:k="Y"
                else:k="o"
                line+=k
            print(line)
        for yy in [.15,.3,.5,.7,.85]:
            print("RGB",yy,[region.getpixel((round((region.width-1)*xx),round((region.height-1)*yy))) for xx in [.1,.2,.3,.4,.5,.6,.7,.8,.9]])
    time.sleep(1)

from statistics import median
# Find common chromatic stat interiors, skipping artwork and digit pixels.
for name,box,ch in [("cost",(0,30,130,155),"g"),("attack",(0,550,125,680),"b"),("health",(410,550,520,680),"r")]:
    def color(p):
        r,g,b,a=p
        return a>240 and (g>r*1.25 and g>b*1.12 if ch=="g" else b>r*1.35 and b>g*1.3 if ch=="b" else r>g*1.35 and r>b*1.35)
    def common(x,y):
        pp=[im.getpixel((x,y)) for im in images]
        q=[p for p in pp if color(p)]
        if len(q)<max(2,len(images)-2):return None
        # Stat background is consistent across cards.
        for p in q:
            close=[v for v in q if max(abs(p[k]-v[k]) for k in range(3))<=12]
            if len(close)>=max(2,len(images)-2): return tuple(round(median([v[k] for v in close])) for k in range(3))
        return None
    print("MEASURE",name)
    for y in range(box[1],box[3],5):
        points=[(x,p) for x in range(box[0],box[2]) if (p:=common(x,y)) is not None]
        if len(points)<8: continue
        print(y,points[0][0],points[-1][0],tuple(round(median([p[k] for x,p in points])) for k in range(3)))
