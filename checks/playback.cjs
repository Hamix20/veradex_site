const assert=require('node:assert/strict')
const puppeteer=require('puppeteer-core')
const {pathToFileURL}=require('node:url')

;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    const movies=[]
    page.on('request',req=>{if(req.url().endsWith('.mp4'))movies.push(req.url())})
    page.on('pageerror',e=>errors.push(e.message))
    await page.setViewport({width:1280,height:800})
    const url=(process.env.STUDIO_ORIGIN||pathToFileURL('Veradex-Eagle.html').href)+'#experience'
    await page.goto(url)
    await page.waitForSelector('.has-studio canvas#studio')
    await page.click('.play-scene')
    await page.waitForSelector('.screen[data-index="1"]')
    await page.mouse.wheel({deltaY:125})
    await page.waitForSelector('.play-scene[aria-pressed=false]')
    assert.ok(await page.evaluate(()=>scrollY>0))
    await page.click('.play-scene')
    await page.waitForSelector('.play-scene[data-replay]',{timeout:55000})
    assert.equal(await page.$eval('.screen',el=>el.dataset.index),'4')
    await page.click('.play-scene')
    await page.waitForSelector('.screen[data-index="0"]')
    await page.click('.play-scene')
    await page.waitForSelector('.play-scene[aria-pressed=false]')
    assert.equal(movies.length,0)
    console.log('Playback, scroll interrupt, resume, replay and pause passed')
    await page.evaluateOnNewDocument(()=>{
      const original=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:original.call(this,type,...args)
      }
    })
    await page.goto('about:blank')
    await page.setViewport({width:390,height:844})
    await page.goto(url)
    await page.waitForSelector('.has-studio video')
    await page.evaluate(()=>document.querySelectorAll('.modes button')[3].click())
    await page.waitForFunction(()=>document.querySelector('video').currentTime>13)
    await page.screenshot({path:'dist/movie-desk.png'})
    await page.click('.modes button:nth-child(2)')
    await page.waitForFunction(()=>Math.abs(document.querySelector('video').currentTime-6)<.08)
    await page.screenshot({path:'dist/movie-semi.png'})
    assert.deepEqual(errors,[])
    if(process.env.STUDIO_ORIGIN)assert.equal(movies.length,1)
    console.log('Video fallback and reverse seeking passed')
  }finally{await browser.close()}
})()
