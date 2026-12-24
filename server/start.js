import {createServer} from 'node:http'
import {randomBytes,createHash} from 'node:crypto'
import {createReadStream,statSync} from 'node:fs'
import {extname,join} from 'node:path'
import {all,one,run,createUser,passwordHash,matches,day,message,plans,transaction} from './store.js'

const api='/api/veradex/'
const mime={'.html':'text/html; charset=utf-8','.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.svg':'image/svg+xml','.glb':'model/gltf-binary','.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg'}
const digest=value=>createHash('sha256').update(value).digest('hex')
function fail(error,status=400){throw Object.assign(Error(error),{status})}
function send(res,data,status=200){
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(data))
}
function file(res,path,type){
  if(!path||!statSync(path,{throwIfNoEntry:false})?.isFile())fail('فایل در دسترس نیست.',404)
  res.setHeader('Content-Type',type||mime[extname(path)]||'application/octet-stream')
  createReadStream(path).on('error',()=>res.destroy()).pipe(res)
}
const limits=new Map()
function throttle(key,max){
  let limit=limits.get(key)
  if(!limit||limit.end<Date.now()){
    limit={end:Date.now()+60000,count:0}
    limits.set(key,limit)
  }
  if(++limit.count>max)fail('یک دقیقه دیگر دوباره تلاش کنید.',429)
}
setInterval(()=>{
  for(const [key,val] of limits)if(val.end<Date.now())limits.delete(key)
  run('DELETE FROM sessions WHERE expires<=?',Date.now())
},60000).unref()

async function input(req){
  if(req.headers['content-type']!=='application/json'||!req.headers['x-veradex']||
    req.headers['sec-fetch-site']==='cross-site')fail('درخواست نامعتبر است.',403)
  const chunks=[]
  let size=0
  for await(const chunk of req){
    if((size+=chunk.length)>8192)fail('درخواست بیش از حد بزرگ است.',413)
    chunks.push(chunk)
  }
  let data
  try{data=JSON.parse(Buffer.concat(chunks).toString())}catch{}
  if(!data||typeof data!=='object'||Array.isArray(data)||Object.values(data).some(v=>typeof v!=='string'))fail('فرم نامعتبر است.')
  return data
}
function checkPassword(pw=''){
  if(pw.length<10||pw.length>128)fail('رمز باید بین ۱۰ و ۱۲۸ کاراکتر باشد.')
}
function checkName(name=''){
  if(!name.trim()||name.length>44)fail('نام نمایشی معتبر وارد کنید.')
}
function catalog(user){
  return plans.map(({id,name,days,samplePrice})=>{
    const price=user.sample?samplePrice:process.env['VERADEX_'+id]
    return {id,name,days,price:/^\d+(\.\d{1,6})?$/.test(price)&&+price>0?price:null}
  })
}
const packagePath=plan=>plan==='DEMO'?process.env.VERADEX_TRIAL_FILE:process.env.VERADEX_FULL_FILE
function state(user){
  const {id,login,name,theme,ref,sample}=user
  const orders=all('SELECT * FROM orders WHERE uid=? ORDER BY id DESC',id)
  for(const o of orders){
    o.available=!sample&&o.started&&o.started<=Date.now()&&o.expires>Date.now()&&
      !!packagePath(o.plan)&&!!statSync(packagePath(o.plan),{throwIfNoEntry:false})?.isFile()
  }
  return {login,name,theme,ref,sample,orders,plans:catalog(user),
    wallet:sample?'':process.env.VERADEX_WALLET||'',network:sample?'':process.env.VERADEX_NETWORK||'',
    invites:one('SELECT COUNT(*) AS n FROM users WHERE invited_by=?',id).n,
    messages:all('SELECT * FROM messages WHERE uid=? ORDER BY id DESC',id)}
}
async function handle(req,res){
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Referrer-Policy','same-origin')
  res.setHeader('X-Frame-Options','DENY')
  const path=new URL(req.url,'http://localhost').pathname
  if(!path.startsWith(api)){
    if(req.method!=='GET'&&req.method!=='HEAD')fail('روش نامعتبر',405)
    if(path==='/')return file(res,'dist/index.html')
    if(['/dashboard','/dashboard/','/dashboard/index.html'].includes(path))return file(res,'dist/dashboard/index.html')
    // Players ask for videos in parts, and Safari plays nothing without them.
    if(path==='/mt5-guide.mp4'||/^\/assets\/[a-zA-Z0-9._-]+\.mp4$/.test(path)){
      const src=join('dist',path)
      if(!statSync(src,{throwIfNoEntry:false})?.isFile())fail('صفحه موجود نیست',404)
      const size=statSync(src).size
      const range=req.headers.range?.match(/^bytes=(\d+)-(\d*)$/)
      res.setHeader('Accept-Ranges','bytes')
      if(!range){
        res.setHeader('Content-Length',size)
        return file(res,src,'video/mp4')
      }
      const start=Number(range[1]),end=Math.min(size-1,Number(range[2]||size-1))
      if(start>end){res.writeHead(416,{'Content-Range':'bytes */'+size});return res.end()}
      res.writeHead(206,{'Content-Type':'video/mp4','Content-Length':end-start+1,'Content-Range':'bytes '+start+'-'+end+'/'+size})
      createReadStream(src,{start,end}).on('error',()=>res.destroy()).pipe(res)
      return
    }
    if(path==='/mark.svg'||path==='/share.jpg'||/^\/assets\/[a-zA-Z0-9._-]+$/.test(path))return file(res,join('dist',path))
    fail('صفحه موجود نیست',404)
  }
  res.setHeader('Cache-Control','no-store')
  const action=path.slice(api.length)
  const token=req.headers.cookie?.match(/(?:^|;\s*)vdx_session=([\da-f]{64})(?:;|$)/)?.[1]||''
  const user=one('SELECT users.* FROM users JOIN sessions ON uid=id WHERE hash=? AND expires>?',digest(token),Date.now())
  const cookie=(value,ttl)=>{
    const secure=process.env.NODE_ENV==='production'||req.headers['x-forwarded-proto']==='https'
    res.setHeader('Set-Cookie','vdx_session='+value+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+ttl+(secure?'; Secure':''))
  }
  if(req.method==='GET'&&action==='me')return send(res,user?state(user):null)
  if(req.method==='GET'&&/^file\/\d+$/.test(action)&&user&&!user.sample){
    const order=one("SELECT plan FROM orders WHERE uid=? AND id=? AND status='approved' AND started<=? AND expires>?",user.id,Number(action.slice(5)),Date.now(),Date.now())
    if(!order)fail('اشتراک فعال پیدا نشد.',403)
    const src=packagePath(order.plan)
    if(src)res.setHeader('Content-Disposition','attachment; filename="Veradex'+(order.plan==='DEMO'?'-Trial':'')+extname(src).replace(/[^a-zA-Z0-9.]/g,'')+'"')
    return file(res,src,'application/octet-stream')
  }
  if(req.method!=='POST')fail('روش نامعتبر',405)
  const data=await input(req)
  if(action==='logout'){
    run('DELETE FROM sessions WHERE hash=?',digest(token))
    cookie('',0)
    return send(res,null)
  }
  if(action==='register'||action==='login'){
    const login=(data.login||'').trim().toLowerCase()
    const ip=process.env.VERADEX_TRUST_PROXY==='1'?req.headers['x-real-ip']||req.socket.remoteAddress:req.socket.remoteAddress
    throttle(ip,40)
    if(!/^[a-z0-9._-]{3,36}$/.test(login))fail('نام کاربری باید ۳ تا ۳۶ حرف انگلیسی یا عدد باشد.')
    throttle('login:'+login,10)
    const found=one('SELECT * FROM users WHERE login=?',login)
    let uid
    if(action==='register'){
      checkName(data.name)
      checkPassword(data.password)
      if(found||login==='demo')fail('این نام کاربری قبلاً ثبت شده است.',409)
      const inviter=one('SELECT id FROM users WHERE ref=? AND sample=0',data.ref||'')
      const hash=await passwordHash(data.password)
      uid=transaction(()=>{
        if(one('SELECT id FROM users WHERE login=?',login))fail('نام کاربری تکراری است.',409)
        return createUser(login,data.name.trim(),hash,0,inviter?.id||null)
      })
    }else{
      if(!await matches(data.password||'',found?.password))fail('نام کاربری یا رمز عبور اشتباه است.',401)
      uid=found.id
      if(!one('SELECT id FROM users WHERE id=? AND password=?',uid,found.password))fail('دوباره وارد شوید.',401)
    }
    const fresh=randomBytes(32).toString('hex')
    run('DELETE FROM sessions WHERE hash=?',digest(token))
    run('INSERT INTO sessions VALUES(?,?,?)',digest(fresh),uid,Date.now()+day*7)
    cookie(fresh,7*86400)
    return send(res,state(one('SELECT * FROM users WHERE id=?',uid)))
  }
  if(!user)fail('دوباره وارد شوید.',401)
  const uid=user.id
  throttle('user:'+uid,80)
  if(action==='settings'){
    checkName(data.name)
    if(!['gold','iris','mint'].includes(data.theme))fail('رنگ نامعتبر است.')
    run('UPDATE users SET name=?,theme=? WHERE id=?',data.name.trim(),data.theme,uid)
  }else if(action==='password'){
    if(user.sample)fail('امکان تغییر رمز حساب نمونه وجود ندارد.')
    throttle('password:'+uid,6)
    checkPassword(data.password)
    if(!await matches(data.current||'',user.password))fail('رمز فعلی صحیح نیست.')
    const hash=await passwordHash(data.password)
    transaction(()=>{
      if(!run('UPDATE users SET password=? WHERE id=? AND password=?',hash,uid,user.password).changes)fail('دوباره وارد شوید.',401)
      run('DELETE FROM sessions WHERE uid=? AND hash!=?',uid,digest(token))
    })
  }else if(action==='read'){
    if(data.id==='all')run('UPDATE messages SET seen=1 WHERE uid=?',uid)
    else run('UPDATE messages SET seen=1 WHERE uid=? AND id=?',uid,Number(data.id))
  }else if(action==='order'){
    if(user.sample)fail('ثبت درخواست در حساب نمونه غیرفعال است.')
    const {account,plan,receipt=''}=data
    const trial=plan==='DEMO'
    const item=catalog(user).find(p=>p.id===plan)
    if(!trial&&!item)fail('طرح معتبر نیست.')
    if(!/^[1-9]\d{3,15}$/.test(account))fail('شماره حساب متاتریدر معتبر وارد کنید.')
    const payable=!trial&&item.price&&process.env.VERADEX_WALLET&&process.env.VERADEX_NETWORK
    if(payable&&!/^[a-zA-Z0-9_-]{8,140}$/.test(receipt))fail('شناسه تراکنش معتبر وارد کنید.')
    transaction(()=>{
      if(one("SELECT id FROM orders WHERE uid=? AND status='pending'",uid))fail('درخواست قبلی در حال بررسی است.')
      if(trial&&one("SELECT orders.id FROM orders JOIN users ON users.id=uid WHERE sample=0 AND plan='DEMO' AND (uid=? OR account=?)",uid,account))fail('درخواست دمو قبلاً ثبت شده است.')
      run('INSERT INTO orders(uid,plan,account,amount,receipt,created) VALUES(?,?,?,?,?,?)',uid,plan,account,trial?'0':item.price,payable?receipt:null,Date.now())
      message(uid,trial?'درخواست دمو ثبت شد':'درخواست اشتراک ثبت شد','نتیجهٔ بررسی درخواست حساب '+account+' را در همین بخش دریافت می‌کنید.')
    })
  }else fail('درخواست نامعتبر',404)
  send(res,state(one('SELECT * FROM users WHERE id=?',uid)))
}

const port=Number(process.env.PORT||3100)
createServer((req,res)=>handle(req,res).catch(error=>{
  if(!error.status)console.error(error)
  if(!res.headersSent)send(res,{error:error.status?error.message:'خطای داخلی سرور'},error.status||500)
  else res.destroy()
})).listen(port,process.env.HOST||'127.0.0.1',()=>console.log('Veradex listening on port',port))
