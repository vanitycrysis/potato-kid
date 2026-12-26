# Paths are hand-placed chains of cubics. Round the union, then trace it back into ink.
import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import find_contours,approximate_polygon
def chain(d):
 coords=list(map(int,re.findall(r'-?\d+',d)))
 for m in range(0,len(coords)-7,6):
  a,b,c,d,f,l,h,j=coords[m:m+8]
  for t in np.linspace(0,1,201):
   q=1-t
   yield a*q**3+3*c*q*q*t+3*f*q*t*t+h*t**3,b*q**3+3*d*q*q*t+3*l*q*t*t+j*t**3
def outline(area,level):
 out=''
 for pts in find_contours(area,level):
  pts=approximate_polygon(pts,1.25)
  if len(pts)<4:continue
  pts=pts[:-1,::-1]*4
  mids=(np.roll(pts,-1,axis=0)+pts)/2
  fmt=lambda x:' '.join(map(n,x))
  out+='M'+fmt(mids[-1])+''.join(' Q'+fmt(c)+' '+fmt(end) for c,end in zip(pts,mids))+'Z'
 return out
def road(paths):
 area=np.zeros((1344,768),dtype=np.float32)
 z=random.Random(724)
 marks=''
 for d,w in paths:
  for i,(x,y) in enumerate(chain(d)):
   a,b=round(x/4),round(y/4);k=math.ceil(w/8)
   u1,v1=np.ogrid[-k:k+1,-k:k+1]
   area[b-k:b+k+1,a-k:a+k+1][u1*u1+v1*v1<=(w/8)**2]=1
   if not i%15 and z.random()>.42:
    marks+=g(e(0,0,8,4,'a87549')+e(14,-7,4,3,'a87549'),x+z.uniform(-32,32),y+z.uniform(-32,32),z.uniform(.52,1.22),z.uniform(-19,19),o=.36)
 area=gaussian_filter(area,6.4)
 edge=outline(area,.34);centre=outline(area,.58)
 return '<g fill-rule="evenodd">'+p(edge,'e2c787' if A else 'c89863','b0ab65' if A else 'b38b61',4)+p(centre,'efd29b' if A else 'eac294',None)+marks+'</g>'
river='M2557 -100 C2750 630 3010 625 2795 1467 C2560 2150 2924 2355 2818 3060 C2744 3553 3105 3763 2683 4020 C2182 4322 1482 3929 1546 4700 C1550 5020 1344 5290 1120 5499'
def dist(x,y,curve):
 return min(math.hypot(x-a,y-b) for a,b in curve)
def overlay(key,s):return f'<!--start{key}-->'+s+f'<!--end{key}-->'
def mapA():
 global water,ways
 water=list(chain(river))
 paths=[
 ('M1536 2300 C1558 2683 1070 2845 915 3088 C776 3309 1016 3514 773 3759 C593 3941 818 4219 739 4455 C686 4664 821 4806 1003 4888',161),
 ('M1394 2671 C1734 3084 2132 2800 2114 3325 C2108 3545 2048 3830 2084 4040 C2065 4382 2344 4516 2210 4729',146),
 ('M924 3077 C685 2997 435 2702 423 2406 C398 1838 1022 1846 1263 1774 C1550 1692 1483 1196 1254 1037 C1094 914 942 927 814 636',125),
 ('M1466 1462 C1781 1542 2197 1566 2292 1167 C2441 666 1540 739 1270 797 C1170 831 1098 849 1028 876',123),
 ('M2290 1169 C2193 1481 1982 1629 2265 2072 C2482 2414 2237 2683 1998 2990',126),
 ('M784 3750 C1198 3592 1642 3735 2096 3540',112)]
 ways=[(list(chain(d)),w) for d,w in paths]
 s='<g id="land">'+ground()+grass()+'</g>'+road(paths)+brook()
 objs=[];masks=[]
 def place(x,y,art,a,b,k=1,t=0,key='',surface=False):
  nonlocal s
  if surface and (dist(x,y,water)<161+a*k or any(dist(x,y,route)<w/2+a*k+4 for route,w in ways)):return
  if b not in (379,0,280,389) and b>=80:
   test=min(dist(x,y-min(56,b/2),route)-w/2-a*k for route,w in ways)
   if test<-20:print('check',x,y,b,round(test))
  frame=g(art,x,y,k,t)
  objs.append((y,overlay(key,frame) if key else frame))
  if b==379:masks.append((x,y,75*k,104*k))
  elif b==280 and key=='arch':
   for side in (-1,1):masks.append((x+side*125,y,64,77))
  elif b>=80:masks.append((x,y,a*k,(b if b in (154,270,175,240) else min(117,b))*k))
 def treeAt(x,y,k=1,fruit=True):
  if dist(x,y,water)<152+76*k:return
  if y>5200 and (950<x<1655 or x<750 and 208<x):return
  if x>2910 and 1500<y<3220:return
  art=tree(R.randrange(3),fruit) if y<3100 or (x<870 and y<4800) else fir()
  if x==1616 or int(x+y)%3==1:art=art.replace('699e65','599762').replace('8cb967','79ae64').replace('598866','4e805c')
  if dist(x,y,water)<150+185*k:art=art.replace(shade(147,46),shade(69,26)).replace(shade(115,31),shade(61,22))
  place(x,y,g(art,k=(-1 if x%2<1 else 1)*(1.03-.065*(int(y)%4)),h=1),164,379,k)
 for y in range(120,5540,195):
  treeAt(u(-30,95),y+u(-47,40),u(.95,1.32),y<1540)
  treeAt(u(2995,3100),y,u(.85,1.19),False)
 for y in [176,351,5602,5455]:
  for x in range(-65,3300,236):
   treeAt(x+u(-48,48),y+u(-58,45)-(47 if y==351 else 0),u(.85,1.29),y<280)
 for i,(y,k) in enumerate([(1633,.69),(1718,.95),(1871,.64),(1938,1.07),(2120,.71),(2250,.89),(2460,.76),(2644,1.02),(2775,.6),(2973,.81),(3050,.72)]):
  x=max(3014+21*(i%3),max(a for a,b in water if abs(y-b)<48)+194+109*k)
  place(x,y,g(bush(5*i),k=-1 if i%3 else 1,h=1),98,0,k)
  if i in (2,3,5,7,10):place(x-25,y+42,bed(12*i,W if i%2 else Y,4),62,0,.6)
 for x,y,k in [(410,817,1.09),(627,571,.85),(1159,472,.79),(1595,1005,.71),(376,1447,1.24),(954,1511,.86),(1746,1880,.8),(1140,2066,.88),(1888,2096,.78),(2550,2527,.73),(285,2869,.9),(1616,3427,.86),(1324,3382,.87),(299,3461,.8),(1242,4414,.78),(325,4685,.91),(2651,4787,1.06),(1800,4950,.84),(2740,4549,.92)]:
  treeAt(x,y,k,y<2250)
 for x,y,l in [(628,1502,3),(1150,2081,2),(1902,2143,3),(365,3132,3),(1453,3472,5),(1042,4392,2),(875,5175,3)]:
  place(x,y,fence(l),60*l,120)
 library=[(o,*ab) for (_,_,o),ab in zip(decos()+extras(),[(175,146),(175,150),(124,199),(173,175),(216,240),(165,157),(166,280),(177,277),(92,190),(148,280),(85,244),(156,195),(91,280),(137,180),(100,250),(95,155)])]
 for x,y,num in [(647,1079,8),(835,1190,8),(1664,1125,12),(1362,1687,6),(1935,1042,11),(2434,789,13),(781,2433,0),(1169,2361,14),(1918,2367,10),(2380,3391,2),(2465,3701,9),(499,3712,1),(1104,4042,4),(386,4144,15),(1018,4668,3),(492,4988,7),(2292,4984,5)]:
  ob,a,b=library[num]
  if x==835:ob=g(ob,k=-.86,h=.86)
  place(x,y,ob,a,b,key={6:'arch',4:'pond',7:'swing'}.get(num,''))
 for x,y,food in [(1550,585,'corn'),(2110,596,'carrot'),(1858,1352,'berries'),(631,1754,'mushroom')]:
  place(x,y,field(food),263,270,.9,key=food)
 for x,y,state in [(856,2135,2),(2404,1769,1),(856,2726,0),(1854,2744,4)]:
  place(x,y,plot(state),166,154,1.04,key='plot' if state==4 else '')
 place(1536,2330,garden(),235,389,1.12,key='house')
 s+=g(stones(),1538,2366,1,-1)
 groups=[(292,896),(773,508),(2467,1057),(1482,1091),(963,1621),(2514,1860),(1033,2219),(2047,2264),(2177,2559),(355,2990),(1084,3244),(1411,3492),(1783,3343),(2402,3039),(248,3915),(1370,4041),(347,4495),(1232,4500),(1014,5130),(2810,4899),(1913,5078),(2822,4312)]
 for x,y in groups:
  for j in range(3):place(x+u(-94,94),y+u(-50,50),bush(R.randrange(9)),103,155,u(.53,1.04),surface=True)
  for j in range(2):place(x+j*105-61,y+55+j*11,bed(R.randrange(70)),85,56,u(.74,1.15),surface=True)
 for x,y in [(836,922),(1115,1308),(1842,1651),(1210,1881),(1765,1937),(2020,2404),(931,2869),(1548,3213),(1797,3154),(1136,3536),(380,3980),(1280,4702),(1912,4649),(2440,5122),(253,4800),(1904,824),(410,3293)]:
  for j in range(2):place(x+u(-60,59),y+u(-23,21),bed(R.randrange(70),pick([W,Y,Q]),4),65,53,u(.63,1.08),surface=True)
 lush(place)
 place(1062,2497,flowers(0),115,0,key='grass')
 place(1051,4189,flowers(0,'white'),109,0,key='fly')
 return s+''.join(v for y,v in sorted(objs)),masks
orchard=mapA

def flowers(a,kind='rose'):
 s=shade(117,19)
 for i,(x,y,c,k) in enumerate([(-92,1,W,1.12),(-49,-9,'f59378',1.47),(1,1,Y,1.07),(42,-8,W,1.36),(90,1,'f68d6f',1.15)]):
  s+=g(stem(c if kind=='rose' or i%2 else 'ffe7be',sin(a+i*.77)*3.9+(i-2)*4),x,y,k)
 return s+g(tuft(),-64,7,.69)+g(tuft(),61,6,.54)
def lantern():
 d='M-40 0 V-219 Q-40 -255 -6 -255 H38 Q69 -255 53 -232'
 return shade(61)+line(d,D,19)+line(d,H,9)+e(50,-223,8,12,None,I,5)+p('M11 -189 H90 L79 -103 H24Z','url(#gold)')+p('M-1 -188 L50 -216 L103 -188Z',J)+r(13,-111,77,16,7,J)+g(star(),51,-150,.82)+g(bed(1),-30,1,.64)
def swing(a=0,rider=''):
 s=shade(175,40)
 for x in [-157,157]:
  d=f'M{x-36} 0 l36 -264 35 260'
  s+=line(d,D,21)+line(d,H,11)
 s+=r(-184,-278,368,27,9,P)
 dy=7*sin(a)+4*sin(a)**2
 for x in [-72,72]:
  s+=line(f'M{x} -249 L{x} {n(-63+dy)}',I,6)+dot(x,-248,7,H,D)
 return s+g(p('M-72 -76 H72 L83 -57 L81 -43 H-83 V-57Z',H)+line('M-78 -57 H81',D)+g(rider,0,-57),0,dy)+g(bed(7),-148,3,.49)
def bridge():
 s=''
 for x in [-102,102]:s+=line(f'M{x} -245 V245',D,21)
 for i in range(13):
  s+=g(r(-113,-20,226,42,8,H if i%3 else 'e8bc7f',D,5)+line('M-75 -6 q30 6 75 0 M57 7 l32 -1','b6844d',4),0,(i-6)*39,1,sin(i)*.9)
 for x in [-119,119]:
  for y in [-222,0,222]:
   s+=g(r(-18,-64,36,83,10,P)+e(0,-61,19,10,'ffd890',D)+line('M-19 -43 Q0 -36 19 -43 M-19 -31 Q0 -24 19 -31',D,9)+line('M-19 -43 Q0 -36 19 -43 M-19 -31 Q0 -24 19 -31',H,4),x,y)
  for y in [-222,0]:
   d=f'M{x} {y-29} q{35 if x>0 else -35} 110 0 208'
   s+=line(d,D,11)+line(d,H,5)
 return s
def brook():
 s=line(river,'8eae60',361)+line(river,'668654',310)+line(river,'a58250',286)+line(river,'f1d38b',266)+line(river,'url(#wet)',242)
 s+=g(line(river,'ace1ce',117),o=.39)
 z=random.Random(119)
 for i in [14,56,121,161,215,267,321,382,426,479,509,577,628,671,745,807,876,918,984]:
  x,y=water[i]
  k=z.uniform(.64,1.09)
  s+=g([ripple(.87),line('M-58 0 q28 7 69 0 M32 -7 h29','e8ffe1',5),line('M-20 2 q12 5 43 0 M2 14 h35','f0fff1',5)][i%3],x,y,k*z.choice([-1,1]),0,k)
 for i in [34,136,237,316,408,557,635,773,843,959]:
  x,y=water[i]
  if abs(x-2083)<190:continue
  k=z.uniform(.74,1.22)
  s+=g(lily(),x-26,y,k*z.choice([-1,1]),z.uniform(-16,15),k)
  if i%2:s+=g(p('M0 0 L31 -3 C28 -29 -39 -20 -30 4 C-24 21 19 22 29 6Z','8cb751',J,3),x+34,y+19,.73,-17)
 for i,(x,y) in enumerate([(2340,231),(2575,677),(2595,1212),(2547,1600),(2522,2008),(2705,2402),(2738,2657),(2604,3118),(2601,3423),(2587,3861),(2294,3933),(1813,3900),(1481,4087),(1391,4476),(1289,4836),(1106,5099),(1909,4789),(1676,5146),(1853,4451),(2371,4378),(2788,4198)]):
  if i in (13,15,16,17) or dist(x,y,water)<193:continue
  if i%4!=1:s+=g(rock(),x,y,(.84+.18*(i%4))*(-1 if i%2 else 1),0,1.02+i%3*.17)
  if i%3==0:s+=g(rock(),x+45,y+12,.6)
  if i in (2,4,6,9,11,14,17):
   index=min(range(len(water)),key=lambda j:math.dist((x,y),water[j]))
   a,b=water[index]
   length=math.hypot(x-a,y-b)
   q=151/length
   rx,ry=a+q*(x-a),b+q*(y-b)
   if abs(rx-2083)>204:s+=g(rush(i),rx,ry,(-1 if i%3 else 1)*(.65+i%4*.13),-4+i%4*3,.7+i%5*.1)
  if i%4==0:s+=g(tuft(),x-36,y+6)
 s+=g(bridge(),2083,4117)
 return s

def crown(state,k=1):
 if state!=4:return g(sprout(.69*k),t=-7) if A else g(seedling(),k=1.06*k)
 if A:
  return sprout(k)+g(leaf('b5da60'),-1,-21,-1.3,-22,1.1)+g(leaf('76b666'),0,-21,1.35,23,1.02)+g(flower('fff1d5'),-6,-71,1.34)
 return g(seedling(),k=1.39)+g(leaf('7bb291'),0,-18,-1.32,-18,1.03)+g(leaf('a4c985'),0,-18,1.41,25,1.18)+g(flower('ffda87'),0,-77,1.14)+g(flower(W),-43,-53,.93)
def seedling():
 return line('M0 0 Q-6 -28 1 -55',I,10)+line('M0 0 Q-6 -28 1 -55',V,4)+g(leaf(),0,-26,-.96,0,.91)+g(leaf('98bc79'),0,-40,1.04,0,.88)
def crop(food,young=False):
 if food=='carrot':
  s=p('M-24 1 C-24 -30 21 -34 25 -1 Q10 -5 4 0 Q-4 -4 -24 1Z','f6903d',D,4) if not young else ''
  for j in [-1,0,1]:
   s+=g(p('M-3 0 V-18 Q-16 -22 -10 -32 Q-15 -50 -6 -47 Q-8 -64 1 -60 Q11 -59 8 -47 Q18 -43 10 -34 Q16 -26 3 -19 V0Z',['a7cb62','82b357','66a657'][j],I,3),0,-19 if not young else 0,.91 if not young else .56,j*31)
  return s
 if food=='berries':
  s=p('M-30 -1 Q-57 -5 -43 -30 Q-53 -58 -22 -58 Q-8 -83 12 -64 Q36 -70 36 -43 Q58 -25 39 -9 Q20 3 3 -7 Q-10 5 -30 -1Z',J,I,4)+g(leaf(),0,-38,-.8,-16,.68)+g(leaf('a3c864'),7,-23,.78,11,.62)+g(leaf(),-6,-16,-.83,-15,.7)
  if young:return g(s,k=.66)
  return s+''.join(dot(x,y,10,c,D,3)+dot(x-2,y-3,2.5,W) for x,y,c in [(-25,-34,Q),(0,-49,'f65d62'),(19,-16,'fa826c'),(-8,-22,C)])
 if food=='corn':
  s=line('M0 -1 Q-4 -56 3 -112',I,12)+line('M0 -1 Q-4 -56 3 -112','a7bb53',5)
  s+=p('M-3 -11 Q-10 -60 -48 -66 Q-41 -22 -3 -11Z M2 -24 Q26 -57 45 -53 Q33 -24 2 -19Z M2 -69 Q12 -106 36 -102 Q35 -82 2 -69Z',V,I,3.6)
  if young:return g(s,k=.62)
  return s+g(r(-12,-56,24,60,12,'ffcf48',D,4)+line('M0 -49 V-9 M-9 -40 H9 M-10 -29 H10','d18b42',3)+p('M0 6 Q-26 -1 -20 -34 Q-2 -28 0 6 M1 4 Q3 -24 20 -27 Q16 -2 1 4Z','98bd55',I,3),-6,-42,1,-24)+line('M3 -109 l-11 -14 M4 -110 l8 -12 M3 -115 v-17','ae7641',4)
 if young:return g(fruit('mushroom'),k=.54)
 return fruit('mushroom')+g(fruit('mushroom'),-27,5,.55)
def soil(w,seed):
 z=random.Random(seed);s=''
 for i in range(2):
  c=['8b553c','ac7047'][i]
  d=f'M-{w} 3'
  for j in range(16):
   d+=f' q{w/16:.2f} {z.randint(-12,-2) if j%4 else 4} {w/8:.2f} {z.randrange(-3,4)}'
  d+=f' Q{w+21} 23 {w-6} 27'
  for j in range(16):d+=f' q-{(w-6)/16:.2f} {z.randrange(2,11)} -{(w-6)/8:.2f} {z.randrange(-2,3)}'
  s+=g(p(d+'Z',c,None),0,11-i*15,1,0,.9)
 for j in range(31):
  x=z.uniform(-w+4,w-4);y=z.uniform(-11,21)
  s+=e(x,y,z.uniform(2,6),z.uniform(2,4),z.choice(['895136','d08b59','7d4d37']))
 return s
def field(food='',work='',phase=0,young=False,dirt=''):
 s=shade(252,66,y=-21)
 if A:
  s+=p('M-259 -28 L-210 -233 Q-209 -249 -190 -249 H192 Q205 -249 209 -233 L258 -26 Q265 1 234 4 Q-10 18 -240 3 Q-266 -1 -259 -28Z',P,D,6)
  s+=p('M-256 -29 L-206 -245 L204 -245 L256 -29 Q60 -15 -256 -29Z',H,D,5)+p('M-232 -47 L-191 -229 L191 -229 L232 -48 Q30 -37 -232 -47Z','a66344',D,5)
  for x in [-1,1]:
   for y in [-26,-241]:s+=g(r(-16,-21,32,41,7,H,D,4)+e(0,-15,16,8,W,D,3)+dot(0,-15,3,D),x*(249 if y==-26 else 204),y)
 else:s+=skiff()
 return s+harvestRows(food,work,phase,young,dirt)

from io import BytesIO
def raster(img):
 buf=BytesIO();img.save(buf,format='PNG')
 return f'<image width="{img.width}" height="{img.height}" href="data:image/png;base64,{b64(buf.getvalue())}"/>'
def terrain():
 if A:return [('Lawn &amp; flowers',1070,2461),('Path edge',613,2855),('Fork',1390,2683),('Bank &amp; reeds',2644,1280),('Brook stones',2572,3270),('Footbridge',2083,4094),('Orchard edge',451,1050),('Lily pond',1109,3904),('Pine grove',1529,3315)]
 return [('Dunes',884,3947),('Path edge',770,1345),('Fork',1518,2919),('Tide line',2250,4950),('Sea rocks',374,4860),('Gull pier',718,3517),('Tree line',716,240),('Rock pool',1200,4152),('Buckthorn',2375,1885)]
def chart():
 old=pieces
 # Build the field, crop, and terrain portion separately to keep lettering clear.
 s=r(0,0,2000,5600,0,paper,None)+header('Garden, plots and fields')
 for x,l in [(350,1),(1000,5),(1650,10)]:
  s+=g((e(0,-35,329,109,G) if A and l==10 else e(0,-26,308,96,G))+g(garden(l),k=(1.0 if l==10 else 1.08) if A else (.8 if l==1 else 1 if l==5 else 1.08))+text(0,119,'Garden   /   Level '+str(l),48),x,721)
 s+=text(74,955,'Planting plot',57,I,'start')+text(1926,951,'Locked plots and fields appear only on this sheet',37,J,'end')
 for i,(state,lab) in enumerate(zip([-1,0,1,2,4],['Locked','Empty','Filling   2 / 5','Growing','Ripe'])):
  s+=g(g(plot(state),k=.88)+text(0,93,lab,44),242+i*378,1235)
 s+=text(74,1459,'Food field',58,I,'start')
 choices=[('lock','Locked'),('','Empty'),('berries','Berries   /   young'),('berries','Berries   /   full'),('corn','Corn   /   young'),('corn','Corn   /   full'),('carrot','Carrots   /   young'),('carrot','Carrots   /   full'),('mushroom','Mushrooms   /   young'),('mushroom','Mushrooms   /   full'),('carrot','Tending carrots'),('berries','Tending berries')]
 for i,(food,lab) in enumerate(choices):
  s+=g(g(field(food,kid(0 if i==10 else 2,'farm_left') if i>9 else '',young='young' in lab),k=.846)+text(0,82,lab,42),281+479*(i%4),1782+401*(i//4))
 s+=text(74,2846,'Underfoot and at the edge',59,I,'start')
 im=Image.open(file('whole-map.png'))
 for i,(name,x,y) in enumerate(terrain()):
  a=980 if i==5 else 680;b=round(a*.628)
  cropIm=im.crop((x-a//2,y-b//2,x-a//2+a,y-b//2+b))
  x=68+i%3*633;y=2915+i//3*488
  s+=f'<clipPath id="clip{i}">'+r(x,y,596,374,27,W,None)+f'</clipPath><g clip-path="url(#clip{i})">'+g(raster(cropIm),x,y,596/a)+'</g>'+text(x+298,y+429,name,42)
 s+=text(74,4440,'Garden boundary',56,I,'start')
 samples=[(tree(2),'Orchard apple'),(fir(),'Fir'),(bush(1),'Rose bush'),(fence(3),'Pickets'),(reeds(),'Reeds')] if A else coastalSamples()
 for j,(obj,name) in enumerate(samples):
  s+=g(e(0,-10,168,52,G)+g(obj,k=.88)+text(0,103,name,39),239+383*j,4880)
 s+=text(84,5114,'Scenery ink   /   5–7 units outside, 3–4 inside. Kids keep their own black ink.',42,I,'start')
 for i,c in enumerate([I,D,J,V,G,Q,'efd29b' if A else 'eac294','78c5b5' if A else '70b6bd']):
  s+=r(80+i*234,5171,191,50,23,c,None)+text(175+i*234,5276,'#'+c.upper(),34)
 render({'pieces':svg(2000,5340,s,True)})
 show('pieces',1200)
pieces=chart


# Saltwind Green
def stonebed():
 s=p('M-168 -78 Q-167 -151 -8 -151 Q169 -148 170 -80 L161 -40 Q147 14 6 18 Q-132 19 -159 -31Z','8196a2',I,6)
 s+=e(0,-80,168,71,'c5d5ce',I,5)+e(0,-80,140,48,'85563e',D,5)+e(0,-74,132,40,'ac7751')
 s+=line('M-141 -79 l-25 -3 M139 -81 l28 -4 M-98 -116 l-16 -15 M-4 -128 l-2 -21 M94 -116 l22 -14 M-124 -59 L-146 -46 l7 34 M-64 -37 l-16 19 4 28 M8 -33 L3 -9 v26 M77 -40 l14 21 -4 26 M122 -56 L145 -44 l-7 31',I,4)
 return s+line('M-53 -21 l28 4 M34 -20 l17 -3 M124 -111 l11 7 M-58 -135 l20 -3',foam,5)
def skiff():
 s=p('M-267 -156 Q-226 -255 -137 -255 H130 Q241 -253 267 -153 L241 -49 Q221 19 21 14 Q-197 21 -238 -45Z',blue,I,6)
 s+=p('M-268 -149 Q-234 -257 -141 -254 H139 Q232 -254 268 -149 Q233 -19 137 -24 H-136 Q-226 -17 -268 -149Z',foam,I,6)
 s+=p('M-245 -148 Q-213 -239 -135 -233 H125 Q211 -240 245 -147 Q221 -42 133 -46 H-123 Q-222 -44 -245 -148Z','a56545',I,5)
 for x in [-1,1]:
  s+=g(p('M210 -172 L266 -146 L213 -117Z',H,I,4)+dot(229,-146,6,I)+line('M170 -8 Q203 -15 220 -38',foam,6),k=x,h=1)
 return s
def grassClump(a=0):
 s=shade(51,14)
 for i,(x,y,q,h,c) in enumerate([(-17,-7,-50,-60,'88b780'),(-10,-1,-15,-89,'aed089'),(8,-6,48,-74,'70ad93'),(14,1,57,-38,'aac98c'),(6,4,15,-66,'99c56d'),(-19,3,-53,-31,'b9d685')]):
  tip=round(q+5*sin(a+.88*i),2)
  s+=g(p(f'M-6 -3 Q-4 {round(h*.74)} {tip-x} {h} Q14 {round(h*.58)} 6 -4 Q0 6 -6 -3Z',c,J,3.3),x,y)
 return s
def dune(a=0):
 return g(grassClump(a-.61),-85,1,.71)+g(grassClump(a+1),77,-15,.83)+g(grassClump(a),0,4,1.16)
if not A:
 def bush(seed=0):
  s=shade(109,23)
  if seed%2:
   d='M-106 -27 C-126 -62 -88 -80 -73 -72 C-66 -108 -28 -116 0 -89 C25 -115 71 -105 74 -76 C110 -82 125 -35 104 -20 C83 -1 49 -11 32 -6 Q-2 5 -33 -5 Q-87 9 -106 -27Z'
   top='M-101 -42 Q-108 -71 -68 -63 Q-56 -112 -2 -79 Q43 -112 68 -65 Q103 -75 106 -39 Q69 -56 26 -36 Q-5 -24 -22 -39 Q-50 -60 -101 -42Z'
   dots=[(-70,-33),(-39,-64),(-11,-29),(38,-71),(73,-39)]
  else:
   d='M-103 -34 Q-119 -78 -71 -78 Q-75 -120 -34 -108 Q-4 -145 23 -112 Q65 -134 65 -84 Q112 -99 96 -57 Q123 -16 69 -9 Q27 6 -7 -4 Q-89 11 -103 -34Z'
   top='M-95 -56 Q-99 -75 -61 -72 Q-67 -105 -34 -99 Q-3 -133 18 -104 Q59 -122 57 -74 Q99 -89 88 -53 Q49 -65 25 -43 Q3 -24 -28 -47 Q-48 -65 -95 -56Z'
   dots=[(-63,-30),(24,-65),(67,-30),(-23,-83),(4,-29)]
  s+=p(d,['487e75','518379','56876e'][seed%3],I,5)+p(top,['72af91','85b782','76ae99'][seed%3],None)
  z=random.Random(seed)
  for j,(x,y) in enumerate(z.sample(dots,3+seed%2)):
   s+=g(g(leaf('b5cf8d'),k=-.46,h=.41)+g(leaf('b5cf8d'),k=.41,h=.43),x,y,1,z.uniform(-32,24))
   if (j+seed)%4:s+=dot(x,y,8,'ffac51',I,3)+dot(x+11,y+6,7,Y,I,3)
  return s
 def fir():
  s=shade(107,31)+p('M-39 -2 Q-4 -35 -31 -126 L-82 -184 L-76 -211 L-18 -163 Q-10 -239 19 -276 L54 -269 Q13 -212 18 -128 L82 -156 L84 -139 L23 -89 Q17 -26 39 -4 Q19 6 -1 -3 Q-19 6 -39 -2Z','b88560',I,6)+line('M-4 -36 L-8 -87 M5 -134 Q-2 -178 11 -201',D,5)
  for x,y,k,c in [(54,-114,.91,'4a827b'),(-51,-155,.8,'518f80'),(0,-220,.79,'629f86'),(58,-265,.97,'77af88')]:
   s+=g(p('M-104 -14 Q-134 -40 -99 -61 Q-98 -97 -57 -92 Q-24 -142 25 -109 Q68 -121 76 -81 Q116 -85 126 -51 Q173 -18 130 -9 Q100 -1 65 -12 Q41 4 18 -7 Q-24 14 -48 -8 Q-91 3 -104 -14Z',c,I,6)+line('M-78 -54 l12 9 8 -10 M-28 -85 l8 6 9 -10 M33 -50 l14 10 10 -11 M89 -37 l10 6', 'accf98',6),x,y,k)
  return s+g(grassClump(),23,6,.48)
 def fence(count=3):
  s=shade(count*57,17)
  for i in range(count*2):
   s+=g(p('M-18 0 L-20 -99 L18 -107 L19 -3Z',['95b0b2','d1d9c5','bfd0c9'][i%3],I,4),i*54-count*54+27,0,1+sin(i)*.13,cos(i)*3)
  w=count*54
  for y in [-32,-68]:
   s+=r(-w,y,2*w,15,6,H,I,4)
   for i in range(count*2):s+=dot(i*54-w+27,y+8,3,I)
  return s
def coastalSamples():
 return [(fir(),'Shore pine'),(bush(2),'Sea buckthorn'),(fence(3),'Dune fence'),(dune(),'Marram grass'),(g(rock(),-37,0,1.2)+g(rock(),37,7,.68)+g(shell(),88,12,.53),'Shore stones')]


def oceanArt():
 s=line(coast,'e5c593',154)+line(coast,'dab584',84)+p(coast+' L3300 5700 H-220Z','url(#wet)',None)+line(coast,'c4e3cb',21)+line(coast,'fffbe1',9)
 for i,(x,y) in enumerate([(71,1548),(108,1936),(139,2270),(69,2350),(67,2827),(186,3193),(682,3302),(134,3501),(645,3788),(407,3967),(142,4180),(322,4305),(128,4486),(343,4623),(412,4831),(214,4967),(144,5291),(535,5148),(778,5276),(928,4936),(1101,5133),(1645,5215),(1871,4992),(2180,5274),(2376,5139),(2599,5288),(2858,5054),(2964,5268)]):
  s+=g([ripple(),line('M-76 3 Q-20 20 13 0 Q42 9 68 0 M-13 27 h46','c6ede3',6),line('M-52 0 Q-25 10 6 1 M23 -6 h20 M23 14 h40','e2fae3',6)][i%3],x,y,(-1 if i%2 else 1)*(.61+i%4*.11),0,.75)
 for i,(x,y,k) in enumerate([(64,1789,.78),(90,3082,.82),(218,3676,1.06),(201,4014,.69),(172,4746,1.27),(640,4920,.92),(1402,5222,1.11),(2044,5088,.78),(2752,5189,1.13)]):
  v=1 if i%2==0 else -1
  art=g(rock(),0,0,1+.17*(i%3),0,.94+i%2*.39)
  if i%3:art+=g(rock(),58,13,.58)
  if i%3==1:art+=g(rock(),-54,19,.39)
  art+=line('M-27 9 q16 8 42 3 M29 32 h31','dafff1',5)
  s+=g(art,x,y,v*k,0,k)
 return s
def jetty():
 wet=r(-317,44,607,96,18,'376874',I,5)+g(shade(326,38),0,141)
 s=f'<clipPath id="tidal"><path transform="translate(-720 -3517)" d="{coast} L3300 5700 H-220Z"/></clipPath><g clip-path="url(#tidal)">{wet}</g>'
 deck=''
 for j in range(15):
  deck+=g(r(-23,-115,48,230,9,'ce9263' if j%3==0 else 'e2ac74',D,4)+line('M-8 -67 l3 89 M9 37 v45','ac7456',4)+dot(0,-93,4,D)+dot(0,93,4,D),-307+j*44,0,1,u(-1,1))
 for j in [-1,1]:
  if j==1:s+=deck
  for i in range(4):
   deep=j==1 and i<3
   post=r(-19,-66,38,149 if deep else 78,8,P)+e(0,-64,19,11,H,D,5)+line('M-17 -47 H17 M-16 -36 H17',foam,5)
   if deep:post+=line('M-16 62 h32',D,5)+line('M-22 76 C-91 86 -17 100 32 88 Q56 83 23 77','d2f8ed',5)
   s+=g(post,-307+i*205,j*104)
 return s+overlay('gull',g(gull(),-307,-166,.95))
def seabird(a):
 return g(gull(-19+20*cos(a*2)),k=.95)
def meadow():
 s=r(0,0,3072,5376,0,'url(#lawn)',None)
 terraces=[
 ('M-200 1058 C449 1108 277 1543 777 1649 C1295 1756 1488 1133 2116 1477 C2404 1626 2211 2070 3244 2102','a5c596','V-55 H-200Z'),
 ('M-200 723 C591 923 557 1465 1081 1264 C1650 1078 1537 411 2417 951 C2843 1277 2688 1642 3310 1622','90bd93','V-55 H-245Z'),
 ('M-210 1916 C525 2061 491 1775 1131 1743 C1562 1703 2087 1781 2203 2220 C2270 2496 1884 2396 1648 2507 C1377 2634 1136 2511 1044 2783 C943 3080 722 3112 480 3041 C110 2991 630 2582 -210 2474','afc98f','Z'),
 ('M3289 2452 C2766 2385 2775 2617 2513 2582 C2315 2556 2217 2773 2351 2956 C2484 3135 2226 3252 1956 3233 C1499 3200 1312 3502 1447 3646 C1595 3800 1994 3582 2226 3761 C2458 3940 2093 4137 2350 4321 C2536 4454 2834 4273 3240 4671','9abe92','Z')]
 z=random.Random(732)
 for d,c,end in terraces:
  s+=p(d+end,c,None)
  pts=list(chain(d))
  distance=0
  for j,((a,b),(x,y)) in enumerate(zip(pts,pts[1:])):
   distance-=math.hypot(x-a,y-b)
   if distance>0:continue
   distance=z.uniform(28,146)
   angle=math.degrees(math.atan2(y-b,x-a))
   s+=g(e(0,0,26,11,c),x,y,z.uniform(.47,1.44),angle,z.uniform(.48,1.35))
   if z.random()<.47:s+=g(tuft(c).replace('#'+J,'#809f77'),x,y,z.uniform(.29,.58),z.uniform(-23,23),o=.67)
 for j in range(149):s+=g(pool(u(60,350),u(30,152),pick(['fffadc','cda872','ffed99'])),u(0,3080),u(0,5376),1,u(-33,33),o=.12)
 return s+grass()
def threshold():
 return g(p('M-57 -15 Q-18 -34 41 -21 Q77 -4 41 18 Q-6 30 -54 16 Q-75 2 -57 -15Z','f1d59f','bd966c',4),-4,0,1,-7)+g(p('M-42 -15 Q-19 -26 30 -15 Q52 -8 43 8 Q7 28 -41 12 Q-54 6 -42 -15Z','ebce9b','bd966c',4),-34,55,1,9)+g(e(0,0,21,12,'f0d8a7','c69c72',3),43,46,.92,-12)
def shore():
 paths=[('M1536 2293 C1442 2484 1626 2765 1518 3000 C1411 3241 1278 3424 988 3525',172),
 ('M1518 3000 C1350 2910 955 3011 830 2670 C736 2416 948 2250 792 1997 C600 1686 624 1491 701 1157 C794 750 1070 884 1395 821 C1756 751 2057 855 2265 635',143),
 ('M1547 2810 C1733 2935 2153 2881 2194 2511 C2228 2200 1992 2133 2097 1819 C2150 1660 2389 1661 2540 1598',132),
 ('M1051 3502 C1215 3783 1460 3713 1534 3977 C1657 4415 1236 4444 1673 4623',127),
 ('M1479 3858 C1722 3978 1917 3805 2109 3802 C2310 3799 2344 3874 2594 3764',116)]
 ways=[(list(chain(d)),w) for d,w in paths];bank=list(chain(coast))
 s='<g id="land">'+meadow()+'</g>'+road(paths)+oceanArt()+g(jetty(),720,3517)+g(threshold(),1532,2355)
 obj=[];m=[]
 def put(x,y,art,a,b,k=1,key='',wild=False):
  test=min(dist(x,y,route)-w/2-a*k for route,w in ways)
  if wild and (test<6 or dist(x,y,bank)<a*k+27):return
  if test<-16:print('edge',x,y,round(test))
  frame=g(art,x,y,k)
  obj.append((y,overlay(key,frame) if key else frame))
  if b:m.append((x,y,a*k,b*k))
 lib=beachToys()+shoreSet()
 def use(i,x,y,k=1,key=''):
  a,b=[(174,91),(172,90),(89,89),(167,170),(208,195),(151,94),(84,54),(168,98),(89,65),(46,45),(103,109),(94,107),(153,130),(146,48),(75,69),(50,44)][i]
  art=lib[i][2]
  if x in (420,2611,2573,2061,2121):art=g(art,k=-1,h=1)
  if x in (420,691,2061):art=art.replace(red,'537b99').replace('8abac0','f0b657');k*=.87
  if x in (2709,2611):art=art.replace(red,'eeaa4f').replace('8abac0','89bb98');k*=.94 if x==2709 else 1.04
  if x==2573:art=art.replace(blue,red);k*=.9
  if x==2121:k*=.86
  put(x,y,art,a,b,k,key)
 def trees(x,y,k):
  art=fir().replace(g(grassClump(),23,6,.48),g(grassClump(x+y),20,6,.39+.04*(int(y)%5),-8+int(y)%23))
  if int(x+y)%2:art=art.replace('77af88','90b98b').replace('4a827b','477876').replace('629f86','70a687')
  put(x,y,g(art,k=(.83+.08*(int(y)%4))*(-1 if int(y)%5 in (0,2) else 1),h=1),74,93,k)
 def clump(x,y,k):
  for j in range(2):
   dx=x+u(-67,57)*k;dy=y+u(-18,16)
   put(dx,dy,g(grassClump(x*.13+j),k=(-1 if j else 1),h=.73+.19*(x%4)),57,0,u(.57,1.09)*k,wild=True)
  put(x+37,y+17,bed(x,pick([W,'ffcb81','eda387']),4),75,0,k*.81,wild=True)
 for x in range(-123,3400,223):trees(x,220+u(-66,64),u(.91,1.27))
 for y in range(289,4815,246):
  trees(u(2980,3123),y,u(.92,1.28))
  if y<927:trees(u(3,115),y,u(.88,1.3))
 for x,y,k in [(403,635,1.21),(599,714,.85),(358,990,.9),(393,1708,.88),(1359,1224,.73),(1548,1198,.84),(2824,1164,1.09),(2618,2170,.83),(2810,2156,.74),(2636,3363,.89),(2795,3388,.88),(2963,4656,1.05),(2733,4593,.87)]:trees(x,y,k)
 for x,y,c in [(1195,628,'berries'),(1870,598,'carrot'),(1154,1587,'corn'),(1779,1542,'mushroom')]:put(x,y,field(c),260,250,.93,key=c)
 for x,y,v in [(518,2563,2),(1183,2716,4),(2625,2339,1),(2650,2940,0)]:put(x,y,plot(v),166,154,1.02,key='plot' if v==4 else '')
 for x,y in [(1521,345),(1293,1273),(2709,3511)]:put(x,y,fence(4),216,95)
 for i,x,y in [(10,2008,1233),(10,420,1286),(0,1053,1146),(11,486,2176),(2,1858,2727),(5,570,2958),(1,2597,3731),(15,1008,3309),(4,1257,4193),(8,2527,4717),(3,1848,4475),(6,1813,4246),(12,879,4502),(14,1156,4577),(7,978,4806),(13,1647,4860),(13,2121,4825),(10,2709,2679),(6,2611,4080),(8,2573,1589),(14,2158,3145),(6,691,4259)]:
  use(i,x,y,key='pond' if i==4 else '')
 use(9,1917,2388,key='sock')
 put(1536,2295,garden(),179,164,1.1,key='house')
 for x,y,w in [(1180,2251,251),(2639,764,336),(1741,3508,406),(2645,1842,275)]:
  put(x,y,pennants(w),w*.48,37)
 for j,(x,y) in enumerate([(520,795),(2640,1088),(427,1864),(2791,1362),(2470,1993),(2356,1856),(1071,2371),(1786,2017),(2980,2955),(2699,3445),(1450,3654),(2833,4629),(796,423),(1586,1202),(2779,398),(897,1805),(2074,1712),(2951,2592),(2981,2825),(2883,3845),(2476,4401),(2357,451),(1886,3637),(1115,1916),(2215,4221)]):
  k=.77+.09*(j*3%5)
  flip=(-1 if j%3 else 1)
  put(x,y,g(bush(j+1),k=flip,h=1),105,103,k,wild=True)
  if j%4 in (0,1):put(x+flip*114,y+26+j%5*7,bush(j+6),103,94,.51+.08*(j%4),wild=True)
  clump(x-36,y+65,1.03)
 for x,y in [(796,572),(317,1647),(626,2034),(1016,1729),(1479,1662),(1896,1675),(2712,1210),(1108,2497),(1762,2429),(481,2329),(551,2742),(2020,2842),(1226,2981),(1771,3307),(2879,3707),(2618,4609),(1210,4803),(2456,4860),(1125,3873),(1191,3717),(342,3029),(1919,3651),(2058,4148),(629,4387),(2355,4316),(852,3117),(983,2205)]:clump(x,y,u(.78,1.21))
 for x,y,k in [(1124,2039,.78),(1868,2052,.8),(2194,3584,1),(2354,3484,.76),(2370,1094,.93),(2183,1147,.58),(2651,527,.83),(1003,327,.68)]:
  trees(x,y,k)
 for x,y,k in [(955,2239,.68),(1948,2323,.66),(953,2654,.58),(1572,3632,.78),(2271,3638,.68),(2025,3614,.73),(2296,1147,.77),(2242,1259,.54),(774,225,.81),(2871,680,.79),(2477,2619,.7),(1271,2017,.61),(861,1235,.51),(2224,298,.76),(2498,395,.82)]:
  put(x,y,g(bush(x%52),k=-1 if y%2 else 1,h=1),95,97,k,wild=True)
  put(x-24,y+31,bed(x%17,['ffcf79','fff1d5','fa9a81'][y%3],4),74,0,k,wild=True)
 put(884,3947,dune(),126,0,key='grass')
 for i,(x,y) in enumerate([(537,1672),(304,1764),(400,2698),(292,3027),(636,3152),(873,3250),(728,4672),(647,4512),(1303,4871),(1869,4897),(2632,4859),(2765,4210),(2486,3159)]):
  put(x,y,g(rock(),k=-1 if i%2 else 1,h=.88+i%3*.17),55,52,.81+i%4*.15,wild=True)
  if i%3:put(x+53,y+13,rock(),45,44,.43+i%4*.07,wild=True)
 for x,y,k in [(635,3104,.68),(2360,4793,.65)]:put(x,y,shell(),38,0,k)
 return s+''.join(sh for y,sh in sorted(obj)),m
def beachScenes():
 return [('grass',884,3947,350,81),('gull',413,3351,352,8),('sock',1917,2388,432,137),('pond',1257,4193,490,110),('house',1536,2295,936,192),('plot',1183,2716,542,110),('berries',1195,628,574,123),('house',1536,2295,790,227)]

