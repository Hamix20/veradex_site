import {Scene,PerspectiveCamera,WebGLRenderer,SRGBColorSpace,TextureLoader,
  ShaderMaterial,Color,Vector3} from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {pose,cameraPath,ease} from './pose.js'
import {lighting,stage} from './stage.js'
import {displays} from './monitors.js'
import model from './studio.glb?url'
import human from '../live/human.webp'
import silver from './silver.webp'

// Front-project the same portrait on a closed head. Fade into the
// sculpted temples instead of projecting a second face on the back.
function faceMaterial(a,b){
  a.colorSpace=b.colorSpace=SRGBColorSpace
  return new ShaderMaterial({
    uniforms:{human:{value:a},robot:{value:b},boundary:{value:1},smile:{value:0},time:{value:0}},
    vertexShader:`
    varying vec2 uvFace;
    varying vec3 local,normalV;
    uniform float smile;
    float muscle(vec2 d){return exp(-dot(d,d));}
    void main(){
      local=position;
      normalV=normalMatrix*normal;
      uvFace=vec2(.5+position.x/.457,.665-position.y/.457);
      vec2 xy=vec2(abs(uvFace.x-.5),uvFace.y);
      float corner=muscle((xy-vec2(.068,.549))/vec2(.04,.045));
      float cheek=muscle((xy-vec2(.103,.459))/vec2(.048,.057));
      float brow=muscle((xy-vec2(.038,.366))/vec2(.036,.023));
      vec3 p=position;
      p+=.457*smile*smoothstep(.0,.04,position.z)*vec3(
        sign(position.x)*(.014*corner+.004*cheek),.025*corner+.012*cheek+.01*brow,.013*cheek-.01*corner);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying vec2 uvFace;
    varying vec3 local,normalV;
    uniform sampler2D human,robot;
    uniform float boundary,time;
    void main(){
      vec2 uv=vec2(uvFace.x,1.-uvFace.y);
      float side=uv.x-boundary-.006*sin(uv.y*26.);
      float mech=smoothstep(-.008,.008,side);
      vec4 skin=texture2D(human,uv);
      skin.rgb+=max(0.,skin.g-1.1*skin.r)*vec3(.64,-.83,.62);
      vec4 color=mix(skin,texture2D(robot,uv),mech);
      vec3 N=normalize(normalV);
      float edge=pow(1.-max(0.,N.z),3.);
      vec3 temple=mix(vec3(.21,.089,.057),vec3(.235,.242,.31),mech);
      temple*=.46+.47*max(0.,dot(N,normalize(vec3(.7,.5,.5))));
      temple=mix(temple,vec3(.009,.005,.018),smoothstep(.148,.2,local.y));
      vec3 rgb=mix(temple,color.rgb,color.a*smoothstep(-.005,.046,local.z));
      rgb*=.86+.25*max(0.,dot(N,normalize(vec3(.4,.6,.75))));
      float eye=length(vec2(abs(uv.x-.5)-.08,uv.y-.612));
      rgb+=smoothstep(.04,.08,local.z)*vec3(1.,.51,.06)*(
        mech*(.74+.26*sin(time*3.))*exp(-eye*78.)+.23*exp(-abs(side)*450.));
      rgb+=vec3(.24,.074,.54)*edge;
      gl_FragColor=vec4(rgb,1.);
      #include <colorspace_fragment>
    }`
  })
}

export async function makeStudio(canvas,hit){
  const options={antialias:true,alpha:false,powerPreference:'high-performance'}
  if(!canvas.getContext('webgl2',options))return null
  const scene=new Scene(),camera=new PerspectiveCamera(35,1,.025,45)
  const renderer=new WebGLRenderer({canvas,...options})
  const loader=new TextureLoader()
  const [asset,a,b]=await Promise.all([new GLTFLoader().loadAsync(model),loader.loadAsync(human),loader.loadAsync(silver)])
  const parts=Object.fromEntries(asset.scene.children.map(n=>[n.name,n]))
  scene.add(asset.scene)
  const head=parts.Head
  const face=head.material=faceMaterial(a,b)
  for(const name of ['Head','Haircut','EarL','EarR'])parts[name].scale.set(1.075,1.04,1.04)
  const mounts=['Haircut','EarL','EarR','AudioL','AudioR'].map(name=>parts[name])
  let neck
  parts.Torso.traverse(mesh=>{
    if(mesh.material?.name==='Skin')neck=mesh.material=mesh.material.clone()
  })
  const skin=neck.color.clone(),graphite=new Color(0x282938)
  const light=lighting(scene),backdrop=stage(scene,parts),draw=displays(parts)
  const position=new Vector3()
  let aspect,compact
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight
    if(!w||!h)return
    aspect=w/h
    compact=matchMedia('(max-width:780px),(max-aspect-ratio:11/10)').matches
    const ratio=Math.min(devicePixelRatio,1.65,1440/Math.max(w,h))
    renderer.setSize(Math.round(w*ratio),Math.round(h*ratio),false)
    camera.aspect=aspect
    camera.updateProjectionMatrix()
  }
  resize()
  new ResizeObserver(resize).observe(canvas)
  return (p,t,smile,x,y)=>{
    const body=pose(parts,p,t,smile)
    const path=cameraPath(camera,p,body,t,aspect,compact,x,y)
    const theta=path.theta
    head.rotation.y+=.21*Math.sin(theta)*(1-body.sit)
    for(const piece of mounts){
      piece.position.copy(head.position)
      piece.quaternion.copy(head.quaternion)
    }
    const collar=ease(p,2.32,2.68)
    neck.color.lerpColors(skin,graphite,collar)
    neck.metalness=collar*.72
    face.uniforms.boundary.value=.5+.36*(1-ease(p,1.32,1.89))-.36*ease(p,2.32,2.89)
    face.uniforms.time.value=t
    face.uniforms.smile.value=smile
    light.intensity=body.work*.38
    backdrop(camera,body,path,t,p)
    if(p>3.1)draw(t,body.work>.4?body.beat:0)
    renderer.render(scene,camera)
    position.set(0,.15,.058).applyMatrix4(head.matrixWorld).project(camera)
    hit.style.left=(position.x+1)*50+'%'
    hit.style.top=(1-position.y)*50+'%'
    hit.style.height=Math.max(42,canvas.clientHeight*.262/path.span)+'px'
    hit.hidden=Math.cos(theta)<-.3||body.sit>.3
  }
}
