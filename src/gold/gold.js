import {selectChart} from './product.js'
import '../live/live.css'
import './gold.css'
import './journey.css'
import {smileAt,duration} from './smile.js'
import {makeStudio,pace} from './scenes.js'
import {makeAvatar} from './avatar.js'
import {mountTools} from './tools.js'

const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
const root=$('#experience'),screen=$('.screen'),actor=$('#actor'),word=$('.word')
const copy=all('.narrative article'),modes=all('.modes button'),motion={matches:false}
const clamp=x=>Math.min(1,Math.max(0,x))
let paint,active=-1,step,height,width,p=0,px=0,py=0,x=0,y=0,last=0,dirty=true
const hues=['#ffd585','#ffd589','#d4afff','#ffca68','#ffd588']
const fire=$('#spark'),fx=fire.getContext('2d')
const dust=Array.from({length:150},()=>[Math.random(),Math.random(),Math.random()])
function particles(t,progress){
  fx.clearRect(0,0,width,height)
  const pulse=Math.sin(progress*Math.PI)**2
  for(const [u,v,z] of dust){
    const py=((v-t*.009*(1+z*2))%1+1)%1
    const px=u+.018*Math.sin(t*.85+z*41)+x*.018*z
    fx.globalAlpha=(.28+.2*Math.sin(t*1.6+u*52)+.4*pulse)*z
    fx.fillStyle=z>.65?'#ffd88c':'#d0a6ff'
    fx.beginPath()
    fx.arc((px+(px-.5)*pulse*.33)*width,py*height,.5+z*1.15,0,Math.PI*2)
    fx.fill()
  }
  fx.globalAlpha=1
}
const tape=$('#tape'),ctx=tape.getContext('2d')
function resize(){
  width=screen.clientWidth;height=screen.clientHeight
  step=(root.offsetHeight-height)/4.55
  tape.width=width*1.5;tape.height=height*1.5
  fire.width=width;fire.height=height
  ctx.scale(1.5,1.5)
  let seed=217
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const dx=Math.max(9,width/116)
  let prev=height*.64
  for(let i=0;i<width+dx;i+=dx){
    const u=i/width
    const next=height*(.67-.19*u+Math.sin(u*29)*.045+Math.sin(u*73)*.02+.08*(rand()-.5))
    ctx.fillStyle=next<prev?'#ffcd70':'#b376ff'
    ctx.globalAlpha=.19+rand()*.31
    ctx.fillRect(i,prev,dx*.48,next-prev)
    ctx.fillRect(i+dx*.22,Math.min(next,prev)-10,1,Math.abs(next-prev)+25)
    prev=next
  }
  ctx.fillStyle='#ebccff'
  for(let j=0;j<320;j++){
    ctx.globalAlpha=rand()*.85
    const r=rand()**3*1.8+.3
    ctx.fillRect(rand()*width,rand()*height,r,r)
  }
  dirty=true
}
// Jump straight to a stop. The stage flies between the two sets instead of flicking through all of them.
function go(i){
  scrollTo({top:i*step,behavior:'instant'})
  pos=aim=wrote=scrollY
  speed=0
  p=i
  hold(true)
  dirty=true
}
modes.forEach((b,j)=>b.onclick=()=>go(j+1))
$('.more').onclick=()=>{
  if(active<4)return hold(false)
  selectChart(2)
  $('#overview').scrollIntoView({behavior:'smooth'})
}
copy.slice(1,4).forEach((a,i)=>a.querySelector('a').onclick=e=>{
  e.preventDefault()
  selectChart(i)
  $('.expand').click()
})
function setActive(i){
  active=i
  screen.dataset.index=i
  if(i&&i<=3&&!$('dialog').open)selectChart(i-1)
  root.style.setProperty('--tone',hues[i])
  root.classList.toggle('focused',i>0)
  copy.forEach((el,k)=>el.inert=k!==i)
  modes.forEach((b,j)=>b.setAttribute('aria-pressed',j+1===i))
  $('.more span').textContent=i===4?'نمای پنل':i===3?'میز معامله':'اسکرول کنید'
}
function target(){
  return Math.max(0,Math.min(4,scrollY/step))
}
// The scroll engine. A wheel or key only adds distance to a goal; the page follows it
// like a heavy camera, so separate notches become one glide. Inside the film the goal
// also travels by itself: one scroll starts it and it keeps playing like a video.
// Touch stays native, and the film picks up again when the finger and momentum stop.
const player=$('.play-scene')
let pos=scrollY,aim=pos,wrote=pos,speed=0,rolling=false,held=false,touching=false,resumeAt=Infinity,waiting=false
function setRolling(on){
  if(on!==rolling)dirty=true
  rolling=on
  player.setAttribute('aria-pressed',String(on))
  player.firstElementChild.textContent=on?'توقف':p>=3.999?'پخش دوباره':'پخش سینمایی'
}
function hold(on){
  held=on
  resumeAt=Infinity
  // Coast to rest instead of stopping dead.
  if(on&&rolling)aim=pos+speed/4.2
  setRolling(!on)
}
player.onclick=()=>{
  if(p>=3.999&&!rolling)go(0)
  hold(rolling)
}
function push(distance){
  const end=document.documentElement.scrollHeight-innerHeight
  if((aim-pos)*distance<0)aim=pos
  aim=Math.min(end,Math.max(0,aim+distance))
  if(pos<4*step-1&&renderStudio){
    held=false
    setRolling(distance>0)
    resumeAt=Infinity
  }
}
const busy=e=>e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||$('dialog').open||e.target.closest?.('nav.open')
addEventListener('wheel',e=>{
  if(busy(e)||e.shiftKey||Math.abs(e.deltaX)>Math.abs(e.deltaY))return
  e.preventDefault()
  push(e.deltaY*[1,34,innerHeight][e.deltaMode])
},{passive:false})
addEventListener('keydown',e=>{
  if(busy(e)||e.target.closest('a,button,input,textarea,select,summary')&&e.key===' ')return
  const page=innerHeight*.85
  const distance={ArrowDown:90,ArrowUp:-90,PageDown:page,PageUp:-page,' ':e.shiftKey?-page:page}[e.key]
  if(!distance||e.target.closest('input,textarea,select'))return
  e.preventDefault()
  push(distance)
})
addEventListener('touchstart',e=>{
  if(player.contains(e.target))return
  touching=true
  aim=pos;speed=0
  setRolling(false)
},{passive:true})
for(const event of ['touchend','touchcancel'])addEventListener(event,()=>{
  if(touching&&!held&&heading>0)resumeAt=performance.now()+600
  touching=false
},{passive:true})
// Links to a section use the browser's own scrolling; let go of the page first.
addEventListener('click',e=>{
  if(!e.target.closest('a[href^="#"]'))return
  aim=pos;speed=0
  hold(true)
},true)
let heading=0
function outside(){
  // Scrollbar, touch, anchors and assistive tech move the page themselves.
  if(Math.abs(scrollY-wrote)<1.5)return
  heading=Math.sign(scrollY-wrote)
  pos=aim=wrote=scrollY
  speed=0
  if(rolling)setRolling(false)
  if(resumeAt<Infinity)resumeAt=performance.now()+600
}
// Returns true while this engine, and not the visitor, is moving the page.
function glide(dt,now){
  const end=4*step
  if(now>resumeAt&&!touching){
    resumeAt=Infinity
    if(p>.3&&p<3.97)setRolling(true)
  }
  if(rolling){
    if(!waiting)aim=Math.max(aim,Math.min(end,aim+pace(pos/step)*step*dt))
    if(pos>=end-1&&aim<=end)setRolling(false)
  }
  if(!rolling&&Math.abs(aim-pos)<.4&&Math.abs(speed)<6){speed=0;aim=pos;return false}
  // Critically damped: no overshoot, no jerk. Slower inside the film than on the page.
  const w=pos<end?4.2:14,h=dt/4
  for(let i=0;i<4;i++){
    speed+=(w*w*(aim-pos)-2*w*speed)*h
    pos+=speed*h
  }
  scrollTo({top:pos,behavior:'instant'})
  wrote=scrollY
  return true
}

const terminal=$('.terminal'), title=$('.tour-copy .kicker'), portrait=matchMedia('(max-width: 900px), (max-aspect-ratio: 11/10)')
const smooth=v=>{const f=clamp(v);return f*f*(3-2*f)}
const mix=(a,b,f)=>a+(b-a)*f
let greeting=-Infinity, initialSmile=0
let renderStudio
const studio=$('.studio'),studioHit=$('#studio-greet')
$('#greet').onclick=studioHit.onclick=()=>{
  const now=performance.now()
  initialSmile=smileAt(now-greeting,initialSmile)
  greeting=now
  dirty=true
}

// Keep the original WebGL scene alive. Move the same head to the free column beside
// the sections. On phones there is no such column: it slips into the header before the
// first line of text reaches the face.
function journey(f,zoom){
  const compact=portrait.matches
  const exit=scrollY-root.offsetHeight+height
  const leave=smooth(exit/(height*.52))
  const endSize=compact ? 78 : Math.min(width*.39,height*.67)
  const endX=compact?width-40:width*.163
  const endY=compact?33:height*.47
  const chartSize=compact ? Math.min(width*.69,height*.60) : endSize
  const chartX=compact ? width*.5 : endX,chartY=compact ? 80+Math.min(width*.22,height*.16) : endY
  const dock=compact
    ? smooth((chartY+chartSize*.32+height*.2-title.getBoundingClientRect().top)/(height*.18))
    : smooth((height*.62-terminal.getBoundingClientRect().top)/(height*.42))
  const inHeader=compact&&dock>.96
  if(inHeader&&actor.parentNode===screen)$('header').append(actor)
  if(!inHeader&&actor.parentNode!==screen)screen.insertBefore(actor,fire)
  document.body.classList.toggle('docked',inHeader)
  const size=mix(chartSize,endSize,dock)
  const X=mix(chartX,endX,dock),Y=mix(chartY,endY,dock)
  // Match the eye line and size of the portrait with the incoming camera.
  const approach=renderStudio?smooth(f/.225):0
  const sceneW=studio.clientWidth,sceneH=studio.clientHeight
  const eyeY=actor.offsetTop+actor.offsetWidth*.4
  const eyeSize=sceneH*1.057
  const dx=mix((sceneW-width)*.5*approach,X-width*.5,leave)
  const dy=mix((studio.offsetTop+sceneH*.397-eyeY)*approach,Y-eyeY,leave)
  const scale=mix(mix(1+zoom,eyeSize/actor.offsetWidth,approach),size/actor.offsetWidth,leave)
  actor.style.transform='translate(calc(-50% + var(--shift) * '+f*(1-leave)*(1-approach)+' + '+dx+'px),'+dy+'px) scale('+scale+')'
  screen.style.setProperty('--depart',leave)
  screen.style.setProperty('--dock',dock)
  screen.style.setProperty('--cx',X+'px')
  screen.style.setProperty('--cy',Y+'px')
  screen.style.setProperty('--diameter',size*.83+'px')
  const away=leave>.94
  if(away!==$('.narrative').inert){
    screen.classList.toggle('away',away)
    for(const el of all('.narrative,.modes,.more,.play-scene'))el.inert=away
  }

  const end=smooth(1-(document.documentElement.scrollHeight-scrollY-innerHeight)/height)
  return {leave,dock,end}
}
function tick(ms){
  requestAnimationFrame(tick)
  const still=motion.matches
  if($('dialog').open){renderStudio?.stop();return}
  const t=still?0:ms*.001
  const dt=Math.min(.09,(ms-last)*.001)
  const idle=scrollY>=root.offsetHeight && ms-greeting>duration
  if(!dirty&&!rolling&&aim===pos&&dt<(idle?1/28:1/125))return
  last=ms
  dirty=false
  const ease=still?1:1-Math.exp(-dt*8)
  x+=((still?0:px)-x)*ease;y+=((still?0:py)-y)*ease
  const gliding=glide(dt,ms),goal=target()
  if(gliding&&pos<=4*step)p=Math.max(0,pos/step)
  else if(Math.abs(goal-p)>.45)p=goal
  else p+=(goal-p)*(1-Math.exp(-dt*7))
  // Not while gliding: the scroll position is in whole pixels and would make the film stutter.
  if(!gliding&&Math.abs(goal-p)<.0005)p=goal
  const replay=p>=3.999
  if(replay!==player.hasAttribute('data-replay')){
    player.toggleAttribute('data-replay',replay)
    setRolling(rolling&&!replay)
  }
  if(active!==Math.round(p))setActive(Math.round(p))
  const f=clamp(p),zoom=.085*Math.sin(Math.PI*(p%1))**2
  const {leave,dock,end}=journey(f,zoom)
  const show=smooth((p-.212)/.055)*(1-smooth(leave*1.8))
  const presence=renderStudio?show:0
  studio.style.opacity=presence
  if(studio.inert!==presence<.5)studio.inert=presence<.5
  const portraitOpacity=renderStudio&&leave>0?smooth((leave-.38)/.56):1-smooth((presence-.74)/.26)
  actor.style.opacity=portraitOpacity
  if(actor.inert!==portraitOpacity<.5)actor.inert=portraitOpacity<.5
  screen.style.setProperty('--studio',presence)
  screen.classList.toggle('covered',presence===1&&leave===0)
  if(leave<1&&presence<1)particles(t,p)
  // Everything that reads this is hidden under the film, and writing it restyles the whole stage.
  if(presence<1||leave>0)screen.style.setProperty('--focus',f)
  player.style.setProperty('--film',p/4)

  tape.style.transform='translate('+(-x*8+Math.sin(t*.26)*15)+'px,'+(y*6+Math.sin(t*.55)*5)+'px) scale(1.1)'
  word.style.transform='translate('+(-x*13)+'px,'+(-f*100+y*6)+'px) scale('+(1+f*.42)+')'
  copy.forEach((el,i)=>{
    const d=i-p
    el.style.transform='translateY('+d*65+'px)'
    el.style.opacity=i===active ? .66+.34*clamp((.5-Math.abs(d))*7) : 0
  })
  const smile=smileAt(ms-greeting,initialSmile)
  const nod=Math.sin(Math.PI*clamp((ms-greeting)/900))**2
  const lookX=(x*(1-.58*leave)+leave*(.72-.6*end))*(1-.78*smile)
  const lookY=(y*.76-leave*(1-dock)*.68)*(1-.8*smile)-.37*nod+.12*smile
  waiting=presence>0&&renderStudio(p,t,smile,x,y)
  if(!presence)renderStudio?.stop()
  if(paint&&portraitOpacity>0){
    const mode=renderStudio&&p<1 ? smooth(p/.205) : Math.min(3,p)
    paint(Math.max(0,mode-dock*(1+end)),lookX,lookY,t,hues[active],smile)
  }
}
addEventListener('pointermove',ev=>{
  if(ev.pointerType!=='mouse'||motion.matches)return
  const b=actor.getBoundingClientRect()
  px=Math.tanh((ev.clientX-b.left-b.width*.5)/(width*.29))
  py=Math.tanh((b.top+b.height*.39-ev.clientY)/(height*.35))
})
document.documentElement.addEventListener('pointerleave',()=>{px=py=0})
// Keep every intermediate frame reachable, including in reverse.
addEventListener('scroll',()=>{
  outside()
  dirty=true
  $('.read-progress').style.transform='scaleX('+scrollY/(document.documentElement.scrollHeight-innerHeight)+')'
  $('header').classList.toggle('solid',scrollY>40)
},{passive:true})
addEventListener('resize',resize)
motion.onchange=()=>{dirty=true}
resize()
p=target()
requestAnimationFrame(tick)
makeAvatar().then(fn=>{paint=fn;dirty=true}).catch(console.error)
async function loadStudio(){
  const canvas=$('#studio')
  renderStudio=await makeStudio(canvas,studioHit)
  screen.classList.add('has-studio')
  player.hidden=false
  dirty=true
}
loadStudio().catch(e=>console.warn('Using portrait view',e))
mountTools()
import '../eagle.js'
