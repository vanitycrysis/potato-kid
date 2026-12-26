// Astra's robin for Applebrook (D-128), as delivered: change it there, not here.
const {sin,cos,exp,PI}=Math, tau=PI*2
export const seconds = { 'birds-bath':7, 'birds-arrival':4, 'birds-takeoff':4, 'birds-house':5, 'birds-grass':5 }
export const clamp=x=>Math.min(1,Math.max(0,x))
export const mod=(x,n)=>x-n*Math.floor(x/n)
export function ease(x){ x=clamp(x); return x*x*(3-2*x) }
const bump=(t,a,b,c,d)=>ease((t-a)/(b-a))-ease((t-c)/(d-c))
const arc=x=>4*clamp(x)*(1-clamp(x))
const ring=(t,w=23)=>t>0?sin(w*t)*exp(-6*t):0

export function droplet(t,start,duration,x,reach,height){
  const u=clamp((t-start)/duration)
  return {x:x+reach*u,y:-height*arc(u),size:Math.sqrt(arc(u)),angle:Math.atan2(reach,4*height*(1-2*u))}
}
// Pose weights for drawRobin. Ballistic hops include a coil, shortened legs,
// toe contact, compression and a tail which catches up after landing.
function hop(t,start,duration=.23){
  const a=t-start, u=clamp(a/duration), after=a-duration
  return {u,lift:arc(u),hop:Math.sqrt(arc(u)),crouch:bump(a,-.165,-.05,-.028,.048),
    land:bump(after,-.018,.047,.058,.19),tail:-.57*sin(tau*u)+.57*ring(after)}
}
export function flight(t,exit){
  // Finish extending the toes on approach. At impact the ankle and toes
  // are already at their resting coordinates. Only the hock folds.
  const d=t-1.34, f=t-(exit?2.64:2.98)
  const approach=clamp((t-.16)/1.18), depart=clamp(f/(exit?1.09:.79))
  const brake=ease((d+.37)/.29)*(1-ease(d/.092))
  const reach=brake*(1-ease((d+.195)/.122))
  const flap=sin(29*d+.86*sin(6*d)+1.05), coast=bump(t,.48,.58,.79,.91)
  const lift=ease((f+.09)/.1), fold=ease((d+.12)/.095)
  const launch=bump(f,-.06,.01,.03,.13)
  return {x:68+265*(1-clamp((t-.16)/1.10))**1.62+15.21*reach-366*depart,
    y:-171-14*bump(d,-.38,-.16,-.16,.002)-(exit?36:62)*(1-approach)+7*sin(tau*approach)*sin(PI*approach)-(exit?81:46)*depart-(exit?10:-8)*sin(PI*depart),
    flight:1-ease((d+.08)/.08)+ease(f/.135),brake,reach,launch,
    wing:t<2?(1-fold)*flap*(1-coast)+.74*fold:cos((exit?30:36)*f+.58*sin(8*f)),
    spread:1-ease((d-.025)/.18)+lift,land:.84*bump(d,0,.064,.09,.24),
    crouch:bump(f,-.24,-.085,-.07,0),tail:.43*ring(d)+.35*ring(f),
    tilt:.96*bump(d,.37,.48,.62,.73),pitch:.6*bump(f,-.39,-.32,.04,.19),
    peck:(exit?.4:.24)*bump(d,.78,.86,.9,.99),blink:bump(d,.22,.25,.28,.32)}
}
// Three drawings over 50 ms. The drawing faces into the turn in its
// starting orientation. Only switch the mirror after the third drawing.
function crossing(t,centre){
  const frame=Math.floor((t-centre)*60+1.5)
  return {pass:frame>=0&&frame<3?frame+1:0,flip:frame>=3}
}
function pivot(t,start){
  const h=hop(t,start,.185)
  return {...h,...crossing(t,start+.0925)}
}
function house(t){
  // Keep the original lookout at the sill. Only the head and chest show.
  const peek=ease((t-.13)/.42), k=.87
  const look=bump(t,.53,.69,.94,1.13)-bump(t,1.15,1.31,1.54,1.7)
  if(t<1.72){
    const lean=ease((t-1.61)/.26), {pass,flip}=crossing(t,1.14)
    return {x:5-5*peek+4*look,y:-127-37*peek-18*lean,
      pass,flip:!flip,k:.7+.17*peek-.16*Math.min(lean,ease(.04/.26))*(1-ease((t-1.65)/.055)),tilt:.67*look,emerge:0,
      extend:0,
      inside:true}
  }
  if(t<2.6){
    // Clear the lip breast first, then open the feet in the descent.
    const h=hop(t,1.96,.24)
    return {...h,crouch:.8*bump(t,2.45,2.55,2.59,2.66),x:0,
      y:-171+14*ease((t-1.72)/.24)+h.u-1.4*h.lift,
      k,extend:ease((t-2.078)/.11),emerge:ease((t-1.72)/.32),tilt:-.75*ease((t-2.37)/.23)}
  }
  if(t<2.74){
    const h=hop(t,2.6,.14)
    return {...h,tilt:-.75*(1-h.u),x:0,y:-156-7*h.lift,k}
  }
  if(t<3.91)return {land:bump(t,2.74,2.79,2.8,2.9),x:0,y:-156,k,
      tilt:.97*bump(t,2.88,3,3.14,3.27),peck:.37*bump(t,3.3,3.42,3.57,3.68),
      crouch:bump(t,3.73,3.85,3.87,3.94)}
  // Spring to the sill. The head ducks beyond it, then the coverts
  // roll forward. The raised tail is the last part to cross the lip.
  const h=hop(t,3.91,.32), u=h.u, turn=ease((u-.15)/.37)
  const dive=ease((t-4.10)/.31), follow=ease((t-4.25)/.46)
  return {...h,x:0,y:-156-23*u-5*h.lift+63*follow,k,
    returning:u>.105,turn,dive,flick:bump(t,4.34,4.52,4.53,4.65),
    extend:1-ease((u-.12)/.26),inside:t>=4.27}
}
function bath(t){
  let h=hop(t,1.98,.25), x=68-55*h.u,y=-171+47*h.u-36*h.lift
  if(t>=3.6){
    h=hop(t,4.56,.31)
    x=13-66*h.u;y=-124-50*h.u-35*h.lift
  }
  if(t>=5.06){
    h=pivot(t,5.31)
    x=-53;y=-174-13*h.lift
  }
  if(t>=5.7){
    h=hop(t,5.86,.35)
    x=-53+121*h.u;y=-174+3*h.u-42*h.lift;h.flip=true
  }
  if(t>=6.38){
    h=pivot(t,6.52)
    h.flip=!h.flip;x=68;y=-171-12*h.lift
  }
  const puff=bump(t,2.48,2.65,3.3,3.62), shake=puff*sin(38*t+.52*sin(t*11))
  const sip=bump(t,.43,.62,.81,1.01), wet=y>=-140
  const drink=clamp((t-.60)/.57),splash=clamp((t-2.208)/.4)
  return {...h,x:x+1.6*shake,y:y+1.5*shake,wet,peck:sip,sip,puff,
    spread:.36*puff+.22*h.lift,wing:shake,drink,splash,
    waterY:-140,waterWidth:wet?Math.min(36,13+(y+140)*1.65):0,
    pitch:1.18*bump(t,1.01,1.13,1.32,1.48),
    tilt:-.98*bump(t,1.5,1.61,1.74,1.85)+.96*bump(t,3.84,3.96,4.13,4.27),
    tail:h.tail*(1-ease((t-6.78)/.19))+.37*shake+.28*sip,blink:puff+bump(t,1.12,1.16,1.21,1.25),
    trace:t>=4.585?clamp((t-4.585)/.38):0,
    drops:[droplet(t,4.581,.255,1,-16,17),droplet(t,4.59,.27,14,3,12),
      droplet(t,4.61,.19,6,-1,9),...Array.from({length:12},(_,j)=>{
      const s=j%2?1:-1
      return j<4?droplet(t,2.208+.017*j,.24+.015*j,13+s*24,17*s,10+3*j):
        droplet(t,2.54+.096*(j-4),.31+.043*(j%3),13+44*s,(14+4*(j%4))*s,16+7*(j%3))
    })]}
}
function lawn(t,i){
  const stagger=i?.33:0
  const outward=2.92+stagger
  const steps=[[.48+stagger,.18,24],[.86+stagger,.19,24],[outward,.19,-21],[outward+.41,.21,-27]]
  const start=2.34+stagger, end=4.29+stagger
  let advance=0,h=hop(t,steps[0][0],.18),flip=!i
  for(const [s,d,r] of steps){
    const next=hop(t,s,d)
    advance+=r*next.u
    if(t>s-.16){
      // The second coil overlaps the preceding landing by a few frames.
      // Transfer the load progressively, without touching either arc.
      const keep=1-ease((t-s+.16)/.095)
      if(keep&&h.land>0){
        next.land+=h.land*keep
        next.tail+=h.tail*keep
      }
      h=next
    }
  }
  if(t>=start-.16&&t<outward-.16){h=pivot(t,start);flip=flip!==h.flip}
  else if(t>=end-.16){h=pivot(t,end);flip=flip===h.flip}
  else if(t>=outward-.16)flip=!flip
  const peck=i?bump(t,.12,.22,.3,.43)+bump(t,1.64,1.78,1.89,2.02)+bump(t,4.04,4.14,4.23,4.34):
    bump(t,1.28,1.42,1.49,1.6)+bump(t,1.67,1.77,1.88,2.02)+bump(t,3.77,3.9,3.96,4.09)
  return {...h,x:(i?1:-1)*(106-advance),y:(i?14:-18)-18*h.lift,
    flip,peck,tail:h.tail+.22*peck,tilt:i?-.98*bump(t,2.12,2.24,2.36,2.47):.98*bump(t,.02,.14,.23,.34)}
}
function pose(scene,t,i){
  if(scene==='birds-arrival'||scene==='birds-takeoff')
    return scene==='birds-takeoff'?flight(mod(t+1.68,4),true):flight(t,false)
  if(scene==='birds-house')return house(t)
  return scene==='birds-bath'?bath(t):lawn(t,i)
}

export function robin(scene,t,i=0){
  t=mod(t,seconds[scene])
  const p=pose(scene,t,i)
  p.k??=scene==='birds-grass'?(i?.98:1.07):1.17
  p.time=t
  if(p.tilt&&p.emerge!==0){
    const a=Math.abs(p.tilt)
    p.blink=a>.06&&a<.47?1:p.blink
  }
  if(p.pass)p.blink=1
  return p
}
