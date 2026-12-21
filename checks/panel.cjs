const puppeteer=require('puppeteer-core')
const sharp=require('sharp')
const assert=require('node:assert/strict')
;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text())})
    const base='http://127.0.0.1:3100/dashboard/'
    for(const [width,height] of [[1440,950],[390,844],[768,1024],[320,740]]){
      await page.setViewport({width,height})
      const snap=async name=>{
        await page.evaluate(()=>document.fonts.ready)
        await sharp(await page.screenshot()).resize(Math.min(width,1250)).jpeg({quality:93}).toFile('dist/'+name+width+'.jpg')
      }
      await page.goto(base)
      await page.waitForSelector('[name="login"]')
      await page.waitForSelector('.cover img')
      await snap('login')
      await page.type('[name="login"]','demo')
      await page.type('[name="password"]',process.env.VERADEX_DEMO_PASSWORD)
      await page.click('form button')
      await page.waitForSelector('.hero',{timeout:5000})
      await page.evaluate(()=>Promise.all(Array.from(document.images,img=>img.decode())))
      await snap('dashboard')
      for(const tab of ['files','messages','payments','demo','buy','referrals','settings']){
        if(width<=1080)await page.click('header .mobile')
        await page.click('nav [data-page="'+tab+'"]')
        await page.waitForSelector('nav [aria-current="page"][data-page="'+tab+'"]')
        assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width,tab+' '+width)
        if(tab==='files'){
          await page.waitForFunction(()=>document.querySelector('video')?.duration===28,{timeout:5000})
          await page.$eval('video',video=>{video.currentTime=2})
        }
        await snap(tab)
        if(tab==='buy'){
          await page.click('[data-plan="YEARLY"]')
          await page.click('.check input')
          await page.click('form .primary')
          assert.match(await page.$eval('.form-card',e=>e.textContent),/پیش‌نمایش/)
        }
      }
      await page.click('.exit')
      await page.waitForSelector('[name="login"]')
      console.log('Passed',width)
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})()
