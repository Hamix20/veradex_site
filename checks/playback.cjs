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
    // Scrolling back pauses. One notch forward must glide, without a stop, and keep playing.
    await page.mouse.wheel({deltaY:-125})
    await page.waitForSelector('.play-scene[aria-pressed=false]')
    await page.mouse.wheel({deltaY:125})
    await page.waitForSelector('.play-scene[aria-pressed=true]')
    await new Promise(r=>setTimeout(r,900))
    const track=await page.evaluate(()=>new Promise(done=>{
      const at=[],start=performance.now()
      const read=now=>{at.push([now-start,scrollY]);now-start<2500?requestAnimationFrame(read):done(at)}
      requestAnimationFrame(read)
    }))
    const speeds=[]
    for(let t=0;t<2300;t+=100){
      const near=ms=>track.find(x=>x[0]>=ms)
      speeds.push((near(t+200)[1]-near(t)[1])/(near(t+200)[0]-near(t)[0])*1000)
    }
    assert.ok(Math.min(...speeds)>25,'film stalls: '+speeds.map(Math.round))
    assert.ok(Math.max(...speeds)<Math.min(...speeds)*3,'film jerks: '+speeds.map(Math.round))
    while(!await page.$('.play-scene[data-replay]')){
      await page.mouse.wheel({deltaY:220})
      await new Promise(r=>setTimeout(r,140))
      assert.ok(await page.evaluate(()=>document.querySelector('.screen').dataset.index)<5)
    }
    assert.equal(await page.$eval('.screen',el=>el.dataset.index),'4')
    await page.click('.play-scene')
    await page.waitForSelector('.screen[data-index="0"]')
    await page.click('.play-scene')
    await page.waitForSelector('.play-scene[aria-pressed=false]')
    assert.equal(movies.length,0)
    console.log('Smooth playback, rewind, replay and pause passed')
    // Sweep every cut faster than the photographs can load, both ways.
    const sweep=async()=>{
      for(const direction of [1,-1])for(let i=0;i<=40;i++){
        await page.evaluate(p=>scrollTo({top:p*(document.querySelector('#experience').offsetHeight-innerHeight)/4.55,behavior:'instant'}),direction>0?i/10:4-i/10)
        await new Promise(r=>setTimeout(r,45))
      }
    }
    await sweep()
    await page.evaluateOnNewDocument(()=>{
      const original=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:original.call(this,type,...args)
      }
    })
    await page.goto('about:blank')
    await page.setViewport({width:390,height:844})
    await page.goto(url)
    await page.waitForSelector('.has-studio canvas[data-renderer=canvas]')
    await sweep()
    // Four stops must show four different, non-empty pictures.
    const pictures=new Set()
    for(let i=0;i<4;i++){
      await page.evaluate(i=>document.querySelectorAll('.modes button')[i].click(),i)
      await page.waitForSelector('.screen[data-index="'+(i+1)+'"]')
      await new Promise(r=>setTimeout(r,2200))
      const light=await page.$eval('#studio',c=>[...c.getContext('2d').getImageData(0,0,c.width,c.height).data].reduce((a,b,i)=>i%4<3?a+b:a,0)/(c.width*c.height*3))
      assert.ok(light>12,'stop '+(i+1)+' is dark: '+light)
      pictures.add(light.toFixed(2))
    }
    assert.equal(pictures.size,4)
    assert.deepEqual(errors,[])
    assert.equal(movies.length,0)
    console.log('Fast sweep and 2D canvas fallback passed')
  }finally{await browser.close()}
})()
