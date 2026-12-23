import film from './film.mp4?url'
const mix=(a,b,f)=>a+(b-a)*f
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
// Scroll position and film second. Stops 1-4 match the four modes; between two rows the
// film runs at its own speed. The film itself is artwork/motion, rendered with HyperFrames.
export const marks=[[.26,0],[1,27.5],[1.5,36.2],[2,42.8],[2.5,50.7],[3,56.9],[3.5,64.2],[4,71.9]]
// Two scenes meet out of focus around these seconds. A page left standing there would show a
// blurred still, so the film runs on to the next clear picture.
const MEETS=[6,12.5,18.5,24.5,30.5,36,44,50.5,58,64]
const clear=second=>{const m=MEETS.find(m=>Math.abs(second-m)<1);return m?m+1:second}
// Where the man is, for screens that crop the picture: second, wide screen, phone.
const CENTRE=[[0,.515,.515],[5,.515,.515],[7,.54,.5],[11.5,.54,.5],[13.5,.5,.46],[17.5,.5,.46],[19.5,.5,.5],[23.5,.5,.5],[25.5,.44,.36],[29.5,.44,.36],[31.5,.43,.32],[35,.43,.32],
  [37,.515,.515],[43,.515,.515],[45,.44,.36],[49.5,.44,.36],[51.5,.515,.515],[57,.515,.515],[59,.5,.5],[63,.5,.5],[65,.44,.36],[72,.44,.36]]
const row=(list,v)=>clamp(list.findLastIndex(m=>v>=m[0]),0,list.length-2)
export function secondAt(p){
  const i=row(marks,p),[[a,s],[b,e]]=[marks[i],marks[i+1]]
  return mix(s,e,clamp((p-a)/(b-a)))
}
// Film speed at p.
export function pace(p){
  const i=row(marks,p)
  return p<marks[0][0]?.12:(marks[i+1][0]-marks[i][0])/(marks[i+1][1]-marks[i][1])
}
// Plays towards the moment the page asks for, faster when it is behind, so what is on screen is
// ordinary video playback. A jump to another part of the page dissolves instead of cutting. Returns true while the picture is still on its way.
export async function makeStudio(video){
  await new Promise((done,fail)=>{video.onloadeddata=done;video.onerror=()=>fail(video.error);video.src=film;video.load()})
  let asked=null,rest=0,blocked=false,last=0
  const aim=second=>{
    const wide=video.clientWidth/video.clientHeight/(16/9)
    if(wide>=1)return
    const i=row(CENTRE,second),a=CENTRE[i],b=CENTRE[i+1],k=clamp((second-a[0])/(b[0]-a[0])),n=wide>.62?1:2
    video.style.objectPosition=(clamp((mix(a[n],b[n],k*k*(3-2*k))-wide/2)/(1-wide))*100).toFixed(2)+'% 50%'
  }
  const veil=document.createElement('canvas')
  veil.className='studio-veil';veil.width=video.videoWidth;veil.height=video.videoHeight
  video.after(veil)
  const jump=second=>{
    // The last picture stays on top until the new one has arrived.
    if(!veil.getAnimations().length){
      veil.getContext('2d').drawImage(video,0,0)
      veil.style.objectPosition=video.style.objectPosition
      const fade=veil.animate({opacity:[1,0]},{duration:700,easing:'ease-in-out'})
      fade.pause()
      video.addEventListener('seeked',()=>fade.play(),{once:true})
    }
    video.currentTime=second
  }
  const stop=()=>{asked=null;if(!video.paused)video.pause()}
  addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  const render=(p,t)=>{
    const dt=t-last,second=secondAt(p),first=asked===null;last=t
    // One slow page frame is not a pause.
    rest=first?1:Math.abs(second-asked)>.2*dt?0:rest+dt
    asked=second
    const at=video.currentTime,resting=rest>=.15
    aim(at)
    if(video.seeking)return false
    // Video cannot run backwards smoothly. On a step back the film plays on slowly, and
    // dissolves to the earlier scene once it is too far ahead.
    if(second-at>7||second-at<-3){
      if(first)video.currentTime=clear(second)
      else if(!veil.getAnimations().length)jump(resting?clear(second):second)
      return false
    }
    const goal=resting?clear(Math.max(second,at)):second,gap=goal-at
    if(!blocked&&(gap>.03||!resting)){
      // Small differences are left alone: changing the rate all the time costs smoothness.
      const rate=Math.abs(gap)<.12?1:clamp(Math.round((1+gap*1.6)*10)/10,.6,4)
      if(video.playbackRate!==rate)video.playbackRate=rate
      if(video.paused)video.play().catch(e=>{blocked=e.name==='NotAllowedError'})
      return video.readyState<3
    }
    if(!video.paused)video.pause()
    if(blocked&&Math.abs(gap)>.06)video.currentTime=goal
    return false
  }
  return Object.assign(render,{stop})
}
