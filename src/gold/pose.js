import {Vector3, MathUtils} from 'three'

const V=(...xyz)=>new Vector3(...xyz)
const {sin,cos,PI}=Math
const down=V(0,-1,0)
export const ease=(v,start,end)=>MathUtils.smoothstep(v,start,end)
export const mix=MathUtils.lerp

// Solve the joint in a plane through the end points and a bend direction.
// The ankle remains planted while the hip passes above it.
function bend(base,end,pole,a,b){
  const dir=end.clone().sub(base)
  const d=Math.min(dir.length(),a+b-.00001)
  dir.normalize()
  const u=(a*a-b*b+d*d)/(2*d)
  const v=Math.sqrt(Math.max(0,a*a-u*u))
  pole.addScaledVector(dir,-pole.dot(dir)).normalize()
  return base.clone().addScaledVector(dir,u).addScaledVector(pole,v)
}
function aim(mesh,start,end){
  mesh.position.copy(start)
  mesh.quaternion.setFromUnitVectors(down,end.clone().sub(start).normalize())
}
const stride=.43, finish=3.11
function footfall(n,s){
  const interval=2*Math.floor((n-(s<0?1:0))/2)+(s<0?1:0)
  const t=MathUtils.clamp(n-interval,0,1)
  const plant=i=>i<=0?0:i>=9?10:i+.5
  const pos=mix(plant(interval-1),plant(interval+1),ease(t,0,1))
  const lift=sin(PI*t)
  return {z:finish+(pos-10)*stride,lift,roll:.34*sin(2*PI*t)*lift}
}

export function pose(parts,p,t,smile){
  const walking=ease(p,1,1.94)+ease(p,2,2.94)
  const n=walking*4+2*ease(p,3,3.44)
  const sit=ease(p,3.44,3.81),work=ease(p,3.77,3.99)
  const reach=ease(p,3.48,3.91)
  const lean=sin(sit*PI)
  const cycle=PI*n, swing=sin(cycle)
  const breath=sin(t*1.72)
  const left=footfall(n,1),right=footfall(n,-1)
  const travel=finish+(n-10)*stride
  const slide=.66*(1-ease(p,3.54,3.83))
  const spread=Math.max(Math.abs(travel-left.z),Math.abs(travel-right.z))
  const hipY=Math.min(.945+.013*swing*swing,.077+Math.sqrt(.882**2-spread**2))
  const hip=V(-.024*swing,mix(hipY,.594,sit),travel-.388*sit)
  const torso=parts.Torso
  torso.position.copy(hip)
  torso.rotation.set(.019+.055*Math.abs(swing)+.36*lean+.09*sit+.006*breath,.126*swing+.04*sin(t*.71),-.028*swing)
  parts.Pelvis.position.copy(hip)
  parts.Pelvis.rotation.y=-.095*swing
  const joint=(x,y,z)=>V(x,y,z).applyQuaternion(torso.quaternion).add(hip)
  const head=parts.Head
  head.position.copy(joint(0,.588+.003*breath,0))
  head.rotation.set(.02*sin(t*1.13)+lean*.28+work*(.115+.043*sin(t*1.67))-.035*smile,
    .05*sin(t*.83)+.05*swing+work*(.32*sin(t*.91)+.08*cos(t*1.8)),.016*sin(t))
  const mouse=parts.Mouse
  const beat=(t%5.6)/5.6
  const click=work*ease(beat,.31,.36)*(1-ease(beat,.36,.41))
  mouse.position.x=-.306+work*.032*sin(t*1.18)
  mouse.position.z=3.21+work*.039*cos(t*.85)

  for(const s of [-1,1]){
    const side=s>0?'L':'R'
    const get=name=>parts[name+side]
    const anchor=(obj,other)=>{obj.position.copy(other.position);obj.quaternion.copy(other.quaternion)}
    const foot=get('Foot'),f=s>0?left:right
    foot.position.set(s*(.108+.045*sit),.08+.108*f.lift,f.z)
    foot.rotation.set(f.roll,s*(.064+.1*sit),0)
    const hipJoint=hip.clone().add(V(s*.095,0,s*.01*swing))
    const knee=bend(hipJoint,foot.position,V(s*.075,0,1),.442,.442)
    aim(get('Thigh'),hipJoint,knee)
    aim(get('Shin'),knee,foot.position)
    const shoulder=joint(s*.207,.489+.004*breath,0)
    const arm=get('Arm'),forearm=get('Forearm'),hand=get('Hand')
    const stop=sin(PI*(p%1))**2
    const swingAngle=s*(.11+.45*stop)*(left.z-right.z)/stride-.065
    const wrist=V(s*.07,-.573*cos(swingAngle*.75),-.39*sin(swingAngle))
      .add(shoulder)
    const typing=.008*sin(12*t)*work
    const control=s<0?V(mouse.position.x,.846-.007*click,mouse.position.z-.084)
      :V(.072+.04*sin(t*1.9)*work,.863+typing,3.116)
    wrist.lerp(control,reach)
    wrist.y+=.107*sin(reach*PI)
    const length=wrist.clone().sub(shoulder)
    if(length.length()>.589)wrist.copy(shoulder).add(length.setLength(.589))
    const elbow=bend(shoulder,wrist,V(s*.21,-reach,-1+.9*reach),.311,.279)
    aim(arm,shoulder,elbow)
    aim(forearm,elbow,wrist)
    hand.position.copy(wrist)
    hand.rotation.set(mix(-.19-.11*sin(swingAngle),-1.42+.06*click,reach),
      s*mix(1.16,PI,reach),0,'XYZ')
    get('Ear').visible=p<(s>0?1.79:2.79)
    const start=s>0?1:2
    for(const [name,target,delay] of [
      ['Greave',get('Shin'),.12],['Cuissard',get('Thigh'),.22],
      ['Chest',torso,.32],['Shoulder',arm,.42],['Bracer',forearm,.54],
      ['Gauntlet',hand,.6],['Audio',head,.7]
    ]){
      const cover=ease(p-start,delay,delay+.21)
      const mesh=get(name)
      mesh.visible=cover>0
      if(!mesh.visible)continue
      anchor(mesh,target)
      mesh.scale.setScalar(.68+.32*cover)
      mesh.position.x+=s*.019*sin(PI*cover)
    }
  }
  parts.Seat.position.x=-1.35*(1-ease(p,3.31,3.58))
  parts.Seat.position.y=-1.38*(1-ease(p,3.16,3.39))
  parts.Seat.rotation.y=-.6*(1-ease(p,3.25,3.58))
  const rise=ease(p,3.17,3.46)
  for(const name of ['Console','Panel0','Panel1','Panel2','Mouse']){
    const item=parts[name]
    const elevation=name==='Console'?0:(name==='Mouse'? .78 : 1.137)
    item.position.y=elevation-1.58*(1-rise)
    if(name==='Mouse')item.position.z+=slide
    else item.position.z=slide+2.7+(name==='Console'?0:(name==='Panel1'? .893 : .74))
    item.visible=rise>0
  }
  parts.Seat.visible=p>3.16
  return {hip,sit,work,beat,travel}
}

// The lens makes a complete orbit in each transformation. Pull back
// for the stride and move in for the new face before the next orbit.
export function cameraPath(camera,p,body,t,aspect,compact,x,y){
  const {travel}=body
  const a=ease(p,.12,1),b=ease(p,1,2),c=ease(p,2,3)
  const fly=Math.sin(Math.PI*((p<1?a:p<2?b:c)))**2
  const room=ease(p,3,3.8)
  const desk=ease(p,3.47,3.99)
  const theta=-.84*sin(a*PI)+.17*a+(2*PI-.47)*b+(2*PI+.65)*c+2.04*room+1.49*desk
    +.032*sin(.62*t)+.07*x
  const center=V(0,mix(1.7,1.047,a),travel)
  let span=mix(.53,2.44,a)
  if(p>1){
    const focus=ease(p,1.65,1.98)
    center.y=mix(1.047,1.414,focus)-fly*.4*focus
    span=mix(2.44,1.24,focus)+fly*1.29*focus
  }else{
    span+=fly*.32
    center.y-=fly*.06
  }
  span=mix(span,2.42,ease(p,3,3.36))
  center.y=mix(center.y,1.055,ease(p,3,3.36))
  center.y=mix(center.y,.927,desk)
  center.z=mix(center.z,3.16,desk)
  center.x=mix(0,-.065,desk)
  span=mix(span,compact?Math.max(1.42,2.4/aspect):Math.max(1.42,2.65/aspect),desk)
  if(compact)span=Math.max(span,(.84+.13*fly)/aspect)
  const pitch=.045+.052*fly+.085*sin(PI*2*b)+.13*sin(PI*2*c)+.12*room+.128*desk+.017*y
  const d=.5*span/Math.tan(camera.fov*Math.PI/360)
  camera.position.set(sin(theta)*cos(pitch)*d,sin(pitch)*d,cos(theta)*cos(pitch)*d).add(center)
  camera.lookAt(center)
  camera.rotateZ(.038*sin(theta*2)*fly)
  camera.updateMatrixWorld()
  return {center,span,theta,desk}
}
