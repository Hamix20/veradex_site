const assert=require('node:assert/strict')
const puppeteer=require('puppeteer-core')
const {pathToFileURL}=require('node:url')
const {readFileSync}=require('node:fs')

;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    const films=JSON.parse(readFileSync('src/gold/film/films.json'))
    // The picture a visitor sees right now: the live portrait or one of the films.
    const seen=()=>page.evaluate(()=>{
      const el=[...document.querySelectorAll('.studio video,#studio')].find(e=>+getComputedStyle(e).opacity>.99)
      if(!el)return null
      const c=document.createElement('canvas'),g=c.getContext('2d')
      c.width=64;c.height=40
      g.drawImage(el,0,0,64,40)
      const data=g.getImageData(0,0,64,40).data
      let light=0
      for(let i=0;i<data.length;i++)if(i%4<3)light+=data[i]
      return {kind:el.tagName,light:light/7680,time:el.currentTime,shown:[...document.querySelectorAll('.studio video,#studio')].filter(e=>+getComputedStyle(e).opacity>.01).length}
    })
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
    // The film itself: it runs like a video, without a stop or a jump, on every part.
    const go=p=>page.evaluate(p=>scrollTo({top:p*(document.querySelector('#experience').offsetHeight-document.querySelector('.screen').clientHeight)/4.55,behavior:'instant'}),p)
    for(const [name,p] of [['human',.42],['semi',2.08],['auto',3.1]]){
      await go(p)
      await new Promise(r=>setTimeout(r,1500))
      await page.mouse.wheel({deltaY:60})
      await new Promise(r=>setTimeout(r,2200))
      const run=await page.evaluate(()=>new Promise(done=>{
        const video=[...document.querySelectorAll('.studio video')].find(v=>+v.style.opacity===1),at=[],start=performance.now()
        let pauses=0
        video?.addEventListener('pause',()=>pauses++)
        const read=now=>{at.push([now-start,video?.currentTime,+video?.style.opacity]);now-start<4000?requestAnimationFrame(read):done({at,pauses,length:video?.duration})}
        requestAnimationFrame(read)
      }))
      assert.ok(Math.abs(run.length-films[name].seconds)<.1,name+' length '+run.length)
      const stalls=run.at.filter((x,i)=>i&&x[1]<run.at[i-1][1]-.001).length,[first,last]=[run.at[0],run.at.at(-1)],rate=(last[1]-first[1])/(last[0]-first[0])*1000
      assert.equal(stalls,0,name+' jumps back')
      assert.equal(run.pauses,0,name+' keeps pausing')
      assert.ok(rate>.85&&rate<1.2,name+' plays at '+rate)
      assert.ok(run.at.every(x=>x[2]===1),name+' flickers')
      const longest=Math.max(...run.at.map((x,i)=>{let k=i;while(k&&run.at[k-1][1]===x[1])k--;return x[0]-run.at[k][0]}))
      assert.ok(longest<250,name+' freezes for '+longest)
      console.log(name,'plays at',rate.toFixed(2),'longest still',Math.round(longest)+'ms')
    }
    while(!await page.$('.play-scene[data-replay]')){
      await page.mouse.wheel({deltaY:220})
      await new Promise(r=>setTimeout(r,140))
      const now=await seen()
      assert.ok(!now||now.shown===1,'two pictures at once')
      assert.ok(await page.evaluate(()=>document.querySelector('.screen').dataset.index)<5)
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
    await page.waitForSelector('.has-studio canvas[data-renderer=canvas]')
    await sweep()
    // Four stops must show four different, non-empty pictures.
    const pictures=new Set()
    for(let i=0;i<4;i++){
      await page.evaluate(i=>document.querySelectorAll('.modes button')[i].click(),i)
      await page.waitForSelector('.screen[data-index="'+(i+1)+'"]')
      await new Promise(r=>setTimeout(r,2200))
      const now=await seen()
      assert.ok(now?.light>9,'stop '+(i+1)+' is dark: '+now?.light)
      assert.equal(now.kind,i%3?'CANVAS':'VIDEO','stop '+(i+1))
      pictures.add(now.light.toFixed(2))
    }
    assert.equal(pictures.size,4)
    assert.deepEqual(errors,[])
    console.log('Fast sweep and playback without WebGL passed')
  }finally{await browser.close()}
})()
