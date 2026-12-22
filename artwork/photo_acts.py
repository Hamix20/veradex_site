"""Small performances for the photo actors, in the same 640x360 frame as photo_layers.py.

Each act becomes a shape key: (name, area, softness, move, wave[, hold]).
move: ('shift', dx, dy) | ('turn', x, y, degrees) | ('look', px, py), where look slides the
face by its relief, so the nose travels farther than the ears.
wave: a loop below, or 'go' (always named Go) for a move played once while the set is on screen.
hold: an area that stays planted (a hand on the desk)."""
from math import sin,cos,pi
LOOP=8                      # seconds, seamless
def pulses(*at):
    def wave(t):
        return max(0,*(1-((t-a)/.13)**2 for a in at)) if any(abs(t-a)<.13 for a in at) else 0
    return wave
turn=lambda n,phase=0:lambda t:sin(2*pi*(n*t/LOOP+phase))
STRIDES=5                   # slow-motion walk: ten steps in eight seconds
WAVES=dict(
    breath=lambda t:.5-.5*cos(2*pi*2*t/LOOP),
    calm=lambda t:.65*sin(2*pi*t/LOOP)+.35*sin(2*pi*(2*t/LOOP+.2)),
    calm2=lambda t:.6*sin(2*pi*(t/LOOP+.31))+.4*sin(2*pi*(3*t/LOOP+.1)),
    drift=lambda t:.7*sin(2*pi*(t/LOOP+.12))+.3*sin(2*pi*(3*t/LOOP)),
    stride=turn(STRIDES),counter=turn(STRIDES,.5),
    step=lambda t:.5-.5*cos(2*pi*(2*STRIDES*t/LOOP+.12)),
    type=pulses(.4,.75,1.0,1.5,1.72,2.3,2.6,3.0,3.9,4.15,4.5,5.2,5.45,5.8,6.6,6.9,7.3),
    press=pulses(1.1,3.2,3.5,5.9,7.4))
def body(top,left=-20,right=660):return [(left,top),(right,top),(right,380),(left,380)]
ACTS={
 'portrait':[
  ('Breath',body(262),34,('shift',0,-1.5),'breath'),
  ('Turn',[(212,-20),(424,-20),(424,190),(372,250),(260,250),(212,190)],20,('look',3.2,0),'calm'),
  ('Nod',[(212,-20),(424,-20),(424,190),(372,250),(260,250),(212,190)],20,('look',0,1.8),'calm2')],
 'smile':[
  ('Breath',body(200),30,('shift',0,-1.4),'breath'),
  ('Turn',[(195,-20),(355,-20),(355,150),(300,188),(235,195),(195,140)],14,('look',2.6,0),'calm'),
  ('Tilt',[(195,-20),(355,-20),(355,150),(300,188),(235,195),(195,140)],18,('turn',262,190,.9),'calm2')],
 'focus':[
  ('Breath',[(-20,140),(190,195),(300,330),(300,380),(-20,380)],26,('shift',0,-1.5),'breath'),
  ('Turn',[(140,-20),(470,-20),(470,235),(410,268),(340,300),(150,210)],16,('look',3.0,.6),'calm'),
  ('Lean',[(140,-20),(470,-20),(470,225),(400,262),(330,300),(150,210)],24,('shift',2.4,1.6),'calm2')],
 'coffee':[
  ('Breath',[(60,175),(330,175),(330,380),(60,380)],26,('shift',0,-1.2),'breath'),
  ('Tilt',[(88,0),(240,0),(240,150),(182,168),(105,152),(88,100)],14,('turn',150,165,1.1),'calm'),
  ('Go',[(178,330),(205,255),(240,192),(280,168),(330,170),(330,232),(292,264),(240,304),(205,345)],11,('turn',190,322,-5.5),'go')],
 'trade':[
  ('Breath',[(60,120),(250,120),(262,300),(60,300)],28,('shift',0,-1.3),'breath'),
  ('Turn',[(158,-20),(302,-20),(302,110),(272,158),(212,152),(158,112)],12,('look',2.8,.5),'calm'),
  ('Tilt',[(158,-20),(302,-20),(302,110),(272,158),(212,152),(158,112)],16,('turn',214,152,.8),'calm2'),
  ('Type',[(322,236),(348,226),(392,234),(402,262),(352,266),(322,256)],8,('turn',318,246,2.6),'type'),
  ('Mouse',[(292,302),(350,280),(412,284),(434,338),(425,348),(330,346),(292,338)],12,('shift',3.2,-1.5),'drift')],
 'chart':[
  ('Tilt',[(500,-20),(660,-20),(660,215),(545,232),(500,130)],20,('turn',605,235,.8),'calm'),
  ('Type',[(208,266),(240,256),(276,260),(297,290),(290,312),(228,314),(204,294)],8,('turn',252,326,1.9),'type'),
  ('Mouse',[(432,262),(445,234),(482,226),(532,254),(546,290),(480,298)],14,('shift',4.2,-2),'drift')],
 'click':[
  ('Press',[(398,150),(455,150),(484,180),(520,222),(505,236),(470,212),(405,186)],9,('turn',408,168,2.8),'press'),
  ('Mouse',[(215,90),(580,90),(580,310),(215,310)],55,('shift',7,-2.6),'drift')],
 'terminal':[
  ('Breath',[(240,105),(395,105),(395,250),(240,250)],22,('shift',0,-.9),'breath'),
  ('Tilt',[(285,25),(352,25),(352,92),(330,100),(306,100),(285,92)],8,('turn',319,100,2),'calm'),
  ('Mouse',[(392,146),(436,146),(436,172),(392,172)],9,('shift',2.4,-1),'drift')],
 'chair':[
  ('Breath',[(90,60),(225,60),(225,240),(90,240)],26,('shift',0,-1.1),'breath'),
  ('Turn',[(140,0),(232,0),(232,80),(200,98),(160,92),(140,60)],10,('turn',182,96,1.6),'calm'),
  ('Go',body(-20),30,('turn',150,380,1.7),'go',[(262,225),(312,225),(312,268),(262,268)])],
 'sit':[
  ('Go',[(120,-20),(400,-20),(400,190),(300,222),(210,232),(120,215)],34,('shift',-3.5,8),'go',[(320,150),(365,150),(365,180),(320,180)]),
  ('Nod',[(270,10),(372,10),(372,92),(332,112),(290,100),(270,70)],10,('turn',305,104,1.3),'calm')],
 'step':[
  ('Bob',body(-20),1,('shift',0,-2.3),'step'),
  ('Sway',body(-20),1,('turn',262,350,.85),'stride'),
  ('Hips',body(178),48,('shift',2.6,0),'counter'),
  ('ArmL',[(184,220),(184,165),(200,104),(216,74),(231,84),(229,126),(212,182),(208,220)],7,('turn',224,82,6),'stride'),
  ('ArmR',[(301,74),(320,88),(334,130),(334,188),(296,190),(303,150),(300,108)],7,('turn',304,82,5),'stride'),
  ('Head',[(236,-10),(300,-10),(300,50),(284,66),(254,66),(236,45)],8,('turn',268,68,1.3),'counter')],
 'arrive':[
  ('Bob',body(-20),1,('shift',0,-2.2),'step'),
  ('Sway',body(-20),1,('turn',136,350,.85),'stride'),
  ('Hips',body(180),48,('shift',2.4,0),'counter'),
  ('ArmL',[(80,218),(82,170),(94,108),(102,78),(114,86),(111,140),(106,190),(106,218)],6,('turn',108,84,5.5),'stride'),
  ('ArmR',[(181,76),(196,98),(208,150),(214,208),(188,208),(187,160),(179,110)],6,('turn',183,85,5),'stride'),
  ('Head',[(122,5),(176,5),(176,56),(162,70),(138,70),(122,50)],7,('turn',150,72,1.3),'counter')],
}
if __name__=='__main__':    # loops must close without a jump
    for name,wave in WAVES.items():assert abs(wave(0)-wave(LOOP))<1e-9,name
    for acts in ACTS.values():
        for act in acts:assert (act[4]=='go')==(act[0]=='Go') and (act[4]=='go' or act[4] in WAVES),act[0]
    print('acts ok')
