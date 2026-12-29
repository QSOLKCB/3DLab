"""Run in Blender on the files downloaded by interchange.py."""
from pathlib import Path
import sys
import bpy

root = Path(sys.argv[sys.argv.index('--')+1])


def load(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    assert 'FINISHED' in bpy.ops.import_scene.gltf(filepath=str(root/name))
    return [o for o in bpy.context.scene.objects if o.type == 'MESH']


terrain, = load('region.glb')
assert terrain['seed'] == 1983 and terrain['format'] == '3dlab.region/1'
assert len(terrain.data.polygons) == 10368 and len(terrain.data.vertices) == 5329
assert terrain.data.color_attributes and terrain.data.materials[0].name == 'Living'
points = [terrain.matrix_world @ v.co for v in terrain.data.vertices]
for axis in [0,1]:
    assert abs(min(p[axis] for p in points)) < .0001
    assert abs(max(p[axis] for p in points)-576) < .0001
print('Blender elevation', min(p.z for p in points),max(p.z for p in points))
assert 'FINISHED' in bpy.ops.export_scene.gltf(filepath=str(root/'returned.glb'),
    export_format='GLB',export_extras=True,export_yup=True)
meshes = load('expanded.glb')
print('Actions',list(bpy.data.actions.keys()),'materials',list(bpy.data.materials.keys()))
assert any(o.find_armature() for o in meshes)
assert any(o.data.shape_keys and len(o.data.shape_keys.key_blocks)>1 for o in meshes)
assert len(bpy.data.materials)==4
for clip in ['Reach','Fold']:
    assert any(clip in a.name for a in bpy.data.actions)

# Compare world samples independently of Blender's vertex and face ordering.
def lattice(name):
    import json
    import struct
    data = (root/name).read_bytes()
    size = struct.unpack_from('<I',data,12)[0]
    doc = json.loads(data[20:20+size])

    def values(i):
        a = doc['accessors'][i]
        v = doc['bufferViews'][a['bufferView']]
        offset = 28+size+v.get('byteOffset',0)+a.get('byteOffset',0)
        fmt = '<3f' if a['type']=='VEC3' else '<H'
        stride = v.get('byteStride',struct.calcsize(fmt))
        return [struct.unpack_from(fmt,data,offset+j*stride) for j in range(a['count'])]

    prim = doc['meshes'][0]['primitives'][0]
    positions, normals, colors = [values(prim['attributes'][k]) for k in ['POSITION','NORMAL','COLOR_0']]
    samples = {(x,z):(y,*normal,*color) for (x,y,z),normal,color in zip(positions,normals,colors,strict=True)}
    corners = [positions[i][::2] for i, in values(prim['indices'])]
    faces = set()
    for i in range(0,len(corners),3):
        a,b,c = corners[i:i+3]
        faces.add(min((a,b,c),(b,c,a),(c,a,b)))
    return doc['nodes'][0]['extras'],samples,faces


meta, a, triangles = lattice('region.glb')
other, b, returned = lattice('returned.glb')
assert meta == other and triangles == returned and len(triangles)==10368
assert a.keys()==b.keys() and len(a)==5329
errors = [max(abs(a[p][i]-b[p][i]) for p in a) for i in range(7)]
print('Maximum change in elevation, normal XYZ and RGB',errors)
assert errors[0] == 0
# Blender 4.3.2 imports glTF vertex colours as BYTE_COLOR in sRGB.
assert max(errors[1:4]) < .005 and max(errors[4:]) < .0045
