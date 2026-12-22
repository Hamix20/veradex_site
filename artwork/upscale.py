"""Double the 672x378 frame sequences with a small network taught on our own large photos.

python artwork/upscale.py <folder with auto/ and semi/> <output folder> [minutes]
Needs torch (CPU is enough). It learns only from artwork/photos, so nothing is downloaded."""
import sys,time
from pathlib import Path
import cv2,numpy as np,torch
from torch import nn
import torch.nn.functional as F
base=Path(__file__).resolve().parent
torch.manual_seed(7);rng=np.random.default_rng(7);torch.set_num_threads(10)
class Block(nn.Module):
    def __init__(s,n):super().__init__();s.a=nn.Conv2d(n,n,3,1,1);s.b=nn.Conv2d(n,n,3,1,1)
    def forward(s,x):return x+.2*s.b(F.relu(s.a(x)))
class Net(nn.Module):
    def __init__(s,n=44,d=9):
        super().__init__();s.head=nn.Conv2d(3,n,3,1,1);s.body=nn.Sequential(*[Block(n) for _ in range(d)]);s.tail=nn.Conv2d(n,12,3,1,1)
        nn.init.zeros_(s.tail.weight);nn.init.zeros_(s.tail.bias)
    def forward(s,x):
        h=s.head(x);return F.interpolate(x,scale_factor=2,mode='bicubic',align_corners=False)+F.pixel_shuffle(s.tail(h+s.body(h)),2)
tensor=lambda a:torch.from_numpy(np.ascontiguousarray(a).astype(np.float32)/255).permute(0,3,1,2)
def pairs(files):
    out=[]
    for f in files:
        im=cv2.imread(str(f));hi=cv2.resize(im,(1344,756),interpolation=cv2.INTER_AREA)
        out.append((hi,[cv2.resize(cv2.GaussianBlur(hi,(0,0),s) if s else hi,(672,378),interpolation=cv2.INTER_AREA) for s in (0,.7,1)]))
    return out
def batch(data,n=12,c=56):
    lo,hi=[],[]
    while len(lo)<n:
        h,ls=data[rng.integers(len(data))];l=ls[rng.integers(3)];y,x=rng.integers(378-c),rng.integers(672-c)
        a,b=l[y:y+c,x:x+c],h[2*y:2*y+2*c,2*x:2*x+2*c]
        if b.std()<9 and rng.random()<.8:continue      # skip empty walls
        if rng.random()<.5:a,b=a[:,::-1],b[:,::-1]
        lo.append(a);hi.append(b)
    return tensor(np.stack(lo)),tensor(np.stack(hi))
def edges(x):return x[...,1:]-x[...,:-1],x[...,1:,:]-x[...,:-1,:]
if __name__=='__main__':
    source,target=Path(sys.argv[1]),Path(sys.argv[2]);limit=60*float(sys.argv[3] if len(sys.argv)>3 else 18)
    photos=sorted((base/'photos').glob('*.webp'));held=[p for p in photos if p.stem in('11-active-trading','robot-03c-full-auto-sitting')]
    data=pairs([p for p in photos if p not in held]);test=pairs(held)
    net=Net();opt=torch.optim.Adam(net.parameters(),8e-4);start=time.time();step=0
    def score():
        with torch.no_grad():
            r=[]
            for hi,ls in test:
                x,y=tensor(ls[1][None]),tensor(hi[None]);psnr=lambda v:-10*torch.log10(((v.clamp(0,1)-y)**2).mean()).item()
                r.append((round(psnr(F.interpolate(x,scale_factor=2,mode='bicubic',align_corners=False)),2),round(psnr(net(x)),2)))
        return r
    while (spent:=time.time()-start)<limit:
        for g in opt.param_groups:g['lr']=8e-4*(.5+.5*np.cos(np.pi*spent/limit))+1e-5
        x,y=batch(data);z=net(x);loss=(z-y).abs().mean()+.8*sum((a-b).abs().mean() for a,b in zip(edges(z),edges(y)))
        opt.zero_grad();loss.backward();opt.step();step+=1
        if step%200==0:print(step,round(spent),'s loss %.4f'%loss.item(),'PSNR bicubic/net',score(),flush=True)
    for f in sorted(source.rglob('*.png')):
        im=cv2.imread(str(f))
        if im.shape[1]!=672 or f.parent.name=='walk-alpha':continue
        with torch.no_grad():z=net(tensor(im[None]))[0].clamp(0,1).permute(1,2,0).numpy()
        out=target/f.relative_to(source).with_suffix('.png');out.parent.mkdir(parents=True,exist_ok=True);cv2.imwrite(str(out),(z*255+.5).astype(np.uint8))
    print('done',score())
