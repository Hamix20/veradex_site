"""Build the twelve Veradex photo sets. Run photo_layers.py first, then:
blender --background --factory-startup --python-exit-code 1 --python artwork/photo_scenes.py

Every vertex sits on the ray through its photo pixel, so the original camera at the
origin sees the untouched photograph and any other camera sees real parallax."""
import bpy,json
import numpy as np
from math import exp,copysign,tan,radians,atan
from pathlib import Path
base=Path(__file__).resolve().parents[1]
web=base/'src/gold/scenes'
info=json.loads((web/'scenes.json').read_text())
moves=json.loads((web/'moves.json').read_text())
HALF=tan(radians(15));ASPECT=1672/941
FRAMES=96
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene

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
    mesh.materials.append(mat)
    return obj
def smile_key(obj,face):
    """Closed-lip smile: lift and widen the corners, raise the cheeks."""
    (lx,ly),(rx,ry)=face['mouth'];m=abs(rx-lx)*ASPECT;mid=(lx+rx)/2*ASPECT
    obj.shape_key_add(name='Basis');key=obj.shape_key_add(name='Smile');key.value=0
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

actors=[];objects=[]
for name in moves:
    group=bpy.data.collections.new(name.title());scene.collection.children.link(group)
    data=np.load(base/'artwork/relief'/(name+'.npz'))
    room=surface(name+'_room',data['room'].astype(float),None,6,1,group,material(name+' room',name+'-room.webp',None),None,.14)
    rect=info[name]['actor']
    actor=surface(name+'_actor',data['actor'].astype(float),data['alpha'],2,1 if name=='portrait' else .16,group,material(name+' actor',name+'-actor.webp',rect),rect)
    if name=='portrait':smile_key(actor,info[name])
    objects+=[room,actor]
    print(name,len(room.data.polygons),len(actor.data.polygons))
for o in bpy.context.selected_objects:o.select_set(False)
bpy.ops.export_scene.gltf(filepath=str(web/'scenes.glb'),export_format='GLB',export_materials='NONE',
  export_texcoords=False,export_normals=False,export_morph=True,export_morph_normal=False,export_animations=False)

# Editable film: one set every 40 units, a keyed off-axis camera each, bound on the timeline.
scene.render.resolution_x,scene.render.resolution_y=1024,896
scene.render.fps=24
scene.render.image_settings.file_format='JPEG'
scene.view_settings.view_transform='Standard'
scene.render.engine='BLENDER_EEVEE'
window=1024/896
for n,name in enumerate(moves):
    for kind in ('room','actor'):bpy.data.objects[f'{name}_{kind}'].location.x=40*n
    cam=bpy.data.cameras.new(name.title()+' camera')
    obj=bpy.data.objects.new(cam.name,cam);bpy.data.collections[name.title()].objects.link(obj)
    obj.rotation_euler=(radians(90),0,0);cam.sensor_fit='VERTICAL';cam.clip_start=.02
    start=1+n*FRAMES
    for k in (0,1):
        ex,ey,ez=moves[name]['eye'][k];u,v,zoom=moves[name]['view'][k]
        half=1/zoom/2;wide=half*window/ASPECT
        u=min(1-wide,max(wide,u));v=min(1-half,max(half,v))
        far=1-ez;size=2*HALF/zoom
        frame=start+k*(FRAMES-1)
        obj.location=(40*n+ex,ez,ey);obj.keyframe_insert('location',frame=frame)
        cam.angle=2*atan(size/2/far);cam.keyframe_insert('lens',frame=frame)
        # Lens shift is measured in units of the larger image side.
        cam.shift_x=((u-.5)*2*HALF*ASPECT-ex)/(size*window);cam.shift_y=((.5-v)*2*HALF-ey)/(size*window)
        cam.keyframe_insert('shift_x',frame=frame);cam.keyframe_insert('shift_y',frame=frame)
    marker=scene.timeline_markers.new(name,frame=start);marker.camera=obj
    if n==0:scene.camera=obj
scene.frame_start,scene.frame_end=1,FRAMES*len(moves)
bpy.ops.wm.save_as_mainfile(filepath=str(base/'artwork/Photo-Scenes.blend'),compress=True,relative_remap=True)
