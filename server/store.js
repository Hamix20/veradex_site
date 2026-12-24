import {DatabaseSync} from 'node:sqlite'
import {randomBytes, scrypt, timingSafeEqual} from 'node:crypto'
import {promisify} from 'node:util'
import {mkdirSync} from 'node:fs'
import {join} from 'node:path'

const dir=process.env.VERADEX_DATA || 'data'
mkdirSync(dir,{recursive:true,mode:0o700})
const db=new DatabaseSync(join(dir,'panel.sqlite'))
db.exec(`
  PRAGMA journal_mode=WAL;
  PRAGMA busy_timeout=5000;
  CREATE TABLE IF NOT EXISTS users(
    id INTEGER PRIMARY KEY, login TEXT UNIQUE, name TEXT, password TEXT, theme TEXT DEFAULT 'gold',
    sample INTEGER DEFAULT 0, ref TEXT UNIQUE, invited_by INTEGER REFERENCES users(id)
  );
  CREATE TABLE IF NOT EXISTS sessions(
    hash TEXT PRIMARY KEY, uid INTEGER REFERENCES users(id), expires INTEGER
  );
  CREATE TABLE IF NOT EXISTS orders(
    id INTEGER PRIMARY KEY, uid INTEGER REFERENCES users(id), plan TEXT, account TEXT,
    amount TEXT, receipt TEXT, status TEXT DEFAULT 'pending', created INTEGER,
    started INTEGER, expires INTEGER
  );
  CREATE UNIQUE INDEX IF NOT EXISTS one_trial ON orders(uid) WHERE plan='DEMO';
  CREATE UNIQUE INDEX IF NOT EXISTS one_open_order ON orders(uid) WHERE status='pending';
  CREATE TABLE IF NOT EXISTS messages(
    id INTEGER PRIMARY KEY, uid INTEGER REFERENCES users(id), title TEXT, body TEXT,
    created INTEGER, seen INTEGER DEFAULT 0
  );
`)
export const one=(sql,...args)=>db.prepare(sql).get(...args)
export const all=(sql,...args)=>db.prepare(sql).all(...args)
export const run=(sql,...args)=>db.prepare(sql).run(...args)
export function transaction(fn){
  db.exec('BEGIN IMMEDIATE')
  try{const result=fn();db.exec('COMMIT');return result}
  catch(e){db.exec('ROLLBACK');throw e}
}

const derive=promisify(scrypt)
export async function passwordHash(password,salt=randomBytes(16).toString('hex')){
  const key=await derive(password,salt,64,{N:32768,maxmem:64*1024*1024})
  return salt+'.'+key.toString('hex')
}
export async function matches(password,stored){
  const check=await passwordHash(password,stored?.split('.')[0])
  return !!stored && timingSafeEqual(Buffer.from(check),Buffer.from(stored))
}
export const day=86400000
export const plans=[
  ['MONTHLY','ماهانه',30,'59'],['QUARTERLY','سه‌ماهه',90,'159'],
  ['SEMIANNUAL','شش‌ماهه',180,'299'],['YEARLY','سالانه',365,'549']
].map(([id,name,days,samplePrice])=>({id,name,days,samplePrice}))

export function message(uid,title,body){
  run('INSERT INTO messages(uid,title,body,created) VALUES(?,?,?,?)',uid,title,body,Date.now())
}
export function createUser(login,name,hash,sample=0,inviter=null){
  const ref=randomBytes(8).toString('hex')
  const {lastInsertRowid:id}=run('INSERT INTO users(login,name,password,sample,ref,invited_by) VALUES(?,?,?,?,?,?)',login,name,hash,sample,ref,inviter)
  message(id,'به ورادیکس خوش آمدید','برای شروع، درخواست نسخهٔ آزمایشی را با شماره حساب متاتریدر ۵ ثبت کنید.')
  return id
}
export function review(id,approved){
  transaction(()=>{
    const order=one("SELECT * FROM orders WHERE id=? AND status='pending'",id)
    if(!order) throw Error('Pending request not found')
    const days=order.plan==='DEMO'?7:plans.find(p=>p.id===order.plan).days
    const last=one('SELECT MAX(expires) AS end FROM orders WHERE uid=? AND account=?',order.uid,order.account)
    const start=Math.max(Date.now(),last.end||0)
    run('UPDATE orders SET status=?,started=?,expires=? WHERE id=?',approved?'approved':'rejected',approved?start:null,approved?start+days*day:null,id)
    message(order.uid,approved?'درخواست اشتراک تأیید شد':'درخواست اشتراک رد شد',
      'درخواست شماره '+id+' برای حساب '+order.account+(approved?' تأیید شد. جزئیات را در نمای کلی ببینید.':' تأیید نشد. برای بررسی با پشتیبانی تماس بگیرید.'))
  })
}
