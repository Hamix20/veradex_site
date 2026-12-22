import {AnimationMixer,WebGLRenderer,Scene,PerspectiveCamera,ShaderMaterial,Texture,Vector4,Vector3,Vector2,MirroredRepeatWrapping,LinearFilter} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import stillsModel from './scenes/scenes.glb?url'
import layout from './scenes/scenes.json'
import posesModel from './scenes/frames.glb?url'
import moving from './scenes/frames.json'
import moves from './scenes/moves.json'

const files=import.meta.glob('./scenes/*.webp',{eager:true,query:'?url',import:'default'})
const PHOTO=1672/941,HALF=Math.tan(Math.PI/12)   // same lens as artwork/photo_scenes.py
const mix=(a,b,f)=>a+(b-a)*f
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v))
const smooth=v=>{const f=clamp(v);return f*f*(3-2*f)}

// Scroll position where each set begins. Stops 1-4 match the four modes.
// Then the looks before and after the wipe (0 human, 1 first plates, 2 semi, 3 auto) and
// the seconds on screen. A moving set always wears one look.
export const film=[
  [.26,'portrait'],[.37,'step'],[.47,'arrive'],[.57,'chair'],[.67,'sit'],[.77,'terminal'],[.87,'chart'],
  [1.07,'focus'],[1.16,'click'],[1.25,'trade'],[1.34,'coffee'],[1.42,'smile'],
  [1.5,'portrait',0,1],[1.68,'portrait',1,2,5.5],
  [2.05,'walk',2,2,2.3],[2.12,'approach',2,2,2.7],[2.185,'pull',2,2,2.8],[2.25,'around',2,2,3.2],[2.315,'turn',2,2,2.6],[2.375,'seat',2,2,2.8],[2.44,'desk',2,2,3],
  [2.5,'portrait',2,3,4.5],
  [3.05,'walk',3,3,2.3],[3.13,'approach',3,3,2.7],[3.205,'pull',3,3,2.8],[3.28,'around',3,3,3.2],[3.355,'turn',3,3,2.6],[3.43,'seat',3,3,2.8],
  [3.51,'desk',3,3,8],[4]
]
// Neighbouring cues on one set are one shot, with a single camera move.
const shots=[]
film.slice(0,-1).forEach(([start,name,from=0,to=0,seconds=2.3],i)=>{
  const end=film[i+1][0],cue={start,from,to},last=shots.at(-1)
  if(last?.name===name){last.end=end;last.seconds=seconds;last.cues.push(cue)}
  else shots.push({name,set:moving[name]?name+'-'+(to===3?'auto':'semi'):name,start,end,seconds,cues:[cue]})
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
// Film speed at p.
export function pace(p){
  const {start,end,seconds}=shots[timeline(p).a]
  return p<shots[0].start?.12:(end-start)/seconds
}
// The two key poses on screen at q and how far the body is between them. Both travel the
// same path; the second covers the first before the first lets go, so the body stays solid.
const WALK=[-.62,.985]   // laps of the walk shown while the camera follows, as in photo_scenes.py
export function posesAt(name,q){
  const {at,track,cycle,poses}=moving[name]
  q=cycle?mix(...WALK,q):clamp(q)
  const lap=cycle?Math.floor(q):0
  q-=lap
  let i=at.length-2
  while(i&&q<at[i])i--
  const t=(q-at[i])/(at[i+1]-at[i]),next=(i+1)%poses.length,turn=lap+(next?0:cycle?1:0)
  return {t,track:mix(track[i]+lap*cycle,track[next]+turn*cycle,t),show:[
    {i,morph:t,fade:1-smooth((t-.5)/.16),lap:lap*cycle},
    {i:next,morph:1-t,fade:smooth((t-.34)/.16),lap:turn*cycle}]}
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
  let u=at(view,0)
  // Walks are followed; on a narrow phone every moving figure is.
  const {follow=0}=moves[name],pose=moving[name]&&posesAt(name,q)
  if(pose)u=follow?u+pose.track:mix(u,pose.track,clamp((.62-w)/.25))
  return {w,h,pose,u:clamp(u+.07*(leave*leave-enter*enter),w/2,1-w/2),v:clamp(at(view,1),h/2,1-h/2),
    ex:at(eye,0)+.009*Math.sin(t*.37)+.013*x,ey:at(eye,1)+.004*Math.sin(t*.53)+.006*y,ez:at(eye,2)}
}

// Keep the small files, decode only three sets: old GPUs and phones never
// hold all twenty photographs in memory, and no cut waits for the network.
const blobs=new Map()
function blob(name){
  if(!blobs.has(name))blobs.set(name,fetch(files['./scenes/'+name+'.webp']).then(r=>{
    if(!r.ok)throw Error('Photo unavailable: '+name)
    return r.blob()
  }).catch(e=>{blobs.delete(name);throw e}))
  return blobs.get(name)
}
const partsOf=set=>{
  const [name,look]=set.split('-')
  return (look?['room','body',look]:['room','actor',...layout[name].robots.map(i=>'robot'+i)]).map(part=>name+'-'+part)
}
async function prefetch(){
  if(navigator.connection?.saveData)return
  for(const {set} of shots)for(const part of partsOf(set))await blob(part).catch(()=>{})
}
function library(make,free,scale=1,model=()=>{}){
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
      set.loading=Promise.all([Promise.all(partsOf(name).map(image)),model(name)]).then(([maps])=>{
        set.maps=maps.map(make);set.ready=true
        if(sets.get(name)!==set)set.maps.forEach(free)
      }).catch(e=>{
        console.warn(e)
        // Allow another attempt once a dropped connection may have recovered.
        setTimeout(()=>{if(sets.get(name)===set)sets.delete(name)},3000)
      })
    }
    sets.set(name,set)
    if(sets.size>3){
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
    for(const layer of [now,next])if(layer)take(shots[layer.shot].set)
    let waiting=false
    if(!next){
      const other=now.shot===a?b:now.shot===b?a:main
      if(other!==null&&other!==now.shot){
        const set=take(shots[other].set)
        if(set.ready){next={shot:other,set};m=0}else waiting=true
      }else if(shots[a+1])take(shots[a+1].set)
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
// A key pose on its way to the next one: the shared body plus one look's head.
const poseVertex=`
#include <common>
#include <morphtarget_pars_vertex>
varying vec2 at;
uniform float lap;
void main(){
  #include <begin_vertex>
  #include <morphtarget_vertex>
  at=vec2(.5-position.x/position.z/${(2*HALF*PHOTO).toFixed(6)},.5+position.y/position.z/${(2*HALF).toFixed(6)});
  transformed.x-=lap*transformed.z*${(2*HALF*PHOTO).toFixed(6)};
  gl_Position=projectionMatrix*viewMatrix*vec4(transformed,1.);
}`
const poseShader=smearShader+`
uniform sampler2D photo,face;
uniform vec4 rect,cell,head;
uniform vec2 sheet,faces,from;
uniform float fade,pixel;
void main(){
  vec2 uv=(at-rect.xy)/rect.zw;
  vec2 inside=step(vec2(0.),uv)*step(uv,vec2(1.));
  vec2 spot=cell.xy+uv*cell.zw,near=spot-head.xy;
  vec2 on=step(vec2(0.),near)*step(near,head.zw);
  vec4 c=shot(photo,spot/sheet,rect.zw*sheet/cell.zw)*inside.x*inside.y;
  c+=shot(face,(near+from)/faces,rect.zw*faces/cell.zw)*on.x*on.y;
  // Where a hand leaves the body the mesh stretches between them: let that part go.
  vec2 a=dFdx(at)*vec2(${PHOTO.toFixed(4)},1.),b=dFdy(at)*vec2(${PHOTO.toFixed(4)},1.);
  float area=abs(a.x*b.y-a.y*b.x);
  gl_FragColor=c*fade*smoothstep(.12,.4,area/pixel)*smoothstep(.25,.5,2.*area/(dot(a,a)+dot(b,b)));
}`
async function glStage(canvas,gl){
  const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder),asset=await loader.loadAsync(stillsModel)
  const renderer=new WebGLRenderer({canvas,context:gl,antialias:false})
  renderer.autoClear=false
  const camera=new PerspectiveCamera(),scene=new Scene()
  const blank=new Texture()
  let arriving
  // The key poses follow once the page is open.
  const model=set=>set.includes('-')&&(arriving??=addPoses().catch(e=>{arriving=null;throw e}))
  // Old phones and laptops get smaller pictures instead of a crowded memory.
  const take=library(bitmap=>{
    const map=new Texture(bitmap)
    map.flipY=false;map.generateMipmaps=false;map.minFilter=LinearFilter
    map.wrapS=map.wrapT=MirroredRepeatWrapping
    map.needsUpdate=true
    renderer.initTexture(map)
    bitmap.close()
    return map
  },map=>map.dispose(),(navigator.deviceMemory||8)<=4?.7:1,model)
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
  async function addPoses(){
    const {scene:set}=await loader.loadAsync(posesModel)
    for(const node of [...set.children]){
      const [name,i]=node.name.split('_'),shot=moving[name]
      const own=i==='room'?{}:{face:{value:blank},lap:{value:0},pixel:{value:1},
        rect:{value:new Vector4(...shot.poses[i].rect)},cell:{value:new Vector4(...shot.poses[i].cell)},sheet:{value:new Vector2(...shot.size)},
        head:{value:new Vector4(shot.heads[i][4],shot.heads[i][5],shot.heads[i][2],shot.heads[i][3])},from:{value:new Vector2(...shot.heads[i])},faces:{value:new Vector2()}}
      node.material=new ShaderMaterial({
        vertexShader:i==='room'?vertexShader:poseVertex,fragmentShader:i==='room'?roomShader:poseShader,
        transparent:true,depthTest:false,depthWrite:false,premultipliedAlpha:true,
        uniforms:{photo:{value:blank},fade:{value:1},smear:{value:new Vector3()},centre:{value:new Vector2()},...own}
      })
      node.frustumCulled=false
      parts[node.name]=node
    }
    await renderer.compileAsync(set,camera)
    for(const node of [...set.children]){node.visible=false;scene.add(node)}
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
      const shown=[parts[name+'_room']],[set,front,...rest]=maps
      shown[0].material.uniforms.photo.value=set
      if(view.pose)for(const [order,{i,morph,fade:part,lap}] of view.pose.show.entries()){
        if(part<=0)continue
        const mesh=parts[name+'_'+i],u=mesh.material.uniforms
        mesh.renderOrder=1+order
        mesh.morphTargetInfluences.fill(0)
        mesh.morphTargetInfluences[mesh.morphTargetDictionary[order?'Prev':'Next']]=morph
        u.photo.value=front;u.face.value=rest[0];u.lap.value=lap
        // Sheet sizes in layout pixels, whatever size the textures were loaded at.
        u.faces.value.set(...moving[name].faces)
        u.pixel.value=(view.h/canvas.height)**2
        u.fade.value=part
        shown.push(mesh)
      }else{
        const actor=parts[name+'_actor'],u=actor.material.uniforms
        u.photo.value=front
        u.before.value=rest[cue.from-1]||blank;u.after.value=rest[cue.to-1]||blank
        u.looks.value.set(cue.from?1:0,cue.to?1:0)
        u.wipe.value=cue.from===cue.to?1:cue.wipe
        u.time.value=t
        u.fade.value=1
        acts[name].setTime(t%8)
        const {Smile,Go}=actor.morphTargetDictionary
        if(Smile!==undefined)actor.morphTargetInfluences[Smile]=smile
        if(Go!==undefined)actor.morphTargetInfluences[Go]=smooth(q)
        shown.push(actor)
      }
      shown[0].material.uniforms.fade.value=1
      for(const node of shown){
        const u=node.material.uniforms
        node.visible=true
        u.fade.value*=fade;u.smear.value.set(...view.smear);u.centre.value.set(view.u,view.v)
        // A followed walker stays sharp; only the room streaks past, and gently.
        if(moves[name].follow)u.smear.value.multiplyScalar(node===shown[0]?.45:0)
      }
      const near=.05,k=near/(1-view.ez)
      const cx=(view.u-.5)*2*HALF*PHOTO-view.ex,cy=(.5-view.v)*2*HALF-view.ey
      const rx=view.w*HALF*PHOTO,ry=view.h*HALF
      camera.position.set(view.ex,view.ey,-view.ez)
      camera.projectionMatrix.makePerspective((cx-rx)*k,(cx+rx)*k,(cy+ry)*k,(cy-ry)*k,near,40)
      camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
      renderer.render(scene,camera)
      for(const node of shown)node.visible=false
    }}
}
// No usable GPU: slide the same cut-outs over each other on a 2D canvas.
function flatStage(canvas){
  const g=canvas.getContext('2d',{alpha:false})
  const take=library(bitmap=>bitmap,bitmap=>bitmap.close(),.6)
  return {take,clear(){},size:(w,h)=>{canvas.width=w;canvas.height=h},
    draw({name,maps,cue},fade,view){
      const [back,front,...robots]=maps
      const put=(map,[x,y,w,h],alpha,part=[0,0,map.width,map.height])=>{
        g.globalAlpha=alpha
        g.drawImage(map,...part,((x-view.u)/view.w+.5)*canvas.width,((y-view.v)/view.h+.5)*canvas.height,w/view.w*canvas.width,h/view.h*canvas.height)
      }
      const dx=view.ex*.45/(2*HALF*PHOTO),dy=-view.ey*.45/(2*HALF)
      put(back,[dx-.03,dy-.03,1.06,1.06],fade)
      if(view.pose){
        // No mesh here: slide each pose along the path and swap quickly half way.
        const {t,track,show}=view.pose,{poses,heads,size,faces,track:own}=moving[name]
        const {i,lap}=show[t<.5?0:1],[x,y,w,h]=poses[i].rect,[cx,cy,cw,ch]=poses[i].cell,[sx,sy,sw,sh,hx,hy]=heads[i]
        const slide=track-own[i],kx=w/cw,ky=h/ch,f=front.width/size[0],g2=robots[0].width/faces[0]
        put(front,[x+slide,y,w,h],fade,[cx*f,cy*f,cw*f,ch*f])
        put(robots[0],[x+slide+(hx-cx)*kx,y+(hy-cy)*ky,sw*kx,sh*ky],fade,[sx*g2,sy*g2,sw*g2,sh*g2])
        return
      }
      const {actor,head}=layout[name]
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
  const opening=stage.take(shots[0].set)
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
