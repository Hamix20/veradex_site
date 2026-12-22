"""Turn the auto/semi key poses in artwork/frames into rooms, pose atlases and motion fields.

python artwork/frame_layers.py [review folder] [shot ...]   (same packages as photo_layers.py)
Both looks share one body. Every pose learns where each part of it goes in the pose before
and after, first from the skeleton and then from the picture, so Blender can move between them.
Polygons use the 640x360 frame of photo_layers.py."""
import json,sys,warnings
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import cv2,numpy as np
base=Path(__file__).resolve().parent
sys.path.insert(0,str(base))
from photo_layers import W,H,polygon,paint,settle,share,save,box,flat,across,down,web,relief
frames=base/'frames'
warnings.simplefilter('ignore')
def moved(area,x):return [(a+x,b) for a,b in area]
CHAIR=[(128,152),(150,146),(182,150),(196,190),(204,208),(234,208),(236,236),(264,252),(266,280),(222,294),(262,314),(268,334),(258,350),(212,350),(206,362),(186,362),(180,340),(138,342),(128,325),(176,300),(180,285),(160,275),(146,240)]
# with: things that move or stay with the actor. joints: a hand the detector cannot see. fix: poses whose semi face lost its metal.
SHOTS={
 'walk':dict(count=12,far=.4,planes=[(box(200,0,292,268),flat(.5)),(box(290,0,424,262),flat(.5)),(box(420,0,640,268),flat(.47)),(box(0,262,640,360),down(262,.5,350,1)),
   ([(0,0),(202,0),(202,280),(0,308)],across(0,.86,202,.56)),(box(374,120,420,262),flat(.56)),(box(313,184,428,270),flat(.64)),(box(405,232,506,281),flat(.7))]),
 'approach':dict(file='approach',far=.4,fix=range(6),planes=[(box(82,0,292,236),flat(.44)),(box(290,0,640,190),flat(.42)),(box(0,226,640,360),down(226,.46,345,1)),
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
 'around':dict(file='around-chair',far=.38,fix=[0],drop={2:box(216,62,250,84)+box(243,258,263,294)[::-1],3:box(238,326,266,348)},planes=[(box(120,0,332,112),flat(.42)),(box(325,0,640,145),flat(.4)),(box(0,104,640,360),down(104,.44,340,1)),
   ([(0,0),(126,0),(126,168),(0,284)],across(0,.86,126,.56)),(box(214,62,296,130),flat(.48)),(box(194,114,262,156),flat(.53)),([(378,156),(490,148),(640,233),(640,360),(482,360),(385,274)],across(378,.74,640,1.08)),
   ([(470,88),(636,128),(636,242),(470,190)],across(470,.74,640,.95)),(box(410,88,466,172),flat(.74)),([(138,162),(180,162),(200,210),(236,210),(262,262),(262,358),(140,358)],flat(.94))]),
 'turn':dict(file='turn',far=.38,fix=range(2,6),planes=[(box(130,0,640,125),flat(.41)),(box(0,112,640,360),down(112,.44,340,1)),([(0,0),(136,0),(136,184),(0,304)],across(0,.86,136,.56)),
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
    """Pull the actor's own colour under the soft outline."""
    core=(a>.93).astype(np.uint8)
    _,near=cv2.distanceTransformWithLabels(1-core,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL)
    look=np.zeros((near.max()+1,3),np.uint8);look[near[core>0]]=im[core>0]
    return np.where(core[...,None]>0,im,cv2.addWeighted(cv2.blur(look[near],(5,5)),.65,im,.35,0))
def layer(name):
    import mediapipe as mp
    s=SHOTS[name];walk=name=='walk';n=s.get('count',6)
    detect=mp.solutions.pose.Pose(static_image_mode=True,enable_segmentation=not walk,min_detection_confidence=.2)
    def body(im):
        r=detect.process((255*(cv2.cvtColor(im,cv2.COLOR_BGR2RGB)/255.)**.6).astype(np.uint8))
        q=r.pose_landmarks.landmark;mask=np.zeros((H,W),np.float32) if walk else cv2.resize(r.segmentation_mask,(W,H))
        return np.mean([l.visibility for l in q]),np.array([(l.x*im.shape[1],l.y*im.shape[0]) for l in q]),mask
    shift=np.zeros(n);offset=json.loads((frames/'walk.json').read_text()) if walk else None
    look={'auto':[],'semi':[]};alpha={'auto':[],'semi':[]};joints=[];person=[];hole=np.zeros((H,W),bool)
    if walk:
        plate=cv2.imread(str(frames/'walk-room.webp'))
        for i in range(n):
            shift[i]=offset[2*i][0]-500;found=[]
            for k in look:
                im=cv2.imread(str(frames/k/f'walk_{2*i+1:04d}.webp'),-1);a=im[...,3:]/255.
                found.append(body((im[...,:3]*a+130*(1-a)).astype(np.uint8)))
                full=np.zeros((H,W,4),np.uint8);full[132:892,500:1220]=im
                # The sprites were lit brighter than the office shots: bring the suit down, leave skin and metal.
                rgb=full[...,:3].astype(np.float32);dim=.7+.3*ramp(np.maximum(rgb[...,2]-rgb[...,0],rgb.max(2)-75),14,46)
                look[k].append((rgb*dim[...,None]).astype(np.uint8));alpha[k].append(full[...,3].astype(np.float32)/255)
            joints.append(max(found,key=lambda f:f[0])[1]+[500,132])
    else:
        for i in range(n):
            found=[]
            for k in look:
                look[k].append(cv2.resize(cv2.imread(str(frames/k/f"{s['file']}_{i+1:04d}.webp")),(W,H),interpolation=cv2.INTER_CUBIC));found.append(body(look[k][-1]))
            joints.append(max(found,key=lambda f:f[0])[1])
            for j,at in s.get('joints',{}).items():joints[-1][j]=np.array(at)*W/640
            both=np.stack([f[2] for f in found]);person.append(both.min(0)>.6 if s.get('tight') else both.max(0)>.4)
        extra=[polygon(e)>.5 for e in s['with']] if 'with' in s else [np.zeros((H,W),bool)]*n
        # The empty room: what was visible in any of the twelve pictures.
        wide=disk(13 if s.get('tight') else 41)
        hidden=np.stack([cv2.dilate((p|e).astype(np.uint8),wide)>0 for p,e in zip(person,extra)]*2)
        stack=np.stack(look['auto']+look['semi']).astype(np.float32);seen=(~hidden).sum(0);stack[hidden]=1e4;stack.sort(0)
        plate=np.take_along_axis(stack,np.repeat((np.maximum(seen-1,0)//2)[None,...,None],3,3),0)[0];hole=seen==0;plate[hole]=0
        small=cv2.inpaint(cv2.resize(plate.astype(np.uint8),(w,h),interpolation=cv2.INTER_AREA),cv2.dilate(cv2.resize(hole.astype(np.uint8),(w,h),interpolation=cv2.INTER_NEAREST),np.ones((5,5))),4,cv2.INPAINT_TELEA)
        f=cv2.GaussianBlur(cv2.dilate(hole.astype(np.uint8),np.ones((9,9))).astype(np.float32),(0,0),3)[...,None]
        plate=(plate*(1-f)+cv2.resize(small,(W,H),interpolation=cv2.INTER_CUBIC)*f).astype(np.uint8);hole=cv2.dilate(hole.astype(np.uint8),np.ones((9,9)))>0
        for k in look:
            for i,im in enumerate(look[k]):
                p,e=person[i],extra[i];d=cv2.GaussianBlur(np.abs(im.astype(np.float32)-plate).max(2),(0,0),1.6)
                near=cv2.dilate((p|e).astype(np.uint8),disk(33 if e.any() else 17))>0
                changed=cv2.morphologyEx(((d>16)&near&~hole).astype(np.uint8),cv2.MORPH_OPEN,np.ones((5,5)))>0
                calm=(d<(9 if s.get('tight') else 7))&~hole
                if not s.get('tight'):calm&=cv2.erode(p.astype(np.uint8),np.ones((21,21)))==0
                m=((p&~calm)|changed|(e&(hole|(d>10)))).astype(np.float32)
                if i in s.get('drop',{}):m[polygon(s['drop'][i])>.5]=0
                if e.any():        # close pinholes in the chair
                    _,lab,stat,_=cv2.connectedComponentsWithStats((m<.5).astype(np.uint8))
                    m[(stat[:,4]<2500)[lab]]=1
                alpha[k].append(settle(im,m,[s['keep']] if 'keep' in s else []))
    X,Y=np.meshgrid(np.arange(W,dtype=np.float32),np.arange(H,dtype=np.float32))
    poses=[]
    for i,p in enumerate(joints):
        neck,head=p[[11,12]].mean(0),p[[7,8]].mean(0);D=np.hypot(*(head-neck));along=((X-neck[0])*(head-neck)[0]+(Y-neck[1])*(head-neck)[1])/D/D
        middle=head+(p[0]-head)*.25+(head-neck)*.12
        part=ramp(along,.3,.5)*(1-ramp(np.hypot(X-middle[0],Y-middle[1])/D,1.25,1.5))
        if i in s.get('fix',[]):
            # The jaw plate of the same pose in the other series.
            ear,jaw=p[8],p[[9,10]].mean(0);r=np.hypot(*(jaw-ear));c=ear*.5+jaw*.5+np.array([0,.12*r]);t=np.arctan2(*(jaw-ear)[::-1])
            # Centre on the gear itself: the gold in that part of the picture.
            m=look['auto'][i].astype(np.float32);gold=np.maximum(m[...,2]-m[...,0]-45,0)*(np.hypot(X-c[0],Y-c[1])<.7*r)
            if gold.sum()>0:c=np.array([(X*gold).sum(),(Y*gold).sum()])/gold.sum()
            u,v=(X-c[0])*np.cos(t)+(Y-c[1])*np.sin(t),(Y-c[1])*np.cos(t)-(X-c[0])*np.sin(t)
            g=(1-ramp(np.hypot(u/(.62*r),v/(.42*r)),.75,1.1))[...,None]
            look['semi'][i]=(look['semi'][i]*(1-g)+look['auto'][i]*g).astype(np.uint8)
        a=alpha['auto'][i];shade=np.zeros((H,W),np.float32)
        if walk:shade=footprint(p,a)
        else:
            low=max(p[[27,28],1].mean()-.35*(p[[27,28],1].mean()-p[[23,24],1].mean()),0)
            shade=np.clip(1-(look['auto'][i].max(2).astype(np.float32)+6)/(plate.max(2).astype(np.float32)+6),0,.75)*(Y>low)*(~hole)*(cv2.dilate((a>.5).astype(np.uint8),disk(61))>0)
            shade=cv2.GaussianBlur(cv2.morphologyEx(shade,cv2.MORPH_OPEN,disk(9)),(0,0),5) if name not in('desk','pull') else shade*0
        poses.append(dict(part=part,shade=shade,joints=p))
    # Motion between neighbours, in shares of the photograph.
    tiny=[(cv2.resize(im,(w,h),interpolation=cv2.INTER_AREA).astype(np.float32),cv2.resize(a,(w,h),interpolation=cv2.INTER_AREA)) for im,a in zip(look['auto'],alpha['auto'])]
    def go(i,j):
        A,B=bones(joints[i]*w/W,name!='desk'),bones(joints[j]*w/W,name!='desk');scale=max(np.hypot(*(A[0][1]-A[0][0])),90 if name=='desk' else 60)
        return refine(*tiny[i],*tiny[j],skin(A,B,scale))
    cycle=743 if walk else 0
    data={};steps=[];track=[]
    k=.9 if walk else .8;cells=[];sheet=[]
    for i in range(n):
        for key,j in(('next',i+1),('prev',i-1)):
            if not walk and not 0<=j<n:continue
            F=go(i,j%n);dx=shift[j%n]-shift[i]+cycle*(j//n)
            if key=='next':steps.append(dx if walk else float(np.percentile(np.hypot(*F[tiny[i][1]>.5].T),80)))
            data[f'{key}{i}']=cv2.resize(np.dstack([(F[...,0]*2+dx)/W,F[...,1]*2/H]),(418,235),interpolation=cv2.INTER_AREA)
        q=poses[i];parts={}
        for l in look:
            a=alpha[l][i];A=1-(1-a)*(1-q['shade']);parts[l]=((bleed(look[l][i],a)*(a/np.maximum(A,1e-3))[...,None]).clip(0,255).astype(np.uint8),A)
        solid=(np.maximum(parts['auto'][1],parts['semi'][1]*q['part'])>.03).astype(np.uint8)
        ys,xs=np.where(solid);x0,y0,x1,y1=max(0,xs.min()-3),max(0,ys.min()-3),min(W,xs.max()+4),min(H,ys.max()+4)
        size=(round((x1-x0)*k),round((y1-y0)*k));cut=lambda v:cv2.resize(v[y0:y1,x0:x1],size,interpolation=cv2.INTER_AREA)
        rgb,A=parts['auto'];pieces={'body':np.dstack([cut(rgb),(cut(A*(1-q['part']))*255).round().astype(np.uint8)])}
        hy,hx=np.where(q['part'][y0:y1,x0:x1]*np.maximum(parts['auto'][1],parts['semi'][1])[y0:y1,x0:x1]>.01)
        a0,b0,a1,b1=int(hx.min()*k),int(hy.min()*k),min(size[0],int(hx.max()*k)+2),min(size[1],int(hy.max()*k)+2)
        for l in look:pieces[l]=np.dstack([cut(parts[l][0]),(cut(parts[l][1]*q['part'])*255).round().astype(np.uint8)])[b0:b1,a0:a1]
        cells.append(dict(rect=share(x0+shift[i],y0,x1+shift[i],y1),head=[a0,b0],size=size));sheet.append(pieces)
        inner=cv2.distanceTransform(cv2.copyMakeBorder((alpha['auto'][i]>.5).astype(np.uint8),1,1,1,1,cv2.BORDER_REPLICATE),cv2.DIST_L2,5)[1:-1,1:-1]
        r=max(20,np.percentile(inner[inner>0],92));bulge=cv2.GaussianBlur(np.sqrt(1-(1-(inner/r).clip(0,1))**2).astype(np.float32),(0,0),12)
        data[f'depth{i}']=cv2.resize(1+(.12 if name=='desk' else .07)*bulge,(418,235),interpolation=cv2.INTER_AREA)
        mask=cv2.resize(cv2.dilate(solid*255,np.ones((9,9),np.uint8)),(418,235),interpolation=cv2.INTER_AREA)>40
        # Keep only what the meshes read: a coarse grid, in 1/16384 of the picture.
        near=cv2.dilate(mask.astype(np.uint8),np.ones((13,13)))>0;data[f'mask{i}']=mask
        for key in('next','prev'):
            if f'{key}{i}' in data:data[f'{key}{i}']=np.round(data[f'{key}{i}']*near[...,None]*16384)[::3,::3].astype(np.int16)
        data[f'depth{i}']=np.round(data[f'depth{i}'].astype(float)*near*1024)[::3,::3].astype(np.int16)
        p=joints[i];track.append(round(float((p[[7,8],0].mean()*.5+p[[11,12],0].mean()*.5+shift[i])/W),4))
    # Shelf-pack every pose of the shot into one picture.
    def pack(images,limit=2048):
        x=y=row=wide=0;at=[]
        for im in images:
            a,b=im.shape[1]+4,im.shape[0]+4
            if x+a>limit:x=0;y+=row;row=0
            at.append([x+2,y+2]);x+=a;row=max(row,b);wide=max(wide,x)
        out=np.zeros((y+row,wide,4),np.uint8)
        for (u,v),im in zip(at,images):out[v:v+im.shape[0],u:u+im.shape[1]]=im
        return out,at
    out,at=pack([q['body'] for q in sheet]);save(name+'-body',out,80)
    info=dict(size=[out.shape[1],out.shape[0]],poses=[],heads=[],track=track,cycle=cycle/W)
    for l in look:
        faces,where=pack([q[l] for q in sheet],1400);save(f'{name}-{l}',faces,84)
        info['faces']=[faces.shape[1],faces.shape[0]]
    for i,c in enumerate(cells):
        b=sheet[i]['auto'].shape;info['poses'].append(dict(rect=c['rect'],cell=[*at[i],*c['size']],shift=round(shift[i]/W,5)))
        info['heads'].append([*where[i],b[1],b[0],at[i][0]+c['head'][0],at[i][1]+c['head'][1]])
    # Time each pose by how far the figure travels, so the speed stays even.
    steps=np.array(steps if walk else steps[:-1] if len(steps)==n else steps,float)
    if not walk:steps=np.maximum(steps,.45*steps.mean())
    info['at']=[round(float(v),4) for v in np.concatenate([[0],np.cumsum(steps)])/steps.sum()]
    room=cv2.resize(plate,(1600,900) if walk else (1344,756),interpolation=cv2.INTER_AREA);save(name+'-room',room,78)
    depth=cv2.GaussianBlur(.4+.6*paint(np.full((H,W),s['far'],np.float32),s['planes']),(0,0),15)
    data['room']=cv2.resize(depth,(418,235),interpolation=cv2.INTER_AREA).astype(np.float16)
    np.savez_compressed(relief/(name+'.npz'),**data)
    if review:
        tiles=[]
        for q in sheet:
            for l in('semi','auto'):
                b=q['body'].astype(np.float32);b[...,:3]*=b[...,3:]/255;f=q[l].astype(np.float32);f[...,:3]*=f[...,3:]/255
                a0,b0=cells[len(tiles)//2]['head'];b[b0:b0+f.shape[0],a0:a0+f.shape[1]]+=f
                im=(b[...,:3]+np.float32([70,120,60])*(1-b[...,3:]/255)).clip(0,255).astype(np.uint8);tiles.append(cv2.resize(im,None,fx=560/756,fy=560/756,interpolation=cv2.INTER_AREA))
        top=max(t.shape[0] for t in tiles);cv2.imwrite(str(Path(review)/f'frames-{name}.jpg'),np.hstack([cv2.copyMakeBorder(t,0,top-t.shape[0],0,6,cv2.BORDER_CONSTANT) for t in tiles]))
    return name,info
def footprint(p,a):
    """Soft contact shadow under the shoes; the walk sprites come without one."""
    s=np.zeros((H,W),np.float32)
    for heel,toe in((29,31),(30,32)):
        x,y=(p[heel]+p[toe])/2;lift=max(0,max(p[[29,30,31,32],1])-max(p[heel][1],p[toe][1]))
        cv2.ellipse(s,(int(x),int(min(H-1,max(p[[29,30,31,32],1])+8))),(int(64+lift*.3),int(9+lift*.1)),0,0,360,float(.8/(1+lift/22)),-1)
    return cv2.GaussianBlur(s,(0,0),11)
review=sys.argv[1] if len(sys.argv)>1 else None
if __name__=='__main__':
    file=web/'frames.json';names=sys.argv[2:] or list(SHOTS)
    known=json.loads(file.read_text()) if file.exists() else {}
    with ProcessPoolExecutor(5) as pool:known.update(pool.map(layer,names))
    file.write_text(json.dumps({k:known[k] for k in SHOTS if k in known},separators=(',',':'))+'\n')
