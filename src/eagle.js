import './eagle.css'

// Frontal, heraldic golden eagle. Local coordinates are centred on the breast.
// A single timeline drives shoulders, wrists, feather tips and the logo facets.
const mix=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.max(0,Math.min(1,t))
function ease(a,b,t){
  const u=clamp((t-a)/(b-a))
  return u*u*(3-2*u)
}
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t))
const TAU=Math.PI*2
const reduce=matchMedia('(prefers-reduced-motion: reduce)')
const link=document.querySelector('.brand')
const mark=link.querySelector('img')
const canvas=document.createElement('canvas')
canvas.className='flight'
canvas.setAttribute('aria-hidden','true')
const g=canvas.getContext('2d')
const navy='#150d26',cream='#fff0b0'
function poly(points,fill,line=navy,weight=1){
  g.beginPath()
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
  g.closePath()
  g.fillStyle=fill;g.fill()
  if(weight){g.lineWidth=weight;g.strokeStyle=line;g.stroke()}
}
function metal(x,y,u,v){
  const gradient=g.createLinearGradient(x,y,u,v)
  ;['#b96412','#ffce60','#fff0ad','#b46915','#f7bc47','#ffeda9'].forEach((c,i)=>gradient.addColorStop(i/5,c))
  return gradient
}
function circle(x,y,r,fill,line,width=1){
  g.beginPath();g.arc(x,y,r,0,TAU)
  if(fill){g.fillStyle=fill;g.fill()}
  if(line){g.lineWidth=width;g.strokeStyle=line;g.stroke()}
}
function wing(t,m){
  // The elbow leads the wingtip. Distal feathers lag behind the wrist.
  const beat=TAU*(1.46*t-.095*t*t)
  const lift=Math.cos(beat)*.66+.36
  const joint=[104,-26-47*lift]
  const shoulder=[14,-8]
  const gold=metal(0,0,265,-58)
  const end=[108,-79],inside=[53,-61],base=[0,82],notch=[0,28]
  const section=(k)=>blend(shoulder,joint,k)
  const toV=(u,v)=>blend(blend(notch,inside,u),blend(base,end,u),v)
  // Inner secondaries
  for(let i=0;i<10;i++){
    const u=i/10
    const a=section(u),b=section(u+.14)
    const tip=[31+123*u,91-48*u-60*u*lift]
    const edge=[tip[0]-12,tip[1]-4]
    const pts=[a,b,tip,edge]
    const target=[toV(u*.66,0),toV((u+.102)*.66,0),toV((u+.102)*.66,1),toV(u*.66,1)]
    poly(pts.map((p,j)=>blend(p,target[j],m)),gold,navy,1.8*(1-m))
    poly([a,b,edge].map((p,j)=>blend(p,target[[0,1,3][j]],m)),'#fff2b956',navy,0)
  }
  // Individually tapered primary flight feathers
  for(let i=8;i>=0;i--){
    const u=i/9
    const fan=Math.cos(beat-.55-u*.3)
    const length=203-85*u
    const angle=-.36+1.24*u-.41*fan
    const root=[joint[0]-22*u,joint[1]+17*u]
    const tip=[joint[0]+Math.cos(angle)*length,joint[1]+Math.sin(angle)*length*.77]
    const dx=Math.sin(angle)*11,dy=-Math.cos(angle)*11
    const mid=blend(root,tip,.6)
    const points=[root,[mid[0]+dx,mid[1]+dy],tip,[mid[0]-dx*1.12,mid[1]-dy*1.12],[root[0]-9,root[1]+14]]
    const a=1-u*.34,b=a-.039
    const target=[toV(b,0),toV(a,0),toV(a,1),toV(b,1),toV(b,.6)]
    const p=points.map((q,j)=>blend(q,target[j],m))
    poly(p,metal(...root,...tip),navy,1.4*(1-m))
    poly([p[0],p[1],p[2]],'#fffac473',navy,0)
    poly([p[0],p[2],p[3]],'#63270757',navy,0)
  }
  // Coverts and raised leading edge
  const crown=[joint[0]+23,joint[1]-14]
  const leading=[[5,-13],[45,-34-14*lift],crown,[joint[0]+33,joint[1]+8],[90,joint[1]+47],[25,44]]
  const bevel=[notch,inside,end,[69,-50],base,base]
  poly(leading.map((p,i)=>blend(p,bevel[i],m)),gold,navy,1.4*(1-m))
  g.save()
  g.globalAlpha*=1-m
  for(let row=1;row>=0;row--){
    for(let i=8;i>=0;i--){
      const k=i/9
      const [x,y]=section(k)
      const h=y+row*18-6
      poly([[x,h],[x+14,h-5-lift*4],[x+26,h+7],[x+14,h+24],[x+3,h+14]],metal(x,h,x+15,h+22),navy,1.3)
      poly([[x+5,h+4],[x+14,h+1],[x+16,h+17]],'#5d2d62',navy,0)
    }
  }
  g.restore()
}
function eagle(t,m){
  const gold=metal(-37,-34,51,43)
  g.save();g.scale(1-m*.94,1-m*.8);g.globalAlpha*=1-m
  for(let j=-4;j<=4;j++){
    g.save();g.rotate(j*.077)
    const h=143-5*Math.abs(j)
    poly([[-4,27],[4,27],[7,h-8],[0,h],[-7,h-8]],metal(0,37,0,h))
    poly([[-6,h-26],[6,h-26],[6,h-20],[-6,h-20]],navy)
    g.restore()
  }
  g.restore()
  for(const sign of [-1,1]){
    g.save();g.scale(sign,1);wing(t,m);g.restore()
  }
  // Shield breast closes into the inner gemstone of the V.
  poly([[-37,-20],[0,-6],[37,-20],[26,36],[0,85],[-26,36]].map((p,i)=>blend(p,[[-37,-56],[0,-44],[37,-56],[20,-26],[0,7],[-20,-26]][i],m)),gold,navy,1-m)
  g.save();g.globalAlpha*=1-m
  for(let i=0;i<3;i++){
    const y=31+i*11,w=25-i*4
    poly([[-w,y],[0,y+14],[w,y],[0,y+22]],gold)
  }
  circle(0,11,29,navy,gold,4)
  for(let i=0;i<12;i++){
    g.save();g.translate(0,11);g.rotate(i*TAU/12)
    poly([[-4,15],[0,6],[4,15],[0,26]],i%2?'#e79226':cream,navy,.6)
    g.restore()
  }
  circle(0,11,7,'#7644ca',cream,2)
  // Hooked beak and swept nape
  g.translate(0,-m*26)
  poly([[-30,-12],[-18,-35],[-34,-31],[-21,-51],[-31,-49],[-12,-69],[2,-74],[21,-70],[32,-56],[17,-40],[21,-20],[0,-9],[-14,-19]],metal(-28,-65,30,-21),navy,2)
  poly([[17,-57],[34,-56],[45,-47],[46,-34],[38,-42],[19,-40],[5,-34]],gold,navy,2)
  poly([[-16,-60],[27,-56],[14,-46],[6,-46]],navy)
  circle(13,-52,3.8,cream);circle(14,-52,1.9,navy)
  poly([[-24,-49],[1,-41],[-6,-35]],'#633311',navy,0)
  poly([[-16,-35],[8,-33],[0,-21]],'#8b4219',navy,0)
  g.restore()
}

let frame=0,started=0,box,w,h
function size(){
  w=innerWidth;h=innerHeight
  const density=Math.min(2,devicePixelRatio)
  canvas.width=w*density;canvas.height=h*density
  g.setTransform(density,0,0,density,0,0)
  box=mark.getBoundingClientRect()
}
function finish(){
  cancelAnimationFrame(frame);frame=0
  canvas.remove();link.classList.remove('in-flight')
  removeEventListener('resize',size)
}
function render(now){
  const t=(now-started)/1000
  if(t>3.9||reduce.matches){finish();return}
  g.clearRect(0,0,w,h)
  const enter=ease(0,1.32,t),run=ease(2.14,3.55,t)
  const morph=ease(2.04,2.88,t)
  const x=mix(w*(.12+.38*enter),box.left+box.width/2,run)
  const y=mix(h*(.55-.14*enter),box.top+box.height/2,run)-Math.sin(run*Math.PI)*h*.125+Math.sin(7*t)*6*(1-run)
  const span=Math.min(w*.8,h*.74,650)
  const scale=mix(span/600*(.17+.83*enter),box.width/220,run*run)
  const veil=(1-ease(1.72,3.18,t))
  g.fillStyle='rgba(4,5,20,'+.97*veil+')';g.fillRect(0,0,w,h)
  const r=span*.87
  const glow=g.createRadialGradient(x,y,0,x,y,r)
  glow.addColorStop(0,'rgba(118,53,179,'+.64*veil+')')
  glow.addColorStop(1,'rgba(35,12,70,0)')
  g.fillStyle=glow;g.fillRect(0,0,w,h)
  g.save()
  g.globalAlpha=veil*enter
  for(let i=0;i<3;i++)circle(x,y,span*(.426+i*.013),null,'#f8cb6940',i===1?1:.5)
  for(let j=0;j<96;j++){
    const a=TAU*j/96+t*.095
    circle(x+Math.cos(a)*span*.408,y+Math.sin(a)*span*.408,j%8? .7:2,'#ffd978ac')
  }
  g.restore()
  for(let i=0;i<94;i++){
    const u=(i*.618+t*.25)%1
    const a=i*2.39
    g.globalAlpha=Math.sin(u*Math.PI)*.82*(1-run)
    circle(x+Math.cos(a)*span*u*.87-run*u*w*.25,y+Math.sin(a)*span*u*.54+run*u*h*.12,1+(i%3)*.42,i%4?'#ffe9a8':'#ddacff')
  }
  g.save()
  g.globalAlpha=ease(0,.35,t)*(1-ease(3.43,3.72,t))
  g.translate(x,y)
  g.rotate(-.27*(1-enter)-.14*Math.sin(run*Math.PI))
  g.scale(scale,scale)
  eagle(t,morph)
  g.restore()
  g.globalAlpha=1
  if(t>3.42){
    link.classList.remove('in-flight')
    const flash=Math.sin(Math.PI*clamp((t-3.42)/.48))
    circle(x,y,22+10*flash,null,'rgba(255,214,129,'+flash*.72+')',1)
  }
  frame=requestAnimationFrame(render)
}
function play(){
  if(frame||reduce.matches||!g||scrollY>5)return
  document.body.append(canvas);size()
  link.classList.add('in-flight')
  addEventListener('resize',size)
  started=performance.now()
  render(started)
}
addEventListener('scroll',()=>{if(frame&&scrollY>5)finish()},{passive:true})
addEventListener('keydown',()=>{if(frame)finish()})
document.addEventListener('pointerdown',()=>{if(frame)finish()})
link.addEventListener('click',()=>{if(scrollY<=5)play()})
if(!location.hash||location.hash==='#top')play()
