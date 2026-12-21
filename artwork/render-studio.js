// Run from the project root with CHROME set and ffmpeg on PATH.
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {build} from 'vite'
import puppeteer from 'puppeteer-core'

const built=await build({
  configFile:false,publicDir:false,
  build:{write:false,lib:{entry:'src/gold/studio.js',name:'Veradex',formats:['iife']}}
})
const bundle=(Array.isArray(built)?built[0]:built).output.find(item=>item.isEntry)
const browser=await puppeteer.launch({
  executablePath:process.env.CHROME,headless:true,args:['--enable-unsafe-swiftshader']
})
try{
  const page=await browser.newPage()
  await page.setViewport({width:1024,height:896})
  await page.setContent('<style>body{margin:0}canvas{width:100%;height:100vh}</style><canvas></canvas><button hidden></button>')
  await page.addScriptTag({content:bundle.code})
  await page.evaluate(async()=>{
    window.render=await Veradex.makeStudio(document.querySelector('canvas'),document.querySelector('button'))
    if(!window.render)throw new Error('WebGL 2 is required to render the preview')
  })
  const fps=24
  const ffmpeg=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-f','image2pipe',
    '-framerate',String(fps),'-vcodec','mjpeg','-i','-','-an','-vcodec','libx264','-preset','fast',
    '-crf','19','-g','6','-pix_fmt','yuv420p','-movflags','+faststart','artwork/Veradex-Studio-HD.mp4'],
    {stdio:['pipe','ignore','inherit'],windowsHide:true})
  const done=once(ffmpeg,'close')
  try{
    // One scroll stop every 3 s, followed by the simulated order.
    for(let i=0;i<Math.round(16.8*fps);i++){
      const frame=await page.evaluate(t=>{
        window.render(Math.min(4,t/3),t,0,0,0)
        return document.querySelector('canvas').toDataURL('image/jpeg',.965).split(',')[1]
      },i/fps)
      if(!ffmpeg.stdin.write(Buffer.from(frame,'base64')))await once(ffmpeg.stdin,'drain')
      if(i%48===0)console.log('Frame',i)
    }
  }finally{ffmpeg.stdin.end()}
  const [code]=await done
  if(code)throw new Error('ffmpeg exited with code '+code)
}finally{await browser.close()}

const encoder=spawn('ffmpeg',['-hide_banner','-loglevel','error','-y','-i','artwork/Veradex-Studio-HD.mp4',
  '-vf','scale=720:630','-c:v','libx264','-preset','slow','-crf','25','-g','12','-an',
  '-movflags','+faststart','src/gold/walkthrough.mp4'],{stdio:'inherit',windowsHide:true})
const [status]=await once(encoder,'close')
if(status)throw new Error('ffmpeg exited with code '+status)
