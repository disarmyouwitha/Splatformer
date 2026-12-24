"""Render Cuttle locally with Blender 4.5: blender -b -P this.py -- MODEL_DIRECTORY OUTPUT_DIRECTORY."""
import bpy
import bmesh
import numpy as np
from math import sin, cos, pi, radians, acos
import sys
import tarfile
from pathlib import Path
from mathutils import Matrix, Vector, Quaternion
from bpy_extras.object_utils import world_to_camera_view

source, output = map(Path, sys.argv[sys.argv.index('--')+1:])
output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(source/'fbx/cuttle.fbx'),use_image_search=False)
scene=bpy.context.scene
human=bpy.data.objects['Armature']
human_objects=list(bpy.context.scene.objects)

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

with tarfile.open(source/'cuttle_v1.00.unitypackage') as package:
    for member in package:
        if member.name.endswith('/pathname') and package.extractfile(member).read().strip().endswith(b'/IKA.fbx'):
            squid_source=output/'private-squid.fbx'
            squid_source.write_bytes(package.extractfile(member.name.removesuffix('/pathname')+'/asset').read())
            break
    else:
        raise RuntimeError('IKA.fbx is missing from the purchased Unity package.')
bpy.ops.import_scene.fbx(filepath=str(squid_source),use_image_search=False)
squid_source.unlink()
squid=bpy.data.objects['IKA.001']
squid.name='Cuttle Squid Rig'
squid_mesh=bpy.data.objects['IKA']
# IKA is packaged as a rigged mesh without a material. Give it simple ink
# colors and dedicated cuttlefish eyes, leaving the humanoid face on Cuttle.
ink=material('Squid orange',color=(.93,.25,.025,1))
eye=material('Squid eyes',color=(.98,.87,.69,1))
pupil=material('Squid pupil',color=(.06,.019,.045,1))
tip_ink=material('Squid dark ink',color=(.58,.030,.115,1))
palette.extend([ink,eye,pupil,tip_ink])
squid_mesh.data.materials.append(ink)
# Replace the model's original club-ended arms with the tapered, skinned
# volumes below. Keep the mantle and its native rig, and close the arm bases
# with the new meshes.
while squid_mesh.data.shape_keys:
    squid_mesh.shape_key_remove(squid_mesh.data.shape_keys.key_blocks[-1])
arm_groups={g.index for g in squid_mesh.vertex_groups if g.name.startswith(('tentacle.','leg.'))}
arm_vertices={v.index for v in squid_mesh.data.vertices
              if sum(g.weight for g in v.groups if g.group in arm_groups)>.73}
squid_bmesh=bmesh.new()
squid_bmesh.from_mesh(squid_mesh.data)
faces=[f for f in squid_bmesh.faces if all(v.index in arm_vertices for v in f.verts)]
bmesh.ops.delete(squid_bmesh,geom=faces,context='FACES_ONLY')
bmesh.ops.delete(squid_bmesh,geom=[v for v in squid_bmesh.verts if not v.link_faces],context='VERTS')
squid_bmesh.to_mesh(squid_mesh.data)
squid_bmesh.free()
squid_objects=[squid,squid_mesh]
def ellipsoid(name,center,scales,mat,parent):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8)
    ob=bpy.context.object
    ob.name=name
    ob.parent=parent
    ob.location=center
    ob.scale=scales
    ob.data.materials.append(mat)
    for face in ob.data.polygons: face.use_smooth=True
    return ob
for side in [-1,1]:
    squid_objects.append(ellipsoid('Cuttlefish eye',(side*.040,-.055,.096),(.027,.019,.037),eye,squid))
    squid_objects.append(ellipsoid('Cuttlefish pupil',(side*.040,-.068,.098),(.017,.010,.024),pupil,squid))

def arm_mesh(name,names,radius):
    # Add sculpted arm volume to the licensed rig's existing arm chains. Each
    # ring is blended across neighboring bones to keep the bends rounded.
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
    deform=obj.modifiers.new('Cuttle arm skin','ARMATURE');deform.object=squid
    return obj

for side in ('L','R'):
    long=[f'tentacle.{side}'+(f'.{i:03d}' if i else '') for i in range(4)]
    squid_objects.append(arm_mesh('Broad tentacle '+side,long,.044))
    for family in ('front','back'):
        for first in (0,2):
            names=[f'leg.{family}.{side}'+(f'.{i:03d}' if i else '') for i in (first,first+1)]
            squid_objects.append(arm_mesh(f'{family} arm {side} {first}',names,.024 if first else .028))

gun=bpy.data.objects.new('Ink sprayer',None)
scene.collection.objects.link(gun)
gun_objects=[gun]
green=material('Sprayer lime',color=(.38,.64,.035,1))
dark=material('Sprayer plum',color=(.07,.05,.10,1))
orange=material('Sprayer orange',color=(1,.29,.024,1))
palette.extend([green,dark,orange])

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
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=radius,depth=length)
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
    box('Receiver',(0,-.115,.041),(.089,.248,.084),green,gun),
    box('Grip',(0,0,-.018),(.040,.050,.076),dark,gun,.008),
    box('Front grip',(0,-.192,-.020),(.050,.060,.048),green,gun,.009),
    ellipsoid('Ink cartridge',(0,-.096,.110),(.049,.105,.047),orange,gun),
    cylinder('Cartridge cap',(0,-.016,.110),.038,.028,dark,gun),
    cylinder('Barrel',(0,-.260,.048),.029,.110,dark,gun),
    cylinder('Muzzle collar',(0,-.307,.048),.038,.035,orange,gun),
    cylinder('Muzzle opening',(0,-.326,.048),.024,.005,dark,gun)
])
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
    shin=human.pose.bones['lower_leg.'+side]
    target=Vector((upper.head.x,-forward,.071+lift+max(pitch,0)*.066))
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
    hips=human.pose.bones['Hips']
    mat=hips.matrix.copy()
    mat.translation.z+=hip_z+.008*cos(t)
    hips.matrix=mat
    update()
    rotate(human,'Spine',(1,0,0),lean)
    rotate(human,'Head',(1,0,0),-.07+sin(t)*.035)
    rotate(human,'Head',(0,0,1),-.12)
    rotate(human,'Chest',(0,0,1),.09*cos(t) if running else -.035)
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
        else:
            rotate(human,'upper_leg.'+side,(1,0,0),thigh)
            rotate(human,'lower_leg.'+side,(1,0,0),knee)
            rotate(human,'foot.'+side,(1,0,0),-thigh-knee)
        travel=human.pose.bones['upper_leg.'+side].head.y-human.pose.bones['lower_leg.'+side].head.y
        front=min(.54,max(0,(travel-.055)*2.65)) if running else max(0,.18*thigh)
        rear=min(.46,max(0,(-travel-.055)*2.45)) if running else max(0,-.18*thigh)
        rotate(human,'skirt.front.'+side,(1,0,0),front)
        rotate(human,'skirt.back.'+side,(1,0,0),-rear)
        if running:
            rotate(human,'skirt.front.'+side+'.001',(1,0,0),front*.29)
            rotate(human,'skirt.back.'+side+'.001',(1,0,0),-rear*.25)
        rotate(human,'tentacle.'+side,(1,0,0),-.19-(.39 if running else 0)+sin(phase)*.10)
        rotate(human,'tentacle.'+side+'.001',(1,0,0),.09*cos(phase))
        rotate(human,'ribbon.hip.'+side+'.002',(1,0,0),-.19+sin(phase-.6)*.14)
    for name in ('skirt.front','skirt.back'):
        rotate(human,name,(1,0,0),(.17 if 'front' in name else -.12) * (1 if running or crouching or airborne else .16))
    blink=bpy.data.objects['Body'].data.shape_keys.key_blocks['blink']
    blink.value=1 if row=='idle' and i==6 else .45 if row=='idle' and i==7 else 0
    grip=Vector((-.037,-.214,.864+hip_z+(.009*sin(t))))
    angle=.03
    if row in ('shoot','walkshoot'):
        grip.y+=.031*max(0,cos(t));angle=.05+.12*max(0,cos(t))
    if airborne: angle=.19 if row=='jump' else -.13
    if row=='land': angle=-.22+.075*i
    if row=='morph': angle=-.50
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
    if not airborne:
        deps=bpy.context.evaluated_depsgraph_get()
        shoes=bpy.data.objects['shoes'].evaluated_get(deps)
        lowest=min((shoes.matrix_world@v.co).z for v in shoes.data.vertices)
        human.location.z=-lowest
    else:
        human.location.z=0
    gun.location.z+=human.location.z
    bomb.location.z+=human.location.z
    update()
    return gun.matrix_world@Vector((0,-.328,.048))

def squid_pose(row,i):
    reset(squid)
    t=2*pi*i/(8 if row=='roll' else 4)
    for side,sign in [('L',1),('R',-1)]:
        ripple=sin(t+sign*.75)*.18
        # In the upright rig the mantle axis is +Z. All arm chains point
        # toward -Z, which becomes the wake side when the mantle tips forward.
        for segment,spread in enumerate((.72,.46,.23,.10)):
            suffix=f'.{segment:03d}' if segment else ''
            orient(squid,'tentacle.'+side+suffix,(sign*spread,.11+ripple*(segment+1),-.86))
        squid.pose.bones['tentacle.'+side].scale.y=.77
        for prefix in ('leg.front.','leg.back.'):
            for suffix in ('','.001','.002','.003'):
                spread=.30 if suffix in ('','.001') else .61
                orient(squid,prefix+side+suffix,(sign*spread,.08+ripple,-.94))
            for suffix in ('','.002'):
                squid.pose.bones[prefix+side+suffix].scale.y=2.65 if suffix else 2.28
    if row=='rig':
        squid.location=(0,0,0)
        squid.rotation_euler=(0,0,0)
    elif row=='roll':
        squid.location=(0,0,.75)
        squid.rotation_euler=(0,0,t)
    else:
        squid.location=(0,0,.18)
        squid.rotation_euler=(pi*.42,0,-.16)
    update()

def projection(pos):
    uv=world_to_camera_view(scene,camera,Vector(pos))
    return [round(uv.x,6),round(1-uv.y,6)]

import json
from os import environ
only_proof='CUTTLE_PROOF' in environ
selected_style=environ.get('CUTTLE_STYLE')
selected_rows=set(environ.get('CUTTLE_ROWS','').split(',')) if environ.get('CUTTLE_ROWS') else None
rows={'idle':10,'walk':8,'shoot':5,'walkshoot':8,'jump':6,'fall':2,'land':3,'morph':2,'swim':4,'roll':8,'bomb':6}
if 'CUTTLE_LOCAL_GLB' in environ:
    # Keep both gameplay rigs in the runtime model.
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
    keep=set(human_objects+gun_objects+bomb_objects+squid_objects)
    for obj in list(scene.objects):
        if obj not in keep: bpy.data.objects.remove(obj,do_unlink=True)
    for obj in human_objects:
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
