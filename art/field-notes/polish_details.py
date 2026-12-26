from PIL import Image
from pathlib import Path
for d in 'ab':
 def page(k):return Image.open(f'{d}/{d}-{k}.png').convert('RGB')
 def grid(crops,k,n=2,z=2):
  w=max(c.width for c in crops);h=max(c.height for c in crops)
  s=Image.new('RGB',((w+3)*n,(h+3)*((len(crops)+n-1)//n)),'#563925')
  for i,im in enumerate(crops):s.paste(im,((i%n)*(w+3),(i//n)*(h+3)))
  s.resize((int(s.width*z),int(s.height*z))).save(f'proof/r3/{d}{k}.png')
 grid([page(k).crop(box) for k,box in ([('kid',(27,430,379,708)),('detail',(27,430,379,708))] + ([('expensive',(27,275,379,508)),('capacity',(27,275,379,508)),('upgraded',(27,275,379,508)),('anim-button-still',(27,275,379,508))] if d=='a' else [('help',(28,78,380,315)),('fields',(28,690,380,874)),('lesson',(28,588,380,804)),('dex',(28,574,380,863))]))],'patch')
 grid([page(k).crop(box) for k in ['rare','rare-coast'] for box in [(0,62,412,367),(0,468,412,606),(0,738,412,892)]],'lighting',3,1.5)
 if d=='b':
  g=Image.open('b/b-anim-special.gif')
  a=[]
  for i in range(6,23,2):
   g.seek(i);a.append(g.convert('RGB').crop((12,71,232,242)))
  grid(a,'tags',3,2)
  grid([page(k).crop((13,90,398,555)) for k in ['special','special-coast']],'tagsfinal',2,2)

