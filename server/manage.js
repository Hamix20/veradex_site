import {randomBytes} from 'node:crypto'
import {createUser,one,run,all,review,day,message,passwordHash,transaction} from './store.js'

const [, ,action,value,...words]=process.argv
if(action==='demo'){
  if(one("SELECT id FROM users WHERE login='demo'")) throw Error('Demo already exists')
  const password=process.env.VERADEX_DEMO_PASSWORD||randomBytes(12).toString('base64url')
  if(password.length<10||password.length>128)throw Error('Use 10–128 characters')
  const hash=await passwordHash(password)
  transaction(()=>{
    const uid=createUser('demo','مهران',hash,1)
    const now=Date.now()
    run("INSERT INTO orders(uid,plan,account,amount,status,created,started,expires) VALUES(?,'DEMO','91283190','0','approved',?,?,?)",uid,now-day*2,now-day*2,now+day*5)
    run("INSERT INTO orders(uid,plan,account,amount,receipt,created) VALUES(?,'MONTHLY','91283190','53.1','VDX-SAMPLE-1204',?)",uid,now)
    message(uid,'نسخهٔ آزمایشی آماده است','راهنمای نصب و تصاویر پنل در بخش فایل‌ها در دسترس است.')
    message(uid,'درخواست پرداخت ثبت شد','درخواست اشتراک ماهانه در انتظار بررسی است. این رکورد برای نمایش پنل ایجاد شده است.')
  })
  console.log('Username: demo',process.env.VERADEX_DEMO_PASSWORD?'(configured password)':'Password: '+password)
}else if(action==='pending'){
  console.table(all("SELECT orders.* FROM orders JOIN users ON uid=users.id WHERE status='pending' AND sample=0"))
}else if(['approve','reject'].includes(action)){
  review(Number(value),action==='approve')
}else if(action==='message' && words.length){
  const user=one('SELECT id FROM users WHERE login=?',value)
  if(!user)throw Error('Unknown username')
  message(user.id,'پیام پشتیبانی',words.join(' '))
}else{
  throw Error('Use demo | pending | approve ID | reject ID | message USER TEXT')
}
