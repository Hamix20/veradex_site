// Ease in, hold the expression, then relax. Another tap extends the smile.
const rise=460, hold=2400, release=740
export const duration=rise+hold+release
function ease(value){
  const u=Math.min(1,Math.max(0,value))
  return u*u*(3-2*u)
}
export function smileAt(elapsed,initial=0){
  return (initial+(1-initial)*ease(elapsed/rise))*(1-ease((elapsed-rise-hold)/release))
}

// Software fallback for devices without WebGL2. Project only the moving
// front triangles of the same Blender shape key onto the poster underneath.
export function softwareSmile(canvas,mesh,poster,metal){
  const size=900
  canvas.width=canvas.height=size
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  const {attributes,index,morphAttributes}=mesh.geometry
  const pos=attributes.position, delta=morphAttributes.position[mesh.morphTargetDictionary.Smile]
  const vertices=Array.from({length:pos.count},(_,i)=>({
    u:(.5+pos.getX(i))*size, v:(.5-pos.getY(i))*size,
    dx:delta.getX(i)*size, dy:-delta.getY(i)*size
  }))
  const faces=[]
  for(let i=0;i<index.count;i+=3){
    const tri=[0,1,2].map(j=>vertices[index.getX(i+j)])
    if(tri.some(a=>Math.abs(a.dx)+Math.abs(a.dy)>.25))faces.push(tri)
  }

  const frame=ctx.createImageData(size,size)
  const pixels=new Uint32Array(frame.data.buffer)
  let mode=-1,previous=0,source
  return (next,amount)=>{
    const step=Math.round(amount*24)
    if(previous===step&&(!step||mode===next))return
    previous=step
    if(!step){ctx.clearRect(0,0,size,size);return}
    if(mode!==next){
      mode=next
      ctx.clearRect(0,0,size,size)
      if(mode!==3)ctx.drawImage(poster,0,0,size,size)
      if(mode!==1){
        const left=mode===3?0:.5
        ctx.drawImage(metal,left*metal.naturalWidth,0,(1-left)*metal.naturalWidth,metal.naturalHeight,
          left*size,0,(1-left)*size,size)
      }
      source=new Uint32Array(ctx.getImageData(0,0,size,size).data.buffer)
    }
    pixels.fill(0)
    for(const a of vertices){
      a.x=a.u+a.dx*step/24
      a.y=a.v+a.dy*step/24
    }
    for(const [a,b,c] of faces){
      const bx=b.x-a.x,by=b.y-a.y,cx=c.x-a.x,cy=c.y-a.y
      const det=bx*cy-cx*by
      if(Math.abs(det)<.001)continue
      const right=Math.max(a.x,b.x,c.x),bottom=Math.max(a.y,b.y,c.y)
      for(let y=Math.ceil(Math.min(a.y,b.y,c.y));y<=bottom;y++){
        for(let x=Math.ceil(Math.min(a.x,b.x,c.x));x<=right;x++){
          const s=((x-a.x)*cy-(y-a.y)*cx)/det
          const t=((y-a.y)*bx-(x-a.x)*by)/det
          if(s<0||t<0||s+t>1)continue
          const u=Math.round(a.u+s*(b.u-a.u)+t*(c.u-a.u))
          const v=Math.round(a.v+s*(b.v-a.v)+t*(c.v-a.v))
          pixels[y*size+x]=source[v*size+u]
        }
      }
    }
    ctx.putImageData(frame,0,0)
  }
}
