// Astra's page turn for Field notes (D-126, D-128). As delivered, but for four things of Claude's:
// pictures are kept once they are embedded (`keepPictures`), or each tap would encode them all again;
// a copy's picture is taken from its original (`sameAs`), or one that is still loading is left out;
// `footerState` tells how far the paper still lies (`edge`), for the shelf that leaves with it;
// and a turn calls its `drawn` after each frame, so that what goes with the paper is not a frame late.
// Field notes. Place opaque pages at inset:0 in the same positioned stack.
// Its left edge is the hinge. Leave overflow visible. Stack the game's
// unmodified brass at z-index 3, between the flat ink (2) and the curl (4).
// Use readable same-origin styles and images, self-contained SVG symbols,
// and simple direct children of scrollports. Host @media and vw/vh are
// resolved before printing. Avoid nested sticky layouts, external <use>,
// cross-origin or WebGL canvases, native pickers and shadow DOM. In games
// pause portrait updates while inert. data-turn-live is for overlaid image
// layers with positioned, 2D-transformed parents. See REPORT.md.
const books = new WeakMap()
const media = matchMedia('(prefers-reduced-motion: reduce)')
const clamp = v => Math.min(1, Math.max(0, v))
const ease = v => (v = clamp(v), v*v*(3-2*v))

// Quantise edges separately so the texture, mesh, and compositor agree on
// where the first and last device pixel lie, even on a fractional density.
function geometry(page) {
  const rect = page.getBoundingClientRect()
  const d = devicePixelRatio
  const w = page.offsetWidth, h = page.offsetHeight
  const scale = d*rect.width/w
  const left = Math.round(rect.left*d), top = Math.round(rect.top*d)
  const width = Math.round(rect.right*d)-left
  const height = Math.round(rect.bottom*d)-top
  const pad = Math.ceil(56*scale)
  const gutter = Math.max(0,Math.min(left,Math.ceil((24+.17*w)*scale)))
  const key = [w,h,left,top,width,height,d,innerWidth,innerHeight,scale].join('/')
  return {w,h,scale,width,height,pad,gutter,key,
    x:(left-gutter-rect.left*d)/scale, y:(top-pad-rect.top*d)/scale}
}

const assets = new Map()
function inlineAsset(url) {
  if(!assets.has(url)) {
    const pending = fetch(url).then(async response=>{
      if(!response.ok)throw Error('Asset unavailable')
      const blob=await response.blob()
      return new Promise((resolve,reject)=>{
        const reader=new FileReader()
        reader.onload=()=>resolve(reader.result)
        reader.onerror=()=>reject(reader.error)
        reader.readAsDataURL(blob)
      })
    }).catch(()=>{assets.delete(url);return 'data:,'})
    assets.set(url,pending)
  }
  return assets.get(url)
}

const kept = new Map()
const originals = new WeakMap()
/** `copy` shows what the picture `live` does, which has it loaded already. */
export function sameAs(copy,live) {originals.set(copy,live)}
/** Embeds the pictures under `root` ahead of the turn that prints them. */
export function keepPictures(root) {
  for(const img of root.querySelectorAll('img')) {
    const url=img.currentSrc||img.src
    if(!url||url.startsWith('data:')||kept.has(url)||!img.complete||!img.naturalWidth)continue
    inlineAsset(url).then(data=>{if(data!=='data:,')kept.set(url,data)})
  }
}

// Resolve @media in the host, before creating the SVG image document.
function sheetText(rules) {
  return Array.from(rules,r=>r instanceof CSSMediaRule
    ? (matchMedia(r.conditionText).matches ? sheetText(r.cssRules) : '')
    : r.cssText).join('\n')
}
function viewportUnits(value) {
  return value.replace(/url\([^)]*\)|(?<![\w.-])(-?(?:\d*\.)?\d+)([dsl]?v[hw]|vmin|vmax)\b/gi,(_,n,unit)=>{
    if(!unit)return _
    const size=unit==='vmin'?Math.min(innerWidth,innerHeight):unit==='vmax'?
      Math.max(innerWidth,innerHeight):unit.endsWith('w')?innerWidth:innerHeight
    return (Number(n)*size/100)+'px'
  })
}
function embedCSS(css,base,pending) {
  const links = new Map()
  for(const match of css.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/gi)){
    const path=match[2].trim()
    if(/^(data:|#)/i.test(path)||links.has(match[0]))continue
    links.set(match[0],inlineAsset(new URL(path,base).href))
  }
  const token={css:viewportUnits(css)}
  for(const [raw,ready] of links)pending.push(ready.then(data=>{
    token.css=token.css.replaceAll(raw,'url("'+data+'")')
  }))
  return token
}

function freezeAnimations(page,copies) {
  for(const {effect} of page.getAnimations({subtree:true})) {
    if(!effect?.getKeyframes||effect.target?.closest(moving))continue
    const el=effect.target, copy=copies.get(el)
    if(!copy)continue
    const computed=getComputedStyle(el)
    for(const key of effect.getKeyframes())for(const prop of Object.keys(key)){
      if(['offset','computedOffset','easing','composite'].includes(prop))continue
      const name=prop.replace(/[A-Z]/g,c=>'-'+c.toLowerCase())
      copy.style.setProperty(name,computed.getPropertyValue(name),'important')
    }
  }
}

function freezeControl(el,c) {
  if(el instanceof HTMLInputElement){
    if(el.type!=='file')c.setAttribute('value',el.value)
    c.toggleAttribute('checked',el.checked)
  }else if(el instanceof HTMLTextAreaElement)c.textContent=el.value
  else if(el instanceof HTMLOptionElement)c.toggleAttribute('selected',el.selected)
}

function imageCopy(el,c,pending) {
  el=originals.get(el)??el
  if(el instanceof HTMLCanvasElement) {
    const img=document.createElement('img')
    for(const {name,value} of c.attributes)img.setAttribute(name,value)
    const s=getComputedStyle(el)
    img.style.cssText+=';display:'+s.display+';width:'+s.width+';height:'+s.height+';vertical-align:'+s.verticalAlign
    try {img.src=el.toDataURL()}catch{img.style.visibility='hidden'}
    c.replaceWith(img)
    return
  }
  const url=el.currentSrc||el.src
  c.removeAttribute('srcset')
  c.loading='eager'
  if(url.startsWith('data:'))c.src=url
  else if(kept.has(url))c.src=kept.get(url)
  else if(!el.complete||!el.naturalWidth){
    const style=c.style.cssText
    c.style.cssText+=';visibility:hidden;width:'+el.offsetWidth+'px;height:'+el.offsetHeight+'px'
    c.removeAttribute('src')
    // A page written this moment: its pictures are on the device, so they are given a moment too.
    if(url)pending.push(Promise.race([new Promise(done=>setTimeout(done,80)),inlineAsset(url).then(data=>{
      if(data==='data:,')return
      kept.set(url,data);c.src=data;c.style.cssText=style
    }).catch(()=>{})]))
  }
  else {
    // Already decoded images only. Never wait on a second network request.
    const tmp=document.createElement('canvas')
    tmp.width=el.naturalWidth;tmp.height=el.naturalHeight
    try {
      tmp.getContext('2d').drawImage(el,0,0)
      c.src=tmp.toDataURL()
      kept.set(url,c.src)
    } catch {c.removeAttribute('src');c.style.visibility='hidden'}
  }
}

function pinScroll(el,copy,copies) {
  const x=el.scrollLeft,y=el.scrollTop
  if(!x&&!y)return
  copy.style.overflow='hidden'
  for(const child of el.children) {
    const c=copies.get(child)
    if(getComputedStyle(child).position==='sticky'){
      // A sticky child has already been clamped by layout. offsetTop is
      // measured at that clamped position in a positioned scroll viewport.
      const rect=child.getBoundingClientRect(), box=el.getBoundingClientRect()
      const s=box.width/el.offsetWidth
      c.style.position='relative'
      c.style.inset='auto'
      let natural=0
      for(let prev=child.previousElementSibling;prev;prev=prev.previousElementSibling)
        natural+=prev.offsetHeight
      const dy=(rect.top-box.top)/s-el.clientTop-parseFloat(getComputedStyle(el).paddingTop)-natural
      c.style.translate='0 '+dy+'px'
      c.style.zIndex='1'
    }else c.style.translate=-x+'px '+(-y)+'px'
  }
}

// A prepared print leaves holes in the ink for the game's animated image
// layers. Sample those at the tap, without invalidating all the other ink.
const moving='[data-turn-live]'
function liveInk(job,page) {
  const pictures=page.querySelectorAll('[data-turn-live] img, img[data-turn-live]')
  if(!pictures.length)return null
  const out=document.createElement('canvas')
  out.width=job.box.width; out.height=job.box.height
  const ctx=out.getContext('2d')
  ctx.scale(job.box.scale,job.box.scale)
  function place(el) {
    if(el===page || !el)return
    place(el.offsetParent)
    const cs=getComputedStyle(el)
    ctx.translate(el.offsetLeft,el.offsetTop)
    if(cs.transform!=='none'){
      const [ox,oy]=cs.transformOrigin.split(' ').map(parseFloat)
      ctx.translate(ox,oy)
      ctx.transform(...new DOMMatrix(cs.transform).toFloat64Array().filter((_,i)=>[0,1,4,5,12,13].includes(i)))
      ctx.translate(-ox,-oy)
    }
    if(!(el instanceof HTMLImageElement)&&(cs.overflow==='hidden'||cs.overflow==='auto'||cs.overflow==='clip')){
      ctx.beginPath();ctx.rect(0,0,el.offsetWidth,el.offsetHeight);ctx.clip()
    }
    ctx.translate(el.clientLeft-el.scrollLeft,el.clientTop-el.scrollTop)
    ctx.globalAlpha*=Number(cs.opacity)
  }
  for(const img of pictures) {
    if(!img.complete||!img.naturalWidth||!img.offsetWidth||getComputedStyle(img).visibility==='hidden')continue
    ctx.save()
    place(img)
    const s=getComputedStyle(img)
    ctx.drawImage(img,0,0,parseFloat(s.width),parseFloat(s.height))
    ctx.restore()
  }
  return out
}

async function printPage(page,box,css) {
  const copy=page.cloneNode(true)
  const live=[page,...page.querySelectorAll('*')]
  const nodes=[copy,...copy.querySelectorAll('*')]
  const copies=new Map(live.map((n,i)=>[n,nodes[i]]))
  const requests=[]
  const defs=document.createElementNS('http://www.w3.org/2000/svg','svg')
  defs.setAttribute('style','position:absolute;width:0;height:0')
  const ids=new Set()
  for(const el of live){
    const c=copies.get(el)
    if(el.hasAttribute('style'))c.style.cssText=viewportUnits(c.style.cssText)
    if(el.matches(moving))c.style.setProperty('opacity','0','important')
    if(el.closest(moving))continue
    freezeControl(el,c)
    pinScroll(el,c,copies)
    if(el instanceof HTMLImageElement||el instanceof HTMLCanvasElement)imageCopy(el,c,requests)
    if(el instanceof SVGUseElement){
      const href=el.href.baseVal
      if(href.startsWith('#')&&!ids.has(href)){
        ids.add(href)
        const source=document.getElementById(href.slice(1))
        if(source&&!page.contains(source))defs.append(source.cloneNode(true))
      }
    }
  }
  freezeAnimations(page,copies)
  let holder=copy
  for(let a=page.parentElement;a && a!==document.documentElement;a=a.parentElement){
    const outer=a.cloneNode(false)
    outer.removeAttribute('hidden')
    // Preserve selector ancestry without printing the cover or its
    // ::after brass into each page. Keep pseudo-elements on the page.
    outer.setAttribute('data-turn-wrapper','')
    outer.style.cssText+=';position:absolute!important;inset:0!important;margin:0!important;padding:0!important;border:0!important;width:100%!important;height:100%!important;background:transparent!important;transform:none!important;display:block!important;opacity:1!important;outline:none!important;box-shadow:none!important;border-radius:0!important;'
    outer.append(holder)
    holder=outer
  }
  const style=document.createElement('style')
  const styles=css!==undefined ? [embedCSS(css,document.baseURI,requests)]
    : Array.from(document.styleSheets, sheet => {
      if(sheet.disabled || sheet.media.length&&!matchMedia(sheet.media.mediaText).matches)return {css:''}
      return embedCSS(sheetText(sheet.cssRules),sheet.href||document.baseURI,requests)
    })
  if(requests.length)await Promise.all(requests)
  style.textContent=styles.map(s=>s.css).join('\n')+'\n*{animation:none!important;transition:none!important}'
    +'[data-turn-wrapper]::before,[data-turn-wrapper]::after{content:none!important}'
  holder.prepend(style,defs)
  const {width,height,w,h,scale}=box
  const html=new XMLSerializer().serializeToString(holder)
  const img=new Image()
  const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><foreignObject width="'+w+'" height="'+h+'" transform="scale('+scale+')">'+html+'</foreignObject></svg>'
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
  await img.decode()
  const print=document.createElement('canvas')
  print.width=width
  print.height=height
  print.getContext('2d').drawImage(img,0,0)
  return print
}

const columns=96, rows=16
function renderer() {
  const canvas = document.createElement('canvas')
  const gl = canvas.getContext('webgl2',{alpha:true,antialias:true,depth:false,preserveDrawingBuffer:true})
  if (!gl) return null
  const program = gl.createProgram()
  function add(type,code) {
    const sh = gl.createShader(type)
    gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+code)
    gl.compileShader(sh)
    gl.attachShader(program,sh)
    gl.deleteShader(sh)
  }
  add(gl.VERTEX_SHADER,`
    layout(location=0) in vec2 xy;
    layout(location=1) in vec2 uv;
    layout(location=2) in float angle;
    out vec2 st;
    layout(location=3) in float gap;
    out float a;
    out float under;
    void main(){
      st=uv;
      a=angle;
      under=gap;
      gl_Position=vec4(xy,0.,1.);
    }`)
  add(gl.FRAGMENT_SHADER,`
    uniform sampler2D ink;
    uniform vec2 size;
    uniform vec4 above;
    uniform sampler2D contacts;
    uniform vec4 binding; // hinge x, top y, device pixels per unit, cover inset
    uniform float phase;
    uniform bool nativeFlat;
    in vec2 st;
    in float a;
    in float under;
    out vec4 color;
    void main(){
      float lit=sin(a);
      vec4 print=texture(ink,st);
      float x=(gl_FragCoord.x-binding.x)/binding.z;
      float y=(binding.y-gl_FragCoord.y)/binding.z;
      float contact=0.;
      if(x<20. && y>=0. && y<size.y)
        contact=textureLod(contacts,vec2(y/size.y,.5),0.).r;
      if (gl_FrontFacing){
        // Dissolve the printed contour before its projection becomes
        // narrower than a sample. The back has no coloured outline.
        float edge=(1.-st.x)*size.x;
        float fade=smoothstep(.74,1.37,a)*(1.-smoothstep(1.,3.,edge));
        print.rgb=mix(print.rgb,vec3(.99,.954,.86)*print.a,fade);
        float lip=(1.-smoothstep(.0,.11,under))*smoothstep(.01,.14,1.-st.x);
        color=vec4(print.rgb*(1.-vec3(.19,.22,.25)*lit*lit-vec3(.095,.11,.12)*lip),print.a);
        if(nativeFlat)color*=smoothstep(.003,.09,a);
        // On an interrupted lift even flat ink may be printed. Keep
        // the original hardware visible through that blank margin.
        else color*=1.-smoothstep(0.,.41,contact)*(1.-smoothstep(14.,18.,x));
      } else {
        vec3 paper=mix(vec3(.974,.934,.840),vec3(.947,.878,.760),st.y);
        paper*=1.-vec3(.105,.125,.15)*pow(max(lit,0.),5.);
        // The reverse has no ink. Round the free corners analytically
        // instead of sampling the front's alpha at grazing angles.
        vec2 edge=vec2(1.-st.x,min(st.y,1.-st.y))*size;
        vec2 corner=max(vec2(8.)-edge,vec2(0.));
        float d=length(corner)-8.;
        float aa=clamp(fwidth(d),.45,2.);
        float opacity=1.-smoothstep(-aa*.5,aa*.5,d);
        // Until the crest passes the hinge the whole reverse is
        // visible. Then the cover occludes the inside of the loop.
        float seat=phase+.066*(st.y-.5);
        float behind=smoothstep(.82,.963,seat);
        float horizon=max(0.,(.841-phase)*size.x)-binding.w*behind;
        float feather=1./binding.z;
        opacity*=1.-smoothstep(horizon-feather,horizon,x)*smoothstep(.826,.845,phase);
        float rim=1.-smoothstep(0.,9.,abs(horizon-x));
        float roll=smoothstep(.68,.90,phase);
        paper*=1.-vec3(.12,.155,.185)*roll*(.4+.6*abs(lit));
        paper*=1.-roll*rim*(.12+.10*smoothstep(0.,1.,contact));
        color=vec4(paper*opacity,opacity);
      }
      float shadow=gl_FragCoord.x-above.x-above.y*gl_FragCoord.y;
      color.rgb*=1.-above.z*(1.-smoothstep(0.,above.w,shadow))*vec3(.17,.21,.24);
    }`)
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)){
    console.warn('Page shader unavailable',gl.getProgramInfoLog(program))
    return null
  }
  gl.useProgram(program)
  gl.frontFace(gl.CW)
  gl.enable(gl.BLEND)
  gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA)
  // One indexed surface. Adjacent cells share both vertices along a join.
  // Submit columns in page order so the curled edge covers earlier ink.
  const stride=6*(rows+1)
  const verts = new Float32Array(stride*(columns+1))
  for(let i=0;i<=columns;i++)for(let j=0;j<=rows;j++){
    verts[i*stride+j*6+2]=i/columns
    verts[i*stride+j*6+3]=j/rows
  }
  const ends=new Uint16Array(rows+1)
  const tris=[]
  for (let i=0;i<columns;i++) for(let j=0;j<rows;j++){
    const k=i*(rows+1)+j
    tris.push(k,k+rows+1,k+1,k+1,k+rows+1,k+rows+2)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array(tris),gl.STATIC_DRAW)
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER,verts.byteLength,gl.DYNAMIC_DRAW)
  for(let i=0;i<4;i++){
    gl.enableVertexAttribArray(i)
    gl.vertexAttribPointer(i,i>=2?1:2,gl.FLOAT,false,24,i===3?20:i*8)
  }
  const dims=gl.getUniformLocation(program,'size')
  const flat=gl.getUniformLocation(program,'nativeFlat')
  const above=gl.getUniformLocation(program,'above')
  const binding=gl.getUniformLocation(program,'binding')
  const phaseTime=gl.getUniformLocation(program,'phase')
  // A narrow lookup of distances to real loop centres. No hole artwork,
  // count limit or per-fragment loop. Only rebuilt on a layout change.
  const contactMap=gl.createTexture()
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,contactMap)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.uniform1i(gl.getUniformLocation(program,'contacts'),1)
  gl.activeTexture(gl.TEXTURE0)
  let lastHeight,lastRings
  function placeRings(h,rings){
    if(h===lastHeight&&rings===lastRings)return
    const values=new Uint8Array(h)
    for(const y of rings||[]){
      for(let i=Math.max(0,Math.floor(y-12));i<Math.min(h,y+12);i++)
        values[i]=Math.max(values[i],Math.round(255*clamp(1-Math.abs(i+.5-y)/12)))
    }
    gl.activeTexture(gl.TEXTURE1)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.R8,h,1,0,gl.RED,gl.UNSIGNED_BYTE,values)
    gl.activeTexture(gl.TEXTURE0)
    lastHeight=h
    lastRings=rings
  }
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true)
  const textures=[]
  // Keep only the active and landing sheets on the GPU.
  function upload(print,protectedSheets=[]) {
    let entry=textures.find(t=>t.print===print)
    if(entry)return entry
    if(textures.length>=2)entry=textures.find(e=>!protectedSheets.some(s=>s.texture===e))
    if(!entry){
      entry={texture:gl.createTexture()}
      textures.push(entry)
      gl.bindTexture(gl.TEXTURE_2D,entry.texture)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    }else{
      gl.bindTexture(gl.TEXTURE_2D,entry.texture)
    }
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,print)
    gl.generateMipmap(gl.TEXTURE_2D)
    entry.print=print
    return entry
  }
  const layer=document.createElement('div')
  layer.inert=true
  layer.style.cssText='position:absolute;inset:0;pointer-events:none;z-index:4'
  const shade=document.createElement('div'), pen=document.createElement('div')
  shade.style.cssText='position:absolute;inset:0;overflow:hidden;border-radius:0 9px 9px 0'
  pen.style.cssText='position:absolute;inset:0 -100% 0 -100%;will-change:transform;transform-origin:0 0;background:linear-gradient(90deg,transparent 28%,#391e0c47 33.333%,#44271328 36%,#46280f0a 42%,transparent 47%)'
  shade.append(pen)
  layer.append(shade,canvas)
  function layout(box,depth=box.h){
    const {width,height,pad,gutter,scale,x,y}=box
    if(canvas.width!==width+gutter)canvas.width=width+gutter
    if(canvas.height!==height+2*pad)canvas.height=height+2*pad
    canvas.style.cssText='position:absolute;left:'+x+'px;top:'+y+'px;width:'+canvas.width/scale+'px;height:'+canvas.height/scale+'px'
    shade.style.height=Math.max(box.h,depth)+'px'
    shade.style.maskImage=depth>box.h?
      'linear-gradient(black '+(box.h-14)+'px,transparent '+depth+'px)':''
    gl.viewport(0,0,canvas.width,canvas.height)
  }
  function plot(sheet,t,other,cut,cast=true){
    gl.uniform1i(flat,cut?1:0)
    const {w,h,gutter,pad,width:px,height:py,scale}=sheet.box
    const {cover=13,rings}=sheet.binding||{}
    placeRings(h,rings)
    gl.uniform4f(binding,gutter,canvas.height-pad,scale,cover)
    gl.uniform1f(phaseTime,t)
    gl.bindTexture(gl.TEXTURE_2D,sheet.texture.texture)
    gl.uniform2f(dims,w,h)
    gl.uniform4fv(above,other||[0,0,0,1])
    // A travelling wave of tangent angles. Integrate along the material
    // instead of scaling the page. The lower corner starts a little sooner.
    const phase=t+.42*t*(1-t)
    const roll=ease((t-.58)/.26)
    const center=1.31*(1-phase)-.14*roll
    const width=.31*(1-.8*roll)
    const turn=Math.PI*(.735+.265*ease((t-.4)/.6))
    const swing=turn+(Math.PI-turn)*roll
    const tilt=.054*ease(t/.24)*(1-ease((t-.42)/.34))
    // The flat material is still the original DOM. Clip a little past
    // the shader's blend zone so the two surfaces never leave a gap.
    const end=(center-.69*width)*w
    cut?.(end+.5*h*tilt,end-.5*h*tilt)
    // Skip already-flat columns. At the other end stop each row
    // at the outside tangent and collapse any remaining triangles.
    const first=cut?Math.max(0,Math.floor(columns*(center-width-.5*h*tilt/w))):0
    const dx=w/columns,tailX=dx*Math.cos(swing),tailZ=dx*Math.sin(swing)
    const cw=canvas.width,ch=canvas.height
    let top=0, bottom=0, rise=0, last=first
    for(let j=0;j<=rows;j++){
      const v=j/rows, shift=(v-.5)*h*tilt/w
      const start=(center-width-shift)*columns, rate=1/(2*width*columns)
      // A second bend takes the free end around the outside and
      // underneath. Stop tessellating at its left silhouette. Nothing
      // on the far side of that tangent faces the viewer.
      const seat=t+.066*(v-.5)
      const radius=.17*w*(1-ease((seat-.60)/.365))**1.42
      const limit=-cover-radius
      const arc=Math.min(24,radius+cover*.5)
      let x=first*dx,z=0,crest=x
      let stop=columns
      for(let i=first;i<=columns;i++){
        const u=i/columns
        const s=(i-start)*rate
        if(i>first){
          const mid=s-.5*rate
          if(mid>=1){x+=tailX;z+=tailZ}
          else if(mid<=0)x+=dx
          else {
            const a=swing*mid*mid*(3-2*mid)
            x+=dx*Math.cos(a)
            z+=dx*Math.sin(a)
          }
        }
        let projected=x, tangent=swing*ease(s), lift=z, bend=0
        if(x<limit+arc){
          bend=clamp((limit+arc-x)/(Math.PI*.5*arc))
          projected=limit+arc*(1-Math.sin(bend*Math.PI*.5))
          tangent+=(1.5*Math.PI-tangent)*bend
          lift=z*(1-bend)
        }
        const y=h*v + (1-v)*(tilt*(projected-w*u)-.15*lift)
          + (1-2*v)*bend*Math.min(8,radius*.9)
        const k=i*stride+j*6
        verts[k]=2*(gutter+px*(projected/w))/cw-1
        verts[k+1]=1-2*(pad+py*(y/h))/ch
        verts[k+4]=tangent
        crest=Math.max(x,crest)
        if(bend===1){stop=i;break}
      }
      ends[j]=stop
      last=Math.max(last,stop)
      const shadow=ease((crest-x)/(.065*w))
      const gap=x/w+gutter/px+.2*(1-shadow)
      for(let k=first*stride+j*6;k<(stop+1)*stride;k+=stride){
        verts[k+5]=gap-(verts[k]+1)*cw/(2*px)
      }
      if(j===0)top=crest
      if(j===rows)bottom=crest
      if(j===rows/2)rise=z
    }
    for(let j=0;j<=rows;j++){
      const end=ends[j]*stride+j*6
      for(let k=end+stride;k<(last+1)*stride;k+=stride){
        verts[k]=verts[end]
        verts[k+1]=verts[end+1]
        verts[k+4]=verts[end+4]
        verts[k+5]=verts[end+5]
      }
    }
    sheet.edge=bottom
    const opacity=ease(rise/(.32*w))*ease(top/(.24*w))
    const slope=(bottom-top)/h
    if(cast&&!other){
      pen.style.transform='matrix(1,0,'+slope+',1,'+top+',0)'
      pen.style.opacity=opacity
    }
    gl.bufferSubData(gl.ARRAY_BUFFER,4*first*stride,verts,first*stride,(last-first+1)*stride)
    gl.drawElements(gl.TRIANGLES,6*rows*(last-first),gl.UNSIGNED_SHORT,12*rows*first)
    return [gutter+(bottom+pad*slope)*px/w,-slope,opacity,px*.36]
  }
  function draw(sheet,t,leaves,cut) {
    gl.clear(gl.COLOR_BUFFER_BIT)
    // Arrivals settle on the exposed page, departures pass over the
    // new curl. The oldest departure remains uppermost on a third tap.
    const out=leaves?.findLast(s=>!s.back)
    let arriving=false
    if(leaves)for(const s of leaves)if(s.back){
      plot(s,s.t,null,null,!arriving)
      arriving=true
    }
    if(sheet)plot(sheet,t,out?.shadow,arriving?null:cut,!arriving)
    // On a third tap, carry the outer sheet's shadow on the leaf
    // between it and the active page as that leaf leaves the DOM.
    const outer=leaves?.find(s=>!s.back)
    if(outer)for(let i=leaves.length-1;i>=0;i--){
      const s=leaves[i]
      if(!s.back)s.shadow=plot(s,s.t,s===outer?null:outer.shadow)
    }
  }
  // Extra textures are needed only while multiple leaves overlap.
  function trim(){
    while(textures.length>2)gl.deleteTexture(textures.pop().texture)
  }
  return {layer,gl,layout,upload,draw,trim}
}

function bookFor(stack) {
  if(!books.has(stack))books.set(stack,{gpu:renderer(),prints:new WeakMap(),css:new WeakMap(),focus:new WeakMap()})
  return books.get(stack)
}

function signature(page) {
  const parts=[]
  for(const el of [page,...page.querySelectorAll('*')]){
    if(el.scrollTop||el.scrollLeft)parts.push(el.scrollLeft,el.scrollTop)
    if(el instanceof HTMLInputElement||el instanceof HTMLTextAreaElement||el instanceof HTMLSelectElement)
      parts.push(el.value,el.checked,el.selectedIndex)
  }
  return JSON.stringify(parts)
}

function prime(book,stack,job) {
  if(book.turn||!stack.isConnected)return
  const gpu=book.gpu
  const sheet={box:job.box,texture:gpu.upload(job.image)}
  if(book.warm)return
  gpu.layout(job.box)
  // A nearly transparent connected draw exercises the real compositor,
  // including the back face, the live viewport, blending and mip levels.
  gpu.layer.style.opacity='.004'
  stack.append(gpu.layer)
  book.warm=true
  let i=0
  function exercise(){
    if(book.turn||!gpu.layer.isConnected)return
    if(i===6){
      gpu.layer.remove()
      gpu.layer.style.opacity=''
      return
    }
    gpu.draw(sheet,[.03,.2,.32,.43,.62,.84][i++],null,()=>{})
    requestAnimationFrame(exercise)
  }
  exercise()
}

/** Optional. Start a print after mounting. Reuse static ink and reprint
 * changed pages in idle time. Calls don't have to await the returned promise.
 * Mark transparent, absolute-positioned portrait layers with data-turn-live. */
export function preparePage(page,css) {
  if(media.matches||!page.isConnected||!page.offsetWidth)return
  const stack=page.parentElement
  const book=bookFor(stack)
  if(!book.gpu)return
  if(css!==undefined)book.css.set(page,css)
  const last=book.prints.get(page)
  last?.disconnect()
  const box=geometry(page)
  const job={box,stamp:signature(page)}
  book.prints.set(page,job)
  const changed=r=>!(r.target===page&&['style','inert','tabindex'].includes(r.attributeName)) &&
    !(r.target.nodeType===1?r.target:r.target.parentElement)?.closest(moving)
  const observer=new MutationObserver(records=>{
    if(records.some(changed))invalidate()
  })
  function invalidate(event){
    if(event?.target?.closest?.(moving))return
    job.dirty=true
    if(job.pending)return
    job.pending=true
    const refresh=()=>{
      job.pending=false
      if(book.prints.get(page)!==job||!page.isConnected||!page.offsetWidth)return
      if(book.turn){job.pending=true;setTimeout(refresh,100);return}
      preparePage(page)
    }
    if(window.requestIdleCallback)requestIdleCallback(refresh,{timeout:80})
    else setTimeout(refresh,0)
  }
  const events=['input','change','scrollend','load','error']
  for(const e of events)page.addEventListener(e,invalidate,true)
  observer.observe(page,{childList:true,subtree:true,characterData:true,attributes:true})
  job.disconnect=()=>{
    observer.disconnect()
    for(const e of events)page.removeEventListener(e,invalidate,true)
  }
  job.valid=()=>!job.dirty&&!observer.takeRecords().some(changed)&&
    job.box.key===geometry(page).key&&job.stamp===signature(page)
  job.ready=printPage(page,box,book.css.get(page))
  job.ready.then(image=>{
    job.image=image
    if(book.prints.get(page)===job&&page.isConnected)prime(book,stack,job)
  },err=>{
    job.dirty=true
    console.warn('Page print unavailable',err)
  })
  return job.ready
}

function transferFocus(book,oldPage,newPage,back) {
  if(oldPage.contains(document.activeElement))book.focus.set(oldPage,document.activeElement)
  const saved=back&&book.focus.get(newPage)
  const target=saved&&newPage.contains(saved)&&!saved.disabled ? saved :
    newPage.querySelector('[aria-current="page"]') || newPage.querySelector('h2') || newPage.querySelector('h1,[role="heading"]') || newPage
  if(target.tabIndex<0&&!target.hasAttribute('tabindex'))target.tabIndex=-1
  target.focus({preventScroll:true})
}

/** Field notes footer. Supply the hinge x and shelf line y relative to
 * the footer wrapper, and the width of a grid page, in CSS pixels. */
export function footerState(turn,grids,{left=22,line=804,width=366}={}) {
  const toGrid=grids.includes(turn.to)
  // The first returning leaf covers the retained detail. Until it lands,
  // the newest sheet may still be waiting to lift or be another grid.
  const landing=turn.active&&turn.base&&!grids.includes(turn.base)
    &&turn.leaves.find(s=>s.back)
  if(!turn.active||(!landing&&grids.includes(turn.from)===toGrid))
    return {hidden:!toGrid,cssText:'',label:null,arrow:null,edge:null}

  const sheet=landing||turn.sheet
  const edge=left+(sheet?.edge??(landing||toGrid?0:width))
  const scale=width/366
  const at=x=>left+(x-22)*scale+'px'
  const reach=22+(edge-left)/scale
  const kids=ease((reach-83)/80), recipes=ease((reach-168)/108), comp=ease((reach-260)/118)
  const ink=a=>'rgba(0,0,0,'+a+')'
  const y=line-1+'px'
  const clip='polygon(0 0,'+edge+'px 0,'+edge+'px '+y+',100% '+y+',100% 100%,0 100%)'
  const cssText='z-index:1;clip-path:'+clip+';mask-image:linear-gradient(90deg,'+
    ink(kids)+' '+at(141)+','+ink(recipes)+' '+at(148)+' '+at(245)+','+ink(comp)+' '+at(251)+')'
  return {hidden:false,cssText,edge,label:ease((120-reach)/45),arrow:ease((322-reach)/74)}
}

/** Mount next and restore its scroll position first. The old node is consumed.
 * Call finish() before hiding the book. No input ever waits for a print.
 * binding.cover is the distance from hinge to left cover edge. Supply a
 * fresh binding.rings array of centre y positions from page top on layout
 * changes. Both are local CSS pixels, before any viewport scaling. */
export function turnPage(oldPage,newPage,direction='forward',duration=350,binding) {
  const stack=newPage.parentElement
  const book=bookFor(stack),gpu=book.gpu
  const previous=book.turn
  const reverse=direction==='back'
  const resume=previous?.from===newPage&&previous.to===oldPage&&previous.direction!==direction
  const elapsed=resume?(reverse?1-previous.phase:previous.phase):0
  // Transfer still-moving leaves, including their elapsed landing time.
  // A return also needs the page that was visible to its right.
  const leaves=previous?.leaves||[]
  let base=previous?.base
  if(previous?.sheet&&!resume&&!previous.reseating){
    const back=previous.direction==='back'
    const t=previous.phase
    if(back?t>0:t<1){
      if(back)base??=previous.from
      leaves.push({...previous.sheet,t,back,initial:t,age:0,span:back&&!reverse?50:75})
    }
  }
  if(previous)previous.finish(base===previous.from?base:newPage,true)
  function release(){
    if(base&&base!==newPage&&base!==oldPage){
      base.inert=false
      base.remove()
    }
    base=null
  }
  if(!leaves.some(s=>s.back))release()
  if(base&&base!==newPage)base.inert=true
  newPage.inert=false
  transferFocus(book,oldPage,newPage,reverse)
  if(media.matches||!(duration>0)||!stack.clientWidth||!gpu||gpu.gl.isContextLost()){
    release()
    oldPage.remove()
    return {active:false,to:newPage,finish(){}}
  }
  const face=reverse?newPage:oldPage
  const cached=book.prints.get(face)
  const animations=face.getAnimations({subtree:true})
  const running=animations.filter(a=>a.playState==='running')
  for(const a of running)a.pause()
  if(!cached?.valid()||face.querySelector('canvas')||animations.some(a=>!a.effect?.target?.closest(moving)))
    preparePage(face)
  const job=book.prints.get(face)
  const ink=liveInk(job,face)
  const under=reverse?oldPage:newPage
  const mask=face.style.maskImage, z=face.style.zIndex
  const faceOpacity=face.style.opacity, underOpacity=under.style.opacity
  oldPage.inert=true
  face.style.zIndex=2
  newPage.style.opacity=0
  // A paint mask leaves the returning page's entire hit area live.
  function cut(top,bottom){
    const {w,h}=job.box
    const full=bottom>=w, none=top<=0
    const slope=(top-bottom)/h
    const dist=top/Math.sqrt(1+slope*slope)
    face.style.maskImage=full||none ? mask :
      'linear-gradient('+(Math.PI/2+Math.atan(slope))+'rad,#000 '+dist+'px,transparent '+dist+'px)'
    face.style.opacity=none?0:faceOpacity
    under.style.opacity=full?0:underOpacity
  }
  let frame,start,depth
  const handle=book.turn={active:true,finish,from:oldPage,to:newPage,direction,progress:elapsed,phase:reverse?1-elapsed:elapsed,leaves,base}
  // Back then forward uses the very same leaf. Seat it once and lift
  // it again, with both motions inside this turn's original deadline.
  const reseat=base&&!reverse&&!resume?Math.max(...leaves.filter(s=>s.back).map(s=>s.span-s.age)):0
  for(const s of leaves)s.offset=s.age
  function finish(keep,handoff=false){
    if(!handle.active)return
    handle.active=false
    if(!handoff){
      release()
      gpu.trim()
    }
    cancelAnimationFrame(frame)
    media.removeEventListener('change',finish)
    if(oldPage!==keep)oldPage.remove()
    oldPage.inert=false
    face.style.maskImage=mask
    face.style.zIndex=z
    face.style.opacity=faceOpacity
    under.style.opacity=underOpacity
    for(const a of running)if(a.playState==='paused')a.play()
    gpu.layer.remove()
    book.turn=null
  }
  function tick(now){
    const p=handle.progress=clamp(elapsed+Math.max(0,now-start)/duration)
    if(!stack.isConnected||newPage.parentElement!==stack||gpu.gl.isContextLost())return finish()
    const ms=Math.max(0,now-start)
    for(let i=leaves.length-1;i>=0;i--){
      const s=leaves[i]
      s.age=s.offset+ms
      const k=clamp(s.age/s.span)
      s.t=s.initial+((s.back?0:1)-s.initial)*k
      if(k>=1)leaves.splice(i,1)
    }
    if(p>=1&&!leaves.length)return finish()
    if(base&&!leaves.some(s=>s.back)){
      release()
      handle.base=null
      gpu.layout(job.box,depth)
    }
    if(base){
      face.style.opacity=under.style.opacity=0
      base.style.opacity=''
    }
    const t=handle.phase=reverse?1-p:reseat?p*ease((ms-reseat)/80):p
    handle.reseating=!!(base&&(reseat||p>=1))
    gpu.draw(handle.reseating?null:handle.sheet,t,leaves,cut)
    // Don't composite a transparent canvas while all the paper is
    // natively painted or has passed beyond the edge of the display.
    gpu.layer.style.opacity=leaves.length?'':String(ease(t/.015)*ease((1-t)/.012))
    handle.drawn?.()
    frame=requestAnimationFrame(tick)
  }
  function begin(){
    if(!handle.active)return
    const image=ink||job.image
    if(ink){
      const ctx=ink.getContext('2d')
      ctx.resetTransform()
      ctx.globalCompositeOperation='destination-over'
      ctx.drawImage(job.image,0,0)
    }
    depth=under.offsetHeight
    gpu.layout(job.box,Math.max(depth,base?.offsetHeight??0))
    handle.sheet={texture:gpu.upload(image,leaves),box:job.box,binding}
    gpu.layer.style.opacity=''
    stack.append(gpu.layer)
    start=performance.now()
    tick(start)
    start=performance.now()
  }
  media.addEventListener('change',finish)
  if(job.image)begin()
  else {
    if(leaves.length){
      if(base){oldPage.style.opacity=0;base.style.opacity=''}
      gpu.layer.style.opacity=''
      stack.append(gpu.layer)
      gpu.draw(null,0,leaves)
    }
    job.ready.then(begin,finish)
  }
  return handle
}

