import {AnimationMixer,WebGLRenderer,Scene,PerspectiveCamera,ShaderMaterial,Texture,Vector4,Vector2,MirroredRepeatWrapping,LinearFilter} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import model from './scenes/scenes.glb?url'
import layout from './scenes/scenes.json'
import moves from './scenes/moves.json'
import films from './film/films.json'

const files=import.meta.glob('./scenes/*.webp',{eager:true,query:'?url',import:'default'})
const movies=import.meta.glob('./film/*.mp4',{eager:true,query:'?url',import:'default'})
const PHOTO=1672/941,HALF=Math.tan(Math.PI/12)   // same lens as artwork/photo_scenes.py
const mix=(a,b,f)=>a+(b-a)*f
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
const smooth=v=>{const f=clamp(v);return f*f*(3-2*f)}

// Scroll position where each part begins. Stops 1-4 match the four modes.
// "portrait" is live: the looks before and after a wipe (0 human, 1 first plates, 2 semi,
// 3 auto) and its seconds. The other names are films, rendered in Blender (artwork/film.json).
export const film=[
  [.26,'portrait',0,0,2.4],[.37,'human'],
  [1.5,'portrait',0,1],[1.68,'portrait',1,2,5.5],[2.05,'semi'],
  [2.5,'portrait',2,3,4.5],[3.05,'auto'],[4]
]
// Neighbouring portrait cues are one shot, with a single camera move.
const shots=[]
film.slice(0,-1).forEach(([start,name,from=0,to=0,seconds=2.4],i)=>{
  const end=film[i+1][0],cue={start,from,to},last=shots.at(-1)
  if(last?.name===name){last.end=end;last.seconds=seconds;last.cues.push(cue)}
  else shots.push({name,start,end,seconds:films[name]?.seconds||seconds,cues:[cue]})
})
const shotAt=p=>Math.max(0,shots.findLastIndex(s=>p>=s.start))
// Film speed at p.
export function pace(p){
  const {start,end,seconds}=shots[shotAt(p)]
  return p<shots[0].start?.12:(end-start)/seconds
}
function look({cues},p){
  const {start,from,to}=cues.findLast(c=>p>=c.start)||cues[0]
  return {from,to,wipe:clamp((p-start-.02)/.13)}
}
// The frame is a fixed window on the actor's plane. Moving the eye behind it
// shifts everything nearer or farther, without turning the photo edge into view.
function portraitWindow(q,aspect,t,x,y){
  const {eye,view}=moves.portrait,at=(pair,i)=>mix(pair[0][i],pair[1][i],q)
  let h=1/at(view,2),w=h*aspect/PHOTO
  if(w>.97){h*=.97/w;w=.97}
  return {w,h,u:clamp(at(view,0),w/2,1-w/2),v:clamp(at(view,1),h/2,1-h/2),
    ex:at(eye,0)+.009*Math.sin(t*.37)+.013*x,ey:at(eye,1)+.004*Math.sin(t*.53)+.006*y,ez:at(eye,2)}
}

const vertexShader=`
#include <common>
#include <morphtarget_pars_vertex>
varying vec2 at;
void main(){
  #include <begin_vertex>
  #include <morphtarget_vertex>
  at=vec2(.5-position.x/position.z/${(2*HALF*PHOTO).toFixed(6)},.5+position.y/position.z/${(2*HALF).toFixed(6)});
  gl_Position=projectionMatrix*viewMatrix*vec4(transformed,1.);
}`
const roomShader=`
varying vec2 at;uniform sampler2D photo;
void main(){gl_FragColor=vec4(texture2D(photo,at).rgb,1.);}`
const actorShader=`
varying vec2 at;
uniform sampler2D photo,before,after;
uniform vec4 rect,head;
uniform float wipe,time;
uniform vec2 looks;
vec4 part(sampler2D map,vec4 box){
  vec2 uv=(at-box.xy)/box.zw,inside=step(vec2(0.),uv)*step(uv,vec2(1.));
  return texture2D(map,uv)*inside.x*inside.y;
}
void main(){
  vec4 skin=part(photo,rect);
  float x=(at.x-head.x)/head.z,y=(at.y-head.y)/head.w;
  float seam=x-mix(1.12,-.12,wipe)+.02*sin(y*31.);
  vec4 a=part(before,head)*looks.x,b=part(after,head)*looks.y;
  vec4 plate=mix(a,b,smoothstep(-.012,.012,seam));
  vec3 c=skin.rgb*(1.-plate.a)+plate.rgb*skin.a;
  // Current runs through the gold lines; the seam glows while a plate is placed.
  float gold=smoothstep(.3,.56,plate.r-plate.b);
  c+=gold*skin.a*vec3(.62,.33,.06)*pow(.5+.5*sin(time*1.9-y*9.),6.);
  float work=step(.001,wipe)*step(wipe,.999)*abs(looks.x-looks.y+step(1.5,looks.x+looks.y)*.8);
  c+=work*max(a.a,b.a)*skin.a*vec3(1.,.6,.2)*(.7*exp(-abs(seam)*170.)+.16*exp(-abs(seam)*22.));
  gl_FragColor=vec4(c,skin.a);
}`
async function glPortrait(canvas,gl,maps){
  const asset=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(model)
  const renderer=new WebGLRenderer({canvas,context:gl,antialias:false})
  const camera=new PerspectiveCamera(),scene=new Scene(),blank=new Texture()
  const [set,front,...robots]=maps.map(bitmap=>{
    const map=new Texture(bitmap)
    map.flipY=false;map.generateMipmaps=false;map.minFilter=LinearFilter
    map.wrapS=map.wrapT=MirroredRepeatWrapping
    map.needsUpdate=true
    renderer.initTexture(map)
    bitmap.close()
    return map
  })
  const {actor:rect,head}=layout.portrait
  const clear={vertexShader,transparent:true,depthTest:false,depthWrite:false,premultipliedAlpha:true}
  const room=asset.scene.getObjectByName('portrait_room'),actor=asset.scene.getObjectByName('portrait_actor')
  room.material=new ShaderMaterial({...clear,fragmentShader:roomShader,uniforms:{photo:{value:set}}})
  const u={photo:{value:front},before:{value:blank},after:{value:blank},rect:{value:new Vector4(...rect)},head:{value:new Vector4(...head)},
    looks:{value:new Vector2()},wipe:{value:0},time:{value:0}}
  actor.material=new ShaderMaterial({...clear,fragmentShader:actorShader,uniforms:u})
  actor.renderOrder=1
  room.frustumCulled=actor.frustumCulled=false
  scene.add(room,actor)
  await renderer.compileAsync(scene,camera)
  const life=new AnimationMixer(scene)
  for(const clip of asset.animations)life.clipAction(clip).play()
  return {size:(w,h)=>renderer.setSize(w,h,false),
    draw(cue,view,t,smile){
      u.before.value=robots[cue.from-1]||blank;u.after.value=robots[cue.to-1]||blank
      u.looks.value.set(cue.from?1:0,cue.to?1:0)
      u.wipe.value=cue.from===cue.to?1:cue.wipe
      u.time.value=t
      life.setTime(t%8)
      actor.morphTargetInfluences[actor.morphTargetDictionary.Smile]=smile
      const near=.05,k=near/(1-view.ez)
      const cx=(view.u-.5)*2*HALF*PHOTO-view.ex,cy=(.5-view.v)*2*HALF-view.ey
      const rx=view.w*HALF*PHOTO,ry=view.h*HALF
      camera.position.set(view.ex,view.ey,-view.ez)
      camera.projectionMatrix.makePerspective((cx-rx)*k,(cx+rx)*k,(cy+ry)*k,(cy-ry)*k,near,40)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      renderer.render(scene,camera)
    }}
}
// No usable GPU: slide the same cut-outs over each other on a 2D canvas.
function flatPortrait(canvas,[back,front,...robots]){
  const g=canvas.getContext('2d',{alpha:false}),{actor,head}=layout.portrait
  return {size:(w,h)=>{canvas.width=w;canvas.height=h},
    draw(cue,view){
      const put=(map,[x,y,w,h],alpha)=>{
        g.globalAlpha=alpha
        g.drawImage(map,((x-view.u)/view.w+.5)*canvas.width,((y-view.v)/view.h+.5)*canvas.height,w/view.w*canvas.width,h/view.h*canvas.height)
      }
      const dx=view.ex*.45/(2*HALF*PHOTO),dy=-view.ey*.45/(2*HALF)
      put(back,[dx-.03,dy-.03,1.06,1.06],1)
      put(front,actor,1)
      const k=cue.from===cue.to?1:smooth(cue.wipe)
      if(cue.from&&k<1)put(robots[cue.from-1],head,1)
      if(cue.to)put(robots[cue.to-1],head,k)
    }}
}

// One film. The page asks for a moment; the video plays towards it by itself and only
// jumps when it is far off, so what is on screen is ordinary video playback.
function reel(name,canvas){
  const {seconds,cuts,focus}=films[name],video=document.createElement('video')
  Object.assign(video,{muted:true,playsInline:true,preload:'none',disableRemotePlayback:true,tabIndex:-1})
  video.setAttribute('aria-hidden','true')
  canvas.after(video)
  let asked=null,rest=0,blocked=false,wide=1
  // On a narrow screen the picture is cropped: keep the figure inside.
  const aim=time=>{
    const i=Math.max(0,cuts.findLastIndex(c=>time>=c-.001)),track=focus[i],k=clamp((time-cuts[i])*5,0,track.length-1),j=Math.floor(k)
    const centre=mix(track[j],track[Math.min(j+1,track.length-1)],k-j)+(wide>.62?.1:.02)
    video.style.objectPosition=(wide<1?clamp((centre-wide/2)/(1-wide))*100:50).toFixed(2)+'% 50%'
  }
  const onFrame=(_,frame)=>{aim(frame.mediaTime);video.requestVideoFrameCallback(onFrame)}
  if(video.requestVideoFrameCallback)video.requestVideoFrameCallback(onFrame)
  return {
    element:video,
    load(){
      if(video.src)return
      video.preload='auto'
      video.src=movies['./film/'+name+'.mp4']
    },
    fit(aspect){wide=Math.min(1,aspect/(16/9))},
    stop(){asked=null;if(!video.paused)video.pause()},
    // True once the picture for this moment is there.
    show(q,dt){
      this.load()
      const time=clamp(q*seconds,0,seconds-.05)
      // One slow page frame is not a pause; a step back is.
      rest=asked===null||time<asked?1:time-asked>.2*dt?0:rest+dt
      asked=time
      if(video.error){video.removeAttribute('src');return false}
      if(video.readyState<2||video.seeking)return video.readyState>=2
      if(!video.requestVideoFrameCallback)aim(video.currentTime)
      const gap=time-video.currentTime
      if(rest<.15&&!blocked&&gap>-.5&&gap<2){
        // Small differences are left alone: changing the rate all the time costs smoothness.
        const rate=Math.abs(gap)<.12?1:clamp(Math.round((1+gap*1.6)*10)/10,.3,4)
        if(video.playbackRate!==rate)video.playbackRate=rate
        if(video.paused)video.play().catch(e=>{blocked=e.name==='NotAllowedError'})
        return video.readyState>2
      }
      if(!video.paused)video.pause()
      if(Math.abs(gap)>.035)video.currentTime=time
      return true
    }
  }
}

// Draws the film at p and returns true while the next picture is still on its way.
export async function makeStudio(canvas,hit){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,failIfMajorPerformanceCaveat:true})
  const image=async part=>{
    const response=await fetch(files['./scenes/portrait-'+part+'.webp'])
    if(!response.ok)throw Error('Photo unavailable: '+part)
    return createImageBitmap(await response.blob(),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
  }
  const maps=await Promise.all(['room','actor','robot0','robot1','robot2'].map(image))
  const portrait=gl?await glPortrait(canvas,gl,maps):flatPortrait(canvas,maps)
  canvas.dataset.renderer=gl?'webgl':'canvas'
  const reels=Object.fromEntries(Object.keys(films).map(name=>[name,reel(name,canvas)]))
  let aspect=1,quality=1,slow=0,last=0,now=0,level=1
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    aspect=w/h
    for(const r of Object.values(reels))r.fit(aspect)
    // The photographs are 941 px tall, so extra pixels would cost time and show nothing.
    const ratio=Math.min(devicePixelRatio,1.5,1000/h)*quality
    portrait.size(Math.round(w*ratio),Math.round(h*ratio))
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  if(!navigator.connection?.saveData)reels.human.load()
  const stop=()=>{for(const r of Object.values(reels))r.stop()}
  addEventListener('visibilitychange',()=>{if(document.hidden)stop()})
  const render=(p,t,smile,x,y)=>{
    const dt=t-last;last=t
    const goal=shotAt(p),next=reels[shots[goal].name],after=reels[shots[goal+1]?.name]
    // Every part cuts through black: two pictures never lie over each other.
    let ready=true
    if(goal!==now){
      const q=(p-shots[goal].start)/(shots[goal].end-shots[goal].start)
      ready=!next||next.show(q,dt)
      level=Math.max(0,level-dt/.16)
      if(level===0&&ready){reels[shots[now].name]?.stop();now=goal}
    }else level=Math.min(1,level+dt/.22)
    const shot=shots[now],own=reels[shot.name],q=clamp((p-shot.start)/(shot.end-shot.start))
    if(own){
      if(goal===now)ready=own.show(q,dt)
      if(ready&&after)after.load()
    }else{
      // Trade resolution for smooth motion when frames keep arriving late.
      if(dt<.25)slow=clamp(slow+(dt>.027?1:-1),0,45)
      if(slow===45&&quality>.65){quality*=.8;slow=0;resize()}
      if(after)after.load()
      const view=portraitWindow(q,aspect,t,x,y)
      portrait.draw(look(shot,p),view,t,smile)
      hit.style.left=((.4946-view.u)/view.w+.5)*100+'%'
      hit.style.top=((.43-view.v)/view.h+.5)*100+'%'
      hit.style.height=.52/view.h*canvas.clientHeight+'px'
    }
    hit.hidden=!!own
    canvas.style.opacity=own?0:level
    for(const r of Object.values(reels))r.element.style.opacity=r===own?level:0
    return !ready
  }
  return Object.assign(render,{stop})
}
