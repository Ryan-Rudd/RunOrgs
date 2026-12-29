"""RunOrgs assignment tray. Blender 5.x, one unit = 1 cm.
Run blender -b --factory-startup -P tray.py -- 1600 48 0 1 2
"""
from pathlib import Path
import bpy, math, sys
from mathutils import Vector, Euler
from math import radians as R, sin, cos, pi

art = Path(__file__).resolve().parent
out = art.parents[1] / 'qa' / 'website'
out.mkdir(parents=True, exist_ok=True)
args = sys.argv[sys.argv.index('--')+1:]
width, samples, *states = map(int, args)
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = 'CYCLES'
s.render.use_persistent_data=True
p = bpy.context.preferences.addons['cycles'].preferences
try:
    p.compute_device_type='METAL'
    p.refresh_devices()
    for d in p.devices: d.use = d.type == 'METAL'
    if any(d.use for d in p.devices): s.cycles.device='GPU'
except TypeError: pass
s.cycles.samples = samples
s.cycles.use_denoising=True
s.cycles.max_bounces=7
s.cycles.transparent_max_bounces=6
s.cycles.transmission_bounces=6
s.cycles.sample_clamp_indirect=3
s.render.resolution_x=width
s.render.resolution_y=int(width*.875)
s.render.resolution_percentage=100
s.render.film_transparent=True
s.view_settings.view_transform='AgX'
s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new('Photo studio')
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(0.65,0.69,0.76,1)
s.world.node_tree.nodes['Background'].inputs[1].default_value=0.52
def mat(name, hexcolor, rough=.42, metal=0, glass=0,coat=0, bump=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    n=m.node_tree.nodes
    b=n.get('Principled BSDF')
    c=[(int(hexcolor[i:i+2],16)/255)**2.2 for i in [0,2,4]]
    b.inputs['Base Color'].default_value=(*c,1)
    b.inputs['Roughness'].default_value=rough
    b.inputs['Metallic'].default_value=metal
    b.inputs['Transmission Weight'].default_value=glass
    b.inputs['Coat Weight'].default_value=coat
    if bump:
        noise=n.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value=18.
        tex=n.new('ShaderNodeTexCoord')
        surf=n.new('ShaderNodeBump')
        surf.inputs['Strength'].default_value=bump
        surf.inputs['Distance'].default_value=.015
        m.node_tree.links.new(tex.outputs['Object'],noise.inputs['Vector'])
        m.node_tree.links.new(noise.outputs[0],surf.inputs['Height'])
        m.node_tree.links.new(surf.outputs[0],b.inputs['Normal'])
    return m
ivory=mat('Porcelain ABS','e5e1d5',.36,.06,0,.13,.27)
edge=mat('Satin aluminum','b9b7ae',.32,.7)
metal=mat('Steel','a4a5a2',.23,.92)
dark=mat('Graphite','272725',.29,.32,0,.12)
rubber=mat('Rubber','151513',.72)
tray=mat('Smoked acrylic','484843',.20,.08,.52,.38)
ink=mat('Black ink','121314',.7)
grey=mat('Ink 50%','7b7b77',.67)
paper=mat('Warm white stock','fffdf5',.64,0,0,0,.16)
folder=mat('Stone card','b6b2a8',.69)
orange=mat('Vermilion','ff3c00',.30,.04,0,.22)
orange.node_tree.nodes['Principled BSDF'].inputs['Emission Color'].default_value=(1,.028,0,1)
orange.node_tree.nodes['Principled BSDF'].inputs['Emission Strength'].default_value=.085
def finish(o,name,m,bev=0,parent=None):
    o.name=name
    o.data.materials.append(m)
    if parent: o.parent=parent
    if bev:
        b=o.modifiers.new('Soft machined edge','BEVEL')
        b.width=bev
        b.segments=6
        b.harden_normals=True
        o.modifiers.new('Flat panels','WEIGHTED_NORMAL')
    return o
def block(name,loc,size,m,bev=0,parent=None,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=rot)
    o=bpy.context.object
    for v in o.data.vertices:
        for a in range(3): v.co[a]*=size[a]
    return finish(o,name,m,bev,parent)
def pin(name,loc,r,depth,m,axis='Z',bev=.02,parent=None):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=r,depth=depth,location=loc,rotation=dict(X=(0,pi/2,0),Y=(pi/2,0,0),Z=(0,0,0))[axis])
    return finish(bpy.context.object,name,m,bev,parent)
font_dir=Path('/System/Library/Fonts/Supplemental')
def font(name):
    path=font_dir / (name+'.ttf')
    return bpy.data.fonts.load(str(path)) if path.exists() else bpy.data.fonts['Bfont']
bold,regular,mono=map(font,['Arial Bold','Arial','Andale Mono'])
front=(pi/2,0,0)
side=(pi/2,0,pi/2)
def text(body,loc,size,m=ink,f=bold,rot=(0,0,0),parent=None):
    bpy.ops.object.text_add(location=loc,rotation=rot)
    o=bpy.context.object
    o.data.body=body
    o.data.font=f
    o.data.align_y='CENTER'
    o.data.size=size
    return finish(o,body,m,0,parent)
def logo(loc,size,m,rot=(0,0,0),parent=None):
    # R stencil with a triangular counter, matching public/symbol.svg
    crv=bpy.data.curves.new('R','CURVE')
    crv.dimensions='2D'
    crv.fill_mode='BOTH'
    for pts in [[(3,2)]+[(17+10*cos(t),12+10*sin(t)) for t in [-pi/2+i*2.73/28 for i in range(29)]]+[(30,30),(20.2,30),(10,19.4),(10,30),(3,30)],[(10,6.2),(10,18.2),(20,12.2)]]:
        poly=crv.splines.new('POLY')
        poly.points.add(len(pts)-1)
        for pt,(x,y) in zip(poly.points,pts): pt.co=(size*x/32,size*(32-y)/32,0,1)
        poly.use_cyclic_u=True
    o=bpy.data.objects.new('R',crv)
    bpy.context.collection.objects.link(o)
    o.location=loc
    o.rotation_euler=rot
    return finish(o,'RunOrgs mark',m,0,parent)

# Lower chassis
for x in [-10.6,10.6]:
    for y in [-9,11]: pin('Foot',(x,y,.38),1.36,.75,rubber,bev=.18)
block('Shadow gap',(0,-.15,.86),(25.7,27.1,.72),dark,.32)
block('Console',(0,-.16,2.44),(27,28.52,3.18),ivory,.59)
block('Bed',(0,-.3,4),(25.75,26.9,.23),dark,.11)
for i in range(16):
    block('Air slot',(-11+i*.36,-14.426,2.41),(.14,.032,1.06),rubber,.015)
text('RunOrgs',(-4.55,-14.43,2.44),.88,ink,bold,front)
for i in range(3):
    pin('Pilot light',(3.36+i*.6,-14.44,2.43),.14,.066,orange if i==0 else dark,'Y')
block('Switch bezel',(8.8,-14.44,2.39),(5.04,.28,1.61),dark,.13)
block('Travel',(8.8,-14.57,2.39),(4.8,.12,1.13),rubber,.06)
block('Orange release',(9.8,-14.83,2.39),(2.61,1.05,1.4),orange,.21)
for i in range(7):
    block('Grip',(9.1+.23*i,-12.233,2.39),(.075,.055,.77),orange,.026)
# Heavy curved upright cheeks, foreground details
for sign in [-1,1]:
    x=sign*12.76
    block('Side molding',(x,4.48,11.25),(1.48,19.2,15.66),ivory,.69)
    block('Inner slide',(sign*11.998,4.6,10.6),(.19,18.5,14.9),dark,.08)
    for y in [-3.76,12.69]:
        for z in [5.1,17.75]:
            pin('Recess',(sign*13.502,y,z),.28,.025,dark,'X',.01)
            pin('Slotted head',(sign*13.525,y,z),.223,.052,metal,'X',.023)
            block('Slot',(sign*13.555,y,z),(.014,.34,.065),ink,.006,rot=(.6,0,0))
block('Back',(0,13.38,11.1),(25,1.38,15.25),ivory,.48)
logo((13.54,-2.5,12.45),4.1,ink,side)
for i in range(13):
    block('Side vent',(13.504,4.2+i*.54,6.24),(.018,.22,3.36),dark,.008)
text('R–03  /  DESKTOP',(13.51,-2.36,5.18),.4,dark,mono,side)
# Three smoked trays
sheets=[]
for i,z in enumerate([16.35,11.18,6.01]):
    block('Tray floor',(0,-.85,z),(23.73,26.3,.55),tray,.2)
    for sign in [-1,1]:
        block('Turned edge',(sign*11.63,-.82,z+1.05),(.55,26.23,2.47),tray,.24)
        block('Capped rail',(sign*11.62,-1.0,z+2.27),(.49,25.43,.117),dark,.058)
        block('Slide',(sign*11.95,4,z),(.38,17,.79),metal,.14)
    block('Front extrusion',(0,-13.83,z-.02),(23.78,1.42,1.5),tray,.36)
    block('Grip inset',(0,-14.535,z-.02),(5.4,.095,.44),rubber,.047)
    block('Index plate',(-9.61,-14.55,z-.02),(2.73,.11,1.12),ivory,.049)
    text('0'+str(i+1),(-10.24,-14.615,z-.02),.97,ink,bold,front)
    block('Index tick',(10.07,-14.55,z-.02),(1.41,.08,.19),edge,.04)
    for j in range([6,10,4][i]):
        block('Stock',(sin(j*5)*.095,-.6+sin(j)*.22,z+.315+j*.047),(21.66,24.91,.046),paper if j%4 else folder,.02,rot=(0,0,sin(j)*.018))
    bpy.ops.object.empty_add(type='PLAIN_AXES',location=(0,0,z+.95))
    sheet=bpy.context.object
    sheet.name=['Brief','Source','Draft'][i]
    sheets.append(sheet)
    # Flexible overhanging sheet with printed type and tab
    def page(yfront, dz, theta, stock):
        mesh=bpy.data.meshes.new('Page')
        vs=[]; fs=[]
        for k in range(51):
            y=yfront+k*.5
            for x in [-10.54,10.54]:
                vs.append((x,y,dz-.023*max(0,-y-11)**2))
            if k: fs.append((2*k-2,2*k-1,2*k+1,2*k))
        mesh.from_pydata(vs,[],fs)
        o=bpy.data.objects.new('Document',mesh)
        bpy.context.collection.objects.link(o)
        o.rotation_euler.z=theta
        o.modifiers.new('Card weight','SOLIDIFY').thickness=.054
        finish(o,'Document',stock,0,sheet)
    page(-12.98,-.135,.023,folder)
    page(-13.16,-.07,-.024,paper)
    page(-13.44,0,0,paper)
    def line(x,y,w,h,material):
        block('Print',(x,y,.009),(w,h,.013),material,0,sheet)
    logo((-9.1,9.17,.044),1.5,ink,parent=sheet)
    text('Fieldwork Press',(-7.27,9.82,.022),.86,ink,bold,parent=sheet)
    text('0'+str(i+1)+' / 03',(5.7,9.8,.02),.59,ink,mono,parent=sheet)
    line(0,8.6,18,.055,ink)
    text(['Assignment','Research','Draft'][i],(-9.1,5.61,.02),2.76,ink,bold,parent=sheet)
    text(['ELEANOR   /   CEO','ROBIN   /   RESEARCH','SAM   /   EDITOR'][i],(-9,3.42,.02),.61,dark,mono,parent=sheet)
    for j,w in enumerate([16.9,15,11.6,16.1,14.95,8.44]):
        line(-9+w/2,1.35-j*.74-(j>=3)*.8,w,.163,grey)
    if i==2:
        line(-9.4,-2.4,.13,2.15,orange)
        for y in [-3.4,-1.4]: line(-9.05,y,.74,.13,orange)
    line(0,-7.6,18,.045,grey)
    for x in [-8.5,-7.77]: pin('Registration',(x,-9,.012),.19,.018,dark,bev=0,parent=sheet)
    for j in range(26):
        line(4.55+.175*j,-9,.045+.041*(j%3),.98,ink)
    # Fold-over index tab
    block('Orange page flag',(9.6,5.5,.022),(2.94,3.65,.042),orange,.019,sheet)
    block('Flag line',(9.58,5.51,.056),(.8,.095,.014),paper,0,sheet)
    if i==0:
        crv=bpy.data.curves.new('Paper clip','CURVE')
        crv.dimensions='3D'
        crv.bevel_depth=.113
        crv.bevel_resolution=5
        clip=crv.splines.new('POLY')
        pts=[(3,10),(3,6.9)]+[(3.85-.85*cos(t*pi/30),6.9-.85*sin(t*pi/30)) for t in range(1,31)]
        pts+=[(4.7,12)]+[(3.59+1.11*cos(t*pi/30),12+1.11*sin(t*pi/30)) for t in range(1,31)]+[(2.48,7)]
        clip.points.add(len(pts)-1)
        for pt,(x,y) in zip(clip.points,pts):
            pt.co=(x+1.12+(y-8)*.21,y-.48,.147,1)
        o=bpy.data.objects.new('Wire',crv)
        bpy.context.collection.objects.link(o)
        finish(o,'Wire',orange,0,sheet)
    sheet.rotation_euler.z=R([-2.5,1.8,-1.7][i])
    for frame in [0,1,2,3]:
        sheet.location.y=-5.7 if i==frame else .35
        sheet.keyframe_insert(data_path='location',frame=frame)
# Camera, bounce floor and softboxes
floor=block('Contact shadow',(0,0,-.08),(600,600,.16),paper)
floor.is_shadow_catcher=True
def aim(o,at):
    o.rotation_euler=(Vector(at)-o.location).to_track_quat('-Z','Y').to_euler()
def light(name,pos,energy,size,height,at=(0,0,7),color=(1,1,1)):
    bpy.ops.object.light_add(type='AREA',location=pos)
    o=bpy.context.object
    o.name=name
    o.data.shape='RECTANGLE'
    o.data.energy=energy
    o.data.size=size
    o.data.size_y=height
    o.data.color=color
    aim(o,at)
light('Large silk',(-29,-28,53),32500,34,36,color=(1,.964,.91))
light('Rim',(18,24,36),16800,9,30)
light('Strip',(28,-34,19),8400,10,25)
bpy.ops.object.camera_add()
cam=bpy.context.object
s.camera=cam
cam.data.lens=74
cam.data.clip_end=700
s.frame_start=0
s.frame_end=118
# Arrange the mechanism by separating each assembled drawer, including its hardware.
hardware=['Tray floor','Turned edge','Capped rail','Slide','Front extrusion','Grip inset','Index plate','01','02','03','Index tick','Stock']
drawers=[]
for z in [16.35,11.18,6.01]:
    group=[o for o in s.objects if o.name.split('.')[0] in hardware and abs(o.location.z-z)<2.5]
    drawers.append([(o,o.location.copy()) for o in group])
for sheet in sheets: sheet.animation_data_clear()
switch=[(o,o.location.copy()) for o in s.objects if o.name.split('.')[0] in ['Orange release','Grip']]
# frame, camera elevation, orbit, cm, focus Y/Z, drawer separation, sheet travel
shots=[
(0,24,32,111,-1.4,8.9,0,[-5.7,.35,.35]),
(6,29,29,104,-3,10,0,[-8,.35,.35]),
(20,76,4,61,-14,17,0,[-14,.35,.35]),
(30,41,26,102,-9,13,.3,[-9,-4,-2]),
(46,18,42,141,-6,14,1,[-4,-5,-6]),
(50,18,42,141,-6,14,1,[-4,-5,-6]),
(58,27,26,108,-12,9,.94,[-4,-5,-11]),
(68,67,1,63,-20,7,.84,[-4,-4,-16]),
(76,41,-19,91,-12,9,.45,[-3,-2,-10]),
(90,23,-32,112,-1,8.9,0,[.35,.35,.35]),
(94,23,-32,112,-1,8.9,0,[.35,.35,.35])]
# Drawer inspection: all three start from the same exploded pose.
for i in range(3):
    for j in [0,1,2,3,4,5,6,7]:
        f = min(1,j/6)
        d=[-4,-5,-6]
        d[i]-=5.3*f
        shots.append((95+8*i+j,18,42,141,-6,14,1,d))
for fr,el,az,dist,y,z,sep,travel in shots:
    target=Vector((0,y,z))
    az=R(az); el=R(el)
    cam.location=target+Vector((cos(el)*sin(az),-cos(el)*cos(az),sin(el)))*dist
    aim(cam,target)
    cam.keyframe_insert(data_path='location',frame=fr)
    cam.keyframe_insert(data_path='rotation_euler',frame=fr)
    for i,sheet in enumerate(sheets):
        delta=Vector((0,-(4+i*4)*sep,(2-i)*7.4*sep))
        if fr>=95 and i==(fr-95)//8: delta.y-=3.1*min(1,((fr-95)%8)/6)
        sheet.location=Vector((0,travel[i],[17.3,12.13,6.96][i]))+delta
        sheet.keyframe_insert(data_path='location',frame=fr)
        for o,base in drawers[i]:
            o.location=base+delta
            o.keyframe_insert(data_path='location',frame=fr)
    for o,base in switch:
        o.location=base+Vector((-1.9 if fr==94 else 0,0,0))
        o.keyframe_insert(data_path='location',frame=fr)
# Bend the exposed leading edge harder as the paper clears the rails.
for i,sheet in enumerate(sheets):
    for o in sheet.children:
        if not o.name.startswith('Document'): continue
        o.shape_key_add(name='Rest')
        key=o.shape_key_add(name='Flex')
        for v in key.data: v.co.z-=.06*max(0,-v.co.y-10)**2
        for fr,*_,travel in shots:
            key.value=min(1,max(0,(-travel[i]-5)/8))
            key.keyframe_insert(data_path='value',frame=fr)
for fr,name in [(0,'Portrait'),(20,'Brief'),(46,'Team'),(68,'Review'),(94,'Return')]:
    s.timeline_markers.new(name,frame=fr)
s.frame_set(0)
s.render.filepath='//assignment.png'
if width>=1400 or width==800:
    s.render.resolution_x=1536
    s.render.resolution_y=1344
    s.cycles.samples=20
    bpy.context.preferences.filepaths.save_version=0
    bpy.ops.wm.save_as_mainfile(filepath=str(art/'assignment.blend'),compress=True)
s.render.resolution_x=width
s.render.resolution_y=int(width*.875)
s.cycles.samples=samples
for frame in states:
    s.frame_set(frame)
    s.render.filepath=str(out / f'tray-{width}-{frame}.png')
    bpy.ops.render.render(write_still=True)
