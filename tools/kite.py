"""Build 3DLab's twin-boom survey jet with Blender 4.3.2."""
import math
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
def material(name, rgb, metal=.24):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    pins = m.node_tree.nodes['Principled BSDF'].inputs
    pins['Metallic'].default_value = metal
    pins['Roughness'].default_value = .34
    pins['Base Color'].default_value = [(c/255)**2.2 for c in bytes.fromhex(rgb)]+[1]
    m.diffuse_color = pins['Base Color'].default_value
    return m

white = material('Pearl','f6efe0')
dark = material('Carbon','273744')
blue = material('Tint','156495',.52)
orange = material('Signal','ff490c')
glow = material('Plasma','3dfaff')
pins = glow.node_tree.nodes['Principled BSDF'].inputs
pins['Emission Color'].default_value = (.05,.72,1,1)
pins['Emission Strength'].default_value = 3

parts = ['Fuselage', 'Canopy frame', 'Canopy glass', 'Dorsal stripe']
for side in ['Port','Starboard']:
    parts.extend(f'{side} · {name}' for name in [
        'Wing', 'Wing stripe', 'Winglet', 'Engine core', 'Nacelle',
        'Engine stripe', 'Nozzle', 'Afterburner', 'Exhaust', 'Fin', 'Stabiliser'])
names = iter(parts)

def finish(m, bevel=.04):
    obj = bpy.context.object
    obj.name = next(names)
    obj.data.name = obj.name
    obj.data.materials.append(m)
    if bevel:
        edge = obj.modifiers.new('Edge', 'BEVEL')
        edge.width = bevel
        edge.segments = 2
        bpy.ops.object.modifier_apply(modifier=edge.name)

def shell(x,y,z,w,d,h,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,location=(x,y,z))
    obj = bpy.context.object
    obj.scale = (w,d,h)
    finish(m,0)

def jet(x,y,z,r,l,m):
    bpy.ops.mesh.primitive_cylinder_add(vertices=16,radius=r,depth=l,location=(x,y,z),rotation=(math.pi/2,0,0))
    finish(m,.018)

def fin(points, thickness, m):
    offset = Vector(thickness)*.5
    p = [Vector(v)+k*offset for k in [-1,1] for v in points]
    faces = [(0,3,2,1),(4,5,6,7)]+[(i,(i+1)%4,(i+1)%4+4,i+4) for i in range(4)]
    data=bpy.data.meshes.new('Panel')
    data.from_pydata(p,[],faces)
    obj=bpy.data.objects.new('Panel',data)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active=obj
    import bmesh
    bm=bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    finish(m,.025)

shell(0,.25,0,.69,3.45,.63,white)
shell(0,.83,.41,.48,1.57,.47,dark)
shell(0,.94,.47,.456,1.39,.46,blue)
shell(0,-1.33,.37,.33,1.44,.28,orange)
for s in [-1,1]:
    fin([(s*.28,1.62,.04),(s*4.77,-1.36,.08),(s*4.78,-1.93,.08),(s*.29,-1.33,.08)],(0,0,.18),white)
    fin([(s*3.15,-.25,.16),(s*3.72,-.66,.16),(s*3.74,-1.74,.18),(s*3.2,-1.66,.18)],(0,0,.04),orange)
    fin([(s*4.49,-1.1,.11),(s*4.85,-1.37,.48),(s*4.96,-2,.58),(s*4.5,-1.92,.13)],(.05,0,.07),orange)
    x=s*1.27
    jet(x,-.59,.04,.48,3.45,dark)
    jet(x,-.5,.04,.515,2.45,white)
    jet(x,-1.64,.04,.53,.64,orange)
    jet(x,-2.27,.04,.43,.52,dark)
    jet(x,-2.54,.04,.35,.06,glow)
    jet(x,-2.58,.04,.22,.06,blue)
    fin([(x,-.46,.41),(x+s*.56,-1.87,1.78),(x+s*.6,-2.31,1.74),(x,-2.18,.38)],(.14,0,0),orange)
    fin([(x,-1.5,0),(s*2.73,-2.46,.11),(s*2.7,-2.79,.11),(x,-2.4,.02)],(0,0,.14),dark)
# Save individual parts for editing. Only the runtime GLB is joined.
media = Path(__file__).resolve().parents[1] / 'site' / 'media'
assert len(bpy.context.scene.objects) == len(parts)
bpy.context.scene.name = 'Kite'
bpy.context.scene.unit_settings.system = 'METRIC'
bpy.ops.object.select_all(action='DESELECT')
bpy.context.view_layer.objects.active = bpy.data.objects['Fuselage']
bpy.context.preferences.filepaths.save_version = 0
for area in bpy.context.screen.areas:
    if area.type == 'VIEW_3D':
        space = area.spaces.active
        space.shading.color_type = 'MATERIAL'
        space.overlay.show_floor = False
        space.overlay.show_axis_x = space.overlay.show_axis_y = False
        space.overlay.show_cursor = False
        space.region_3d.view_distance = 12
        space.region_3d.view_rotation = Vector((-6,-8,-5)).to_track_quat('-Z','Y')
bpy.ops.wm.save_as_mainfile(filepath=str(media/'Kite.blend'),compress=True,copy=True)

bpy.ops.object.select_all(action='SELECT')
bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
bpy.ops.object.join()
bpy.context.scene.cursor.location=(0,0,0)
bpy.ops.object.origin_set(type='ORIGIN_CURSOR')
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
bpy.context.object.name='Kite'
path=media/'kite.glb'
bpy.ops.export_scene.gltf(filepath=str(path),export_format='GLB',export_apply=True)
