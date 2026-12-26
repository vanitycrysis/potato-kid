from pathlib import Path
import sys,base64,json,math,random,re,io,html,functools
from PIL import Image,ImageFont
from math import sin,cos,pi
from functools import lru_cache as cache
D=sys.argv[1];A=D=='a'
out=Path(D);out.mkdir(exist_ok=True)
def file(name):return out/(D+'-'+name)
root=Path('../../..')
font=root/'assets/fonts/patrick-hand/PatrickHand-Regular.ttf'
def enc(b):return base64.b64encode(b).decode()
def n(v):return str(round(v,3))
def col(c):return 'none' if not c else c if c.startswith('url') else '#'+c
def att(c,s,w):return f'fill="{col(c)}" stroke="{col(s)}" stroke-width="{w}"'
def g(a,x=0,y=0,k=1,t=0,o=1,h=None,id=''):
 return f'<g transform="translate({n(x)} {n(y)}) rotate({n(t)}) scale({n(k)} {n(h if h!=None else k)})" opacity="{n(o)}"'+(f' id="{id}"' if id else '')+'>'+a+'</g>'
def tag(id,a):return '<g id="'+id+'">'+a+'</g>'
def p(d,c=None,s=None,w=1.8):return f'<path d="{d}" {att(c,s,w)}/>'
def l(d,c=None,w=1.7):return p(d,None,c or I,w)
def e(x,y,a,b,c,s=None,w=1.7):return f'<ellipse cx="{x}" cy="{y}" rx="{a}" ry="{b}" {att(c,s,w)}/>'
def dot(x,y,a,c,s=None,w=1.7):return e(x,y,a,a,c,s,w)
def r(x,y,a,b,c,m=0,s=None,w=1.7):return f'<rect x="{x}" y="{y}" width="{a}" height="{b}" rx="{m}" {att(c,s,w)}/>'
def dash(a,d='4 4'):return '<g stroke-dasharray="'+d+'">'+a+'</g>'
@cache(None)
def ft(z):return ImageFont.truetype(str(font),z*4)
def tw(txt,z):return ft(z).getlength(txt)/4
def txt(x,y,a,z=20,c=None,align='middle',maxw=0,b=0):
 if maxw and tw(str(a),z)>maxw+.1:
  print('fit',a,z,round(tw(str(a),z)),maxw)
  while z>16 and tw(str(a),z)>maxw:z-=1
 ink=col(c or I)
 return f'<text x="{x}" y="{round(y+z*.325,2)}" text-anchor="{align}" fill="{ink}" font-size="{z}" stroke="{ink}" stroke-width="{b}">'+html.escape(str(a))+'</text>'
def t(x,y,a,z=20,c=None,maxw=0,b=0):return txt(x,y,a,z,c,'start',maxw,b)
def end(x,y,a,z=20,c=None,maxw=0,b=0):return txt(x,y,a,z,c,'end',maxw,b)
def para(x,y,a,z=18,width=310,dy=22,c=None,center=False):
 lines=[]
 for s in a.split('|'):
  line=''
  for w in s.split():
   if tw((line+' '+w).strip(),z)>width and line:lines.append(line);line=''
   line=(line+' '+w).strip()
  lines.append(line)
 return ''.join((txt if center else t)(x,y+i*dy,q,z,c) for i,q in enumerate(lines))
def grad(id,*colors):
 return f'<linearGradient id="{id}" x2="0" y2="1">'+''.join(f'<stop offset="{i/(len(colors)-1)}" stop-color="#{c}"/>' for i,c in enumerate(colors))+'</linearGradient>'
def img(src,x,y,w,h):return f'<image x="{x}" y="{y}" width="{w}" height="{h}" href="data:image/png;base64,{enc(src)}"/>'
@cache(None)
def land(d):
 base=Path('../map')/d/(d+'-whole-map.png')
 cast=Image.open(base.with_name(d+'-cast-0.png')).convert('RGBA');w,h=cast.size
 x,y=1536-w//2,2688-h//2
 bg=Image.open(base).convert('RGBA').crop((x,y,x+w,y+h))
 bg.alpha_composite(cast)
 b=io.BytesIO();bg.convert('RGB').resize((412,892),Image.Resampling.LANCZOS).save(b,'PNG')
 return img(b.getvalue(),0,0,412,892)
rig,wild=[json.loads((root/f'art/data/kid_{f}.json').read_text()) for f in ('rig_v2','wild_v1')]
names={q['id']:q['name'].replace(' Kid','') for q in json.loads((root/'src/content/kids.json').read_text())}
@cache(None)
def raw(a):
 s=next((root/'art/src').glob('**/'+a+'.svg')).read_text(encoding='utf-8-sig')
 return '<g stroke="none" fill="black">'+re.sub(r'^.*?<svg[^>]*>|</svg>.*$','',s,flags=re.S)+'</g>'
@cache(None)
def portrait(name,pose='stand',body='round',face='classic'):
 f=rig['faces'][face]
 if name in wild['types']:
  a=wild['types'][name]
  return raw(a['frames'][pose]['asset'])+g(g(raw(f['states']['open']),*[-j for j in f['sourcePivot']]),*a['faceAnchorPx'],a['faceScale'])
 fr=rig['bodies'][body]['frames'][pose]
 def part(asset,at,pivot,fit=(1,1)):
  v=fr['attachments'][at];sx,sy=v['scale']
  return g(g(raw(asset),-pivot[0],-pivot[1]),*v['position'],sx*fit[0],v['rotationDeg'],h=sy*fit[1])
 def layer(l):return ''.join(part(c['asset'],c['attachTo'],c['sourcePivot'],c['fitByBody'][body]) for c in rig['costumes'][name]['components'] if c['layer']==l)
 return layer('back')+raw(fr['asset'])+part(f['states']['open'],'face_centre',f['sourcePivot'])+layer('front')
def kid(name,x,y,size,pose='stand',body='round',face='classic'):
 return g(g(portrait(name,pose,body,face),-128,-128),x,y,size/256)
def svg(content,w=412,h=892,k=1):
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w*k}" height="{h*k}" viewBox="0 0 {w} {h}" stroke-linecap="round" stroke-linejoin="round" font-family="Patrick" font-weight="400"><defs><style>@font-face{{font-family:Patrick;src:url(data:font/ttf;base64,'+enc(font.read_bytes())+')}}</style>'+defs+'</defs>'+content+'</svg>'
def save(name,content,w=412,h=892,k=1):
 a=svg(content,w,h,k)
 file(name+'.svg').write_text(a,encoding='utf8')
 file(name+'.html').write_text('<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Potato Kid · '+name+'</title><style>body{background:#292d2b;margin:0}svg{display:block;max-width:100%;height:auto;margin:auto}</style>'+a,encoding='utf8')
 if name in ('rare','rare-coast'):
  with file(name+'.html').open('a',encoding='utf8') as stream:
   stream.write("""<style>
#sheet,#dusk,#hudVeil{transition:opacity 230ms}#depart{transition:transform 280ms ease-out}
.closed #depart{transform:translateY(0px);transition:transform 180ms ease-out 100ms}.closed #sheet,.closed #dusk,.closed #hudVeil{opacity:0}
.closed #sheet{transition-duration:150ms}.closed svg,#go,#dismiss{cursor:pointer}
@media(prefers-reduced-motion:reduce){#sheet,#dusk,#hudVeil,#depart,.closed #depart{transition:none}}
</style><script>
document.querySelector('svg').onclick=e=>{
 const box=e.currentTarget.getBoundingClientRect(),x=(e.clientX-box.left)*412/box.width,y=(e.clientY-box.top)*892/box.height
 if(document.body.classList.contains('closed')||(x>322&&y>80&&y<146)||(x>58&&x<354&&y>723&&y<813))document.body.classList.toggle('closed')
}
</script>""")
def load(f):exec(Path(f+'.py').read_text(encoding='utf-8-sig'),globals())
load('palette'+D)
load('icons')
load('frame'+D)
load('screens')
if not A:load('market')
load('second')
load('second'+D)
if __name__=='__main__':
 for page in (sys.argv[2:] or pages):
  if page=='elements':load('elements')
  elif page=='motion':load('motion')
  else:save(page,screen(page))

