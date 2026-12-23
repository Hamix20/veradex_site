import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn,execFileSync} from 'node:child_process'
import {mkdtempSync,rmSync,writeFileSync} from 'node:fs'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {once} from 'node:events'
import {randomBytes} from 'node:crypto'

test('accounts, preferences, review, download entitlement and logout',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'veradex-test-'))
  const trial=join(dir,'trial.txt')
  writeFileSync(trial,'sample file')
  const env={...process.env,PORT:'31871',HOST:'127.0.0.1',VERADEX_DATA:dir,VERADEX_TRIAL_FILE:trial,
    VERADEX_WALLET:'test',VERADEX_NETWORK:'test',VERADEX_MONTHLY:'15'}
  const child=spawn(process.execPath,['server/start.js'],{env,stdio:['ignore','pipe','inherit']})
  t.after(async()=>{
    if(child.exitCode===null){const exit=once(child,'exit');child.kill();await exit}
    rmSync(dir,{recursive:true,force:true,maxRetries:4})
  })
  await Promise.race([once(child.stdout,'data'),once(child,'exit').then(()=>{throw Error('server stopped')})])
  const base='http://127.0.0.1:31871/api/veradex/'
  function client(){
    let cookie=''
    return async (action,body,status=200)=>{
      const res=await fetch(base+action,{method:body?'POST':'GET',headers:{cookie,'Content-Type':'application/json','X-Veradex':'1'},body:body?JSON.stringify(body):undefined})
      if(res.headers.has('set-cookie'))cookie=res.headers.get('set-cookie').split(';')[0]
      assert.equal(res.status,status,action)
      return res.headers.get('Content-Type').startsWith('application/json')?res.json():res.text()
    }
  }
  const a=client(),b=client(),other=client()
  const account={login:'user1',name:'نام آزمایشی',password:randomBytes(15).toString('hex')}
  assert.equal(await a('me'),null)
  const first=await a('register',account)
  assert.equal(first.login,account.login)
  assert.equal(first.password,undefined)
  await b('register',account,409)
  await b('register',{...account,login:'user2',ref:first.ref})
  await other('login',account)
  await a('settings',{theme:'iris',name:'ورادیکس'})
  const state=await a('me')
  assert.equal(state.invites,1)
  assert.equal(state.theme,'iris')
  assert.equal((await b('me')).theme,'gold')
  assert.equal((await a('read',{id:'all'})).messages[0].seen,1)
  const order={account:'1234567',plan:'DEMO'}
  const id=(await a('order',order)).orders[0].id
  await a('file/'+id,null,403)
  await a('order',order,400)
  await b('order',order,400)
  execFileSync(process.execPath,['server/manage.js','approve',String(id)],{env})
  assert.equal(await a('file/'+id),'sample file')
  await b('file/'+id,null,403)
  await a('order',order,400)
  await a('order',{...order,plan:'MONTHLY'},400)
  const paid=await a('order',{...order,plan:'MONTHLY',receipt:'test_receipt',amount:'0'})
  assert.equal(paid.orders[0].amount,'15')
  assert.equal(paid.orders[0].status,'pending')
  assert.equal((await b('me')).orders.length,0)
  const password=randomBytes(15).toString('hex')
  await a('password',{password,current:account.password})
  assert.equal(await other('me'),null)
  await a('logout',{})
  assert.equal(await a('me'),null)
  await a('login',account,401)
  await a('login',{...account,password})
  await a('logout',{})
})
