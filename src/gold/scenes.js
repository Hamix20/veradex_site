import {AnimationMixer,WebGLRenderer,Scene,PerspectiveCamera,ShaderMaterial,Texture,Vector4,Vector3,Vector2,MirroredRepeatWrapping,LinearFilter} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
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
// Neighbouring cues on one set are one shot, with a single camera move.
const shots=[]
film.slice(0,-1).forEach(([start,name,from=0,to=0],i)=>{
  const end=film[i+1][0],cue={start,from,to},last=shots.at(-1)
  if(last?.name===name){last.end=end;last.cues.push(cue)}
  else shots.push({name,start,end,cues:[cue]})
})
// Two shots share the screen for a moment on each side of a cut.
const lap=i=>Math.min(.04,.2*(shots[i-1].end-shots[i-1].start),.2*(shots[i].end-shots[i].start))
export function timeline(p){
  let a=shots.length-1
  while(a&&p<shots[a].start)a--
  for(const b of [a,a+1])if(b&&shots[b]){
    const k=(p-shots[b].start)/lap(b)*.5+.5
    if(k>0&&k<1)return {a:b-1,b,k}
  }
  return {a,b:null,k:0}
}
// Film speed at p: every shot gets about the same screen time, long ones a little more.
export function pace(p){
  const shot=shots[timeline(p).a],length=shot.end-shot.start
  return p<shots[0].start?.12:length/Math.max(2.3,length*8)
}
function look({cues},p){
  const {start,from,to}=cues.findLast(c=>p>=c.start)||cues[0]
  return {from,to,wipe:clamp((p-start-.02)/.13)}
}
// The frame is a fixed window on the actor's plane. Moving the eye behind it
// shifts everything nearer or farther, without turning the photo edge into view.
// "leave" and "enter" (0-1) carry one camera move across a cut: the old shot
// speeds up, the new one arrives at that speed and settles.
export function shotWindow(name,q,aspect,t,x,y,leave=0,enter=0){
  const {eye,view}=moves[name],at=(pair,i)=>mix(pair[0][i],pair[1][i],q)
  const rush=view[1][2]>view[0][2]?leave:enter
  let h=1/(at(view,2)*(1+.32*rush*rush)),w=h*aspect/PHOTO
  if(w>.97){h*=.97/w;w=.97}
  return {w,h,u:clamp(at(view,0)+.07*(leave*leave-enter*enter),w/2,1-w/2),v:clamp(at(view,1),h/2,1-h/2),
    ex:at(eye,0)+.009*Math.sin(t*.37)+.013*x,ey:at(eye,1)+.004*Math.sin(t*.53)+.006*y,ez:at(eye,2)}
}

// Keep the small files, decode only four sets: old GPUs and phones never
// hold all twenty photographs in memory, and no cut waits for the network.
const blobs=new Map()
function blob(name){
  if(!blobs.has(name))blobs.set(name,fetch(files['./scenes/'+name+'.webp']).then(r=>{
    if(!r.ok)throw Error('Photo unavailable: '+name)
    return r.blob()
  }).catch(e=>{blobs.delete(name);throw e}))
  return blobs.get(name)
}
const partsOf=name=>['room','actor',...layout[name].robots.map(i=>'robot'+i)].map(part=>name+'-'+part)
async function prefetch(){
  if(navigator.connection?.saveData)return
  for(const {name} of shots)for(const part of partsOf(name))await blob(part).catch(()=>{})
}
function library(make,free,scale=1){
  const sets=new Map()
  const image=async name=>{
    const full=await createImageBitmap(await blob(name),{premultiplyAlpha:'premultiply',colorSpaceConversion:'none'})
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
      set.loading=Promise.all(partsOf(name).map(image)).then(maps=>{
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
// Follow the film through a cut in either direction. A jump to another stop, or
// a late photograph, finishes the same move on a clock instead.
function director(take,opening){
  let now={shot:0,set:opening},next=null,m=0
  return (p,dt)=>{
    const {a,b,k}=timeline(p),main=k>.5?b:a
    // Mark the sets on screen as recent, so a fast scroll cannot free them.
    for(const layer of [now,next])if(layer)take(shots[layer.shot].name)
    let waiting=false
    if(!next){
      const other=now.shot===a?b:now.shot===b?a:main
      if(other!==null&&other!==now.shot){
        const set=take(shots[other].name)
        if(set.ready){next={shot:other,set};m=0}else waiting=true
      }else if(shots[a+1])take(shots[a+1].name)
    }
    if(next){
      const ahead=now.shot===a&&next.shot===b,back=now.shot===b&&next.shot===a
      const goal=ahead?k:back?1-k:main===now.shot?0:1,limit=dt/(ahead||back?.25:.8)
      m+=clamp(goal-m,-limit,limit)
      if(m>.999){now=next;next=null}
      else if(m<.001&&!goal)next=null
    }
    return {now,next,m,waiting}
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
// Motion blur along the camera's own movement. A still frame costs one sample.
const smearShader=`
varying vec2 at;
uniform vec3 smear;
uniform vec2 centre;
vec4 shot(sampler2D map,vec2 uv,vec2 size){
  vec4 c=texture2D(map,uv);
  if(smear!=vec3(0.)){
    vec2 d=(smear.xy+(at-centre)*smear.z)/size;
    for(int i=0;i<6;i++)c+=texture2D(map,uv+d*(float(i)/5.-.5));
    c/=7.;
  }
  return c;
}`
const roomShader=smearShader+`
uniform sampler2D photo;uniform float fade;
void main(){gl_FragColor=vec4(shot(photo,at,vec2(1.)).rgb*fade,fade);}`
const actorShader=smearShader+`
uniform sampler2D photo,before,after;
uniform vec4 rect,head;
uniform float fade,wipe,time;
uniform vec2 looks;
vec4 metal(sampler2D map,float on){
  vec2 uv=(at-head.xy)/head.zw;
  vec2 inside=step(vec2(0.),uv)*step(uv,vec2(1.));
  return shot(map,uv,head.zw)*inside.x*inside.y*on;
}
void main(){
  vec2 uv=(at-rect.xy)/rect.zw;
  vec2 inside=step(vec2(0.),uv)*step(uv,vec2(1.));
  vec4 skin=shot(photo,uv,rect.zw)*inside.x*inside.y;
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
async function glStage(canvas,gl){
  const asset=await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(model)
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
      uniforms:{photo:{value:blank},fade:{value:1},smear:{value:new Vector3()},centre:{value:new Vector2()},...(actor&&{
        before:{value:blank},after:{value:blank},rect:{value:new Vector4(...rect)},head:{value:new Vector4(...head)},
        looks:{value:new Vector2()},wipe:{value:0},time:{value:0}})}
    })
    node.renderOrder=actor?1:0
    node.frustumCulled=false
    parts[node.name]=node
    scene.add(node)
  }
  // Build every shader now. Leaving it to the first cut froze the film for half a second.
  await renderer.compileAsync(scene,camera)
  for(const node of scene.children)node.visible=false
  // One mixer per actor, so only the sets on screen are animated.
  const acts={}
  for(const clip of asset.animations){
    const name=clip.tracks[0].name.split('_')[0]
    acts[name]=new AnimationMixer(scene)
    acts[name].clipAction(clip).play()
  }
  return {take,clear:()=>renderer.clear(),size:(w,h)=>renderer.setSize(w,h,false),
    draw({name,maps,cue,q},fade,view,t,smile){
      const room=parts[name+'_room'],actor=parts[name+'_actor'],u=actor.material.uniforms,back=room.material.uniforms
      const [set,front,...robots]=maps
      room.visible=actor.visible=true
      back.photo.value=set;u.photo.value=front
      back.fade.value=u.fade.value=fade
      for(const uniform of [back,u]){uniform.smear.value.set(...view.smear);uniform.centre.value.set(view.u,view.v)}
      u.before.value=robots[cue.from-1]||blank;u.after.value=robots[cue.to-1]||blank
      u.looks.value.set(cue.from?1:0,cue.to?1:0)
      u.wipe.value=cue.from===cue.to?1:cue.wipe
      u.time.value=t
      acts[name].setTime(t%8)
      const {Smile,Go}=actor.morphTargetDictionary
      if(Smile!==undefined)actor.morphTargetInfluences[Smile]=smile
      if(Go!==undefined)actor.morphTargetInfluences[Go]=smooth(q)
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
    draw({name,maps,cue},fade,view){
      const [back,front,...robots]=maps,{actor,head}=layout[name]
      const put=(map,[x,y,w,h],alpha)=>{
        g.globalAlpha=alpha
        g.drawImage(map,((x-view.u)/view.w+.5)*canvas.width,((y-view.v)/view.h+.5)*canvas.height,w/view.w*canvas.width,h/view.h*canvas.height)
      }
      const dx=view.ex*.45/(2*HALF*PHOTO),dy=-view.ey*.45/(2*HALF)
      put(back,[dx-.03,dy-.03,1.06,1.06],fade)
      put(front,actor,fade)
      const k=cue.from===cue.to?1:smooth(cue.wipe)
      if(cue.from&&k<1)put(robots[cue.from-1],head,fade)
      if(cue.to)put(robots[cue.to-1],head,fade*k)
    }}
}

// Draws the film at p and returns true while the next photograph is still on its way.
export async function makeStudio(canvas,hit){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:false,depth:false,premultipliedAlpha:true,failIfMajorPerformanceCaveat:true})
  const stage=gl?await glStage(canvas,gl):flatStage(canvas)
  canvas.dataset.renderer=gl?'webgl':'canvas'
  // Hold the portrait until its photographs are in, so the page never shows an empty stage.
  const opening=stage.take(shots[0].name)
  await opening.loading
  if(!opening.ready)throw Error('Opening photo unavailable')
  prefetch()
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
    const {now,next,m,waiting}=direct(p,Math.min(dt,.1))
    stage.clear()
    let face
    const show=(layer,fade,leave,enter)=>{
      const shot=shots[layer.shot],q=(p-shot.start)/(shot.end-shot.start)
      // A set left behind by a jump keeps its last position instead of running off.
      if(q>-.4&&q<1.4)layer.q=q
      const at=layer.q??clamp(q),view=shotWindow(shot.name,at,aspect,t,x,y,leave,enter),old=layer.view
      const blur=old&&dt>0&&dt<.1?Math.min(1,.026/dt):0
      const smear=old?[(view.u-old.u)*blur,(view.v-old.v)*blur,(view.h/old.h-1)*blur]:[0,0,0]
      view.smear=Math.hypot(smear[0]/view.w,smear[1]/view.h,smear[2]*.4)>.0022?smear:[0,0,0]
      layer.view=view
      stage.draw({name:shot.name,maps:layer.set.maps,cue:look(shot,p),q:at},fade,view,t,smile)
      if(fade>.5)face=shot.name==='portrait'&&view
    }
    // Direction decides which layer leads: scrolling back plays the same move in reverse.
    const back=next&&next.shot<now.shot
    show(now,1,next&&!back?m:0,next&&back?m:0)
    if(next)show(next,smooth((m-.28)/.44),back?1-m:0,back?0:1-m)
    hit.hidden=!face
    if(face){
      hit.style.left=((.4946-face.u)/face.w+.5)*100+'%'
      hit.style.top=((.43-face.v)/face.h+.5)*100+'%'
      hit.style.height=.52/face.h*canvas.clientHeight+'px'
    }
    return waiting
  }
}
