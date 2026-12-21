import {CanvasTexture,Mesh,MeshBasicMaterial,PlaneGeometry,SRGBColorSpace} from 'three'

const mint='#58ffd4',rose='#ff637e',gold='#ffd276',gray='#948db9',purple='#b595ff'
function text(g,label,x,y,size,color='#e7eaff',bold=600){
  g.font=bold+' '+size+'px Arial'
  g.fillStyle=color
  g.fillText(label,x,y)
}
function rect(g,x,y,w,h,c){
  g.fillStyle=c
  g.fillRect(x,y,w,h)
}
function line(g,points,color,width=2){
  g.beginPath()
  points.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y))
  g.lineWidth=width
  g.strokeStyle=color
  g.stroke()
}
function grid(g,x,y,w,h,cols,rows){
  for(let i=0;i<cols;i++)rect(g,x+i*w/cols,y,1,h,'#49457877')
  for(let i=0;i<=rows;i++)rect(g,x,y+i*h/rows,w,1,'#49457877')
}
function value(i){
  return 322-2.85*i+42*Math.sin(i*.22)+22*Math.cos(i*.59)+13*Math.cos(i*2.35)
}
function chart(g,t,beat){
  rect(g,0,0,1024,560,'#0b0c1e')
  text(g,'VERADEX',24,46,26,gold,900)
  text(g,'XAU / USD',220,46,26)
  text(g,'M5',390,46,22,purple)
  text(g,'SIMULATOR',843,45,19,mint)
  grid(g,25,78,956,382,14,7)
  const prices=[]
  for(let i=0;i<74;i++){
    const x=36+i*12
    const a=107+value(i),b=107+value(i+1)+(i===73?9*Math.sin(t*5):0)
    const color=b<a?mint:rose
    rect(g,x-4,Math.min(a,b),8,Math.abs(b-a)+2,color)
    rect(g,x-1,Math.min(a,b)-11,2,Math.abs(b-a)+24,color)
    rect(g,x-4,520,8,-14-Math.abs(a-b)*.85,color+'80')
    prices.push([x,103+(value(i-1)+value(i-2)+value(i-3)+value(i-4))*.25])
  }
  line(g,prices,gold,2.7)
  line(g,prices.map(([x],i)=>[x,422-2.76*i+38*Math.sin(i*.22-1.6)]),purple,3)
  const mark=107+value(74)+9*Math.sin(t*5)
  rect(g,23,mark,972,1,mint)
  rect(g,905,mark-15,110,30,mint)
  text(g,(2501.24-mark*.016).toFixed(2),915,mark+7,20,'#08151e')
  for(let i=0;i<8;i++)text(g,(9+i)+':00',30+120*i,549,16,gray)
  if(beat>.34){
    rect(g,692,326,222,62,'#142d37')
    rect(g,692,326,5,62,mint)
    text(g,'✓  BUY   0.10',720,367,28,mint)
    line(g,[[690,356],[653,356],[653,276]],mint)
  }
}
function depth(g,t,beat){
  rect(g,0,0,1024,560,'#101026')
  text(g,'ORDER BOOK',29,50,27)
  text(g,'XAUUSD',342,49,23,gold)
  text(g,'ORDER TICKET',595,50,27)
  rect(g,538,32,1,508,'#595579')
  for(let i=0;i<14;i++){
    const y=82+i*32,color=i<7?rose:mint
    rect(g,28,y,94+349*(.5+.47*Math.sin(i*2.57+t*.82)),26,color+'35')
    text(g,(2499.91-.12*i).toFixed(2),37,y+21,20,color)
    text(g,(123.9+29*Math.sin(t+i)).toFixed(2),375,y+21,19)
  }
  for(const [i,label] of ['GOLD   /   SPOT','MARKET','0.10   LOT','SIMULATION'].entries()){
    rect(g,588,82+73*i,395,61,'#232345')
    text(g,label,612,122+73*i,24,i?gray:gold)
  }
  rect(g,588,394,395,86,beat>.34?mint:'#197665')
  text(g,beat>.34?'ORDER FILLED':'BUY  XAUUSD',649,449,34,'#0c1826',800)
  text(g,'DEMO ACCOUNT',600,528,22,purple)
}
function watch(g,t){
  rect(g,0,0,1024,560,'#111127')
  text(g,'MARKET WATCH',26,49,27)
  text(g,'V   /   MT5',827,49,23,gold)
  for(const [i,symbol] of ['XAUUSD','EURUSD','GBPUSD','USDJPY','USDCAD','AUDUSD'].entries()){
    const top=81+i*76
    rect(g,20,top,977,67,i===0?'#372b53':'#191a35')
    text(g,symbol,42,top+43,28,i===0?gold:'#f4f4ff')
    const color=i%3===1?rose:mint
    line(g,Array.from({length:56},(_,j)=>[297+j*7.7,top+35+8*Math.sin(.41*j+2*i+t)+7*Math.cos(j*2.6)+.51*(27-j)*(i%3===1?-1:1)]),color,3)
    text(g,(i%3===1?'−':'+')+(.55+.43*Math.sin(t+i)).toFixed(2)+'%',812,top+46,30,color)
  }
}

export function displays(parts){
  const painters=[depth,chart,watch].map((draw,i)=>{
    const canvas=document.createElement('canvas')
    canvas.width=1024
    canvas.height=560
    const g=canvas.getContext('2d')
    const map=new CanvasTexture(canvas)
    map.colorSpace=SRGBColorSpace
    map.anisotropy=4
    const panel=new Mesh(new PlaneGeometry(i===1?.782:.664,.429),new MeshBasicMaterial({map,toneMapped:false}))
    panel.position.set(0,.001,-.011)
    panel.rotation.y=Math.PI
    parts['Panel'+i].add(panel)
    return (t,beat)=>{draw(g,t,beat);map.needsUpdate=true}
  })
  let last=-1
  return (t,beat)=>{
    if(t-last<.12)return
    painters.forEach(draw=>draw(t,beat))
    last=t
  }
}
