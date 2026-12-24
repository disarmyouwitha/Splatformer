"""Render Cuttle locally with Blender 4.5: blender -b -P this.py -- MODEL_DIRECTORY OUTPUT_DIRECTORY."""
import bpy
import numpy as np
from math import sin, cos, pi, radians, acos
import sys
from pathlib import Path
from os import environ
from mathutils import Matrix, Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

source, output = map(Path, sys.argv[sys.argv.index('--')+1:])
output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(source/'fbx/cuttle.fbx'),use_image_search=False)
scene=bpy.context.scene
human=bpy.data.objects['Armature']
human_objects=list(bpy.context.scene.objects)
exporting_rig='CUTTLE_LOCAL_GLB' in environ

# Close the lips with the model's own mouth shapes. Apply the same offset to
# every shape so expressions such as the blink remain relative to the new rest.
face_keys=bpy.data.objects['Body'].data.shape_keys.key_blocks
basis=face_keys['Basis']
opening=face_keys['mouth_open']
corners=face_keys['口角上げ']
closed_lips=[
    (opened.co-rest.co)*-.24+(raised.co-rest.co)*.35
    for rest,opened,raised in zip(basis.data,opening.data,corners.data)
]
for shape in face_keys:
    for vertex,offset in zip(shape.data,closed_lips):
        vertex.co+=offset

def update():
    bpy.context.view_layer.update()

def material(name, image=None, color=(1,1,1,1), socks=None):
    mat=bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes=True
    nodes,links=mat.node_tree.nodes,mat.node_tree.links
    nodes.clear()
    out=nodes.new('ShaderNodeOutputMaterial')
    emission=nodes.new('ShaderNodeEmission')
    def image_node(path):
        node=nodes.new('ShaderNodeTexImage')
        node.image=bpy.data.images.load(str(path),check_existing=True)
        return node
    if image:
        base=image_node(image).outputs['Color']
    else:
        rgb=nodes.new('ShaderNodeRGB')
        rgb.outputs[0].default_value=color
        base=rgb.outputs[0]
    if socks:
        overlay=image_node(socks)
        blend=nodes.new('ShaderNodeMixRGB')
        links.new(overlay.outputs['Alpha'],blend.inputs[0])
        links.new(base,blend.inputs[1])
        links.new(overlay.outputs['Color'],blend.inputs[2])
        base=blend.outputs[0]
    normal=nodes.new('ShaderNodeNewGeometry')
    dot=nodes.new('ShaderNodeVectorMath')
    dot.operation='DOT_PRODUCT'
    dot.name='Key direction'
    links.new(normal.outputs['Normal'],dot.inputs[0])
    dot.inputs[1].default_value=Vector((-.65,-.52,.66)).normalized()
    ramp=nodes.new('ShaderNodeMapRange')
    ramp.name='MToon shading'
    links.new(dot.outputs['Value'],ramp.inputs['Value'])
    shade=nodes.new('ShaderNodeMixRGB')
    shade.name='Shade color'
    shade.blend_type='MULTIPLY'
    shade.inputs[0].default_value=1
    links.new(base,shade.inputs[1])
    mix=nodes.new('ShaderNodeMixRGB')
    links.new(ramp.outputs[0],mix.inputs[0])
    links.new(shade.outputs[0],mix.inputs[1])
    links.new(base,mix.inputs[2])
    links.new(mix.outputs[0],emission.inputs[0])
    links.new(emission.outputs[0],out.inputs['Surface'])
    return mat

png=source/'png'
palette=[]


for name,file in {'body':'cuttlebody','hair':'hair','face':'face','face_trasparent':'face','cloth2':'cloth','cloth2.001':'cloth'}.items():
    palette.append(material(name,png/(file+'.png'),socks=png/'sox.png' if name=='body' else None))

# The squid is an original mesh and armature derived from the roll atlas silhouette.
ink=material('Squid orange',color=(1,.19,.012,1))
eye=material('Squid eyes',color=(1,.94,.83,1))
pupil=material('Squid pupil',color=(.016,.006,.019,1))
tip_ink=material('Squid dark ink',color=(.58,.028,.105,1))
palette.extend([ink,eye,pupil,tip_ink])
squid=bpy.data.objects.new('Roll Squid Rig',bpy.data.armatures.new('Roll squid skeleton'))
scene.collection.objects.link(squid)
squid_objects=[squid]

# Each arm tapers from the mantle and curves into the wake. Use distinct
# chains for the long front pair, the wide outer pair and the tucked back pair.
chains=[]
bpy.context.view_layer.objects.active=squid
bpy.ops.object.mode_set(mode='EDIT')
for side,sign in [('L',1),('R',-1)]:
    profiles=[
        ('rollarm',.031,[(.024,-.036,.005),(.028,-.041,-.059),(.042,-.043,-.121),(.048,-.013,-.183),(.035,.025,-.212)]),
        ('outerarm',.028,[(.048,0,.014),(.085,-.003,-.037),(.126,.010,-.075),(.138,.042,-.114)]),
        ('backarm',.024,[(.028,.040,.013),(.054,.049,-.046),(.071,.070,-.091),(.078,.106,-.154)])
    ]
    for family,radius,points in profiles:
        names=[]
        for i,(head,tail) in enumerate(zip(points,points[1:])):
            bone=squid.data.edit_bones.new(f'{family}_{side}{i}')
            bone.head=(sign*head[0],head[1],head[2])
            bone.tail=(sign*tail[0],tail[1],tail[2])
            if names:
                bone.parent=squid.data.edit_bones[names[-1]]
                bone.use_connect=True
            names.append(bone.name)
        chains.append((family,names,radius))
bpy.ops.object.mode_set(mode='OBJECT')

def mantle():
    # A rounded, pointed crown with integrated, swept-back side fins.
    sides=48
    rings=[
        (-.026,.028,.036),(-.012,.053,.055),(.015,.069,.071),
        (.058,.087,.076),(.093,.098,.073),(.125,.137,.064),
        (.148,.144,.057),(.175,.121,.048),(.220,.085,.038),
        (.255,.049,.026),(.280,.012,.010),(.284,.002,.002)
    ]
    vertices=[]
    for z,wide,deep in rings:
        for j in range(sides):
            theta=2*pi*j/sides
            x,y=cos(theta),sin(theta)
            # Extra width forms two solid fins, while the face stays rounded.
            fin=max(0,wide-.080)*abs(x)**8
            vertices.append(((min(wide,.080)*x+fin*(1 if x>0 else -1)),
                             deep*y+fin*.50,z-fin*.12))
    faces=[tuple(reversed(range(sides)))]
    for i in range(len(rings)-1):
        for j in range(sides):
            a,b=i*sides+j,i*sides+(j+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces.append(tuple(range((len(rings)-1)*sides,len(rings)*sides)))
    mesh=bpy.data.meshes.new('Pointed roll mantle')
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(mesh.name,mesh)
    scene.collection.objects.link(obj)
    obj.parent=squid
    mesh.materials.append(ink)
    for poly in mesh.polygons: poly.use_smooth=True
    return obj

squid_objects.append(mantle())
def ellipsoid(name,center,scales,mat,parent,segments=16,rings=8):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segments,ring_count=rings)
    ob=bpy.context.object
    ob.name=name
    ob.parent=parent
    ob.location=center
    ob.scale=scales
    ob.data.materials.append(mat)
    for face in ob.data.polygons: face.use_smooth=True
    return ob
for side in [-1,1]:
    for name,center,scale,mat in [
        ('Eye surround',(side*.043,-.052,.057),(.038,.025,.050),pupil),
        ('Eye white',(side*.049,-.071,.057),(.025,.014,.036),eye),
        ('Eye pupil',(side*.034,-.081,.058),(.015,.009,.024),pupil),
        ('Eye catchlight',(side*.028,-.089,.068),(.006,.004,.007),eye)
    ]:
        obj=ellipsoid(name,center,scale,mat,squid)
        obj.rotation_euler.y=side*.23
        obj.rotation_euler.z=side*.27
        squid_objects.append(obj)

def arm_mesh(name,names,radius):
    # Blend each ring across adjoining bones for a smooth bend.
    bones=[squid.data.bones[n] for n in names]
    vertices,faces,weights=[],[],[]
    sides,segments=10,5
    for k,bone in enumerate(bones):
        start=bone.head_local
        finish=bones[k+1].head_local if k+1<len(bones) else bone.tail_local
        tangent=(finish-start).normalized()
        across=Vector((0,1,0)).cross(tangent).normalized()
        around=tangent.cross(across)
        for step in range(segments+(1 if k==len(bones)-1 else 0)):
            t=step/segments
            progress=(k+t)/len(bones)
            taper=max(.09,(1-progress)**.60)
            girth=radius*taper*(.86+.14*sin(pi*min(1,progress*2)))
            center=start.lerp(finish,t)
            for j in range(sides):
                angle=2*pi*j/sides
                radial=across*cos(angle)+around*sin(angle)*.78
                vertices.append(center+girth*radial)
                neighbor=k-1 if t<.5 else k+1
                influence=.86*abs(t-.5)
                if 0<=neighbor<len(bones):
                    weights.append(([(k,1-influence),(neighbor,influence)]))
                else:
                    weights.append([(k,1)])
    ring_count=len(vertices)//sides
    for ring in range(ring_count-1):
        start=ring*sides
        for j in range(sides):
            a,b=start+j,start+(j+1)%sides
            faces.append((a,b,b+sides,a+sides))
    faces.extend([tuple(reversed(range(sides))),tuple(range((ring_count-1)*sides,ring_count*sides))])
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    scene.collection.objects.link(obj)
    obj.parent=squid
    mesh.materials.append(ink)
    mesh.materials.append(tip_ink)
    for poly in mesh.polygons:
        poly.use_smooth=True
        if poly.index<((ring_count-1)*sides) and poly.index//sides>=ring_count*.70:
            poly.material_index=1
    groups=[obj.vertex_groups.new(name=n) for n in names]
    for vid,influences in enumerate(weights):
        for index,weight in influences:
            groups[index].add([vid],weight,'REPLACE')
    deform=obj.modifiers.new('Roll arm skin','ARMATURE');deform.object=squid
    return obj

for name,names,radius in chains:
    squid_objects.append(arm_mesh(name+' '+names[0],names,radius))

gun=bpy.data.objects.new('Ink sprayer',None)
scene.collection.objects.link(gun)
gun_objects=[gun]
rose=material('Sprayer coral enamel',color=(.92,.042,.235,1))
blush=material('Sprayer rose reservoir',color=(1,.142,.346,1))
plum=material('Sprayer blackberry grip',color=(.116,.029,.141,1))
dark=material('Sprayer plum',color=(.07,.05,.10,1))
orange=material('Sprayer orange',color=(1,.29,.024,1))
cream=material('Sprayer warm white',color=(.94,.83,.58,1))
palette.extend([rose,blush,plum,dark,orange,cream])

def box(name,center,size,mat,parent,bevel=.016):
    bpy.ops.mesh.primitive_cube_add(size=1)
    ob=bpy.context.object
    ob.name=name
    ob.dimensions=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    modifier=ob.modifiers.new('Rounded construction','BEVEL')
    modifier.width=bevel
    modifier.segments=3
    ob.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    ob.parent=parent
    ob.location=center
    ob.data.materials.append(mat)
    return ob

def cylinder(name,center,radius,length,mat,parent):
    bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=radius,depth=length)
    ob=bpy.context.object
    ob.name=name
    ob.parent=parent
    ob.location=center
    ob.rotation_euler.x=pi/2
    ob.data.materials.append(mat)
    modifier=ob.modifiers.new('Rounded edges','BEVEL')
    modifier.width=.004
    modifier.segments=2
    return ob

gun_objects.extend([
    box('Rose pump chassis',(0,-.106,.034),(.091,.235,.074),rose,gun,.024),
    box('Blackberry rear grip',(0,.004,-.019),(.041,.051,.084),plum,gun,.013),
    box('Rose finger saddle',(0,-.166,-.019),(.058,.074,.042),rose,gun,.011),
    box('Trigger',(0,-.035,-.008),(.023,.016,.032),cream,gun,.006),
    ellipsoid('Rose reservoir',(0,-.117,.095),(.063,.113,.057),blush,gun,48,24),
    cylinder('Reservoir rear seal',(0,-.033,.096),.045,.023,plum,gun),
    cylinder('Reservoir front seal',(0,-.195,.093),.044,.020,rose,gun),
    cylinder('Barrel',(0,-.263,.048),.022,.104,plum,gun),
    cylinder('Pump collar',(0,-.217,.048),.038,.028,cream,gun),
    cylinder('Rose nozzle flare',(0,-.305,.048),.039,.039,rose,gun),
    cylinder('Cream nozzle rim',(0,-.324,.048),.036,.008,cream,gun),
    cylinder('Inset bore',(0,-.329,.048),.024,.005,plum,gun),
])
for side in (-1,1):
    gun_objects.append(box('Enamel side rail',(side*.046,-.107,.043),(.018,.137,.023),plum,gun,.006))
    for i in range(4):
        rivet=ellipsoid('Rail pin',(side*.056,-.057-.031*i,.044),(.005,.005,.005),cream,gun)
        gun_objects.append(rivet)
    for i in range(3):
        panel=box('Reservoir shine',(side*(.063-.003*i),-.111-.019*i,.107),(.004,.009,.024-.004*i),cream,gun,.002)
        panel.rotation_euler.x=-.18
        gun_objects.append(panel)

for name,position in {
    'TriggerWrist':(-.036,.053,-.006),
    'TriggerPalm':(-.012,.005,-.018),
    'SupportWrist':(.053,-.116,-.004),
    'SupportPalm':(.015,-.168,-.015),
    'GunMuzzle':(0,-.335,.048),
}.items():
    marker=bpy.data.objects.new(name,None)
    scene.collection.objects.link(marker)
    marker.parent=gun
    marker.location=position
    gun_objects.append(marker)
# The rifle and sprayer share the animated weapon anchor. Each has its own
# support grip and muzzle so the live rig can swap without moving the body.
if exporting_rig:
    rifle=bpy.data.objects.new('Ink rifle',None)
    scene.collection.objects.link(rifle)
    rifle.parent=gun
    rifle_shell=material('Rifle periwinkle',color=(.19,.28,.86,1))
    rifle_ink=material('Rifle rose cell',color=(1,.19,.42,1))
    palette.extend([rifle_shell,rifle_ink])
    gun_objects.extend([
        rifle,
        box('Rifle receiver',(0,-.093,.043),(.084,.230,.066),rifle_shell,rifle,.015),
        box('Rifle grip',(0,.004,-.020),(.042,.047,.079),dark,rifle,.008),
        box('Rifle support',(0,-.175,-.006),(.061,.102,.037),cream,rifle,.009),
        box('Rifle shoulder brace',(0,.089,.024),(.054,.126,.051),rifle_shell,rifle,.009),
        box('Rifle stock pad',(0,.152,.005),(.061,.025,.101),dark,rifle,.009),
        cylinder('Rifle ink cell',(0,-.160,.095),.032,.181,rifle_ink,rifle),
        cylinder('Rifle ink cell band',(0,-.113,.095),.036,.018,cream,rifle),
        cylinder('Rifle barrel',(0,-.347,.050),.017,.317,dark,rifle),
        cylinder('Rifle barrel sleeve',(0,-.292,.050),.028,.145,cream,rifle),
        cylinder('Rifle tip',(0,-.489,.050),.031,.057,rifle_ink,rifle),
        cylinder('Rifle inset bore',(0,-.519,.050),.019,.009,dark,rifle),
        box('Rifle sight mount',(0,-.038,.093),(.028,.052,.050),dark,rifle,.006),
        cylinder('Rifle optic',(0,-.036,.126),.027,.093,dark,rifle),
        cylinder('Rifle optic ring',(0,-.085,.126),.029,.014,rifle_shell,rifle)
    ])
    for name,position in {
        'RifleTriggerWrist':(-.034,.049,-.005),
        'RifleTriggerPalm':(-.010,.003,-.020),
        'RifleSupportWrist':(.049,-.119,-.005),
        'RifleSupportPalm':(.016,-.179,-.016),
        'RifleGunMuzzle':(0,-.524,.050),
    }.items():
        marker=bpy.data.objects.new(name,None)
        scene.collection.objects.link(marker)
        marker.parent=rifle
        marker.location=position
        gun_objects.append(marker)

bomb=bpy.data.objects.new('Held bomb',None)
scene.collection.objects.link(bomb)
bomb_objects=[bomb,ellipsoid('Orange capsule',(0,0,.018),(.063,.053,.060),orange,bomb),
              box('Bomb base',(0,0,-.032),(.111,.092,.022),dark,bomb,.008)]
bpy.ops.object.camera_add(location=(-3.35,-2.64,1.00))
camera=bpy.context.object
camera.rotation_euler=(Vector((0,-.04,.73))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO'
camera.data.ortho_scale=1.80
scene.camera=camera
scene.render.engine='CYCLES'
scene.cycles.samples=12
scene.cycles.use_denoising=False
scene.render.resolution_x=scene.render.resolution_y=288
scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.render.image_settings.file_format='PNG'
scene.render.image_settings.color_mode='RGBA'
scene.view_settings.view_transform='Standard'
scene.view_settings.look='None'

def reset(rig):
    for bone in rig.pose.bones: bone.matrix_basis.identity()
    update()

def rotate(rig,name,axis,angle):
    bone=rig.pose.bones[name]
    head=bone.head.copy()
    bone.matrix=Matrix.Translation(head)@Quaternion(Vector(axis),angle).to_matrix().to_4x4()@Matrix.Translation(-head)@bone.matrix
    update()

def orient(rig,name,direction):
    bone=rig.pose.bones[name]
    head=bone.head.copy()
    rotation=(bone.tail-head).rotation_difference(Vector(direction).normalized())
    bone.matrix=Matrix.Translation(head)@rotation.to_matrix().to_4x4()@Matrix.Translation(-head)@bone.matrix
    update()

def aim_arm(side,wrist,bend,hand):
    upper=human.pose.bones['upper_arm.'+side]
    lower=human.pose.bones['lower_arm.'+side]
    shoulder=upper.head.copy()
    delta=Vector(wrist)-shoulder
    a,b=upper.length,lower.length
    distance=min(delta.length,a+b-.002)
    axis=delta.normalized()
    pole=Vector(bend)
    pole=(pole-axis*pole.dot(axis)).normalized()
    elbow=shoulder+axis*((a*a-b*b+distance*distance)/(2*distance))
    elbow+=pole*a*sin(acos(max(-1,min(1,(a*a+distance*distance-b*b)/(2*a*distance)))))
    orient(human,'upper_arm.'+side,elbow-shoulder)
    orient(human,'lower_arm.'+side,shoulder+axis*distance-lower.head)
    orient(human,'hand.'+side,hand)

def visibility(objects,shown):
    for obj in objects: obj.hide_render=not shown

def running_leg(side,phase):
    # The same four phases as the live rig: load, toe-off, fold and reach.
    p=phase%1
    if p<.43:
        t=p/.43
        forward=.24-.50*t
        lift=0
        pitch=.48*t**3
    else:
        t=(p-.43)/.57
        arc=sin(pi*t)
        forward=-.26+.50*t*t*(3-2*t)-arc*.045
        lift=.195*arc**1.4
        pitch=.48*(1-t)**2-.36*arc
    upper=human.pose.bones['upper_leg.'+side]
    pose_leg(side,Vector((upper.head.x,-forward,.071+lift+max(pitch,0)*.066)),pitch)

def pose_leg(side,target,pitch):
    upper=human.pose.bones['upper_leg.'+side]
    shin=human.pose.bones['lower_leg.'+side]
    delta=target-upper.head
    axis=delta.normalized()
    distance=min(delta.length,upper.length+shin.length-.005)
    reach=(upper.length**2-shin.length**2+distance**2)/(2*distance)
    pole=(Vector((0,-1,0))+axis*axis.y).normalized()
    knee=upper.head+axis*reach+pole*(max(0,upper.length**2-reach**2)**.5)
    ankle=upper.head+axis*distance
    orient(human,'upper_leg.'+side,knee-upper.head)
    orient(human,'lower_leg.'+side,ankle-shin.head)
    orient(human,'foot.'+side,Quaternion(Vector((1,0,0)),pitch)@Vector((0,-.078,-.046)))

# FriendAlias's six jump silhouettes. Local ankle targets are (forward,
# height, toe pitch). The tucked leg leads the change in silhouette.
JUMP_POSES=[
    # spine pitch, hip lift, head pitch, torso yaw, gun pitch, gun lift
    (.52,-.153,.06,-.14,.40,-.09),
    (-.11,.052,-.10,.15,.62,-.085),
    (-.045,.044,-.06,.09,.53,-.068),
    (.17,.013,.075,-.045,.28,-.024),
    (.28,-.031,.15,-.12,.04,.014),
    (.27,-.065,.13,-.065,-.22,.051),
]
JUMP_ANKLES={
    'L':[(.149,.073,.05),(.046,.101,.65),(.103,.138,.47),
         (.201,.233,.26),(.219,.310,.19),(.174,.248,.13)],
    'R':[(-.164,.095,.36),(-.206,.147,.77),(-.162,.151,.64),
         (-.165,.149,.68),(-.124,.179,.42),(-.048,.181,-.30)],
}

def human_pose(row,i,count):
    reset(human)
    t=2*pi*i/count
    running=row in ('walk','walkshoot')
    airborne=row in ('jump','fall')
    crouching=row in ('land','morph')
    throwing=row=='bomb'
    lean= .12 if running else .035
    hip_z=0
    if running: hip_z=-.048-.016*sin(2*t)
    if row=='land': hip_z=[-.135,-.089,-.026][i]
    if row=='morph': hip_z=-.085-.052*i; lean=.25+.18*i
    if airborne: hip_z=-.023
    if throwing: hip_z=-.043 if i<3 else -.025
    springing=exporting_rig and row=='jump'
    morphing=exporting_rig and row=='morph'
    bracing=exporting_rig and row in ('fall','land')
    if bracing:
        lean=([.23,.43] if row=='fall' else [.71,.40,.10])[i]
        hip_z=([-.070,-.105] if row=='fall' else [-.205,-.128,-.043])[i]
    if morphing:
        lean,hip_z=[(.32,-.105),(.67,-.201)][i]
    if springing:
        lean,hip_z,head_pitch,twist,weapon_pitch,weapon_lift=JUMP_POSES[i]
    hips=human.pose.bones['Hips']
    mat=hips.matrix.copy()
    if springing: mat.translation.y+=max(0,lean)*.109
    if bracing or morphing: mat.translation.y+=lean*.08
    mat.translation.z+=hip_z+.008*cos(t)
    hips.matrix=mat
    update()
    rotate(human,'Spine',(1,0,0),lean)
    rotate(human,'Head',(1,0,0),head_pitch if springing else (.12 if bracing else -.07)+sin(t)*.035)
    rotate(human,'Head',(0,0,1),-.12)
    rotate(human,'Chest',(0,0,1),twist if springing else .09*cos(t) if running else -.035)
    if springing:
        rotate(human,'Head',(0,0,1),-twist*.36)
        rotate(human,'Chest',(0,1,0),[.02,-.075,-.06,.045,.068,.03][i])
    for side,sign in [('L',1),('R',-1)]:
        phase=t+(pi if side=='R' else 0)
        stride=sin(phase)
        if running:
            thigh=-stride*.65
            knee=-max(0,-cos(phase))*.92-.08
        elif airborne:
            thigh=.33+.27*sign+sin(t)*.14
            knee=-.62-.27*sign+cos(t)*.15
        elif crouching:
            thigh=.48+.13*i if row=='morph' else .55-.17*i
            knee=-thigh*1.92
        else:
            thigh=sign*.24+.023*sin(t)
            knee=-.11- max(0,sign)*.08
        if running:
            running_leg(side,phase/(2*pi))
        elif springing:
            joint=human.pose.bones['upper_leg.'+side]
            forward,height,pitch=JUMP_ANKLES[side][i]
            pose_leg(side,Vector((joint.head.x+sign*.023,-forward,height)),pitch)
        elif morphing:
            joint=human.pose.bones['upper_leg.'+side]
            forward=.139 if side=='L' else -.122
            pose_leg(side,Vector((joint.head.x+sign*.019,-forward,.071)),0)
        elif bracing:
            joint=human.pose.bones['upper_leg.'+side]
            if row=='fall':
                # Draw both knees up, then reach down in a staggered stance.
                height=([.248,.132] if side=='L' else [.181,.102])[i]
                forward=([.174,.175] if side=='L' else [-.048,-.088])[i]
                pitch=([.13,.025] if side=='L' else [-.30,-.10])[i]
            else:
                height=.071
                forward=([.175,.161,.145] if side=='L' else [-.088,-.105,-.122])[i]
                pitch=0
            pose_leg(side,Vector((joint.head.x+sign*.026,-forward,height)),pitch)
        else:
            rotate(human,'upper_leg.'+side,(1,0,0),thigh)
            rotate(human,'lower_leg.'+side,(1,0,0),knee)
            rotate(human,'foot.'+side,(1,0,0),-thigh-knee)
        travel=human.pose.bones['upper_leg.'+side].head.y-human.pose.bones['lower_leg.'+side].head.y
        front=min(.64,max(0,(travel-.030)*2.6)) if running or springing or bracing or morphing else max(0,.18*thigh)
        rear=min(.48,max(0,(-travel-.045)*2.15)) if running or springing or bracing or morphing else max(0,-.18*thigh)
        outward=-1 if exporting_rig else 1
        rotate(human,'skirt.front.'+side,(1,0,0),outward*front)
        rotate(human,'skirt.back.'+side,(1,0,0),-outward*rear)
        if running:
            rotate(human,'skirt.front.'+side+'.001',(1,0,0),outward*front*.19)
            rotate(human,'skirt.back.'+side+'.001',(1,0,0),-outward*rear*.18)
        hair_lag=([.48,.30,.15,-.05,-.13,-.16][i]*(1 if side=='L' else .72)) if springing else 0
        rotate(human,'tentacle.'+side,(1,0,0),-.13-(.23 if running else 0)+sin(phase)*.068+hair_lag)
        if springing:
            rotate(human,'tentacle.'+side,(0,1,0),-sign*(.13+.18*max(0,hair_lag)))
        rotate(human,'tentacle.'+side+'.001',(1,0,0),.09*cos(phase)+hair_lag*.43)
        rotate(human,'ribbon.hip.'+side+'.002',(1,0,0),-.19+sin(phase-.6)*.14+hair_lag*.4)
    for name in ('skirt.front','skirt.back'):
        rotate(human,name,(1,0,0),(-1 if exporting_rig else 1) * (.17 if 'front' in name else -.12) * (1 if running or crouching or airborne else .16))
    blink=bpy.data.objects['Body'].data.shape_keys.key_blocks['blink']
    blink.value=1 if row=='idle' and i==6 else .45 if row=='idle' and i==7 else 0
    grip=Vector((-.037,-.214,.864+hip_z+(.009*sin(t))))
    angle=.03
    if row in ('shoot','walkshoot'):
        grip.y+=.031*max(0,cos(t));angle=.05+.12*max(0,cos(t))
    if airborne: angle=.19 if row=='jump' else -.13
    if row=='land': angle=-.22+.075*i
    if row=='morph': angle=-.50
    if springing:
        grip.y-=[.052,0,0,.016,.028,-.038][i]
        grip.z+=weapon_lift
        angle=weapon_pitch
    if bracing:
        if row=='fall':
            grip.y+=.038
            grip.z+=.057-.032*i
            angle=-.26+.39*i
        else:
            grip.y-=.022
            grip.z-=.048*(2-i)
            angle=.46-.19*i
    gun.location=grip
    gun.rotation_euler=(angle,0,0)
    if throwing:
        gesture=[-.23,-.12,.095,-.262,-.207,-.135][i]
        for side,sign in [('L',1),('R',-1)]:
            wrist=(sign*.106,gesture if side=='R' else -.072,.84+hip_z+(.11 if i in (2,3) else 0))
            aim_arm(side,wrist,(sign*.7,.4,-.8),(sign*.18,-.8,.24))
        bomb.location=human.pose.bones['hand.R'].tail
    else:
        aim_arm('R',grip+Vector((-.029,.050,.001)),(-.45,.15,-1),(.15,-1,.15))
        aim_arm('L',grip+Vector((.055,-.123,.010)),(.7,.12,-1),(-.15,-1,.23))
    # Curl the real finger bones around the weapon grip.
    for side in ('L','R'):
        for digit in ('Middle','Ring','Little','Index'):
            for segment,amount in [('Proximal',.58),('Intermediate',.97),('Distal',.51)]:
                bone=human.pose.bones[f'{digit} {segment}.{side}']
                axis=(bone.tail-bone.head).cross(Vector((0,0,-1)))
                if axis.length>.001:
                    rotate(human,bone.name,axis,amount*(.46 if digit=='Index' else 1))
    # Normalize ground contact at the lowest shoe, independent of pose.
    if not airborne or (springing and i==0):
        deps=bpy.context.evaluated_depsgraph_get()
        shoes=bpy.data.objects['shoes'].evaluated_get(deps)
        lowest=min((shoes.matrix_world@v.co).z for v in shoes.data.vertices)
        human.location.z=-lowest
    else:
        human.location.z=0
    gun.location.z+=human.location.z
    bomb.location.z+=human.location.z
    update()
    return gun.matrix_world@Vector((0,-.335,.048))

def squid_pose(row,i):
    reset(squid)
    t=2*pi*i/(8 if row=='roll' else 4)
    for _,names,_ in chains:
        for depth,name in enumerate(names):
            squid.pose.bones[name].rotation_mode='XYZ'
            squid.pose.bones[name].rotation_euler.x=sin(t-depth*.7+(.6 if '_L' in name else -.6))*(.09 if row!='rig' else 0)
    if row=='rig':
        squid.location=(0,0,0)
        squid.rotation_euler=(0,0,0)
    elif row=='roll':
        squid.location=(0,0,.75)
        squid.rotation_euler=(0,0,t)
    else:
        squid.location=(0,0,.18)
        view=camera.matrix_world.to_quaternion()
        forward=view@Vector((.97,.12,-.15)).normalized()
        face=view@Vector((0,0,1))
        across=forward.cross(face).normalized()
        front=across.cross(forward)
        squid.rotation_euler=Matrix((across,-front,forward)).transposed().to_euler()
    update()

def projection(pos):
    uv=world_to_camera_view(scene,camera,Vector(pos))
    return [round(uv.x,6),round(1-uv.y,6)]

def ink_form_meshes():
    """Build alternate skinned meshes on the same armature as standard Cuttle."""
    import bmesh

    new_objects=[]
    paint=material('Ink Form tangerine',color=(1,.16,.044,1))
    shell=material('Ink Form racer top',color=(.055,.16,.31,1))
    skort=material('Ink Form fitted shorts',color=(.028,.045,.087,1))
    piping=material('Ink Form reflective lime',color=(.59,.90,.11,1))
    sole=material('Ink Form chalk sole',color=(.89,.93,.92,1))
    boot=material('Ink Form blue sneaker',color=(.055,.21,.56,1))
    dark_trim=material('Ink Form sneaker trim',color=(.022,.045,.11,1))
    palette.extend([paint,shell,skort,piping,sole,boot,dark_trim])

    def setmat(obj,mat):
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for poly in obj.data.polygons: poly.material_index=0

    def variant_mesh(source,name,mat):
        original=bpy.data.objects[source]
        obj=original.copy()
        obj.data=original.data.copy()
        obj.name=name
        scene.collection.objects.link(obj)
        setmat(obj,mat)
        new_objects.append(obj)
        return obj

    variant_mesh('hair','InkHair_Head',paint)
    variant_mesh('hairbase','InkHair_Base',paint)
    tentacle=variant_mesh('tentacle','InkHair_Tentacles',paint)
    variant_mesh('tops','InkSport_Top',shell)
    update()
    mw=tentacle.matrix_world.copy()
    inv=mw.inverted()
    rig_inv=human.matrix_world.inverted()
    for v in tentacle.data.vertices:
        p=rig_inv@mw@v.co
        if p.z>1.105:continue
        side='L' if p.x>=0 else 'R'
        nearest=None
        for i in range(5):
            n='tentacle.'+side+(f'.{i:03d}' if i else '')
            chain=human.data.bones[n]
            a,b=chain.head_local,chain.tail_local
            axis=b-a
            u=max(0,min(1,(p-a).dot(axis)/axis.length_squared))
            closest=a+axis*u
            if nearest is None or (p-closest).length<(p-nearest).length:nearest=closest
        factor=1.23+.34*max(0,min(1,(1.105-p.z)/.28))
        p=nearest+(p-nearest)*factor
        v.co=inv@human.matrix_world@p

    # Tailor a clean, fitted pair of shorts from a copy of Cuttle's skinned mesh.
    body=bpy.data.objects['Bodybase']
    shorts=body.copy()
    shorts.data=body.data.copy()
    scene.collection.objects.link(shorts)
    shorts.name='InkSport_Shorts'
    shorts.hide_render=False
    if shorts.data.shape_keys: shorts.shape_key_clear()
    world=shorts.matrix_world.copy()
    inverse=world.inverted()
    mesh=bmesh.new()
    mesh.from_mesh(shorts.data)
    normal=(world.to_3x3().transposed()@Vector((0,0,1))).normalized()
    for z,lower in [(.545,True),(.760,False)]:
        cut=list(mesh.verts)+list(mesh.edges)+list(mesh.faces)
        bmesh.ops.bisect_plane(mesh,geom=cut,dist=.000001,plane_co=inverse@Vector((0,0,z)),plane_no=normal,clear_inner=lower,clear_outer=not lower)
    mesh.normal_update()
    for vert in mesh.verts:
        p=world@(vert.co+vert.normal*.006)
        center=0 if p.z>.666 else (.048 if p.x>0 else -.048)
        p.x=center+(p.x-center)*1.055
        p.y=(p.y+.012)*1.085-.021
        vert.co=inverse@p
    mesh.to_mesh(shorts.data)
    mesh.free()
    setmat(shorts,skort)
    new_objects.append(shorts)

    def skin_to(obj,bone_name):
        transform=obj.matrix_world.copy()
        obj.name='InkSport_'+obj.name.replace(' ','_')
        obj.parent=human
        obj.parent_type='BONE'
        obj.parent_bone=bone_name
        obj.matrix_world=transform
        update()
        new_objects.append(obj)
        return obj

    def attached_ell(name,loc,size,mat,bone):
        o=ellipsoid(name,loc,size,mat,None,24,14)
        update()
        return skin_to(o,bone)

    def attached_box(name,loc,size,mat,bone,bevel=.009):
        o=box(name,loc,size,mat,None,bevel)
        update()
        return skin_to(o,bone)

    for side,sign in [('L',1),('R',-1)]:
        x=sign*.050
        attached_box('Oversize skate sole '+side,(x,-.027,.027),(.114,.223,.044),sole,'foot.'+side,.017)
        attached_ell('Tapered skate upper '+side,(x,-.033,.066),(.057,.103,.053),boot,'foot.'+side)
        attached_ell('Padded ankle collar '+side,(x,.024,.092),(.054,.051,.060),dark_trim,'foot.'+side)
        attached_box('Lime heel cage '+side,(x,.061,.057),(.083,.053,.042),piping,'foot.'+side,.014)
        for i in range(3):
            attached_box('Speed lace '+side,(x,-.072+i*.025,.100+i*.003),(.065,.011,.007),sole,'foot.'+side,.003)
        attached_box('Shoulder tab '+side,(sign*.063,-.059,.995),(.038,.051,.015),piping,'Chest',.006)
    attached_box('Asymmetric zip patch',(.045,-.137,.919),(.040,.014,.023),piping,'Chest',.004)
    attached_box('Belt snap',(-.034,-.089,.749),(.035,.017,.029),sole,'Hips',.005)
    return new_objects


import json
only_proof='CUTTLE_PROOF' in environ
selected_style=environ.get('CUTTLE_STYLE')
selected_rows=set(environ.get('CUTTLE_ROWS','').split(',')) if environ.get('CUTTLE_ROWS') else None
rows={'idle':10,'walk':8,'shoot':5,'walkshoot':8,'jump':6,'fall':2,'land':3,'morph':2,'swim':4,'roll':8,'bomb':6}
if 'CUTTLE_LOCAL_GLB' in environ:
    # Export the humanoid and the original roll squid.
    squid_pose('rig',0)
    body_image=bpy.data.images.load(str(png/'cuttlebody.png'),check_existing=True)
    socks_image=bpy.data.images.load(str(png/'sox.png'),check_existing=True)
    base=np.empty(len(body_image.pixels),dtype=np.float32)
    overlay=np.empty(len(socks_image.pixels),dtype=np.float32)
    body_image.pixels.foreach_get(base)
    socks_image.pixels.foreach_get(overlay)
    rgba,layer=base.reshape(-1,4),overlay.reshape(-1,4)
    rgba[:,:3]=rgba[:,:3]*(1-layer[:,3:])+layer[:,:3]*layer[:,3:]
    body_composite=bpy.data.images.new('Cuttle stockings',*body_image.size,alpha=True)
    body_composite.pixels.foreach_set(base)
    body_composite.filepath_raw=str(output/'private-stockings-composite.png')
    body_composite.file_format='PNG'
    body_composite.save()
    body_composite.pack()
    ink_form=ink_form_meshes()
    keep=set(human_objects+gun_objects+bomb_objects+squid_objects+ink_form)
    for obj in list(scene.objects):
        if obj not in keep: bpy.data.objects.remove(obj,do_unlink=True)
    for obj in human_objects+ink_form:
        if obj.type!='MESH' or not obj.data.shape_keys: continue
        for key in list(obj.data.shape_keys.key_blocks)[::-1]:
            if key.name not in ('Basis','blink','high_heel','breast_yose'):
                obj.shape_key_remove(key)
    for mat in palette:
        nodes,links=mat.node_tree.nodes,mat.node_tree.links
        images=[x.image for x in nodes if x.type=='TEX_IMAGE']
        albedo=nodes.get('RGB')
        base=tuple(albedo.outputs[0].default_value) if albedo else (1,1,1,1)
        nodes.clear()
        out=nodes.new('ShaderNodeOutputMaterial')
        shader=nodes.new('ShaderNodeBsdfPrincipled')
        links.new(shader.outputs[0],out.inputs[0])
        shader.inputs['Base Color'].default_value=base
        if images:
            tex=nodes.new('ShaderNodeTexImage')
            tex.image=body_composite if mat.name=='body' else images[0]
            links.new(tex.outputs['Color'],shader.inputs['Base Color'])
    frame=1
    poses=[bone for bone in human.pose.bones if not bone.name.endswith('_end')]
    for row,count in rows.items():
        if row in ('swim','roll'): continue
        for i in range(count):
            human.location.z=0
            human_pose(row,i,count)
            for bone in poses:
                bone.rotation_mode='QUATERNION'
                for prop in ('location','rotation_quaternion','scale'):
                    bone.keyframe_insert(data_path=prop,frame=frame,group=bone.name)
            for obj in (human,gun,bomb):
                for prop in ('location','rotation_euler'):
                    obj.keyframe_insert(data_path=prop,frame=frame)
            bpy.data.objects['Body'].data.shape_keys.key_blocks['blink'].keyframe_insert(data_path='value',frame=frame)
            frame+=1
    scene.frame_start=1
    scene.frame_end=frame-1
    scene.render.fps=24
    scene.frame_set(1)
    bpy.ops.export_scene.gltf(filepath=environ['CUTTLE_LOCAL_GLB'],export_format='GLB',
        export_animation_mode='SCENE',export_all_influences=False,export_frame_range=True,
        export_extras=False)
    (output/'private-stockings-composite.png').unlink()
    sys.exit(0)

for style in ('soft','mtoon'):
    if selected_style and style!=selected_style: continue
    for mat in palette:
        nodes=mat.node_tree.nodes
        toony=.90 if style=='mtoon' else .14
        shift=.015
        nodes['Key direction'].inputs[1].default_value=Vector((.24,-.62,.70) if style=='mtoon' else (-.65,-.52,.66)).normalized()
        ramp=nodes['MToon shading']
        ramp.inputs['From Min'].default_value=-1+toony-shift
        ramp.inputs['From Max'].default_value=1-toony-shift
        nodes['Shade color'].inputs[2].default_value=(.52,.40,.56,1) if style=='mtoon' else (.86,.74,.79,1)
    projection_file=output/f'{style}-projection.json'
    metadata=json.loads(projection_file.read_text()) if selected_rows else {}
    for row,count in rows.items():
        if selected_rows and row not in selected_rows: continue
        for i in range(count):
            if only_proof and (row,i) not in [('idle',0),('walk',2),('walk',4),('shoot',0),('land',0),('swim',0),('roll',1),('bomb',2)]: continue
            is_squid=row in ('swim','roll')
            visibility(human_objects,not is_squid)
            visibility(squid_objects,is_squid)
            visibility(gun_objects,not is_squid and row not in ('morph','bomb'))
            visibility(bomb_objects,row=='bomb' and i<3)
            human.location.z=0
            if is_squid: squid_pose(row,i)
            else: muzzle=human_pose(row,i,count)
            name=f'{row}-{i}'
            pivot=(0,0,.75 if row=='roll' else 0)
            metadata[name]={'pivot':projection(pivot),'muzzle':projection(muzzle) if not is_squid else None}
            scene.render.filepath=str(output/f'{style}-{name}.png')
            bpy.ops.render.render(write_still=True)
    projection_file.write_text(json.dumps(metadata))
