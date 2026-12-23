"""Turn the key poses in artwork/frames into the layers of the three films.

python artwork/frame_layers.py [review folder] [shot ...]   (same packages as photo_layers.py)
One body for every look, without its own head, and one head per camera distance: the sitting
and the trading photograph exist as man and as machine in perfect register, so the same man
keeps the same face and hair through a whole film. Every pose learns where each part of it
goes in the poses before and after, first from the skeleton and then from the picture.
Polygons use the 640x360 frame of photo_layers.py."""
import json,sys,warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2,numpy as np
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base))
from photo_layers import W,H,polygon,paint,settle,share,box,flat,across,down,relief
frames=base/'frames'
warnings.simplefilter('ignore')
def moved(area,x):return [(a+x,b) for a,b in area]
CHAIR=[(128,152),(150,146),(182,150),(196,190),(204,208),(234,208),(236,236),(264,252),(266,280),(222,294),(262,314),(268,334),(258,350),(212,350),(206,362),(186,362),(180,340),(138,342),(128,325),(176,300),(180,285),(160,275),(146,240)]
# with: things that move or stay with the actor. joints: a hand the detector cannot see.
SHOTS={
 'walk':dict(count=25,far=.4,planes=[(box(200,0,292,268),flat(.5)),(box(290,0,424,262),flat(.5)),(box(420,0,640,268),flat(.47)),(box(0,262,640,360),down(262,.5,350,1)),
   ([(0,0),(202,0),(202,280),(0,308)],across(0,.86,202,.56)),(box(374,120,420,262),flat(.56)),(box(313,184,428,270),flat(.64)),(box(405,232,506,281),flat(.7))]),
 'approach':dict(file='approach',far=.4,planes=[(box(82,0,292,236),flat(.44)),(box(290,0,640,190),flat(.42)),(box(0,226,640,360),down(226,.46,345,1)),
   ([(0,0),(88,0),(88,238),(0,262)],across(0,.76,88,.5)),(box(196,134,280,200),flat(.54)),(box(230,177,292,226),flat(.58)),([(288,166),(640,188),(640,340),(500,335),(288,304)],across(288,.8,640,.96)),
   (box(396,100,634,196),flat(.8)),(box(340,94,400,182),flat(.8)),([(294,164),(346,166),(384,220),(442,226),(444,356),(308,356)],flat(.95))]),
 'pull':dict(file='pull-chair',far=.4,**{'with':[
   [(243,306),(270,300),(270,250),(290,240),(380,246),(392,270),(402,318),(440,308),(474,316),(472,336),(450,346),(450,380),(240,380)],
   [(222,300),(240,296),(234,250),(238,226),(260,217),(335,226),(348,250),(362,318),(400,304),(432,312),(428,332),(405,342),(405,380),(222,380)],
   [(206,222),(225,214),(270,220),(284,238),(300,270),(320,270),(320,296),(350,294),(388,302),(386,322),(365,330),(400,345),(400,380),(214,380),(212,300)],
   [(190,222),(200,210),(235,214),(254,232),(268,264),(308,264),(310,288),(340,290),(368,296),(366,318),(345,326),(386,338),(388,380),(206,380),(200,300)],
   [(170,214),(180,203),(215,206),(232,226),(244,258),(286,258),(288,284),(334,286),(336,310),(312,316),(354,326),(358,350),(300,362),(190,362),(180,290)],
   [(176,212),(186,201),(220,204),(238,224),(250,258),(292,258),(294,282),(340,284),(342,308),(318,314),(360,324),(364,350),(306,362),(198,362),(186,290)]]},
   planes=[(box(88,0,292,275),flat(.44)),(box(290,0,640,215),flat(.42)),(box(0,268,640,360),down(268,.52,360,.96)),([(0,0),(110,0),(110,292),(0,320)],across(0,.78,110,.52)),
   ([(248,206),(640,206),(640,360),(470,360),(248,300)],down(206,.74,330,1)),(box(364,104,632,212),flat(.76)),(box(303,106,366,206),flat(.76))]),
 'around':dict(file='around-chair',far=.38,drop={2:box(216,62,250,84)+box(243,258,263,294)[::-1],3:box(238,326,266,348)},planes=[(box(120,0,332,112),flat(.42)),(box(325,0,640,145),flat(.4)),(box(0,104,640,360),down(104,.44,340,1)),
   ([(0,0),(126,0),(126,168),(0,284)],across(0,.86,126,.56)),(box(214,62,296,130),flat(.48)),(box(194,114,262,156),flat(.53)),([(378,156),(490,148),(640,233),(640,360),(482,360),(385,274)],across(378,.74,640,1.08)),
   ([(470,88),(636,128),(636,242),(470,190)],across(470,.74,640,.95)),(box(410,88,466,172),flat(.74)),([(138,162),(180,162),(200,210),(236,210),(262,262),(262,358),(140,358)],flat(.94))]),
 'turn':dict(file='turn',far=.38,planes=[(box(130,0,640,125),flat(.41)),(box(0,112,640,360),down(112,.44,340,1)),([(0,0),(136,0),(136,184),(0,304)],across(0,.86,136,.56)),
   (box(212,24,296,92),flat(.48)),(box(194,76,262,130),flat(.53)),([(378,132),(500,126),(640,212),(640,360),(502,360),(385,284)],across(378,.76,640,1.08)),
   ([(490,50),(640,88),(640,236),(490,172)],across(490,.76,640,.95)),(box(424,54,502,152),flat(.76)),([(80,140),(128,140),(150,196),(240,250),(240,358),(84,358)],flat(.97))]),
 'seat':dict(file='sit',far=.4,**{'with':[CHAIR]*4+[moved(CHAIR,4),moved(CHAIR,19)]},drop={0:box(335,72,354,134)},joints={13:(300,160),15:(331,187),17:(362,197),19:(367,194)},keep=[(316,176),(345,180),(374,190),(374,206),(350,208),(320,196)],
   planes=[(box(116,0,312,230),flat(.44)),(box(308,0,640,186),flat(.42)),(box(0,226,640,360),down(226,.5,350,1)),([(0,0),(118,0),(118,248),(0,284)],across(0,.82,118,.56)),
   ([(338,186),(450,178),(640,212),(640,360),(390,360),(390,250)],across(338,.86,640,1.04)),([(450,94),(612,64),(612,208),(450,166)],across(450,.74,612,.94)),(box(374,88,434,196),flat(.82))]),
 'desk':dict(file='workstation',far=.34,tight=True,**{'with':[[(266,166),(300,205),(345,236),(388,235),(426,246),(432,262),(402,272),(345,276),(300,287),(268,272)]]*6},
   drop={0:[(433,250),(480,250),(480,325),(380,325),(380,308),(425,303)],4:[(432,245),(480,245),(480,318),(440,318),(395,300),(400,283)]},
   planes=[(box(120,0,640,230),flat(.38)),([(0,0),(132,0),(132,330),(0,330)],across(0,.72,132,.52)),([(226,238),(640,222),(640,360),(170,360)],down(222,.72,340,1.1)),
   (box(378,78,482,238),flat(.72)),([(494,94),(640,-6),(640,330),(494,246)],across(494,.68,640,1.1)),(box(0,172,78,360),flat(.9))]),
}
film=base/'film'
K=W/640
Y,X=np.mgrid[0:H,0:W].astype(np.float32)
# cut: head, neck and shirt collar. metal: plates of the half machine. marks: ear, nose tip, chin.
HEADS={
 'profile':dict(human='06-sitting-down',auto='robot-03c-full-auto-sitting',actor='sit',marks=[(307.7,61.5),(344.8,77.9),(331.8,96.3)],
  cut=[(270,55),(272,40),(280,12),(320,6),(358,18),(362,60),(356,90),(338,104),(314,100),(303,108),(296,104),(291,86),(288,73),(281,70.5),(276,66)],
  metal=[(313,64),(319,52),(331,43),(356,36),(362,64),(357,79.5),(341,79.5),(335,79),(332,84),(330,92),(322,89),(312,80),(309,70)]),
 'close':dict(human='11-active-trading',auto='robot-04-full-auto-trading',actor='trade',marks=[(211.7,85.4),(291,117.3),(264.6,153)],
  cut=[(160,60),(172,10),(210,-10),(290,-10),(310,40),(308,110),(300,160),(262,166),(232,170),(206,164),(186,152),(172,128),(163,106)],
  metal=[(212,74),(219,56),(238,46),(280,44),(312,48),(312,122),(288,120),(262,119),(252,121),(247,133),(238,136),(224,122),(212,106),(209,90)])}
# Ear, nose tip and chin of each key pose, read from enlarged heads: centre, half size, three points of a 300 px tile.
def tile(c,s,*pts):return [((c[0]-s+x*s/150)*K,(c[1]-s+y*s/150)*K) for x,y in pts]
MARKS={
 'approach':[tile((163,35),42,(148,160),(245,200),(213,250)),tile((168,34),42,(135,170),(232,210),(203,249)),tile((168,35),42,(133,155),(233,198),(200,238)),
  tile((188,32),42,(117,168),(215,208),(185,250)),tile((188,32),42,(118,165),(218,203),(185,245)),tile((185,32),42,(138,165),(235,208),(200,248))],
 'pull':[tile((217,45),50,(118,165),(215,225),(178,272)),tile((214,45),50,(118,163),(220,220),(170,270)),tile((203,45),50,(115,165),(208,222),(170,265)),
  tile((182,42),50,(118,163),(212,220),(170,262)),tile((155,42),50,(133,153),(225,205),(185,253)),tile((190,42),50,(128,166),(220,220),(175,268))],
 'turn':[tile((335,38),50,(118,145),(225,182),(190,225)),tile((318,38),50,(117,145),(230,185),(195,230)),tile((345,42),50,(108,158),(212,205),(170,240)),tile((345,42),50,(130,180),(245,225),(205,265))],
 'seat':[tile((348,35),50,(122,175),(238,212),(205,260)),tile((348,68),50,(120,190),(237,215),(200,270)),tile((347,72),50,(128,197),(240,227),(205,278)),
  tile((348,95),50,(122,188),(235,218),(200,270)),tile((338,85),50,(125,178),(237,215),(200,265)),tile((250,65),50,(120,183),(238,192),(215,250))],
 'desk':[tile((245,75),78,(90,172),(265,223),(205,297)),tile((255,75),78,(85,190),(253,260),(195,330)),tile((245,75),78,(100,168),(272,218),(225,292)),
  tile((245,75),78,(93,175),(268,223),(220,297)),tile((245,80),78,(100,170),(282,228),(230,297)),tile((285,85),78,(98,180),(278,233),(225,300))]}
# Where the collar meets the nape and the throat, in the same tiles.
COLLARS={
 'approach':[tile((163,35),42,(72,208),(215,262)),tile((168,34),42,(70,208),(205,258)),tile((168,35),42,(70,205),(200,255)),tile((188,32),42,(57,208),(190,262)),tile((188,32),42,(55,207),(185,255)),tile((185,32),42,(75,207),(200,255))],
 'pull':[tile((217,45),50,(38,203),(185,278)),tile((214,45),50,(45,205),(175,278)),tile((203,45),50,(40,208),(175,272)),tile((182,42),50,(45,190),(170,268)),tile((155,42),50,(62,190),(185,258)),tile((190,42),50,(45,200),(175,272))],
 'turn':[tile((335,38),50,(80,170),(165,240)),tile((318,38),50,(85,175),(165,245)),tile((345,42),50,(55,185),(140,260)),tile((345,42),50,(90,195),(150,270))],
 'seat':[tile((348,35),50,(60,200),(130,285)),tile((348,68),50,(55,215),(130,290)),tile((347,72),50,(60,215),(135,295)),tile((348,95),50,(60,210),(140,290)),tile((338,85),50,(60,205),(135,280)),tile((250,65),50,(70,230),(180,275))],
 'desk':[[(x*K,y*K) for x,y in q] for q in(((168,115),(235,170)),((166,118),(235,178)),((170,113),(240,170)),((170,115),(237,170)),((172,115),(240,175)),((210,115),(280,180)))]}
# Poses that face away from the walk or hide a hand are left out of the film.
KEEP={'turn':[2,3,4,5]}
# Above this line the hidden room is continued from its surroundings; below it, floor is enough.
PAINT={'approach':125,'pull':150,'turn':110,'seat':150,'desk':150}
w,h=836,470                 # motion is solved at half size
yy,xx=np.mgrid[0:h,0:w].astype(np.float32)
disk=lambda n:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(n,n))
def ramp(v,a,b):
    t=np.clip((v-a)/(b-a),0,1);return t*t*(3-2*t)
def bones(p,legs):
    """Joints of one pose as (start, end, thickness) segments."""
    m=lambda *a:p[list(a)].mean(0)
    neck,hip,head=m(11,12),m(23,24),m(7,8)
    out=[(neck,hip,.5),(neck+(head-neck)*.35,head+(head-neck)*.45,.42),(head,p[0],.3),(p[11],p[23],.3),(p[12],p[24],.3)]
    for a,b,c in((11,13,15),(12,14,16)):out+=[(p[a],p[b],.17),(p[b],p[c],.15),(p[c],m(c+2,c+4),.13)]
    if legs:
        for a,b,c in((23,25,27),(24,26,28)):out+=[(p[a],p[b],.22),(p[b],p[c],.17),(p[c+2],p[c+4],.14)]
    return out
def skin(A,B,scale):
    """Carry every pixel with the bones near it."""
    F=np.zeros((h,w,2),np.float32);T=np.zeros((h,w),np.float32)
    for (a0,a1,t),(b0,b1,_) in zip(A,B):
        u,v=a1-a0,b1-b0;L,M=max(np.hypot(*u),4),max(np.hypot(*v),4);u=u/L;v=v/M
        dx,dy=xx-a0[0],yy-a0[1];s=dx*u[0]+dy*u[1];o=dy*u[0]-dx*u[1]
        near=np.hypot(s-np.clip(s,0,L),o)/(t*scale)
        k=np.where(s<0,s,np.where(s>L,M+s-L,s*M/L));q=1/(near*near+.02)**2.2
        F[...,0]+=q*(b0[0]+k*v[0]-o*v[1]-xx);F[...,1]+=q*(b0[1]+k*v[1]+o*v[0]-yy);T+=q
    return F/T[...,None]
def lit(im,a):
    return np.clip(255*(im/255)**.5*a[...,None]+np.float32([200,120,160])*(1-a[...,None]),0,255).astype(np.uint8)
def refine(A,a,B,b,F):
    """Let the picture correct the skeleton, coarse to fine."""
    P=cv2.cvtColor(lit(A,a),cv2.COLOR_BGR2GRAY)
    for finest,soft in((3,14),(2,8),(1,5)):
        R=cv2.remap(lit(B,b).astype(np.float32)-160,xx+F[...,0],yy+F[...,1],cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT)
        flow=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
        flow.setFinestScale(finest);flow.setPatchSize(12);flow.setPatchStride(4);flow.setVariationalRefinementIterations(8);flow.setVariationalRefinementAlpha(30.)
        f=flow.calc(P,cv2.cvtColor(np.clip(R+160,0,255).astype(np.uint8),cv2.COLOR_BGR2GRAY),None)
        m=(cv2.dilate(a,np.ones((5,5)))>.3).astype(np.float32)
        f=cv2.GaussianBlur(f*m[...,None],(0,0),soft)/(cv2.GaussianBlur(m,(0,0),soft)[...,None]+1e-3)
        F=F+f*np.minimum(1,26/(np.hypot(f[...,0],f[...,1])[...,None]+1e-3))
    return F
def bleed(im,a):
    """Pull the figure's own colour under its soft outline."""
    core=(a>.93).astype(np.uint8)
    _,near=cv2.distanceTransformWithLabels(1-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    look=np.zeros((near.max()+1,3),np.uint8);look[near[core>0]]=im[core>0]
    return np.where(core[...,None]>0,im,cv2.addWeighted(cv2.blur(look[near],(5,5)),.65,im,.35,0))
def write(name,rgb,a=None,q=92):
    film.mkdir(exist_ok=True)
    cv2.imwrite(str(film/(name+'.webp')),rgb if a is None else np.dstack([rgb,(a*255).round().astype(np.uint8)]),[cv2.IMWRITE_WEBP_QUALITY,q])
def heads():
    out={}
    for view,s in HEADS.items():
        man,machine=(cv2.imread(str(base/'photos'/(s[k]+'.webp'))) for k in('human','auto'))
        cut=polygon(s['cut']);solid=cv2.imread(str(film/(view+'-matte.png')),0)
        a=settle(man,(solid>127).astype(np.float32))*cv2.GaussianBlur(cut,(0,0),2)
        soft=polygon(s['metal'],2.2);groove=np.exp(-((soft-.5)/.16)**2)*.55
        half=(man*(1-soft[...,None])+machine*soft[...,None])*(1-groove[...,None])
        ys,xs=np.where(a>.02);x0,y0,x1,y1=max(0,xs.min()-4),max(0,ys.min()-4),min(W,xs.max()+5),min(H,ys.max()+5)
        for look,im in(('human',man),('semi',half),('auto',machine)):
            write(f'head-{view}-{look}',bleed(im.clip(0,255).astype(np.uint8),a)[y0:y1,x0:x1],a[y0:y1,x0:x1],95)
        out[view]=share(x0,y0,x1,y1)
    return out
def fit(src,dst):
    """Similarity (as a complex factor and offset) that lays the head's marks on the pose."""
    a=np.array([complex(*p) for p in src]);b=np.array([complex(*p) for p in dst]);ca,cb=a.mean(),b.mean()
    q=(np.conj(a-ca)*(b-cb)).sum()/(abs(a-ca)**2).sum();return q,cb-q*ca
def bare(im,a,marks,collar,back):
    """The body without its own head: everything above the collar line and the skin below it."""
    e,n,c=map(np.array,marks);r=np.hypot(*(n-e));f=im.astype(np.float32);nape,throat=map(np.array,collar)
    tone=cv2.GaussianBlur(np.maximum(f[...,2]-f[...,0],f.max(2)-70),(0,0),1.5)
    d=throat-nape;d=d/np.hypot(*d);mid=nape*.3+throat*.7
    # Up along the collar's own slope behind the neck, level in front of the throat.
    over=np.where(X<throat[0],(X-nape[0])*d[1]-(Y-nape[1])*d[0],throat[1]-Y)
    above=ramp(over,-1.5,2.5)*(1-ramp(np.hypot(X-e[0]-.1*r,Y-e[1]+.15*r)/r,1.75,1.95))
    skin=(tone>13)&(np.hypot(X-mid[0],Y-mid[1])<.45*np.hypot(*(throat-nape)))&(not back)
    left=a*(1-np.maximum(above,cv2.GaussianBlur(cv2.dilate(skin.astype(np.uint8),disk(5)).astype(np.float32),(0,0),1.4)))
    count,lab,stat,_=cv2.connectedComponentsWithStats((left>.3).astype(np.uint8))
    for i in range(1,count):
        if stat[i,4]<1500:left[cv2.dilate((lab==i).astype(np.uint8),np.ones((7,7)))>0]=0
    # A sliver of the old neck can stay along the collar: give it the colour of the cloth.
    way=np.clip(((X-nape[0])*d[0]+(Y-nape[1])*d[1]),-.25*r,np.hypot(*(throat-nape)));off=np.hypot(X-nape[0]-way*d[0],Y-nape[1]-way*d[1])/r
    cloth=np.median(im[(np.hypot(X-nape[0],Y-nape[1]-.45*r)<.3*r)&(left>.9)],axis=0)
    m=cv2.GaussianBlur(cv2.dilate(((tone>12)&(off<.2)).astype(np.uint8),disk(5)).astype(np.float32),(0,0),1.6)[...,None]
    return left,(f*(1-m)+cloth*(.55+.3*np.minimum(f.max(2)/110,1.3))[...,None]*m).astype(np.uint8)
def relief_of(s):
    return cv2.resize(cv2.GaussianBlur(.4+.6*paint(np.full((H,W),s['far'],np.float32),s['planes']),(0,0),15),(418,235),interpolation=cv2.INTER_AREA).astype(np.float16)
def layer(name):
    import mediapipe as mp
    s=SHOTS[name];walk=name=='walk';n=s.get('count',6)
    detect=mp.solutions.pose.Pose(static_image_mode=True,enable_segmentation=not walk,min_detection_confidence=.2)
    def body(im):
        r=detect.process((255*(cv2.cvtColor(im,cv2.COLOR_BGR2RGB)/255.)**.6).astype(np.uint8))
        q=r.pose_landmarks.landmark;mask=np.zeros((H,W),np.float32) if walk else cv2.resize(r.segmentation_mask,(W,H))
        return np.mean([l.visibility for l in q]),np.array([(l.x*im.shape[1],l.y*im.shape[0]) for l in q]),mask
    shift=np.zeros(n);offset=json.loads((frames/'walk.json').read_text()) if walk else None
    im,al,joints=[],[],[];keep=KEEP.get(name,list(range(n)))
    if walk:
        plate=cv2.imread(str(frames/'walk-room.webp'));marks=[];collars=[]
        first=cv2.imread(str(frames/'auto/walk_0013.webp'),-1)[40:175,270:440];solid=cv2.merge([(first[...,3]>250).astype(np.uint8)*255]*3)
        for i in range(n):
            shift[i]=offset[i][0]-500;p=cv2.imread(str(frames/'auto'/f'walk_{i+1:04d}.webp'),-1);a=p[...,3:]/255.
            joints.append(body((p[...,:3]*a+130*(1-a)).astype(np.uint8))[1]+[500,132])
            at=cv2.minMaxLoc(cv2.matchTemplate(p[:240,:,:3],first[...,:3],cv2.TM_SQDIFF,mask=solid))[2]
            on=lambda *q:[(x+at[0]-270+500,y+at[1]-40+132) for x,y in q]
            marks.append(on((362.7,112.8),(429,126),(414,158)));collars.append(on((350,147.5),(391,169)))
            full=np.zeros((H,W,4),np.uint8);full[132:892,500:1220]=p;rgb=full[...,:3].astype(np.float32)
            # The sprites were lit brighter than the office shots: bring the suit down, leave the skin.
            rgb*=(.62+.38*ramp(np.maximum(rgb[...,2]-rgb[...,0],rgb.max(2)-75),14,46))[...,None]
            im.append(rgb.astype(np.uint8));al.append(full[...,3].astype(np.float32)/255)
    else:
        both={k:[cv2.resize(cv2.imread(str(frames/k/f"{s['file']}_{i+1:04d}.webp")),(W,H),interpolation=cv2.INTER_CUBIC) for i in range(n)] for k in('auto','semi')}
        person=[]
        for i in range(n):
            found=[body(both[k][i]) for k in both];joints.append(max(found,key=lambda f:f[0])[1])
            for j,at in s.get('joints',{}).items():joints[-1][j]=np.array(at)*K
            m=np.stack([f[2] for f in found]);person.append(m.min(0)>.6 if s.get('tight') else m.max(0)>.4)
        extra=[polygon(e)>.5 for e in s['with']] if 'with' in s else [np.zeros((H,W),bool)]*n
        im=both['auto'];stack=np.stack(both['auto']+both['semi']).astype(np.float32)
        def room(hidden,final=False):
            """What was visible in any of the twelve pictures; the rest is painted in."""
            g=stack.copy();seen=(~hidden).sum(0);g[hidden]=1e4;g.sort(0)
            p=np.take_along_axis(g,np.repeat((np.maximum(seen-1,0)//2)[None,...,None],3,3),0)[0];hole=seen==0;p[hole]=0
            small=cv2.resize(p.astype(np.uint8),(w,h),interpolation=cv2.INTER_AREA);lost=cv2.dilate(cv2.resize(hole.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST),np.ones((5,5)))
            if final and lost.any():
                lab=cv2.cvtColor(small,cv2.COLOR_BGR2Lab);cv2.setRNGSeed(4);high=lost.copy();high[PAINT.get(name,360)*h//360:]=0;cv2.xphoto.inpaint(lab,255-lost*255,lab2:=lab.copy(),cv2.xphoto.INPAINT_SHIFTMAP);small=np.where(high[...,None]>0,cv2.cvtColor(lab2,cv2.COLOR_Lab2BGR),small);small=cv2.inpaint(small,lost-high,3,cv2.INPAINT_TELEA)
                if name=='desk':small=cv2.inpaint(small,cv2.resize(polygon(box(192,-5,264,120)).astype(np.uint8),(w,h)),3,cv2.INPAINT_TELEA)   # a stray leaf
            else:small=cv2.inpaint(small,lost,3,cv2.INPAINT_TELEA)
            f=cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8),np.ones((7,7))).astype(np.float32),(0,0),2)[...,None]
            return (p*(1-f)+cv2.resize(small,(W,H),interpolation=cv2.INTER_CUBIC)*f).astype(np.uint8),cv2.dilate(hole.astype(np.uint8),np.ones((9,9)))>0
        wide=disk(13 if s.get('tight') else 41);plate,hole=room(np.stack([cv2.dilate((p|e).astype(np.uint8),wide)>0 for p,e in zip(person,extra)]*2))
        def cutout(im,i):
            p,e=person[i],extra[i];d=cv2.GaussianBlur(np.abs(im.astype(np.float32)-plate).max(2),(0,0),1.6)
            near=cv2.dilate((p|e).astype(np.uint8),disk(33 if e.any() else 17))>0
            changed=cv2.morphologyEx(((d>16)&near&~hole).astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5)))>0
            calm=(d<(9 if s.get('tight') else 7))&~hole
            if not s.get('tight'):calm&=cv2.erode(p.astype(np.uint8),np.ones((21,21)))==0
            m=((p&~calm)|changed|(e&(hole|(d>10)))).astype(np.float32)
            if i in s.get('drop',{}):m[polygon(s['drop'][i])>.5]=0
            if e.any():        # close pinholes in the chair
                _,lab,stat,_=cv2.connectedComponentsWithStats((m<.5).astype(np.uint8));m[(stat[:,4]<2500)[lab]]=1
            return settle(im,m,[s['keep']] if 'keep' in s else [])
        al=[cutout(q,i) for i,q in enumerate(im)]
        # Second look at the room, hidden only by the exact outlines: far less has to be painted.
        plate,hole=room(np.stack([cv2.dilate((np.maximum(a,cutout(q,i))>.02).astype(np.uint8),disk(9))>0 for i,(a,q) in enumerate(zip(al,both['semi']))]*2),True)
        if name not in MARKS:          # only its room is used; the walker crosses it
            write(name+'-room',plate,q=93);np.savez_compressed(relief/(name+'.npz'),room=relief_of(s));return name,None
        im,al,joints=([v[i] for i in keep] for v in(im,al,joints));marks,collars=MARKS[name],COLLARS[name];n=len(keep)
    view='close' if name=='desk' else 'profile';data={};steps=[];track=[];poses=[]
    shade=[]
    for i,p in enumerate(joints):
        if walk:shade.append(footprint(p,al[i]));continue
        low=p[[27,28],1].mean()-.35*(p[[27,28],1].mean()-p[[23,24],1].mean())
        q=np.clip(1-(im[i].max(2).astype(np.float32)+6)/(plate.max(2).astype(np.float32)+6),0,.75)*(Y>low)*(~hole)*(cv2.dilate((al[i]>.5).astype(np.uint8),disk(61))>0)
        shade.append(q*0 if name in('desk','pull') else cv2.GaussianBlur(cv2.morphologyEx(q,cv2.MORPH_OPEN,disk(9)),(0,0),5))
    al,im=zip(*[bare(q,a,m,c,name in('approach','pull')) for q,a,m,c in zip(im,al,marks,collars)])
    tiny=[(cv2.resize(q,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32),cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA)) for q,a in zip(im,al)]
    def go(i,j):
        A,B=bones(joints[i]*w/W,name!='desk'),bones(joints[j]*w/W,name!='desk');scale=max(np.hypot(*(A[0][1]-A[0][0])),90 if name=='desk' else 60)
        return refine(*tiny[i],*tiny[j],skin(A,B,scale))
    for i in range(n):
        for key,j in(('next',i+1),('prev',i-1)):
            if not 0<=j<n:continue
            F=go(i,j);dx=shift[j]-shift[i]
            if key=='next':steps.append(dx if walk else float(np.percentile(np.hypot(*F[tiny[i][1]>.5].T),80)))
            data[f'{key}{i}']=cv2.resize(np.dstack([(F[...,0]*2+dx)/W,F[...,1]*2/H]),(418,235),interpolation=cv2.INTER_AREA)
        a=al[i];A=1-(1-a)*(1-shade[i]);rgb=(bleed(im[i],a)*(a/np.maximum(A,1e-3))[...,None]).clip(0,255).astype(np.uint8)
        solid=(A>.03).astype(np.uint8);ys,xs=np.where(solid);x0,y0,x1,y1=max(0,xs.min()-3),max(0,ys.min()-3),min(W,xs.max()+4),min(H,ys.max()+4)
        write(f'{name}-{i}',rgb[y0:y1,x0:x1],A[y0:y1,x0:x1])
        q,o=fit([(x*K,y*K) for x,y in HEADS[view]['marks']],marks[i])
        poses.append(dict(rect=share(x0,y0,x1,y1),shift=round(shift[i]/W,5),head=[round(q.real,5),round(q.imag,5),round((o.real+shift[i])/W,5),round(o.imag/W,5)]))
        inner=cv2.distanceTransform(cv2.copyMakeBorder((a>.5).astype(np.uint8),1,1,1,1,cv2.BORDER_REPLICATE),cv2.DIST_L2,5)[1:-1,1:-1]
        r=max(20,np.percentile(inner[inner>0],92));bulge=cv2.GaussianBlur(np.sqrt(1-(1-(inner/r).clip(0,1))**2).astype(np.float32),(0,0),12)
        depth=cv2.resize(1+(.12 if name=='desk' else .07)*bulge,(418,235),interpolation=cv2.INTER_AREA)
        mask=cv2.resize(cv2.dilate(solid*255,np.ones((9,9),np.uint8)),(418,235),interpolation=cv2.INTER_AREA)>40
        # Keep only what the meshes read: a coarse grid, in 1/16384 of the picture.
        near=cv2.dilate(mask.astype(np.uint8),np.ones((13,13)))>0;data[f'mask{i}']=mask
        for key in('next','prev'):
            if f'{key}{i}' in data:data[f'{key}{i}']=np.round(data[f'{key}{i}']*near[...,None]*16384)[::3,::3].astype(np.int16)
        data[f'depth{i}']=np.round(depth*near*1024)[::3,::3].astype(np.int16)
        track.append(round(float((np.mean([m[0] for m in marks[i]])*.5+joints[i][[11,12],0].mean()*.5+shift[i])/W),4))
    steps=np.array(steps,float)
    if not walk:steps=np.maximum(steps,.45*steps.mean())
    write(name+'-room',plate,q=93)
    data['room']=relief_of(s)
    np.savez_compressed(relief/(name+'.npz'),**data)
    if review:
        tiles=[cv2.resize((q*a[...,None]+np.float32([70,120,60])*(1-a[...,None])).astype(np.uint8),(480,270),interpolation=cv2.INTER_AREA) for q,a in list(zip(im,al))[:8]]+[cv2.resize(plate,(480,270),interpolation=cv2.INTER_AREA)]
        cv2.imwrite(str(Path(review)/f'layers-{name}.jpg'),np.vstack([np.hstack((tiles+[tiles[-1]*0]*8)[j:j+4]) for j in range(0,len(tiles),4)]))
    return name,dict(view=view,poses=poses,track=track,cycle=743/W if walk else 0,at=[round(float(v),4) for v in np.concatenate([[0],np.cumsum(steps)])/steps.sum()])
def footprint(p,a):
    """Soft contact shadow under the shoes; the walk sprites come without one."""
    s=np.zeros((H,W),np.float32)
    for heel,toe in((29,31),(30,32)):
        x,y=(p[heel]+p[toe])/2;lift=max(0,max(p[[29,30,31,32],1])-max(p[heel][1],p[toe][1]))
        cv2.ellipse(s,(int(x),int(min(H-1,max(p[[29,30,31,32],1])+8))),(int(64+lift*.3),int(9+lift*.1)),0,0,360,float(.8/(1+lift/22)),-1)
    return cv2.GaussianBlur(s,(0,0),11)
review=sys.argv[1] if len(sys.argv)>1 else None
if __name__=='__main__':
    file=film/'layout.json';names=sys.argv[2:] or list(SHOTS)
    known=json.loads(file.read_text()) if file.exists() else {}
    known['heads']=heads();known['ears']={v:[round(s['marks'][0][0]*K/W,5),round(s['marks'][0][1]*K/H,5)] for v,s in HEADS.items()}
    with ProcessPoolExecutor(6) as pool:known.update(pool.map(layer,names))
    known={k:v for k,v in known.items() if v}
    file.write_text(json.dumps(known,separators=(',',':'))+'\n')
