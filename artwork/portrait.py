"""Generate a closed, front-projected bust with a mechanical shape key."""
import bpy, math
from math import sin, cos, pi, exp, sqrt
from pathlib import Path
base=Path(__file__).resolve().parents[1]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
# Image height, half breadth, depth, forward offset. All relative to portrait width.
profile=[
 (0,.012,.02,0),(.025,.107,.116,0),(.08,.174,.165,0),
 (.18,.232,.21,0),(.235,.244,.22,0),(.30,.223,.223,0),
 (.355,.22,.21,0),(.415,.218,.204,0),(.455,.195,.197,0),
 (.49,.168,.184,.006),(.535,.165,.172,.012),(.573,.16,.154,.019),
 (.61,.168,.153,.008),(.65,.2,.16,-.01),(.69,.292,.175,-.018),
 (.735,.425,.181,-.024),(.78,.515,.195,-.021),(.89,.54,.208,-.008),(1,.54,.216,0)]
def interp(y):
    i=next((k for k in range(len(profile)-1) if profile[k+1][0]>=y),len(profile)-2)
    a,b,c,d=profile[max(0,i-1)],profile[i],profile[i+1],profile[min(len(profile)-1,i+2)]
    t=(y-b[0])/(c[0]-b[0])
    return [b[j]+.5*t*(c[j]-a[j]+t*(2*a[j]-5*b[j]+4*c[j]-d[j]+t*(3*(b[j]-c[j])+d[j]-a[j]))) for j in (1,2,3)]
def surface(theta,y,robot):
    w,depth,offset=interp(y)
    x=w*sin(theta)
    z=depth*cos(theta)+offset
    def gauss(u,v,wx,wy):
        return exp(-((abs(x)-u)/wx)**2-((y-v)/wy)**2)
    if cos(theta)>0:
        detail=(.045*gauss(0,.451,.026,.067)+.043*gauss(0,.488,.031,.023)
          +.018*gauss(.031,.491,.017,.013)-.014*gauss(.077,.39,.042,.024)
          +.021*gauss(.079,.36,.065,.018)+.022*gauss(.109,.442,.052,.044)
          +.029*gauss(0,.547,.072,.036)+.048*gauss(0,.616,.065,.034)
          -.038*gauss(.188,.39,.029,.08)+.018*gauss(.156,.79,.08,.096))
        z+=detail*min(1,cos(theta)*3)
        z+=robot*(.012*gauss(.109,.416,.036,.059)-.023*gauss(0,.15,.18,.094))
    return (x,-z,.5-y)
cols,rows=176,170
verts=[];machine=[];faces=[]
for j in range(rows+1):
    for i in range(cols):
        t=2*pi*i/cols
        verts.append(surface(t,j/rows,0))
        machine.append(surface(t,j/rows,1))
        if j:
            k=(j-1)*cols+i
            n=(j-1)*cols+(i+1)%cols
            faces.append((k,k+cols,n+cols,n))
faces.extend([list(range(cols)),list(reversed(range(rows*cols,(rows+1)*cols)))])
mesh=bpy.data.meshes.new('Portrait topology')
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new('Veradex',mesh)
bpy.context.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
uv=mesh.uv_layers.new(name='Front')
for loop in mesh.loops:
    x,_,z=verts[loop.vertex_index]
    uv.data[loop.index].uv=(x+.5,z+.5)
for p in mesh.polygons:p.use_smooth=True
obj.shape_key_add(name='Basis')
key=obj.shape_key_add(name='Titanium')
for v,pt in zip(key.data,machine):v.co=pt
# Closed-lip smile. Lift the lip corners along the cheek, relax the
# inner brows and bring the lower eyelids up without moving the jaw.
smile=obj.shape_key_add(name='Smile')
for v in smile.data:
    x,depth,z=v.co
    if depth>=0: continue
    def weight(u,h,w,r):
        return exp(-((abs(x)-u)/w)**2-((.5-z-h)/r)**2)
    corner=weight(.068,.549,.040,.045)
    cheek=weight(.103,.459,.048,.057)
    lid=weight(.079,.405,.047,.015)
    brow=weight(.038,.366,.036,.023)
    lip=weight(0,.554,.044,.032)
    pull=min(1,abs(x)/.048)
    v.co.z+=.025*corner+.012*cheek+.003*lid+.010*brow-.002*lip
    v.co.y+=.010*corner-.013*cheek-.003*brow
    v.co.x+=math.copysign((.014*corner+.004*cheek+.003*brow)*pull,x)
# Short mantissas (0.05 px of the portrait) compress far better.
for points in [mesh.vertices]+[k.data for k in mesh.shape_keys.key_blocks]:
    for v in points:v.co=[round(c*16384)/16384 for c in v.co]
bpy.ops.export_scene.gltf(filepath=str(base/'src/live/veradex.glb'),export_format='GLB',export_materials='NONE',export_texcoords=True,export_morph=True,export_morph_normal=False,
  export_try_sparse_sk=False,export_meshopt_compression_enable=True)
# Keep the source looks packed in the editable master file.
for name in ['trader','human','robot','silver']:
    mat=bpy.data.materials.new(name)
    mat.use_nodes=True
    tree=mat.node_tree
    tex=tree.nodes.new('ShaderNodeTexImage')
    tex.image=bpy.data.images.load(str(base/'artwork'/(name+'.png')))
    tex.image.pack()
    tex.extension='CLIP'
    tex.location=(-550,350)
    shader=tree.nodes.get('Principled BSDF')
    tree.links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    tree.links.new(tex.outputs['Alpha'],shader.inputs['Alpha'])
    mesh.materials.append(mat)
bpy.ops.wm.save_as_mainfile(filepath=str(base/'artwork/Veradex.blend'),compress=True)
