"""Blender background check for the exported geometry passed after --."""
import sys
import math
from pathlib import Path
import bpy

paths = sys.argv[sys.argv.index('--')+1:]
assert paths
for path in paths:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(Path(path).resolve()))
    meshes = [o.data for o in bpy.context.scene.objects if o.type=='MESH']
    assert meshes and all(mesh.vertices and mesh.polygons for mesh in meshes)
    for mesh in meshes:
        assert all(math.isfinite(c) for v in mesh.vertices for c in v.co)
    print('PASS',path,len(meshes),'meshes',sum(len(m.polygons) for m in meshes),'faces')
