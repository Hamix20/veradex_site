const puppeteer=require('puppeteer-core')
const {readFileSync,mkdirSync}=require('node:fs')
const {execFileSync}=require('node:child_process')
const lessons=[
  ['limits','محدودیت‌های حساب','در تب «محدودیت»، سقف روزانه و افت شناور را متناسب با قوانین حساب تنظیم کنید.'],
  ['manage','مدیریت موقعیت‌ها','در تب «مدیریت»، پیش از هر اقدام، بررسی کنید که یک نماد انتخاب شده یا همهٔ نمادها.'],
  ['basket','تنظیم سبد','در تب «سبد»، واحد دلاری یا درصدی را مشخص کنید. سپس حد سود و حد زیان کل سبد را وارد کنید.'],
  ['display','نمایش روی نمودار','در تب «نمایش»، اطلاعات مورد نیازتان را انتخاب کنید. تنظیمات را ابتدا در حساب آزمایشی بررسی کنید.']
]
const data=path=>readFileSync(path).toString('base64')
;(async()=>{
  const browser=await puppeteer.launch({executablePath:process.env.CHROME,headless:true})
  try{
    const page=await browser.newPage()
    await page.setViewport({width:1280,height:720})
    mkdirSync('dist/tutorial',{recursive:true})
    for(const [i,[file,title,copy]] of lessons.entries()){
      await page.setContent(`<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><style>
        @font-face{font-family:v;src:url(data:font/woff2;base64,${data('node_modules/@fontsource-variable/vazirmatn/files/vazirmatn-arabic-wght-normal.woff2')})}
        body{margin:0;display:flex;justify-content:space-evenly;align-items:center;background:radial-gradient(ellipse at 20% 50%,#4c237c,#130c22 60%);color:white;font:32px/1.98 v;height:720px}
        section{width:570px}img{height:578px;max-width:466px;border-radius:20px;box-shadow:0 24px 50px #05030b88}
        b{color:#d5b9ff;font:700 21px Arial;letter-spacing:5px}
        h1{color:#ffd580;font-size:58px;line-height:1.5;margin:34px 0 20px}
        i{display:inline-block;width:120px;height:6px;border-radius:5px;margin-left:10px;background:#473261}
        .on{background:#ffd580}</style><section><b dir="ltr">VERADEX / MT5</b><h1>${title}</h1>${copy}<div>${lessons.map((_,j)=>'<i class="'+(j<=i?'on':'')+'"></i>').join('')}</div></section><img src="data:image/png;base64,${data('src/gold/screens/'+file+'.png')}"></html>`)
      await page.evaluate(()=>document.fonts.ready)
      await page.screenshot({path:'dist/tutorial/'+i+'.png'})
    }
  }finally{await browser.close()}
  execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','1/7','-i','dist/tutorial/%d.png',
    '-vf','fps=24,fade=in:d=0.3,fade=out:st=27.6:d=0.4','-c:v','libx264','-pix_fmt','yuv420p','-crf','17','-movflags','+faststart','public/mt5-guide.mp4'])
})()
