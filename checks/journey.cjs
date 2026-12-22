const puppeteer=require('puppeteer-core')
const sharp=require('sharp')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(), errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
    const {smileAt,duration}=await import('../src/gold/smile.js')
    assert.equal(smileAt(0),0)
    assert.equal(smileAt(500),1)
    assert.equal(smileAt(2800),1)
    assert.equal(smileAt(duration),0)
    assert.equal(smileAt(0,.72),.72)
    for(const [width,height] of [[1440,900],[390,844]]){
      await page.setViewport({width,height})
      await page.goto(pathToFileURL('Veradex-Eagle.html').href+'#experience')
      await page.evaluate(()=>document.fonts.ready)
      await wait(1500)
      const snap=async name=>sharp(await page.screenshot()).resize(Math.min(width,1050)).jpeg({quality:91}).toFile('dist/'+name+width+'.jpg')
      assert.ok(await page.evaluate(()=>Array.from(document.links).filter(a=>a.pathname.startsWith('/dashboard/')).every(a=>a.origin==='https://hamixteam.ir')))
      await snap('home')
      await page.click('#greet')
      await wait(950)
      await snap('greet')
      for(const id of ['overview','features','plans','guide']){
        await page.evaluate(id=>document.getElementById(id).scrollIntoView({behavior:'instant'}),id)
        await wait(1450)
        await snap(id)
        assert.equal(await page.evaluate(()=>{
          const r=document.querySelector('#greet').getBoundingClientRect()
          return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.id
        }),'greet',width+' '+id)
      }
    }
    // From the film to the calculator, no section may ever cover the face. In the phone header it sits on top.
    for(const [width,height] of [[1440,900],[1024,768],[390,844]]){
      await page.setViewport({width,height})
      await page.goto('about:blank')
      await page.goto(pathToFileURL('Veradex-Eagle.html').href+'#experience')
      await page.waitForSelector('.has-studio')
      const covered=await page.evaluate(async()=>{
        const found=[],end=document.querySelector('#tools').offsetTop
        for(let y=document.querySelector('#experience').offsetHeight-innerHeight;y<end;y+=innerHeight*.05){
          scrollTo({top:y,behavior:'instant'})
          await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
          const face=document.querySelector('#greet').getBoundingClientRect()
          if(document.querySelector('header #actor')||getComputedStyle(document.querySelector('#actor')).opacity<.1)continue
          for(const el of document.querySelectorAll('.terminal,.gallery,.settings,.tour-copy>*')){
            const b=el.getBoundingClientRect()
            if(b.width&&b.left<face.right&&b.right>face.left&&b.top<face.bottom&&b.bottom>face.top)found.push([Math.round(y),el.className||el.tagName])
          }
        }
        return found
      })
      assert.deepEqual(covered,[],width+' face covered')
      console.log(width,'face stays clear of the chart')
    }
    await page.evaluateOnNewDocument(()=>{
      const original=HTMLCanvasElement.prototype.getContext
      HTMLCanvasElement.prototype.getContext=function(type,...args){
        return type==='webgl2'?null:original.call(this,type,...args)
      }
    })
    await page.reload()
    await page.evaluate(()=>scrollTo({top:0,behavior:"instant"}))
    await wait(900)
    await page.click('#greet')
    const visible=()=>page.$eval('#bust',c=>c.width===900&&c.getContext('2d').getImageData(400,495,1,1).data[3]>0)
    await wait(700)
    assert.ok(await visible())
    await page.screenshot({path:'dist/software-smile.png'})
    await wait(1500)
    assert.ok(await visible())
    await wait(1650)
    assert.ok(!await visible())
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})()
