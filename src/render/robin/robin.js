// Astra's robin for Applebrook (D-128), as delivered: change it there, not here.
// Applebrook robin, left profile. Feet meet the support at the origin.
// Inputs are independent pose weights [0,1], except signed tilt, wing, tail.
// All looks are in profile. The crown, cream edge, bib and bill share one rigid transform.
export function drawRobin(c, {
  pass=0, crouch=0, hop=0, land=0, tilt=0, peck=0, puff=0, flight=0, launch=0,
  brake=0, pitch=0, reach=brake, returning=false, turn=0, dive=0, flick=0, sip=0,
  spread=0, wing=0, tail=0, blink=0, emerge=1,extend=1,y:root,k
}={}, makePath=d=>new Path2D(d)) {
  const ink='#464638', back='#d38b53', bib='#fa804f'
  const breast='#ffe5ae', feather='#b95e42', bill='#ffd269'
  const mix=(a,b,u)=>a+(b-a)*u
  const tween=(a,b,u)=>[mix(a[0],b[0],u),mix(a[1],b[1],u)]
  function move([x,y],a=0,scale=1) {
    const h=scale*Math.cos(a), v=scale*Math.sin(a)
    return (i,j)=>[x+h*i-v*j,y+v*i+h*j]
  }
  function path(text,fill,weight=0,color=ink) {
    const p=makePath(text)
    if(fill){ c.fillStyle=fill; c.fill(p) }
    if(weight){ c.strokeStyle=color; c.lineWidth=weight; c.stroke(p) }
    return p
  }
  function dot([x,y],r,color) {
    c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,Math.PI*2); c.fill()
  }
  c.save(); c.lineJoin=c.lineCap='round'

  function eye(at,k=1){
    if(k<=0)return
    if(blink<.48){
      dot(at(0,0),3.8*k,'#382e29')
      dot(at(-1.1*k,-1.4*k),1.15*k,'#fff9da')
    }else path(`M${at(-4*k,0)} Q${at(0,4*k)} ${at(4*k,0)}`,null,2.8)
  }
  // The same jaw and crown bound every profile, including the dive.
  const brow=h=>`M${h(-16,0)} C${h(-16,-10)} ${h(-10,-17)} ${h(-2,-17)}`
  const jaw=h=>`C${h(-14,11)} ${h(-16,6)} ${h(-16,0)}Z`
  function plumage(h,bottom,side) {
    path(`M${h(-16,-6)} C${h(-10,-19)} ${h(6,-17)} ${h(10,1)}
      Q${h(11,6)} ${h(12,7)} L${side} L${bottom} L${h(-12,45)} L${h(-32,18)}Z`,breast)
  }
  function redPatch(){
    path('M-14 -2 C-13 -14 4 -16 7 -2 Q9 9 0 11 Q-2 16 -6.5 18 C-12 14 -14.5 6 -14 -2Z',bib)
  }
  function profile(h,angle,inside=0){
    c.save()
    c.translate(...h(0,0));c.rotate(angle)
    redPatch()
    // Foreshorten the bill as it turns into the dark opening.
    const tip=-27+11*inside
    path(`M-15 -3.5 Q${-20+4*inside} -4 ${tip} 0 Q${-22+5*inside} 4 -15 5 Q-14 1 -15 -3.5Z`,bill,2.9)
    eye(move([-6,-2]))
    c.restore()
  }
  function gild(toes){
    path(toes,null,5.6,ink)
    path(toes,null,2.95,bill)
  }
  // Left to right in local space. Bill, shoulders and tail have different
  // arcs. The first wing is still broad when the bill crosses the centre.
  if(pass){
    const peek=emerge===0
    const side=pass-2
    const headX=side*7, headY=-40-3*hop+(side?1:2.4)
    const shoulder=side?side*.76-.19:-.34
    const bottom=-11.6
    const lift=-3*hop
    if(!peek){
      const fan=move([-shoulder*13,-25+lift],-.22)
      const length=side<0?23:side>0?-23:0
      if(Math.abs(length)>7){
        const t=(u,v)=>fan(length*u,v+u*(side<0?-3:-18))
        path(`M${t(0,-5)} Q${t(.56,-11)} ${t(.94,-8)}
          Q${t(1.18,-6)} ${t(.96,-1)} Q${t(1.16,2)} ${t(.98,7)}
          Q${t(.63,10)} ${t(0,4)}Z`,'#a3563d',3.3)
        path(`M${t(.96,-1)} Q${t(.83,-2)} ${t(.62,0)}`,null,2.4)
      }
      for(const s of [-1,1]){
        const x=6.6*s-4*shoulder
        const ankle=move([x,-1-6*hop],.52*shoulder)
        gild(`M${x} -20 L${x-2*shoulder} -12 L${ankle(0,0)}
          M${ankle(-5,1)} Q${ankle(-4,-2)} ${ankle(0,0)} Q${ankle(4,-2)} ${ankle(5,1)}`)
      }
    }
    const h=move([headX,headY])
    const w=peek?18:20
    const shape=path(`M${h(-16,0)}
      C${h(-16,-10)} ${h(-10,-17)} ${h(0,-17)}
      C${h(10,-17)} ${h(16,-10)} ${h(16,0)}
      C${h(16,7)} ${w},${-32+lift} ${w},${-25+lift}
      C${w},${bottom-4} 10,${bottom} 0,${bottom}
      C-10,${bottom} ${-w},${bottom-4} ${-w},${-25+lift}
      C${-w},${-32+lift} ${h(-16,8)} ${h(-16,0)}Z`,back)
    c.save();c.clip(shape)
    path(`M${h(-14,0)} C${h(-14,-19)} ${h(14,-19)} ${h(14,0)}
      Q${h(14,7)} 27,-22 V0 H-27 V-22 Q${h(-14,7)} ${h(-14,0)}Z`,breast)
    c.restore()
    c.strokeStyle=ink;c.lineWidth=3.7;c.stroke(shape)
    for(const s of [-1,1]){
      if(s===side)continue
      const show=Math.max(0,-s*shoulder)
      const x=s*(w-5-(side?9:6)*show)
      const a=move([x,(peek?-24:-29)+lift],s*(1-show)*.6)
      const f=(u,v)=>a(s*u*(.48+.52*show)*(peek?.66:1),v*(peek?.83:1))
      const wing=path(`M${f(-4,-4)} C${f(1,-11)} ${f(12,-6)} ${f(24,-3)}
        Q${f(25,-1)} ${f(20,3)} Q${f(24,9)} ${f(12,8)}
        C${f(1,16)} ${f(-10,7)} ${f(-4,-4)}Z`,feather)
      c.save();c.clip(wing)
      path(`M${f(-8,-10)} L${f(25,-7)} Q${f(17,2)} ${f(8,1)}
        Q${f(3,6)} ${f(-8,4)}Z`,back)
      c.restore()
      if(show>.45)path(`M${f(20,3)} L${f(14,4)}`,null,2.2)
      c.strokeStyle=ink;c.lineWidth=3.1;c.stroke(wing)
    }
    c.save();c.translate(headX,headY)
    if(side){
      c.scale(-side,1);c.rotate(-.23)
      redPatch()
      eye(move([-3,-2.8]),.92)
      path('M-9 0 Q-13 -1 -16 4 Q-11 7 -7 6 Q-6 2 -9 0Z',bill,2.7)
    }else{
      path('M-10.12 -1 C-10.12 -16 10.12 -16 10.12 -1 C10.12 9 4.6 16 0 18 C-4.6 16 -10.12 9 -10.12 -1Z',bib)
      eye(move([-6.5,-2]),.83);eye(move([6.5,-2]),.83)
      path('M-5 4 Q0 0 5 4 L0 10Z',bill,2.7)
    }
    c.restore();c.restore();return
  }

  if(returning){
    // Use the perch profile until both toes meet the lip. Work in sill
    // coordinates from here on, so the breast can roll over a fixed point.
    const sill=(-176-root)/k
    if(!dive){
      c.translate(4*turn,turn*(sill-1))
      drawRobin(c,{hop:hop*(1-turn),crouch,tail:tail*(1-turn)-.2*turn},makePath)
      c.restore();return
    }
    // Tuck the head inside first, with the tail still outside the opening.
    if(dive<.97){
      c.translate(0,sill)
      const phase=(a,b)=>{
        const q=Math.min(1,Math.max(0,(dive-a)/(b-a)))
        return q*q*(3-2*q)
      }
      const bow=phase(0,.535), fold=phase(.26,.97), sink=Math.max(0,-sill)*.56-6.3
      // The three drawings share a crown, a shoulder and the bend
      // of the wrist. The first turns about the toes, the last about the rump.
      const pt=(x,y,i,j,u,v)=>tween(tween([x,y],[i,j],bow),[u,v+sink],fold)
      const h=move(pt(-7,-41,-13,-17,-8,21),-1.18*bow)
      if(bow<.8){
        for(const x of [-2.6,10.6]){
          const toes=`M${x-2} -20.6 L${x+3} -8 L${x} -2
            M${x-6} 0 Q${x-5} -4 ${x} -2 Q${x+3} -3 ${x+4} -1`
          gild(toes)
        }
      }
      // The tail turns in the picture plane, projecting beyond the lip.
      // It is a single full-length fan throughout the move.
      const swing=phase(.02,.94)
      const shaft=move([20-19*swing,-24-4*bow+(8.5+sink)*fold],1.1-.78*swing+.18*flick)
      const t=(x,y)=>shaft(x*(.78+.22*swing),-y)
      function fan(){
        path(`M${t(-6,-4)} Q${t(-12,12)} ${t(-11,25)}
          Q${t(-8,34)} ${t(0,27)} Q${t(9,33)} ${t(11,24)}
          Q${t(10,12)} ${t(6,-4)} Q${t(0,-8)} ${t(-6,-4)}Z`,'#a3563d',3.1)
        path(`M${t(0,27)} Q${t(2,22)} ${t(1,17)}`,null,2.2)
      }
      if(fold<.16)fan()
      c.save()
      if(bow>.2){
        c.beginPath();c.arc(0,-28/k,28/k,0,2*Math.PI);c.clip()
      }
      const settle=phase(.85,.98)
      const belly=pt(2,-12.6,-1,2,1,10-8.5*settle)
      const body=path(`${brow(h)}
        C${h(15,-17)} ${pt(6,-39,-4,-35,-19,-31)} ${pt(19,-35,12,-36,0,-37)}
        Q${pt(24,-34,21,-37,19,-35)} ${pt(26,-30,22,-24,20,-17)}
        C${pt(26,-20,22,-10,24,0)} ${pt(18,-12,15,0,10,8-16*settle)} ${belly}
        C${pt(-10,-12,6,5,6,17)} ${h(-5,24.5)} ${h(-10,17)} ${jaw(h)}`,back)
      c.save();c.clip(body)
      plumage(h,[30,65],pt(30,-21,27,-17,28,16))
      c.restore()
      c.strokeStyle=ink;c.lineWidth=3.7;c.stroke(body)
      profile(h,-1.18*bow,phase(.26,.32))
      // The far shoulder comes around the opposite side as the head dips.
      const sweep=Math.sin(fold*Math.PI)
      if(fold>.2){
        c.save()
        c.clip(body)
        c.translate(14*(1-fold),-16.6+sink+9*sweep+fold*(3.4-sink*.42)-3*settle)
        path('M4 -12 C10 -23 23 -19 21 3 Q20 11 13 10 Q10 15 2 13 Q-2 3 4 -12Z',feather,3.3)
        path('M6 -12 Q16 -25 19 0 Q14 3 11 1 Q8 5 4 4Z',back)
        path('M13 10 L14 6',null,2.1)
        c.restore()
      }
      c.restore()
      if(fold>=.16&&fold<.39)fan()
      c.save()
      if(fold>.2){
        c.beginPath();c.arc(0,-28/k,28/k,0,2*Math.PI);c.clip()
      }
      const w=(...p)=>{
        const [x,y]=pt(...p)
        return [x+sweep*3,y+sweep*12+fold*(4.8-sink*.48)-4.5*settle]
      }
      // Folded near wing. The point trails up from the shoulder.
      const top=w(1,-33,-9,-28,-21,-14)
      const tip=pt(30,-33,19,-39,-7,-32)
      const cleft=pt(24,-28,18,-31,-4,-20)
      const wing=path(`M${top}
        C${pt(8,-40,-5,-37,-23,-36)} ${pt(18,-35,10,-35,-10,-33)} ${tip}
        Q${pt(30,-31,21,-36,-5,-23)} ${cleft}
        Q${w(29,-23,15,-28,0,-8)} ${w(22,-22,14,-24,-1,-4)}
        Q${w(19,-21,6,-19,-9,-2)} ${w(15,-22,4,-21,-13,-7)}
        Q${w(13,-18,-2,-18,-20,-5)} ${w(8,-19,-4,-18,-21,-14)}
        C${w(2,-19,-9,-15,-21,-14)} ${w(-6,-28,-12,-22,-21,-14)} ${top}Z`,feather)
      c.save();c.clip(wing)
      path(`M-30 -45 H36 L${tip} Q${pt(21,-29,13,-25,-2,-11)} ${w(13,-30,3,-25,-10,-17)}
        Q${w(10,-23,-5,-18,-13,-15)} ${w(-10,-28,-12,-25,-25,-20)}Z`,back)
      c.restore()
      if(fold<.32)path(`M${cleft} Q${pt(20,-27,16,-29,-3,-16)} ${pt(16,-27,12,-27,-4,-14)}`,null,2.2)
      c.strokeStyle=ink;c.lineWidth=3.1;c.stroke(wing)
      if(fold>.63)path(`M${w(15,-22,4,-21,-13,-7)} l-1 -4`,null,2.1)
      c.restore()
      if(fold>=.39)fan()
      c.restore();return
    }
    // The last flick from the approved drawing. Only the shoulders
    // and the tail are still visible above the lip at this point.
    c.save(); c.translate(0,-41+18*dive)
    path('M-16 1 C-18 -10 -9 -17 0 -17 C10 -17 17 -10 17 1 C17 16 -16 16 -16 1Z',back,3.5)
    c.restore()
    c.save(); c.translate(0,-24-4*dive)
    const shoulder=-13-6*dive
    path(`M-17 -8 Q-12 ${shoulder-3} 0 ${shoulder} Q17 ${shoulder} 19 -5
      C27 17 -13 23 -19 6 Q-21 -1 -17 -8Z`,back,3.4)
    for(const side of [-1,1]){
      c.save();c.scale(side,1)
      path(`M4 ${shoulder+7} C10 ${shoulder-4} 23 ${shoulder} 21 3
        Q20 11 13 10 Q10 15 2 13 Q-2 3 4 ${shoulder+7}Z`,feather,3.3)
      path(`M6 ${shoulder+7} Q16 ${shoulder-6} 19 0 Q14 3 11 1 Q8 5 4 4Z`,back)
      path('M13 10 L14 6',null,2.1)
      c.restore()
    }
    const rise=(dive-.37)/.63
    const length=5+21*rise+4*flick
    const split=length-1
    c.save()
    c.translate(1,7-10*dive)
    c.rotate(-.12+.46*rise+.18*flick)
    c.scale(1,-1)
    path(`M-6 -4 Q-12 ${length*.48} -11 ${length-1}
      Q-8 ${length+8} 0 ${length+1} Q9 ${length+7} 11 ${length-2}
      Q10 ${length*.48} 6 -4 Q0 -8 -6 -4Z`,'#a3563d',3.1)
    path(`M0 ${length+1} Q2 ${split*.9} 1 ${split*.68}`,null,2.2)
    c.restore()
    c.restore(); c.restore(); return
  }
  const press=Math.min(1, crouch*.8+land)
  const glide=flight*(1-brake)
  const dx=-3*crouch-2*hop-5*launch-4*glide+3*brake
  const dy=6*press-3*hop-4*launch-3*brake
  const rump=tween([22+dx+3*press+4*puff+4*glide,-26+dy+2*brake],[15,-38],peck)
  const belly=tween([-2+dx,-11.6+4*press+2*puff-3*launch-4*glide-3*brake],[-3,-13],peck)
  if(emerge<1)belly[1]+=Math.max(0,12.6+(-176-root)/k)*(1-emerge)
  const neck=tween([-11+dx-6*glide+pitch*1.7,
              -40+dy+5*press+5*glide-3*puff-3*pitch],[-26,-24.7+10*sip],peck)
  const angle=.42*pitch-1.15*peck+.34*tilt
  const h=move(neck,angle)
  rump[0]-=7*(1-emerge)
  const r=move(rump), b=move(belly)
  const hinge=[dx+4*(1-emerge)-7*peck+5*spread-3*puff,-29+6*(1-emerge)+dy+press-2*puff-2*glide-2*peck]
  const tailAngle=-.56-.45*tail-.47*peck+.52*glide+.8*brake+.43*launch
  const t=move(r(-6,3),tailAngle,1+.21*glide+.1*brake)

  // Outer rectrices spread under braking. Inner edges disappear under the rump.
  const fan=2*brake+1.5*puff
  if(emerge>0){
    c.save()
    if(emerge<1){
      const [x,y]=r(-6,3)
      c.translate(x,y); c.scale(emerge,emerge); c.translate(-x,-y)
    }
    path(`M${t(-7,-4)} Q${t(11,-11)} ${t(26,-8-fan)}
        Q${t(31,-7-fan)} ${t(27,-1)}
        C${t(34,1)} ${t(30,8+fan)} ${t(26,8+fan)}
        Q${t(10,9)} ${t(-10,2)}Z`,'#a3563d',3.3)
    path(`M${t(27,-1)} Q${t(21,-2)} ${t(15,0)}`,null,2.4)
    c.restore()
  }

  // Slender hocks flex backwards. Toes curl around the rim on contact.
  // Wait for a complete toe line to clear the belly during extension.
  if(extend>.6&&glide<.6)for (const side of [-1,1]) {
    if(side<0&&sip>.87)continue
    const x=side*6.6
    const tuck=Math.min(1,hop+glide)
    const foldToe=side<0?Math.max(0,(sip-.78)/.22):0
    const foot=[x+4*tuck+2*glide-13*reach+4*launch-6*foldToe,
                -1-4*foldToe-15*(1-extend)-6*tuck-15*glide-2*reach+2*launch]
    const ankle=move(foot,-.52*tuck+.3*reach+.36*launch)
    const joint=[x+3+4*press+4*glide-3*brake-9*foldToe,-7-10*(1-extend)+3*press-4*tuck-8*glide-2*brake]
    const toes=`M${b(x,-8)} L${joint} L${foot}
          M${ankle(-6,2)} Q${ankle(-5,-2)} ${foot} Q${ankle(3,-1)} ${ankle(4,1)}`
    gild(toes)
  }

  // Draw the near and far wing from matching shoulder, wrist and primary
  // landmarks. The wrist leads on the upstroke. Tips lag behind the bend.
  function wingFan(far) {
    const f=far?-1:1
    const joint=move([hinge[0]-(far?5:0),hinge[1]+(far?4-7*spread:0)])
    const up=Math.max(0,wing), dn=Math.max(0,-wing)
    const angle=far?-.73-.41*up+1.33*dn:-.28-.82*up+1.31*dn-.52*peck
    const sweep=move([0,0],angle)
    const projection=far ? .68-.36*Math.exp(-3.8*angle*angle) : 1
    function w(x,y,i,j){
      const [u,v]=sweep(i,j+.004*wing*Math.max(0,i-19)**2)
      // Foreshorten the far primaries into the plane behind the chest.
      const end=far&&dn>0 ? [f*u*projection*(1-dn)+dn*(i*.26-j*.91),
        (v-2)*(1-dn)+dn*(.88*i+.22*j-3)] : [f*u*projection,v-2]
      const rest=far ? [x*.45,y*.55] : [x*(.55+.45*emerge+.08*puff),y*(1+.26*puff)-.20*puff*x]
      const [a,b]=tween(rest,end,spread)
      return joint(a+.43*peck*b,b-.43*peck*a)
    }
    const top=w(-3,-3,-4,-3)
    const first=w(26,-3,46,-7), cleft=w(20,2,37,0)
    const second=w(18,8,40,6), elbow=w(11,8,29,10)
    const end=w(4,11,21,15)
    const shape=path(`M${top}
        C${w(4,-10,7,-15)} ${w(14,-5,21,-9)} ${first}
        Q${w(26,-1,49,-2)} ${cleft}
        Q${w(25,7,45,3)} ${second}
        Q${w(15,9,35,10)} ${elbow}
        Q${w(9,12,29,16)} ${end}
        C${w(-2,11,7,14)} ${w(-10,2,-7,9)} ${top}Z`,feather)
    c.save(); c.clip(shape)
    path(`M${w(-13,-14,-12,-20)} L${w(22,-14,35,-20)}
       Q${w(17,1,29,3)} ${w(9,0,18,1)}
       Q${w(7,5,14,7)} ${w(2,4,10,6)}
       Q${w(-3,7,4,11)} ${w(-12,5,-10,4)}Z`,back)
    c.restore()
    path(`M${cleft} Q${w(16,3,32,0)} ${w(12,3,27,1)}`,null,2.2)
    c.strokeStyle=ink; c.lineWidth=3.1; c.stroke(shape)
  }
  if (spread>0) wingFan(true)

  // Only the mantle and lower belly flex between the two rigid joins.
  const f=(q,x,y)=>tween(q,[x,y],puff)
  const dip=Math.max(0,(sip-.5)*2)
  const mantle=tween(f(r(-7,-8),5,-46),[-16,-38+7*dip],peck)
  const tufts=(x,y,i,j)=>tween(f(r(-7,-8),x,y),[i,j+7*dip],peck)
  const chest=tween(f(h(-5,24.5),-18,-20),h(-4,23),peck)
  const body=path(`${brow(h)}
      C${h(14,-17)} ${tween(f(r(-20,-12),0,-46),[-29,-46+9*sip+3*dip],peck)} ${mantle}
      Q${tufts(7,-49,-13,-36)} ${tufts(12,-45,-10,-39)}
      Q${tufts(17,-48,-7,-42)} ${tufts(21,-42,-5,-43)}
      Q${f(r(-2,-7),27,-43)} ${f(r(0,-3),27,-34)}
      C${f(r(0,7),32,-31)} ${f(b(16,0),29,-23)} ${f(belly,23,-21)}
      Q${f(belly,24,-15)} ${f(belly,16,-14)}
      Q${f(belly,15,-9)} ${f(belly,7,-10)}
      Q${f(belly,3,-5)} ${f(belly,-4,-8)}
      C${tween(f(b(-12,0),-22,-6),b(-4,1),peck)} ${chest} ${h(-10,17)} ${jaw(h)}`,back)
  c.save(); c.clip(body)
  plumage(h,b(25,22),r(4,6))
  c.restore()
  c.lineWidth=3.7; c.strokeStyle=ink; c.stroke(body)
  profile(h,angle)
  wingFan(false)
  c.restore()
}

// Pure live entry point. Pass the robin function from motion-a.mjs.
// The SVG is already turned and clipped in bird-local coordinates.
function robinFrame(robin,scene,t,i=0){
  const p=robin(scene,t,i)
  const lines=[],defs=[],stack=[]
  let depth=0,circles=''
  function group(attr){
    lines.push('<g '+attr+'>')
    depth++
  }
  const shape=d=>d?'<path d="'+d+'"/>':circles
  const v={
    save(){stack.push(depth)},
    restore(){
      const stop=stack.pop()
      while(depth>stop){lines.push('</g>');depth--}
    },
    translate(x,y){group(`transform="translate(${x} ${y})"`)},
    scale(x,y){group(`transform="scale(${x} ${y})"`)},
    rotate(a){if(a)group(`transform="rotate(${a*180/Math.PI})"`)},
    beginPath(){circles=''},
    arc(x,y,r){circles+=`<circle cx="${x}" cy="${y}" r="${r}"/>`},
    clip(d){
      const id='clip'+defs.length
      defs.push(`<clipPath id="${id}">${shape(d)}</clipPath>`)
      group(`clip-path="url(#${id})"`)
    },
    fill(d){lines.push(shape(d).replace('/>',` fill="${this.fillStyle}"/>`))},
    stroke(d){lines.push(shape(d).replace('/>',` fill="none" stroke="${this.strokeStyle}" stroke-width="${this.lineWidth}"/>`))}
  }
  const {k,x,y,time}=p
  v.save()
  if(p.inside&&(p.emerge!==0||time<.51)){
    const cy=(-204-y)/k
    v.beginPath();v.arc(-x/k,cy,28/k)
    if(p.emerge===0){
      const u=Math.max(0,Math.min(1,(time-.37)/.13))
      v.arc(((p.flip?14:-14)*u*u*(3-2*u)-x)/k,cy,28/k)
    }
    v.clip()
  }
  if(p.wet){
    const w=p.waterWidth/k,h=(p.waterY-y-2)/k
    v.clip(`M${-w} ${h} Q0 ${h+6/k} ${w} ${h} H100 V-120 H-100 V${h}Z`)
  }
  if(p.flip)v.scale(-1,1)
  drawRobin(v,p,d=>d)
  v.restore()
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="128" height="112" viewBox="-64 -88 128 112" stroke-linecap="round" stroke-linejoin="round"><defs>${defs.join('')}</defs>${lines.join('')}</svg>`
  return {...p,svg}
}
