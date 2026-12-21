import {selectChart} from './product.js'
import '../live/live.css'
import './gold.css'
import './journey.css'
import {makeAvatar} from './avatar.js'

const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
const root=$('#experience'),screen=$('.screen'),actor=$('#actor'),word=$('.word')
const copy=all('.narrative article'),modes=all('.modes button'),motion={matches:false}
const clamp=x=>Math.min(1,Math.max(0,x))
let paint,active=-1,step,height,width,p=0,px=0,py=0,x=0,y=0,last=0,dirty=true
const hues=['#ffd585','#ffd589','#d4afff','#ffca68']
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
  step=(root.offsetHeight-height)/3.45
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
function go(i){
  if(i===4){selectChart(2);return $('#overview').scrollIntoView({behavior:motion.matches?'instant':'smooth'})}
  scrollTo({top:i*step,behavior:motion.matches?'instant':'smooth'})
}
modes.forEach((b,j)=>b.onclick=()=>go(j+1))
$('.more').onclick=()=>go(active+1)
copy.slice(1).forEach((a,i)=>a.querySelector('a').onclick=e=>{
  e.preventDefault()
  selectChart(i)
  $('.expand').click()
})
function setActive(i){
  active=i
  screen.dataset.index=i
  if(i&&!$('dialog').open)selectChart(i-1)
  root.style.setProperty('--tone',hues[i])
  root.classList.toggle('focused',i>0)
  copy.forEach((el,k)=>el.inert=k!==i)
  modes.forEach((b,j)=>b.setAttribute('aria-pressed',j+1===i))
  $('.more span').textContent=i===3?'نمای پنل':'اسکرول کنید'
}
function target(){
  const raw=Math.max(0,Math.min(3,scrollY/step))
  const f=clamp((raw%1-.085)/.83)
  return motion.matches?Math.round(raw):Math.floor(raw)+f*f*(3-2*f)
}
const terminal=$('.terminal'), portrait=matchMedia('(max-width: 900px), (max-aspect-ratio: 11/10)')
const smooth=v=>{const f=clamp(v);return f*f*(3-2*f)}
const mix=(a,b,f)=>a+(b-a)*f
let greeting=-2000, alternate=1
$('#greet').onclick=()=>{
  greeting=performance.now()
  alternate*=-1
  $('#greet').animate([{boxShadow:'0 0 0 0 #ffdf9faa'}, {boxShadow:'0 0 0 38px #ffdf9f00'}],{duration:750})
}

// Keep the original WebGL scene alive. Move the same head behind the
// terminal, then dock it beside the remaining sections.
function journey(f,zoom){
  const compact=portrait.matches
  const exit=scrollY-root.offsetHeight+height
  const leave=smooth(exit/(height*.52))
  const dock=smooth((height*.62-terminal.getBoundingClientRect().top)/(height*.42))
  const chartX=width*(compact ? .50 : .26),chartY=compact ? 80+Math.min(width*.22,height*.16) : height*.34
  const inHeader=compact&&dock>.96
  if(inHeader&&actor.parentNode===screen)$('header').append(actor)
  if(!inHeader&&actor.parentNode!==screen)screen.insertBefore(actor,fire)
  document.body.classList.toggle('docked',inHeader)
  const chartSize=Math.min(width*(compact ? .69 : .43),height*.60)
  const endSize=compact ? 78 : Math.min(width*.39,height*.67)
  const endX=compact?width-40:width*.163
  const endY=compact?33:height*.47
  const size=mix(chartSize,endSize,dock)
  const X=mix(chartX,endX,dock),Y=mix(chartY,endY,dock)
  const dx=(X-width*.5)*leave,dy=(Y-actor.offsetTop-actor.offsetWidth*.4)*leave
  const scale=mix(1+zoom,size/actor.offsetWidth,leave)
  actor.style.transform='translate(calc(-50% + var(--shift) * '+f*(1-leave)+' + '+dx+'px),'+dy+'px) scale('+scale+')'
  screen.style.setProperty('--depart',leave)
  screen.style.setProperty('--dock',dock)
  screen.style.setProperty('--cx',X+'px')
  screen.style.setProperty('--cy',Y+'px')
  screen.style.setProperty('--diameter',size*.83+'px')
  const away=leave>.94
  if(away!==$('.narrative').inert){
    screen.classList.toggle('away',away)
    for(const el of all('.narrative,.modes,.more'))el.inert=away
  }

  const end=smooth(1-(document.documentElement.scrollHeight-scrollY-innerHeight)/height)
  return {leave,dock,end}
}
function tick(ms){
  requestAnimationFrame(tick)
  const still=motion.matches
  if((!dirty&&still)||$('dialog').open)return
  const t=still?0:ms*.001
  const dt=Math.min(.09,(ms-last)*.001)
  const idle=scrollY>=root.offsetHeight && ms-greeting>1120
  if(!dirty&&dt<(idle?1/28:1/55))return
  last=ms
  dirty=false
  const ease=still?1:1-Math.exp(-dt*8)
  x+=((still?0:px)-x)*ease;y+=((still?0:py)-y)*ease
  p+=(target()-p)*ease
  if(Math.abs(target()-p)<.0005)p=target()
  if(active!==Math.round(p))setActive(Math.round(p))
  const f=clamp(p),zoom=.085*Math.sin(Math.PI*(p%1))**2
  const {leave,dock,end}=journey(f,zoom)
  if(leave<1)particles(t,p)
  screen.style.setProperty('--focus',f)

  tape.style.transform='translate('+(-x*8+Math.sin(t*.26)*15)+'px,'+(y*6+Math.sin(t*.55)*5)+'px) scale(1.1)'
  word.style.transform='translate('+(-x*13)+'px,'+(-f*100+y*6)+'px) scale('+(1+f*.42)+')'
  copy.forEach((el,i)=>{
    const d=i-p
    el.style.transform='translateY('+d*65+'px)'
    el.style.opacity=clamp(1.12-Math.abs(d)*2.22)
  })
  const pulse=clamp((ms-greeting)/1120)
  const sway=Math.sin(pulse*2*Math.PI)*Math.sin(pulse*Math.PI)
  const nod=Math.sin(pulse*Math.PI)**2
  const lookX=x*(1-.58*leave)+leave*(.72-.6*end)+alternate*sway*.92
  const lookY=y*.76-leave*(1-dock)*.68-nod*1.14+sway*.45
  if(paint)paint(Math.max(0,p-dock*(1+end)),lookX,lookY,t,hues[active],pulse)
}
addEventListener('pointermove',ev=>{
  if(ev.pointerType!=='mouse'||motion.matches)return
  const b=actor.getBoundingClientRect()
  px=Math.tanh((ev.clientX-b.left-b.width*.5)/(width*.29))
  py=Math.tanh((b.top+b.height*.39-ev.clientY)/(height*.35))
})
document.documentElement.addEventListener('pointerleave',()=>{px=py=0})
let settle,previousY=0,touching=false
addEventListener('touchstart',()=>{touching=true},{passive:true})
addEventListener('touchend',()=>{touching=false})
addEventListener('touchcancel',()=>{touching=false})
addEventListener('scroll',()=>{
  dirty=true
  const forward=scrollY>previousY
  previousY=scrollY
  clearTimeout(settle)
  // Finish the reveal if a wheel or trackpad gesture ends between faces.
  settle=setTimeout(()=>{
    if(touching||motion.matches||scrollY<0||scrollY>=3*step||$('dialog').open)return
    const raw=scrollY/step,part=raw%1
    if(part>.065&&part<.935)go(forward?Math.ceil(raw):Math.floor(raw))
  },155)
  $('.read-progress').style.transform='scaleX('+scrollY/(document.documentElement.scrollHeight-innerHeight)+')'
  $('header').classList.toggle('solid',scrollY>40)
},{passive:true})
addEventListener('resize',resize)
motion.onchange=()=>{dirty=true}
resize()
p=target()
requestAnimationFrame(tick)
makeAvatar().then(fn=>{paint=fn;dirty=true}).catch(console.error)
import '../eagle.js'
