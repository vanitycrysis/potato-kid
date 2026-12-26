from pathlib import Path
import random,sys,math,subprocess,json,base64,re
from math import sin,cos,pi
from PIL import Image,ImageOps,ImageDraw,ImageFont
A=sys.argv[1]=='a'
id='a' if A else 'b'
root=Path('../../..')
rig,act=[json.loads((root/f'art/data/kid_{f}.json').read_text()) for f in ('rig_v2','activity_v1')]
font=root/'assets/fonts/patrick-hand/PatrickHand-Regular.ttf'
def b64(data):return base64.b64encode(data).decode()
def n(v):return str(round(v,3))
I='464638' if A else '3C4856'
D='64503e' if A else '534955'
W='fff1d5';Y='f4bd54';C='bd655b';H='d8b576';L='a5b58a';T='96bbc0';P='d19871'
G='bcd888' if A else 'e9cd94';J='597d50' if A else '467776';V='87b958' if A else '70ad93'
Q='e87759' if A else 'da5e54'
R=random.Random(33)
u=R.uniform;pick=R.choice
def color(c):return 'none' if not c else c if c.startswith('url') else '#'+c
def style(c,s,w):return f'fill="{color(c)}" stroke="{color(s)}" stroke-width="{w}"'
def p(d,c=None,s=I,w=5):return f'<path d="{d}" {style(c,s,w)}/>'
def e(x,y,a,b,c,s=None,w=4):return f'<ellipse cx="{n(x)}" cy="{n(y)}" rx="{n(a)}" ry="{n(b)}" {style(c,s,w)}/>'
def r(x,y,a,b,t,c,s=I,w=5):return f'<rect x="{n(x)}" y="{n(y)}" width="{n(a)}" height="{n(b)}" rx="{n(t)}" {style(c,s,w)}/>'
def g(shape,x=0,y=0,k=1,t=0,h=None,o=1):return f'<g transform="translate({n(x)} {n(y)}) rotate({n(t)}) scale({n(k)} {n(k if h==None else h)})" opacity="{n(o)}">{shape}</g>'
def line(d,c=I,w=4):return p(d,None,c,w)
def dot(x,y,a,c,s=None,w=4):return e(x,y,a,a,c,s,w)
def text(x,y,txt,size=42,c=I,a='middle'):return f'<text x="{x}" y="{y}" font-family="Pat" font-size="{size}" text-anchor="{a}" fill="#{c}">{txt}</text>'
def shade(a,b=0,x=0,y=0):
 b=b or a*.25
 return e(x,y,a*1.21,b*1.12,'url(#shade)')
def grad(name,cols,rad=False):
 tag='radialGradient' if rad else 'linearGradient'
 d='' if rad else 'x2="0" y2="1"'
 return f'<{tag} id="{name}" {d}>'+''.join(f'<stop offset="{i/(len(cols)-1)}" stop-color="#{c}"/>' for i,c in enumerate(cols))+f'</{tag}>'
def svg(w,h,art,letters=False):
 defs=grad('lawn',['99c27c','c6dc90','b4d588','cada8c','9ac47e'] if A else ['d6be91','eed9a6','f0d499','eed6aa','dfbe87'])+grad('wet',['69b5b4','97d7c9','78c5b5'] if A else ['579ba8','85c7c6','70b6bd'])+grad('gold',['fff6aa','f6c05a'])+grad('tile',['fa996a','da6047'])+grad('wall',['f3cd8c','fff0bd','f6da9a'])+grad('light',['fffbdc','fff5a6'],True)
 defs+='<radialGradient id="shade"><stop stop-color="#343222" stop-opacity=".35"/><stop offset=".56" stop-color="#343322" stop-opacity=".21"/><stop offset="1" stop-color="#39432c" stop-opacity="0"/></radialGradient>'
 if letters:defs+='<style>@font-face{font-family:Pat;src:url(data:font/ttf;base64,'+b64(font.read_bytes())+')}</style>'
 return f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" stroke-linecap="round" stroke-linejoin="round"><defs>{defs}</defs>{art}</svg>'
def file(key):return Path(id+'/'+id+'-'+key)
def render(items):
 files=[]
 for key,img in items.items():
  f=file(key).with_suffix('.svg');f.write_text(img,encoding='utf8');files.append(str(f))
 subprocess.run(['node','render.mjs']+files,check=True)
def show(key,width=1050):
 im=Image.open(file(key).with_suffix('.png')).convert('RGB');im.thumbnail((width,1900),Image.Resampling.LANCZOS);im.save(file(key+'-proof.png'))
 ImageOps.grayscale(im).save(file(key+'-grey.png'))
def raw(asset):
 s=next((root/'art/src').glob(f'*/{asset}.svg')).read_text(encoding='utf-8-sig')
 return '<g stroke="none" fill="black">'+re.sub(r'^.*?<svg[^>]*>|</svg>.*$','',s,flags=re.S)+'</g>'
def kid(i=0,pose='stand',blink='open',name=None,body=None,face=None):
 body=body or ['round','bean','squat','tall'][i%4];face=face or ['classic','dreamy','wide','crooked'][i%4]
 name=name or ['plain','baker','snow','flower','bee','tea','pinwheel','acorn','umbrella','mushroom'][i%10]
 fr=(rig if pose in rig['bodies'][body]['frames'] else act)['bodies'][body]['frames'][pose]
 def part(asset,at,pivot,fit=(1,1)):
  attach=fr['attachments'][at];x,y=attach['position'];sx,sy=attach['scale']
  return g(g(raw(asset),-pivot[0],-pivot[1]),x,y,sx*fit[0],attach['rotationDeg'],sy*fit[1])
 def layer(l):return ''.join(part(c['asset'],c['attachTo'],c['sourcePivot'],c['fitByBody'][body]) for c in rig['costumes'][name]['components'] if c['layer']==l)
 f=rig['faces'][face]
 return g(g(layer('back')+raw(fr['asset'])+part(f['states'][blink],'face_centre',f['sourcePivot'])+layer('front'),-128,-224),0,0,180/256)
def flower(c=W):
 return p('M-6 -7 C-9 -19 8 -18 7 -7 C18 -13 22 4 11 5 C17 16 0 20 0 10 C-9 21 -19 8 -11 3 C-22 1 -16 -13 -6 -7Z',c,I,2.5)+dot(0,0,4,Y,D,1.7)
def leaf(c=V):return p('M0 0 Q-9 -32 37 -33 Q36 3 0 0Z',c,I,3.6)+line('M1 -1 Q9 -11 21 -17',J,2.8)
def tuft(c=V,a=0):
 return g(p('M-18 0 Q-21 -12 -32 -19 Q-17 -21 -9 -9 Q-14 -31 -6 -37 Q5 -28 4 -10 Q13 -26 29 -23 Q20 -13 16 0',c,J,3.2),t=a)
def stem(c=Q,a=0):
 return g(line('M0 0 Q5 -24 -3 -52',J,4)+g(leaf(),0,-8,.52)+g(leaf(),0,-15,-.5,0,.52)+g(flower(c),-3,-49,1.15),t=a)
def bed(seed=1,c=None,count=6):
 z=random.Random(seed);s=shade(85,21)
 for j in range(count):
  x=(j-(count-1)/2)*29
  s+=g(stem(c or z.choice([W,Q,'ffc754','f9abb1']),z.uniform(-24,24)),x,z.uniform(-10,8),z.uniform(.65,1.3))
 return s+g(tuft(),-77,3,.8)+g(tuft(),51,11,.66)
def puff(c=V,hi='c0db74',lo=J,seed=0):
 s=p('M-92 -36 Q-125 -73 -87 -99 Q-96 -132 -55 -132 C-48 -166 13 -173 29 -140 Q78 -153 82 -108 C111 -103 121 -68 100 -49 C123 -6 62 10 40 0 Q12 21 -32 4 Q-95 12 -92 -36Z',lo,I,5)
 s+=p('M-92 -66 Q-113 -84 -85 -100 Q-90 -127 -51 -129 C-40 -164 13 -165 27 -136 Q75 -149 78 -104 Q113 -94 93 -61 Q86 -49 66 -51 Q53 -20 22 -36 Q1 -9 -37 -36 Q-82 -25 -92 -66Z',c,None)
 s+=p('M-79 -98 Q-83 -122 -48 -123 Q-27 -163 14 -136 Q5 -112 -22 -116 Q-34 -93 -59 -100 Q-66 -91 -79 -98Z',hi,None)
 z=random.Random(seed)
 for j in range(9):
  x=z.uniform(-75,72); y=z.uniform(-118,-43)
  s+=g(line('M-9 -3 q5 12 11 2 q6 9 11 -2',hi if j%2 else lo,4),x,y,z.uniform(.65,1.1),z.uniform(-25,25))
 return s+line('M-85 -99 q10 -7 19 -4 M28 -138 q5 5 7 14 M80 -105 q-2 10 -10 16 M-92 -35 q14 6 23 -4',I,4)
def bush(seed=0):
 return shade(99)+puff(*pick([('91b955','bedc7b','628f4f'),('78b073','b2d680','4d8961'),('a8c865','dae27a','7f9d4b')]) if A else ('79b099','b6d5a4','4d8276'),seed=seed)+(''.join(g(flower([W,Q,'ffcb68'][seed%3]),x,y,.82) for x,y in [[(-62,-64),(-23,-88),(43,-46),(66,-75)],[(-55,-45),(10,-97),(54,-68)],[(-32,-79),(-9,-64),(53,-49)]][seed//3%3]) if seed%3 else '')
def tree(seed=0,fruit=True):
 colors=[('81b862','b9d973','548756'),('99bf55','d6df77','6c984c'),('65ab79','acd881','478563')][seed%3]
 s=shade(147,46)+p('M-59 -5 Q-26 -33 -31 -110 L-75 -178 L-36 -189 L-6 -139 L12 -242 L44 -203 L30 -121 L85 -161 L91 -132 L31 -85 Q25 -21 59 -1 Q26 5 15 -5 Q-3 13 -23 -4Z','b47c53',I,6)+line('M-12 -88 Q-7 -46 -19 -26 M8 -62 l0 17','784e38',5)+g(tuft(),-52,5,.72)
 s+=g(puff(*colors,seed),-10,-99,1.6,0,1.88)+g(puff(*colors,seed+5),-91,-83,.94)+g(puff(*colors,seed+2),93,-92,.89,-9)
 for x,y in [(-120,-190),(40,-256),(111,-152),(-31,-300),(-59,-136)]:
  if fruit:s+=g(line('M0 1 l5 -24',D,4)+g(leaf(),4,-17,-.5,15,.45)+p('M0 -10 C24 -22 26 14 7 18 Q1 16 -6 18 C-25 19 -28 -21 0 -10Z','f58051',D,4)+dot(-8,-2,4,W),x,y)
 return s
def sprout(k=1):
 return g(line('M0 0 Q3 -51 -8 -84',I,16)+line('M0 0 Q3 -51 -8 -84',V,7)+g(leaf('a1cf57'),-5,-54,-1.77,-9,1.95)+g(leaf('86bf63'),-6,-67,2.03,0,1.88),k=k)
def star(c=W):return p('M0 -22 Q3 -3 15 0 Q3 3 0 22 Q-3 3 -15 0 Q-3 -3 0 -22Z',c,D,2)

def cottage(level=5,door=0):
 s=shade(205,42)
 if level==10:
  for side in [-1,1]:
   s+=g(p('M-46 -20 L-50 -155 Q0 -237 50 -155 L48 -16Z','bde6d4',I,6)+line('M-46 -148 H47 M-20 -165 V-23 M17 -166 V-23 M-46 -78 H46',J,5)+line('M-39 -100 l10 -21 M26 -52 l12 -23',W,6)+r(-56,-33,114,29,10,P),side*218,-6,1.21)
 if level>=5:s+=g(p('M-31 0 L-27 -99 L22 -101 L29 0Z',C)+line('M-23 -49 h21 m-4 -25 h21','f8b787',7)+r(-36,-114,69,31,7,P),107,-212)
 s+=p('M-158 -30 L-155 -163 Q-138 -221 -4 -256 Q137 -221 158 -161 L163 -28 Q13 4 -158 -30Z','url(#wall)',I,7)
 s+=p('M-154 -154 L-152 -110 Q-120 -98 -99 -116 Q-63 -95 -32 -115 Q0 -96 33 -115 Q71 -99 93 -117 Q124 -100 156 -113 L153 -164Z','d49565',None)
 s+=p('M-158 -44 Q0 -21 162 -45 L161 -23 Q5 10 -158 -22Z',P)
 for x in [-102,104]:
  s+=g(r(-32,-35,64,70,26,'fff0b4')+r(-23,-26,46,52,18,'76b5ac',I,4)+line('M0 -24 V26 M-24 -1 H24',I,4)+r(-39,27,78,12,6,H,I,4),x,-81)
  if level>=5:s+=g(bed(3),x,-34,.49)+g(p('M-44 -12 L44 -12 L36 12 H-35Z',Q,I,4),x,-28)
 s+=p('M-66 -12 L-65 -73 C-64 -164 65 -165 67 -72 L68 -12Z','f4c879',D,6)+p('M-52 -10 V-73 C-52 -147 51 -149 52 -73 V-10Z','493937')
 s+=g(p('M-51 -10 V-73 C-51 -147 51 -149 51 -73 V-10Z','579d83')+line('M-24 -107 V-15 M3 -123 V-15 M29 -105 V-15','377e70',4)+dot(0,-83,20,'ffe398',I,4)+line('M0 -101 V-65 M-18 -83 H18',D,4)+dot(32,-44,8,Y,I,4),-51*door,0,1-door,0,1,o=1-door**3)
 s+=p('M-61 -14 Q7 -19 63 -13 L74 3 Q12 15 -73 4Z','f4d3a2')
 roof=p('M-196 -153 C-143 -194 -122 -280 -12 -286 C94 -293 139 -211 195 -158 Q208 -138 171 -135 Q151 -127 128 -140 Q96 -117 63 -133 Q27 -112 -2 -129 Q-34 -113 -71 -134 Q-111 -118 -134 -141 Q-180 -126 -196 -153Z','url(#tile)',D,8)
 roof+=line('M-169 -159 Q-152 -143 -128 -160 Q-100 -136 -72 -151 Q-31 -132 -2 -146 Q34 -132 61 -153 Q94 -134 126 -157 Q146 -145 164 -154','b9533f',9)
 roof+=line('M-143 -204 q22 15 47 1 q23 16 46 5 q26 11 53 0 q26 13 51 -1 q19 11 41 -6 q20 11 42 -2 M-92 -247 q20 11 40 0 q22 12 43 1 q26 12 42 -1 q29 10 50 -4','a84e3e',5)
 roof+=line('M-129 -212 Q-107 -240 -93 -242 M-109 -188 l-16 20 M-77 -191 l-13 20 M73 -232 l9 9 M135 -184 l6 8','ffbe83',7)
 if level>=5:roof+=g(p('M-53 0 L-51 -47 Q0 -116 53 -47 L54 0Z',W)+line('M-62 -37 Q-2 -132 63 -39',D,18)+line('M-62 -37 Q-2 -132 63 -39','ffc563',8)+dot(0,-33,23,T,I,5)+line('M0 -55 V-10 M-21 -33 H21')+r(-58,-6,117,13,5,H,I,4),0,-138)
 s+=roof+g(sprout(.82),-5,-279)
 if level==10:
  for x in [-230,230]:s+=g(r(-44,-10,88,17,6,H)+g(bed(9,Y),0,-15,.47)+p('M-43 -21 H43 L38 2 H-38Z',P,D,4),x,-38)
 for x in [-163,162]:s+=g(bush(1),x,0,.45)+g(bed(23),x,5,.61)
 return g(s,k={1:.72,5:1,10:1.03}[level],h={1:.7,5:1,10:1.17}[level])
def fruit(food):
 if food=='carrot':return g(leaf(),0,-35,-.65,10,.8)+g(leaf(),0,-32,.75,-10)+p('M-23 -16 Q-28 -44 -2 -44 Q27 -45 22 -13 L13 0 H-14Z','f69144',D,4)+line('M-19 -26 h12 M8 -15 h11',D,3)
 if food=='berries':return g(leaf(),4,-19,.91)+g(leaf(),-2,-14,-1,0,1)+''.join(dot(x,y,13,c,D,3.5)+dot(x-3,y-4,3,W) for x,y,c in [(1,-34,C),(-13,-15,Q),(12,-13,'ec5c63')])
 if food=='corn':return r(-17,-88,35,82,16,'ffd767',D,4)+line('M0 -78 V-18 M-13 -68 H14 M-13 -53 H14 M-13 -38 H13','d18b42',3)+g(leaf(),2,0,-.95,10,1.15)+g(leaf(),0,0,1,-6,1.2)
 return p('M-13 0 L-9 -33 H8 L15 0Z',W,D,4)+p('M-30 -24 Q-30 -59 1 -59 Q26 -58 30 -27 Q9 -17 -30 -24Z',C,D,4)+dot(-10,-42,6,W)+dot(9,-35,4,W)
def lock():
 return g(r(-24,-49,48,60,24,H,D,6)+r(-11,-36,22,34,11,'907457',D,4)+r(-41,-16,82,62,12,Y)+dot(0,8,9,D)+line('M0 9 v18',D,9))
def plot(state=0,k=1,bare=False):
 s=shade(163,44,y=2)
 if state==4:s+=e(0,-65,208,117,'fff3a6')+e(0,-65,188,105,'fffbe1')
 foot=s
 s+=p('M-161 -83 L-143 -13 C-120 33 128 33 146 -18 L162 -84Z',P if A else '7899a9',D,6)
 s+=line('M-119 -46 l6 44 M-71 -35 l3 45 M-20 -29 v43 M36 -27 v41 M88 -31 l-4 39 M130 -42 l-6 33',D,4)
 s+=e(0,-82,163,62,'f3be79' if A else 'd3e4e8',D,6)+e(0,-82,145,48,'91634c',D,5)+e(-2,-76,136,40,'ac7855')
 if not A:
  s=foot+stonebed()
 if state<0:return s+g(lock(),0,-84)
 if state<2:
  for j,(x,y) in enumerate([(-82,-93),(0,-99),(82,-92),(-43,-62),(44,-61)]):
   s+=e(x,y+3,24,12,'dda373')+e(x,y,23,11,'694735')
   if state==1 and j<2:s+=g(leaf('cbe371'),x,y,.82)
 else:
  s+=e(0,-75,55,15,'764938')
  if not bare:s+=g(crown(state,k),0,-80)
  if state==4:s+=g(line('M0 3 v62',D,13)+r(-44,-43,88,78,15,W)+line('M-22 -5 l16 17 30 -36',J,12),98,-141,.92,9)+g(star(Y),-100,-137)+g(star(W),-67,-186,.71)
 return s
def field(food='',work=None,phase=0):
 s=shade(249,74,y=-28)
 s+=p('M-259 -28 L-210 -233 Q-209 -249 -190 -249 H192 Q205 -249 209 -233 L258 -26 Q265 1 234 4 Q-10 18 -240 3 Q-266 -1 -259 -28Z',P if A else T,D,6)
 s+=p('M-256 -29 L-206 -245 L204 -245 L256 -29 Q60 -15 -256 -29Z',H if A else 'd3e4e8',D,5)+p('M-232 -47 L-191 -229 L191 -229 L232 -48 Q30 -37 -232 -47Z','805742',D,5)
 for i in range(4):
  m=180+i*11
  s+=g(p(f'M-{m} -13 Q-1 -21 {m} -11 l6 23 Q0 21 -{m+6} 10Z','b97f56',None)+line(f'M-{m-14} -6 q38 -4 68 -2 M{m-20} -3 h-24','d89e68',4),0,-204+i*44)
 for x in [-1,1]:
  for y in [-26,-241]:s+=g(r(-16,-21,32,41,7,H if A else T,D,4)+e(0,-15,16,8,W,D,3)+dot(0,-15,3,D),x*(249 if y==-26 else 204),y)
 if not A:
  s+=line('M-244 -11 Q-193 18 -136 -4 Q-64 20 0 -4 Q70 20 136 -4 Q197 17 244 -11',I,11)+line('M-244 -11 Q-193 18 -136 -4 Q-64 20 0 -4 Q70 20 136 -4 Q197 17 244 -11',W,5)
 if food=='lock':return s+g(lock(),0,-137)
 if food:
  for y in [-174,-64]:
   for x in [-165,0,165]:
    s+=e(x,y,30,9,D)+g(crop(food),x,y,1.08,phase*4)
   if work and y==-64:s+=g(work,90,y+10)
 return s
def garden(l=5,d=0):return cottage(l,d) if A else mill(l,d)
def sample():
 render({'study':svg(1540,1030,r(0,0,1540,1030,0,G,None)+''.join(g(garden(l),x,465,.94) for l,x in [(1,250),(5,760),(10,1270)])+g(tree(2) if A else fir(),210,904)+g(plot(4),618,858)+g(field('corn',kid(0,'farm_left')),1160,850)+''.join(g(kid(i),413+116*i,991) for i in range(10)))})

def bench(arch=False):
 c=H if A else 'c1d4d3'
 s=shade(149,35)
 for x in [-118,118]:
  s+=g(p('M-14 -132 H12 L24 -6 L3 -4 L-3 -54 L-17 -1 L-37 0 L-22 -60Z',J if arch else P),x,0)
 if arch:
  s+=p('M-157 -110 Q-161 -138 -131 -139 Q-90 -138 -70 -154 Q0 -194 75 -153 Q104 -136 140 -138 Q162 -137 156 -111 L152 -81 Q4 -75 -154 -82Z',J)
  s+=line('M-136 -101 Q3 -95 134 -100 M-133 -119 l65 -4 M133 -119 l-65 -4','a7cc95',6)+g(flower(Y),0,-135,1.4)
 else:
  for y in [-144,-110]:s+=g(r(-161,0,322,31,9,c)+line('M-101 12 q59 3 79 0 m78 1 h54','f8e4ae',4)+dot(-126,16,4,D)+dot(127,16,4,D),0,y,1,-1)
 s+=p('M-148 -72 H149 L176 -41 V-26 Q31 -18 -175 -26 V-42Z',P)+p('M-148 -73 Q3 -66 149 -73 L176 -42 Q-11 -34 -175 -42Z',c)+line('M-157 -57 Q0 -48 157 -57',D)
 return s
def bird(a=0):
 return line('M-7 -14 V-2 H-2 M9 -14 V-2 H14',D,3.6)+g(p('M-26 0 L-43 -23 L-16 -16 C-9 -16 -9 -44 12 -42 Q33 -43 33 -20 C36 17 -9 22 -26 0Z','f8daa2',I,4)+p('M32 -27 L46 -22 L33 -17Z',Q,I,3)+dot(18,-27,3.5,I)+g(p('M0 0 Q-18 14 -34 -8 Q-14 -27 0 0Z',C,I,3),6,-4,1,a),0,-23)
def bath():
 return shade(94)+e(0,-9,79,23,T,I,5)+p('M-46 -15 Q-16 -42 -28 -120 H28 Q17 -40 48 -15 Q7 -2 -46 -15Z','d3e4e8')+line('M-15 -26 L-10 -77',W,7)+e(0,-71,32,11,T,I,4)+p('M-128 -141 C-104 -53 104 -53 128 -141Z',T)+e(0,-141,128,43,'d3e4e8',I,6)+e(0,-141,108,29,'79c4c1',I,4)+line('M-76 -137 q21 7 48 5 M16 -150 h24',W,5)+g(bird(),82,-170,1.17)
def rug():
 s=shade(151,46,y=-33)
 for j in range(-5,6):s+=line(f'M{j*32} -13 l{j*2} 21',D,6)
 s+=p('M-132 -171 Q-20 -163 137 -171 L180 -13 Q78 -2 -179 -12Z','e68e78' if A else '78aaba',D)
 for j in range(-3,4):s+=g(line(f'M{j*36} -160 L{j*46} -22',W,15),o=.56)
 for j in range(4):s+=g(line(f'M-{124+j*10} 0 Q0 9 {124+j*10} 0',W,14),0,-150+j*39,o=.54)
 return s+g(basket(),-62,-64,.56)
def basket():
 return shade(87)+line('M-69 -69 C-39 -211 50 -203 70 -67',D,17)+line('M-69 -69 C-39 -211 50 -203 70 -67',H,8)+''.join(g(fruit('berries'),x,-66,1.24) for x in [-46,0,46])+p('M-88 -77 L90 -77 Q82 -20 62 -4 Q1 10 -64 -5 Q-85 -36 -88 -77Z',H)+line('M-66 -40 Q0 -29 67 -40 M-35 -60 l7 46 M6 -61 V-14 M43 -58 l-8 42','a46443',6)+r(-95,-85,190,21,10,'f6c977')
def reeds():
 return ''.join(g(line('M0 -10 Q-3 -42 0 -95',J,6)+r(-8,-107,16,47,8,'986445',D,4),x,0,k,a) for x,k,a in [(-12,.78,-17),(0,1.12,0),(14,.87,13)])+g(tuft(),0,0,1.35)
def ripple(k=1):
 return g(line('M-85 0 C-71 -24 40 -28 74 -8 M88 2 Q61 22 -38 16 M-64 13 l-8 -3','e6ffef',5),0,0,k,o=.85)
def pond(motion=0):
 d='M-203 -72 C-244 -147 -134 -239 -16 -208 C61 -187 133 -219 180 -157 C228 -97 182 -71 124 -63 C71 -55 68 12 -41 -1 Q-176 -12 -203 -72Z'
 s=shade(199,62,y=-63)+p(d,'b39965',I,6)+g(p(d,'url(#wet)',J,5),0,-4,.94)
 if not motion:s+=g(ripple(.74),-13,-87)
 for x,y in [(-140,-123),(-93,-152),(121,-133),(92,-157)]:s+=g(p('M0 0 L31 -3 C28 -29 -39 -20 -30 4 C-24 21 19 22 29 6Z','7fb859',J,3),x,y,1,15)
 return s+g(flower('ffd4cb'),-94,-157,1.26)+g(reeds(),-167,-162)+g(reeds(),136,-177,.71)+g(tuft(),-147,-26)+g(tuft(),56,-10)
def log():
 s=shade(139,38)+p('M-123 1 C-187 -12 -177 -112 -118 -109 L-38 -106 L-64 -151 L-32 -163 L-2 -107 L125 -101 Q179 -40 121 4Z','a96d46')
 s+=line('M-137 -78 Q-91 -84 -52 -77 M-144 -58 Q-70 -41 14 -53 M30 -76 l67 3 M-103 -25 l76 4 M15 -33 q24 7 82 5','774733',6)+e(125,-48,39,53,'efbf7b',D,5)+e(124,-47,24,35,H,D,4)+line('M127 -62 q-18 16 -3 29 l6 -6',D,4)+g(leaf(),-46,-148)
 return s+g(fruit('mushroom'),-127,1,.92)+g(tuft(),-83,7,.83)
def fence(count=3):
 s=shade(60*count,22);a=60*(count-1)
 for y in [-86,-48]:s+=g(r(-a-52,-12,2*a+104,26,6,'e7b777' if A else 'c99768',D,4),0,y)
 for i in range(count):
  s+=g(p('M-15 0 L-18 -111 L0 -130 L17 -111 L15 0Z','ffdda0' if A else W,D,4)+line('M-8 -104 V-69',W,4)+dot(0,-46,3,D)+g(tuft(),-8,5,.57),i*120-a,0,1,(-2,2,0)[i%3])
 return s
def hive():
 s=shade(95)+r(-66,-39,21,42,5,P)+r(45,-39,21,42,5,P)+r(-92,-49,184,20,6,P)
 for j in range(4):s+=r(-75+j*j*3,-83-j*33,150-j*j*6,39,19,'f5ba4d' if j%2 else 'ffd876',D,5)
 return s+e(0,-72,19,22,D)+r(-33,-61,66,10,5,P,D,3)+g(flower(),-40,-126)
def well():
 s=shade(133)+p('M-120 -125 L-118 -28 C-108 14 100 14 118 -28 L120 -125Z','b3b5a0')+line('M-116 -67 Q-4 -21 116 -66 M-70 -53 l0 35 M33 -45 v41 M-12 -53 v-39 M87 -61 V-99',I)+e(0,-117,125,41,'ece1b5',I,5)+e(0,-117,98,25,'4f7471',I,4)
 for x in [-110,110]:s+=r(x-10,-218,20,99,6,H)
 return s+line('M-110 -186 H132 v28',D,12)+line('M7 -186 V-156 M-14 -126 Q5 -190 30 -126',I,5)+p('M-16 -131 H32 L28 -98 H-11Z',P,D,4)+e(8,-129,25,6,H,D,4)+r(-12,-199,43,23,8,H)+p('M-143 -211 Q-80 -253 0 -282 Q86 -256 144 -211 Q87 -193 38 -207 Q0 -192 -41 -206 Q-110 -195 -143 -211Z',Q)+g(bed(23),-98,0,.62)
def post():
 return shade(57)+r(-13,-185,26,188,7,H)+p('M-76 -174 Q-72 -228 -26 -227 H29 Q69 -225 70 -175 V-110 H-76Z',C)+p('M-10 -110 V-178 Q-7 -225 31 -226 Q70 -222 70 -174 V-110Z',Q)+r(3,-182,54,14,6,D,D,2)+line('M-44 -151 V-248 H-73',I,7)+r(-85,-263,45,33,4,Y)+dot(-43,-149,9,H,I,4)+g(tuft(),-22,0)
def swing():
 s=shade(151,40)
 for x in [-134,134]:s+=line(f'M{x-42} 0 l42 -264 41 260',D,21)+line(f'M{x-42} 0 l42 -264 41 260',H,11)
 return s+r(-175,-278,350,27,9,P)+line('M-82 -249 V-64 M82 -249 V-64',I,6)+p('M-79 -78 H80 L104 -57 L101 -43 H-103 V-56Z',H)+line('M-97 -56 H94',D)+g(bed(7),-137,0,.59)
def arch():
 s=shade(162,37)
 d='M-124 -25 V-151 C-124 -334 122 -334 122 -151 V-25'
 s+=line(d,D,29)+line(d,H,18)
 for i in range(15):
  a=i*pi/14
  s+=g(leaf(),122*cos(a),-150-129*sin(a),.81,40-i*11)+g(flower(Q if i%3 else W),122*cos(a),-150-129*sin(a),1.2)
 for x in [-126,123]:s+=g(bush(1 if x>0 else 3),x,0,.54 if x>0 else -.48,h=.54)+g(bed(6 if x>0 else 12),x,4,.56)
 return s
def can():
 return shade(99)+e(62,-88,44,45,T,I,6)+e(66,-87,25,27,G,I,4)+p('M-59 -87 L-125 -126 L-137 -109 L-53 -28Z',T)+g(r(-16,-28,32,56,9,'809ba9'),-135,-117,1,34)+e(0,-129,49,54,T,I,5)+e(0,-127,32,39,G,I,4)+r(-65,-129,131,125,18,T)+e(0,-122,65,14,'699097',I,5)+line('M-46 -92 v38','d3e4e8',7)+g(flower(W),9,-60,1.59)
def cart():
 return shade(130)+line('M-158 -137 L91 -45',D,17)+line('M-158 -137 L91 -45',P,8)+line('M-63 -64 l-15 61 59 -47',D,13)+g(bed(67),9,-111,1.19)+p('M-115 -134 L133 -137 Q109 -52 54 -53 L-60 -58Z',Q)+line('M-87 -115 H103','ffb778',7)+dot(92,-44,47,D,I,5)+dot(92,-44,32,H,I,4)+dot(92,-44,11,P,D)
def lantern():
 return shade(70)+line('M-40 0 V-224 Q-35 -269 -1 -250 H59 Q88 -243 63 -220',D,18)+line('M-40 0 V-224 Q-35 -269 -1 -250 H59',H,8)+line('M53 -245 V-205',I,6)+p('M11 -189 H90 L79 -103 H24Z','url(#gold)')+p('M-1 -188 L48 -225 L103 -188Z',J)+r(13,-111,77,16,7,J)+g(star(),51,-150,.82)+g(bed(1),-30,1,.64)
def house():
 return shade(68)+r(-14,-185,28,186,6,H)+p('M-74 -132 V-218 L0 -277 L75 -224 V-132Z','ffda8b')+line('M-91 -202 L0 -284 L95 -202',D,24)+line('M-91 -202 L0 -284 L95 -202',Q,13)+dot(0,-204,30,D,I)+r(-29,-159,58,14,6,P)+g(bird(),14,-158,1.02)+g(tuft(),0,3)
def decos():
 if not A:return beachToys()
 return [('Slat bench','Sit',bench()),('Flower bench','Rest',bench(True)),('Bird bath','Splash',bath()),('Picnic rug','Nap',rug()),('Lily pond','Paddle',pond()),('Fallen log','Sit',log())]
def cottageSet():
 return [('Rose gate','Walk through',arch()),('Garden swing','Rock gently',swing()),('Honey skep','Scenery',hive()),('Wishing well','Peer in',well()),('Post box','Check the slot',post()),('Flower barrow','Smell flowers',cart()),('Robin house','Watch birds',house()),('Watering can','Scenery',can()),('Path lantern','Scenery',lantern()),('Berry basket','Scenery',basket())]
def extras():return cottageSet() if A else shoreSet()
title='Applebrook' if A else 'Saltwind Green'
paper='fff6df' if A else 'f7f3e6'
def header(what):
 return r(0,0,2000,2500,0,paper,None)+text(80,109,title,89,I,'start')+text(1920,102,id.upper()+'   /   '+what,46,D,'end')+line('M80 151 Q940 146 1920 151',I,4)
def sheet():
 R.seed(33)
 s=header('Decorations')
 for i,(name,verb,obj) in enumerate(decos()+extras()):
  x=280+480*(i%4);y=540+546*(i//4)
  s+=g(e(0,-46,221,110,G)+g(obj,k=(.94 if i==11 and not A or i==7 and A else 1.16) if i!=4 else .95)+text(0,104,name,52)+text(0,155,('Today' if i<6 else 'New')+'  /  '+verb,37,J),x,y)
 render({'decorations':svg(2000,2370,s,True)})
 show('decorations',1350)

def pool(a,b,c):
 return g(p('M-98 8 C-113 -18 -71 -58 -28 -49 C14 -50 60 -44 73 -25 C121 -2 88 34 44 36 Q20 55 -33 42 C-74 40 -80 38 -98 8Z',c,None),k=a/100,h=b/50)
def ground():
 s=r(0,0,3072,5376,0,'url(#lawn)',None)
 for i in range(185):
  x=u(0,3072);y=u(0,5376)
  s+=g(pool(u(100,480),u(51,237),pick(['ffeda6','87be79','fffaad'] if A else ['ffe9c0','d9ae78','f9eaca'])),x,y,1,u(-29,29),o=u(.08,.16))
 return s
def carpet(x,y,a,b,c='85b969'):
 return g(pool(a*1.2,b*1.14,c)+g(pool(a,b,'629957' if A else '68a78a'),-5,-8,o=.49),x,y,o=.37)
def grass():
 s=''
 for i in range(1440):
  x=u(0,3072);y=u(0,5376)
  c=pick(['779e45','f8efaa','7fae56','fff5b5'] if A else ['c58a53','fff9d2'])
  part=line('M-12 -6 l6 6 M1 -3 l2 -9 M10 -1 l7 -6',c,4.5) if i%4==0 else e(0,0,u(5,14),u(2,5),c)+e(18,-8,4,2.6,c)
  s+=g(part,x,y,u(.47,1.3),u(-21,21),o=.38)
 return s
def pathwork(ds):
 c='ecd292' if A else 'f9e8bc'
 s=''.join(line(d,'b5b467' if A else 'c0a275',w+19) for d,w in ds)
 s+=''.join(line(d,c,w+9) for d,w in ds)
 core=''.join(line(d,'f0d99f' if A else 'fff0c8',w*.79) for d,w in ds)
 flecks=''
 for d,w in ds:
  coords=list(map(int,re.findall(r'-?\d+',d)))
  for m in range(0,len(coords)-7,6):
   a,b,c1,d1,f,l,h,j=coords[m:m+8]
   for i in range(int((abs(h-a)+abs(j-b))/26)):
    t=u(0,1);q=1-t
    x=a*q**3+3*c1*q*q*t+3*f*q*t*t+h*t**3;y=b*q**3+3*d1*q*q*t+3*l*q*t*t+j*t**3
    t1=math.atan2(q*q*(d1-b)+2*q*t*(l-d1)+t*t*(j-l),q*q*(c1-a)+2*q*t*(f-c1)+t*t*(h-f))
    k=pick([-1,1])*w/2
    if i%3:
     s+=g(pool(u(13,46),u(6,15),pick(['ecd292','d2d883','a4c271'] if A else ['f9e8bc','e5c992'])),x-sin(t1)*k,y+cos(t1)*k,1,t1*180/pi,o=.79)
    else:
     flecks+=g(e(0,0,10,5,'b58452')+dot(15,6,4,'b58452'),x+u(-35,35),y+u(-35,35),u(.55,1.36),u(-14,14),o=.39)
 return s+core+flecks
def stones():
 s=''
 for x,y,k in [(-18,0,1),(15,58,.9),(-13,114,.72),(14,160,.53)]:
  s+=g(p('M-56 -1 Q-55 -23 -15 -23 L26 -22 Q56 -22 58 5 Q43 25 12 24 Q-58 27 -56 -1Z','efd4a6','ba9767',4)+line('M-36 -10 l33 -4','fff2c0',6),x,y,k)
 return s
def rock():
 return shade(51,12)+p('M-56 -12 Q-39 -65 -9 -59 L24 -52 Q47 -49 56 -13 Q42 4 -14 0 Q-51 0 -56 -12Z','939985' if A else '8395a0',I,4)+p('M-48 -16 Q-36 -58 -7 -55 L20 -47 Q31 -44 31 -33 Q23 -18 -3 -15Z','c5c3a0' if A else 'acbabe',None)+line('M-26 -37 l11 -7','eee6c8',4)
def brook():
 d='M2557 -100 C2750 630 3010 625 2795 1467 C2555 2250 3150 2265 2870 3060 C2670 3553 3130 3763 2683 4020 C2182 4322 1482 3929 1546 4700 C1550 5020 1344 5290 1120 5499'
 s=line(d,'8eae60',386)+line(d,'668654',312)+line(d,'a58250',286)+line(d,'f1d38b',266)+line(d,'url(#wet)',242)
 s+=g(line(d,'ace1ce',140),o=.45)
 for x,y in [(2605,85),(2728,407),(2857,802),(2854,1164),(2760,1561),(2714,1851),(2824,2254),(2936,2654),(2880,3021),(2802,3455),(2826,3804),(2652,4038),(2360,4125),(1686,4306),(1549,4644),(1453,5101)]:
  s+=g(ripple(u(.4,.92)),x,y)+g(line('M-34 0 q28 7 69 0 M12 17 h42','e8ffe1',6),x,y+80)
 return s
def bridge():
 s=shade(139,60)
 for x in [-105,105]:s+=line(f'M{x} -206 V205',D,23)
 for i in range(11):s+=g(r(-126,-20,252,42,8,H if i%3 else 'e8bc7f',D,5)+line('M-75 -6 q30 6 75 0 M57 7 l32 -1','b6844d',4),0,(i-5)*39,1,u(-1,1))
 for x in [-114,114]:
  for y in [-189,0,189]:s+=g(r(-18,-68,36,77,10,P)+e(0,-64,19,10,'ffd890',D),x,y)
  s+=line(f'M{x} -243 q15 100 0 189 q10 110 0 189',D,9)
 return s
def fir():
 s=shade(115,31)+r(-20,-116,40,116,9,P)+line('M-6 -47 v20',D)+g(tuft(),-37,4,.69)
 for i,c in enumerate((['598866','699e65','8cb967'] if A else ['437777','548d83','70a88a'])):
  s+=g(p('M-136 -16 Q-93 -67 -41 -167 Q4 -287 44 -171 Q72 -93 136 -17 Q125 9 66 -4 Q38 15 0 -3 Q-33 19 -68 -8 Q-115 10 -136 -16Z',c,I,6)+line('M-103 -36 q14 11 27 0 M-40 -63 q16 14 31 -1 M26 -32 q14 15 32 0 M5 -113 q10 10 20 0','b2ce8a',6),0,-64-79*i,1-.14*i)
 return s
def lily():
 return p('M0 0 L31 -3 C28 -29 -39 -20 -30 4 C-24 21 19 22 29 6Z','7fb859',J,3)+g(flower("ffddcb"),-9,-10,.85)
def orchard():
 paths=[('M1540 2320 C1501 2665 1127 2849 920 3066 C628 3404 1078 3771 797 4078 C591 4354 635 4756 943 4848 C1050 4932 761 4994 552 5019',175),('M1339 2632 C1773 3052 2102 2804 2268 3277 C2373 3580 2033 3656 2084 4122 C2140 4694 2565 4645 2293 4931',159),('M920 3066 C657 2840 420 2540 597 2060 C766 1635 1428 1962 1463 1514 C1521 914 995 1201 857 652',135),('M1463 1514 C1867 1435 2196 1442 2220 1034 C2246 624 1544 512 857 652',143),('M2210 1213 C2004 1613 2162 1887 2278 2146 C2454 2526 2134 2582 1992 2972',128),('M846 3727 C1294 3912 1589 3473 2183 3602',115)]
 s=ground()+grass()+pathwork(paths)
 for x,y in [(1339,2632),(920,3066),(1463,1514),(1992,2972),(846,3727),(2183,3602),(2210,1213),(857,652)]:s+=g(pool(67,54,'f0d99f'),x,y)
 s+=brook()
 for x,y in [(2781,740),(2843,1210),(2686,1804),(2954,2680),(2815,3308),(2479,4102),(1869,4180),(1519,4682),(1467,5086)]:
  s+=g(lily(),x,y)+g(lily(),x+54,y+26,.67)
 s+=g(bridge(),2083,4117)
 objs=[];masks=[]
 def place(x,y,art,a,b,k=1,t=0,base=1):
  nonlocal s
  if base and (x<2860 or y>4300):s+=carpet(x,y-22,a*k*1.31,max(65,b*k*.47))
  objs.append((y,g(art,x,y,k,t)))
  if b==379:masks.append((x,y,80*k,104*k))
  elif b>=80:masks.append((x,y,a*k,(b if b in (154,270,175,240) else min(117,b))*k))
 def treeAt(x,y,k=1,fruit=True):place(x,y,g([tree(R.randrange(3),fruit),fir()][int(y>3100 and (900<x<2000 or x>2830 or y>4960))],k=(-1 if x%2<1 else 1)*(1.03-.065*(int(y)%4)),h=1),164,379,k)
 def pos(x,y,key,k=1):
  art,a,b=library[key];place(x,y,art,a,b,k)
 library=[(obj,*ab) for (_,_,obj),ab in zip(decos()+extras(),[(175,146),(175,150),(124,199),(173,175),(216,240),(165,157),(166,280),(170,277),(92,190),(148,280),(85,244),(156,195),(91,280),(137,180),(100,250),(95,155)])]
 for y in range(125,5700,182):
  treeAt(u(-15,130),y+u(-60,60),u(.87,1.39),y<1500)
  if y>4100 or y<1590 or 3100<y<3820:treeAt(u(3060,3160) if 570<y<1560 else u(2990,3120),y,u(.83,1.23),False)
 for y in [189,392,5592,5433]:
  for x in range(-35,3130,245):
   if y<500 and 2340<x<2840 or y>5000 and 750<x<1560:continue
   treeAt(x+u(-64,55),y+u(-87,40),u(.74,1.36),y<300)
 for x,y in [(2401,220),(2600,810),(2609,1280),(2556,1604),(2592,1921),(2661,2258),(2767,2640),(2678,3163),(2653,3519),(2623,3837),(2388,3964),(1833,3951),(1536,4097),(1384,4417),(1350,4777),(1134,5120),(1731,4797),(1585,5181),(1828,4422),(2348,4335),(2766,4183)]:
  k=.64+(x%7)*.113
  place(x,y,rock(),57,60,k,base=0)
  if x%3:place(x-43,y+12,reeds(),44,120,.58+k*.39,-12 if x%2 else 4,base=0)
  if x%4:place(x+39*k,y+15,rock(),56,60,k*.62,base=0)
  if x%2:place(x-91,y+36,bed(x,W,4),85,56,.8,base=0)
 for x,y,k in [(414,811,1.13),(622,586,.83),(1222,543,.94),(1623,1058,1.04),(347,1464,1.28),(912,1592,.94),(1799,1871,.83),(1173,2048,.92),(2000,2166,1.01),(2542,2510,.77),(359,2800,1.03),(1700,3471,.87),(1377,3422,1.05),(323,3612,.88),(1242,4421,.82),(363,4720,1.21),(2656,4829,1.06),(1900,5044,.96),(2708,4544,.91)]:
  treeAt(x,y,k,y<2250)
 for x,y,l in [(624,469,3),(676,1582,4),(1920,1108,3),(1141,2107,3),(1899,2215,3),(380,3146,3),(1448,3449,5),(431,3816,3),(1204,4415,3),(2820,4725,4),(892,5179,4)]:
  place(x,y,fence(l),60*l,120)
 for x,y,num in [(634,1104,8),(837,1199,8),(1711,1134,12),(1456,1580,6),(2161,952,11),(2449,804,13),(645,2387,0),(1263,2328,14),(1915,2370,10),(385,1918,12),(2244,3408,2),(2554,3688,9),(615,3751,1),(1069,4010,4),(421,4271,15),(978,4685,3),(552,5019,7),(2272,4973,5),(2796,4515,8)]:
  pos(x,y,num)
 for x,y,food in [(1615,626,'corn'),(2188,599,'carrot'),(1880,1413,'berries'),(650,1780,'mushroom')]:
  place(x,y,field(food),263,270,.9)
 for x,y,state in [(749,2151,2),(2266,1815,1),(732,2730,0),(1895,2785,4)]:
  place(x,y,plot(state),166,154,1.04)
 place(1536,2330,garden(),235,389,1.12)
 s+=g(stones(),1540,2371,1,-1)
 groups=[(298,897),(731,524),(1180,595),(2330,1107),(1453,1096),(962,1658),(2500,1912),(383,2164),(1077,2224),(1988,2298),(1023,2464),(2110,2582),(423,2904),(1059,3243),(1415,3492),(1824,3365),(2483,3048),(377,3852),(1361,4049),(381,4442),(1262,4501),(864,5066),(2810,4902),(1863,5111),(2733,4290)]
 for x,y in groups:
  for j in range(3):
   dx=x+u(-110,110);dy=y+u(-50,50)
   place(dx,dy,bush(R.randrange(9)),105,155,u(.53,1.04))
  for j in range(2):place(x+j*105-61,y+55+j*11,bed(R.randrange(70)),85,56,u(.74,1.15),base=0)
 for x,y in [(835,918),(1232,1300),(1909,1633),(1320,1846),(1680,1901),(1099,2292),(2020,2404),(1081,2850),(1563,3255),(1894,3191),(1161,3590),(389,4074),(1235,4721),(1856,4662),(2583,3928),(2483,5167),(576,4880),(2009,815),(404,3302)]:
  for j in range(3):place(x+u(-70,68),y+u(-22,22),bed(R.randrange(70),pick([W,Y,Q]),4),65,53,u(.63,1.04),base=0)
 return s+''.join(x for y,x in sorted(objs)),masks
def base():
 R.seed(721)
 s,m=orchard() if A else shore()
 render({'whole-map':svg(3072,5376,s)})
 file('footprints.json').write_text(json.dumps(m))
 show('whole-map',1024)

def phones():
 world=Image.open(file('whole-map.png')).convert('RGBA')
 hud=Image.open('now/hud.png').convert('RGBA')
 pos=([
 (1536,2688,[(1446,2757),(1900,3056),(1297,2522),(1649,2500),(1174,3015),(1437,2974),(1828,2506),(1142,2742),(1656,2926),(1399,1872)]),
 (788,4100,[(783,4065),(769,3544),(1001,3755),(659,4471),(796,4402),(527,3986),(839,4867),(569,3388),(862,4242),(683,4660)]),
 (1536,2688,[(1467,2755),(1749,3054),(1208,2720),(1685,2486),(742,4056),(1159,1087),(2028,1609),(728,3463),(1461,2963),(1978,3828)])] if A else shorePhones())
 items={}
 for idx,(cx,cy,pts) in enumerate(pos):
  width=1080 if idx<2 else 2160
  h=round(width*892/412);x0=cx-width//2;y0=cy-h//2
  items['cast-'+str(idx)]=svg(width,h,''.join(g(shade(62,16)+kid(i,['stand','step_left','step_right'][i%3]),x-x0,y-y0) for i,(x,y) in enumerate(pts)))
 render(items)
 for idx,(cx,cy,pts) in enumerate(pos):
  cast=Image.open(file('cast-'+str(idx)+'.png'));width,h=cast.size;x0=cx-width//2;y0=cy-h//2
  im=world.crop((x0,y0,x0+width,y0+h));im.alpha_composite(cast)
  im=im.resize((412,892),Image.Resampling.LANCZOS);im.alpha_composite(hud)
  im.convert('RGB').save(file('phone-'+str(idx+1)+'.png'))
 for j in range(2):
  join=Image.new('RGB',(1648,892))
  for i,f in enumerate(['now/opening.png' if not j else 'now/zoomed-out.png',file('phone-1.png'),file('phone-2.png'),file('phone-3.png')]):
   join.paste(Image.open(f),(i*412,0))
  if j:join=ImageOps.grayscale(join)
  join.save(file(['comparison.png','comparison-grey.png'][j]))

def measure():
 m=json.loads(file('footprints.json').read_text())
 s=r(0,0,3072,5376,0,'ffffff',None)
 if A:s+=line(re.search('M2557 -100[^"]+',file('whole-map.svg').read_text())[0],'000000',283)+r(1975,3892,216,443,0,'ffffff',None)
 else:s+=coastMask()
 for x,y,a,b in m:
  s+=e(x,y-b*.44,a,b*.56,'000000')
 render({'ground-test':svg(768,1344,g(s,k=.25))})
 im=Image.open(file('ground-test.png')).convert('L');print('ground %',round(im.histogram()[255]*100/768/1344,2))

def tile(img,x,y,k=1):
 return g(r(-160,-108,320,216,55,G,None)+img,x,y,k)
def pieces():
 s=r(0,0,2000,3200,0,paper,None)+header('Garden, plots and fields')
 for x,l in [(350,1),(1000,5),(1650,10)]:s+=g(e(0,-41,295,109,G)+g(garden(l),k=1.02 if l==10 else 1.09)+text(0,132,'Garden   /   Level '+str(l),50),x,699)
 s+=text(74,957,'Planting plot',57,I,'start')+text(1926,951,'Locked studies stay off the map until bought',37,J,'end')
 for i,(state,lab) in enumerate(zip([-1,0,1,2,4],['Locked','Empty','Filling   2 / 5','Growing','Ripe'])):
  x=242+i*378
  s+=g(g(plot(state),k=.88)+text(0,93,lab,44),x,1235)
 s+=text(74,1469,'Food field',57,I,'start')
 for i,(food,lab) in enumerate(zip(['lock','','berries','corn','carrot','mushroom'],['Locked','Empty','Berries   /   idle','Corn   /   working','Carrots   /   idle','Mushrooms   /   working'])):
  x=354+(i%3)*644;y=1801+i//3*409
  s+=g(g(field(food,kid(0 if i==3 else 2,'farm_left') if i in [3,5] else None),k=1.01)+text(0,85,lab,44),x,y)
 s+=text(74,2436,'Underfoot and at the edge',57,I,'start')
 for i,(art,label) in enumerate([(g(tuft(),-67,21)+g(bed(3),46,36,.8),'Grass' if A else 'Dune'),(line('M-108 52 C-20 62 -69 -59 108 -43','edcf91' if A else 'fef1c7',95)+g(stones(),-5,-65,.73,19),'Footpath'),(g(fence(3),0,42,.92),'Fence'),(r(-160,-108,320,216,55,'url(#wet)',None)+g(ripple(),-21,-24)+g(lily() if A else g(rock(),0,27)+g(gull(),-2,-27,.81),79,39),'Brook' if A else 'Tide'),(g(tree(1) if A else fir(),0,80,.74),'Apple' if A else 'Pine'),(g(bush(2),0,73,1.12),'Flowering shrub')]):
  x=201+i*320;s+=tile(art,x,2677,.93)+text(x,2849,label,39)
 s+=text(84,2984,'Scenery ink   /   5–7 units outside, 3–4 inside. Kids keep their own black ink.',42,I,'start')
 for i,c in enumerate([I,D,J,V,G,Q,'ecd292' if A else 'f9e8bc','78c5b5' if A else '70b6bd']):
  s+=r(80+i*234,3030,191,50,23,c,None)+text(175+i*234,3130,'#'+c.upper(),34)
 render({'pieces':svg(2000,3190,s,True)})
 show('pieces',1200)
def legibility():
 world=Image.open(file('whole-map.png'))
 locs=[(1526,2477),(1150,2830),(1660,2910),(1198,3660),(2080,4120),(2033,2374),(1900,2720),(1477,3390)] if A else shoreTests()
 render({'plain':svg(720,180,''.join(g(kid(i,name='plain'),90+180*i,158) for i in range(4)))})
 plain=Image.open(file('plain.png'))
 out=Image.new('RGB',(8*104,4*104))
 for j in range(4):
  for i,(x,y) in enumerate(locs):
   im=world.crop((x-170,y-206,x+170,y+134));im.alpha_composite(plain.crop((j*180,0,j*180+180,180)),(80,48));out.paste(im.resize((104,104),Image.Resampling.LANCZOS),(104*i,104*j))
 out.save(file('55px.png'));ImageOps.grayscale(out).save(file('55px-grey.png'))
def generate():
 for name,fn in [('sample',sample),('map',base),('phones',phones),('pieces',pieces),('decor',sheet),('test',measure),('read',legibility)]:
  if name in sys.argv:fn()

blue='537b99';foam='f7f2d6';ocean='327482';red='d85847'
def wheel(radius=44):
 s=dot(0,0,35,None,I,23)+dot(0,0,35,None,W,14)
 for i in range(4):s+=g(p('M-11 -40 Q0 -44 11 -40 L8 -27 Q0 -30 -8 -27Z',red,None),t=90*i+45)
 return g(s,k=radius/44)
def grassClump():
 return p('M-27 -1 Q-27 -33 -52 -46 Q-21 -41 -10 -20 Q-28 -68 -4 -92 Q9 -59 5 -33 Q28 -75 52 -65 Q29 -49 22 -20 Q45 -34 52 -27 Q37 -20 33 -3',V,J,4)+line('M-2 -56 Q-8 -35 -1 -14 M18 -33 l-7 17','b7d889',5)
def sail(angle=0):
 s=''
 for j in range(4):
  cloth='M-8 -44 Q-31 -57 -39 -183 L8 -191 L7 -44Z'
  blade=p(cloth,foam,None)+p('M-39 -183 L8 -191 V-164 L-37 -158Z',red,None)
  blade+=line('M-35 -157 L3 -163 M-32 -124 L-2 -128 M-24 -91 L-2 -94',D,4)
  blade+=line(cloth,I,6)+line('M1 -163 L0 -9',D,8)
  s+=g(blade,t=angle+45+j*90)
 return s+dot(0,0,28,Y,I,6)+dot(-2,-1,10,P,I,4)+dot(-6,-7,4,W)
def mill(l=5,d=0,angle=0):
 s=shade(201,46)
 if l==10:
  for side in [-1,1]:
   s+=g(p('M-66 0 L-70 -126 L0 -184 L67 -126 L68 -3Z','d3e4e8')+p('M-86 -120 L-4 -207 L91 -123 Q67 -102 44 -118 Q18 -103 0 -117 Q-33 -103 -43 -119 Q-69 -104 -86 -120Z',blue)+r(-32,-94,64,69,9,foam)+r(-24,-85,48,49,6,'82b9b9',I,4)+line('M0 -84 V-36 M-24 -62 H24',I)+r(-44,-33,88,17,5,P),158*side,-18)
 s+=p('M-149 -21 Q-133 -185 -82 -308 L81 -310 Q137 -168 151 -22 Q11 18 -149 -21Z',foam,I,7)
 s+=p('M63 -298 Q115 -199 146 -27 L115 -22 Q102 -204 63 -298Z','d1d9cd',None)
 s+=p('M-119 -198 Q0 -163 119 -198 L131 -148 Q0 -111 -129 -148Z',red,I,5)
 s+=p('M-146 -50 Q0 -19 147 -50 L151 -21 Q-3 20 -149 -20Z',blue,I,5)
 s+=p('M-129 -270 Q-86 -387 3 -382 Q95 -380 130 -272 Q17 -240 -129 -270Z',blue,I,7)+line('M-108 -284 Q-5 -262 108 -283','8cb7c3',9)+line('M-51 -348 l14 -9','d3e4e8',9)
 s+=r(-26,-413,52,37,9,blue)+r(-34,-418,68,17,6,red)+g(sprout(.55),0,-414)
 for x in [-91,91]:
  s+=g(dot(0,0,26,H,I,5)+dot(0,0,16,ocean,I,3)+line('M-6 -5 L0 -10',W,4),x,-91)
 s+=p('M-54 -12 V-71 C-55 -142 54 -145 54 -71 V-12Z',D,I,6)
 s+=g(p('M-49 -11 V-70 C-47 -137 48 -133 48 -70 V-10Z',ocean,I,4)+line('M-25 -105 V-19 M4 -114 V-15 M28 -103 V-18',blue,5)+g(leaf('d5da82'),0,-66,.77)+g(leaf('d5da82'),0,-66,-.65,0,.71)+line('M0 -67 v15',W,4)+dot(31,-40,7,Y,I),-49*d,0,1-d,0,1,o=1-d**2)
 s+=p('M-56 -15 H55 L70 3 Q0 15 -70 3Z',H,I,5)
 if l>=5:
  s+=p('M-158 -150 Q0 -129 158 -150 L158 -128 Q0 -106 -158 -128Z',H,I,6)+line('M-151 -150 v-32 Q-4 -157 151 -182 v32',I,6)
  for x in [-111,-75,75,111]:s+=line(f'M{x} -171 v28',I,5)
  for x in [-137,136]:s+=g(bed(5,W),x,-10,.73)+g(grassClump(),x+32,-5,.72)

 return s+g(sail(angle),0,-259,.91 if l==5 else .70 if l==1 else .96)
def gull(a=0):
 return line('M-6 -21 V-3 H-15 M8 -19 V-3 h9',D,4)+p('M-26 -36 Q-34 -72 -5 -74 Q16 -75 21 -53 L49 -58 Q33 -11 -4 -14 Q-31 -13 -26 -36Z',foam,I,4)+p('M-21 -54 L-42 -48 L-22 -44Z',Y,I,3)+dot(-10,-58,3,I)+g(p('M0 0 Q7 -16 38 -12 Q30 -2 18 5 Q5 14 0 0Z','94aaba',I,3),-3,-34,1,a)
def shell(c='efa788'):
 return p('M-6 0 Q-64 -18 -40 -37 Q-43 -60 -19 -56 Q-5 -79 12 -61 Q34 -65 36 -43 Q60 -25 10 -3 L15 6 H-14Z',c,I,4)+line('M-3 -9 Q-19 -24 -31 -31 M0 -12 Q-8 -37 -14 -48 M6 -12 L17 -46 M11 -10 L31 -30',W,4)
def beachToys():
 slat=bench().replace('c1d4d3','8ebbbe').replace('#d19871','#537b99')
 sun=shade(160)+g(r(-153,-120,306,50,11,foam)+line('M-123 -104 H123',red,11)+line('M-113 -72 V-30 l-31 30 M113 -72 V-30 l31 30',I,20)+line('M-113 -72 V-30 l-31 30 M113 -72 V-30 l31 30',H,10)+p('M-136 -68 H136 L172 -36 L170 -24 H-169 L-171 -34Z',red)+line('M-164 -37 H164',D,4),0,-4)
 tub=bath().replace(g(bird(),82,-170,1.17),g(gull(),72,-161,.96)).replace('#96bbc0','#7697ac')
 blanket=shade(155,38,y=-35)+p('M-128 -165 L132 -167 L179 -7 Q0 2 -179 -7Z',foam)
 for j in range(5):blanket+=g(line(f'M-{122+j*9} 0 Q0 6 {122+j*9} 0',red if j%2 else blue,14),0,-145+j*30)
 for x in range(-150,151,30):blanket+=line(f'M{x} -5 v13',D,4)

 pool=shade(177,47,y=-52)+p('M-189 -112 C-141 -206 -87 -215 6 -199 C64 -189 175 -231 203 -112 C225 -19 138 -5 87 -14 C12 -26 -67 24 -150 -22 Q-219 -60 -189 -112Z','url(#wet)',ocean,7)+g(ripple(),-11,-105)
 for x,y,k in [(-143,-123,.87),(-181,-72,.65),(-157,-27,.62),(-89,-3,.79),(145,-9,.84),(196,-68,.57),(129,-146,.93),(56,-165,.61)]:
  pool+=g(rock(),x,y,k)
 pool+=g(grassClump(),-165,-108,1.03)+g(shell(),122,-24,.74)
 drift=log().replace(g(leaf(),-46,-148),'').replace(g(fruit('mushroom'),-127,1,.92),'').replace('#a96d46','#ce9a6d').replace('#774733','#975d48')+g(grassClump(),151,0,.7)
 return [('Cove bench','Sit',slat),('Pier bench','Rest',sun),('Gull bath','Splash',tub),('Striped rug','Nap',blanket),('Rock pool','Paddle',pool),('Driftwood','Sit',drift)]
def parasol():
 d='M-175 -153 Q-150 -242 0 -251 Q135 -249 177 -153 Q156 -124 117 -145 Q92 -119 59 -143 Q28 -119 -3 -142 Q-31 -120 -61 -144 Q-91 -121 -115 -146 Q-143 -124 -175 -153Z'
 panels='M-115 -146 Q-83 -227 -5 -251 Q-54 -212 -61 -144 Q-91 -121 -115 -146Z M-3 -142 Q8 -188 0 -251 Q53 -214 59 -143 Q28 -119 -3 -142Z M117 -145 Q92 -222 0 -251 Q135 -249 177 -153 Q156 -124 117 -145Z'
 return shade(158,45)+line('M1 -221 L-11 0',I,19)+line('M1 -221 L-11 0',H,9)+p(d,foam,None)+p(panels,red,None)+line(d,I,5)+dot(0,-252,12,Y,I)
def boat():
 return shade(153,38)+p('M-174 -90 Q-61 -146 174 -98 Q147 8 0 5 Q-134 10 -174 -90Z',blue,I,6)+p('M-169 -89 Q-41 -138 172 -98 Q33 -33 -169 -89Z',H)+g(r(-121,-6,231,12,5,'eaca87',I,4)+p('M-57 -5 L-83 -14 H-118 Q-136 0 -118 14 H-83 L-57 5Z',P,I,4),0,-92,1,-2)+line('M-148 -62 Q0 -3 148 -69',W,10)
def telescope():
 return shade(98)+line('M-79 0 L0 -149 L82 0 M0 -149 V-4',I,20)+line('M-79 0 L0 -149 L82 0 M0 -149 V-4',P,10)+g(r(-114,-16,108,32,8,blue)+r(-51,-28,137,56,9,H)+r(19,-41,83,82,12,Y)+r(81,-46,25,93,7,blue)+r(-124,-27,20,55,5,D)+line('M38 -25 H63',W,6),0,-166,1,-24)+dot(0,-131,16,P,I)
def windsock(a=0):
 s=shade(66)+r(-10,-263,20,266,8,P)+dot(0,-261,15,Y,I)+g(grassClump(),0,2,.81)
 s+=g(line('M0 0 L52 -48 M0 0 L52 45',I,4)+p('M49 -49 Q144 -48 241 1 L236 42 Q119 22 49 46Z',foam)+p('M89 -45 L128 -38 L124 34 L86 36Z M164 -28 L196 -17 L191 36 L157 33Z M217 -9 L239 1 L234 41 L212 37Z',red,None)+line('M49 -49 Q144 -48 241 1 L236 42 Q119 22 49 46Z',I,5)+e(52,-3,15,47,C,I,5),0,-223,.91,a)
 return g(s,-84,0)
def hut():
 return shade(128)+r(-101,-221,202,214,6,foam)+''.join(r(x,-217,23,206,1,'8abac0',None) for x in range(-81,80,46))+p('M-129 -204 L-8 -306 Q0 -312 8 -306 L129 -204Z',red)+r(-133,-213,266,20,8,P)+r(-46,-174,92,163,8,blue)+dot(0,-125,24,'c4e7da',I,5)+dot(24,-64,7,Y,I)+r(-111,-16,222,22,7,H)+line('M-26 -235 H26 M-15 -248 H15',foam,6)+g(grassClump(),-94,4,.88)
def lighthouse():
 return shade(103)+p('M-86 -12 L-48 -226 H48 L85 -14 Q3 6 -86 -12Z',foam)+p('M-61 -163 Q0 -148 59 -163 L70 -97 Q0 -83 -72 -98Z',red)+r(-50,-302,100,80,8,'url(#gold)')+line('M-25 -292 V-233 M25 -292 V-233',D,6)+p('M-74 -299 Q-10 -385 73 -299Z',red)+dot(0,-345,9,H,I)+r(-71,-236,142,20,6,blue)+r(-20,-65,40,58,16,blue)+g(rock(),-83,6,.73)
def castle():
 s=shade(152)+r(-118,-99,236,91,6,'eeb969')+line('M0 -184 V-284',I,6)+p('M0 -281 Q56 -256 85 -276 L69 -227 Q40 -210 0 -238Z',red)
 for x,y,k in [(-104,-2,.65),(107,-2,.67),(0,3,1)]:
  s+=g(p('M-65 -10 L-46 -149 H45 L66 -9 Q0 7 -65 -10Z','f6c879')+p('M-56 -134 V-186 H-31 V-166 H-13 V-185 H14 V-166 H32 V-186 H55 V-134Z','ffdf93')+r(-9,-115,18,41,9,D),x,y,k)
 return s+p('M-29 0 V-35 Q0 -84 29 -35 V0Z',D)
def bollards():
 s=shade(163,24)
 for x in [-137,0,137]:s+=g(r(-18,-102,36,104,6,P)+e(0,-101,20,10,H,I,5)+line('M-15 -78 h31 M-15 -63 h31',W,7),x,0)
 return s+line('M-135 -69 Q-67 0 0 -70 Q70 0 139 -69',D,12)+line('M-135 -69 Q-67 0 0 -70 Q70 0 139 -69',H,6)
def pail():
 return shade(90)+p('M-71 -102 L-49 -2 Q3 11 51 -2 L71 -102Z',red)+e(0,-101,72,19,Y,I,5)+g(p('M-9 11 V-94 H9 V11',H)+r(-25,-139,50,52,15,T)+r(-13,-126,26,21,6,'f7e0ac',I,3),18,-110,1,21)+p('M-13 -94 Q3 -107 16 -105 Q31 -108 45 -96 L38 -91 H-11Z',Y,None)+line('M-6 -99 Q10 -110 26 -105 Q33 -105 39 -101','b77b38',3)+dot(-24,-100,3,'d18f42')+dot(-15,-106,2,W)+line('M-64 -84 Q0 42 63 -84',I,6)
def buoy():
 return shade(52)+r(-14,-235,28,238,8,P)+e(0,-232,15,7,H,D,4)+line('M-15 -214 H15 L46 -171 M15 -202 H-15 L-45 -171',D,10)+line('M-15 -214 H15 L46 -171 M15 -202 H-15 L-45 -171',W,4)+g(wheel(72),0,-120)+g(grassClump(),-10,3,.71)
def shoreSet():
 return [('Sunshade','Nap below',parasol()),('Rowboat','Sit inside',boat()),('Lookout','Watch ships',telescope()),('Windsock','Scenery',windsock()),('Beach hut','Peek out',hut()),('Beacon','Scenery',lighthouse()),('Sand fort','Pat the towers',castle()),('Rope rail','Scenery',bollards()),('Pail and spade','Dig',pail()),('Life ring','Scenery',buoy())]

coast='M-180 820 C330 900 36 1580 234 1970 C489 2422 -35 2608 225 3015 C370 3212 930 3149 934 3569 C940 3902 412 3910 448 4406 C470 4740 846 4681 1079 4860 C1531 5192 1809 4797 2212 4963 C2716 5141 3041 4780 3244 4856'
def coastMask():
 return p(coast+' L3300 5700 H-220Z','000000',None)+r(397,3400,622,234,0,'ffffff',None)
def meadow():
 s=r(0,0,3072,5376,0,'url(#lawn)',None)
 for data,c in [
 ('M-200 1058 C449 1108 277 1543 777 1649 C1295 1756 1488 1133 2116 1477 C2404 1626 2211 2070 3244 2102 V-55 H-100Z','a5c596'),
 ('M-200 723 C591 923 557 1465 1081 1264 C1650 1078 1537 411 2417 951 C2843 1277 2688 1642 3310 1622 V-55 H-245Z','90bd93'),
 ('M295 2393 C202 2016 649 1905 818 2050 C1182 2402 1156 2728 851 2988 C468 3263 222 2904 295 2393Z','b5ca90'),
 ('M3199 2556 C2420 2424 2093 2875 2470 3308 C2907 3788 2021 3986 2370 4490 C2510 4710 3016 4459 3215 4692Z','98bd94'),
 ('M936 2228 C870 1990 1081 1741 1484 1764 C1958 1730 2249 2142 1997 2405 C1789 2715 1080 2677 936 2228Z','afc98f'),
 ('M959 3495 C1234 3219 1430 3103 1815 3379 C2051 3554 1922 3946 1463 3855 C1126 3807 914 3698 959 3495Z','b6ca8c')]:
  s+=p(data,c,None)
 for j in range(125):s+=g(pool(u(60,350),u(30,152),pick(['fffadc','cda872','ffed99'])),u(0,3080),u(0,5376),1,u(-33,33),o=.14)
 return s+grass()
def oceanArt():
 s=line(coast,'f6e6b3',154)+line(coast,'fef4cf',84)+p(coast+' L3300 5700 H-220Z','url(#wet)',None)+line(coast,'c4e3cb',21)+line(coast,'fffbe1',9)
 for x,y in [(109,1991),(128,2295),(120,2985),(339,3277),(697,3350),(732,3725),(488,3920),(351,4145),(411,4563),(817,4862),(1211,5069),(1651,5058),(1947,4985),(2354,5089),(2717,5123)]:
  s+=g(ripple(),x,y,.61)+g(line('M-76 3 Q-20 20 13 0 Q42 9 68 0 M-13 27 h46','c6ede3',6),x,y+69)
 for i in range(45):
  x=u(12,3050);y=u(5115,5376)
  if i%2==0:x=u(0,310);y=u(3260,4810)
  s+=g(line('M-31 0 q16 11 30 0 q13 10 26 0','e5ffec',5),x,y,u(.52,1.43),o=.74)
 for x,y in [(82,1887),(94,2566),(332,3769),(234,4004),(627,4921),(1386,5223),(2752,5189)]:s+=g(rock(),x,y)+g(rock(),x+60,y+12,.57)+g(ripple(),x,y+12,.69)
 return s
def jetty():
 s=''
 for y in [-79,72]:s+=line(f'M-313 {y} H309',I,25)
 for i in range(15):
  s+=g(r(-23,-115,48,230,9,'ce9263' if i%3==0 else 'e2ac74',D,4)+line('M-8 -67 l3 89 M9 37 v45','ac7456',4)+dot(0,-93,4,D)+dot(0,93,4,D),-307+i*44,0,1,u(-1,1))
 for j in [-1,1]:
  for i in range(4):s+=g(r(-19,-66,38,78,8,P)+e(0,-64,19,11,H,D,5)+line('M-17 -47 H17 M-16 -36 H17',foam,5),-307+i*205,j*104)
 return s+g(wheel(),117,93,.86)+g(gull(),-307,-166,.95)
def pennants(width=383):
 s=shade(width/2,21,x=width/2)
 for x in [0,width]:s+=r(x-7,-196,15,196,7,H,I,4)+dot(x,-195,13,Q,I,4)+g(grassClump(width+x),x,2,-.51 if x else .59,h=.44 if x else .57)
 s+=line(f'M0 -181 Q{width/2} -57 {width} -181',I,5)
 for i in range(9):
  t=(i+1)/10
  s+=g(p('M-17 0 H17 L-1 46Z',[Q,foam,blue,Y][i%4],I,3.5),width*t,248*t*(1-t)-180,1,math.atan((1-2*t)*248/width)*180/pi)
 return g(s,-width*.5,0)
def paving():
 s=''
 for i in range(42):
  a=2*pi*i/42
  x,y=1536+730*cos(a),2517+(724 if sin(a)<0 else 582)*sin(a)
  s+=g(p('M-31 -17 Q-8 -22 28 -15 L35 7 Q28 21 -18 18 Q-38 12 -31 -17Z','d8bd90','bd9363',3),x,y,u(.71,1.1),a*180/pi+90+u(-10,11))
 return s
def shore():
 paths=[('M806 2517 C806 1741 2266 1741 2266 2517 C2266 3293 806 3293 806 2517',181),('M1536 2293 C1431 2473 1652 2812 1536 3099 C1412 3435 1091 3483 988 3525',169),('M981 2135 C1447 1674 851 1421 779 1079 C682 580 1445 762 1725 606 C2223 338 2688 710 2532 1078 C2361 1511 1711 1700 2032 2100',155),('M2308 1360 C2732 1386 2635 2016 2271 2471',113),('M2211 2742 C2557 3026 2208 3446 2223 3760 C2233 3988 2430 4221 2679 4183',156),('M994 3523 C1096 3722 1614 3994 2206 3738',136),('M1427 3857 C1566 4172 1072 4188 1014 4393 C943 4707 1773 4726 2031 4422 C2203 4202 1793 3985 1864 3834',108)]
 s=meadow()+pathwork(paths)
 for x,y in [(1536,3099),(981,2135),(2032,2100),(2271,2471),(2211,2742),(994,3523),(2206,3738),(1427,3857),(1864,3834)]:s+=g(pool(62,50,'fff0c8'),x,y)
 s+=paving()+oceanArt()+g(jetty(),720,3517)
 s+=g(stones(),1532,2355,1,16)
 obj=[];m=[]
 def put(x,y,art,a,b,k=1,base=True):
  nonlocal s
  if base:s+=carpet(x,y-18,1.23*a*k,max(49,b*k*.51),'89b48b' if y<2650 or x>2340 else 'dfad6e')
  obj.append((y,g(art,x,y,k)))
  if b:m.append((x,y,a*k,b*k))
 lib=beachToys()+shoreSet()
 def use(i,x,y,k=1):
  a,b=[(174,91),(172,90),(89,89),(167,170),(208,195),(151,94),(84,54),(168,98),(89,65),(46,45),(103,109),(94,107),(153,130),(146,48),(75,69),(50,44)][i]
  put(x,y,lib[i][2],a,b,k,base=i not in (7,6,15,9,8))
 def trees(x,y,k):put(x,y,fir(),74,93,k)
 def clump(x,y,k):
  for j in range(3):
   dx=x+u(-67,57)*k;dy=y+u(-18,16)
   put(dx,dy,grassClump(),57,0,u(.57,1.09)*k,False)
  put(x+37,y+17,bed(x,pick([W,'ffcb81','eda387']),4),60,0,k*.81,False)
 for x in range(0,3400,180):trees(x,252+u(-60,128),u(.87,1.31))
 for y in range(289,4815,237):
  trees(u(2980,3184),y,u(.9,1.35))
  if y<1292:trees(u(3,115),y,u(.88,1.3))
 for x,y,k in [(503,692,1.21),(654,766,.86),(304,981,.92),(278,1597,1.09),(777,1927,.94),(603,1879,1.15),(1433,1272,.77),(1694,1172,1.04),(1826,1258,.83),(2824,1484,1.25),(2610,2057,1.13),(2832,2150,.85),(1094,2301,.83),(1938,2047,.82),(2712,3251,1.18),(2855,3366,.88),(1371,3701,1.02),(1556,3799,.78),(2937,4696,1.05),(2751,4598,.87)]:
  trees(x,y,k)
 for x,y,c in [(1149,693,'berries'),(1939,607,'carrot'),(1293,1592,'corn'),(1813,1612,'mushroom')]:put(x,y,field(c),260,250,.93)
 for x,y,v in [(711,2458,2),(1126,2777,4),(2461,2320,1),(2444,2862,0)]:put(x,y,plot(v),164,154,1.02)
 for x,y in [(1491,487),(1498,1301),(574,1648),(2676,1901),(2763,3459)]:put(x,y,fence(4),230,61)
 for x,y,k in [(10,2123,1039),(10,470,1300),(9,977,1098),(0,1334,943),(11,488,2287),(2,1858,2727),(5,617,2967),(9,1981,2354),(1,2525,3738),(15,1036,3389),(4,1257,4193),(8,2556,4682),(3,1948,4549),(6,1658,4507),(12,880,4589),(14,1156,4630),(7,995,4869),(13,1617,4866),(13,2121,4825),(10,2742,2775),(6,2735,4119),(8,2523,1698),(14,2296,3248),(9,2261,4636),(6,615,4240),(15,2461,740)]:
  use(x,y,k)
 put(1536,2295,garden(),179,164,1.1)
 for x,y,w in [(1263,2120,353),(1819,2142,369),(2552,1197,391),(578,2701,283),(1731,3508,406),(2350,3971,312)]:
  put(x,y,pennants(w),w*.48,37)
 for x,y in [(576,811),(2352,952),(716,1914),(2811,1541),(2702,2069),(2258,1957),(1160,2264),(1855,2216),(559,2620),(2704,3109),(2752,3438),(1338,3758),(2861,4613),(300,1016),(1149,1154),(1560,1309)]:
  put(x,y,bush(R.randrange(4)),102,103,.89)
  put(x+93,y+41,bush(2),97,94,.67)
  clump(x-36,y+65,1.03)
 for x,y in [(796,572),(312,1816),(636,1573),(1016,1729),(1450,1657),(2009,1675),(2506,1392),(2122,2406),(1015,2350),(1680,2304),(481,2329),(595,2853),(2056,2860),(1226,3271),(2102,3283),(2766,3752),(2618,4609),(1281,4831),(2260,4843),(897,3962),(1162,3391),(342,3029),(1971,3662),(1721,4182),(860,4368),(2422,4298),(1003,2944),(780,1895)]:
  clump(x,y,u(.91,1.42))
 for x,y in [(256,1377),(331,1784),(418,2095),(379,2566),(295,2859),(619,3152),(936,3328),(784,3991),(597,4553),(1303,4871),(1869,4838),(2632,4859),(2765,4210),(928,3938),(2486,3159)]:
  put(x,y,rock(),55,52,1.19,False);put(x+55,y+13,rock(),45,44,.68,False)
  put(x-53,y+17,shell(),47,0,.58,False)
 for x,y in [(240,744),(886,397),(1587,399),(2246,432),(2812,611),(2882,1154),(2828,2460),(2772,2932),(2927,3927),(2981,4356),(1329,1934)]:
  if y<5000 and x!=1329:
   put(x,y,bush(x),101,98,1.07)
   put(x+116,y+2,bush(2),91,87,.83)
   clump(x+40,y+34,.9)
 for x,y in [(483,3032),(829,3232),(718,4112),(1490,4806),(2039,4882),(2747,4872),(478,2805),(1540,4072),(2270,4193),(1115,4486)]:
  put(x,y,shell(),38,0,.57,False)
  put(x+48,y+7,rock(),32,0,.39,False)
 for x,y in [(628,3321),(753,3690),(371,4204),(677,4827),(1333,5055),(2073,5025),(89,3003),(180,2499),(74,1588),(2951,4961)]:
  s+=g(line('M-52 0 Q-25 10 6 1 M23 -6 h20 M23 14 h40','e2fae3',6),x,y,.73)
 return s+''.join(sh for y,sh in sorted(obj)),m
def shorePhones():return [
 (1536,2688,[(1490,2702),(1672,3058),(1340,2467),(1618,2499),(1327,2966),(1882,3137),(1838,2951),(1246,3170),(1502,3212),(1664,2826)]),
 (976,3826,[(1152,3573),(527,3540),(1180,3776),(1415,3245),(1334,3938),(730,3539),(931,4163),(1066,4360),(1192,3051),(1354,4406)]),
 (1536,2688,[(1457,2707),(1853,3086),(1304,2482),(1636,2510),(928,4194),(752,3529),(2173,1607),(705,1387),(1829,3894),(1205,3072)])]
def shoreTests():return [(1526,2448),(661,3519),(1824,2850),(929,3900),(1522,3106),(2350,4971),(1141,2782),(1670,2256)]
def detailB():return [(1536,2063),(725,3497),(1401,1348),(1256,4149),(1751,4553),(2695,2860)]
exec(Path('round2.py').read_text(encoding='utf-8-sig'))
exec(Path('round3.py').read_text(encoding='utf-8-sig'))
exec(Path('round4.py').read_text(encoding='utf-8-sig'))
if __name__=='__main__':generate()
