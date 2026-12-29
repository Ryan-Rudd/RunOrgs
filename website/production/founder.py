"""RunOrgs | Founder studio. Blender 5.x, SI metres, +Z vertical.
Build: blender -b --factory-startup --python-exit-code 1 -P founder.py [-- preview]
Exports GLB with named pivots and an editable .blend containing studio lighting.
"""
from pathlib import Path
import bpy, struct, random, math, sys, json, zlib
from collections import defaultdict
from mathutils import Vector as V, Quaternion as Q, Matrix as M
from math import cos,sin,pi,sqrt,radians as rad

PROD=Path(__file__).parent
TARGET=PROD.parent/'public/models/founder.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.unit_settings.system='METRIC'
scene.unit_settings.scale_length=1
rng=random.Random(9301)
rand=rng.uniform
up=V((0,0,1)); X=V((1,0,0)); Y=V((0,1,0))
palette={
    'Oak':('D8B083',0,.43),'Endgrain':('CA9C69',0,.5),
    'Enamel':('F4F1E9',.07,.4),'Trim':('B1AEA6',.26,.38),
    'Chrome':('DEE0E0',.965,.14),'Silver':('CCCDCE',.74,.32),
    'Gunmetal':('515153',.75,.28),'Rubber':('222225',.08,.55),
    'Graphite':('373638',.1,.6),'Shadow':('111113',0,.7),
    'Weave':('DC5012',0,.83),'Piping':('EF702E',0,.8),
    'Edge':('A63311',0,.9),'GlassScreen':('F3EEE4',.01,.21),
    'BulbLit':('FFF5D7',0,.23),'Clay':('EFE9DB',0,.48),
    'Coffee':('2B1C16',.0,.22),'Paper':('FFFDF4',0,.85),
    'Card':('DBD5C3',0,.75),'Leather':('424442',.0,.76),
    'Cognac':('A75126',.0,.5),'Cedar':('9F643A',0,.61),
    'Rubric':('696A65',0,.68),'Bark':('66513A',0,.96),
    'Earth':('40332B',0,.98),'Pebble':('999381',0,.8),
    'Laurel':('525C35',0,.72),'Olive':('6D7547',0,.74),'Myrtle':('38472A',0,.8),
    'Keycaps':('FAF8F1',0,.54),
}
def lin(s):
    return tuple(pow((c/255+.055)/1.055,2.4) if c>10 else c/3294.6 for c in bytes.fromhex(s))
materials={}
for name,(color,metal,rough) in palette.items():
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    m.diffuse_color=(*lin(color),1)
    m.metallic=metal;m.roughness=rough
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=(*lin(color),1)
    bs.inputs['Metallic'].default_value=metal
    bs.inputs['Roughness'].default_value=rough
    if name in ['GlassScreen','BulbLit']:
        bs.inputs['Emission Color'].default_value=m.diffuse_color
        bs.inputs['Emission Strength'].default_value=.25 if name=='GlassScreen' else .6
    if name in ['Weave','Oak','Endgrain']:
        nodes=m.node_tree.nodes;links=m.node_tree.links
        geo=nodes.new('ShaderNodeTexCoord')
        mix=nodes.new('ShaderNodeMixRGB');mix.blend_type='MULTIPLY'
        mix.inputs[0].default_value=.45
        mix.inputs[1].default_value=m.diffuse_color
        mapping=nodes.new('ShaderNodeVectorMath');mapping.operation='MULTIPLY'
        mapping.inputs[1].default_value=((1,1,1) if name=='Weave' else (.034,3,3))
        links.new(geo.outputs['Object'],mapping.inputs[0])
        texture=nodes.new('ShaderNodeTexNoise')
        texture.inputs['Scale'].default_value=680 if name=='Weave' else 62
        texture.inputs['Detail'].default_value=3
        links.new(mapping.outputs[0],texture.inputs[0])
        links.new(texture.outputs[0],mix.inputs[2]);links.new(mix.outputs[0],bs.inputs['Base Color'])
        bump=nodes.new('ShaderNodeBump')
        bump.inputs['Strength'].default_value=.26
        bump.inputs['Distance'].default_value=.00058 if name=='Weave' else .00012
        links.new(texture.outputs[0],bump.inputs['Height']);links.new(bump.outputs['Normal'],bs.inputs['Normal'])
        if name=='Weave':
            bs.inputs['Sheen Weight'].default_value=.17
    materials[name]=m

class Mesh:
    def __init__(self):
        self.points=[];self.faces=[];self.names=[];self.uv=[]
    def pt(self,x,uv=(.001,.001)):
        self.points.append(V(x)); self.uv.append(uv)
        return len(self.points)-1
    def face(self,m,*ind):
        self.faces.append(ind);self.names.append(m)
    def join(self,m,a,b,closed=True,reverse=False):
        for i in range(len(a) if closed else len(a)-1):
            j=(i+1)%len(a)
            ids=(a[i],a[j],b[j],b[i])
            self.face(m,*(ids[::-1] if reverse else ids))

groups={};pivots={}
def group(name,pivot=(0,0,0)):
    global mesh
    pivots[name]=V(pivot)
    mesh=groups.setdefault(name,Mesh())

def slab(c,d,m,r=.001,bev=None,n=2,rot=None,uv=None):
    # Rounded rectangle, with optional rolled edge and planar cap normals.
    c=V(c);w,h,d=[x/2 for x in d]
    r=min(r,w*.999,h*.999)
    b=min(r*.89,d*.94,bev if bev!=None else min(.002,r*.65))
    rings=[]
    for a,sign in [(b,-1),(b*.28,-1),(0,-1),(0,1),(b*.28,1),(b,1)] if b else [(0,-1),(0,1)]:
        z=(d-b+(b if a==b else .68*b if a else 0))*sign
        row=[]
        for j in range(4):
            for k in range(n+1):
                t=(j+k/n)*pi/2
                x=(w-r)*[1,-1,-1,1][j]+(r-a)*cos(t)
                y=(h-r)*[1,1,-1,-1][j]+(r-a)*sin(t)
                p=V((x,y,z))
                tex=uv(x/w,y/h) if sign==1 and uv else (.001,.001)
                row.append(mesh.pt(c+(rot@p if rot else p),tex))
        if rings: mesh.join(m,rings[-1],row)
        rings.append(row)
    for sign,ring in [(-1,rings[0]),(1,rings[-1])]:
        if not b: ring=[mesh.pt(mesh.points[i],mesh.uv[i]) for i in ring]
        mesh.face(m,*(ring if sign==1 else ring[::-1]))

def tube(path,r,m,n=8,cap=True):
    path=list(map(V,path));prev=[];ex=None
    for k,p in enumerate(path):
        axis=(path[min(k+1,len(path)-1)]-path[max(k-1,0)]).normalized()
        if ex is None: ex=axis.orthogonal().normalized()
        ey=axis.cross(ex).normalized(); ex=ey.cross(axis).normalized()
        radius=r[k] if isinstance(r,(tuple,list)) else r
        ring=[mesh.pt(p+(ex*cos(j*2*pi/n)+ey*sin(j*2*pi/n))*radius) for j in range(n)]
        if prev:mesh.join(m,prev,ring)
        elif cap:mesh.face(m if isinstance(m,str) else m[0],*ring[::-1])
        prev=ring
    if cap:mesh.face(m,*prev)
def rod(a,b,r,m,n=8):tube([a,b],r,m,n)
def lathe(c,profile,m,n=20,axis=up,cap=True):
    axis=V(axis).normalized();ex=axis.orthogonal().normalized();ey=axis.cross(ex).normalized()
    row=[]
    for i,(z,r) in enumerate(profile):
        ring=[mesh.pt(V(c)+axis*z+(ex*cos(t*2*pi/n)+ey*sin(t*2*pi/n))*r) for t in range(n)]
        if row:mesh.join(m if isinstance(m,str) else m[i-1],row,ring)
        elif cap:mesh.face(m if isinstance(m,str) else m[0],*ring[::-1])
        row=ring
    if cap:mesh.face(m if isinstance(m,str) else m[-1],*row)
def oval(c,d,m,n=12,v=7,rot=None):
    prev=[]
    for i in range(v+1):
        a=-pi/2+i*pi/v
        row=[]
        for j in range(n):
            ang=j*2*pi/n
            p=V((d[0]*cos(a)*cos(ang),d[1]*cos(a)*sin(ang),d[2]*sin(a)))
            row.append(mesh.pt(V(c)+(rot@p if rot else p)))
        if prev:mesh.join(m,prev,row)
        prev=row
def rz(a):return M.Rotation(a,3,'Z')
def rx(a):return M.Rotation(a,3,'X')
def ry(a):return M.Rotation(a,3,'Y')
def bez(a,b,c,d,n=8):
    return [(1-i/n)**3*V(a)+3*i/n*(1-i/n)**2*V(b)+3*(i/n)**2*(1-i/n)*V(c)+(i/n)**3*V(d) for i in range(n+1)]

# Desk, visible continuous tube bends with black feet and rails
group('Desk')
slab((0,0,.724),(1.65,.78,.032),'Oak',.015,.0045,5)
for sign in [-1,1]:
    x=sign*.752
    path=[(x,-.325,.013)]
    for i in range(7):
        t=pi/2*i/6
        path.append((x,-.267-.058*cos(t),.634+.058*sin(t)))
    path.extend([(x,-y,z) for (x,y,z) in path[::-1]])
    tube(path,.016,'Chrome',16)
    for y in [-.325,.325]:
        lathe((x,y,0),[(0,.014),(.002,.017),(.017,.017),(.02,.015)],'Rubber',14)
        slab((sign*.718,y*.72,.695),(.074,.048,.023),'Chrome',.006,.002)
        rod((sign*.696,y*.72,.68),(sign*.696,y*.72,.69),.006,'Gunmetal')
    rod((-.753,sign*.231,.681),(.753,sign*.231,.681),.012,'Silver',12)
# Pedestal and individual slides
px=.496
group('Pedestal')
slab((px,.005,.068),(.338,.504,.095),'Trim',.016,.005)
slab((px,.005,.343),(.383,.538,.578),'Enamel',.016,.006,4)
slab((px,-.265,.343),(.363,.012,.553),'Graphite',.003,0)
for x in [px-.142,px+.142]:
    for y in [-.20,.20]:
        rod((x,y,.001),(x,y,.03),.023,'Rubber')
for i,(z,h,name) in enumerate([(.548,.142,'DrawerTop'),(.401,.141,'DrawerMiddle'),(.201,.245,'DrawerBottom')]):
    group(name,(px,-.28,z))
    slab((px,-.284,z),(.369,h,.028),'Enamel',.009,.003,3,rx(pi/2))
    slab((px,-.2982,z+h*.5-.028),(.202,.012,.002),'Graphite',.005,0,2,rx(pi/2))
    slab((px,-.301,z+h*.5-.023),(.207,.008,.008),'Silver',.003,.001)
    slab((px,.135,z-.004),(.335,.008,h-.024),'Trim',.002,0)
    for side in [-1,1]:
        slab((px+side*.168,-.066,z-.005),(.008,.410,h-.024),'Trim',.002,0)
    slab((px,-.066,z-h/2+.012),(.34,.41,.008),'Trim',.002,0)
    if i==0:
        slab((px,-.092,z-.016),(.321,.347,.076),'Graphite',.005,0)
        for k in range(6):
            rod((px-.12,-.2+k*.015,z+.027),(px+.068,-.2+k*.015,z+.027),.005,['Cedar','Silver','Graphite'][k%3],6)
    elif i==1:
        slab((px,-.08,z),(.262,.34,.074),'Paper',.002,0)
    else:
        for k in range(11):
            slab((px,-.24+k*.024,z),(.319,.011,.204),'Card',.003,0)
            slab((px+.086*(k%3-1),-.24+k*.024,z+.103),(.062,.01,.022),'Cognac' if k==2 else 'Rubric',.002,0)

# Polished 5-star base, double-wheel casters, pneumatic cylinder
C=V((-.1,-.805,0))
group('ChairBase',C)
for j in range(5):
    a=j*2*pi/5+.34
    radial=V((cos(a),sin(a),0));cross=up.cross(radial)
    p=C+radial*.307
    for side in [-1,1]:
        lathe(p+cross*side*.013+up*.028,[(-.01,.023),(-.007,.028),(.007,.028),(.01,.024)],'Rubber',12,cross)
        rod(p+up*.028,p+up*.028+cross*side*.024,.011,'Graphite',10)
    rod(p+up*.035,p+up*.087,.014,'Gunmetal',10)
    row=[]
    for dist,z,w,h in [(.025,.117,.032,.021),(.12,.113,.024,.016),(.269,.089,.019,.014),(.303,.085,.018,.015),(.32,.08,.009,.01)]:
        ring=[]
        for t in range(10):
            ang=t*2*pi/10
            ring.append(mesh.pt(C+dist*radial+cross*w*cos(ang)+up*(z+h*sin(ang))))
        if row:mesh.join('Chrome',row,ring)
        row=ring
    mesh.face('Chrome',*row)
lathe(C,[(.086,.042),(.092,.055),(.125,.055),(.141,.039),(.16,.033),(.272,.033),(.277,.031)],'Chrome')
lathe(C,[(.267,.034),(.281,.034),(.284,.029)],'Graphite')
rod(C+up*.272,C+up*.41,.023,'Silver',18)
group('Chair',C)
slab(C+up*.39,(.265,.21,.048),'Gunmetal',.032,.009)
rod(C+up*.384,C+V((.228,-.019,.33)),.006,'Chrome')
slab(C+V((.218,-.018,.331)),(.052,.084,.019),'Rubber',.019,.008)
# Swept upholstery shell. Height and curves vary with azimuth from the back to the arm tips.
def shell(a,pad,zfrac):
    t=abs(a)/2.17
    s=sin(a);c=cos(a)
    lip=.921-.28*(t*t*(3-2*t))**1.64
    z=.409+(lip-.409)*zfrac
    w=.243+.041*zfrac+.018*t+.028*pad
    depth=.21+.083*zfrac+.034*pad
    return C+V((w*s,-depth*c-.01+.071*t**4,z))
profile=[(-1,.14),(-.98,.062),(-.76,.016),(-.43,0),(.38,0),(.75,.02),(.97,.066),(1.075,.18),(1.13,.73),(.989,.925),(.71,.977),(.27,1),(-.35,.998),(-.76,.97),(-1,.918),(-1.12,.81),(-1.11,.33)]
angles=[-2.17+4.34*i/44 for i in range(45)]
last=[]
for a in angles:
    row=[]
    taper=1-.56*max(0,(abs(a)-1.97)/.2)**2
    for pad,z in profile:row.append(mesh.pt(shell(a,pad*taper,(z-.5)*(.88+.12*taper)+.5)))
    if last: mesh.join('Weave',last,row)
    else: mesh.face('Weave',*row[::-1])
    last=row
mesh.face('Weave',*row)
for pad,frac,r,mat in [(.79,.968,.0028,'Piping'),(.88,.043,.0017,'Edge')]:
    tube([shell(a,pad*(1-.56*max(0,(abs(a)-1.97)/.2)**2),(.88+.12*(1-.56*max(0,(abs(a)-1.97)/.2)**2))*(frac-.5)+.5) for a in angles],r,mat,6)
# Rounded seat cushion, compressed centre and piping
row=[]
for z,rho in [(.395,.68),(.402,.87),(.418,.97),(.444,1),(.475,.985),(.495,.92),(.507,.76),(.503,.49),(.497,.22)]:
    ring=[];path=[]
    for j in range(40):
        a=j*2*pi/40
        def squircle(x):return math.copysign(abs(x)**.76,x)
        p=C+V((rho*.257*squircle(cos(a)),.055+rho*.225*squircle(sin(a)),z))
        path.append(p);ring.append(mesh.pt(p))
    if row:mesh.join('Weave',row,ring)
    else:mesh.face('Weave',*ring[::-1])
    if z==.475:tube(path+[path[0]],.0024,'Piping',6,False)
    row=ring
mesh.face('Weave',*row)
for i,p in enumerate(mesh.points):mesh.points[i]=C+rz(rad(7))@(p-C)

# A real 16:9 screen mesh with UV mapping, centered relative to a slim polished stand
group('Monitor',(0,.224,1.072))
slab((0,.216,.748),(.222,.164,.015),'Silver',.012,.003,3)
slab((0,.269,.896),(.075,.022,.285),'Silver',.009,.004)
rod((-.056,.26,1.006),(.056,.26,1.006),.025,'Gunmetal',16)
slab((0,.239,1.072),(.625,.364,.027),'Silver',.014,.004,4,rx(pi/2))
slab((0,.2253,1.072),(.621,.36,.002),'Shadow',.011,.0006,4,rx(pi/2))
slab((0,.2238,.898),(.62,.013,.002),'Graphite',.002,0,2,rx(pi/2))
group('Screen',(0,.224,1.072))
mesh.face('GlassScreen',*[mesh.pt((x*.299,.224,1.072+z*.1681875),((x+1)/2,(1-z)/2)) for x,z in [(-1,-1),(1,-1),(1,1),(-1,1)]])
# Keyboard and staggered keys
group('Keyboard',(0,-.192,.74))
slab((0,-.192,.745),(.33,.119,.01),'Silver',.008,.002,4)
slab((0,-.192,.75),(.324,.112,.004),'Trim',.006,.001)
# A tiny all-original atlas of individual legends. Blank 0 is reused on unprinted surfaces.
glyphs=['01110100011001110101110011000101110','00100011000010000100001000010001110','01110100010000100110010001000011111','11110000010000101110000010000111110','00010001100101010010111110001000010','11111100001111000001000011000101110','01110100001000011110100011000101110','11111000010001000100010000100001000','01110100011000101110100011000101110','01110100011000101111000010000101110',
'01110100011000111111100011000110001','11110100011000111110100011000111110','01111100001000010000100001000001111','11110100011000110001100011000111110','11111100001000011110100001000011111','11111100001000011110100001000010000','01111100001000010111100011000101111','10001100011000111111100011000110001','01110001000010000100001000010001110','00001000010000100001000011000101110','10001100101010011000101001001010001','10000100001000010000100001000011111','10001110111010110101100011000110001','10001110011010110011100011000110001','01110100011000110001100011000101110','11110100011000111110100001000010000','01110100011000110001101011001001101','11110100011000111110101001001010001','01111100001000001110000010000111110','11111001000010000100001000010000100','10001100011000110001100011000101110','10001100011000110001100010101000100','10001100011000110101101011010101010','10001100010101000100010101000110001','10001100010101000100001000010000100','11111000010001000100010001000011111']
labels='0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ '
def pngchunk(kind,data):
    return struct.pack('>I',len(data))+kind+data+struct.pack('>I',zlib.crc32(kind+data))
pixels=bytearray([255]*(256*256))
for g,glyph in enumerate(glyphs):
    for k,ch in enumerate(glyph):
        if ch=='1':
            pixels[(g//8*32+12+k//5)*256+g%8*32+14+k%5]=77
atlas=b'\x89PNG\r\n\x1a\n'+pngchunk(b'IHDR',struct.pack('>2I5B',256,256,8,0,0,0,0))+pngchunk(b'IDAT',zlib.compress(b''.join(b'\0'+pixels[j*256:(j+1)*256] for j in range(256)),9))+pngchunk(b'IEND',b'')
group('Keys',(0,-.192,.753))
for row,letters in enumerate(['               ',' 1234567890   ',' QWERTYUIOP   ',' ASDFGHJKL   ',' ZXCVBNM    ','       ']):
    wide=[1]*len(letters)
    if row in [1,2,3,4]:
        wide[0]=[1,1,1.5,1.8,2.3][row];wide[-1]=15-sum(wide[:-1])
    if row==5:wide=[1.5,1.5,1.6,5.6,1.6,1.6,1.6]
    left=-.158
    for j,(char,weight) in enumerate(zip(letters,wide)):
        w=.316/15*weight
        slot=labels.index(char)
        x=left+w*.5;y=-.2385+(.0185*(5-row))
        if char in 'ETN':group('Key'+char,(x,y,.754))
        slab((x,y,.754),(w-.002,.0166,.0049),'Keycaps',.002,.00075,1,uv=lambda u,v:((slot%8+.5+u*.47)/8,(slot//8+.5-v*.47)/8))
        group('Keys',(0,-.192,.753))
        left+=w
group('Mouse',(.242,-.192,.742))
oval((.242,-.192,.752),(.032,.056,.012),'Graphite',16,7)
oval((.242,-.192,.759),(.033,.056,.021),'Enamel',20,10)
rod((.242,-.176,.779),(.242,-.14,.768),.0009,'Trim',6)
rod((.24,-.172,.776),(.244,-.172,.776),.007,'Rubber',12)

# Anglepoise lamp. Parallel arms, exposed springs and moving metal head.
L=V((.699,.201,.74))
group('Lamp',L)
lathe(L,[(0,.086),(.002,.096),(.011,.097),(.019,.09),(.029,.05),(.032,.023),(.039,.014)],'Chrome',24)
rod(L+up*.024,L+up*.099,.0115,'Gunmetal',12)
rod(L+V((0,-.061,.024)),L+V((0,-.061,.034)),.008,'Rubber',10)
a=L+up*.09;b=L+V((.125,.016,.346));c=L+V((-.144,-.088,.579))
for i,p in enumerate([a,b,c]):
    rod(p-Y*.026,p+Y*.026,.019,'Chrome',14)
    rod(p-Y*.031,p+Y*.031,.011,'Graphite',10)
    rod(p-Y*.032,p-Y*.03,.006,'Silver',8)
for p,q in [(a,b),(b,c)]:
    t=(q-p).normalized();perp=t.cross(Y).normalized();t2=t.cross(perp)
    for side in [-1,1]:
        v=Y*.015*side
        rod(p+v,q+v,.0063,'Chrome',10)
        v2=v+.026*perp
        rod(p+v2,q+v2,.0035,'Gunmetal',8)
        rod(p+v,p+v2,.005,'Silver')
        rod(q+v,q+v2,.005,'Silver')
    spring=[p+(q-p)*(.14+.48*j/70)+perp*(.014+.005*cos(j*1.35))+t2*(.005*sin(j*1.35)) for j in range(71)]
    tube(spring,.00145,'Chrome',4)
    rod(p,spring[0],.0016,'Gunmetal')
    rod(spring[-1],q,.0016,'Gunmetal')
ax=V((-.46,-.49,-.84)).normalized()
c+=ax*.018
lathe(c,[(-.028,.012),(-.016,.022),(.033,.023),(.039,.035),(.055,.046),(.067,.067),(.098,.092),(.126,.10),(.137,.101),(.141,.096),(.138,.094),(.11,.087),(.059,.04),(.057,.021)],['Graphite','Silver','Chrome','Chrome','Chrome','Chrome','Chrome','Chrome','Chrome','Enamel','Enamel','Enamel','Enamel'],28,ax)
group('Bulb',c+ax*.117)
oval(c+ax*.117,(.033,.033,.035),'BulbLit',14,8)

# Olive tree, branched trunk and lanceolate leaves with a raised spine.
P=V((-1.166,-.098,0))
group('Planter',P)
lathe(P,[(.002,.108),(.005,.12),(.012,.131),(.024,.135),(.303,.151),(.332,.15),(.339,.146),(.34,.14),(.335,.134),(.308,.132)],'Clay',34)
rod(P+up*.305,P+up*.314,.134,'Earth',26)
for i in range(28):
    a=rand(0,2*pi);r=rand(.015,.121)
    oval(P+V((cos(a)*r,sin(a)*r,.313)),(rand(.006,.014),rand(.005,.013),rand(.003,.008)),'Pebble' if i%3==0 else 'Bark',5,3)
group('Tree',P+up*.34)
trunk=bez(P+up*.305,P+V((.011,.041,.52)),P+V((-.047,.045,.618)),P+V((.018,.007,.878)),11)
tube(trunk,[.021-.011*k/11 for k in range(12)],'Bark',11)
for i in range(5):
    a=i*2*pi/5
    tube([P+V((cos(a)*.056,sin(a)*.056,.31)),P+V((cos(a)*.014,sin(a)*.014,.334)),trunk[2]],[.004,.012,.009],'Bark',6)
for j in range(15):
    a=2.39996*j
    origin=trunk[min(11,5+j//2)]
    extent=rand(.195,.305) if j<10 else rand(.04,.2)
    dx=V((cos(a),sin(a),0));dy=up.cross(dx)
    tip=P+dx*extent+up*(rand(.92,1.25) if j<10 else rand(1.16,1.312))
    mid=origin+dx*extent*.62+dy*rand(-.067,.067)+up*(tip.z-origin.z)*.4
    branch=bez(origin,origin.lerp(mid,.85),mid+up*.061,tip,6)
    tube(branch,[.009,.0076,.006,.005,.0038,.0024,.001],'Bark',6)
    for k in [2,3,4,5,6]:
        base=branch[k]
        theta=rand(-1.94,1.94)+a
        out=V((cos(theta),sin(theta),rand(.05,.89))).normalized()
        twig=bez(base,base+.04*out,base+.065*out+up*rand(-.03,.045),base+out*rand(.079,.145)+up*rand(-.02,.08),4)
        tube(twig,[.0028,.0024,.0019,.0013,.0007],'Bark',4)
        for m in range(8):
            root=twig[1+m//2]+out*(m%2)*.009
            t=theta+pi*(m%2-.5)*rand(.26,1.2)
            blade=V((cos(t),sin(t),rand(-.67,1.13))).normalized()
            side=blade.cross(up).normalized()
            roll=rand(-1.4,1.4)
            side=Q(blade,roll)@side
            norm=side.cross(blade).normalized()
            length=rand(.058,.105)
            w=length*rand(.115,.174)
            e=mesh.pt(root)
            f=mesh.pt(root+blade*length*.44-side*w)
            g=mesh.pt(root+blade*length*.46+norm*.005)
            h=mesh.pt(root+blade*length*.44+side*w)
            l=mesh.pt(root+blade*length-up*rand(0,.012))
            mat=rng.choice(['Olive','Laurel','Myrtle','Olive','Laurel'])
            mesh.face(mat,e,h,g); mesh.face(mat,g,h,l)
            mesh.face(mat,e,g,f); mesh.face(mat,g,l,f)

# Preserve the crown without violating the 1.35 metre silhouette.
for leaf in mesh.points:
    if leaf.z>.34: leaf.z=.34+(leaf.z-.34)*.885

# Desk ephemera. Notebook, sketch, sharpened pencils, pen cup and leads.
group('Props')
cup=V((-.505,-.168,.74))
lathe(cup,[(.002,.026),(.006,.038),(.015,.04),(.091,.043),(.095,.041),(.093,.038),(.02,.035)],'Clay',24)
tube([cup+V((-.037-.032*sin(j*pi/12),0,.052+.026*cos(j*pi/12))) for j in range(13)],.0062,'Clay',8)
rod(cup+up*.077,cup+up*.079,.037,'Coffee',24)
tin=V((-.59,.174,.74))
lathe(tin,[(0,.032),(.008,.034),(.105,.034),(.105,.032),(.012,.031)],'Leather',15)
for i in range(6):
    d=V((rand(-.455,.455),rand(-.455,.455),1)).normalized()
    p=tin+up*.054
    lathe(p,[(-.033,.0035),(.094,.0035),(.099,.0035),(.125,.0035)],['Silver' if i%2 else 'Graphite','Chrome','Leather'],7,d)
for i in range(2):
    p=V((-.438,.047,.741+.023*i))
    turn=rz(.13 if i==0 else -.14)
    for z,h,m in [(.001,.002,'Leather' if i==0 else 'Card'),(.01,.016,'Paper'),(.019,.002,'Leather' if i==0 else 'Card')]:
        k=.85 if i else 1
        slab(p+up*z,(.133*k,.192*k,h),m,.006,0,2,turn)
    slab(p+turn@V((.046*k,0,.021)),(.006,.193*k,.001),'Graphite',.0004,0,1,turn)
for i in range(2):
    p=V((.51,-.135,.741+i*.001))
    mat='Paper' if i==1 else 'Card'
    tr=rz(-.2 if i else .06)
    slab(p,(.181,.231,.0008),mat,.001,0,1,tr)
    if not i:continue
    for k in range(9):
        v=rand(.025,.077)
        slab(p+tr@V((-.067+v*.5,.093-.005*k,.00052)),(v,.001,.00012),'Rubric',.00005,0,1,tr)
    for x,y,w,h in [(-.026,-.029,.084,.001),(-.026,-.079,.084,.001),(-.068,-.054,.001,.05),(.016,-.054,.001,.05),(-.018,-.042,.001,.025),(-.042,-.048,.019,.019),(-.003,-.058,.027,.001)]:
        slab(p+tr@V((x,y,.00063)),(w,h,.00014),'Rubric',.00006,0,1,tr)
for i in range(2):
    point=V((.596+.023*i,-.233,.747))
    axis=V((.19+.10*i,1,0)).normalized()
    lathe(point,[(0,.0039),(.009,.0039),(.153,.0039),(.165,.0012),(.168,.0003)],['Silver','Cedar' if i else 'Graphite','Oak','Graphite'],6,axis)
tube(bez((0,.255,1.006),(.05,.25,.71),(.088,.355,.77),(.214,.385,.747),13),.003,'Graphite',6)
tube(bez((.214,.385,.747),(.262,.433,.744),(.266,.299,.465),(.084,.284,.683),15),.003,'Graphite',6)
tube(bez((-.68,.333,.745),(-.761,.162,.744),(-.623,.103,.744),(-.691,.011,.744),16),.002,'Enamel',6)
slab((-.69,.015,.744),(.009,.022,.006),'Trim',.002,0)
# Export: retain named control pivots. Share accessors across primitive groups.
asset={'asset':{'version':'2.0','generator':'RunOrgs Founders Studio'},'scene':0,'scenes':[{'nodes':[]}],'nodes':[],'meshes':[],'materials':[],'buffers':[],'bufferViews':[],'accessors':[]}
bin=bytearray()
def blob(data):
    while len(bin)%4:bin.append(0)
    index=len(asset['bufferViews'])
    asset['bufferViews'].append({'buffer':0,'byteOffset':len(bin),'byteLength':len(data)})
    bin.extend(data)
    return index
def accessor(data,kind):
    index=len(asset['accessors'])
    width={'VEC2':2,'VEC3':3,'SCALAR':1}[kind]
    fmt='H' if width==1 else 'f'
    scalars=data if width==1 else [x for v in data for x in v]
    acc={'bufferView':blob(struct.pack('<'+str(len(scalars))+fmt,*scalars)),'componentType':5123 if width==1 else 5126,'type':kind,'count':len(data)}
    if width==3:
        acc['min']=[min(col) for col in zip(*data)]
        acc['max']=[max(col) for col in zip(*data)]
    asset['accessors'].append(acc)
    return index
asset['images']=[{'bufferView':blob(atlas),'mimeType':'image/png'}]
asset['textures']=[{'source':0}]
for m,(col,metal,rough) in palette.items():
    pbr={'baseColorFactor':[*lin(col),1],'metallicFactor':metal,'roughnessFactor':rough}
    if m=='Keycaps':pbr['baseColorTexture']={'index':0}
    item={'name':m,'pbrMetallicRoughness':pbr}
    if m in ['Olive','Laurel','Myrtle','Weave','Chrome']:item['doubleSided']=True
    asset['materials'].append(item)
def gl(v):return (v.x,v.z,-v.y)
for name,geometry in groups.items():
    m=bpy.data.meshes.new(name+' geometry')
    center=pivots[name]
    m.from_pydata([v-center for v in geometry.points],[],geometry.faces)
    mats=list(dict.fromkeys(geometry.names))
    for mat in mats:m.materials.append(materials[mat])
    for f,n in zip(m.polygons,geometry.names):
        f.material_index=mats.index(n)
        f.use_smooth=True
    if name=='Chair':
        for poly in m.polygons:
            if geometry.names[poly.index]=='Weave' and poly.index<750:poly.flip()
    m.update()
    m.calc_loop_triangles()
    o=bpy.data.objects.new(name,m)
    bpy.context.collection.objects.link(o)
    o.location=center
    attrs={'POSITION':accessor([gl(v.co) for v in m.vertices],'VEC3'),'NORMAL':accessor([gl(v.normal) if v.normal.length>.1 else (0,1,0) for v in m.vertices],'VEC3')}
    if name=='Screen' or 'Keycaps' in mats:
        attrs['TEXCOORD_0']=accessor(geometry.uv,'VEC2')
        layer=m.uv_layers.new()
        for loop in m.loops:
            u,v=geometry.uv[loop.vertex_index]
            layer.data[loop.index].uv=(u,1-v)
    indices=defaultdict(list)
    for tri in m.loop_triangles:
        indices[tri.material_index].extend(tri.vertices)
    print(name,len(m.vertices),len(m.loop_triangles),len(indices))
    asset['scenes'][0]['nodes'].append(len(asset['nodes']))
    asset['nodes'].append({'name':name,'translation':gl(center),'mesh':len(asset['meshes'])})
    asset['meshes'].append({'name':name,'primitives':[{'attributes':attrs,'indices':accessor(ind,'SCALAR'),'material':list(palette).index(mats[slot])} for slot,ind in indices.items()]})
while len(bin)%4:bin.append(0)
asset['buffers'].append({'byteLength':len(bin)})
meta=json.dumps(asset,separators=(',',':')).encode('utf8')
meta+=b' '*(-len(meta)%4)
TARGET.parent.mkdir(parents=True,exist_ok=True)
TARGET.write_bytes(struct.pack('<4s4I',b'glTF',2,len(meta)+len(bin)+28,len(meta),0x4E4F534A)+meta+struct.pack('<I4s',len(bin),b'BIN\0')+bin)
print(TARGET,TARGET.stat().st_size)

# Keep the editable file portable: pack the documentation capture and key legends in it.
# The runtime web monitor receives a live HTML/Canvas texture from the parent renderer.
def artwork(material, image, aspect=1):
    nt=materials[material].node_tree
    tex=nt.nodes.new('ShaderNodeTexImage')
    tex.image=image;tex.extension='EXTEND'
    pbs=nt.nodes['Principled BSDF']
    if aspect!=1:
        coords=nt.nodes.new('ShaderNodeTexCoord')
        fit=nt.nodes.new('ShaderNodeVectorMath')
        fit.operation='MULTIPLY_ADD'
        fit.inputs[1].default_value=(aspect,1,1)
        fit.inputs[2].default_value=((1-aspect)*.5,0,0)
        nt.links.new(coords.outputs['UV'],fit.inputs[0]);nt.links.new(fit.outputs[0],tex.inputs['Vector'])
        nt.links.new(tex.outputs[0],pbs.inputs['Emission Color'])
        pbs.inputs['Emission Strength'].default_value=.68
    nt.links.new(tex.outputs[0],pbs.inputs['Base Color'])
setup=PROD.parent/'public/screens/business.webp'
if setup.exists():
    img=bpy.data.images.load(str(setup))
    img.pack()
    artwork('GlassScreen',img,(16/9)/(img.size[0]/img.size[1]))
keys=bpy.data.images.new('Key legends',256,256)
keys.pixels=[f for y in range(255,-1,-1) for x in range(256) for f in ((pixels[y*256+x]/255)**2.2,)*3+(1,)]
keys.pack()
artwork('Keycaps',keys)

# Studio setup is only in the editable scene.
group('Limestone')
slab((0,0,-.01),(60,60,.02),'Enamel',.001,0)
floor=bpy.data.meshes.new('Floor')
floor.from_pydata(mesh.points,[],mesh.faces)
floor.materials.append(materials['Enamel'])
bpy.context.collection.objects.link(bpy.data.objects.new('Studio floor',floor))
scene.render.engine='CYCLES'
scene.cycles.samples=8
scene.cycles.use_denoising=True
scene.cycles.max_bounces=6
scene.render.resolution_x=1240
scene.render.resolution_y=900
scene.render.resolution_percentage=100
scene.world=bpy.data.worlds.new('Studio')
scene.world.use_nodes=True
scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.86,.89,.99,1)
scene.world.node_tree.nodes['Background'].inputs[1].default_value=.42
scene.view_settings.view_transform='AgX'
scene.view_settings.look='AgX - Medium High Contrast'
def aim(o,target):
    o.rotation_euler=(V(target)-o.location).to_track_quat('-Z','Y').to_euler()
def light(pos,energy,w,h,color):
    bpy.ops.object.light_add(type='AREA',location=pos)
    obj=bpy.context.object
    obj.data.shape='RECTANGLE';obj.data.size=w;obj.data.size_y=h
    obj.data.energy=energy;obj.data.color=color
    aim(obj,(0,0,.64))
light((-3,1.3,5.9),830,1.3,1.8,(1,.87,.73))
light((1.6,-4.5,3.25),235,3.2,2.4,(1,.93,.82))
light((3,3,3.25),160,2.6,3.7,(.9,.92,1))
bpy.ops.object.camera_add(location=(2.18,-5.83,3.29))
camera=bpy.context.object
camera.data.lens=80;scene.camera=camera
aim(camera,(-.16,-.08,.625))
bpy.context.preferences.filepaths.save_version=0
scene.render.filepath='//founder-preview.png'
bpy.ops.wm.save_as_mainfile(filepath=str(PROD/'founder.blend'),compress=True)
if 'preview' in sys.argv:
    scene.render.filepath='/private/tmp/runorgs-founder.png'
    bpy.ops.render.render(write_still=True)
