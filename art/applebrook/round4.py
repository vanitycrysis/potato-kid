# Only replace the four stretches of path called out in the review.
# All other contours and margin marks retain their round-three positions.
windows=([(1972,4308,2416,5032),(740,580,1280,1056),(1144,1140,1632,1824)] if A else [(1460,504,2372,944)])
def newMargin(x,y):
 return any(l+38<x<r-38 and t+38<y<b-38 for l,t,r,b in windows)

def rejoin(area,base,level):
 # Keep every previous control point outside the retouched stretches.
 knots={tuple(q) for curve in find_contours(base,level) for q in approximate_polygon(curve,1.25)}
 out=''
 for curve in find_contours(area,level):
  curve=curve[:-1]
  local=np.zeros(len(curve),bool)
  y,x=curve.T*4
  for l,t,r,b in windows:
   local|=(l+20<x)&(x<r-20)&(t+20<y)&(y<b-20)
  fixed=[i for i,q in enumerate(curve) if not local[i] and tuple(q) in knots]
  if not fixed:
   pts=approximate_polygon(np.vstack((curve,curve[0])),1.25)[:-1]
  else:
   keep=set(fixed)
   for a,b in zip(fixed,fixed[1:]+[fixed[0]+len(curve)]):
    ids=np.arange(a,b+1)%len(curve)
    if local[ids].any():
     extra=set(map(tuple,approximate_polygon(curve[ids],1.25)))
     keep.update(j for j in ids if tuple(curve[j]) in extra)
   pts=curve[sorted(keep)]
  if len(pts)<3:continue
  pts=pts[:,::-1]*4
  mids=(np.roll(pts,-1,axis=0)+pts)/2
  fmt=lambda x:' '.join(map(n,x))
  out+='M'+fmt(mids[-1])+''.join(' Q'+fmt(c)+' '+fmt(end) for c,end in zip(pts,mids))+'Z'
 return out
def walks(area,paint):
 revised=area.copy()
 for i,(l,t,r,b) in enumerate(windows):
  # Build a local pressure map with identical margins at each join.
  x0,y0=l//4-14,t//4-14
  old=area[y0:b//4+14,x0:r//4+14]
  yy,xx=np.mgrid[:old.shape[0],:old.shape[1]]
  xx=4*(xx+x0);yy=4*(yy+y0)
  raw=np.zeros(old.shape)
  def path(d,width):
   for j,(x,y) in enumerate(chain(d)):
    if j%4:continue
    w=width(j/(201*d.count('C')-1))
    a=np.hypot(xx-x,yy-y)
    np.maximum(raw,np.clip(.5+(w-a)/32,0,1),out=raw)
  def clearing(x,y,w,h,power):
   np.maximum(raw,power*np.exp(-((xx-x)**2/w**2+(yy-y)**2/h**2)),out=raw)
  if not A:
   path('M1370 825 C1610 790 1778 804 1878 602',lambda q:65+7*cos(q*10))
   clearing(1855,647,103,68,.74)
  elif i==0:
   path('M2125 4265 C2180 4392 2248 4463 2228 4563 C2206 4673 2170 4686 2220 4769',lambda q:70+6*cos(q*12)+5*sin(q*18))
   clearing(2229,4797,130,106,.95)
   clearing(2277,4842,104,73,.59)
  elif i==1:
   path('M1304 1073 C1191 961 955 924 951 836 C947 741 1119 805 1348 778',lambda q:60+4*sin(q*9))
  else:
   path('M1354 1138 C1390 1239 1361 1327 1362 1454 C1364 1618 1397 1741 1176 1794',lambda q:62+5*sin(q*11))
   path('M1365 1465 C1454 1452 1584 1490 1678 1499',lambda q:57+6*cos(q*6))
  z=np.random.default_rng(113+i)
  raw=gaussian_filter(raw,2.6)
  for dev,sig in [(.051,4),(.022,1.7)]:
   noise=gaussian_filter(z.normal(size=raw.shape),sig)
   raw+=dev*np.clip(noise/noise.std(),-2,2)
  edge=np.minimum(np.minimum(xx-l,r-xx),np.minimum(yy-t,b-yy))
  blend=np.clip((edge-26)/64,0,1)
  patch=(1-blend)*old+blend*raw
  revised[y0:b//4+14,x0:r//4+14]=patch
 # Preserve subpixel coverage on accepted path edges on the same scan lines.
 mask=''.join(f'<rect x="{l}" y="{t}" width="{b-l}" height="{h-t}"/>' for l,t,b,h in windows)
 s=paint(area)+f'<clipPath id="changes">{mask}</clipPath><g clip-path="url(#changes)"><use href="#land"/>'+paint(revised)+'</g>'
 # Add a few breaks and scuffs at the new edges.
 for j,(x,y,k,a) in enumerate(([(2157,4484,.88,63),(2293,4544,.75,94),(2151,4605,1,110),(2240,4662,.6,121),(2113,4759,.83,-28),(2314,4812,.9,82),(1011,751,.65,-11),(1130,746,1,5),(899,877,.92,51),(1058,954,.82,39),(1017,852,.47,67),(1435,1280,.87,95),(1301,1411,.76,87),(1307,1574,.7,74),(1418,1721,.95,-53),(1507,1528,.83,6),(1327,1295,.65,-19)] if A else [(1630,719,.88,-19),(1774,803,1,-36),(1769,640,.89,-54),(1925,673,.85,122),(1638,850,.72,-12)])):
  s+=g(p('M-29 0 Q-13 -11 2 -5 Q14 -10 34 0 Q14 10 1 5 Q-14 11 -29 0Z','adca75' if A else 'a3c489',None),x,y,k,a,o=.8)
  if j%3!=0:s+=g(tuft('a8c769' if A else '81ae86'),x,y,.46*k,13-j%6*6,o=.86)
 for x,y,k,a in ([(2200,4491,.9,33),(2268,4525,.75,-21),(2202,4655,.63,39),(2163,4777,1,8),(2265,4826,.54,19),(909,831,.62,30),(1005,784,.89,13),(1038,897,.69,-27),(1201,808,.71,-19),(1374,1270,.86,-27),(1330,1505,.57,9),(1372,1612,.78,-22),(1321,1734,.61,-15),(1536,1479,.84,6)] if A else [(1611,759,.68,-31),(1694,804,.9,14),(1809,653,.73,28),(1879,680,.7,-45)]):
  s+=g(e(0,0,11,6,'be8f63')+e(18,-6,5,3,'b38c5b')+e(-15,6,4,3,'fff0c4'),x,y,k,a,o=.56)
 return s

