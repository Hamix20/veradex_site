import {WebGLRenderer,Scene,OrthographicCamera,TextureLoader,ShaderMaterial,Vector2,Color,ClampToEdgeWrapping} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js'
import {softwareSmile} from './smile.js'
import model from '../live/veradex.glb?url'
import human from '../live/human.webp'
import robot from './silver.webp'

const loadModel=()=>new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(model)
const vertexShader=`
#include <common>
#include <morphtarget_pars_vertex>
varying vec2 vUV;
varying vec3 vNormal;
uniform vec2 turn;
uniform float breath;
void main(){
  #include <begin_vertex>
  #include <morphtarget_vertex>
  vUV=vec2(uv.x,1.-uv.y);
  float weight=smoothstep(.22,.425,vUV.y);
  vec2 a=turn*weight;
  mat2 yaw=mat2(cos(a.x),-sin(a.x),sin(a.x),cos(a.x));
  mat2 pitch=mat2(cos(a.y),-sin(a.y),sin(a.y),cos(a.y));
  vec3 p=transformed-vec3(0.,-.08,.025);
  p.xz=yaw*p.xz;
  p.yz=pitch*p.yz;
  p+=vec3(0.,-.08,.025);
  p.y+=breath*(1.-weight*.65);
  vNormal=normal;
  vNormal.xz=yaw*vNormal.xz;
  vNormal.yz=pitch*vNormal.yz;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`
const fragmentShader=`
varying vec2 vUV;
varying vec3 vNormal;
uniform sampler2D face0,face1;
uniform float stage,phase,blink,clock;
uniform vec2 gaze;
uniform vec3 tint;
vec4 portrait(sampler2D tex,vec2 eye,bool mechanical){
  vec2 d=vUV-eye;
  vec2 sampleUV=vUV;
  float side=sign(eye.x-.5);
  float curve=d.y-d.x*side*.108;
  float radius=length(vec2(d.x/.033,curve/.011));
  float lid=mechanical?0.:blink;
  // Constrain the pupil to the eye opening. Project its gaze over the cornea.
  float aperture=1.-smoothstep(.72,1.08,radius);
  vec2 offset=gaze*vec2(.0068,.0038);
  sampleUV-=offset*aperture;
  sampleUV.y+=lid*aperture*.014;
  vec4 c=texture2D(tex,sampleUV);
  if(mechanical){
    float dist=length(d-offset);
    c.rgb+=vec3(1.,.51,.035)*(.75+.25*sin(clock*2.7))*
      (.36*exp(-dist*75.)+.23*exp(-abs(d.y-offset.y)*920.-dist*21.));
  }
  return c;
}
void main(){
  bool right=vUV.x>.5;
  vec2 human=right?vec2(.575,.612):vec2(.425,.612);
  vec4 a=portrait(face0,human,false);
  float green=max(0.,a.g-a.r*1.1);
  a.rgb+=green*vec3(.64,-.83,.62);
  vec4 c=portrait(face1,vec2(right?.584:.426,.612),true);
  // Reveal one continuous titanium surface, routed around the bridge of the nose.
  float seam=.5+.012*sin(vUV.y*34.)+.023*(1.-smoothstep(.04,.08,abs(vUV.y-.51)));
  float boundary=stage<.5?mix(seam,.85,phase):stage<1.5?mix(.85,seam,phase):mix(seam,.14,phase);
  float row=floor(vUV.y*68.);
  float stagger=fract(sin(row*15.3)*184.32)-.5;
  float dist=vUV.x-boundary+sin(phase*3.141593)*(.085*stagger+.032*sin(vUV.y*22.));
  float f=smoothstep(-.009,.009,dist);
  vec4 color=mix(a,c,f);
  if(color.a<.02)discard;
  vec3 N=normalize(vNormal);
  float rim=pow(1.-clamp(N.z,0.,1.),3.);
  vec3 light=normalize(vec3(gaze.x,.32+gaze.y,.7));
  float metal=f;
  float shine=pow(max(0.,dot(N,normalize(light+vec3(0.,0.,1.)))),38.);
  color.rgb+=tint*(rim*.042+shine*.038*metal)*smoothstep(.28,.44,vUV.y)*(1.-smoothstep(.74,.87,vUV.y));
  float mask=smoothstep(.26,.41,vUV.y)*(1.-smoothstep(.72,.79,vUV.y));
  color.rgb+=vec3(1.,.55,.11)*mask*(.46*exp(-abs(dist)*545.)+.105*exp(-abs(dist)*67.));
  float sweep=fract(clock*.135)*1.8-.4;
  color.rgb+=vec3(.53,.32,1.)*f*mask*.12*exp(-abs(vUV.x-vUV.y*.27-sweep)*29.);
  gl_FragColor=color;
  #include <colorspace_fragment>
}`
export async function makeAvatar(){
  const canvas=document.querySelector('#bust'),poster=document.querySelector('#actor img')
  const silver=document.querySelector('#actor .silver')
  const fallback=async()=>{
    const [asset]=await Promise.all([loadModel(),poster.decode(),silver.decode()])
    const draw=softwareSmile(canvas,asset.scene.getObjectByName('Veradex'),poster,silver)
    return (p,x,y,t,hue,smile)=>{
      const i=Math.round(p)
      poster.hidden=i===3
      silver.hidden=i===1
      silver.style.clipPath=i===3?'none':'inset(0 0 0 50%)'
      draw(i,smile)
      canvas.style.transform=poster.style.transform=silver.style.transform='perspective(900px) rotateY('+(x*5+Math.sin(t*.8)*2.5)+'deg) rotateX('+(-y*3+Math.sin(t*1.3)*1.2)+'deg) translateY('+Math.sin(t*1.72)*3+'px)'
    }
  }
  if(!canvas.getContext('webgl2',{alpha:true,antialias:true}))return fallback()
  const renderer=new WebGLRenderer({canvas,alpha:true,antialias:true})
  const scene=new Scene(), camera=new OrthographicCamera(-.5,.5,.5,-.5,.01,8)
  camera.position.z=3
  const loader=new TextureLoader()
  const [asset,...textures]=await Promise.all([loadModel(),...[human,robot].map(url=>loader.loadAsync(url))])
  const mesh=asset.scene.getObjectByName('Veradex')
  const uniforms={}
  textures.forEach((tex,i)=>{
    tex.flipY=true
    tex.colorSpace='srgb'
    tex.wrapS=tex.wrapT=ClampToEdgeWrapping
    uniforms['face'+i]={value:tex}
  })
  for(const name of ['stage','phase','blink','clock','breath'])uniforms[name]={value:0}
  uniforms.tint={value:new Color()}
  uniforms.turn={value:new Vector2()}
  uniforms.gaze={value:new Vector2()}
  mesh.material=new ShaderMaterial({vertexShader,fragmentShader,uniforms,transparent:true})
  scene.add(mesh)
  function size(){
    const n=Math.min(1350,Math.round(canvas.clientWidth*Math.min(devicePixelRatio,1.8)))
    renderer.setSize(n,n,false)
  }
  size()
  new ResizeObserver(size).observe(canvas)
  // Compile before the first frame needs it, otherwise the page freezes while the driver works.
  await renderer.compileAsync(scene,camera)
  textures.forEach(tex=>renderer.initTexture(tex))
  canvas.addEventListener('webglcontextlost',()=>{poster.hidden=false})
  return (p,x,y,t,hue,smile=0)=>{
    const segment=Math.min(2,Math.floor(p)),phase=p-segment
    uniforms.stage.value=segment
    uniforms.phase.value=phase
    uniforms.gaze.value.set(x,y)
    uniforms.clock.value=t
    mesh.morphTargetInfluences[mesh.morphTargetDictionary.Smile]=smile
    uniforms.breath.value=.005*Math.sin(t*1.72)
    uniforms.blink.value=Math.exp(-Math.pow(((t+1)%5.3-2.7)/.063,2))
    uniforms.turn.value.set(.153*x+.018*Math.sin(t*.8)+.097*Math.sin(phase*Math.PI)*(segment===1?-1:1),.093*y+.011*Math.sin(t*1.3))
    uniforms.tint.value.set(hue)
    mesh.morphTargetInfluences[mesh.morphTargetDictionary.Titanium]=Math.max(0,p-2)
    renderer.render(scene,camera)
    poster.hidden=silver.hidden=true
  }
}

