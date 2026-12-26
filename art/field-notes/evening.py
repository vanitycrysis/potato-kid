# Rare only. Keep the existing daylight composite as the first and last pose.
# Mix the garden and its original transparent cast separately so no tint touches Star.
@cache(None)
def sundown(d):
 cast=Image.open(Path('../map')/d/(d+'-cast-0.png')).convert('RGBA')
 b=io.BytesIO()
 cast.resize((412,892),Image.Resampling.LANCZOS).save(b,'PNG')
 paint=img(b.getvalue(),0,0,412,892)
 sky='''<defs>
 <linearGradient id="twilight" x2="0" y2="1">
 <stop stop-color="#123288"/><stop offset=".42" stop-color="#243bb8"/>
 <stop offset=".79" stop-color="#533293"/><stop offset="1" stop-color="#352178"/>
 </linearGradient>
 <filter id="nightInk" color-interpolation-filters="sRGB">
 <feColorMatrix values=".76 -.21 -.23 0 0  -.28 .88 -.22 0 0  -.03 .12 .63 0 .105  0 0 0 1 0"/>
 </filter>
 <filter id="candle" color-interpolation-filters="sRGB">
 <feColorMatrix values=".92 0 0 0 .06  0 .85 0 0 .045  0 0 .8 0 .04  0 0 0 1 0"/>
 </filter>
 <radialGradient id="lamplight">
 <stop stop-color="#ffbd47" stop-opacity=".67"/><stop offset=".49" stop-color="#ff9d39" stop-opacity=".24"/><stop offset="1" stop-color="#ff9747" stop-opacity="0"/>
 </radialGradient>
 </defs>'''
 a='<use href="#dayGarden" filter="url(#nightInk)"/>'+g(r(0,0,412,892,'url(#twilight)'),o=.32)
 def pool(x,y,u,v):return e(x,y,u,v,'url(#lamplight)')
 def pane(x,y,k,cross=True):
  v=pool(x,y,41,39)+dot(x,y,k,'ffe396')
  if cross:v+=l(f'M{x-k} {y}h{2*k}M{x} {y-k}v{2*k}','644339',1.55)
  return v
 if d=='a':
  a+=pool(206,307,108,55)+pool(85,263,77,84)
  for x,y,k in [(206,236,9),(163,273,9),(249,273,9),(206,274,7.6)]:a+=pane(x,y,k)
  a+=p('M74 251H97L94 278H77Z','ffcf61')+p('M85 255L87 262L90 264L87 266L85 272L83 266L80 264L83 262Z','fffde3')
  a+=pool(64,344,68,32)
  fire=[(28,119),(122,182),(332,127),(382,216),(49,330),(364,397),(28,544),(382,519),(33,729),(394,748),(118,856),(312,868)]
 else:
  a+=pool(202,297,116,69)+pane(167,258,7.6,False)+pane(245,258,7.6,False)
  for x,y in [(22,205),(118,205),(207,684),(362,684)]:a+=pool(x,y,36,36)+dot(x,y,4.3,'ffda6d')
  fire=[(49,116),(108,161),(316,145),(368,203),(24,318),(368,409),(34,519),(388,518),(36,728),(385,746),(84,859),(292,847)]
 a+='<g filter="url(#candle)" id="warmCast" opacity=".4">'+paint+'</g>'
 if not A:
  fire[0]=(43,126)
  fire[2]=(299,129)
  fire[3]=(367,205)
  fire[5]=(389,390)
  fire[7]=(392,551)
 for i,(x,y) in enumerate(fire):
  a+=tag('mote'+str(i),pool(x,y,16,16)+dot(x,y,2.6 if i%3 else 2,'ffefa6')+dot(x+(-7 if i%2 else 8),y-7,1.25,'ffd975'))
 return sky+tag('dusk',a)
def evening(page):
 d='b' if page.endswith('coast') else 'a'
 return tag('dayGarden',land(d))+sundown(d)+tag('eveningHud',hud())+tag('hudVeil','<g filter="url(#nightInk)" opacity=".82"><use href="#eveningHud"/></g>')+'<g id="depart" transform="translate(0 116)">'+tray()+'</g>'+tag('sheet',arrival('star'))

