rng=random.Random(768)
defs+='<pattern id="grain" width="412" height="900" patternUnits="userSpaceOnUse">'+g(l(''.join(f'M{rng.randrange(412)} {rng.randrange(900)}l{rng.randint(1,3)} {rng.randint(-2,2)}' for _ in range(980)),M,.73),o=.12)+'</pattern>'
def rule(x,y,w):return l(f'M{x} {y}q{w*.6} -1 {w} 0',L,1.4)
def tape(x,y,w=62,ang=-4,c='f4cf82'):
 return g(g(p(f'M0 0H{w}l-2 4 2 3 -2 4 2 4H0l2 -4 -2 -3 2 -4Z',c)+''.join(l(f'M{j} 2l-5 11',W,1) for j in range(9,w,9)),-w/2,-7),x,y,1,ang,.8)
def pressed(x,y,k=1,t=0):
 a=ln('M0 0Q-6 -42 10 -80','59633c',2)+leaf(-2,-14,.9,-7,'b5bf69',True)+leaf(-1,-26,1.1,25)+leaf(2,-43,1.2,5,'80ad7c',True)+leaf(5,-53,.88,21,'b5bf69')+petal(10,-80,1.17,W)
 return g(a,x,y,k,t)
def circlebtn(a,x,y):return ic(a,x,y,29)
def card(x,y,w,h,c=W,m=8):
 return r(x+1,y+3,w,h,'dbcba8',m)+r(x,y,w,h,c,m,'bba780',1.3)
def btn(x,y,w,label,style='main',icon='',h=52,z=22):
 main=style in ('main','press');off=style=='off';small=style=='small'
 if small:h=44;z=18
 if style=='link':return txt(x+w/2,y+h/2,label,19,G,maxw=w-6,b=.3)+l(f'M{x+w/2-tw(label,19)/2} {y+h/2+13}h{tw(label,19)}',G,1)
 base=H if main else ('cbbf9e' if off else 'c6a869')
 fill='url(#green)' if main else ('e2dcc8' if off else ('ffedba' if small else 'ffe093'))
 ink=W if main else (M if off else I)
 y0=3 if style=='press' else 0
 bg=r(x,y+4,w,h-4,base,10,H if main else M,1.7)+r(x,y+y0,w,h-4,fill,10,H if main else M,1.7)
 if main:bg+=dash(r(x+5,y+y0+5,w-10,h-14,None,6,'90bc9d',1),'4 4')
 mid=y+h/2-2+y0;sz=29 if icon else 0
 return bg+(ic(icon,x+w/2-(tw(label,z)+7)/2,mid,sz) if icon else '')+txt(x+w/2+(sz+5)/2*(sz>0),mid,label,z,ink,maxw=w-sz-16,b=.32)
def bar(x,y,w,frac,h=10,c=G):
 return r(x,y,w,h,'e2d9bc',h/2,'bcaa80',1)+r(x,y,max(h,w*frac),h,c,h/2)
def tabs(x,y,w,labels,j):
 step=w/len(labels);s=rule(x,y+44,w)
 for i,a in enumerate(labels):
  q=x+i*step;on=i==j
  if len(labels)==4:step=78 if i<3 else w-234
  if on:s+=p(f'M{q} {y+44}l5 -38q1 -6 8 -6h{step-26}q7 0 8 6l5 38Z',G,H,1.5)
  s+=txt(q+step/2,y+23,a,18 if len(labels)==4 else 19,W if on else M,maxw=step-5,b=.4 if on else 0)
 return s
def badge(x,y,a,mini=False):
 if isinstance(a,int):
  c=[T,S,Y,C,V][a-1];s=sh('M-15 -13L15 -13V6L0 16L-15 6Z',c,I,1.8)+txt(0,-1,str(a),20,I,b=.55)
  return g(s,x,y,.9) if mini else g(s,x+21,y,.9)+end(x-1,y,'Tier',19)
 return ic('ribbon' if a=='Special' else 'prism',x-27,y,30)+t(x-9,y,a,18,I,b=.25)
def head(title,y,back='',sub=''):
 height=876-y
 a=r(10,y+3,393,height+5,H,18,I,2)+r(9,y,393,height+3,G,16,I,2)+dash(r(14,y+5,383,height-7,None,12,T,1.3))
 for i,c in [(6,'d9bd8a'),(3,'edded0'),(0,'url(#page)')]:
  a+=r(22+i,y+10+i,366,height-24,c,8,'776747',1.3)
 a+=r(22,y+10,366,height-24,'url(#grain)',8)
 for j in range((height-50)//66+1):
  u=y+38+j*66
  a+=dot(30,u,4.5,'6f573f',L,1)+r(6,u-3,26,6,'url(#metal)',3,I,1.4)+l(f'M10 {u-1}h16',P,1)
 a+=circlebtn('close',362,y+37)
 if back:a+=ic('back',57,y+35,23)+t(75,y+35,back,18,G,b=.35)
 ty=y+(77 if back else 49)
 a+=t(45,ty,title,36,I,b=.65)
 if sub:a+=end(375,ty+4,sub,18,M)
 w=tw(title,36);a+=l(f'M46 {ty+30}q{w*.46} -3 {w-1} -1',R,2.5)
 return a
def hud(m='1.2k',tokens='5',num='10/12'):
 a=''
 for j,(x,w,key,val) in enumerate([(12,127,'materials',m),(153,105,'potatokens',tokens),(272,128,'kids',num)]):
  a+=g(r(1,4,w,44,H,12,I,1.8)+r(0,0,w,44,'url(#paper)',11,I,2)+ic(key,25,22,40,-6 if j==0 else 0)+tag('sum'+str(j),txt(w/2+18,22,val,24,I,b=.48)),x,18)
 return tag('hud',a)
def tray():
 a=r(0,5,212,64,H,19,I,2)+r(0,0,212,64,G,18,I,2)+dash(r(5,5,202,54,None,13,T,1.3))
 for i,key in enumerate(['garden','dex','notebook']):
  x=42+i*64
  a+=r(x-27,7,54,52,P,11,I,1.7)+ic(key,x,32,45)
 return g(a,100,798)
def panel(x,y,w,h):
 return r(x+3,y+7,w,h,G,15,I,2)+r(x,y,w,h,'url(#page)',13,I,2)+r(x,y,w,h,'url(#grain)',13)+dash(r(x+7,y+7,w-14,h-14,None,9,'b5a07a',1),'6 4')
def vignette(x,y,k=1):
 a=e(0,32,146,19,'dce4b9')+e(0,36,103,10,'c3d497')
 for i in range(12):
  q=-118+i*21
  a+=g(sh('M-8 0L0 -7L8 0V36H-8Z','f1cf91',M,1.6),q,0)
 a+=r(-128,11,255,10,'dbad72',1,M,1.6)+''.join(dot(q,16,1.4,M) for q in range(-118,120,21))
 a+=pressed(-115,41,.69,-22)+pressed(121,40,.6,18)+kid('snow',-64,2,89)+kid('plain',12,-3,108,'wave_high')+kid('flower',84,11,70,body='tall')
 return g(a,x,y,k)

