import '../style.css'
import {createIcons, ArrowLeft,  Menu, X, ArrowUp, ChevronDown, ChevronRight, ChevronLeft, Maximize2, UserRound, Crown, Gem, Layers, Moon, CalendarDays, SlidersHorizontal, PanelTop, Send, ShieldCheck, Wallet, Clock3, ChartCandlestick} from 'lucide'

// The downloadable HTML has no HTTP origin. Hosted copies always use their own host.
if(location.protocol==='file:'){
  for(const a of document.querySelectorAll('a[href^="/dashboard/"]')){
    a.href=new URL(a.getAttribute('href'),'https://hamixteam.ir').href
  }
}
const $=q=>document.querySelector(q)
const icons=()=>createIcons({icons:{ArrowLeft,Menu,X,ArrowUp,ChevronDown,ChevronRight,ChevronLeft,Maximize2,UserRound,Crown,Gem,Layers,Moon,CalendarDays,SlidersHorizontal,PanelTop,Send,ShieldCheck,Wallet,Clock3,ChartCandlestick}})
const reduced={matches:false}
const menu=$('.burger'),nav=$('#nav')
function setMenu(open){
  menu.setAttribute('aria-expanded',open)
  nav.classList.toggle('open',open)
  menu.innerHTML='<i data-lucide="'+(open?'x':'menu')+'"></i>'
  icons()
}
document.addEventListener('click',e=>{
  if(e.target.closest('.burger'))setMenu(!nav.classList.contains('open'))
  else if(nav.classList.contains('open'))setMenu(false)
})
const images=import.meta.glob('./screens/*.png',{query:'?url',import:'default',eager:true})
const source=name=>images['./screens/'+name+'.png']
const charts=[
 ['prop','پراپ بورد','پیش‌نمایش سفارش خرید، حجم و نسبت سود به ریسک'],
 ['semi','نیمه‌اتومات','تعیین قیمت ورود و ثبت سفارش خرید لیمیت'],
 ['auto','تمام‌اتومات','ورود خودکار، تعداد معاملات و بازهٔ زمانی فعالیت ربات']
]
// The viewport shows the original unscaled panel coordinates in each screenshot.
const tabs=[
 ['prop','سفارش','نوع سفارش، حجم، نقطهٔ ورود، حد سود و حد ضرر را کنار هم ببینید.',17,31,569],
 ['limits','محدودیت','حد ضرر و سود روزانه، ریسک شناور و قفل روزانه را تنظیم کنید.',15,8,606],
 ['manage','مدیریت','موقعیت‌های یک نماد یا تمام نمادها را گروهی ببندید یا حد ضرر را به نقطهٔ ورود ببرید.',11,7,527],
 ['display','نمایش','سیگنال روی چارت، شمارش معکوس کندل، سشن‌ها و اخبار را انتخاب کنید.',14,9,570],
 ['basket','سبد','حد سود و زیان سبد را با مبلغ یا درصد مشخص کنید و تعداد معاملات را کنترل کنید.',28,13,577]
]
const modal=$('dialog'),panel=$('#panel')
let chart=0,tab=0,mode=''
function mark(container,index){
  Array.from(container.children).forEach((el,i)=>el.setAttribute('aria-pressed',i===index))
}
function reveal(el){
  if(!reduced.matches)el.animate([{opacity:.3,transform:'translateY(12px)'},{opacity:1,transform:'none'}],{duration:380,easing:'ease-out'})
}
function panelView(el,index){
  const [file,name,,x,y,h]=tabs[index]
  const image=el.querySelector('img')
  el.style.aspectRatio='368/'+h
  image.src=source(file)
  image.alt='پنل پراپ بورد، تنظیمات '+name
  image.style.left=-x/368*100+'%'
  image.style.top=-y/h*100+'%'
  image.style.width=(index===0?1907:[0,412,401,398,414][index])/368*100+'%'
}
export function selectChart(i){
  chart=(i+charts.length)%charts.length
  const [file,name,detail]=charts[chart]
  $('#chart').src=source(file)
  $('#chart').alt=name+' روی چارت طلا'
  $('.caption strong').textContent=name
  $('.caption span').textContent=detail
  mark($('#charts'),chart)
  reveal($('#chart'))
  if(mode==='wide')syncDialog()
}
function selectTab(i){
  tab=(i+tabs.length)%tabs.length
  panelView($('.cut'),tab)
  mark($('#views'),tab)
  $('#caption').textContent=tabs[tab][1]+' · پراپ بورد'
  reveal($('.cut'))
  if(mode==='detail')syncDialog()
}
function syncDialog(){
  if(mode==='wide'){
    $('#panel img').src=source(charts[chart][0])
    $('#panel img').alt=charts[chart][1]
    $('#panel .controls span').textContent=charts[chart][1]
    $('#panel img').classList.remove('native')
    $('.wide-view').scrollLeft=0
  }else{
    panelView($('#panel .cut'),tab)
    $('#panel .controls span').textContent=tabs[tab][1]
  }
}
function openView(kind){
  mode=kind
  modal.className=kind
  modal.setAttribute('aria-label',kind==='wide'?'نمودار طلا':'تنظیمات پنل')
  panel.innerHTML=(kind==='wide'?'<h2>ورادیکس روی چارت طلا</h2><button class="wide-view" aria-label="تغییر بزرگ‌نمایی"><img alt=""></button>':'<div class="cut"><img alt=""></div>')+
    '<div class="controls"><button data-dir="-1" aria-label="قبلی"><i data-lucide="chevron-right"></i></button><span></span><button data-dir="1" aria-label="بعدی"><i data-lucide="chevron-left"></i></button></div>'
  icons()
  syncDialog()
  modal.showModal()
  if(kind==='wide'){
    if(innerWidth<780)$('#panel img').classList.add('native')
    $('#panel img').onclick=e=>e.target.classList.toggle('native')
  }
}
$('#charts').innerHTML=charts.map((c,i)=>'<button data-chart="'+i+'">'+c[1]+'</button>').join('')
$('#views').innerHTML=tabs.map((c,i)=>'<button data-tab="'+i+'"><b>'+c[1]+'</b><span>'+c[2]+'</span></button>').join('')
function advance(n){mode==='wide'?selectChart(chart+n):selectTab(tab+n)}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.dataset.dir)advance(+b.dataset.dir)
  if(b.dataset.tab)selectTab(+b.dataset.tab)
  if(b.dataset.chart)selectChart(+b.dataset.chart)
})
$('.image-button').onclick=()=>openView('detail')
$('.expand').onclick=$('.chart-open').onclick=()=>openView('wide')
$('[data-panel]').onclick=()=>{
  modal.className=''
  modal.setAttribute('aria-label','همکاری در فروش')
  panel.innerHTML='<h2>همکاری در فروش</h2><p>لینک دموی رایگان را با مخاطبان خود به اشتراک بگذارید. این لینک عمومی است و پورسانت اختصاصی ثبت نمی‌کند.</p><button class="primary">کپی لینک دمو</button>'
  $('#panel button').onclick=async e=>{
    const url=$('.trial').href
    try{await navigator.clipboard.writeText(url);e.target.textContent='لینک کپی شد'}
    catch{const input=document.createElement('input');input.value=url;input.dir='ltr';e.target.replaceWith(input);input.select()}
  }
  modal.showModal()
}
$('.close').onclick=()=>modal.close()
modal.onclose=()=>{mode='';modal.className=''}
modal.onclick=e=>{if(e.target===modal)modal.close()}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&nav.classList.contains('open'))setMenu(false)
  if(modal.open&&mode&&['ArrowRight','ArrowLeft'].includes(e.key))advance(e.key==='ArrowRight'?-1:1)
})
icons()
selectChart(0)
selectTab(0)
const revealObserver=new IntersectionObserver(entries=>{
  for(const entry of entries){
    if(!entry.isIntersecting)continue
    const el=entry.target
    if(!reduced.matches){
      const offset=Array.from(el.parentElement.children).indexOf(el)%4
      el.animate([{opacity:0,transform:'translateY(36px) rotateX(7deg)'},{opacity:1,transform:'none'}],
        {duration:740,delay:offset*75,easing:'cubic-bezier(.15,.7,.25,1)',fill:'backwards'})
    }
    revealObserver.unobserve(el)
  }
},{threshold:.1})
document.querySelectorAll('.highlights>div,.tour-copy,.terminal,.settings,.gallery,.tools>*,.features article,.section h2,.plan,.pricing h2,.guide>div,details,footer').forEach(el=>revealObserver.observe(el))
for(const el of document.querySelectorAll('.plan,.features article,.terminal,.tools>*')){
  el.onpointermove=e=>{
    if(reduced.matches||e.pointerType!=='mouse')return
    const b=el.getBoundingClientRect()
    el.style.setProperty('--x',(e.clientX-b.left)+'px')
    el.style.setProperty('--y',(e.clientY-b.top)+'px')
  }
}



const waves=Array.from({length:15},(_,j)=>{
  const d=Array.from({length:261},(_,i)=>{
    const x=i/260,y=64+Math.sin(x*11+j*.1)*30+Math.cos(x*23-j*.09)*15+(j-7)*2
    return (i===0?'M':'L')+(x*1440).toFixed(1)+' '+y.toFixed(1)
  }).join(' ')
  return '<path pathLength="100" opacity="'+(j===14?.9:.16+j*.016)+'" style="animation-delay:-'+j*.08+'s" d="'+d+'"/>'
}).join('')
$('.wave').innerHTML='<svg viewBox="0 0 1440 130" preserveAspectRatio="none">'+waves+'</svg>'
