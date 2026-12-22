"""Build the twelve photo sets and the seven moving ones. Run photo_layers.py and frame_layers.py first, then:
blender --background --factory-startup --python-exit-code 1 --python artwork/photo_scenes.py

Every vertex sits on the ray through its photo pixel, so the original camera at the
origin sees the untouched photograph and any other camera sees real parallax.
In a moving set each key pose is its own mesh. Its shape keys Next and Prev hold the same
body in the neighbouring poses, so two meshes always travel together and swap on the way."""
import bpy,json,sys
import numpy as np
from math import exp,tan,radians,atan,sin,cos,hypot
from pathlib import Path
base=Path(__file__).resolve().parents[1]
sys.path.append(str(base/'artwork'))
from photo_acts import ACTS,WAVES,LOOP
web=base/'src/gold/scenes'
info=json.loads((web/'scenes.json').read_text())
moves=json.loads((web/'moves.json').read_text())
shots=json.loads((web/'frames.json').read_text())   # the moving sets
HALF=tan(radians(15));ASPECT=1672/941
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=24;scene.frame_start,scene.frame_end=0,LOOP*24

def place(u,v,d):
    return ((u-.5)*2*HALF*ASPECT/d,1/d,(.5-v)*2*HALF/d)
def material(name,file,rect):
    mat=bpy.data.materials.new(name);mat.use_nodes=True
    mat.surface_render_method='BLENDED'
    t=mat.node_tree;t.nodes.clear()
    tex=t.nodes.new('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(web/file));tex.extension='EXTEND'
    glow=t.nodes.new('ShaderNodeEmission');clear=t.nodes.new('ShaderNodeBsdfTransparent')
    mix=t.nodes.new('ShaderNodeMixShader');out=t.nodes.new('ShaderNodeOutputMaterial')
    for i,n in enumerate((tex,glow,mix,out)):n.location=(-600+260*i,0)
    clear.location=(-340,160)
    t.links.new(tex.outputs['Color'],glow.inputs['Color'])
    t.links.new(clear.outputs[0],mix.inputs[1]);t.links.new(glow.outputs[0],mix.inputs[2])
    if rect:t.links.new(tex.outputs['Alpha'],mix.inputs[0])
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
            for f in range(0,LOOP*24+1,2):
                key.value=WAVES[wave](f/24);key.keyframe_insert('value',frame=f)
            key.value=0
def poses(name,data,group):
    made=[]
    for i,pose in enumerate(shots[name]['poses']):
        whole=data[f'mask{i}'];keep=np.zeros((79,140),bool)
        for j,k in np.argwhere(whole):keep[min(78,round(j/3)),min(139,round(k/3))]=True
        depth=np.maximum(data[f'depth{i}']/1024,.5)
        obj=surface(f'{name}_{i}',depth,keep,1 if name in('walk','approach','around') else 2,1,group,None,[pose['rect'][0]-pose['shift'],*pose['rect'][1:]])
        for v in obj.data.vertices:
            x,y,z=v.co;v.co=(x+pose['shift']*2*HALF*ASPECT*y,y,z)
        obj.shape_key_add(name='Basis');basis=[v.co.copy() for v in obj.data.vertices]
        for label in ('Next','Prev'):
            if f'{label.lower()}{i}' not in data:continue
            go=data[f'{label.lower()}{i}']/16384;key=obj.shape_key_add(name=label,from_mix=False);key.value=0;key.slider_min=-1
            for v,(x,y,z) in zip(key.data,basis):
                a,b=.5+x/y/(2*HALF*ASPECT),.5-z/y/(2*HALF)
                da,db=go[min(78,max(0,round(b*78))),min(139,max(0,round((a-pose['shift'])*139)))];v.co=place(a+da,b+db,1/y)
        made.append(obj)
    return made
objects=[]
for name in moves:
    group=bpy.data.collections.new(name.title());scene.collection.children.link(group)
    data=np.load(base/'artwork/relief'/(name+'.npz'))
    room=surface(name+'_room',data['room'].astype(float),None,6,1,group,material(name+' room',name+'-room.webp',None),None,.14)
    if name in shots:
        made=poses(name,data,group);objects+=[room,*made]
        print(name,len(room.data.polygons),[len(o.data.polygons) for o in made]);continue
    rect=info[name]['actor']
    actor=surface(name+'_actor',data['actor'].astype(float),data['alpha'],2,1 if name=='portrait' else .3,group,material(name+' actor',name+'-actor.webp',rect),rect)
    perform(actor,name)
    if name=='portrait':smile_key(actor,info[name])
    objects+=[room,actor]
    print(name,len(room.data.polygons),len(actor.data.polygons),[k.name for k in actor.data.shape_keys.key_blocks][1:])
for o in bpy.context.selected_objects:o.select_set(False)
# A tenth of a photo pixel. Short mantissas let meshopt pack the geometry far tighter.
def snap(points):
    for v in points:v.co=[round(c*16384)/16384 for c in v.co]
for o in objects:
    snap(o.data.vertices)
    if o.data.shape_keys:
        for key in o.data.shape_keys.key_blocks:snap(key.data)
# The moving sets load after the page has opened, so they get a file of their own.
moving={o for o in objects if o.name.split('_')[0] in shots}
for file,chosen in (('scenes',set(objects)-moving),('frames',moving)):
    for o in objects:o.select_set(o in chosen)
    bpy.ops.export_scene.gltf(filepath=str(web/(file+'.glb')),export_format='GLB',use_selection=True,export_materials='NONE',
      export_texcoords=False,export_normals=False,export_morph=True,export_morph_normal=False,export_animations=file=='scenes',export_animation_mode='ACTIONS',
      export_morph_animation=True,export_frame_step=2,export_try_sparse_sk=False,
      export_meshopt_compression_enable=True)
for o in objects:o.select_set(False)

# Editable film: one set every 40 units, a keyed off-axis camera each, bound on the timeline.
scene.render.resolution_x,scene.render.resolution_y=1024,896
scene.render.image_settings.file_format='JPEG'
scene.view_settings.view_transform='Standard'
scene.render.engine='BLENDER_EEVEE'
window=1024/896
def curves(data):
    a=data.animation_data
    return [c for layer in a.action.layers for strip in layer.strips for bag in strip.channelbags for c in bag.fcurves] if a and a.action else []
def swap(name,look,i):
    """Pose material: body plus one look's head, faded by the object colour."""
    shot=shots[name];mat=bpy.data.materials.new(f'{name} {look} {i}');mat.use_nodes=True;mat.surface_render_method='BLENDED'
    t=mat.node_tree;t.nodes.clear();add=t.nodes.new;link=t.links.new
    x,y,w,h=shot['poses'][i]['cell'];sx,sy,sw,sh,dx,dy=shot['heads'][i]
    uv=add('ShaderNodeUVMap');parts=[]
    for file,(ox,oy,ow,oh) in ((name+'-body.webp',(0,0,w,h)),(f'{name}-{look}.webp',(dx-x,dy-y,sw,sh))):
        tex=add('ShaderNodeTexImage');tex.image=bpy.data.images.load(str(web/file),check_existing=True);tex.extension='CLIP'
        W,H=tex.image.size;cx,cy=(x,y) if file.endswith('body.webp') else (sx,sy)
        # pose uv (origin bottom left) to atlas uv
        move=add('ShaderNodeMapping');move.inputs['Scale'].default_value=(w/W,h/H,1)
        move.inputs['Location'].default_value=((cx-ox)/W,1-(cy-oy+h)/H,0)
        link(uv.outputs[0],move.inputs[0]);link(move.outputs[0],tex.inputs[0])
        if not file.endswith('body.webp'):      # neighbours in the atlas stay out
            split=add('ShaderNodeSeparateXYZ');link(uv.outputs[0],split.inputs[0]);gate=None
            for axis,lo,hi in ((0,ox/w,(ox+ow)/w),(1,1-(oy+oh)/h,1-oy/h)):
                for op,edge in (('GREATER_THAN',lo),('LESS_THAN',hi)):
                    m=add('ShaderNodeMath');m.operation=op;link(split.outputs[axis],m.inputs[0]);m.inputs[1].default_value=edge
                    if gate:
                        k=add('ShaderNodeMath');k.operation='MULTIPLY';link(gate.outputs[0],k.inputs[0]);link(m.outputs[0],k.inputs[1]);gate=k
                    else:gate=m
            k=add('ShaderNodeMath');k.operation='MULTIPLY';link(tex.outputs['Alpha'],k.inputs[0]);link(gate.outputs[0],k.inputs[1]);alpha=k.outputs[0]
        else:alpha=tex.outputs['Alpha']
        glow=add('ShaderNodeEmission');link(tex.outputs['Color'],glow.inputs[0]);parts.append((glow,alpha))
    fade=add('ShaderNodeObjectInfo');clear=add('ShaderNodeBsdfTransparent');out=add('ShaderNodeOutputMaterial')
    total=add('ShaderNodeMath');total.operation='ADD';link(parts[0][1],total.inputs[0]);link(parts[1][1],total.inputs[1])
    share=add('ShaderNodeMath');share.operation='DIVIDE';link(parts[1][1],share.inputs[0]);link(total.outputs[0],share.inputs[1])
    face=add('ShaderNodeMixShader');link(share.outputs[0],face.inputs[0]);link(parts[0][0].outputs[0],face.inputs[1]);link(parts[1][0].outputs[0],face.inputs[2])
    see=add('ShaderNodeMath');see.operation='MULTIPLY';link(total.outputs[0],see.inputs[0]);link(fade.outputs['Alpha'],see.inputs[1])
    mix=add('ShaderNodeMixShader');link(see.outputs[0],mix.inputs[0]);link(clear.outputs[0],mix.inputs[1]);link(face.outputs[0],mix.inputs[2]);link(mix.outputs[0],out.inputs[0])
    for k,node in enumerate(t.nodes):node.location=(220*(k%7),-260*(k//7))
    return mat
def ease(v):
    v=min(1,max(0,v));return v*v*(3-2*v)
def step(shot,q):
    """Poses on screen at q: (index, Next, Prev, opacity, laps). Same rule as src/gold/scenes.js."""
    at,n,laps=shot['at'],len(shot['poses']),0
    if shot['cycle']:laps=int(q//1);q-=laps
    i=max(k for k in range(len(at)-1) if q>=at[k] or k==0);t=(q-at[i])/(at[i+1]-at[i])
    # Straight paths: only then do both meshes agree on where the body is.
    return [(i,t,0,1-ease((t-.55)/.35),laps),((i+1)%n,0,1-t,ease((t-.1)/.35),laps+(i+1)//n)]
WALK=(-.62,.985)            # laps of the walk shown while the camera follows
film=[(n,None,4) for n in moves if n not in shots]+[(n,look,3) for look in ('semi','auto') for n in shots]
start=1
for n,(name,look,seconds) in enumerate(film):
    group=bpy.data.collections[name.title()];shot=shots.get(name);frames=seconds*24;away=40*n
    parts=[bpy.data.objects[name+'_room']]+([bpy.data.objects[f'{name}_{i}'] for i in range(len(shot['poses']))] if shot else [bpy.data.objects[name+'_actor']])
    if look=='auto':
        twins=[]
        for o in parts:
            o=o.copy();o.animation_data_clear();group.objects.link(o);twins.append(o)
        parts=twins
    for o in parts:o.location.x=away
    if shot:
        for i,o in enumerate(parts[1:]):
            if not o.data.materials:o.data.materials.append(None)
            o.material_slots[0].link='OBJECT';o.material_slots[0].material=swap(name,look,i)
    cam=bpy.data.cameras.new(f'{name.title()} {look or "human"} camera')
    obj=bpy.data.objects.new(cam.name,cam);group.objects.link(obj)
    obj.rotation_euler=(radians(90),0,0);cam.sensor_fit='VERTICAL';cam.clip_start=.02
    follow=moves[name].get('follow',0)
    for f in (range(0,frames,2) if shot else (0,frames-1)):
        k=f/(frames-1);frame=start+f
        mix=lambda pair,i:pair[0][i]+(pair[1][i]-pair[0][i])*k
        ex,ey,ez=(mix(moves[name]['eye'],i) for i in range(3));u,v,zoom=(mix(moves[name]['view'],i) for i in range(3))
        if shot:
            q=WALK[0]+(WALK[1]-WALK[0])*k if shot['cycle'] else k
            on={i:(a,b,o,l) for i,a,b,o,l in step(shot,q)}
            for i,o in enumerate(parts[1:]):
                a,b,fade,lap=on.get(i,(0,0,0,0));keys=o.data.shape_keys.key_blocks
                for label,value in (('Next',a),('Prev',b)):
                    if label in keys:keys[label].value=value;keys[label].keyframe_insert('value',frame=frame)
                o.color[3]=fade;o.keyframe_insert('color',index=3,frame=frame)
                o.location.x=away+lap*shot['cycle']*2*HALF*ASPECT;o.keyframe_insert('location',index=0,frame=frame)
                # Hidden copies must not cost render time.
                o.hide_render=not fade;o.keyframe_insert('hide_render',frame=frame)
            (i,a,_,_,l),(j,_,_,_,m)=step(shot,q);x,y=shot['track'][i]+l*shot['cycle'],shot['track'][j]+m*shot['cycle']
            if follow:u+=x+(y-x)*a
        half=1/zoom/2;wide=half*window/ASPECT
        u=min(1-wide,max(wide,u));v=min(1-half,max(half,v))
        far=1-ez;size=2*HALF/zoom
        obj.location=(away+ex,ez,ey);obj.keyframe_insert('location',frame=frame)
        cam.angle=2*atan(size/2/far);cam.keyframe_insert('lens',frame=frame)
        # Lens shift is measured in units of the larger image side.
        cam.shift_x=((u-.5)*2*HALF*ASPECT-ex)/(size*window);cam.shift_y=((.5-v)*2*HALF-ey)/(size*window)
        cam.keyframe_insert('shift_x',frame=frame);cam.keyframe_insert('shift_y',frame=frame)
    if not shot:
        keys=parts[1].data.shape_keys
        for curve in curves(keys):curve.modifiers.new('CYCLES')
        for label,*_,wave in [a[:5] for a in ACTS[name]]:
            if wave=='go':
                for f,v in ((start,0),(start+frames-1,1)):keys.key_blocks[label].value=v;keys.key_blocks[label].keyframe_insert('value',frame=f)
    marker=scene.timeline_markers.new(' '.join(filter(None,(name,look))),frame=start);marker.camera=obj
    if n==0:scene.camera=obj
    start+=frames
scene.frame_start,scene.frame_end=1,start-1
bpy.ops.wm.save_as_mainfile(filepath=str(base/'artwork/Photo-Scenes.blend'),compress=True,relative_remap=True)
