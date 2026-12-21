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
    for(const [width,height] of [[1440,900],[390,844]]){
      await page.setViewport({width,height})
      await page.goto(pathToFileURL('Veradex-Eagle.html').href+'#experience')
      await page.evaluate(()=>document.fonts.ready)
      await wait(1500)
      const snap=async name=>sharp(await page.screenshot()).resize(Math.min(width,1050)).jpeg({quality:91}).toFile('dist/'+name+width+'.jpg')
      await snap('home')
      await page.click('#greet')
      assert.ok(await page.evaluate(()=>document.querySelector('#greet').getAnimations().length))
      await wait(420)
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
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})()
