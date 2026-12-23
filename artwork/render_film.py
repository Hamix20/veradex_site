"""Render the films of Photo-Scenes.blend and encode them for the page.

python artwork/render_film.py <empty work folder> [human semi auto]
Needs Blender 5.3 (or BLENDER=path) and ffmpeg. Frames are split over a few Blender processes."""
import json,os,subprocess,sys
from pathlib import Path
base=Path(__file__).resolve().parents[1];work=Path(sys.argv[1]).resolve()
blender=os.environ.get('BLENDER',r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe')
time=json.loads((base/'artwork/film/timeline.json').read_text());names=sys.argv[2:] or list(time);JOBS=4
def render(names):
    todo=[(time[n]['start']+k,n) for n in names for k in range(time[n]['frames'])];jobs=[]
    for i in range(JOBS):                     # neighbouring frames stay together: shape keys are cheap to step
        part=[f for f,_ in todo[len(todo)*i//JOBS:len(todo)*(i+1)//JOBS]];runs=[]
        for f in part:
            if runs and f==runs[-1][1]+1:runs[-1][1]=f
            else:runs.append([f,f])
        jobs.append(subprocess.Popen([blender,'--background',str(base/'artwork/Photo-Scenes.blend'),'--render-output',str(work/'f_####'),'--render-frame',','.join(f'{a}..{b}' for a,b in runs)],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL))
    if any(j.wait() for j in jobs):raise SystemExit('Blender failed')
def encode(name):
    t=time[name];target=base/'src/gold/film'/(name+'.mp4');target.parent.mkdir(exist_ok=True)
    # A key frame every second keeps scrolling back quick.
    subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','30','-start_number',str(t['start']),'-i',str(work/'f_%04d.jpg'),'-frames:v',str(t['frames']),
      '-vf','scale=1440:810:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv420p','-c:v','libx264','-preset','veryslow','-crf','27','-g','30','-bf','3','-profile:v','high','-level','4.0',
      '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart','-an',str(target)],check=True)
    print(name,t['frames']/30,'s',round(target.stat().st_size/1e6,2),'MB')
if __name__=='__main__':
    work.mkdir(parents=True,exist_ok=True);render(names)
    for n in names:encode(n)
    # What the page needs: length, and where the figure is so a narrow screen can follow it.
    (base/'src/gold/film/films.json').write_text(json.dumps({n:dict(seconds=round(t['frames']/30,3),cuts=[round(s['start']/30,3) for s in t['shots']],focus=[s['track'] for s in t['shots']]) for n,t in time.items()},separators=(',',':'))+'\n')
