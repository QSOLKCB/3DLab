"""Blender 4.3.2 --background --factory-startup --python tools/arm.py"""
from pathlib import Path
from math import radians
import bpy
from mathutils import Quaternion, Vector

root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.fps=24
scene.frame_start=0
scene.frame_end=48
parts=[]
colours={}
for key,rgb in [('Carbon',(.022,.044,.075)),('Shell',(.83,.76,.63)),('Signal',(1,.12,.012)),('Blue',(.02,.57,.88))]:
    mat=bpy.data.materials.new(key)
    mat.diffuse_color=(*rgb,1)
    mat.metallic=.28
    mat.roughness=.34
    colours[key]=mat


def piece(bone,colour,location,dimensions,slide=0,axis=None):
    if axis:
        bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=dimensions[0],depth=dimensions[1],
            rotation=(radians(90) if axis=='Y' else 0,0,0),location=location)
    else:
        bpy.ops.mesh.primitive_cube_add(size=1,location=location)
    obj=bpy.context.object
    if not axis:
        obj.dimensions=dimensions
    bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bevel=obj.modifiers.new('Chamfer','BEVEL')
    bevel.width=.018
    bevel.segments=1
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    obj.data.materials.append(colours[colour])
    group=obj.vertex_groups.new(name=bone)
    group.add(range(len(obj.data.vertices)),1,'REPLACE')
    if slide:
        group=obj.vertex_groups.new(name='Left' if slide<0 else 'Right')
        group.add(range(len(obj.data.vertices)),1,'REPLACE')
    parts.append(obj)


for z,r,h,c in [(.1,.68,.2,'Carbon'),(.24,.56,.12,'Signal'),(.34,.46,.1,'Shell')]:
    piece('Base',c,(0,0,z),(r,h),axis='Z')
piece('Base','Carbon',(0,0,.58),(.62,.59,.46))
for joint,x,z in [('Shoulder',0,.8),('Elbow',0,2.25),('Wrist',1.4,2.25)]:
    for r,d,c in [(.31,.62,'Carbon'),(.24,.68,'Signal'),(.16,.71,'Shell'),(.08,.74,'Blue')]:
        piece(joint,c,(x,0,z),(r,d),axis='Y')
piece('Shoulder','Shell',(0,0,1.52),(.43,.43,1.32))
piece('Shoulder','Carbon',(0,-.22,1.52),(.23,.06,.74))
for z in (1.34,1.52,1.70):
    piece('Shoulder','Blue',(0,-.26,z),(.15,.03,.065))
piece('Elbow','Signal',(.7,0,2.25),(1.27,.41,.38))
piece('Elbow','Carbon',(.7,0,2.25),(.71,.47,.22))
piece('Wrist','Carbon',(1.4,0,1.91),(.38,.37,.53))
piece('Wrist','Shell',(1.4,0,1.65),(.97,.46,.18))
for s in [-1,1]:
    piece('Wrist','Signal',(1.4+s*.4,0,1.36),(.15,.32,.45),s)
    piece('Wrist','Carbon',(1.4+s*.32,0,1.19),(.19,.28,.15),s)

bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active=parts[0]
bpy.ops.object.join()
arm=bpy.context.object
arm.name='Gripper'
arm.shape_key_add(name='Basis')
jaw=arm.shape_key_add(name='Close')
for vert in arm.data.vertices:
    for group in vert.groups:
        label=arm.vertex_groups[group.group].name
        if label in ('Left','Right'):
            jaw.data[vert.index].co.x+=.21 if label=='Left' else -.21
bpy.ops.object.armature_add(enter_editmode=True)
rig=bpy.context.object
rig.name='Lift'
bones=rig.data.edit_bones
bones.remove(bones[0])
last=None
for name,a,b in [('Base',(0,0,0),(0,0,.8)),('Shoulder',(0,0,.8),(0,0,2.25)),
                 ('Elbow',(0,0,2.25),(1.4,0,2.25)),('Wrist',(1.4,0,2.25),(1.4,0,1.65))]:
    bone=bones.new(name)
    bone.head=a
    bone.tail=b
    bone.parent=last
    last=bone
bpy.ops.object.mode_set(mode='OBJECT')
arm.parent=rig
arm.modifiers.new('Joints','ARMATURE').object=rig
for name,angles,close in [('Reach',(26,-15,-11),1),('Fold',(-22,35,-13),.25)]:
    for frame,amount in [(0,0),(24,1),(48,0)]:
        for key,angle in zip(('Shoulder','Elbow','Wrist'),angles):
            bone=rig.pose.bones[key]
            axis=bone.bone.matrix_local.to_3x3().inverted() @ Vector((0,1,0))
            bone.rotation_quaternion=Quaternion(axis,radians(angle*amount))
            bone.keyframe_insert('rotation_quaternion',frame=frame)
        jaw.value=close*amount
        jaw.keyframe_insert('value',frame=frame)
    for obj in [rig,arm.data.shape_keys]:
        anim=obj.animation_data
        track=anim.nla_tracks.new()
        track.name=name
        track.strips.new(name,0,anim.action)
        anim.action=None
scene.frame_set(0)
bpy.ops.export_scene.gltf(filepath=str(root/'site/media/lift.glb'),export_format='GLB',
    export_animation_mode='NLA_TRACKS',export_force_sampling=True,export_yup=True,
    export_morph_normal=False,export_optimize_animation_size=True)
