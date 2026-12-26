# Combine wandering footprints before inking the scalloped edges in SVG.
def road(paths):
 global worn
 z=random.Random(782); area=np.zeros((1344,768),dtype=np.float32)
 def press(x,y,w,strength=1,aspect=1):
  i,j=x/4,y/4;rad=w/4
  m=math.ceil(rad+6)
  a,b,c,d=int(i)-m,int(i)+m,int(j)-m,int(j)+m
  v,u=np.ogrid[c:d,a:b]
  np.maximum(area[c:d,a:b],strength*np.clip(.5+(rad-np.hypot(u-i,(v-j)/aspect))/8,0,1),out=area[c:d,a:b])
 for j,(d,w) in enumerate(paths):
  pts=list(chain(d))
  reach=np.cumsum([0]+[math.dist(a,b) for a,b in zip(pts,pts[1:])])
  for i,(x,y) in enumerate(pts):
   t=reach[i];left=reach[-1]-t
   r=w*.5*(.92+.105*sin(t*.013+j*7)+.085*sin(t*.0063+j)+.048*cos(t*.031))
   k=min(1,left/265) if j in ([0,1,2,3] if A else [1,2,3,4,5]) else 1
   if i%2==0:press(x,y,r*(.26+.74*k),k**1.45)
 for x,y,w,h in ([(1444,2590,129,.86),(862,3387,101,.86),(775,3765,97,.87),(2111,3431,93,.87),(1398,1541,89,.71),(1108,855,90,.73)] if A else [(1518,2586,152,.8),(1520,3002,131,.8),(1112,3502,130,.88),(2190,2413,101,.78),(697,1156,92,.86)]):
  press(x,y,w,1,h)
 rng=np.random.default_rng(220)
 area=gaussian_filter(area,2.3)
 valid=area>.008
 for sig,power in [(5,.058),(1.6,.034),(16,.073)]:
  noise=gaussian_filter(rng.normal(size=area.shape),sig)
  area+=power*np.clip(noise/noise.std(),-2,2)
 area[~valid]=0
 worn=area
 color='efd29b' if A else 'eac294'
 def paint(data):
  s='<g fill-rule="evenodd">'
  for lev,alpha in [(.16,.18),(.245,.26),(.34,.4),(.42,.67),(.51,.92)]:
   s+=g(p(outline(area,lev) if data is area else rejoin(data,area,lev),color,None),o=alpha)
  return s+'</g>'
 s=walks(area,paint)
 # Work along the actual margins after all of the joins have been rounded.
 for pts in find_contours(gaussian_filter(area,1.6),.44):
  if len(pts)<42:continue
  i=5
  while i<len(pts)-6:
   y,x=pts[i]*4;dy,dx=pts[i+4]-pts[i-4]
   start=len(s)
   t=math.degrees(math.atan2(dy,dx));scale=z.uniform(.52,1.4)
   lawn=not A and (y<1310 or (x<1010 and 2000<y<2860) or 1350<x<1680 and 2200<y<2460)
   c=z.choice(['a7c671','b4d27b','adca75'] if A else ['a1c793','b0c78b','a0bd88'] if lawn else ['f2d8a4','f5dda8','f5d3a0'])
   if z.random()<.62:
    s+=g(p('M-34 2 Q-20 -8 -9 -5 Q6 -14 21 -5 Q35 -5 40 2 Q18 9 7 7 Q-20 10 -34 2Z',c,None),x,y,scale,t+z.uniform(-12,12),o=z.uniform(.43,.8))
    if (A or lawn) and z.random()<.51:s+=g(tuft(z.choice(['b0cb67','95bd65','a8c769']) if A else '81ae86'),x,y,z.uniform(.29,.55),z.uniform(-18,16),o=.86)
   else:
    s+=g(e(1,0,11,6,'c79765')+e(18,-6,5,3,'b38c5b')+e(29,0,3,2,'996a43')+e(-14,7,4,3,'fff0c4'),x,y,scale,z.uniform(-28,25),o=.54)
   if newMargin(x,y):s=s[:start]
   i+=z.randrange(9,41)
 for j,(d,w) in enumerate(paths):
  pts=list(chain(d))
  for x,y in pts[::17]:
   if area[round(y/4),round(x/4)]<.58 or z.random()>.6:continue
   art=e(2,0,9,4,'b58550')+e(19,-4,4,3,'ac7648')+e(-11,6,5,3,'fff1b0')
   mark=g(art,x+z.uniform(-32,32),y+z.uniform(-31,31),z.uniform(.54,1.14),z.uniform(-23,23)+(180 if not A and int(x)%2 else 0),o=.49)
   if not newMargin(x,y):s+=mark
 if not A:
  for i,(x,y,k) in enumerate([(2174,725,.68),(2205,692,.53),(2243,688,.34),(2393,1641,.71),(2427,1634,.51),(2447,1595,.38),(2471,3810,.52),(2496,3791,.41),(1548,4575,.5),(1577,4580,.34)]):
   if i<3:continue
   s+=g(p('M-31 -4 Q-21 -23 3 -15 Q28 -14 34 2 Q13 21 -18 11 Q-37 9 -31 -4Z','e4bf8e',None)+e(9,-2,7,4,'ce996e'),x,y,k,-26 if i%2 else 13,.81*k,o=.78)
  for x,y,k in [(2093,683,.41),(2151,741,.53),(2170,699,.4),(2394,1596,.45),(2407,1599,.35),(2367,1691,.44),(2436,3843,.39)]:
   if x<2300:continue
   s+=g(tuft('9abd78'),x,y,k,(x%27)-14)
 return s


def swing(a=0,rider=''):
 theta=.405*sin(a)
 depth=190*sin(theta)
 scale=1+depth/870
 y=-248+190*cos(theta)+.39*depth
 x=depth*.15
 s=shade(172,34,y=5)+g(shade(78,15),x,depth*.41,scale)
 for side in (-157,157):
  d=f'M{side-36} 0 l36 -264 35 260'
  s+=line(d,D,21)+line(d,H,11)
 s+=r(-184,-278,368,27,9,P)
 for q in [-69,69]:
  s+=line(f'M{q} -249 L{n(q*scale+x)} {n(y-9*scale)}',I,6)+dot(q,-248,7,H,D)
 return s+g(p('M-72 -76 H72 L83 -57 L81 -43 H-83 V-57Z',H)+line('M-78 -57 H81',D)+g(rider,0,-57),x,y+57*scale,scale)+g(bed(7),-206,-2,.39)
def soil(w,seed):
 z=random.Random(seed)
 s=p('M-178 3 Q-181 -12 -156 -15 Q-130 -24 -107 -16 Q-90 -21 -65 -18 Q-32 -25 -12 -17 Q11 -24 36 -17 Q57 -24 85 -17 Q102 -20 135 -16 Q179 -18 180 5 Q181 23 143 23 Q126 30 102 25 Q61 31 42 25 Q7 30 -22 26 Q-56 31 -96 26 Q-121 29 -142 24 Q-177 25 -178 3Z','b46f4a','845137',3.5)
 s+=p('M-172 2 Q-161 -17 -135 -13 Q-120 -20 -102 -12 Q-77 -16 -64 -14 Q-32 -21 -12 -13 Q10 -18 34 -12 Q56 -19 89 -13 Q120 -14 135 -11 Q161 -14 174 2 Q161 14 128 9 Q97 20 72 9 Q53 16 17 13 Q-1 18 -22 10 Q-53 17 -83 11 Q-124 14 -135 9 Q-166 12 -172 2Z','d99460',None)
 for j in range(28):
  s+=e(z.uniform(-159,159),z.uniform(-8,18),z.uniform(2,6),z.uniform(1.5,4),z.choice(['ad693e','f1b87b','a66640']))
 return g(s,k=w/180,h=1)
smallCrop=crop
def crop(food,young=False):
 if young:return g(smallCrop(food,True),k=1.16)
 if food=='carrot':
  return g(smallCrop(food),k=1.38,h=1.14).replace('f6903d','ff812d')+line('M-20 -10 q5 -5 13 -6','ffc577',4)
 if food=='corn':
  s=p('M-2 0 Q-2 -36 -49 -54 Q-36 -5 -2 0Z M2 -2 Q38 -7 49 -57 Q16 -44 2 -2Z','89af47',I,4)
  s+=g(line('M0 -67 V-108 M-1 -99 l-15 -12 M1 -97 l15 -14','956333',4)+line('M0 -22 V0',I,12)+line('M0 -22 V0',V,5)+g(fruit('corn').replace('ffd767','ffdb52'),0,-9,.95),0,0,1,-7)
  return s
 if food=='berries':
  s=smallCrop(food,True)
  return g(s,k=1.72)+g(leaf('96c254'),5,-32,.81,12)+g(leaf('b7d465'),-10,-27,-.91,3,.81)+''.join(dot(x,y,14,c,D,3.5)+dot(x-4,y-5,4,W) for x,y,c in [(-31,-36,'ff8570'),(-9,-48,'ef5350'),(22,-31,'f65b58'),(-7,-20,'df4846')])
 return g(smallCrop(food),k=1.3).replace('bd655b','e76548')
def harvestRows(food,work,phase,young,dirt):
 s=''
 for row,y in enumerate([-189,-91]):
  s+=g(soil(([176,199] if A else [165,171])[row],33+row+int(A)*7),0,y,(-1 if row else 1),0,1)
  if food and food!='lock':
   front=[-130,127] if A else [-114,116]
   if not work and not young:front.insert(1,-2 if A else 0)
   for j,x in enumerate(front if row else [-113,0,111]):
    k=(.96 if not row else 1.05)*(.82 if row and food=='corn' else 1)
    if j==1 and (not row or len(front)==3):k*=.92
    sway=(9*sin(phase*2+j)*max(0,(1 if j else -1)*sin(phase))) if row and work else 0
    level=y-10 if work and not row and j==1 else y
    if work and row and not A:x+=9 if j else -9
    s+=e(x,level+5,38,8,'915133')+g(crop(food,young),x,level+3,k,(-4+(min(1,j) if row else j)*4)+sway)
 if food=='lock':s+=g(lock(),0,-132)
 if work:s+=g(shade(59,11)+dirt+work,0,-60)
 return s


def rush(i):
 s=''
 for j in range(1+i%3):
  x=(-1+j)*17
  s+=g(line('M0 0 Q-8 -51 0 -104',J,5)+r(-7,-127,15,51,8,'985a38',D,4),x,0,1-.16*((j+i)%3),14*(j-1)+3)
 return s+g(tuft('95bd61'),-7,2,1.09)+g(tuft('78a459'),21,0,.8)
def grasses(seed):
 z=random.Random(seed);s=shade(64,11)
 for x in [-45,-21,8,28,47]:
  s+=g(tuft(z.choice(['a6c951','90b64b','93bb63'])),x,z.randint(-4,6),z.uniform(.52,1),z.uniform(-14,15),z.uniform(.81,1.7))
 return s
def clover(seed):
 z=random.Random(seed);s=''
 for i in range(9):
  x,y=z.randint(-60,59),z.randint(-16,13)
  if i%4==0:s+=g(flower('fff4d2'),x,y,z.uniform(.34,.58),z.uniform(-30,30))
  else:s+=g(''.join(g(e(0,-6,6,8,'8fba55','78a34c',1.5),t=j*120) for j in range(3)),x,y,z.uniform(.55,1),z.randint(1,112))
 return s
def lush(place):
 for x,y,k in [(350,5420,.87),(539,5520,1.02),(675,5460,.83)]:
  place(x,y,g(fir().replace('8cb967',{350:'78af63',539:'98be6b',675:'7caa5e'}[x]),k=-1 if x==539 else .91,h=1),144,379,k)
 z=random.Random(913)
 def plant(x,y,art,k,w,b=0,flip=1):
  if dist(x,y,water)<182+w*k:return
  if worn[round(y/4),round(x/4)]>.26:return
  place(x,y,g(art,k=flip,h=1),w,b,k)
 for i,(x,y,k) in enumerate([(523,720,.79),(979,548,.91),(1175,555,.68),(327,1194,.79),(1090,1496,.79),(1622,1088,.63),(2177,497,.6),(2450,1082,.95),(1698,1866,.76),(1946,1960,.8),(1307,2189,.78),(1775,2160,.81),(1035,2253,.73),(1060,2411,.47),(2117,2572,.83),(261,2411,.86),(365,2846,.68),(367,3392,.85),(1509,3447,.67),(1739,3450,.78),(1835,3312,.79),(322,3804,.59),(275,4338,.79),(1223,4485,.74),(501,4654,.55),(1923,4835,.78),(2600,4826,.93),(2586,4351,.87),(2383,3808,.69),(1654,3987,.8),(1742,3765,.61),(2353,3098,.66)]):
  if i==6:continue
  k*=z.uniform(.91,1.04)
  plant(x,y,bush(i+1),k,105,111,(-1)**i)
  for j in range(2):
   plant(x+(j*110-42)*k,y+25+j*17,bed(i+j*11,None,5),k*z.uniform(.82,1.16),81)
 for i,(x,y,k) in enumerate([(606,1514,.64),(753,1520,.71),(1035,2107,.82),(1228,2104,.73),(1846,2168,.73),(2031,2158,.94),(358,3142,.75),(528,3154,.81),(1194,3485,.9),(1398,3497,.83),(1612,3486,1),(1727,3475,.61),(955,4412,.87),(1106,4402,.9),(756,5175,1),(633,4920,.5),(1945,4941,.69),(308,3559,.6),(2512,2540,.92)]):
  plant(x,y,grasses(i),k,63)
 for i,(x,y,k) in enumerate([(1214,2342,.81),(1305,2346,.74),(1734,2340,.78),(1799,2358,.81),(1988,2372,.96),(2039,2449,.73),(1958,2414,.65),(1238,3534,1.08),(1347,3556,.87),(1499,3521,.84),(1734,3524,.96),(1596,3219,.79),(1094,3300,.87),(471,3886,.72),(338,4224,.79),(447,4187,.65),(596,4654,.62),(975,4450,.64),(1140,4722,.71),(1814,4916,.92),(2021,5026,.84),(2478,4914,.94),(2734,4500,1.1),(1630,3813,.76),(2299,3769,.71),(1577,1748,.93),(1524,1828,.73),(2292,1906,.75),(1654,646,.63),(772,1308,.68),(1191,1301,.72),(783,888,.78),(2001,1097,.7),(964,1727,.81),(1000,1796,.65),(673,2803,.62),(1045,2860,.77),(2397,2850,.82),(358,2014,.98),(399,1937,.71)]):
  plant(x,y,bed(i+3,None,5),k,76)
 for i,(x,y) in enumerate([(702,667),(1152,621),(1415,630),(416,973),(1124,1135),(545,1289),(1253,1211),(2068,1096),(1743,1631),(2171,1884),(902,2574),(715,2559),(1184,2743),(1233,3078),(1796,2546),(1676,2790),(1910,2920),(333,2948),(543,3250),(655,3523),(304,3788),(450,3863),(556,4224),(1197,4293),(891,4711),(680,5018),(1333,4750),(1959,4606),(2351,4671),(2465,4518),(1891,3963),(1886,3680),(2256,3586),(1548,3561),(1792,3091),(1043,3433),(2312,2965),(2110,2469),(1122,2367),(1952,2439),(1089,1875)]):
  plant(x,y,clover(i),z.uniform(.71,1.22),56)

