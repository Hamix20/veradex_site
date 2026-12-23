"""Build the photo sets, the moving sets and the three films that play on the page.
Run photo_layers.py and frame_layers.py first, then:
blender --background --factory-startup --python-exit-code 1 --python artwork/photo_scenes.py

Every vertex sits on the ray through its photo pixel, so the original camera at the
origin sees the untouched photograph and any other camera sees real parallax.
In a moving set each key pose is its own mesh. Its shape keys Next and Prev hold the same
body in the neighbouring poses, so two meshes travel together and swap on the way. The head
is one flat picture per look that only moves, turns and scales: the face cannot change.
artwork/film.json lists the shots, their cameras and their order. render_film.py renders them."""
import bpy,json,sys
import numpy as np
from math import exp,tan,radians,atan,atan2,sin,cos,hypot
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.append(str(base/'artwork'))
from photo_acts import ACTS,WAVES,LOOP
web=base/'src/gold/scenes'
info=json.loads((base/'artwork/stills/scenes.json').read_text())
plan=json.loads((base/'artwork/film.json').read_text())
layers=base/'artwork/film';layout=json.loads((layers/'layout.json').read_text())
HALF=tan(radians(15));ASPECT=1672/941
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=30;scene.frame_start,scene.frame_end=0,LOOP*30

def place(u,v,d):
    return ((u-.5)*2*HALF*ASPECT/d,1/d,(.5-v)*2*HALF/d)
def material(name,file,rect):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    mat.surface_render_method='BLENDED'
    t=mat.node_tree;t.nodes.clear()
    tex=t.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str((layers if (layers/file).exists() else base/'artwork/stills' if (base/'artwork/stills'/file).exists() else web)/file),check_existing=True);tex.extension='EXTEND'
    glow=t.nodes.new('ShaderNodeEmission');clear=t.nodes.new('ShaderNodeBsdfTransparent')
    mix=t.nodes.new('ShaderNodeMixShader');out=t.nodes.new('ShaderNodeOutputMaterial')
    for i,n in enumerate((tex,glow,mix,out)):n.location=(-600+260*i,0)
    clear.location=(-340,160)
    t.links.new(tex.outputs['Color'],glow.inputs['Color'])
    t.links.new(clear.outputs[0],mix.inputs[1]);t.links.new(glow.outputs[0],mix.inputs[2])
    if rect:
        # The object's own alpha fades a pose in and out.
        own=t.nodes.new('ShaderNodeObjectInfo');both=t.nodes.new('ShaderNodeMath');both.operation='MULTIPLY'
        t.links.new(tex.outputs['Alpha'],both.inputs[0]);t.links.new(own.outputs['Alpha'],both.inputs[1]);t.links.new(both.outputs[0],mix.inputs[0])
    else:mix.inputs[0].default_value=1
    t.links.new(mix.outputs[0],out.inputs['Surface'])
    return mat
def surface(name,depth,keep,step,ratio,collection,mat,rect,pad=0):
    h,w=depth.shape
    rows=list(range(0,h-1,step))+[h-1];cols=list(range(0,w-1,step))+[w-1]
    U=[c/(w-1) for c in cols];V=[r/(h-1) for r in rows]
    if pad:                     # ring outside the frame, textured by mirroring
        cols=[0]+cols+[w-1];rows=[0]+rows+[h-1]
        U=[-pad]+U+[1+pad];V=[-pad]+V+[1+pad]
    index={};verts=[];uv=[];faces=[]
    def vertex(j,i):
        if (j,i) not in index:
            index[j,i]=len(verts)
            verts.append(place(U[i],V[j],float(depth[rows[j],cols[i]])));uv.append((U[i],V[j]))
        return index[j,i]
    for j in range(len(rows)-1):
        for i in range(len(cols)-1):
            if keep is None or keep[rows[j]:rows[j+1]+1,cols[i]:cols[i+1]+1].any():
                faces.append([vertex(j,i),vertex(j+1,i),vertex(j+1,i+1),vertex(j,i+1)])
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],faces);mesh.update()
    obj=bpy.data.objects.new(name,mesh);collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    if ratio<1:
        mod=obj.modifiers.new('Light','DECIMATE');mod.ratio=ratio;mod.use_collapse_triangulate=True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    layer=mesh.uv_layers.new(name='Photo')
    x0,y0,rw,rh=rect or (0,0,1,1)
    for loop in mesh.loops:
        x,y,z=mesh.vertices[loop.vertex_index].co
        layer.data[loop.index].uv=((.5+x/y/(2*HALF*ASPECT)-x0)/rw,1-(.5-z/y/(2*HALF)-y0)/rh)
    if mat:mesh.materials.append(mat)
    return obj
def smile_key(obj,face):
    """Closed-lip smile: lift and widen the corners, raise the cheeks."""
    (lx,ly),(rx,ry)=face['mouth'];m=abs(rx-lx)*ASPECT;mid=(lx+rx)/2*ASPECT
    key=obj.shape_key_add(name='Smile',from_mix=False);key.value=0
    points=[(p[0]*ASPECT,p[1],s,k) for k in ('mouth','cheek') for p,s in zip(face[k],(-1,1))]
    for v in key.data:
        x,y,z=v.co
        a,b=.5*ASPECT+x/y/(2*HALF),.5-z/y/(2*HALF)
        da=db=0
        for px,py,side,kind in points:
            r=.31*m if kind=='mouth' else .42*m
            g=exp(-((a-px)**2+(b-py)**2)/r**2)
            da+=side*g*m*(.09 if kind=='mouth' else .025)
            db-=g*m*(.15 if kind=='mouth' else .09)
        v.co=(x+da*2*HALF*y,y,z-db*2*HALF*y)

def inside(area,soft):
    """Weight 1 well inside the polygon, 0 outside, eased across the outline."""
    edges=list(zip(area,area[1:]+area[:1]))
    def weight(x,y):
        odd=False;near=1e9
        for (x0,y0),(x1,y1) in edges:
            if (y0>y)!=(y1>y) and x<(x1-x0)*(y-y0)/(y1-y0)+x0:odd=not odd
            k=((x-x0)*(x1-x0)+(y-y0)*(y1-y0))/((x1-x0)**2+(y1-y0)**2)
            k=min(1,max(0,k));near=min(near,hypot(x-x0-k*(x1-x0),y-y0-k*(y1-y0)))
        f=min(1,max(0,.5+(near if odd else -near)/(2*soft)))
        return f*f*(3-2*f)
    return weight
def perform(obj,name):
    """Turn the acts into shape keys and loop them on a 24 fps action."""
    if not obj.data.shape_keys:obj.shape_key_add(name='Basis')
    basis=[v.co.copy() for v in obj.data.shape_keys.key_blocks['Basis'].data]
    for label,area,soft,(kind,*n),wave,*hold in ACTS[name]:
        key=obj.shape_key_add(name=label,from_mix=False);key.value=0;key.slider_min=-1
        weight=inside(area,soft);planted=inside(hold[0],10) if hold else None
        for v,(x,y,z) in zip(key.data,basis):
            a,b=(.5+x/y/(2*HALF*ASPECT))*640,(.5-z/y/(2*HALF))*360
            w=weight(a,b)*(1-planted(a,b) if planted else 1)
            if w<.004:continue
            if kind=='shift':da,db=n[0]*w,n[1]*w
            elif kind=='look':
                relief=(1/y-1.08)/.12;da,db=n[0]*w*relief,n[1]*w*relief
            else:
                q=radians(n[2]*w);dx,dy=a-n[0],b-n[1]
                da,db=dx*cos(q)-dy*sin(q)-dx,dx*sin(q)+dy*cos(q)-dy
            v.co=(x+da/640*2*HALF*ASPECT*y,y,z-db/360*2*HALF*y)
        if wave!='go':
            for f in range(0,LOOP*30+1,2):
                key.value=WAVES[wave](f/30);key.keyframe_insert('value',frame=f)
            key.value=0
def back(obj,y):
    """Move the origin to depth y. Blender draws clear surfaces back to front by origin."""
    for points in [obj.data.vertices]+([k.data for k in obj.data.shape_keys.key_blocks] if obj.data.shape_keys else []):
        for v in points:v.co.y-=y
    obj.location.y=y
def poses(name,data,group):
    made=[]
    for i,pose in enumerate(layout[name]['poses']):
        whole=data[f'mask{i}'];keep=np.zeros((79,140),bool)
        for j,k in np.argwhere(whole):keep[min(78,round(j/3)),min(139,round(k/3))]=True
        rect=pose['rect']
        # A walker crosses the picture as a whole, which is only exact on one flat depth.
        depth=np.ones((79,140)) if layout[name]['cycle'] else np.maximum(data[f'depth{i}']/1024,.5)
        obj=surface(f'{name}_{i}',depth,keep,1,1,group,material(f'{name} {i}',f'{name}-{i}.webp',rect),rect)
        obj.shape_key_add(name='Basis');basis=[v.co.copy() for v in obj.data.vertices]
        for label in ('Next','Prev'):
            if f'{label.lower()}{i}' not in data:continue
            go=data[f'{label.lower()}{i}']/16384;key=obj.shape_key_add(name=label,from_mix=False);key.value=0
            for v,(x,y,z) in zip(key.data,basis):
                a,b=.5+x/y/(2*HALF*ASPECT),.5-z/y/(2*HALF)
                da,db=go[min(78,max(0,round(b*78))),min(139,max(0,round(a*139)))];v.co=place(a+da,b+db,1/y)
        back(obj,1-.004*i);made.append(obj)
    return made
HEAD_DEPTH=.985
def head(name,look,group):
    """The picture of a head as a flat card, with its origin on the ear."""
    view=layout[name]['view'];x,y,w,h=layout['heads'][view];ex,ey=layout['ears'][view]
    at=lambda u,v:tuple(a-b for a,b in zip(place(u,v,HEAD_DEPTH),place(ex,ey,HEAD_DEPTH)))
    mesh=bpy.data.meshes.new(f'{name}_head_{look}');mesh.from_pydata([at(x,y),at(x,y+h),at(x+w,y+h),at(x+w,y)],[],[(0,1,2,3)])
    uv=mesh.uv_layers.new(name='Photo')
    for k,p in enumerate(((0,1),(0,0),(1,0),(1,1))):uv.data[k].uv=p
    mesh.materials.append(material(f'{name} head {look}',f'head-{view}-{look}.webp',True))
    obj=bpy.data.objects.new(mesh.name,mesh);group.objects.link(obj);return obj
objects=[];cast={}
sets=['portrait']+list(plan['shots'])
for name in sets:
    group=bpy.data.collections.new(name.title());scene.collection.children.link(group)
    data=np.load(base/'artwork/relief'/(name+'.npz'))
    room=surface(name+'_room',data['room'].astype(float),None,6,1,group,material(name+' room',name+'-room.webp',None),None,.14)
    if name in layout:
        cast[name]=(poses(name,data,group),{look:head(name,look,group) for look in ('human','semi','auto')});back(room,3)
        print(name,len(room.data.polygons),[len(o.data.polygons) for o in cast[name][0]]);continue
    if 'cast' in plan['shots'].get(name,{}):back(room,3);continue
    rect=info[name]['actor']
    actor=surface(name+'_actor',data['actor'].astype(float),data['alpha'],2,1 if name=='portrait' else .3,group,material(name+' actor',name+'-actor.webp',rect),rect)
    perform(actor,name)
    if name=='portrait':smile_key(actor,info[name]);objects=[room,actor]
    else:back(room,3)
    print(name,len(room.data.polygons),len(actor.data.polygons),[k.name for k in actor.data.shape_keys.key_blocks][1:])
for o in bpy.context.selected_objects:o.select_set(False)
# A tenth of a photo pixel. Short mantissas let meshopt pack the geometry far tighter.
def snap(points):
    for v in points:v.co=[round(c*16384)/16384 for c in v.co]
for o in objects:
    snap(o.data.vertices)
    if o.data.shape_keys:
        for key in o.data.shape_keys.key_blocks:snap(key.data)
# Only the portrait is live on the page; everything else is film.
for o in objects:o.select_set(True)
bpy.ops.export_scene.gltf(filepath=str(web/'scenes.glb'),export_format='GLB',use_selection=True,export_materials='NONE',
  export_texcoords=False,export_normals=False,export_morph=True,export_morph_normal=False,export_animations=True,export_animation_mode='ACTIONS',
  export_morph_animation=True,export_frame_step=2,export_try_sparse_sk=False,
  export_meshopt_compression_enable=True)
for o in objects:o.select_set(False)
back(objects[0],3)

# The films, one after another on the timeline. Every set stands 40 units from the next.
scene.render.resolution_x,scene.render.resolution_y=1600,900
scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=96
scene.view_settings.view_transform='Standard'
scene.render.engine='BLENDER_EEVEE'
scene.eevee.taa_render_samples=16
window=1600/900
def curves(data):
    a=data.animation_data
    return [c for layer in a.action.layers for strip in layer.strips for bag in strip.channelbags for c in bag.fcurves] if a and a.action else []
def ease(v):
    v=min(1,max(0,v));return v*v*(3-2*v)
def key(obj,path,frame,index=-1):obj.keyframe_insert(path,index=index,frame=frame)
for n,name in enumerate(sets):
    for o in bpy.data.collections[name.title()].objects:
        o.location.x=40*n
        if o.type=='MESH' and '_head_' in o.name:o.hide_render=o.hide_viewport=False
def travel(name,path):
    """Times of the poses on a path, by how far the body moves between them."""
    at=layout[name]['at'];t=[0]
    for a,b in zip(path,path[1:]):t.append(t[-1]+abs(at[b]-at[a])/abs(b-a))
    return [v/t[-1] for v in t]
start=1;report={}
for title,order in plan['films'].items():
    report[title]=dict(start=start,shots=[])
    for item in order:
        item=item if isinstance(item,dict) else dict(shot=item)
        name=item['shot'];move=plan['shots'][name];seconds=item.get('seconds',move['seconds']);frames=round(seconds*30);away=40*sets.index(name)
        # A shot may borrow the figure of another set and lay it into its own room.
        actor=move.get('cast',name);moving=actor in layout;track=[];big,left,down=move.get('lay',(1,0,0))
        cam=bpy.data.cameras.new(f'{title} {name}');obj=bpy.data.objects.new(cam.name,cam);bpy.data.collections[name.title()].objects.link(obj)
        obj.rotation_euler=(radians(90),0,0);cam.sensor_fit='VERTICAL';cam.clip_start=.02
        if moving:
            shot=layout[actor];bodies,heads=cast[actor];laps=move.get('laps');path=item.get('path') or move.get('path') or list(range(len(bodies)));times=shot['at'] if laps else travel(actor,path)
            for o in [*bodies,*heads.values()]:
                o.color[3]=0;o.hide_render=True;key(o,'color',start-1,3);key(o,'hide_render',start-1)
        for f in range(frames):
            k=f/(frames-1);frame=start+f
            ex,ey,ez=(a+(b-a)*k for a,b in zip(*move['eye']));u,v,zoom=(a+(b-a)*k for a,b in zip(*move['view']))
            if moving:
                q=laps[0]+(laps[1]-laps[0])*k if laps else k;lap=int(q//1) if laps else 0;q-=lap
                i=max(m for m in range(len(times)-1) if q>=times[m] or m==0);t=min(1,(q-times[i])/(times[i+1]-times[i]))
                a,b=path[i],path[i+1];low,high=min(a,b),max(a,b);t=t if a<b else 1-t;dx=lap*shot['cycle']
                for m,o in enumerate(bodies):
                    fade=1-ease((t-.5)/.1) if m==low else ease((t-.4)/.1) if m==high else 0
                    o.color[3]=fade;o.hide_render=not fade;key(o,'color',frame,3);key(o,'hide_render',frame)
                    if not fade:continue
                    blocks=o.data.shape_keys.key_blocks
                    for label in ('Next','Prev'):
                        if label in blocks:blocks[label].value=(t if label=='Next' else 0) if m==low else (1-t if label=='Prev' else 0);key(blocks[label],'value',frame)
                    # The same scaling and offset in photo shares, on the plane of the figure.
                    o.scale=(big,1,big);o.location.x=away+(big*(dx+shot['poses'][m]['shift'])+left+.5*big-.5)*2*HALF*ASPECT;o.location.z=(.5-.5*big-down)*2*HALF
                    for what in ('location','scale'):key(o,what,frame)
                # One head, straight along the same path as the neck.
                p,r=shot['poses'][low]['head'],shot['poses'][high]['head'];g=[x+(y-x)*t for x,y in zip(p,r)];hx,hy=layout['ears'][shot['view']]
                hx,hy=hx*ASPECT,hy;ux=(g[0]*hx-g[1]*hy)/ASPECT+g[2]+dx;uy=g[1]*hx+g[0]*hy+g[3]*ASPECT;ux,uy=big*ux+left,big*uy+down
                o=heads[title];X,Y,Z=place(ux,uy,HEAD_DEPTH)
                o.location=(away+X,Y,Z);o.rotation_euler=(0,atan2(g[1],g[0]),0);o.scale=[big*hypot(g[0],g[1])]*3;o.color[3]=1;o.hide_render=False
                for what in ('location','rotation_euler','scale','hide_render'):key(o,what,frame)
                key(o,'color',frame,3)
                at=big*(shot['track'][low]+(shot['track'][high]-shot['track'][low])*t+dx)+left
                if move.get('follow'):u+=at
                track.append(at)
            half=1/zoom/2;wide=half*window/ASPECT
            u=min(1-wide,max(wide,u));v=min(1-half,max(half,v))
            if moving:track[-1]=(track[-1]-u)/(2*wide)+.5
            far=1-ez;size=2*HALF/zoom
            obj.location=(away+ex,ez,ey);key(obj,'location',frame)
            cam.angle=2*atan(size/2/far);key(cam,'lens',frame)
            # Lens shift is measured in units of the larger image side.
            cam.shift_x=((u-.5)*2*HALF*ASPECT-ex)/(size*window);cam.shift_y=((.5-v)*2*HALF-ey)/(size*window)
            key(cam,'shift_x',frame);key(cam,'shift_y',frame)
        if moving:
            for o in [*bodies,*heads.values()]:o.hide_render=True;key(o,'hide_render',start+frames)
        else:
            keys=bpy.data.objects[name+'_actor'].data.shape_keys
            for curve in curves(keys):
                if not curve.modifiers:curve.modifiers.new('CYCLES')
            for label,*_,wave in [a[:5] for a in ACTS[name]]:
                if wave=='go':
                    for f,v in ((start,0),(start+frames-1,1)):keys.key_blocks[label].value=v;keys.key_blocks[label].keyframe_insert('value',frame=f)
        marker=scene.timeline_markers.new(f'{title} {name}',frame=start);marker.camera=obj
        if start==1:scene.camera=obj
        report[title]['shots'].append(dict(name=name,start=start-report[title]['start'],frames=frames,track=[round(v,3) for v in track[::6]] or [move['focus']]))
        start+=frames
    report[title]['frames']=start-report[title]['start']
scene.frame_start,scene.frame_end=1,start-1
(layers/'timeline.json').write_text(json.dumps(report,separators=(',',':'))+'\n')
bpy.ops.wm.save_as_mainfile(filepath=str(base/'artwork/Photo-Scenes.blend'),compress=True,relative_remap=True)
