import {build} from 'vite'
import {readFileSync,writeFileSync} from 'node:fs'

const result=await build({
  configFile:false,
  build:{
    write:false,
    assetsInlineLimit:4000000,
    modulePreload:false,
    rolldownOptions:{input:"index.html",output:{codeSplitting:false}}
  }
})
const items=(Array.isArray(result)?result[0]:result).output
const page=items.find(a=>a.fileName==='index.html').source
const css=items.find(a=>a.fileName.endsWith('.css')).source
const js=items.find(a=>a.isEntry).code
const inline=(file,mime)=>'data:'+mime+';base64,'+readFileSync('public/'+file).toString('base64')
const html=page
  .replace(/<link rel="preload"[^>]+>/,'')
  .replaceAll('href="/dashboard/"','href="https://www.veradex-expert.com/dashboard"')
  .replaceAll('/mark.svg',inline('mark.svg','image/svg+xml'))
  .replace(/<link rel="stylesheet"[^>]+>/,()=>'<style>'+css+'</style>')
  .replace(/<script type="module"[^>]*><\/script>/,()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>')
if(items.filter(a=>a.type==='chunk').length!==1||html.includes('/assets/')) throw Error('External asset in offline build')
writeFileSync('Veradex-Eagle.html',html)






