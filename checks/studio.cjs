const puppeteer=require('puppeteer-core')
const sharp=require('sharp')
const assert=require('node:assert/strict')
const {pathToFileURL}=require('node:url')
const wait=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']})
  try{
    const page=await browser.newPage(),errors=[]
    page.on('pageerror',e=>{errors.push(e.message);console.log(e.message)})
    page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.log(m.text())}})
    for(const [width,height] of [[1280,800],[390,844]]){
      await page.goto('about:blank')
      await page.setViewport({width,height})
      await page.goto((process.env.STUDIO_ORIGIN||pathToFileURL('Veradex-Eagle.html').href)+'#experience')
      await page.waitForSelector('.has-studio #studio',{timeout:15000})
      await page.evaluate(()=>document.fonts.ready)
      const frames=width===390?[0,.24,1,2,3,4]:[0,.24,.39,1,1.3,1.6,2,2.09,2.28,2.4,2.7,3,3.3,3.7,4]
      for(const value of frames){
        await page.evaluate(p=>scrollTo({top:p*(document.querySelector('#experience').offsetHeight-document.querySelector('.screen').clientHeight)/4.55,behavior:'instant'}),value)
        await wait(1400)
        await sharp(await page.screenshot()).jpeg({quality:94}).toFile('dist/stage-'+width+'-'+value+'.jpg')
        const index=await page.$eval('.screen',el=>el.dataset.index)
        assert.equal(index,String(Math.round(value)),width+' scroll '+value)
        if(value===2){
          assert.equal(await page.$eval('#studio-greet',el=>{
            const b=el.getBoundingClientRect()
            return document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.id
          }),'studio-greet')
          await page.click('#studio-greet')
        }
        console.log(width,value,index)
      }
      assert.equal(await page.$eval('.modes [aria-pressed=true] span',el=>el.textContent),'04')
    }
    assert.deepEqual(errors,[])
  }finally{await browser.close()}
})()
