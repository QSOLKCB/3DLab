extends SceneTree
## Run against the extracted browser game kit, with its parent as the argument.
const Replay = preload("res://replay.gd")
const Arena = preload("res://arena.gd")

func _initialize() -> void:
    var replay := Replay.new()
    assert(replay.read_file("res://run.json") == "")
    assert(replay.verify() == "" and replay.level.placements.size() == 10)
    var arena := Arena.new()
    arena.build(replay.level)
    assert(arena.get_child_count() > 2)
    arena.free()
    for bad in [null, [[0,1,"crate"]], [[1,1,"pine"]], [[1,1,"fake"]], [[1,1,"moss"],[1,1,"slate"]]]:
        assert(not replay.level.read_world(bad))
        assert(replay.level.placements.size() == 10)
    for file in ["region.glb","returned.glb"]:
        var path := OS.get_cmdline_user_args()[0].path_join(file)
        var doc := GLTFDocument.new()
        var state := GLTFState.new()
        assert(doc.append_from_file(path,state) == OK)
        var scene := doc.generate_scene(state)
        var node: MeshInstance3D = scene.find_children("*","MeshInstance3D",true,false)[0]
        var mesh := node.mesh
        var arrays := mesh.surface_get_arrays(0)
        for key in [Mesh.ARRAY_VERTEX,Mesh.ARRAY_COLOR,Mesh.ARRAY_NORMAL]:
            assert(arrays[key].size() == 5329)
        assert(mesh.get_aabb().size.is_equal_approx(Vector3(576,178.091385,576)))
        assert(mesh.create_trimesh_shape().get_faces().size() == 10368*3)
        print(file, " collision and colours ",mesh.get_aabb())
        scene.free()
    quit()
