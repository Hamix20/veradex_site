// Pure calculations first, so checks/tools.test.js can import them without a page.
const OUNCES=100   // one standard XAUUSD lot
export function lotSize({balance,risk,stop,ratio}){
  const money=balance*risk/100
  // Round down: rounding up would risk more than the visitor asked for.
  const lots=Math.floor(money/(stop*OUNCES)*100+1e-9)/100
  return {money,lots,loss:lots*stop*OUNCES,profit:lots*stop*OUNCES*ratio}
}
export const sessions=[['توکیو','Asia/Tokyo',9,18],['لندن','Europe/London',8,17],['نیویورک','America/New_York',8,17]]
const DAY=1440,week=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
export function sessionAt(now,zone,from,to){
  const part=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:zone,weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]))
  const day=week.indexOf(part.weekday),minute=+part.hour*60+ +part.minute,work=day>0&&day<6
  if(work&&minute>=from*60&&minute<to*60)return {open:true,left:to*60-minute,done:(minute-from*60)/((to-from)*60)}
  // shortcut: a clock change between now and Monday shifts this countdown by an hour, exact again on the day
  let left=from*60-minute,next=day
  if(left<=0){left+=DAY;next++}
  while(next%7===0||next%7===6){left+=DAY;next++}
  return {open:false,left,done:0}
}

const $=q=>document.querySelector(q)
const fa=(v,digits=0)=>v.toLocaleString('fa-IR',{maximumFractionDigits:digits})
const span=m=>m>=DAY?fa(Math.floor(m/DAY))+' روز و '+fa(Math.floor(m%DAY/60))+' ساعت':m>=60?fa(Math.floor(m/60))+' ساعت و '+fa(m%60)+' دقیقه':fa(m)+' دقیقه'
export function mountTools(){
  const form=$('#lot'),inputs=[...form.querySelectorAll('input')]
  const units={balance:v=>fa(v)+' دلار',risk:v=>fa(v,1)+'٪',stop:v=>fa(v,1)+' دلار',ratio:v=>'۱ به '+fa(v,1)}
  const calculate=()=>{
    const values=Object.fromEntries(inputs.map(i=>[i.name,+i.value])),{lots,loss,profit}=lotSize(values)
    for(const i of inputs){
      i.style.setProperty('--fill',(i.value-i.min)/(i.max-i.min)*100+'%')
      i.closest('label').querySelector('output').textContent=units[i.name](+i.value)
      i.setAttribute('aria-valuetext',units[i.name](+i.value))
    }
    $('#lots').textContent=lots?lots.toLocaleString('fa-IR',{minimumFractionDigits:2}):'—'
    $('#loss').textContent=lots?fa(loss)+' دلار':'—'
    $('#profit').textContent=lots?fa(profit)+' دلار':'—'
    $('#lot-note').textContent=lots?'هر لات ۱۰۰ اونس فرض شده است. مشخصات نماد را با بروکر خود تطبیق دهید.':'با این ریسک، حجم از حداقل ۰٫۰۱ لات کمتر می‌شود. حد ضرر را کوتاه‌تر یا ریسک را بیشتر کنید.'
  }
  form.oninput=calculate
  form.onsubmit=e=>e.preventDefault()
  calculate()
  const clock=()=>{
    const now=new Date()
    $('#sessions').innerHTML=sessions.map(([name,zone,from,to])=>{
      const s=sessionAt(now,zone,from,to),time=now.toLocaleTimeString('fa-IR',{timeZone:zone,hour:'2-digit',minute:'2-digit'})
      return '<li'+(s.open?' class="open"':'')+'><b>'+name+'</b><time>'+time+'</time><span>'+(s.open?'باز · '+span(s.left)+' تا پایان':'بسته · '+span(s.left)+' تا شروع')+'</span><i style="--done:'+s.done+'"></i></li>'
    }).join('')
  }
  clock()
  setInterval(clock,20000)
}
