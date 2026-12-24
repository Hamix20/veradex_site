import '@fontsource-variable/vazirmatn'
import './panel.css'
import {createIcons,LayoutDashboard,Layers,Gift,FolderDown,Mail,Wallet,Settings,Users,LogOut,
  ArrowLeft,ChevronLeft,CalendarDays,Bell,ShieldCheck,Menu,X,Check,Copy,Clock3,Download,BookOpen,
  ArrowUpLeft,Home,UserRound,LockKeyhole,MailOpen,CircleCheck} from 'lucide'
import silver from '../gold/silver.webp'
import human from '../live/human.webp'
import mark from '/mark.svg'
import chart from '../gold/screens/prop.png'

const $=q=>document.querySelector(q), app=$('#app')
const icons={LayoutDashboard,Layers,Gift,FolderDown,Mail,Wallet,Settings,Users,LogOut,
  ArrowLeft,ChevronLeft,CalendarDays,Bell,ShieldCheck,Menu,X,Check,Copy,Clock3,Download,BookOpen,
  ArrowUpLeft,Home,UserRound,LockKeyhole,MailOpen,CircleCheck}
const icon=name=>'<i data-lucide="'+name+'"></i>'
const escape=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;').replaceAll('>','&gt;')
const fa=n=>Number(n).toLocaleString('fa-IR')
const date=(ms,withYear=true)=>ms?new Date(ms).toLocaleDateString('fa-IR',{day:'numeric',month:'long',year:withYear?'numeric':undefined}):'—'
const routes={
  overview:['نمای کلی','layout-dashboard'],buy:['خرید و تمدید','layers'],demo:['دریافت دمو','gift'],
  files:['فایل‌ها و آموزش','folder-down'],messages:['پیام‌ها','mail'],payments:['پرداخت‌ها','wallet'],
  referrals:['همکاری در فروش','users'],settings:['تنظیمات','settings']
}
const params=()=>new URLSearchParams(location.search)
const current=()=>Object.hasOwn(routes,params().get('tab'))?params().get('tab'):'overview'
const brand=`<a class="brand" href="/"><img src="${mark}" alt=""><span dir="ltr">VERADEX<small>EXPERT</small></span></a>`
const portrait=`<div class="portrait" aria-hidden="true"><div class="orbit"></div><img src="${human}" alt=""><img class="half" src="${silver}" alt=""></div>`
const candles='<div class="candles" aria-hidden="true">'+Array.from({length:60},(_,i)=>{
  const value=45+Math.sin(i*.35)*12+Math.sin(i*.7)*6-i*.29
  return '<i style="top:'+value+'%;height:'+(5+Math.cos(i*17)*3)+'%"></i>'
}).join('')+'</div>'
const registerMode=()=>params().get('auth')==='register'||(!params().has('auth')&&params().has('ref'))
function authUrl(mode){
  const next=params()
  if(mode)next.set('auth',mode)
  else{
    next.delete('auth')
    next.delete('ref')
  }
  return '/dashboard/'+(next.size?'?'+next:'')
}
let user,stage=0,planId=params().get('plan'),timer
function notify(text){
  $('#toast').textContent=text
  $('#toast').classList.add('show')
  clearTimeout(timer)
  timer=setTimeout(()=>$('#toast').classList.remove('show'),3500)
}
async function request(path,payload){
  const options=payload?{method:'POST',headers:{'Content-Type':'application/json','X-Veradex':'1'},body:JSON.stringify(payload)}:{}
  const response=await fetch('/api/veradex/'+path,options)
  if(!response.headers.get('content-type')?.includes('application/json'))throw Error('سرویس پنل در دسترس نیست.')
  const value=await response.json()
  if(!response.ok){
    if(response.status===401&&user){user=null;render()}
    throw Error(value.error)
  }
  return value
}
function link(tab,label,cls='link'){
  return `<a class="${cls}" href="?tab=${tab}" data-page="${tab}">${label} ${icon('arrow-left')}</a>`
}
function go(tab){
  history.pushState({},'', '?tab='+tab)
  stage=0
  render()
  window.scrollTo(0,0)
}
const field=(label,key,type='text',value='',extra='')=>`<label>${label}<input required type="${type}" name="${key}" value="${escape(value)}" ${extra}></label>`
const password=(label,key,auto)=>field(label,key,'password','',`dir="ltr" maxlength="128" minlength="10" autocomplete="${auto}"`)
function auth(){
  const register=registerMode()
  return `<main class="auth">
    <div class="access">
      ${brand}<h1>${register?'ساخت حساب کاربری':'ورود به پنل کاربری'}</h1>
      <p>${register?'برای شروع، نام و مشخصات ورودتان را انتخاب کنید.':'اشتراک، دانلودها و پیام‌هایتان را اینجا مدیریت کنید.'}</p>
      <form data-action="${register?'register':'login'}">
        ${register?field('نام نمایشی','name','text','','maxlength="44" autocomplete="name"'):''}
        ${field('نام کاربری','login','text','','dir="ltr" maxlength="36" autocomplete="username" autocapitalize="none"')}
        ${password(register?'رمز عبور (حداقل ۱۰ کاراکتر)':'رمز عبور','password',register?'new-password':'current-password')}
        <button class="primary">${register?'ساخت حساب':'ورود به حساب'} ${icon('arrow-left')}</button>
      </form>
      <a class="switch" href="${escape(authUrl(register?'login':'register'))}" data-do="switch">${register?'قبلاً ثبت‌نام کرده‌اید؟ ورود':'حساب ندارید؟ ثبت‌نام کنید'}</a>
      <a class="back" href="/">${icon('home')} بازگشت به صفحهٔ اصلی</a>
    </div>
    <div class="cover">${candles}${portrait}<span dir="ltr">VERADEX <b>/</b> EXPERT</span></div>
  </main>`
}

const unread=()=>user.messages.filter(m=>!m.seen).length
const pending=()=>user.orders.find(o=>o.status==='pending')
const active=()=>user.orders.filter(o=>o.started&&o.started<=Date.now()&&o.expires>Date.now())
const trial=()=>user.orders.find(o=>o.plan==='DEMO')
const planName=o=>o.plan==='DEMO'?'دموی رایگان':user.plans.find(p=>p.id===o.plan)?.name
function status(o){
  const [tone,label]=o.status==='pending'?['amber','در حال بررسی']:o.status==='rejected'?['red','رد شده']:
    o.expires<=Date.now()?['gray','پایان یافته']:o.started>Date.now()?['amber','رزرو شده']:['green','فعال']
  return `<span class="badge ${tone}">${label}</span>`
}
function nav(key){
  const [name,i]=routes[key]
  return `<a href="?tab=${key}" data-page="${key}" ${current()===key?'aria-current="page"':''}>${icon(i)}<span>${name}</span>${key==='messages'&&unread()?'<b>'+fa(unread())+'</b>':''}</a>`
}
function shell(view){
  const keys=Object.keys(routes)
  return `<div class="layout">
    <button class="backdrop" aria-label="بستن منو" data-do="menu"></button>
    <aside>
      <div class="row">${brand}<button class="mobile" aria-label="بستن منو" data-do="menu">${icon('x')}</button></div>
      <nav>${keys.slice(0,6).map(nav).join('')}<hr>${keys.slice(6).map(nav).join('')}</nav>
      <div class="aside-bottom"><a href="/">${icon('home')} صفحهٔ اصلی</a><button data-do="logout">${icon('log-out')} خروج از حساب</button></div>
    </aside>
    <main>
      <header><button class="mobile" data-do="menu" aria-label="باز کردن منو">${icon('menu')}</button>
        <div class="crumb">پنل کاربری ${icon('chevron-left')} <strong>${routes[current()][0]}</strong></div>
        <div class="tools"><time>${icon('calendar-days')} ${date(Date.now())}</time>
          <button class="bell" data-page="messages" aria-label="پیام‌ها">${icon('bell')}${unread()?'<i></i>':''}</button>
          <button class="avatar" data-page="settings" aria-label="تنظیمات حساب">${escape([...user.name][0])}</button>
        </div>
      </header>
      <div class="content">
        <div class="title"><h1>${current()==='overview'?'سلام، <em>'+escape(user.name)+'</em>':routes[current()][0]}</h1>
        ${user.sample?'<span class="sample">حساب نمونه</span>':''}</div>
        ${view}
      </div>
    </main>
  </div>`
}
function historyCard(){
  const rows=user.orders.filter(o=>o.status==='approved')
  return `<section class="card history"><h2>${icon('layers')} تاریخچهٔ اشتراک‌ها</h2>
    ${rows.length?`<div class="table-wrap"><table><thead><tr><th>اشتراک</th><th>حساب MT5</th><th>شروع</th><th>انقضا</th><th>وضعیت</th></tr></thead><tbody>${rows.map(o=>`<tr><td>${planName(o)}</td><td dir="ltr">${escape(o.account)}</td><td>${date(o.started)}</td><td>${date(o.expires)}</td><td>${status(o)}</td></tr>`).join('')}</tbody></table></div>`:'<p>هنوز اشتراکی فعال نشده است.</p>'}
    ${pending()?`<div class="notice">${icon('clock-3')} درخواست ${planName(pending())} در حال بررسی است. ${link('payments','جزئیات')}</div>`:''}
  </section>`
}
function overview(){
  const o=active()[0]
  const days=o?Math.ceil((o.expires-Date.now())/86400000):0
  const progress=o?Math.ceil((o.expires-Date.now())/(o.expires-o.started)*100):0
  const stats=[['files','فایل‌های من',active().filter(o=>o.available).length+(user.sample?1:0),'folder-down'],
    ['messages','پیام‌های خوانده‌نشده',unread(),'mail'],['payments','در انتظار بررسی',+!!pending(),'wallet']]
  return `<section class="hero">
    ${candles}${portrait}
    <div class="license">
      <div class="eyebrow">${icon('shield-check')} وضعیت اشتراک ${o?status(o):''}</div>
      <h2>${o?planName(o):'شروع با ورادیکس'}</h2>
      <p>${o?'حساب متاتریدر ۵ <bdi>'+escape(o.account)+'</bdi>':'اشتراک فعالی ندارید.'}</p>
      <div class="actions">${o?link('buy','تمدید اشتراک','primary'):link(trial()?'buy':'demo',trial()?'مشاهدهٔ طرح‌ها':'دریافت دمو','primary')}${link('files','راهنمای نصب','soft')}</div>
    </div>
    <div class="gauge" style="--progress:${progress}%"><div><strong>${fa(days)}</strong><small>روز باقی‌مانده</small></div></div>
  </section>
  <div class="stats">${stats.map(([tab,title,n,i])=>`<button class="card stat" data-page="${tab}"><span class="tile">${icon(i)}</span><span>${title}<strong>${fa(n)}</strong></span>${icon('arrow-up-left')}</button>`).join('')}</div>
  <div class="split">${historyCard()}<section class="card inbox">
    <div class="row"><h2>${icon('mail')} آخرین پیام‌ها</h2>${link('messages','همه')}</div>
    ${user.messages.slice(0,3).map(m=>`<button data-page="messages" class="preview ${m.seen?'':'new'}">${escape(m.title)}<time>${date(m.created,false)}</time></button>`).join('')}
  </section></div>
  <section class="referral row"><div><h2>${icon('users')} همکاری در فروش</h2><p>دوستانتان را با لینک اختصاصی خود به ورادیکس دعوت کنید.</p></div>${link('referrals','لینک دعوت','soft')}</section>`
}

function buy(){
  const selected=user.plans.find(p=>p.id===planId)
  const needsPayment=!!(selected?.price&&user.wallet&&user.network)
  const steps=['انتخاب طرح','تأیید شرایط',needsPayment?'پرداخت':'اطلاعات حساب','ثبت درخواست']
  const heading=`<div class="steps">${steps.map((s,i)=>`<span class="${i<=stage?'done':''}"><b>${fa(i+1)}</b>${s}</span>`).join('')}</div>`
  if(!stage||!selected)return heading+`<div class="plans">${user.plans.map((p,i)=>`
    <section class="card plan ${p.id===planId?'chosen':''}"><div class="tile">${icon(['calendar-days','layers','shield-check','gift'][i])}</div>
    <h2>${p.name}</h2><p>${fa(p.days)} روز اشتراک</p>
    <strong>${p.price?'<bdi>'+p.price+' USDT</bdi>':'استعلام قیمت'}</strong>
    <button class="primary" data-plan="${p.id}">انتخاب طرح ${icon('arrow-left')}</button></section>`).join('')}</div>
    <p>${user.sample?'قیمت‌ها نمونه‌اند. پرداخت واقعی در این حساب غیرفعال است.':'پیش از فعال شدن اشتراک، درخواست شما به‌صورت دستی بررسی می‌شود.'}</p>`
  const back='<button type="button" class="soft" data-do="back">بازگشت</button>'
  const title=`<h2>${icon('layers')} اشتراک ${selected.name} · ${fa(selected.days)} روز ${selected.price?'<bdi>'+selected.price+' USDT</bdi>':''}</h2>`
  if(stage===1)return heading+`<section class="card form-card">${title}
    <p>اشتراک برای یک شماره حساب متاتریدر ثبت می‌شود. تمدید همان حساب پس از پایان دورهٔ فعال شروع می‌شود.</p>
    <p>این ابزار سود را تضمین نمی‌کند. پیش از معامله، تنظیمات را روی حساب آزمایشی بررسی کنید.</p>
    <form data-action="terms"><label class="check"><input type="checkbox" required> شرایط اشتراک را خواندم و می‌پذیرم.</label>
    <div class="actions"><button class="primary">ادامه ${icon('arrow-left')}</button>${back}</div></form></section>`
  if(stage===3)return heading+info('درخواست شما ثبت شد','نتیجهٔ بررسی در پیام‌ها اعلام می‌شود.','payments','پیگیری درخواست')
  if(user.sample||pending())return heading+info(user.sample?'پیش‌نمایش خرید':'درخواست در انتظار بررسی',user.sample?'در حساب نمونه پولی دریافت نمی‌شود. نمونهٔ رسید ثبت‌شده را می‌توانید ببینید.':'تا پایان بررسی درخواست قبلی، پرداخت دیگری انجام ندهید.','payments','مشاهدهٔ درخواست')
  return heading+`<section class="card form-card">${title}
    <form data-action="order"><input type="hidden" name="plan" value="${selected.id}">
    ${accountField()}
    ${needsPayment?`<p>فقط از شبکهٔ <bdi>${escape(user.network)}</bdi> استفاده کنید. شناسهٔ تراکنش پس از انتقال بررسی می‌شود.</p>
      <code dir="ltr">${escape(user.wallet)}</code>${field('شناسهٔ تراکنش','receipt','text','','dir="ltr" minlength="8" maxlength="140"')}`:'<p>این درخواست برای هماهنگی خرید است. مبلغ و روش پرداخت را از بخش پیام‌ها پیگیری کنید.</p>'}
    <div class="actions"><button class="primary">ثبت درخواست</button>${back}</div></form></section>`
}
function info(title,text,tab,label){
  return `<section class="card form-card"><h2>${icon('circle-check')}${title}</h2><p>${text}</p>${link(tab,label,'primary')}</section>`
}
function accountField(){
  return field('شماره حساب متاتریدر ۵','account','text',active()[0]?.account||'','inputmode="numeric" dir="ltr" pattern="[1-9][0-9]{3,15}"')
}
function demo(){
  const o=trial()
  if(o)return info('درخواست دمو '+status(o),'برای هر کاربر فقط یک بار امکان ثبت دمو وجود دارد. '+(o.expires>Date.now()?'نسخهٔ آزمایشی تا '+date(o.expires)+' اعتبار دارد.':''),o.expires>Date.now()?'files':'payments',o.expires>Date.now()?'فایل‌ها و راهنما':'پیگیری درخواست')
  if(pending())return info('درخواست قبلی در حال بررسی است','پس از اعلام نتیجه می‌توانید دمو بگیرید.','payments','پیگیری')
  return `<section class="card form-card"><h2>${icon('gift')} ۷ روز استفادهٔ رایگان</h2><p>دمو برای هر کاربر و شماره حساب یک بار ثبت می‌شود. مهلت هفت‌روزه از زمان تأیید شروع می‌شود.</p>
    <form data-action="order"><input type="hidden" name="plan" value="DEMO">${accountField()}<button class="primary">درخواست دمو</button></form></section>`
}
function files(){
  const downloads=active().filter(o=>o.available)
  return `<section class="card"><h2>${icon('folder-down')} دانلودهای من</h2>
    ${downloads.map(o=>`<div class="row"><span>${planName(o)} · ${escape(o.account)}</span><a class="primary" href="/api/veradex/file/${o.id}">${icon('download')} دریافت فایل</a></div>`).join('')}
    ${user.sample?`<div class="row"><p>تصویر آموزشی پنل متاتریدر</p><a download="Veradex-MT5.png" href="${chart}" class="soft">${icon('download')} دانلود تصویر</a></div><p>فایل اجرایی در حساب نمونه ارائه نمی‌شود.</p>`:!downloads.length?'<p>پس از تأیید اشتراک و بارگذاری فایل، لینک دانلود اینجا ظاهر می‌شود.</p>':''}
  </section>
  <section class="card tutorial"><div><h2>${icon('book-open')} نصب روی متاتریدر ۵</h2>
    <ol><li>از منوی File گزینهٔ Open Data Folder را انتخاب کنید.</li><li>فایل اکسپرت را در مسیر <bdi>MQL5/Experts</bdi> کپی کنید.</li><li>در Navigator روی Expert Advisors کلیک راست کنید و Refresh را بزنید.</li><li>روی حساب ثبت‌شده، اکسپرت را به نمودار بکشید و پیش از فعال کردن Algo Trading تنظیمات را بررسی کنید.</li></ol>
    <a class="link" href="/#guide">آموزش‌ها و پرسش‌های متداول ${icon('arrow-left')}</a></div>
    <div><h2>راهنمای تصویری تنظیمات پراپ بورد</h2><video controls playsinline preload="metadata" poster="${chart}" src="/mt5-guide.mp4" aria-label="راهنمای تنظیمات پراپ بورد"></video></div>
  </section>`
}
function messages(){
  return `<div class="row"><p>${fa(unread())} پیام خوانده‌نشده</p><button class="soft" data-read="all" ${unread()?'':'disabled'}>${icon('check')} خواندن همه</button></div>`+
    user.messages.map(m=>`<details class="card message ${m.seen?'':'new'}" data-id="${m.id}"><summary>${icon(m.seen?'mail-open':'mail')} ${escape(m.title)}<time>${date(m.created)}</time>${icon('chevron-left')}</summary><p>${escape(m.body)}</p></details>`).join('')
}
function payments(){
  return user.orders.length?user.orders.map(o=>`<section class="card payment">
    <div class="row"><h2>${icon('wallet')} ${planName(o)} ${o.amount&&o.plan!=='DEMO'?'<bdi>'+escape(o.amount)+' USDT</bdi>':''}</h2>${status(o)}</div>
    <p>درخواست شمارهٔ ${fa(o.id)}  ·  ${date(o.created)}  ·  حساب <bdi>${escape(o.account)}</bdi></p>
    ${o.receipt?'<p>شناسهٔ تراکنش <bdi>'+escape(o.receipt)+'</bdi></p>':''}
    ${o.status==='pending'?'<p class="notice">نتیجهٔ بررسی از طریق پیام‌های پنل اعلام می‌شود.</p>':''}</section>`).join(''):
    info('هنوز درخواستی ثبت نکرده‌اید','درخواست‌ها و وضعیت پرداخت‌ها را اینجا می‌بینید.','buy','انتخاب اشتراک')
}
function referrals(){
  const url=new URL('/dashboard/',location.origin)
  if(!user.sample)url.searchParams.set('ref',user.ref)
  return `<section class="card form-card"><h2>${icon('users')} ${fa(user.invites)} ثبت‌نام با دعوت شما</h2>
    <p>${user.sample?'این لینک عمومی است. دعوت در حساب نمونه ثبت نمی‌شود.':'ثبت‌نام از طریق این لینک به حساب شما نسبت داده می‌شود. پرداخت پورسانت خودکار نیست.'}</p>
    <input id="url" dir="ltr" readonly value="${escape(url)}" aria-label="لینک دعوت">
    <button class="primary" data-do="copy">${icon('copy')} کپی لینک</button></section>`
}
function settings(){
  return `<div class="settings"><section class="card"><h2>${icon('user-round')} پروفایل و ظاهر پنل</h2>
    <form data-action="settings">${field('نام نمایشی','name','text',user.name,'maxlength="44"')}
    <label>نام کاربری<input dir="ltr" readonly value="${escape(user.login)}"></label>
    <fieldset><legend>رنگ اصلی</legend>${[['gold','طلایی'],['iris','یاسی'],['mint','نعنایی']].map(([key,label])=>
      `<label class="swatch" data-theme="${key}"><input type="radio" name="theme" value="${key}" ${user.theme===key?'checked':''}><i></i>${label}</label>`).join('')}</fieldset>
    <button class="primary">ذخیرهٔ تنظیمات</button></form>
    </section><section class="card"><h2>${icon('lock-keyhole')} امنیت حساب</h2>
    ${user.sample?'<p>برای حفظ دسترسی به حساب نمونه، تغییر رمز آن غیرفعال است.</p>':`<form data-action="password">${password('رمز فعلی','current','current-password')}${password('رمز جدید (حداقل ۱۰ کاراکتر)','password','new-password')}<button class="soft">تغییر رمز و خروج از دستگاه‌های دیگر</button></form>`}
    <button class="exit" data-do="logout">${icon('log-out')} خروج از حساب</button></section></div>`
}

const views={overview,buy,demo,files,messages,payments,settings,referrals}
function render(){
  document.body.dataset.theme=user?.theme||'gold'
  app.innerHTML=user?shell(views[current()]()):auth()
  createIcons({icons})
  for(const detail of app.querySelectorAll('details.new')){
    detail.ontoggle=async()=>{
      if(!detail.open||!detail.classList.contains('new'))return
      try{
        const updated=await request('read',{id:detail.dataset.id})
        if(!detail.isConnected)return
        user=updated
        detail.classList.remove('new')
        const count=$('nav b')
        if(count)count.textContent=unread()?fa(unread()):''
        if(!unread()){$('.bell i')?.remove();count?.remove();$('[data-read]').disabled=true}
        $('.content .row p').textContent=fa(unread())+' پیام خوانده‌نشده'
      }catch(error){notify(error.message)}
    }
  }
}
app.onchange=e=>{if(e.target.name==='theme')document.body.dataset.theme=e.target.value}
app.onsubmit=async event=>{
  event.preventDefault()
  const form=event.target,action=form.dataset.action
  if(action==='terms'){stage=2;render();return}
  const data=Object.fromEntries(new FormData(form))
  if(action==='register')data.ref=params().get('ref')||''
  const submit=form.querySelector('button')
  submit.disabled=true
  try{
    user=await request(action,data)
    if(action==='order'&&current()==='buy')stage=3
    if(action==='settings'||action==='password')notify('تغییرات ذخیره شد.')
    if(action==='login'||action==='register')history.replaceState({},'',authUrl())
    render()
  }catch(error){notify(error.message)}
  finally{submit.disabled=false}
}
app.onclick=async event=>{
  const el=event.target.closest('button,a')
  if(!el||event.metaKey||event.ctrlKey||event.shiftKey)return
  const {page,do:action,plan,read}=el.dataset
  if(page){event.preventDefault();return go(page)}
  if(plan){planId=plan;stage=1;render();return}
  try{
    if(read){user=await request('read',{id:read});render()}
    if(action==='menu')$('.layout').classList.toggle('open')
    if(action==='switch'){event.preventDefault();history.pushState({},'',el.href);render()}
    if(action==='back'){stage--;render()}
    if(action==='logout'){
      await request('logout',{})
      user=null;stage=0
      history.replaceState({},'','/dashboard/')
      render()
    }
    if(action==='copy'){
      try{await navigator.clipboard.writeText($('#url').value);notify('لینک کپی شد.')}
      catch{$('#url').select();notify('لینک را کپی کنید.')}
    }
  }catch(error){notify(error.message)}
}
addEventListener('popstate',()=>{stage=0;render()})
addEventListener('keydown',e=>{if(e.key==='Escape')$('.layout')?.classList.remove('open')})
async function init(){
  try{
    user=await request('me')
    if(user&&(params().has('auth')||params().has('ref')))history.replaceState({},'',authUrl())
    render()
  }catch{
    app.innerHTML='<div class="loading">اتصال به سرویس حساب برقرار نشد.<button class="soft" data-do="retry">تلاش دوباره</button><a href="/">صفحهٔ اصلی</a></div>'
    $('[data-do="retry"]').onclick=init
  }
}
init()
