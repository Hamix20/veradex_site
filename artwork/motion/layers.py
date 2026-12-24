"""Layers for the film in index.html: python artwork/motion/layers.py <folder with relief/ and scenes/ from photo_layers.py>
Every photograph becomes a room without the man, the man on his own, and a depth map.
Man and machine photographs are in register, so both use one outline; "semi" joins the two."""
import cv2,json,sys,numpy as np
from pathlib import Path
base=Path(__file__).resolve().parents[1];src=Path(sys.argv[1]);out=Path(__file__).parent/'assets'
W,H=1672,941;K=W/640
SETS={'portrait':('01-human-portrait','robot-02-semi-auto','robot-03-full-auto'),'terminal':('07-at-the-terminal',),'chart':('08-reading-the-chart',),
 'focus':('09-concentration',None,'robot-03d-full-auto-focus'),'trade':('11-active-trading','mix','robot-04-full-auto-trading'),'coffee':('12-session-end',)}
METAL=[(212,74),(219,56),(238,46),(280,44),(312,48),(312,122),(288,120),(262,119),(252,121),(247,133),(238,136),(224,122),(212,106),(209,90)]
photo=lambda n:cv2.imread(str(base/'photos'/(n+'.webp')))
def write(n,im,q=94):cv2.imwrite(str(out/(n+'.webp')),im,[cv2.IMWRITE_WEBP_QUALITY,q])
layout=json.loads((src/'scenes/scenes.json').read_text())
for name,(man,semi,auto) in {k:(v+(None,None))[:3] for k,v in SETS.items()}.items():
    im=photo(man);x,y,w,h=(round(a*b) for a,b in zip(layout[name]['actor'],(W,H,W,H)))
    a=np.zeros((H,W),np.float32);c=cv2.imread(str(src/f'scenes/{name}-actor.webp'),-1);a[y:y+h,x:x+w]=cv2.resize(c[...,3],(w,h))[:H-y,:W-x]/255.
    rgb=np.zeros((H,W,3),np.uint8);rgb[y:y+h,x:x+w]=cv2.resize(c[...,:3],(w,h))[:H-y,:W-x]
    # Loose hairs stand far off the head in the two close shots; their rooms are blurred, so a wide patch is safe.
    wide=81 if name in('portrait','focus') else 13
    hide=cv2.GaussianBlur(cv2.dilate((a>.02).astype(np.uint8),np.ones((wide,wide))).astype(np.float32),(0,0),3)[...,None]
    room=cv2.resize(cv2.imread(str(src/f'scenes/{name}-room.webp')),(W,H),interpolation=cv2.INTER_CUBIC)
    write(name+'-room',(im*(1-hide)+room*hide).astype(np.uint8))
    edge=((a>.93)[...,None]).astype(np.float32)
    def cut(n,p):write(f'{name}-{n}',np.dstack([(p*edge+rgb*(1-edge)).clip(0,255).astype(np.uint8),(a*255).round().astype(np.uint8)]))
    cut('human',im)
    if auto:cut('auto',photo(auto))
    if semi=='mix':
        m=np.zeros((H,W),np.uint8);cv2.fillPoly(m,[np.round(np.float32(METAL)*K).astype(np.int32)],255);m=cv2.GaussianBlur(m.astype(np.float32)/255,(0,0),2.2)[...,None]
        cut('semi',(im*(1-m)+photo(auto)*m)*(1-.55*np.exp(-((m-.5)/.16)**2)))
    elif semi:cut('semi',photo(semi))
    # A sharp step in depth bends the window frames behind it, so the room's depth is soft and
    # the blurred monitor at the edge of the coffee photograph stays with its wall.
    near=.12 if name=='coffee' else 1
    # red: depth of the room, green: depth of the man; .5 is the plane of the camera move
    z=np.load(src/f'relief/{name}.npz');d=lambda k,lo,hi,soft:cv2.GaussianBlur(cv2.resize(((z[k].astype(np.float32)-lo)/(hi-lo)).clip(0,1),(836,470),interpolation=cv2.INTER_CUBIC),(0,0),soft)
    cv2.imwrite(str(out/(name+'-depth.png')),(np.dstack([np.zeros((470,836)),d('actor',.8,1.4,4),np.minimum(d('room',.4,1.2,22),near)])*255).astype(np.uint8))
    print(name,end=' ')
