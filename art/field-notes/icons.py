# 48-unit colour glyphs. All linework drawn at final display weight.
Z='392f25' if A else '392934'
def sh(d,c,s=Z,w=2.4):return p(d,c,s,w)
def ln(d,c=Z,w=2.4):return l(d,c,w)
def dr(x,y,z,c):return dot(x,y,z,c,Z,2.3)
def tile(x,y,w,h,c,m=4):return r(x,y,w,h,c,m,Z,2.3)
def shine(x,y,k,c=Y,s=Z):return g(p('M0 -13 Q2 -3 11 0 Q2 2 0 13 Q-2 3 -11 0 Q-2 -2 0 -13Z',c,s,round(max(1.8,2.15/k),2)),x,y,k)
def petal(x,y,k=1,c=W):
 return g(sh('M-5 -6C-9 -19 9 -18 6 -6C19 -10 19 6 8 5C14 18 -4 19 -3 8C-13 18 -21 1 -9 0C-19 -9 -6 -14 -5 -6Z',c)+dr(0,0,4,Y),x,y,k)
def leaf(x,y,k=1,t=0,c=S,flip=False):
 a=sh('M0 0 Q-4 -18 19 -19 Q21 2 0 0Z',c)+ln('M0 0Q5 -7 12 -12',Z,1.8)
 return g(a,x,y,-k if flip else k,t,h=k)
def spr(x,y,k=1):
 return g(ln('M0 0Q2 -9 -1 -20')+leaf(0,-13,.84,0,S,True)+leaf(0,-17,1,6,'b7d972'),x,y,k)
def shoot(x,y,k=1,rot=0):
 return g(ln('M0 0L0 -7',Z,2.4/k)+sh('M0 -4Q-10 -4 -11 -14Q-2 -15 0 -4Z','a2ce72',Z,2.05/k)+sh('M0 -6Q1 -17 11 -16Q10 -6 0 -6Z',S,Z,2.05/k),x,y,k,rot)
def hudKid(x,y,body):
 # A dark cut edge behind the original portrait, never over the face
 shape=raw(rig['bodies'][body]['frames']['stand']['asset'])
 return g(''.join(g(shape,-128+3.1*cos(i*pi/3),-128+3.1*sin(i*pi/3)) for i in range(6)),x,y,38/256)+kid('plain',x,y,38,body=body)
@cache(None)
def glyph(a):
 wood='db9255';dark='b7683a';pink='e87060';red='d45642';sky='9cd4d4';mint='66a380'
 if a=='materials':
  log=sh('M3 21L32 9L45 16L16 29Z','fac071')+sh('M3 21L16 29V37L3 29Z',wood)+sh('M16 29L45 16V24L16 37Z',dark)+ln('M13 21L23 17M24 21L33 17M7 27L11 30',Z,1.4)
  return g(log,0,7)+g(log,0,-3)+sh('M13 14L20 11L33 18V36L26 39V21Z',T if A else C)+ln('M27 22L32 20')
 if a=='potatokens':
  return dr(24,26,20,wood)+dr(24,22,20,Y)+dot(24,22,15,'f3a539','a45b25',1.8)+ln('M11 16Q15 8 24 8','ffe9a0',3)+sh('M15 24Q15 17 20 16Q22 12 29 14Q35 17 34 24Q33 31 24 31Q15 31 15 24Z','ffe996',Z,2)+dot(21,21,1.3,Z)+dot(28,24,1.4,Z)+dot(22,26,1,Z)+shine(39,8,.65,W)
 if a=='kids':return dot(24,24,23,G,Z,1.6)+hudKid(31,19,'tall')+hudKid(17,28,'round')
 if a=='garden':
  return tile(8,21,32,21,'ffd995',3)+tile(18,27,13,15,G,6)+sh('M3 25Q8 17 21 10Q25 8 30 12Q40 17 45 25Q42 30 36 26Q31 29 25 25Q18 30 13 26Q7 29 3 25Z',C)+dot(27,35,1.5,Y)+ln('M5 42H44')+shoot(24,12,.655)
 if a in ('dex','compendium','notebook'):
  nb=a=='notebook';dex=a=='dex';c=wood if nb else (G if dex else R)
  paper=tile(8,6,32,38,P)+ln('M14 40H35',Z,1.4)+tile(7,4,33,34,c)+ln('M13 5V37',Z,2)
  if nb:return g(paper+tile(18,10,17,14,P,1)+ln('M22 15H31M22 19H28',Z,1.6)+''.join(ln(f'M4 {j}H10') for j in [10,19,28])+g(sh('M-3 -12H3V8L0 15L-3 8Z',Y)+ln('M-3 7H3M-3 -7H3'),38,30,1,18),2,-1,1,4)
  if dex:return g(paper+tile(39,10,5,9,C,1)+tile(39,20,5,8,Y,1)+e(26,21,10,12,'fff1ce',Z,1.8)+kid('plain',26,20,22),-2,2,1,-4)
  return paper+shine(26,20,.92)+sh('M29 32H36V45L32 42L29 45Z',Y)
 if a=='capacity':
  return tile(3,18,42,8,wood,1)+tile(3,31,42,7,wood,1)+''.join(g(sh('M0 0L5 -6L10 0V30H0Z','ffe1a6')+dot(5,10,1.4,Z)+dot(5,23,1.4,Z),i,12) for i in [6,19,32])
 if a in ('bias','spawn'):return spr(22,40,1.06)+sh('M4 43Q8 34 23 34Q41 34 44 43Z',wood)+(shine(38,27,.64) if a=='spawn' else dr(35,27,8,Y)+ln('M31 27H39M35 23V31'))
 if a=='fields':return shoot(24,21,1.1,6)+sh('M14 34Q9 16 24 16Q39 15 33 36Z','f39243')+ln('M14 23L21 24M34 27H29')+sh('M3 42Q4 31 14 30Q21 27 28 31Q42 29 45 42Z',wood)+ln('M10 42Q12 36 17 35M26 42L29 37')
 if a=='pantry':return g(glyph('apple'),2,1,.69)+shoot(31,18,.85,21)+sh('M23 22Q28 9 37 15Q40 17 36 26Z','f39243')+sh('M4 21H44L39 42H9Z',wood)+tile(3,19,42,7,Y,2)+ln('M15 31L16 37M24 31V37M33 31L32 37')
 if a=='map':return sh('M4 11L17 6L31 12L44 7V38L31 43L17 37L4 42Z','ffe6a6')+ln('M17 6V37M31 12V43',dark,1.7)+dash(ln('M9 32C12 15 23 37 33 23',G,2.6))+sh('M35 24Q18 6 35 3Q51 6 35 24Z',C)+dot(35,11,3,W)
 if a=='search':return dr(20,20,15,sky)+sh('M30 35L35 30L45 40Q46 46 40 45Z',wood)+ln('M11 19Q12 12 19 11',P,3)
 if a=='guide':return dr(20,20,16,sky)+sh('M30 35L35 30L45 40Q46 46 40 45Z',wood)+txt(20,19,'?',28,Z,b=.9)
 if a=='settings':return ''.join(g(tile(-5,-21,10,12,Y,2),24,24,1,i*45) for i in range(8))+dr(24,24,16,Y)+''.join(g(r(-4,-16,8,5,Y),24,24,1,i*45) for i in range(8))+dr(24,24,7,P)
 if a in ['audio_on','audio_off']:return sh('M4 17H13L25 6V42L13 31H4Z',Y)+ln('M32 15Q39 24 32 33M38 9Q50 24 38 39' if a=='audio_on' else 'M31 17L44 31M44 17L31 31',Z,3)
 if a=='timer':return tile(18,3,12,6,Y,1)+dr(24,27,18,B)+dr(24,27,14,P)+ln('M24 17V27L32 31M36 12L40 8')
 if a=='unknown':return sh('M8 7L39 6L41 44L7 43Z','eed6a3')+tile(7,4,34,9,'d7b679',1)+txt(24,27,'?',26,Z,b=.6)
 if a=='lock':return sh('M13 21V15C12 0 36 0 35 15V21H29V14C29 7 19 7 19 14V21Z',B)+tile(7,19,34,24,Y)+dot(24,29,4,Z)+ln('M24 29V36',Z,4)
 if a=='warning':return sh('M20 7Q24 0 28 7L45 36Q49 42 42 42H6Q-1 42 3 36Z',Y)+ln('M24 16V27',Z,4)+dot(24,34,2.4,Z)
 if a=='happy':return ''.join(g(ln('M0 -17V-21',Z,3),24,24,1,i*45) for i in range(8))+dr(24,24,13,Y)
 if a in ['discovery','sparkle']:return shine(20,24,1.5,Y if a=='discovery' else V)+shine(37,11,.62,W)+shine(36,37,.45,Y)
 if a=='apple':return sh('M24 15C1 1 1 35 15 43Q20 46 24 43C43 53 53 2 24 15Z',pink)+ln('M24 17L21 6')+leaf(24,12,.62,8)+ln('M11 24Q11 20 15 19',P,3)
 if a=='toast':return sh('M9 24C-8 -2 56 -2 39 24V42H9Z',wood)+p('M14 21C3 8 44 7 34 21V37H14Z','ffe5a9')+g(tile(0,0,12,9,Y,2),16,21,1,-12)
 if a=='berries':return leaf(22,20,.95,0,S,True)+leaf(23,19,.86,13)+dr(15,28,10,red)+dr(34,25,10,pink)+dr(25,35,10,'926394')+ln('M13 24L16 26M23 31L27 33M32 22L36 23')
 if a=='berry_jam':return tile(9,10,30,34,'b44556',7)+tile(7,5,34,10,V,3)+tile(9,22,30,16,P,1)+g(glyph('berries'),15,19,.39)
 if a=='carrot':return g(shoot(0,-3,.98,-12)+sh('M-9 4Q-10 -4 1 -4Q12 -4 9 6Q5 27 0 28Q-5 28 -9 4Z','f39243')+ln('M-8 5H-2M7 12H2M-4 18H-1',Z,1.8),26,18,1,33)
 if a=='corn':return g(sh('M-10 9Q-12 -20 0 -20Q12 -20 10 10Z',Y)+ln('M-4 -14V7M3 -14V7M-8 -8H8M-8 -2H8','b86b2a',1.5)+sh('M0 21Q-14 15 -15 -3Q-3 3 0 11Q4 1 15 -3Q13 15 0 21Z',S),24,24,1,28)
 if a=='mushroom':return sh('M18 23L13 39Q24 48 35 39L30 23Z',P)+sh('M4 24C7 -2 40 -2 44 24Q45 32 4 26Z',red)+dot(16,18,4,W)+dot(28,12,3,W)+dot(34,21,3,W)
 if a=='pickle':return sh('M34 4C12 4 -8 41 17 44C30 46 20 30 40 20C49 14 41 4 34 4Z',S)+ln('M13 27Q18 15 29 11','d5eb8e',3)+dot(15,35,2,G)+dot(24,22,2,G)+dot(35,14,2,G)
 if a=='cheese':return sh('M4 23L30 6Q44 12 44 23V40H4Z',Y)+sh('M4 23H44V40H4Z','ef9e44')+dot(15,33,4,'b56427')+dot(34,29,3,'b56427')+e(29,16,5,2,'c37631')
 if a in ['soup','cocoa']:
  steam=ln('M18 14Q14 9 18 5M28 14Q24 9 28 4',Z,2)
  if a=='soup':return steam+sh('M4 24Q7 45 24 43Q41 43 44 24Z',sky)+e(24,24,20,6,'f4b055',Z,2.5)+ln('M13 24H18M22 22L26 24',G,3)+sh('M29 25Q27 19 34 19L40 8Q45 4 45 10L36 21Q37 26 29 25Z','dfb478',Z,1.9)
  return steam+dr(35,28,10,P)+dr(35,28,5,Y)+tile(6,18,28,25,C,6)+e(20,20,14,4,dark,Z,2)+petal(20,32,.42)
 if a=='cracker':return g(tile(-16,-16,32,32,'f3b967',6)+''.join(dot(x,y,2,dark) for x,y in [(-8,-8),(8,-8),(0,0),(8,8),(-8,8)]),24,24,1,24)
 if a in ['close','check','back','next','none','plus','down']:
  if a=='none':return dr(24,24,18,W)+ln('M12 36L36 12',Z,4)
  return ln(dict(close='M12 12L36 36M36 12L12 36',check='M7 24L19 36L41 11',back='M21 9L6 24L21 39M7 24H42',next='M17 10L31 24L17 38',plus='M9 24H39M24 9V39',down='M10 18L24 32L38 18')[a],I,5)
 if a=='pen':return g(sh('M-6 -19H6V10L0 20L-6 10Z',Y)+ln('M-6 9H6M-6 -11H6'),24,24,1,40)
 if a=='plot':return spr(23,31,.9)+sh('M3 30Q23 21 45 30L40 41Q21 47 8 41Z',wood)+e(24,30,21,4,dark,Z,2)+ln('M23 30V24M16 35L17 42M31 35L30 42')
 if a=='music':return ln('M15 35V12L38 7V31',Z,4)+sh('M15 12L38 6V14L15 20Z',C)+dr(10,36,7,Y)+dr(33,32,7,Y)
 if a=='ribbon':return sh('M21 23Q-2 -10 5 23Q8 36 22 26L9 42L21 40L24 29L30 42L40 42L28 25Q49 34 43 10Q41 0 21 23Z',C)+dr(24,23,6,Y)
 if a=='echo':return dr(24,24,20,V)+dr(24,24,13,B)+dr(24,24,6,P)
 if a=='ripple':return e(24,33,20,9,B,Z,2)+e(24,32,12,5,P,Z,2)+sh('M24 3Q7 25 24 26Q41 25 24 3Z',sky)
 if a=='mini':return sh('M5 6H19L14 11L21 18L17 22L10 15L5 20Z',T)+sh('M43 42H29L34 37L27 30L31 26L38 33L43 28Z',T)+dr(24,24,5,Y)
 if a=='orbit':return g(ln('M-23 0C-23 -9 23 -9 23 0')+dr(0,0,14,C)+ln('M-23 0C-23 9 23 9 23 0')+dr(18,4,5,Y),24,24,1,-26)
 if a=='comet':return sh('M5 28Q10 9 45 4Q29 16 25 38Z',C)+ln('M16 31L31 14',Y,4)+dr(15,33,11,Y)
 if a=='prism':return sh('M4 18L13 6H35L44 18L24 43Z',B)+sh('M15 18L24 6L33 18L24 43Z',V)+ln('M4 18H44',Z,2)
 if a=='rainbow':return ''.join(ln('M6 33C6 6 42 6 42 33',c,w) for c,w in [(Z,12),(C,8),(Y,5),(B,2)])
 if a=='zigzag':return sh('M27 4L7 27H21L16 44L41 18H26L33 4Z',Y)
 if a=='petal':return petal(24,24,1.32,'efa9a4')
 raise ValueError(a)
def ic(a,x,y,w=36,tilt=0):return g(g(glyph(a),-24,-24),x,y,w/48,tilt)
foods='toast berry_jam berries apple carrot corn mushroom pickle cheese soup cocoa cracker'.split()
icons='materials potatokens kids garden dex notebook pantry capacity bias compendium map guide search settings fields plot spawn timer lock unknown happy discovery sparkle warning check close back next plus down none pen audio_on audio_off music'.split()+foods+' comet echo mini orbit petal prism rainbow ribbon ripple zigzag'.split()

