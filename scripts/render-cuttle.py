"""Render Cuttle locally with Blender 4.5: blender -b -P this.py -- MODEL_DIRECTORY OUTPUT_DIRECTORY."""
import bpy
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
squid_mesh=bpy.data.objects['IKA']
# IKA is packaged as a rigged mesh without a material. Give it simple ink
# colors and dedicated cuttlefish eyes, leaving the humanoid face on Cuttle.
ink=material('Squid orange',color=(.93,.25,.025,1))
eye=material('Squid eyes',color=(.98,.87,.69,1))
pupil=material('Squid pupil',color=(.06,.019,.045,1))
palette.extend([ink,eye,pupil])
squid_mesh.data.materials.append(ink)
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
    squid_objects.append(ellipsoid('Cuttlefish eye',(side*.040,-.055,.096),(.025,.017,.033),eye,squid))
    squid_objects.append(ellipsoid('Cuttlefish pupil',(side*.040,-.068,.098),(.016,.009,.022),pupil,squid))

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

def human_pose(row,i,count):
    reset(human)
    t=2*pi*i/count
    running=row in ('walk','walkshoot')
    airborne=row in ('jump','fall')
    crouching=row in ('land','morph')
    throwing=row=='bomb'
    lean= .12 if running else .035
    hip_z=0
    if running: hip_z=-.036+.025*abs(sin(t))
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
        rotate(human,'upper_leg.'+side,(1,0,0),thigh)
        rotate(human,'lower_leg.'+side,(1,0,0),knee)
        rotate(human,'foot.'+side,(1,0,0),-thigh-knee+(.19*max(0,-stride) if running else 0))
        skirt=.18*thigh
        rotate(human,'skirt.front.'+side,(1,0,0),max(0,skirt))
        rotate(human,'skirt.back.'+side,(1,0,0),min(0,skirt))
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
    squid.location=(0,0,.17)
    t=2*pi*i/(8 if row=='roll' else 4)
    if row=='roll':
        squid.rotation_euler=(0,0,t)
        squid.location.z=.75
    else:
        # The mantle points forward while the arm fins fan out behind it.
        squid.rotation_euler=(pi*.34,0,-.24 if row=='swim' else 0)
    for idx,side in enumerate(('L','R')):
        rotate(squid,'tentacle.'+side,(0,1,0),sin(t+idx*pi)*.19)
        rotate(squid,'tentacle.'+side+'.002',(0,1,0),sin(t-.8+idx*pi)*.25)
        for prefix in ('leg.front.','leg.back.'):
            rotate(squid,prefix+side,(1,0,0),.34*sin(t+idx*pi))
    update()

def projection(pos):
    uv=world_to_camera_view(scene,camera,Vector(pos))
    return [round(uv.x,6),round(1-uv.y,6)]

import json
from os import environ
only_proof='CUTTLE_PROOF' in environ
selected_style=environ.get('CUTTLE_STYLE')
rows={'idle':10,'walk':8,'shoot':5,'walkshoot':8,'jump':6,'fall':2,'land':3,'morph':2,'swim':4,'roll':8,'bomb':6}
if 'CUTTLE_LOCAL_GLB' in environ:
    # Export the humanoid gameplay rig; swim and roll use rendered frames.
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
    keep=set(human_objects+gun_objects+bomb_objects)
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
    metadata={}
    for row,count in rows.items():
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
    (output/f'{style}-projection.json').write_text(json.dumps(metadata))
