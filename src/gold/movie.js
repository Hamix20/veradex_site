import movie from './walkthrough.mp4?url'

// Fetch only on devices that could not initialise the WebGL scene.
// A local blob supports seeking even on hosts without HTTP range support.
export async function movieStudio(canvas){
  const video=document.createElement('video')
  video.preload='auto'
  video.playsInline=true
  video.muted=true
  video.setAttribute('aria-label',canvas.getAttribute('aria-label'))
  let src=movie
  if(!src.startsWith('data:')){
    const response=await fetch(src)
    if(!response.ok)throw Error('Studio movie unavailable')
    src=URL.createObjectURL(new Blob([await response.blob()],{type:'video/mp4'}))
  }
  await new Promise((resolve,reject)=>{
    video.onloadeddata=resolve
    video.onerror=()=>reject(video.error)
    video.src=src
  })
  canvas.replaceWith(video)
  let seated=false
  return p=>{
    if(video.seeking)return
    if(p>=3.999){
      if(!seated){
        seated=true
        video.currentTime=12
        video.play().catch(()=>{if(seated)video.currentTime=14})
      }
    }else{
      if(seated)video.pause()
      seated=false
      if(Math.abs(video.currentTime-p*3)>.045)video.currentTime=p*3
    }
  }
}
