import {WebGLRenderer,Scene,PerspectiveCamera,PlaneGeometry,Mesh,ShaderMaterial,Texture} from 'three'
import './eagle.css'

import eagleURL from "./eagle.webp"
// A single timeline drives shoulders, wrists, feather tips and the logo facets.
const mix=(a,b,t)=>a+(b-a)*t
const clamp=t=>Math.max(0,Math.min(1,t))
function ease(a,b,t){
  const u=clamp((t-a)/(b-a))
  return u*u*(3-2*u)
}

const TAU=Math.PI*2
const reduce={matches:false} // owner: animate on every system, ignore OS reduce-motion
const link=document.querySelector('.brand')
const mark=link.querySelector('img')
const canvas=document.createElement('canvas')
canvas.className='flight'
canvas.setAttribute('aria-hidden','true')
const g=canvas.getContext('2d')
function circle(x,y,r,fill,line,width=1){
  g.beginPath();g.arc(x,y,r,0,TAU)
  if(fill){g.fillStyle=fill;g.fill()}
  if(line){g.lineWidth=width;g.strokeStyle=line;g.stroke()}
}
const photo=new Image()
photo.src=eagleURL
let bird
// Draw the flight mesh offscreen so the glow, particles and SVG share one origin.
async function prepare(){
  await photo.decode()
  if(!document.createElement('canvas').getContext('webgl2'))return

  const renderer=new WebGLRenderer({alpha:true,antialias:true})
  renderer.setSize(1248,960,false)
  const scene=new Scene()
  const camera=new PerspectiveCamera(2*Math.atan(240/1000)*180/Math.PI,1.3,1,2000)
  camera.position.z=1000
  const texture=new Texture(photo)
  texture.needsUpdate=true
  const uniforms={feathers:{value:texture},beat:{value:0},fold:{value:0}}
  const material=new ShaderMaterial({transparent:true,uniforms,
    vertexShader:`
    varying vec2 coord;
    varying float shade;
    uniform float beat,fold;
    mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
    void main(){
      coord=uv;
      vec3 p=position;
      float side=sign(p.x);
      float s=abs(p.x);
      float shoulder=smoothstep(46.,72.,s);
      float wrist=smoothstep(128.,184.,s);
      float lift=sin(beat);
      float flex=sin(beat-.76);
      float span=smoothstep(55.,280.,s);
      p.x=s;
      // Rounded chest, forward brow, swept primaries and recessed tail.
      p.z=29.*exp(-s*s/1850.-p.y*p.y/1800.)-span*32.+min(0.,p.y+50.)*.46;
      vec3 elbow=vec3(155.,52.,-14.);
      vec3 root=vec3(49.,-6.,0.);
      p-=elbow;
      p.xz=turn(wrist*(.18*flex+.36*fold))*p.xz;
      p.xy=turn(wrist*(.26*flex-.09+.1*fold))*p.xy;
      p+=elbow-root;
      p.xy=turn(shoulder*((.31*lift-.17)*(1.-fold)+.33*fold))*p.xy;
      p.yz=turn(shoulder*(.18*cos(beat)+.14))*p.yz;
      p+=root;
      p.x*=side;
      shade=1.+span*(.16*lift+.05);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    varying vec2 coord;
    varying float shade;
    uniform sampler2D feathers;
    uniform float fold;
    void main(){
      vec4 c=texture2D(feathers,coord);
      float light=dot(c.rgb,vec3(.3,.6,.1));
      vec3 gold=mix(vec3(.64,.31,.06),vec3(1.,.92,.56),light);
      gl_FragColor=vec4(mix(c.rgb*shade,gold,fold),c.a);
    }`})
  scene.add(new Mesh(new PlaneGeometry(556,556*2/3,120,54),material))
  bird=(t,m)=>{
    uniforms.beat.value=TAU*(1.68*t-.19*t*t)-.7
    uniforms.fold.value=m
    renderer.render(scene,camera)
    g.drawImage(renderer.domElement,-312,-240,624,480)
  }
}
function eagle(t,m){
  g.save()
  g.globalAlpha*=1-ease(.36,.88,m)
  g.scale(1-.55*m,1-.34*m)
  if(bird)bird(t,m)
  else g.drawImage(photo,-278,-185,556,370)
  g.restore()
  if(m>0){
    g.save()
    g.globalAlpha*=ease(.29,.83,m)
    g.scale(1.7-.7*m,1.24-.24*m)
    g.shadowColor='#ffbf50'
    g.shadowBlur=28*Math.sin(Math.PI*m)
    g.drawImage(mark,-110,-85,220,170)
    g.restore()
  }
}
let frame=0,started=0,box,w,h
function size(){
  w=innerWidth;h=innerHeight
  const density=Math.min(2,devicePixelRatio)
  canvas.width=w*density;canvas.height=h*density
  g.setTransform(density,0,0,density,0,0)
  box=mark.getBoundingClientRect()
}
function finish(){
  cancelAnimationFrame(frame);frame=0
  canvas.remove();link.classList.remove('in-flight')
  removeEventListener('resize',size)
}
function render(now){
  const t=(now-started)/1000
  if(t>3.9||reduce.matches){finish();return}
  g.clearRect(0,0,w,h)
  const enter=ease(0,1.32,t),run=ease(2.14,3.55,t)
  const morph=ease(2.04,2.88,t)
  const x=mix(w*(.12+.38*enter),box.left+box.width/2,run)
  const y=mix(h*(.55-.14*enter),box.top+box.height/2,run)-Math.sin(run*Math.PI)*h*.125+Math.sin(7*t)*6*(1-run)
  const span=Math.min(w*.8,h*.74,650)
  const scale=mix(span/600*(.17+.83*enter),box.width/220,run*run)
  const veil=(1-ease(1.72,3.18,t))
  g.fillStyle='rgba(4,5,20,'+.97*veil+')';g.fillRect(0,0,w,h)
  const r=span*.87
  const glow=g.createRadialGradient(x,y,0,x,y,r)
  glow.addColorStop(0,'rgba(118,53,179,'+.64*veil+')')
  glow.addColorStop(1,'rgba(35,12,70,0)')
  g.fillStyle=glow;g.fillRect(0,0,w,h)
  g.save()
  g.globalAlpha=veil*enter
  for(let i=0;i<3;i++)circle(x,y,span*(.426+i*.013),null,'#f8cb6940',i===1?1:.5)
  for(let j=0;j<96;j++){
    const a=TAU*j/96+t*.095
    circle(x+Math.cos(a)*span*.408,y+Math.sin(a)*span*.408,j%8? .7:2,'#ffd978ac')
  }
  g.restore()
  for(let i=0;i<94;i++){
    const u=(i*.618+t*.25)%1
    const a=i*2.39
    g.globalAlpha=Math.sin(u*Math.PI)*.82*(1-run)
    circle(x+Math.cos(a)*span*u*.87-run*u*w*.25,y+Math.sin(a)*span*u*.54+run*u*h*.12,1+(i%3)*.42,i%4?'#ffe9a8':'#ddacff')
  }
  g.save()
  g.globalAlpha=ease(0,.35,t)*(1-ease(3.43,3.72,t))
  g.translate(x,y)
  g.rotate(-.27*(1-enter)-.14*Math.sin(run*Math.PI))
  g.scale(scale,scale)
  eagle(t,morph)
  g.restore()
  g.globalAlpha=1
  if(t>3.42){
    link.classList.remove('in-flight')
    const flash=Math.sin(Math.PI*clamp((t-3.42)/.48))
    circle(x,y,22+10*flash,null,'rgba(255,214,129,'+flash*.72+')',1)
  }
  frame=requestAnimationFrame(render)
}
function play(){
  if(!photo.naturalWidth||frame||reduce.matches||!g||scrollY>5)return
  document.body.append(canvas);size()
  link.classList.add('in-flight')
  addEventListener('resize',size)
  started=performance.now()
  render(started)
}
addEventListener('scroll',()=>{if(frame&&scrollY>5)finish()},{passive:true})
addEventListener('keydown',()=>{if(frame)finish()})
document.addEventListener('pointerdown',()=>{if(frame)finish()})
link.addEventListener('click',()=>{if(scrollY<=5)play()})
if(!reduce.matches)prepare().catch(()=>{}).then(()=>{if(!location.hash||location.hash==='#top')play()})
