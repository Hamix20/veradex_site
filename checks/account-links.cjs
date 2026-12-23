const puppeteer=require('puppeteer-core')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
const {mkdtempSync,rmSync}=require('node:fs')
const {tmpdir}=require('node:os')
const {join}=require('node:path')
const {randomBytes}=require('node:crypto')

;(async()=>{
  const dir=mkdtempSync(join(tmpdir(),'vdx-links-'))
  const env={...process.env,VERADEX_DATA:dir,NODE_ENV:'test',HOST:'127.0.0.1',PORT:'31885'}
  const server=spawn(process.execPath,['server/start.js'],{env,stdio:['ignore','pipe','inherit']})
  let browser
  try{
    await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server stopped')})])
    // Telegram and other apps read this picture for link previews.
    const share=await fetch('http://127.0.0.1:31885/share.jpg')
    assert.deepEqual([share.status,share.headers.get('content-type')],[200,'image/jpeg'])
    const page0=await(await fetch('http://127.0.0.1:31885/')).text(),code=await(await fetch('http://127.0.0.1:31885'+page0.match(/\/assets\/index-[^"]+\.js/)[0])).text()
    for(const film of ['human','semi','auto']){
      const part=await fetch('http://127.0.0.1:31885'+code.match(new RegExp('/assets/'+film+'-[\\w-]+\\.mp4'))[0],{headers:{range:'bytes=100-199'}})
      assert.deepEqual([part.status,part.headers.get('content-type'),(await part.arrayBuffer()).byteLength],[206,'video/mp4',100],film)
    }
    browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true})
    const page=await browser.newPage()
    await page.setViewport({width:1440,height:900})
    const base='http://127.0.0.1:31885'
    await page.goto(base+'/#experience')
    const links=await page.$$eval('a',all=>all.map(a=>a.href))
    assert.ok(links.every(url=>new URL(url).origin===base))
    const panel=base+'/dashboard/'
    for(const query of ['','?auth=register','?auth=login','?tab=demo','?tab=buy&plan=YEARLY']){
      assert.ok(links.includes(panel+query))
    }
    await page.click('#nav a[href$="register"]')
    await page.waitForSelector('form[data-action="register"]')
    await page.click('.switch')
    await page.waitForSelector('form[data-action="login"]')
    assert.equal(page.url(),panel+'?auth=login')
    await page.goBack()
    await page.waitForSelector('[name="name"]')
    const password=randomBytes(14).toString('hex')
    await page.type('[name="name"]','Test')
    async function signIn(){
      await page.type('[name="login"]','testuser')
      await page.type('[name="password"]',password)
      await page.click('form .primary')
      await page.waitForSelector('aside')
    }
    await signIn()
    assert.equal(page.url(),panel)
    await page.click('aside [data-do="logout"]')
    await page.waitForSelector('form[data-action="login"]')
    await page.goto(panel+'?tab=buy&plan=YEARLY')
    await page.waitForSelector('form[data-action="login"]')
    await signIn()
    await page.waitForSelector('.plan.chosen [data-plan="YEARLY"]')
    assert.equal(page.url(),panel+'?tab=buy&plan=YEARLY')
    console.log('Same-host links, register, login, plan selection and logout passed')
  }finally{
    await browser?.close()
    if(server.exitCode===null){const exit=once(server,'exit');server.kill();await exit}
    rmSync(dir,{recursive:true,force:true,maxRetries:4})
  }
})()
