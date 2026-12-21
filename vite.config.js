import {defineConfig} from 'vite'

export default defineConfig({
  build:{rolldownOptions:{input:['index.html','dashboard/index.html']}},
  server:{
    proxy:{'/api/veradex':'http://127.0.0.1:3100'},
    fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/data/**','**/*.sqlite*']}
  }
})
