"""Veradex: articulated suit, segmented exoskeleton and trading workstation.
Run in Blender. Dimensions in metres, Y up / +Z forward until mesh creation.
Each mesh is batched around a named pivot for scroll-driven posing in Three.
"""
from pathlib import Path
from math import sin, cos, pi, tau, copysign, exp, sqrt
from random import Random
from mathutils import Vector
import bpy
import bmesh

base = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
rnd = Random(87)
materials = {}
def mat(name, color, metal=0, rough=.42, glow=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    p = m.node_tree.nodes.get('Principled BSDF')
    rgb = tuple((int(color[i:i+2],16)/255)**2.2 for i in (0,2,4))+(1,)
    p.inputs['Base Color'].default_value = rgb
    p.inputs['Metallic'].default_value = metal
    p.inputs['Roughness'].default_value = rough
    if glow:
        p.inputs['Emission Color'].default_value = rgb
        p.inputs['Emission Strength'].default_value = glow
    materials[name] = m
    return name

suit = mat('Midnight','222039',.07,.59)
satin = mat('Satin','383550',.34,.32)
liner = mat('Obsidian','100f1c',.14,.42)
boot = mat('Leather','191621',.23,.29)
skin = mat('Skin','b87959',0,.57)
hair = mat('Hair','191321',.08,.46)
tip = mat('Strands','302336',.1,.42)
face = mat('Portrait','946349')
titanium = mat('Titanium','b2bbd4',.78,.29)
edge = mat('Pearl','e2e7fa',.63,.24)
steel = mat('Steel','4f5069',.85,.29)
graphite = mat('Graphite','272339',.73,.34)
gold = mat('Brass','e9ac51',.87,.26)
amber = mat('Amber','ffb64c',.18,.27,2.1)
violet = mat('Laser','9e55ff',.2,.26,2.4)
glass = mat('Monitor','100f1c',.1,.31)
pad = mat('Padding','262037',.1,.61)
key = mat('Keycap','45405a',.26,.39)
rubber = mat('Rubber','14121b',0,.69)
parts = {}
def to_blender(v): return (v[0],-v[2],v[1])
def part(name,pivot=(0,0,0)):
    global current
    current = name
    parts[name] = (pivot, [], [], [])
def add(vertices,faces,material,smooth=True):
    _,v,f,mi = parts[current]
    n = len(v)
    v.extend(to_blender(a) for a in vertices)
    f.extend(tuple(n+i for i in poly) for poly in faces)
    mi.extend([(material,smooth)]*len(faces))
def shell(rows,m,smooth=True):
    n=len(rows[0])
    faces=[]
    for j in range(len(rows)-1):
        for i in range(n):
            a=j*n+i
            b=j*n+(i+1)%n
            faces.append((a,b,b+n,a+n))
    faces.extend((tuple(reversed(range(n))),tuple(range((len(rows)-1)*n,len(rows)*n))))
    add([v for row in rows for v in row],faces,m,smooth)
def power(x,p): return copysign(abs(x)**p,x)
def loft(profile,m,n=24,p=1):
    rows=[]
    for y,w,d,*off in profile:
        x,z=off or (0,0)
        rows.append([(x+w*power(sin(tau*i/n),p),y,z+d*power(cos(tau*i/n),p)) for i in range(n)])
    shell(rows,m)
def ball(center,r,m,n=16,k=10):
    x,y,z=center
    a,b,c=r
    profile=[]
    for j in range(k+1):
        t=(j/k-.5)*3.11
        profile.append((y+b*sin(t),a*cos(t),c*cos(t),x,z))
    loft(profile,m,n)
def box(c,size,m,b=.004,angle=0):
    x,y,z=c
    w,h,d=[v*.5 for v in size]
    b=min(w*.7,h*.7,d*.7,b)
    rows=[]
    for yy,e in [(-h,b),(-h+b,0),(h-b,0),(h,b)]:
        row=[]
        for i in range(4):
            for j in range(3):
                t=pi*.5*(i+j/2)
                u=(1 if i<2 else -1)*(w-b)+(b-e*.94)*sin(t)
                v=(1 if i in (0,3) else -1)*(d-b)+(b-e*.94)*cos(t)
                row.append((x+u*cos(angle)+v*sin(angle),y+yy,z+v*cos(angle)-u*sin(angle)))
        rows.append(row)
    shell(rows,m,False)
def tube(points,r,m,n=8):
    rows=[]
    path=[Vector(v) for v in points]
    normal=None
    for i,pt in enumerate(path):
        axis=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        if normal is None: normal=axis.orthogonal().normalized()
        side=axis.cross(normal).normalized()
        normal=side.cross(axis).normalized()
        radius=r[i] if isinstance(r,list) else r
        rows.append([pt+radius*(normal*cos(tau*j/n)+side*sin(tau*j/n)) for j in range(n)])
    shell(rows,m)
def plate(points,depth,m,bevel=.004):
    # Planar armour cut on a bevel, with a solid return along its perimeter.
    v=[Vector(p) for p in points]
    c=sum(v,Vector())/len(v)
    rows=[]
    for dz,e in [(0,0),(depth*.72,0),(depth,bevel)]:
        rows.append([p+(c-p).normalized()*e+Vector((0,0,dz)) for p in v])
    shell(rows,m,False)
def badge(x,y,z,s):
    for sign in (-1,1):
        plate([(x,y-s*.65,z),(x+sign*s,y+s*.63,z),(x+sign*s*.47,y+s*.48,z)],.003,gold,.001)
    plate([(x-s*.32,y+s*.42,z),(x+s*.32,y+s*.42,z),(x,y-s*.18,z)],.004,amber,.001)

# Jacket and collar, centre of rotation at the waist.
part('Torso',(0,.964,0))
loft([(-.097,.143,.097),(-.088,.169,.119),(.005,.174,.118),(.13,.147,.10),(.19,.152,.105),
    (.29,.184,.128),(.39,.204,.144),(.464,.216,.127),(.511,.229,.104),
    (.545,.182,.087),(.579,.09,.078),(.58,.066,.056)],suit,36,.88)
loft([(.51,.077,.068),(.576,.071,.074),(.634,.06,.062),(.707,.062,.067)],skin)
loft([(.51,.107,.094),(.558,.091,.092),(.595,.075,.069)],liner,24)
plate([(-.087,.565,.097),(0,.266,.143),(.087,.565,.097)],.009,liner)
plate([(-.012,.522,.117),(-.032,.408,.148),(0,.322,.149),(.032,.408,.148),(.012,.522,.117)],.007,boot)
plate([(-.026,.556,.114),(-.012,.52,.123),(.012,.52,.123),(.026,.556,.114)],.009,satin)
for s in (-1,1):
    def flap(pts,thickness,m):
        plate([(s*x,y,z) for x,y,z in pts],thickness,m)
    flap([(.081,.587,.064),(.167,.533,.089),(.119,.492,.133),(.146,.471,.13),(.005,.226,.138),(.033,.377,.158)],.009,satin)
    flap([(.064,.587,.071),(.064,.486,.143),(.022,.543,.133)],.005,suit)
    tube([(s*.157,.527,.084),(s*.116,.494,.132),(s*.139,.472,.133),(s*.02,.25,.135)],.0016,gold)
    tube([(s*.163,.076,.067),(s*.066,.048,.118)],.006,satin)
    tube([(s*.151,.105,.006),(s*.162,.208,.006),(s*.193,.344,.006)],.002,satin)
    tube([(s*.134,.13,.057),(s*.061,.102,.101)],.005,liner)
    tube([(s*.158,.49,-.079),(s*.085,.525,-.09),(s*.045,.538,-.086)],.002,liner)
for y in (.212,.141,.07):
    tube([(0,y,.102),(0,y,.116)],.009,gold,12)
badge(-.135,.418,.133,.022)
part('Pelvis',(0,.964,0))
loft([(-.106,.115,.084),(-.063,.162,.113),(.02,.163,.119),(.069,.15,.105)],suit)
loft([(.022,.169,.122),(.063,.165,.118)],boot)
box((0,.042,.125),(.077,.044,.009),gold)
box((0,.042,.131),(.065,.033,.005),graphite)
badge(0,.044,.135,.016)

# Separate left and right shell panels open and lock in sequence.
for s,side in ((1,'L'),(-1,'R')):
    part('Chest'+side,(0,.964,0))
    def panel(pts,m=titanium,depth=.015):
        plate([(s*x,y,z) for x,y,z in pts],depth,m)
    panel([(.006,.512,.129),(.081,.573,.091),(.21,.532,.07),(.217,.416,.085),
           (.16,.315,.116),(.032,.267,.147),(.006,.316,.158)],graphite,.019)
    panel([(.017,.484,.154),(.099,.542,.127),(.199,.5,.105),(.191,.438,.119),
           (.133,.379,.15),(.028,.35,.17)],edge)
    panel([(.194,.422,.116),(.162,.329,.118),(.034,.282,.157),(.025,.333,.169),(.133,.363,.151)],steel)
    tube([(s*.025,.344,.183),(s*.136,.37,.168),(s*.191,.427,.135)],.0038,amber)
    tube([(s*.033,.48,.171),(s*.095,.517,.142),(s*.181,.493,.13)],.0025,gold)
    panel([(.022,.471,.17),(.102,.528,.138),(.183,.493,.118),(.163,.455,.153),(.073,.409,.186),(.024,.4,.189)],steel,.008)
    panel([(.027,.459,.183),(.099,.514,.15),(.168,.491,.136),(.105,.453,.181),(.041,.421,.195)],titanium,.007)
    for k in range(3):
        tube([(s*(.124+k*.014),.41+k*.01,.171-k*.003),(s*(.132+k*.014),.429+k*.01,.172-k*.003)],.003,graphite)
    for u,h,d in [(.159,.486,.146),(.041,.467,.186),(.051,.367,.186),(.147,.363,.166)]:
        tube([(s*u,h,d),(s*u,h,d+.003)],.004,gold,9)
    for k in range(4):
        h=.222-k*.064
        z=.121 if k>0 else .136
        panel([(.009,h+.043,z+.005),(.113,h+.071,z-.019),(.148,h+.05,.077),(.129,h+.008,.088),(.012,h-.012,z)],titanium if k%2==0 else steel,.012)
        tube([(s*.03,h-.006,z+.013),(s*.101,h+.012,z-.006)],.0025,gold)
    panel([(.005,.528,-.102),(.179,.516,-.083),(.207,.408,-.096),(.125,.303,-.133),(.033,.261,-.144)],titanium,-.013)
    panel([(.013,.48,-.132),(.161,.471,-.118),(.127,.414,-.139),(.041,.363,-.157)],graphite,-.01)
    tube([(s*.032,.472,-.154),(s*.101,.437,-.154),(s*.057,.374,-.168)],.004,amber)
    for k in range(6):
        y=.065+k*.064
        box((s*.014,y,-.133),(.022,.05,.028),gold if k%3==0 else steel)
    tube([(s*.05,.555,.077),(s*.077,.594,.03),(s*.044,.66,.041)],.016,graphite)
    tube([(s*.053,.552,-.06),(s*.065,.608,-.042),(s*.035,.672,-.06)],.015,steel)
    panel([(.001,.477,.194),(.062,.498,.19),(.052,.389,.205),(.001,.351,.206)],graphite,.006)
    panel([(.001,.407,.217),(.057,.48,.21),(.03,.469,.211),(.001,.378,.217)],gold,.006)
    panel([(.001,.461,.22),(.021,.468,.22),(.001,.419,.22)],amber,.003)
    box((s*.005,.16,.135),(.011,.23,.022),graphite)
    tube([(s*.14,.087,.07),(s*.152,.248,.076),(s*.183,.336,.066)],.014,steel)

# Local limb axes point down. Each section pivots at its proximal joint.
for s,side in ((1,'L'),(-1,'R')):
    x=s*.207
    part('Arm'+side,(x,1.46,0))
    loft([(-.321,.052,.054),(-.305,.061,.061),(-.267,.057,.06),(-.194,.068,.071),
          (-.126,.077,.082),(-.034,.082,.095),(.015,.074,.084),(.049,.04,.056),(.056,.013,.024)],suit)
    for j in range(4):
        h=-.252+.013*j
        tube([(s*.049,h,.032),(s*.015,h-.013,.054),(-s*.04,h+.003,.038)],.003,suit)
    tube([(0,-.335,0),(0,-.287,0)],.056,suit,18)
    part('Shoulder'+side,(x,1.46,0))
    ball((0,-.045,0),(.093,.106,.106),graphite)
    loft([(-.102,.098,.117),(-.065,.105,.128),(.003,.101,.121),(.047,.079,.092),(.069,.044,.051)],titanium,16,.82)
    loft([(-.099,.1,.119),(-.086,.103,.124)],gold,16,.82)
    for k in range(3):
        h=-.041+k*.014
        tube([(s*.04,h-.006,.119),(s*.074,h,.106),(s*.088,h+.01,.082)],.003,graphite)
    for i in range(2):
        y=-.114-i*.063
        loft([(y-.052,.075,.08),(y-.038,.082,.089),(y,.086,.093)],steel if i else titanium,16)
    for xx,r,m in [(.102,.054,graphite),(.111,.039,gold),(.119,.03,steel),(.122,.017,amber)]:
        tube([(s*(xx-.017),-.042,0),(s*xx,-.042,0)],r,m,24)
    tube([(0,-.235,0),(0,-.293,0)],.065,graphite,16)
    ball((0,-.301,0),(.066,.072,.072),steel)
    part('Forearm'+side,(x,1.149,0))
    loft([(-.272,.04,.041),(-.25,.046,.048),(-.202,.048,.052),(-.11,.062,.067),(-.047,.063,.071),(.024,.055,.057)],suit)
    loft([(-.287,.039,.039),(-.26,.042,.042)],satin)
    for k in range(3):
        ball((s*(.045+k*.002),-.237+k*.017,0),(.003,.005,.005),gold,8,5)
    part('Bracer'+side,(x,1.149,0))
    loft([(-.27,.048,.05),(-.22,.058,.06),(-.074,.078,.084),(-.026,.067,.077)],graphite,16)
    loft([(-.202,.06,.066),(-.191,.062,.068),(-.066,.081,.087),(-.048,.079,.086)],titanium,12,.84)
    for h in [-.222,-.253]:
        loft([(h-.012,.056,.059),(h,.058,.061)],gold,16)
    for j in range(3):
        h=-.076-j*.019
        tube([(s*.009,h,.086-j*.003),(s*.043,h-.012,.076-j*.003)],.003,graphite)
    tube([(s*.066,-.186,0),(s*.086,-.072,0)],.011,steel)
    tube([(s*.076,-.182,0),(s*.096,-.077,0)],.004,amber)
    part('Hand'+side,(x,.87,0))
    ball((0,-.038,.004),(.048,.065,.028),boot)
    for i in range(4):
        u=(i-1.5)*.021
        l=[.061,.079,.083,.073][i]
        tube([(u,-.069,0),(u,-.088,-.005),(u,-.072-l*.77,.011),(u,-.072-l,.027)],
             [.012,.011,.01,.0075],boot,9)
        ball((u,-.077,-.012),(.011,.013,.01),steel,8,6)
    tube([(-s*.035,-.028,.002),(-s*.055,-.052,.014),(-s*.053,-.08,.033)],[.016,.014,.01],boot)
    part('Gauntlet'+side,(x,.87,0))
    box((0,-.034,-.023),(.078,.062,.02),titanium,.008)
    for i in range(4):
        u=(i-1.5)*.021
        tube([(u,-.079,-.014),(u,-.103,-.012)],.01,gold,8)
    part('Thigh'+side,(s*.096,.964,0))
    loft([(-.47,.063,.066),(-.429,.067,.076),(-.348,.073,.079),(-.235,.081,.089),(-.115,.09,.109),(-.04,.092,.116),(.042,.083,.092)],suit)
    tube([(0,-.422,.075),(0,-.266,.091),(0,-.134,.109)],.002,satin)
    part('Cuissard'+side,(s*.096,.964,0))
    loft([(-.376,.079,.09),(-.342,.083,.096),(-.15,.095,.119),(-.096,.096,.124)],steel,16)
    plate([(s*.067,-.141,.089),(s*.069,-.287,.061),(0,-.376,.103),(-s*.064,-.292,.063),(-s*.071,-.142,.092)],.022,titanium)
    tube([(s*.096,-.134,.029),(s*.087,-.326,.024)],.006,gold)
    loft([(-.421,.071,.082),(-.39,.074,.086)],graphite)
    part('Shin'+side,(s*.096,.522,0))
    loft([(-.445,.061,.078),(-.42,.066,.082),(-.39,.059,.071),(-.373,.062,.069),(-.342,.056,.066),
          (-.27,.058,.066),(-.165,.069,.081,0,-.013),(-.094,.071,.082,0,-.01),(-.016,.067,.077),(.04,.062,.06)],suit)
    ball((0,0,.013),(.068,.073,.067),suit)
    part('Greave'+side,(s*.096,.522,0))
    ball((0,.001,.038),(.079,.082,.072),graphite)
    ball((0,-.004,.088),(.06,.069,.03),titanium)
    tube([(s*.053,0,.026),(s*.086,0,.026)],.038,gold,18)
    loft([(-.409,.068,.08),(-.323,.066,.076),(-.127,.081,.102),(-.081,.074,.087)],graphite,16)
    plate([(-.065,-.099,.056),(0,-.114,.102),(.065,-.099,.056),(.045,-.331,.061),(0,-.393,.079),(-.045,-.331,.061)],.012,titanium)
    tube([(0,-.141,.115),(0,-.335,.099)],.004,amber)
    part('Foot'+side,(s*.096,.08,0))
    loft([(-.08,.061,.142,0,.059),(-.069,.065,.148,0,.059),(-.052,.064,.148,0,.059)],rubber,24,.75)
    loft([(-.052,.063,.148,0,.059),(-.028,.064,.143,0,.057),(-.012,.061,.128,0,.052),(.005,.054,.084,0,.012),(.059,.047,.061,0,0)],boot,24,.74)
    for j in range(4):
        tube([(-.032,.022-j*.008,.051+j*.015),(.032,.022-j*.008,.055+j*.015)],.002,steel)
    tube([(s*.063,-.052,-.015),(s*.063,-.052,.123)],.0026,gold)

# The frontal portrait only supplies colour. A closed skull, projecting
# nose, zygomatic arches and chin retain a silhouette during the orbit.
part('Head',(0,1.552,0))
rows=[]
contour=[(.033,.06,.067),(.10,.166,.183),(.19,.208,.214),(.28,.211,.233),
         (.36,.198,.232),(.42,.188,.224),(.49,.169,.205),(.542,.164,.178),
         (.578,.151,.157),(.61,.116,.127),(.641,.065,.09),(.651,.015,.025)]
for j in range(63):
    v=.034+.616*j/62
    k=next(i for i in range(len(contour)-1) if contour[i+1][0]>=v)
    a,b=contour[k:k+2]
    w,d=[a[i]+(b[i]-a[i])*(v-a[0])/(b[0]-a[0]) for i in (1,2)]
    row=[]
    for i in range(88):
        ang=tau*i/88
        x=w*sin(ang)
        z=d*cos(ang)+.097*max(0,(v-.44)/.21)
        def bump(u,h,b,r):return exp(-((abs(x)-u)/b)**2-((v-h)/r)**2)
        if cos(ang)>0:
            z+=min(1,cos(ang)*3)*(.046*bump(0,.448,.025,.065)+.046*bump(0,.49,.032,.022)
                +.015*bump(.03,.487,.02,.02)-.014*bump(.076,.389,.038,.025)
                +.017*bump(.075,.359,.067,.02)+.022*bump(.112,.445,.049,.043)
                +.024*bump(0,.55,.069,.032)+.04*bump(0,.613,.063,.029))
        row.append((x*.457,(.665-v)*.457,(z-.009)*.457))
    rows.append(row)
shell(rows,face)
part('Haircut',(0,1.552,0))
# Flow over the cranium in small groups from the temple to the nape.
ball((0,.207,-.024),(.096,.081,.099),hair,32,18)
ball((0,.141,-.058),(.086,.08,.066),hair,28,16)
for j in range(104):
    q=(j/103-.5)*2
    r=sqrt(1-q*q*.95)
    x=q*.095
    tuft=.008*sin(12*q)+.006*cos(q*19)+rnd.uniform(-.003,.003)
    lift=.103+tuft-.016*q
    path=[]
    for i in range(16):
        f=i/15
        a=-.04+3.68*f
        sweep=r*(.036*sin(2.2*pi*f-.22)+.006*sin(q*14+f*10))
        path.append((x+sweep,.172+r*lift*sin(a)+(.025*r+.004)*max(0,cos(a)), -.016+r*.115*cos(a)))
    path[0]=(x-.012*r,.176+.022*r+tuft*.4,.089*r)
    path[1]=(path[1][0],path[1][1]+.01,path[1][2])
    tube(path,[.001,.008,.012,.013,.012,.013,.011,.01,.01,.011,.01,.009,.009,.008,.005,.001],tip if j%6==1 else hair,6)
for j in range(25):
    q=(j-12)/12
    x=.081*q
    r=sqrt(1-.8*q*q)
    path=[]
    for i in range(12):
        t=i/11
        a=pi*t
        path.append((x+.036*r*sin(a-.55),.199+r*(.086*sin(a)+.012*cos(j*2.7)+.024*t),.066*r*cos(a)+.037*r))
    tube(path,[.001,.005,.008,.008,.008,.007,.007,.006,.006,.005,.004,.001],hair if j%4 else tip,6)
for s,side in ((1,'L'),(-1,'R')):
    part('Ear'+side,(0,1.552,0))
    ball((s*.086,.116,-.008),(.012,.029,.019),skin)
    ball((s*.094,.118,-.007),(.004,.016,.01),skin)
    part('Audio'+side,(0,1.552,0))
    for x,r,m in [(.102,.041,graphite),(.108,.033,gold),(.113,.029,steel),(.115,.023,titanium),(.118,.01,amber)]:
        tube([(s*(x-.012),.117,-.002),(s*x,.117,-.002)],r,m,24)
    tube([(s*.097,.115,-.025),(s*.086,.116,-.081),(s*.044,.114,-.113)],.008,gold)
    tube([(s*.099,.102,-.02),(s*.078,.095,-.08),(s*.023,.094,-.119)],.006,steel)
    tube([(s*.099,.097,.022),(s*.073,.054,.064),(s*.043,.033,.08)],.009,steel)

# Desk, articulated monitor supports, keyboard, mouse, chair.
part('Console',(0,0,2.7))
box((0,.715,.694),(2.24,.058,.804),graphite,.025)
box((0,.748,.694),(2.25,.012,.81),steel,.005)
box((0,.754,.694),(2.236,.008,.797),liner,.003)
box((0,.712,.288),(2.17,.007,.009),violet)
box((0,.711,.28),(.235,.044,.014),graphite)
badge(0,.709,.269,.024)
for s in (-1,1):
    box((s*1.12,.719,.69),(.013,.009,.77),amber)
    for z in (.411,.99):
        tube([(s*.996,.045,z),(s*.908,.703,z)],[.044,.056],graphite,8)
        tube([(s*1.037,.091,z),(s*.96,.67,z)],.006,gold)
    box((s*.99,.03,.69),(.139,.052,.77),steel,.021)
    for j in range(6):
        box((s*(.961+j*.019),.761,.39),(.007,.006,.136),gold if j==0 else graphite)
    tube([(s*.18,.82,.99),(s*.43,1.093,.99),(s*.763,1.094,.852)],.027,steel)
    tube([(s*.41,1.08,.98),(s*.495,.931,.971),(s*.761,.911,.89),(s*.79,1.047,.852)],.005,rubber)
    box((s*.978,.906,.535),(.125,.286,.153),graphite,.024)
    for y,r in [(.954,.027),(.84,.046)]:
        for i,m in enumerate([steel,liner,gold,rubber]):
            z=.464-i*.004
            tube([(s*.978,y,z),(s*.978,y,z-.006)],r*(1-i*.177),m,20)
box((0,.771,.974),(.35,.03,.21),steel)
box((0,1.012,.98),(.102,.505,.06),graphite)
box((0,1.03,.944),(.012,.43,.01),violet)
box((0,.76,.53),(1.044,.005,.378),pad)
box((.045,.775,.504),(.48,.026,.173),steel,.009)
box((.045,.792,.504),(.472,.009,.165),violet)
for j in range(6):
    for i in range(17):
        if j==0 and 5<=i<=9:continue
        box((-.168+i*.0266,.803,.439+j*.026),(.024,.014,.022),key if (j+i)%9 else titanium,.003)
box((.018,.803,.439),(.13,.014,.023),key)
part('Mouse',(-.31,.78,3.225))
ball((0,0,0),(.04,.023,.066),boot)
tube([(0,.023,.021),(0,.021,.047)],.005,amber)
part('Seat',(0,0,2.7))
for j in range(5):
    a=j*tau/5
    x,z=.319*sin(a),.319*cos(a)
    tube([(0,.138,0),(x,.068,z)],[.031,.02],steel)
    ball((x,.037,z),(.033,.036,.038),rubber,12,8)
tube([(0,.12,0),(0,.438,0)],.05,graphite,20)
tube([(0,.14,0),(0,.32,0)],.058,steel)
box((0,.432,.005),(.535,.1,.482),graphite,.041)
box((0,.478,.029),(.512,.074,.461),pad,.035)
loft([(.419,.186,.039,0,-.191),(.56,.234,.053,0,-.173),(.737,.226,.059,0,-.189),
    (.901,.197,.057,0,-.201),(1.021,.239,.062,0,-.205),(1.093,.218,.048,0,-.21),
    (1.166,.147,.05,0,-.222),(1.264,.132,.047,0,-.231),(1.296,.095,.044,0,-.233)],boot,24,.61)
for s in (-1,1):
    line=[(s*.179,.503,-.212),(s*.202,.657,-.223),(s*.165,.894,-.246),(s*.212,1.021,-.233),
          (s*.137,1.136,-.246),(s*.111,1.243,-.255)]
    tube(line,.016,steel)
    tube([(x,y,z-.016) for x,y,z in line],.004,violet)
    tube([(s*.22,.425,0),(s*.28,.555,0),(s*.28,.672,.05)],.021,steel)
    box((s*.28,.663,.07),(.064,.037,.253),pad)
for j in range(6):
    box((0,.596+j*.06,-.255),(.272-j*.007,.036,.021),graphite,.007)
for s in (-1,1):
    plate([(0,.974,-.273),(s*.11,1.126,-.273),(s*.061,1.109,-.273)],-.004,gold)
plate([(-.032,1.11,-.274),(.032,1.11,-.274),(0,1.044,-.274)],-.006,amber)
for j in range(3):
    s=j-1
    part('Panel'+str(j),(s*.696,1.137,2.7+(.74 if s else .893)))
    w=.687 if s else .804
    box((0,0,.022),(w,.465,.05),steel,.013)
    box((0,0,.004),(w-.005,.462,.024),liner,.009)
    box((0,.001,-.008),(w-.026,.427,.003),glass,.001)
    box((0,-.221,-.011),(.057,.003,.003),amber)
    box((0,0,.058),(w*.64,.22,.038),graphite)
    box((0,0,.083),(.067,.186,.034),steel)
    for i in range(10):
        box((.09+.011*i,.025,.078),(.005,.096,.008),rubber,.001)
    box((0,.171,.048),(w*.72,.004,.005),violet)
    if s:
        for k in range(5):
            box((.09*s,.239+k*.011,.013),(.032,.009,.017),gold)

for name,(pivot,vertices,faces,slots) in parts.items():
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    names=list(dict.fromkeys(m for m,_ in slots))
    for m in names:mesh.materials.append(materials[m])
    for poly,(m,smooth) in zip(mesh.polygons,slots):
        poly.material_index=names.index(m)
        poly.use_smooth=smooth
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.location=to_blender(pivot)
    if name.startswith('Panel'):obj.rotation_euler.z=(int(name[-1])-1)*.469
bpy.ops.export_scene.gltf(filepath=str(base/'src/gold/studio.glb'),export_format='GLB',export_texcoords=False,export_tangents=False,export_animations=False)
bpy.ops.wm.save_as_mainfile(filepath=str(base/'artwork/Studio.blend'),compress=True)
