pages+=['notebook-coast','special-coast','rare-coast','upgraded']
# 18 discoveries. Four Specials and three Rares are separate from these eleven ordinary portraits.
ordinaryPool='plain fire water snow wind chef snowman steam sprout sail blizzard'.split()+[None]
specialPool=['gift','origami','handbell','acorn']+[None]*8
unlocked='plain fire water snow chef wind snowman steam sprout sail'.split()
def focusToken():
 x,y,w,h=(147,12,118,60) if A else (144,11,120,61)
 rad=16 if A else 32
 return r(x,y,w,h,None,rad,I,6)+r(x,y,w,h,None,rad,'ffdf69',3.5)
def dexAction(a,x,y):
 return g(r(-21,-17,42,39,'bc914e',10,I,1.6)+r(-21,-21,42,39,'ffe6a8',10,I,1.6)+ic(a,0,-2,33) if A else dot(0,2,20,'d78843',I,1.8)+dot(0,-1,20,P,I,1.8)+ic(a,0,-1,33),x,y)
def hello(x,y,size):
 return ''.join(g(kid('firefighter',x,y,size,pose),o=int(key=='hero'),id=key) for key,pose in [('hero','stand'),('low','wave_low'),('high','wave_high')])
def starSky():
 return ''.join(tag('spark'+str(i),shine(x,y,k,c)) for i,(x,y,k,c) in enumerate([(44,172,.84,Y),(136,119,.66,W),(307,161,1.05,Y),(373,252,.78,W),(20,377,1,W),(382,415,.72,Y),(22,708,.7,Y),(387,689,.7,W),(24,755,.85,Y),(389,355,.85,Y),(95,204,.7,W),(278,190,.64,W)]))
def gardenLight():
 # The pond, orchard and meadow send star seeds into the sky.
 s=''
 for j,(x,y) in enumerate([(23,650),(18,804),(393,792),(389,624),(18,313),(389,305),(16,488),(394,488)]):
  s+=tag('light'+str(j),dot(x,y,10,'ffe7a6',I,1.3)+petal(x,y,.65,Y if j%2 else W))
 return s
def glow():
 return gardenLight()+starSky()
def nameslip(kind,y,ink=I):
 return tag('identity',txt(206,y,names[kind]+' Kid',36,ink,b=.62)+txt(206,y+38,{'star':'sprouted!','gift':"is the plot's surprise!",'firefighter':'arrived through fusion!'}[kind],21,ink))
def amount(y,rare=False):
 return tag('reward',ic('potatokens',140,y,39)+t(167,y,'+2 Potatokens' if rare else '+1 Potatoken',22,G,b=.4))
def slots(y):
 s=''
 for i,name in enumerate(unlocked):
  x=78+i%5*64;z=y+i//5*93
  s+=tag('slot'+str(i),(card(x-28,z-34,56,71,W,5) if A else '')+kid(name,x,z-2,63)+dot(x+17,z+32,10,Y,I,1.4)+ic('check',x+17,z+32,16))
 return s
def milestone():
 a=panel(24,161,364,556)+circlebtn('close',352,191)+txt(206,222,'Dex milestone',36,I,b=.5)+txt(206,264,'10 kids discovered',23,G)
 a+=slots(340)+tag('reward',ic('potatokens',116,552,74)+t(165,552,'+3 Potatokens',28,G,b=.4))
 return a+btn(57,637,297,'Continue')
routes['milestone']=milestone
routes['upgraded']=lambda:capacity('after')
load('evening')
baseScreen=screen
def screen(page):
 if page=='upgraded':return land('a')+hud('1.2k','5','10/16')+tray()+tag('veil',shade())+tag('sheet',capacity('after'))
 if page.startswith('rare'):return evening(page)
 return baseScreen(page)

