const assert=require('node:assert/strict')
const puppeteer=require('puppeteer-core')
const {pathToFileURL}=require('node:url')

;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.setViewport({width:1280,height:800})
    const url=(process.env.STUDIO_ORIGIN||pathToFileURL('Veradex-Eagle.html').href)+'#experience'
    await page.goto(url)
    await page.waitForSelector('.has-studio #studio')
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
    // The film itself: it runs like a video, without a stop or a jump, in every part.
    const go=p=>page.evaluate(p=>scrollTo({top:p*(document.querySelector('#experience').offsetHeight-document.querySelector('.screen').clientHeight)/4.55,behavior:'instant'}),p)
    for(const p of [.4,1.6,2.6,3.5]){
      await go(p)
      await new Promise(r=>setTimeout(r,1500))
      await page.mouse.wheel({deltaY:60})
      await new Promise(r=>setTimeout(r,2200))
      const run=await page.evaluate(()=>new Promise(done=>{
        const video=document.querySelector('#studio'),at=[],start=performance.now()
        let pauses=0
        video.addEventListener('pause',()=>pauses++)
        const read=now=>{at.push([now-start,video.currentTime]);now-start<3500?requestAnimationFrame(read):done({at,pauses,length:video.duration})}
        requestAnimationFrame(read)
      }))
      const rate=(run.at.at(-1)[1]-run.at[0][1])/(run.at.at(-1)[0]-run.at[0][0])*1000
      const longest=Math.max(...run.at.map((x,i)=>{let k=i;while(k&&run.at[k-1][1]===x[1])k--;return x[0]-run.at[k][0]}))
      assert.ok(Math.abs(run.length-72)<.1,'length '+run.length)
      assert.ok(run.at.every((x,i)=>!i||x[1]>=run.at[i-1][1]-.001),p+' jumps back')
      assert.equal(run.pauses,0,p+' keeps pausing')
      assert.ok(rate>.85&&rate<1.2,p+' plays at '+rate)
      assert.ok(longest<250,p+' freezes for '+longest)
      console.log(p,'plays at',rate.toFixed(2),'longest still',Math.round(longest)+'ms')
    }
    // Left standing between two scenes, the picture comes back into focus and stays there.
    for(const p of [.6,1.5,2.5,3.5]){
      await go(p)
      await new Promise(r=>setTimeout(r,3500))
      const at=await page.$eval('#studio',v=>({t:v.currentTime,still:v.paused}))
      const meet=[6,12.5,18.5,24.5,30.5,36,44,50.5,58,64].find(m=>Math.abs(at.t-m)<.9)
      assert.ok(at.still&&!meet,p+' rests out of focus at '+at.t)
    }
    while(!await page.$('.play-scene[data-replay]')){
      await page.mouse.wheel({deltaY:220})
      await new Promise(r=>setTimeout(r,140))
    }
    assert.equal(await page.$eval('.screen',el=>el.dataset.index),'4')
    await page.click('.play-scene')
    await page.waitForSelector('.screen[data-index="0"]')
    await page.click('.play-scene')
    await page.waitForSelector('.play-scene[aria-pressed=false]')
    console.log('Smooth playback, rewind, replay and pause passed')
    // Sweep every cut faster than the films can follow, both ways.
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
    await page.waitForSelector('.has-studio #studio')
    await sweep()
    // Four stops must show four different, non-empty pictures.
    const pictures=new Set()
    for(let i=0;i<4;i++){
      await page.evaluate(i=>document.querySelectorAll('.modes button')[i].click(),i)
      await page.waitForSelector('.screen[data-index="'+(i+1)+'"]')
      await new Promise(r=>setTimeout(r,2200))
      pictures.add(Math.round(await page.$eval('#studio',v=>v.currentTime)))
    }
    assert.equal(pictures.size,4)
    assert.deepEqual(errors,[])
    console.log('Fast sweep and playback without WebGL passed')
  }finally{await browser.close()}
})()
