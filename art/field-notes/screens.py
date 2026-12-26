pages=['game','game-coast','notebook']
def base(page):
 return land('b' if page.endswith('-coast') else 'a')+hud()+tray()
def shade():return g(r(0,0,412,892,'172521'),o=.48)
def book():
 a=head('Notebook',148)+t(46,242,'Tools for your garden.',20,M)
 a+=pressed(286,275,.95,16)+tape(291,260,50,12)
 a+=g(card(-155,-48,310,101,'e9efcf')+ic('pantry',-99,2,83)+t(-34,-14,'Pantry',30,I,b=.4)+t(-34,17,'30 bites stored',19,M)+ic('next',130,0,25)+tape(-80,-46),210,340,1,-2)
 for i,(a1,a2) in enumerate([('capacity','Capacity'),('bias','Spawn bias'),('compendium','Compendium'),('map','Map view')]):
  x=127+i%2*164;y=470+i//2*135
  a+=g(card(-74,-55,148,112,[W,'fff0cc','fae6d6','e7f0e9'][i],4)+ic(a1,0,-12,65)+txt(0,35,a2,22,I,b=.3)+tape(-24,-54,45,-6),x,y,1,[1,-2,-1,1.6][i])
 for i,(key,label) in enumerate([('guide','Icon guide'),('settings','Settings')]):
  y=719+i*72;a+=rule(48,y-30,324)+ic(key,74,y,42)+t(109,y,label,24)+ic('next',351,y,24)
 return a
def screen(page):
 a=base(page)
 if page in ('expensive','finished'):a=land('a')+(hud('45') if page=='expensive' else hud('1.2k','5','10/48'))+tray()
 if page=='welcome':a=land('a')+hud('3.4k','5','12/12')+tray()
 if page.startswith('game'):return a
 page=page.removesuffix('-coast')
 if page=='lesson':a+=focusToken()
 if page in ('help','lesson'):return a+tag('sheet',routes[page]())
 return a+tag('veil',shade())+tag('sheet',routes[page]())

routes={'notebook':book}
def add(name,fn):
 routes[name]=fn
 if name not in pages:pages.append(name)
def row(x,y,w,title,key='',arrow=True):
 return (ic(key,x+19,y,36) if key else '')+t(x+(48 if key else 0),y,title,20)+ (ic('next',x+w-12,y,22) if arrow else '')
def stat(x,y,w,label,num):
 return t(x,y,label,19,M)+end(x+w,y,num,23,I,b=.35)
def plotArt(x,y,k=1,ripe=True):
 a=sh('M-46 1L-40 23Q0 41 40 23L46 1Z','d99a68')+ln('M-32 10L-29 24M-13 13L-12 28M12 13L11 28M31 10L28 24',M,1.8)+e(0,1,46,15,'ffd5a0',I,2.3)+e(0,3,39,10,'916047',I,2)
 a+=tag('stem' if ripe else 'plant2',spr(-5,3,1.3 if ripe else .65))
 if ripe:a+=tag('sign',ln('M20 5L24 -20')+g(tile(-13,-11,26,22,P)+ic('check',0,0,22),25,-22,1,9))
 return g(a,x,y,k)
def garden():
 a=head('Garden',94)+t(179,145,'Level 1 / 10',18,M)+tabs(44,184,332,['Arrivals','Plots','Fields','Spawn rate'],1)
 a+=t(46,260,'10 of 12 kids on the map',18)+ic('timer',59,298,30)+t(83,288,'Next kid',18,M)+end(239,289,'04:16',20)+bar(84,307,155,.79,7)
 a+=btn(250,250,125,'Spawn now', 'small')+ic('potatokens',299,312,26)+t(315,312,'1',19)
 a+=rule(46,338,327)+t(46,368,'Plots',29,I,b=.4)+end(374,369,'One kid sprouts after 30 m 00 s.',17,M)
 a+=t(46,400,'Add 3–5 kids, then Start growing.',18)+t(46,423,'Two separate chances: special and rare.',18,M)
 a+=card(46,449,327,164,'e4edcb')+plotArt(110,503,1.03)+t(182,478,'Plot 1',21)+tag('ripeLabel',t(182,510,'Ready to sprout',25,G,b=.4))
 a+=btn(57,547,113,'View plot','link')+tag('harvest',btn(172,545,189,'Harvest sprout'))
 a+=card(46,629,327,83)+plotArt(95,670,.76,False)+t(145,654,'Plot 2',20)+t(145,682,'Growing',18,M)+end(322,682,'12 m 30 s',18)+ic('next',351,669,24)+bar(145,699,176,.58,6)
 a+=ic('lock',64,742,31)+t(90,742,'Plot 3 · Locked',18)+end(366,742,'Plot 4 · Locked',18,M)
 a+=txt(209,772,'Need 3,716 more Materials.',18,R)+btn(46,795,327,'Unlock plot 3 · 5,000 Materials','off',z=19)
 return a
add('garden',garden)
def dexTile(name,x,y,kind):
 a=''
 if name:
  a+=card(-50,-62,100,124,('ffeed8' if kind else W),5)
  if A:a+=p('M-49 -42V-56Q-49 -61 -44 -61H-30Z M49 42V56Q49 61 44 61H30Z','e7ce97')
  a+=kid(name,0,-23,70 if kind else 80)
  a+=txt(0,20,names[name],18,maxw=94,b=.25)
  if kind:a+=g(badge(0,0,'Special'),-4,45,.96)
  else:
   v=list(names).index(name);a+=badge(16,44,1 if v<6 else 2,True)+end(-5,44,'Tier',17,M)
 else:
  a+=dash(r(-50,-62,100,125,'f2ead3',6,'b39c72',1.5))+ic('unknown',0,-12,56)+txt(0,32,'Undiscovered',16,M)
 return g(a,x,y)
def dex(special=False):
 a=head('Potato-Dex',81)+dexAction('search',308,126)+t(46,180,'18 / 98 discovered',19,G,b=.35)+bar(191,176,177,18/98,10)
 a+=tabs(44,200,330,['Ordinary','Specials','Rares'],int(special))
 pool=(specialPool if special else ordinaryPool)
 a+=tag('grid',''.join(dexTile(name,96+i%3*114,324+i//3*132,special) for i,name in enumerate(pool)))
 a+=tag('foot',bookmarks())
 a+=dexAction('kids',256,126)
 return a
add('dex',dex);add('specials',lambda:dex(True))
def bio(y):
 a=t(47,y,'Personality',25,G,b=.4)+para(47,y+34,'A tiny enthusiast with a flame-shaped cap and an urgent need to get the evening gathering started. Has already saved everyone a spot.',18,326,22)
 for j,(key,label,body) in enumerate([('soup','Likes','Soup  ·  cosy circles and stories with a good beginning.'),('berries','Hates','Berries  ·  cold snacks on chilly evenings and gatherings ending too soon.')]):
  q=y+129+79*j;a+=ic(key,69,q+12,45)+t(103,q-8,label,20,R if j else G,b=.35)+para(103,q+16,body,17,269,20)
 return a+t(47,y+286,'Hobbies',21,G,b=.35)+para(47,y+312,'Arranging seats in a circle, then|squeezing in one more.',18,324)
def detail():
 a=head('Potato-Dex',84,'Back to kids')+kid('fire',112,263,134)+t(194,225,'Fire Kid',31,I,b=.45)+badge(195+tw('Tier',19),266,1)+t(194,303,'Earns 18 Materials / h',18,M)
 a+=rule(46,336,326)+bio(366)+rule(46,723,326)+t(47,754,'On your map · 1',21)+t(47,787,'Kid 1',18,M)+btn(211,740,161,'Open its card',z=20)
 a+=t(46,830,'Found recipes',20,G)+ic('next',354,830,23)
 return a
add('detail',detail)
def capacity(state='can'):
 done=state=='done';off=state=='off';after=state=='after'
 a=head('Capacity',208,'Back to Notebook','Level '+('10' if done else '2' if after else '1')+' / 10')+vignette(208,410 if done else 387,1.08,state)
 a+=txt(210,501,'Maximum level reached' if done else 'A little more room to wander.',24,I,b=.35)+(txt(210,533,'Upgrades add space for more kids.',18,M) if not done else '')
 a+=card(46,562,326,113,'e4edcb' if done else W)+txt(210 if done else 125,589,'Now' if done else 'Now',19,M)+txt(210 if done else 125,633,'48 kids' if done else '16 kids' if after else '12 kids',34,I,b=.5)
 if done:
  return a+ic('check',83,720,36)+t(110,720,'This building is fully upgraded.',19,G)+btn(47,784,325,'Done')
 a+=ic('next',204,623,36)+txt(288,589,'Next level',19,G)+txt(288,633,'20 kids' if after else '16 kids',34,G,b=.5)
 cost=211 if after else 73
 a+=ic('materials',65,716,37)+t(91,716,'Cost: '+str(cost),21,I,b=.3)+end(370,716,'You have '+('45' if off else '1,211' if after else '1,284')+' Materials.',18,M)
 a+=txt(209,754,'Need 28 more Materials.' if off else 'Upgrades happen right away.',19,R if off else M)
 return a+tag('buy',btn(47,784,325,'Upgrade to level '+('3' if after else '2')+'   ·   '+str(cost),'off' if off else 'main'))
add('capacity',capacity);add('expensive',lambda:capacity('off'));add('finished',lambda:capacity('done'))

def fields():
 a=head('Garden',94)+t(179,145,'Level 1 / 10',18,M)+tabs(44,184,332,['Arrivals','Plots','Fields','Spawn rate'],2)
 a+=t(46,266,'Fields',28,I,b=.45)+btn(236,246,138,'Find fields','link',h=44)
 a+=para(46,306,'Kids farm food for the pantry. They earn no Materials while farming.',18,316)
 a+=card(46,363,325,177,'e5efce')+ic('apple',103,425,80,-6)+t(164,392,'Field 1',20,M)+t(164,421,'Apple',30,I,b=.4)+t(164,452,'1 / 4 kids farming',19)
 a+=kid('fire',76,504,55)+t(113,494,'Next bite',16,M)+t(113,517,'30 m 00 s',16,G)+btn(207,476,152,'View field')
 a+=card(46,561,325,112)+ic('lock',70,588,30)+t(94,588,'Field 2 · Locked',20)+end(354,588,'3,000 Materials',18,M)
 a+=btn(59,617,145,'Unlock field','off',h=44,z=18)+end(358,639,'Need 1,716 more.',17,R)
 a+=t(46,710,'Field 3 · Locked',18,M)+end(369,710,'Field 4 · Locked',18,M)+rule(46,731,326)
 return a+ic('pantry',95,788,80)+btn(166,762,205,'Open pantry','second')
add('fields',fields)
def pantry():
 a=head('Pantry',102,'Back to Notebook','30 bites stored')+t(46,233,'Food grown in your fields.',20)+t(46,264,'Feed a kid from its card. Each Feed uses 1 bite.',17,M)
 for i,key in enumerate(foods):
  x=46+i%2*167;y=297+i//2*78;qty=[2,0,3,3,6,0,0,0,9,2,5,0][i]
  a+=(card(x,y,158,65) if qty else rule(x,y+66,157))+ic(key,x+30,y+32,47)+t(x+59,y+20,key.replace('_',' ').capitalize(),19,I,b=.3)+t(x+59,y+45,str(qty)+' bites' if qty else 'None stored',17,G if qty else M)
 return a+btn(48,782,323,'View fields',icon='fields')
add('pantry',pantry)
def kidpage():
 a=head('Fire Kid',86,sub='')+kid('fire',117,254,175)+badge(203+tw('Tier',19),192,1)+t(202,230,'On your map · Kid 1',19)+t(202,265,'Earns 18 Materials / h',18)+t(202,302,'Not happy right now.',18,M)
 a+=rule(46,339,325)+bio(369)+rule(46,728,326)
 return a+btn(45,738,160,'Choose a plot','link','',44)+btn(224,738,148,'Name','link',h=44)+btn(46,793,326,'Feed',icon='soup')
add('kid',kidpage)
def feed():
 a=head('Feed Fire Kid',91 if A else 80,'Back')+t(46,223,'Take 1 bite from the pantry.',18,M)+btn(262,200,110,'Open pantry','link',h=44)
 a+=r(378,636,4,201,L,2)+r(378,636,4,57,G,2)+card(45,264,328,205,'e2ecc7')+t(61,292,'Favourite works best',23,G,b=.4)+t(61,324,'Happy for 1 h 0 m; income ×2.',18)+ic('soup',98,395,75)+t(146,380,'Soup',24,I,b=.35)+t(146,411,'2 bites stored',17,M)+btn(248,375,105,'Feed')
 a+=txt(210,447,'Uses 1 bite',17,M)
 a+=para(46,504,'Happy kids count as one tier higher when added to a planting plot; odds stay capped.',18,326)
 a+=t(46,582,'Other foods',24,G,b=.3)+t(46,614,'Happy for 20 m 00 s; income ×1.5.',18)
 for i,(key,qty) in enumerate([('toast',2),('berry_jam',0),('apple',3)]):
  y=667+i*69;a+=rule(46,y-33,325)+ic(key,75,y,48)+t(112,y-11,key.replace('_',' ').capitalize(),20)+t(112,y+12,str(qty)+' bites stored',16,M)+btn(253,y-22,114,'Feed' if qty else 'Empty','small' if qty else 'off',h=44,z=18)
 return a
add('feed',feed)
def naming():
 a=head('Name this kid',165 if A else 148,'Back')+kid('fire',206,356,150)+txt(208,442,'Fire Kid',22)+t(46,486,'Kid name',19,G)+end(371,486,'3 / 24 characters',17,M)
 a+=r(46,509,325,55,W,9,M,1.8)+t(62,534,'Pip',24)+l('M96 522V548',G,2)
 a+=t(46,600,'Enter a name, or keep the type name.',18)+para(46,637,'Names end when this kid fuses.|Names stay with a kid taken out of a plot; a sprout gets its own type name.',18,325,23,M)
 a+=rule(46,714,322)+ic('materials',65,751,38)+t(95,751,'You have 1,284 Materials.',19)
 return a+btn(46,784,325,'Save name · 50 Materials')
add('name',naming)
def toggle(x,y,on=True):
 return r(x,y,84,42,G if on else 'ded5c2',21,I,1.8)+dot(x+(63 if on else 21),y+21,16,W,I,1.6)+txt(x+(26 if on else 56),y+21,'On' if on else 'Off',18,W if on else I)
def slider(x,y,w,value):
 return bar(x,y-5,w,value,11)+dot(x+w*value,y,16,Y,I,2)+l(f'M{x+w*value-2} {y-6}v12m5 -12v12',M,2)
def settings():
 a=head('Settings',165,'Back to Notebook')+t(46,295,'Make the garden your own.',19,M)+ic('audio_on',69,363,46)+t(105,363,'Audio',23,I,b=.3)+toggle(284,341)
 for i,(name,v) in enumerate([('Music',70),('Sound effects',80)]):
  y=436+i*99;a+=t(51,y,name,21)+end(366,y,str(v)+'%',21,G)+slider(60,y+40,293,v/100)
 return a+rule(46,620,324)+t(47,664,'Show nicknames on the map',19)+toggle(284,643)+rule(46,709,324)+ic('guide',66,747,36)+t(96,747,'Replay tutorial',21,G)+ic('next',352,747,24)+btn(46,794,326,'Done')
add('settings',settings)
def welcome():
 a=panel(25,221,362,521)+circlebtn('close',354,252)+txt(206,278,'Welcome back',37,I,b=.65)+txt(206,319,'Your garden kept growing.',20,M)
 a+=txt(206,357,'Time credited: 2 h 2 m',19,G)+rule(54,383,304)
 for j,(key,label,val) in enumerate([('materials','Materials earned','+2.1k'),('kids','Kids arrived','6'),('potatokens','Milestone Potatokens','+0')]):
  y=431+j*72;a+=ic(key,83,y,56)+t(125,y-(10 if j==0 else 0),label,20)+end(353,y,val,30,G,b=.5)
  if not j:a+=t(125,y+15,'(2,116 Materials)',17,M)
 a+=rule(54,615,304)+txt(206,643,'Kids wandered in. Recipes wait for you.',18,M)
 return a+btn(50,671,312,'Back to the garden')
add('welcome',welcome)
def lesson():
 a=panel(20,495,372,262)+circlebtn('close',362,526)+ic('potatokens',73,542,67,-9)+t(119,540,'An arrival without the wait',22,I,b=.45)
 a+=para(47,588,'Potatokens buy instant Garden arrivals. Spawn now shows the price before spending.',20,308,25)
 return a+btn(184,680,178,'Got it')
add('lesson',lesson)

def wreath(x,y,k=1,flip=1):
 s=ln('M0 0Q-67 -24 -64 -113',G,3)
 for u,v,j in [(-15,-9,34),(-37,-27,54),(-53,-52,72),(-62,-80,85),(-64,-105,105)]:
  s+=leaf(u,v,1.22,j,'9fba72',True)+leaf(u,v,1.13,j-77,'88b596')
 return g(s,x,y,k*flip,h=k)
def rays(x,y,radius,c):
 return g(''.join(g(p('M-2 -54L-7 -99Q0 -102 7 -99L2 -54Z',c),0,0,1,j*20) for j in range(18)),x,y,radius/100)
def ribbon(x,y,label,fill,ink=I):
 a=sh('M-89 -15L-149 -9L-132 10L-144 33L-83 27L-78 10M89 -15L149 -9L132 10L144 33L83 27L78 10',fill)
 a+=sh('M-109 18L-84 27L-80 5M109 18L84 27L80 5','b16d41')
 a+=sh('M-109 -26Q0 -38 109 -26V18Q0 7 -109 18Z',fill)+txt(0,-9,label,30,ink,b=.6)
 return g(a,x,y)
def arrival(kind):
 rare=kind=='star';special=kind=='gift';big=rare or special
 y=135 if big else 190
 a=panel(25,y,362,745-y)+circlebtn('close',354,y+34)
 a+=tag('stamp',g(r(-44,-22,88,44,None,8,R,3)+r(-39,-17,78,34,None,5,R,1)+txt(0,-2,'New!',27,R,b=.7),99,y+39,1,-9))
 cy=365 if big else 399
 if big:
  sky='293455' if rare else 'f7dc95'
  a+=dot(206,cy,149,sky,I,2)+dot(206,cy,141,None,Y if rare else W,2)+tag('rays',g(rays(206,cy,136,'435377' if rare else 'ffefbe'),o=.92))
  a+=tag('bloom',wreath(154,518,1.22)+wreath(258,518,1.22,-1))
  if rare:a+=tag('stars',''.join(shine(x,z,k,Y if j%2 else W) for j,(x,z,k) in enumerate([(101,309,.94),(282,285,.7),(130,272,.58),(306,311,.8),(132,442,.54),(90,347,.52),(318,344,.54),(220,243,.6)])))
  else:a+=tag('stars',petal(88,333,.93)+petal(317,344,.87)+petal(141,268,.72)+petal(228,251,.85))
  a+=e(206,449,62,9,'1a243f' if rare else 'deb877')
 else:
  a+=g(card(-115,-111,230,227,W,3)+r(-103,-99,206,196,'e3ebcd',2)+tape(-18,-110,85,5)+e(0,80,68,8,'bfd1ab'),206,cy,1,-3)
  a+=tag('stars',shine(68,351,1,Y)+shine(339,418,.95,Y)+shine(350,385,.52))
 a+=tag('hero',kid(kind,206,cy,218 if big else 210))
 if big:a+=tag('sash',ribbon(206,509,'Rare' if rare else 'Special',Y if rare else C))
 else:a+=badge(202,549,2)
 a+=txt(206,581 if big else 590,names[kind]+' Kid',35,I,b=.65)+txt(206,620 if big else 624,('sprouted!' if rare else "is the plot's surprise!" if special else 'arrived through fusion!'),21,M)
 if not special:a+=tag('reward',ic('potatokens',143,658,38)+t(168,658,'+2 Potatokens' if rare else '+1 Potatoken',21,G,b=.4))
 else:a+=rule(122,652,168)
 return a+btn(62,682,288,'Continue')
for key,kidtype in [('new','firefighter'),('special','gift'),('rare','star')]:add(key,lambda k=kidtype:arrival(k))
def milestone():
 a=panel(24,209,364,450)+circlebtn('close',352,237)
 a+=txt(206,277,'Dex milestone',36,I,b=.5)+txt(206,321,'10 kids discovered',23,G)
 for i,name in enumerate(['plain','fire','water','snow','chef']):
  x=78+i*64
  a+=tag('slot'+str(i),card(x-28,363,56,74)+kid(name,x,397,62)+dot(x+17,432,10,Y,I,1.4)+ic('check',x+17,432,17))
 a+=tag('reward',ic('potatokens',116,504,74)+t(165,504,'+3 Potatokens',28,G,b=.4))
 return a+btn(57,582,297,'Continue')
add('milestone',milestone)
def bubble():
 return panel(13,83,343,154)+circlebtn('close',322,118)+ic('materials',56,122,45)+t(93,120,'1,284 Materials',24,I,b=.36)+para(37,162,'Kids on the map earn these. Spend them on buildings, plots, fields, names or Compendium returns.',17,298,20)
add('help',bubble)

