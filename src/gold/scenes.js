import {WebGLRenderer,Scene,PerspectiveCamera,ShaderMaterial,Texture,Vector4,Vector2,MirroredRepeatWrapping,LinearFilter} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import model from './scenes/scenes.glb?url'
import layout from './scenes/scenes.json'
import moves from './scenes/moves.json'

const files=import.meta.glob('./scenes/*.webp',{eager:true,query:'?url',import:'default'})
const PHOTO=1672/941,HALF=Math.tan(Math.PI/12)   // same lens as artwork/photo_scenes.py
const mix=(a,b,f)=>a+(b-a)*f
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
const smooth=v=>{const f=clamp(v);return f*f*(3-2*f)}

// Scroll position where each photo set begins. Stops 1-4 match the four modes.
// The last two values are robot looks before and after the wipe; 0 is human.
export const film=[
  [.26,'portrait'],[.38,'step'],[.50,'arrive'],[.62,'chair'],[.73,'sit'],[.84,'terminal'],[.94,'chart'],
  [1.13,'focus'],[1.25,'click'],[1.36,'trade'],[1.47,'coffee'],[1.57,'smile'],
  [1.68,'portrait',0,1],[1.84,'portrait',1,2],[2.16,'step',1,1],[2.42,'portrait',2,3],
  [3.14,'arrive',1,1],[3.34,'sit',1,1],[3.54,'focus',1,1],[3.74,'trade',1,1],[4]
]
export function cueAt(p){
  let i=film.length-2
  while(i&&p<film[i][0])i--
  const [start,name,from=0,to=0]=film[i]
  // Consecutive cues on one set share a single camera move.
  let a=i,b=i+1
  while(a&&film[a-1][1]===name)a--
  while(film[b][1]===name)b++
  return {name,from,to,wipe:clamp((p-start-.02)/.13),q:clamp((p-film[a][0])/(film[b][0]-film[a][0]))}
}
// The frame is a fixed window on the actor's plane. Moving the eye behind it
// shifts everything nearer or farther, without turning the photo edge into view.
export function shotWindow(name,q,aspect,t,x,y){
  const {eye,view}=moves[name],at=(pair,i)=>mix(pair[0][i],pair[1][i],q)
  let h=1/at(view,2),w=h*aspect/PHOTO
  if(w>.97){h*=.97/w;w=.97}
  return {w,h,u:clamp(at(view,0),w/2,1-w/2),v:clamp(at(view,1),h/2,1-h/2),
    ex:at(eye,0)+.009*Math.sin(t*.37)+.013*x,ey:at(eye,1)+.004*Math.sin(t*.53)+.006*y,ez:at(eye,2)}
}

// Decode away from the main thread. Keep four sets so old GPUs and phones
// never hold all twenty photographs in memory.
function library(make,free,scale=1){
  const sets=new Map()
  const image=async name=>{
    const response=await fetch(files['./scenes/'+name+'.webp'])
    if(!response.ok)throw Error('Photo unavailable: '+name)
    const full=await createImageBitmap(await response.blob(),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
    if(scale===1)return full
    const small=await createImageBitmap(full,{resizeWidth:Math.round(full.width*scale),resizeQuality:'medium'})
    full.close()
    return small
  }
  return name=>{
    let set=sets.get(name)
    if(set)sets.delete(name)
    else{
      set={ready:false}
      const parts=['room','actor',...layout[name].robots.map(i=>'robot'+i)]
      set.loading=Promise.all(parts.map(part=>image(name+'-'+part))).then(maps=>{
        set.maps=maps.map(make);set.ready=true
        if(sets.get(name)!==set)set.maps.forEach(free)
      }).catch(e=>{
        console.warn(e)
        // Allow another attempt once a dropped connection may have recovered.
        setTimeout(()=>{if(sets.get(name)===set)sets.delete(name)},3000)
      })
    }
    sets.set(name,set)
    if(sets.size>4){
      const [old,stale]=sets.entries().next().value
      sets.delete(old)
      if(stale.ready)stale.maps.forEach(free)
    }
    return set
  }
}
// One dissolve per cut, driven by time: stopping the scroll never leaves a double exposure.
function director(take,opening){
  let now={cue:cueAt(0),set:opening},before,cut=0
  return (p,t)=>{
    // Mark the sets on screen as recent, so a fast scroll cannot free them.
    for(const shot of [before,now])if(shot)take(shot.cue.name)
    const cue=cueAt(p),i=film.findIndex(f=>f[1]===cue.name&&p<=f[0]+.6)
    if(now.cue.name!==cue.name){
      const set=take(cue.name)
      if(set.ready){before=now;now={cue,set};cut=t}
    }else now.cue=cue
    const k=before?smooth((t-cut)/.5):1
    if(k===1){
      before=null
      const next=film.slice(Math.max(0,i)).find(f=>f[0]>p&&f[1]&&f[1]!==now.cue.name)
      if(next)take(next[1])
    }
    return before?[[before,1],[now,k]]:[[now,1]]
  }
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
varying vec2 at;uniform sampler2D photo;uniform float fade;
void main(){gl_FragColor=vec4(texture2D(photo,at).rgb*fade,fade);}`
const actorShader=`
varying vec2 at;
uniform sampler2D photo,before,after;
uniform vec4 rect,head;
uniform float fade,wipe,time;
uniform vec2 looks;
vec4 metal(sampler2D map,float on){
  vec2 uv=(at-head.xy)/head.zw;
  vec2 inside=step(vec2(0.),uv)*step(uv,vec2(1.));
  return texture2D(map,uv)*inside.x*inside.y*on;
}
void main(){
  vec2 uv=(at-rect.xy)/rect.zw;
  vec2 inside=step(vec2(0.),uv)*step(uv,vec2(1.));
  vec4 skin=texture2D(photo,uv)*inside.x*inside.y;
  float x=(at.x-head.x)/head.z,y=(at.y-head.y)/head.w;
  float seam=x-mix(1.12,-.12,wipe)+.02*sin(y*31.);
  vec4 a=metal(before,looks.x),b=metal(after,looks.y);
  vec4 plate=mix(a,b,smoothstep(-.012,.012,seam));
  vec3 c=skin.rgb*(1.-plate.a)+plate.rgb*skin.a;
  // Current runs through the gold lines; the seam glows while a plate is placed.
  float gold=smoothstep(.3,.56,plate.r-plate.b);
  c+=gold*skin.a*vec3(.62,.33,.06)*pow(.5+.5*sin(time*1.9-y*9.),6.);
  float work=step(.001,wipe)*step(wipe,.999)*abs(looks.x-looks.y+step(1.5,looks.x+looks.y)*.8);
  c+=work*max(a.a,b.a)*skin.a*vec3(1.,.6,.2)*(.7*exp(-abs(seam)*170.)+.16*exp(-abs(seam)*22.));
  gl_FragColor=vec4(c,skin.a)*fade;
}`
function glStage(canvas,gl,asset){
  const renderer=new WebGLRenderer({canvas,context:gl,antialias:false})
  renderer.autoClear=false
  const camera=new PerspectiveCamera(),scene=new Scene()
  const blank=new Texture()
  const take=library(bitmap=>{
    const map=new Texture(bitmap)
    map.flipY=false;map.generateMipmaps=false;map.minFilter=LinearFilter
    map.wrapS=map.wrapT=MirroredRepeatWrapping
    map.needsUpdate=true
    renderer.initTexture(map)
    bitmap.close()
    return map
  },map=>map.dispose())
  const parts={}
  for(const node of [...asset.scene.children]){
    const actor=node.name.endsWith('_actor'),{actor:rect,head=[0,0,1,1]}=layout[node.name.split('_')[0]]
    node.material=new ShaderMaterial({
      vertexShader,fragmentShader:actor?actorShader:roomShader,transparent:true,depthTest:false,depthWrite:false,
      premultipliedAlpha:true,
      uniforms:{photo:{value:blank},fade:{value:1},...(actor&&{
        before:{value:blank},after:{value:blank},rect:{value:new Vector4(...rect)},head:{value:new Vector4(...head)},
        looks:{value:new Vector2()},wipe:{value:0},time:{value:0}})}
    })
    node.renderOrder=actor?1:0
    node.frustumCulled=node.visible=false
    parts[node.name]=node
    scene.add(node)
  }
  return {take,clear:()=>renderer.clear(),size:(w,h)=>renderer.setSize(w,h,false),
    draw({cue,set},fade,view,t,smile){
      const room=parts[cue.name+'_room'],actor=parts[cue.name+'_actor'],u=actor.material.uniforms
      const [back,front,...robots]=set.maps
      room.visible=actor.visible=true
      room.material.uniforms.photo.value=back;u.photo.value=front
      room.material.uniforms.fade.value=u.fade.value=fade
      u.before.value=robots[cue.from-1]||blank;u.after.value=robots[cue.to-1]||blank
      u.looks.value.set(cue.from?1:0,cue.to?1:0)
      u.wipe.value=cue.from===cue.to?1:cue.wipe
      u.time.value=t
      if(actor.morphTargetInfluences)actor.morphTargetInfluences[0]=smile
      const near=.05,k=near/(1-view.ez)
      const cx=(view.u-.5)*2*HALF*PHOTO-view.ex,cy=(.5-view.v)*2*HALF-view.ey
      const rx=view.w*HALF*PHOTO,ry=view.h*HALF
      camera.position.set(view.ex,view.ey,-view.ez)
      camera.projectionMatrix.makePerspective((cx-rx)*k,(cx+rx)*k,(cy+ry)*k,(cy-ry)*k,near,40)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      renderer.render(scene,camera)
      room.visible=actor.visible=false
    }}
}
// No usable GPU: slide the same cut-outs over each other on a 2D canvas.
function flatStage(canvas){
  const g=canvas.getContext('2d',{alpha:false})
  const take=library(bitmap=>bitmap,bitmap=>bitmap.close(),.6)
  return {take,clear(){},size:(w,h)=>{canvas.width=w;canvas.height=h},
    draw({cue,set},fade,view){
      const [back,front,...robots]=set.maps,{actor,head}=layout[cue.name]
      const put=(map,[x,y,w,h],alpha)=>{
        g.globalAlpha=alpha
        g.drawImage(map,((x-view.u)/view.w+.5)*canvas.width,((y-view.v)/view.h+.5)*canvas.height,w/view.w*canvas.width,h/view.h*canvas.height)
      }
      const dx=view.ex*.45/(2*HALF*PHOTO),dy=-view.ey*.45/(2*HALF)
      put(back,[dx-.02,dy-.02,1.04,1.04],fade)
      put(front,actor,fade)
      const k=cue.from===cue.to?1:smooth(cue.wipe)
      if(cue.from&&k<1)put(robots[cue.from-1],head,fade)
      if(cue.to)put(robots[cue.to-1],head,fade*k)
    }}
}

export async function makeStudio(canvas,hit){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,failIfMajorPerformanceCaveat:true})
  const stage=gl?glStage(canvas,gl,await new GLTFLoader().loadAsync(model)):flatStage(canvas)
  canvas.dataset.renderer=gl?'webgl':'canvas'
  // Hold the portrait until its photographs are in, so the page never shows an empty stage.
  const opening=stage.take(cueAt(0).name)
  await opening.loading
  if(!opening.ready)throw Error('Opening photo unavailable')
  const direct=director(stage.take,opening)
  let aspect=1,quality=1,slow=0,last=0
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    aspect=w/h
    // The photographs are 941 px tall, so extra pixels would cost time and show nothing.
    const ratio=Math.min(devicePixelRatio,1.5,1000/h)*quality
    stage.size(Math.round(w*ratio),Math.round(h*ratio))
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  return (p,t,smile,x,y)=>{
    // Trade resolution for smooth motion when frames keep arriving late.
    const dt=t-last;last=t
    if(dt<.25)slow=clamp(slow+(dt>.027?1:-1),0,45)
    if(slow===45&&quality>.65){quality*=.8;slow=0;resize()}
    const takes=direct(p,t)
    stage.clear()
    let face
    for(const [take,fade] of takes){
      const view=shotWindow(take.cue.name,take.cue.q,aspect,t,x,y)
      stage.draw(take,fade,view,t,smile)
      face=take.cue.name==='portrait'&&view
    }
    hit.hidden=!face
    if(face){
      hit.style.left=((.4946-face.u)/face.w+.5)*100+'%'
      hit.style.top=((.43-face.v)/face.h+.5)*100+'%'
      hit.style.height=.52/face.h*canvas.clientHeight+'px'
    }
  }
}
