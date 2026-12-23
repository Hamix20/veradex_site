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
}
if __name__=='__main__':    # loops must close without a jump
    for name,wave in WAVES.items():assert abs(wave(0)-wave(LOOP))<1e-9,name
    for acts in ACTS.values():
        for act in acts:assert (act[4]=='go')==(act[0]=='Go') and (act[4]=='go' or act[4] in WAVES),act[0]
    print('acts ok')
