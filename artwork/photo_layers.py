"""Split the Veradex photos into web textures and relief maps for photo_scenes.py.

python artwork/photo_layers.py   (needs numpy, scipy, opencv-contrib-python, mediapipe)
Planes are given in a 640x360 frame as polygon, then two or three (x, y, inverse depth)
anchors. Inverse depth is linear across a flat surface in a photograph; the actor is 1.
"""
import json,sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2,numpy as np
from scipy.interpolate import LinearNDInterpolator

base=Path(__file__).resolve().parent
photos=base/'photos'
relief=base/'relief'
web=base.parent/'src/gold/scenes'
W,H=1672,941
def box(a,b,c,d):return [(a,b),(c,b),(c,d),(a,d)]
def flat(d):return [(0,0,d)]
def across(x,a,y,b):return [(x,0,a),(y,0,b)]
def down(x,a,y,b):return [(0,x,a),(0,y,b)]
F=(0,0,640,360)
# far: skyline. planes: back to front. body: matte hints. relief: bulge of the actor.
SHOTS={
 'portrait':dict(photo='01-human-portrait',robots=['01-first-change','02-semi-auto','03-full-auto'],head=(215,0,420,300),
  far=.14,relief=.1,face=.17,planes=[(box(0,0,190,360),across(0,.42,190,.32)),(box(0,235,135,360),flat(.5)),(box(462,155,640,360),flat(.62))]),
 'step':dict(photo='03-first-step',robots=['02b-semi-auto-walk'],head=(236,0,300,66),far=.36,relief=.07,
  planes=[(box(205,0,425,268),flat(.45)),(box(0,262,640,360),down(262,.44,350,1)),([(0,0),(208,0),(208,280),(0,326)],across(0,.95,208,.5)),(box(320,185,505,282),flat(.55))]),
 'arrive':dict(photo='04-office-walk',robots=['03b-full-auto-arrival'],head=(122,10,180,75),far=.48,relief=.07,
  planes=[(box(85,0,276,240),flat(.4)),(box(0,232,640,360),down(232,.42,345,1)),([(0,0),(88,0),(88,236),(0,256)],across(0,.75,88,.45)),
   (box(200,133,276,225),flat(.48)),(box(342,95,400,182),flat(.58)),([(285,178),(640,178),(640,360),(480,340),(285,300)],across(285,.74,640,1.02)),
   (box(398,100,640,182),across(398,.6,640,.76)),([(290,155),(330,152),(400,205),(440,215),(440,360),(300,350)],flat(.94))]),
 'chair':dict(photo='05-reaching-chair',far=.48,relief=.09,
  planes=[(box(0,0,235,250),across(0,.55,235,.36)),(box(0,250,235,360),down(250,.46,360,.9)),(box(30,160,132,280),flat(.5)),
   ([(262,215),(640,235),(640,360),(262,360)],down(215,.66,330,.95)),(box(262,126,338,222),flat(.58)),(box(338,132,628,228),flat(.6)),([(215,245),(330,235),(360,320),(420,300),(420,360),(200,360)],flat(.98))]),
 'sit':dict(photo='06-sitting-down',robots=['03c-full-auto-sitting'],head=(275,15,360,110),far=.5,relief=.08,
  planes=[(box(88,0,292,218),flat(.42)),(box(0,212,640,360),down(212,.43,345,1)),(box(0,0,88,290),across(0,.62,88,.48)),
   (box(368,60,432,150),flat(.62)),([(320,150),(450,132),(640,160),(640,360),(372,360),(368,240)],down(140,.82,340,1.08)),
   ([(448,72),(598,34),(598,186),(448,146)],across(448,.62,598,.84)),([(103,115),(150,125),(150,235),(285,235),(250,345),(95,345)],flat(.96))]),
 'terminal':dict(photo='07-at-the-terminal',far=.5,relief=.07,keep=[[(262,268),(372,268),(398,322),(392,345),(318,356),(240,345),(238,320)]],
  planes=[(box(552,0,640,175),flat(.45)),(box(0,184,640,360),down(184,.42,335,1)),(box(0,0,88,262),across(0,.72,88,.5)),(box(540,120,640,235),flat(.52)),
   (box(78,186,550,325),flat(.8)),(box(78,158,550,187),down(158,.62,187,.8)),(box(118,58,190,158),flat(.6)),(box(190,70,492,136),flat(.6))]),
 'chart':dict(photo='08-reading-the-chart',far=.5,relief=.09,matte='hint',
  body=[[(519,40),(524,8),(545,-9),(660,-9),(660,380),(355,380),(372,340),(410,322),(505,308),(560,292),(596,248),(572,232),(536,225),(522,180),(525,140),(518,110),(514,85)],
   [(203,312),(212,278),(236,266),(262,264),(288,280),(293,306),(283,330),(296,360),(203,360),(222,330)],[(438,262),(445,247),(470,232),(496,238),(520,266),(560,285),(545,310),(500,313),(470,294)]],
  planes=[([(0,45),(120,42),(640,22),(640,200),(420,205),(0,244)],across(0,.86,640,.76)),([(0,238),(420,196),(640,190),(640,360),(0,360)],down(196,.76,360,1.18)),(box(28,0,140,97),flat(.98)),(box(68,248,148,322),flat(1.0)),(box(0,265,48,325),flat(.98))],
  actor=[(F,down(200,1.12,330,1.02)),(box(505,0,640,230),flat(1.24)),(box(350,300,640,360),flat(1.24))]),
 'focus':dict(photo='09-concentration',robots=['03d-full-auto-focus'],head=(155,30,460,315),far=.16,relief=.12,matte='selfie',
  keep=[[(360,300),(395,280),(640,235),(640,360),(360,360)]],face=.13,
  planes=[(box(0,0,430,360),flat(.4)),(box(430,0,560,240),flat(.3))],actor=[(F,flat(1)),([(362,290),(400,276),(640,232),(640,360),(352,360)],flat(1.3))]),
 'click':dict(photo='10-mouse-click',far=.2,relief=.12,matte='hint',
  body=[[(-9,100),(120,146),(190,165),(243,160),(240,178),(330,160),(382,152),(430,152),(462,164),(490,190),(520,215),(542,243),(540,268),(476,278),(400,272),(330,262),(262,268),(210,290),(100,292),(-9,272)]],
  planes=[(box(60,0,200,125),flat(.42)),(box(285,0,640,88),flat(.4)),([(0,85),(180,112),(640,82),(640,360),(0,360)],down(95,.42,330,1.05)),(box(170,105,302,160),flat(.66))]),
 'trade':dict(photo='11-active-trading',robots=['04-full-auto-trading'],head=(195,20,310,155),far=.5,relief=.12,keep=[[(66,322),(420,322),(420,360),(40,360)],
   [(238,143),(256,150),(261,153),(264,162),(265,176),(264,192),(269,207),(275,218),(285,224),(300,229),(320,234),(320,250),(230,250),(230,160)]],
  planes=[(box(128,0,268,205),flat(.42)),(box(0,0,96,292),across(0,.62,96,.5)),(box(295,155,372,222),flat(.45)),
   ([(255,214),(640,214),(640,360),(150,360)],down(214,.66,345,1.12)),(box(362,82,462,214),flat(.62)),(box(412,205,452,242),flat(.8)),
   ([(465,88),(640,0),(640,330),(530,250),(465,225)],across(465,.62,640,1.1)),([(0,165),(45,165),(75,240),(120,360),(0,360)],flat(.97))]),
 'coffee':dict(photo='12-session-end',far=.13,relief=.12,keep=[[(280,181),(315,181),(315,212),(302,221),(284,220)]],
  planes=[(box(90,0,322,220),flat(.42)),(box(0,0,92,360),across(0,.62,92,.5)),(box(322,250,560,360),down(250,.4,360,.7)),(box(322,195,520,345),flat(.5)),
   ([(545,75),(588,30),(640,20),(640,360),(545,300)],across(545,.98,640,1.16)),([(55,175),(110,165),(110,360),(60,360)],flat(.97))]),
 'smile':dict(photo='02-quiet-smile',far=.13,relief=.12,face=.14,
  planes=[(box(285,0,418,360),flat(.4)),(box(375,238,640,360),down(238,.42,360,.6)),(box(0,0,190,360),across(0,.96,190,.62))]),
}
yy,xx=np.mgrid[0:H,0:W].astype(np.float32)
def polygon(points,soft=0):
    m=np.zeros((H,W),np.uint8)
    points=box(*points) if isinstance(points[0],(int,float)) else points
    cv2.fillPoly(m,[np.round(np.float32(points)*W/640).astype(np.int32)],255)
    m=m.astype(np.float32)/255
    return cv2.GaussianBlur(m,(0,0),soft) if soft else m
def paint(out,planes):
    for area,a in planes:
        if len(a)==1:d=np.full((H,W),a[0][2],np.float32)
        else:
            (x0,y0,d0),(x1,y1,d1)=a
            t=((xx-x0*W/640)*(x1-x0)+(yy-y0*W/640)*(y1-y0))/(((x1-x0)**2+(y1-y0)**2)*W/640)
            d=d0+(d1-d0)*t
        out=np.where(polygon(area)>.5,d,out)
    return np.clip(out,.1,1.6).astype(np.float32)
def matte(im,rgb,s,mp):
    if s.get('matte')=='hint':p=np.max([polygon(b) for b in s['body']],0)
    else:
        lit=(255*(rgb/255.)**.6).astype(np.uint8)
        if s.get('matte')=='selfie':p=mp.solutions.selfie_segmentation.SelfieSegmentation(model_selection=0).process(lit).segmentation_mask
        else:p=mp.solutions.pose.Pose(static_image_mode=True,enable_segmentation=True).process(lit).segmentation_mask
        p=(p>.5).astype(np.float32)
    # Drop islands, then let the colours settle a band around the outline.
    n,lab,stat,_=cv2.connectedComponentsWithStats(p.astype(np.uint8))
    for i in range(1,n):
        if stat[i,4]<2500:p[lab==i]=0
    for k in s.get('keep',[]):p=np.maximum(p,polygon(k))
    k=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(23,23))
    bit=p.astype(np.uint8)
    sure,wide=cv2.erode(bit,k,borderValue=1),cv2.dilate(bit,k)
    label=np.where(sure,1,np.where(wide,np.where(bit,3,2),0)).astype(np.uint8)
    lift=(255*(im/255.)**.55).astype(np.uint8)
    cv2.grabCut(lift,label,None,np.zeros((1,65)),np.zeros((1,65)),3,cv2.GC_INIT_WITH_MASK)
    cut=np.isin(label,(1,3)).astype(np.float32)
    # The colour model can lose a dark suit on a dark wall: stay near the detector.
    core=cv2.erode(bit,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)),borderValue=1)
    cut=np.maximum(cv2.medianBlur((cut*255).astype(np.uint8),7)/255.,core).astype(np.float32)
    n,lab,stat,_=cv2.connectedComponentsWithStats((cut>.5).astype(np.uint8))
    cut[(stat[:,4]<.04*(cut>.5).sum())[lab]]=0
    soft=cv2.ximgproc.guidedFilter(lift,cut,7,40.)
    return np.clip((soft-.18)/.7,0,1)
def face_relief(rgb,mp,landmarks=False):
    r=mp.solutions.face_mesh.FaceMesh(static_image_mode=True,refine_landmarks=True,min_detection_confidence=.3).process(rgb)
    pts=np.array([(l.x*W,l.y*H,-l.z) for l in r.multi_face_landmarks[0].landmark])
    if landmarks:return pts
    z=LinearNDInterpolator(pts[:468,:2],pts[:468,2])(xx[::4,::4],yy[::4,::4])
    ok=np.isfinite(z)
    edge=np.percentile(pts[:468,2],12)
    z=np.where(ok,z-edge,0).clip(0).astype(np.float32)
    inside=cv2.distanceTransform(ok.astype(np.uint8),cv2.DIST_L2,5)/34
    return cv2.GaussianBlur(cv2.resize(z*inside.clip(0,1),(W,H)),(0,0),5)
def share(x0,y0,x1,y1):return [round(float(v),5) for v in (x0/W,y0/H,(x1-x0)/W,(y1-y0)/H)]
def save(name,im,q):
    cv2.imwrite(str(web/(name+'.webp')),im,[cv2.IMWRITE_WEBP_QUALITY,q])
def layer(name):
    import mediapipe as mp
    s=SHOTS[name]
    im=cv2.imread(str(photos/(s['photo']+'.webp')))
    rgb=cv2.cvtColor(im,cv2.COLOR_BGR2RGB)
    a=matte(im,rgb,s,mp)
    solid=(a>.03).astype(np.uint8)
    hole=cv2.dilate(solid,np.ones((25,25),np.uint8))
    small=cv2.resize(im,(836,470),interpolation=cv2.INTER_AREA)
    filled=cv2.inpaint(small,(cv2.resize(hole,(836,470))>0).astype(np.uint8),4,cv2.INPAINT_TELEA)
    filled=cv2.resize(filled,(W,H),interpolation=cv2.INTER_CUBIC)
    m=cv2.GaussianBlur(hole.astype(np.float32),(0,0),2)[...,None]
    save(name+'-room',cv2.resize((im*(1-m)+filled*m).astype(np.uint8),(1280,720),interpolation=cv2.INTER_AREA),76)
    # Bleed the actor's own colour under the soft outline, so no background tint travels along.
    core=(a>.93).astype(np.uint8)
    dist,near=cv2.distanceTransformWithLabels(1-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    look=np.zeros((near.max()+1,3),np.uint8);look[near[core>0]]=im[core>0]
    actor=np.where(core[...,None]>0,im,cv2.addWeighted(cv2.blur(look[near],(5,5)),.65,im,.35,0))
    ys,xs=np.where(solid)
    x0,y0=max(0,xs.min()-2),max(0,ys.min()-2)
    x1,y1=min(W,xs.max()+3),min(H,ys.max()+3)
    save(name+'-actor',np.dstack([actor,(a*255).astype(np.uint8)])[y0:y1,x0:x1],84)
    depth=paint(np.full((H,W),s['far'],np.float32),s['planes'])
    # A shallower set and soft seams keep window frames straight between depth steps.
    depth=cv2.GaussianBlur(.4+.6*depth,(0,0),15)
    inner=cv2.distanceTransform(cv2.copyMakeBorder((a>.5).astype(np.uint8),1,1,1,1,cv2.BORDER_REPLICATE),cv2.DIST_L2,5)[1:-1,1:-1]
    radius=max(20,np.percentile(inner[inner>0],92))
    bulge=np.sqrt(1-(1-(inner/radius).clip(0,1))**2)
    body=cv2.GaussianBlur(paint(np.ones((H,W),np.float32),s.get('actor',[])),(0,0),14)+s['relief']*cv2.GaussianBlur(bulge.astype(np.float32),(0,0),12)
    info=dict(actor=share(x0,y0,x1,y1),robots=[])
    if 'face' in s:
        z=face_relief(rgb,mp);body+=s['face']*z/z.max()
    if name=='portrait':
        p=face_relief(rgb,mp,True)
        pick=lambda *i:[round(float(v),5) for v in p[list(i),:2].mean(0)/[W,H]]
        info['mouth']=[pick(61),pick(291)];info['cheek']=[pick(50),pick(280)]
    for i,r in enumerate(s.get('robots',[])):
        other=cv2.imread(str(photos/('robot-'+r+'.webp')))
        hx0,hy0,hx1,hy1=[round(v*W/640) for v in s['head']]
        hy1=min(H,hy1)
        diff=cv2.GaussianBlur(np.abs(im.astype(np.int16)-other).max(2).astype(np.float32),(0,0),4)
        change=(diff>17).astype(np.uint8)
        k=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
        unit=max(5,(hx1-hx0)//22|1)
        change=cv2.morphologyEx(cv2.morphologyEx(change,cv2.MORPH_CLOSE,k(unit*2+1)),cv2.MORPH_OPEN,k(unit))
        near=np.zeros((H,W),np.float32);e=max(3,unit//2)
        near[(hy0+e if hy0 else 0):hy1-e,hx0+e:hx1-e]=1
        mask=cv2.GaussianBlur(cv2.dilate(change,k(max(3,unit//2|1))).astype(np.float32)*near,(0,0),max(1.2,unit/5))
        patch=np.dstack([other,(mask*255).astype(np.uint8)])[hy0:hy1,hx0:hx1]
        save(f'{name}-robot{i}' ,patch,86)
        info['head']=share(hx0,hy0,hx1,hy1)
        info['robots'].append(i)
    relief.mkdir(exist_ok=True)
    np.savez_compressed(relief/(name+'.npz'),room=cv2.resize(depth,(1673//4,941//4),interpolation=cv2.INTER_AREA).astype(np.float16),
      actor=cv2.resize(body.astype(np.float32),(1673//4,941//4),interpolation=cv2.INTER_AREA).astype(np.float16),
      alpha=(cv2.resize(cv2.dilate(solid*255,np.ones((9,9),np.uint8)),(1673//4,941//4),interpolation=cv2.INTER_AREA)>40))
    if len(sys.argv)>1:
        def grey(v,lo,hi):return cv2.cvtColor((255*((v-lo)/(hi-lo)).clip(0,1)).astype(np.uint8),cv2.COLOR_GRAY2BGR)
        green=np.uint8([60,190,60])
        cut=(actor*a[...,None]+green*(1-a[...,None])).astype(np.uint8)
        room=cv2.resize(cv2.imread(str(web/(name+'-room.webp'))),(W,H))
        sheet=np.hstack([cv2.resize(v,(640,360),interpolation=cv2.INTER_AREA) for v in (cut,room,grey(depth,0,1.4),grey(body*a,.8,1.5))])
        cv2.imwrite(str(Path(sys.argv[1])/('layer-'+name+'.jpg')),sheet)
    return name,info
if __name__=='__main__':
    web.mkdir(exist_ok=True)
    with ProcessPoolExecutor(4) as pool:info=dict(pool.map(layer,SHOTS))
    (web/'scenes.json').write_text(json.dumps(info,separators=(',',':'))+'\n')
