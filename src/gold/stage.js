import {
  AdditiveBlending,AmbientLight,BoxGeometry,BufferGeometry,CanvasTexture,Color,
  DirectionalLight,EquirectangularReflectionMapping,Float32BufferAttribute,Group,
  InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,PlaneGeometry,PointLight,Points,
  PointsMaterial,ShaderMaterial,SRGBColorSpace,Vector3
} from 'three'


function canvasTexture(w,h,draw){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  draw(c.getContext('2d'))
  const map=new CanvasTexture(c)
  map.colorSpace=SRGBColorSpace
  return map
}

// Broad studio softboxes for specular highlights on the moving metal plates.
export function lighting(scene){
  const map=canvasTexture(512,256,g=>{
    g.fillStyle='#25213e';g.fillRect(0,0,512,256)
    for(const [x,y,w,h,tone] of [[4,15,28,193,'#ffa0ee'],[39,30,3,179,'#fff'],
      [112,62,28,111,'#fff8ef'],[182,68,77,5,'#c5bfff'],[235,30,28,124,'#bea6ff'],
      [307,42,12,124,'#fff'],[344,21,76,71,'#fff'],[472,67,17,139,'#ffb756']]){
      g.fillStyle=tone;g.fillRect(x,y,w,h)
    }
  })
  map.mapping=EquirectangularReflectionMapping
  scene.environment=map
  scene.environmentIntensity=1.36
  scene.add(new AmbientLight(0xffe6ff,.58))
  for(const [x,y,z,tone,power] of [[4,6,5,0xffeee0,2.4],[-3,1,1,0x9480ff,1.64],[-1,3,-4,0xb775ff,3.8],[5,.5,-2,0xffb352,2.2]]){
    const light=new DirectionalLight(tone,power)
    light.position.set(x,y,z)
    scene.add(light)
  }
  const screen=new PointLight(0x838aff,.42,1.15)
  screen.position.set(0,1.23,3.36)
  scene.add(screen)
  return screen
}
function dial(){
  return canvasTexture(1024,1024,g=>{
    g.translate(512,512)
    const ring=(r,w,a,b,color)=>{
      g.lineWidth=w;g.strokeStyle=color
      g.beginPath();g.arc(0,0,r,a,b);g.stroke()
    }
    const glow=g.createRadialGradient(0,0,0,0,0,505)
    glow.addColorStop(0,'#cf76ff66');glow.addColorStop(.58,'#aa54ff28')
    glow.addColorStop(.77,'#9754ff2a');glow.addColorStop(1,'#611cf000')
    g.fillStyle=glow;g.fillRect(-512,-512,1024,1024)
    for(let i=0;i<240;i++){
      const a=i/240*Math.PI*2
      ring(410,i%10?5:21,a,a+.003,i%10?'#facd9580':'#ffdcac')
    }
    ring(383,1,0,7,'#fae3c36e')
    ring(427,1,0,7,'#d7adff71')
    g.shadowColor='#ffad45';g.shadowBlur=14
    for(let i=0;i<4;i++){
      const a=i*Math.PI*.5
      ring(392,2.5,a+.015,a+1.38,'#ffcd72c0')
      ring(395,5,a,a+.073,'#ffd899')
      ring(430,6,a+.3,a+.34,'#e1acff')
    }
  })
}
const planeVertex=`
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}
`
export function stage(scene,parts){
  const sky=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    depthTest:false,depthWrite:false,
    vertexShader:'varying vec2 vUv; void main(){vUv=uv; gl_Position=vec4(position.xy,1.,1.);}',
    fragmentShader:`
    varying vec2 vUv;
    void main(){
      vec2 p=vUv-vec2(.5,.52);
      float halo=exp(-dot(p,p)*9.);
      float horizon=exp(-abs(p.y+.18)*12.);
      vec3 c=vec3(.002,.001,.008)+halo*vec3(.081,.019,.182)+horizon*vec3(.063,.014,.083);
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
  }))
  sky.frustumCulled=false;sky.renderOrder=-100
  scene.add(sky)
  const ground=new Mesh(new PlaneGeometry(65,65),new ShaderMaterial({
    transparent:true,
    uniforms:{z:{value:0},station:{value:0},feet:{value:[0,0,0,0]}},
    vertexShader:planeVertex,
    fragmentShader:`
    varying vec2 vUv;
    uniform float z, station;
    uniform vec4 feet;
    float ink(float t,float w){return 1.-smoothstep(w,w+fwidth(t),abs(t));}
    float shadow(vec2 v){return exp(-dot(v*v,vec2(80.,38.)));}
    void main(){
      vec2 world=(vUv-0.5)*vec2(65.,-65.);
      vec2 p=world-vec2(0.,z);
      float r=length(p);
      vec2 grid=abs(fract(world*1.65+.5)-.5);
      float g=ink(min(grid.x,grid.y),.002);
      vec3 purple=vec3(.24,.065,.51),gold=vec3(.91,.42,.103);
      vec3 c=vec3(.008,.003,.022);
      c+=purple*(.32*exp(-abs(r-1.6)*2.)+.105*g+.07);
      c+=gold*(.6*ink(r-.819,.003)+.22*ink(r-.853,.001));
      c+=purple*(ink(r-.97,.001)+.61*ink(r-1.01,.003));
      float a=atan(p.x,p.y);
      c+=gold*step(.91,sin(a*120.))*ink(r-.91,.014)*.46;
      float rails=abs(world.x)-1.34;
      c+=purple*(ink(rails,.009)+exp(-abs(rails)*15.)*.32);
      c+=gold*.25*ink(rails-.07,.002);
      c*=.98-.65*exp(-dot(p,p)*3.);
      c*=1.-.91*shadow(world-feet.xy)-.91*shadow(world-feet.zw);
      c*=1.-station*.64*exp(-dot(p*p,vec2(.98,1.6)));
      c=mix(vec3(.021,.005,.048),c,1.-smoothstep(3.,9.,r));
      gl_FragColor=vec4(c,1.-smoothstep(4.,11.,r));
      #include <colorspace_fragment>
    }`
  }))
  ground.rotation.x=-Math.PI*.5
  ground.renderOrder=-2
  scene.add(ground)
  const halo=new Mesh(new PlaneGeometry(1,1),new MeshBasicMaterial({
    map:dial(),transparent:true,blending:AdditiveBlending,depthWrite:false,toneMapped:false
  }))
  halo.renderOrder=-1
  scene.add(halo)
  let seed=93252
  const rand=()=>((seed=seed*16807%2147483647)/2147483647)
  const skyline=new Group()
  const bars=new InstancedMesh(new BoxGeometry(),new MeshBasicMaterial({transparent:true,opacity:.42}),540)
  const matrix=new Matrix4()
  for(let i=0;i<180;i++){
    const angle=Math.PI*2*i/180,r=7.6+rand()*1.7
    const x=r*Math.sin(angle),z=r*Math.cos(angle)+1
    const y=1.22+.64*Math.sin(angle*7)+.3*Math.sin(angle*23)+rand()*.45
    const h=.12+rand()*.59
    const color=new Color(rand()>.51?0xffbe5b:0xb275ff)
    for(const [j,w,l,k,brightness] of [[0,.105,h,y,.59],[1,.013,h+.48,y,.78],[2,.018,6,3,.105]]){
      matrix.makeScale(w,l,w).setPosition(x,k,z)
      bars.setMatrixAt(i*3+j,matrix)
      bars.setColorAt(i*3+j,color.clone().multiplyScalar(brightness))
    }
  }
  skyline.add(bars)
  const motes=new BufferGeometry()
  const pos=[]
  for(let i=0;i<1220;i++)pos.push(rand()*14-7,rand()*6,rand()*14-6)
  motes.setAttribute('position',new Float32BufferAttribute(pos,3))
  skyline.add(new Points(motes,new PointsMaterial({color:0xffe5b3,size:.009,opacity:.63,transparent:true,depthWrite:false})))
  scene.add(skyline)
  // The travelling rim light follows the locking armour, from ankle to temple.
  const scanner=new PointLight(0xffbe56,0,.92)
  scene.add(scanner)
  const dir=new Vector3()
  return (camera,body,path,t,p)=>{
    const phase=Math.min(1,Math.max(0,((p%1)-.11)/.8))
    scanner.intensity=p>1&&p<3 ? .48*Math.sin(Math.PI*phase)**2 : 0
    scanner.position.set((p<2?1:-1)*.39,.18+1.54*phase,body.travel+.18*Math.cos(path.theta))
    const {travel}=body
    const {center,span,desk}=path
    const {z,feet,station}=ground.material.uniforms
    z.value=travel;station.value=desk
    const l=parts.FootL.position,r=parts.FootR.position
    feet.value=[l.x,l.z+.062,r.x,r.z+.062]
    const depth=1.5
    dir.copy(center).sub(camera.position).normalize()
    halo.position.copy(center).addScaledVector(dir,depth)
    halo.position.y+=.21*(1-desk)
    halo.quaternion.copy(camera.quaternion)
    halo.rotateZ(.047*t+path.theta*.16)
    halo.scale.setScalar((span+.98)*1.06)
    halo.material.opacity=.86*(1-desk)
    skyline.rotation.y=.013*t
  }
}
