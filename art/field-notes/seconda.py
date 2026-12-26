def bookmarks():
 a=r(22,799,366,63,'d8c694',7,'776747',1.4)+r(23,796,364,9,'f7ebce',3)+l('M24 805Q152 803 386 805','867046',1.6)
 for x,w,label,c in [(48,92,'Kids',G),(150,94,'Recipes','ffe398'),(254,121,'Compendium','f9bb87')]:
  on=label=='Kids';h=65 if on else 52
  a+=g(sh(f'M0 0H{w}V{h-3}Q{w} {h+1} {w-4} {h}L{w/2} {h-7}L4 {h}Q0 {h} 0 {h-4}Z',c,I,1.6)+dash(l(f'M6 7H{w-6}',W if on else M,1.2))+txt(w/2,29,label,20,W if on else I,b=.4),x,804)
 return a
def vignette(x,y,k,state):
 after=state=='after';done=state=='done'
 a=e(0,32,147,19,'dce4b9')+e(0,36,115,10,'c3d497')
 for i in range(13):
  q=-126+i*21
  bit=sh('M-8 0L0 -7L8 0V36H-8Z','f1cf91',M,1.6)+r(-10.5,10,21,10,'dbad72',1,M,1)+dot(0,15,1.5,M)
  if i<10 or after or done:a+=tag('post'+str(i),g(bit,q,0))
 a+=pressed(-129,40,.54,-15)+pressed(133,40,.53,13)
 if done:
  arch='M-116 9V-18Q-116 -72 0 -72Q116 -72 116 -18V9'
  a+=l(arch,M,8)+l(arch,'ce985c',5)
  for xx,yy in [(0,-72),(30,-71),(-30,-71),(-58,-67),(58,-67),(-86,-59),(86,-59),(-109,-42),(109,-42)]:
   a+=leaf(xx,yy,.58,34,S)+petal(xx,yy,.58,Y if abs(xx) in (30,86) else W)
 roster=['snow','plain','flower']+(['fire'] if after else ['water','fire'] if done else [])
 for j,name in enumerate(roster):
  u=([-98,-49,0,49,98] if done else [-89,-30,30,89] if after else [-72,0,72])[j]
  a+=tag('resident'+str(j),kid(name,u,15 if done else 11,55 if done else 76,'wave_high' if name=='plain' else 'stand'))
 return g(a,x,y,k)
def inkstamp(x,y,k=1,angle=-9):
 return g(r(-44,-22,88,44,None,8,R,3)+r(-39,-17,78,34,None,5,R,1)+txt(0,-2,'New!',27,R,b=.7),x,y,k,angle)
def branch(x,y,mirror=1):
 # Place both leaf bases on the centre of a curved stem, tangent at each node.
 s=l('M0 0Q-68 -34 -62 -139',I,4)+l('M0 0Q-68 -34 -62 -139','688743',1.8)
 for i,v in enumerate([.16,.32,.49,.68,.84]):
  X=-136*v+74*v*v;Z=-68*v-71*v*v
  a=math.degrees(math.atan2(-68-142*v,-136+148*v))+90
  s+=g(leaf(0,0,.94-i*.06,4,'91bd7a',True)+leaf(0,0,.95-i*.058,7,'c3d578'),X,Z,1,a)
 return g(s+petal(-62,-138,1.03,W),x,y,mirror,h=1)
def receipt(x,y,w,h):
 return g(sh(f'M0 5Q0 0 7 0H{w-7}Q{w} 0 {w} 6V{h-5}'+('l-'+n(w/32)+' 6 -'+n(w/32)+' -6')*16+'Z',P,I,2)+r(1,1,w-2,h-7,'url(#grain)'),x,y)
def arrival(kind):
 if kind=='firefighter':
  a=tag('stationery',panel(36,182,340,556)+circlebtn('close',344,215)+g(card(-108,-97,216,199,W,4)+r(-99,-88,198,178,'e5edcb',2)+e(0,66,56,7,'bfd1ab'),206,357,1,-4))
  a+=tag('sticky',tape(202,261,90,3))+hello(206,359,170)+tag('stamp',inkstamp(106,224,.93))
  a+=tag('stars',shine(74,315,1,Y)+shine(334,399,1.05,Y)+shine(346,365,.55,W))
  a+=tag('tier',badge(201,490,2))+nameslip(kind,537)+amount(621)+tag('go',btn(64,663,284,'Continue'))
  return a
 if kind=='gift':
  a=tag('stationery',panel(44,225,324,503)+dot(360,116,18,P,I,2)+circlebtn('close',360,116)+dot(206,331,147,Y,I,2)+dot(206,331,140,'ffe39a',W,2))
  a+=tag('rays',rays(206,331,138,'fff5c9'))
  a+=tag('stars',petal(310,154,.94)+petal(346,183,.58,Y)+shine(42,298,.83,Y)+shine(367,303,.88,Y)+shine(213,155,1.12,Y))
  a+=tag('hero',kid('gift',206,312,268))
  a+=tag('bloom',branch(103,515)+branch(309,515,-1))
  a+=tag('sash',g(ribbon(0,0,'Special',C),206,499,1.29))
  a+=tag('stamp',g(card(-54,-30,108,60,W,3)+inkstamp(0,0)+tape(-12,-31,54,-2),103,141,1,-5))
  return a+nameslip(kind,563)+tag('go',btn(71,650,270,'Continue'))
 a=glow()+tag('stationery',receipt(47,553,318,274))+tag('dismiss',dot(368,110,18,P,I,2)+circlebtn('close',368,110))
 a+=tag('orbit',dot(206,355,159,None,'ffe7a5',2.6)+dash(dot(206,355,167,None,'f5edcb',1.5),'4 8'))
 a+=tag('rays',g(rays(206,355,150,'fceaa4'),o=.54))+tag('hero',kid('star',206,348,360))
 a+=tag('bloom',branch(108,576)+branch(304,576,-1))
 a+=tag('sash',g(ribbon(0,0,'Rare',Y),206,556,1.27))
 a+=tag('stamp',g(card(-54,-32,108,64,W,3)+inkstamp(0,0,1,0)+tape(0,-30,55,3),206,129,1,-7))
 return a+nameslip(kind,619)+amount(708,True)+tag('go',btn(69,750,274,'Continue'))

def parts():
 return g(card(0,0,361,163,W,6)+tape(79,-1,95,4)+inkstamp(238,71,1.45)+pressed(87,145,1.14,-11)+tape(81,119,74,6),493,1770,1,-2)
