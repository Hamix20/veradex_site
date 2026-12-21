const puppeteer = require('puppeteer-core')
const sharp = require('sharp')
const assert = require('node:assert/strict')
const {pathToFileURL} = require('node:url')
const path = require('node:path')
;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage()
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    const url=pathToFileURL(path.resolve('Veradex-Eagle.html')).href
    const wait=n=>new Promise(r=>setTimeout(r,n))
    for(const [width,height] of [[1440,900],[390,844]]){
      await page.setViewport({width,height})
      await page.goto(url)
      await page.evaluate(()=>document.fonts.ready)
      await wait(1380)
      const snap=async label=>sharp(await page.screenshot()).resize(Math.min(width,1100)).jpeg({quality:94}).toFile('dist/'+label+'-'+width+'.jpg')
      await snap('flight')
      await wait(1150)
      await snap('morph')
      await wait(1800)
      assert.equal(await page.$('.flight'),null)
      assert.equal(await page.$eval('.brand img',el=>getComputedStyle(el).opacity),'1')
      assert.equal(await page.$eval('#actor img',el=>el.hidden),true)
      await snap('landing')
      await page.click('.brand')
      await wait(200)
      assert.ok(await page.$('.flight'))
      await page.mouse.wheel({deltaY:280})
      await wait(1600)
      assert.equal(await page.$('.flight'),null)
      for(const mode of [2,3]){
        await page.evaluate(i=>document.querySelectorAll('.modes button')[i-1].click(),mode)
        await wait(2100)
        assert.equal(await page.$eval('.modes [aria-pressed=true]',el=>el.querySelector('span').textContent),'0'+mode)
        await snap('silver-'+mode)
      }
      console.log(width,'landing, replay, scroll skip OK')
    }
    await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
    await page.goto('about:blank')
    await page.goto(url)
    // Production keeps motion enabled independently of the system preference.
    await page.waitForSelector('.flight',{timeout:5000})
    await page.keyboard.press('Escape')
    await page.waitForSelector('.flight',{hidden:true})
    assert.deepEqual(errors,[])
    console.log('intro skip with OS reduce-motion OK')
  }finally{await browser.close()}
})()
