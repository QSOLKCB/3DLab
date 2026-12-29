extends Node3D
## Draw the grid from the same tile indices that the rules use for collision.
const Rules = preload("res://rules.gd")
const Level = preload("res://level.gd")
const INK := Color("141928")
const METAL := Color("3c4964")
const RIM := Color("697896")
const LIGHT := Color("65e4f4")
const TINT := {"a":Color("ffba44"), "b":Color("d78bff"), "E":Color("ff525d"), "S":Color("49f0c1")}
var batches := {}
var gates := {}
var markers := {}
var tile_origin := Vector3.ZERO
var batch := "base"

func box(p: Vector3, size: Vector3, color: Color, lit := false) -> void:
    var key := batch + ("+" if lit else "-")
    if not batches.has(key): batches[key] = []
    batches[key].append([Transform3D(Basis.from_scale(size), tile_origin+p),color])

func build_batches() -> void:
    for key in batches:
        var data: Array = batches[key]
        var material := StandardMaterial3D.new()
        material.vertex_color_use_as_albedo = true
        material.roughness = 0.78
        if key.ends_with("+"):
            material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
        var mesh := BoxMesh.new()
        mesh.material = material
        var mm := MultiMesh.new()
        mm.transform_format = MultiMesh.TRANSFORM_3D
        mm.use_colors = true
        mm.mesh = mesh
        mm.instance_count = data.size()
        for i in data.size():
            mm.set_instance_transform(i,data[i][0])
            mm.set_instance_color(i,data[i][1])
        var node := MultiMeshInstance3D.new()
        node.multimesh = mm
        add_child(node)
        if key[0] in "ABE": gates[node] = key[0]
    batches.clear()

func light_scene() -> void:
    var env := Environment.new()
    env.background_mode = Environment.BG_SKY
    var sky := Sky.new()
    var gradient := ProceduralSkyMaterial.new()
    gradient.sky_top_color = Color("192452")
    gradient.sky_horizon_color = Color("ff9878")
    gradient.ground_horizon_color = gradient.sky_horizon_color
    gradient.sky_curve = 0.32
    sky.sky_material = gradient
    env.sky = sky
    env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    env.ambient_light_color = Color("b8c8ff")
    env.ambient_light_energy = 0.78
    env.fog_enabled = true
    env.fog_light_color = Color("ae91bb")
    env.fog_density = 0.007
    var world := WorldEnvironment.new()
    world.environment = env
    add_child(world)
    var sun := DirectionalLight3D.new()
    sun.rotation_degrees = Vector3(-44,-27,0)
    sun.light_color = Color("ffd6a4")
    sun.light_energy = 1.28
    sun.shadow_enabled = true
    sun.directional_shadow_max_distance = 45
    add_child(sun)

# Simplified native counterparts. The compiled tile still owns collision.
func scenery(kind: String) -> void:
    if kind == "moss" or kind == "slate":
        var moss := kind == "moss"
        box(Vector3(0,-0.06,0),Vector3(3.96,0.12,3.96),Color("427354" if moss else "475374"))
        for j in 6:
            var x := 1.55*cos(j*2.4)
            var z := 1.55*sin(j*2.4)
            if moss:
                box(Vector3(x,0.06,z),Vector3(0.16,0.12,0.26),Color("72ae66"))
            elif j < 2:
                box(Vector3(1.92*j-0.96,0.005,0),Vector3(0.04,0.01,3.9),INK)
        return
    if kind == "crate":
        box(Vector3(0,1.7,0),Vector3(3.92,3.4,3.92),Color("aa5231"))
        for y in [0.15,3.25]:
            box(Vector3(0,y,0),Vector3(3.98,0.3,3.98),INK)
        return
    var pine := kind == "pine"
    var tint: Color = Color("6cb868") if pine else (LIGHT if kind == "cyan" else TINT.a)
    box(Vector3(0,0.75,0),Vector3(3.95,1.5,3.95),METAL)
    box(Vector3(0,1.25,0),Vector3(3.99,0.1,3.99),tint,true)
    if pine:
        box(Vector3(0,2,0),Vector3(0.52,1.4,0.52),Color("6e452c"))
        for j in 3:
            var span := 3.2-j*0.85
            box(Vector3(0,3.1+j*1.25,0),Vector3(span,1.35,span),Color("176356").lightened(j*0.12))
    else:
        box(Vector3(0,3,0),Vector3(0.8,3,0.8),INK)
        box(Vector3(0,4.55,0),Vector3(1.35,1,1.35),tint,true)
        box(Vector3(0,5.2,0),Vector3(1.6,0.3,1.6),METAL)

func build(level: Level) -> void:
    light_scene()
    for i in level.cells.length():
        var t := level.cells[i]
        var p := level.point(i)
        tile_origin = Vector3(p.x*4,0,p.y*4)
        if level.placements.has(i):
            scenery(level.placements[i])
            continue
        if t == "#":
            if not floor_neighbour(level, i): continue
            box(Vector3(0,2.55,0),Vector3(3.94,5.1,3.94),INK)
            box(Vector3(0,2.47,0),Vector3(3.8,3.7,3.99),METAL)
            box(Vector3(0,2.47,0),Vector3(3.99,3.7,3.8),METAL)
            for h in [0.34,3.91,4.28]:
                box(Vector3(0,h,0),Vector3(4.01,0.065,4.01),RIM)
            box(Vector3(0,4.7,0),Vector3(4,0.105,4),LIGHT,true)
            box(Vector3(0,5.05,0),Vector3(4.08,0.22,4.08),RIM)
            for u in [-1.83,1.83]:
                for v in [-1.83,1.83]:
                    box(Vector3(u,2.3,v),Vector3(0.36,4.4,0.36),INK)
                    box(Vector3(u,0.68,v),Vector3(0.38,0.26,0.38),LIGHT,true)
            # Recessed service vents and paired strips on exposed faces.
            for d in [Vector2i.LEFT,Vector2i.RIGHT,Vector2i.UP,Vector2i.DOWN]:
                var face: Vector2i = p+d
                if face.x < 0 or face.x >= level.w or face.y < 0 or face.y >= level.h or level.rows[face.y][face.x] == "#":
                    continue
                var normal := Vector3(d.x,0,d.y)
                var across := Vector3(-d.y,0,d.x)
                var thick := normal.abs()*0.025
                var unit := across.abs()
                box(normal*2.0+Vector3.UP*1.07,unit*3.42+Vector3.UP*0.09+thick,INK)
                box(normal*2.0+Vector3.UP*3.24,unit*3.42+Vector3.UP*0.06+thick,INK)
                box(normal*2.0+across*1.14+Vector3.UP*2.07,unit*0.64+Vector3.UP*1.37+thick,INK)
                for j in 6:
                    box(normal*2.023+across*1.14+Vector3.UP*(1.61+j*0.17),unit*0.48+Vector3.UP*0.056+thick,RIM)
                box(normal*2.025+across*1.14+Vector3.UP*2.64,unit*0.46+Vector3.UP*0.04+thick,LIGHT,true)
                box(normal*2.0-across*0.74+Vector3.UP*2.14,unit*0.047+Vector3.UP*2.1+thick,INK)
                for j in 3:
                    box(normal*2.0-across*(1.04+j*0.15)+Vector3.UP*1.4,unit*0.075+Vector3.UP*0.32+thick,LIGHT if i%3 else TINT.a,true)
            continue
        if t == "~":
            box(Vector3(0,-0.09,0),Vector3(4,0.13,4),Color("ca3820"),true)
            for j in 8:
                box(Vector3(j*0.5-1.75,0,0),Vector3(0.2,0.025,3.9),Color("ff9947"),true)
            continue
        box(Vector3(0,-0.14,0),Vector3(4,0.18,4),INK)
        box(Vector3(0,-0.07,0),Vector3(3.94,0.14,3.94),Color("59637b") if (p.x+p.y)%2 else Color("637087"))
        for u in [-1.69,1.69]:
            for v in [-1.69,1.69]:
                box(Vector3(u,0.006,v),Vector3(0.19,0.01,0.19),METAL)
        for j in [-1.0,1.0]:
            box(Vector3(j*1.71,0.004,0),Vector3(0.055,0.013,2.4),RIM)
            box(Vector3(0,0.004,j*1.71),Vector3(2.4,0.013,0.055),RIM)
        if t in "ABE":
            batch = t
            var tint: Color = TINT[t.to_lower() if t != "E" else "E"]
            if t != "E":
                box(Vector3(0,2.25,0),Vector3(3.98,4.5,3.98),tint.darkened(0.52))
            for h in 9:
                box(Vector3(0,0.3+h*0.47,0),Vector3(4,0.10,4),tint,true)
            batch = "base"
        if t in "abSE":
            marker(t)
    var center := Vector3((level.w-1)*2,0,(level.h-1)*2)
    for i in 62:
        var h := 12 + i*31%39
        tile_origin = center + Vector3(cos(i*2.4),0,sin(i*2.4)) * (4*Vector2(level.w,level.h).length()/2+16+i%9*3)
        box(Vector3(0,h*0.5,0),Vector3(10,h,11),INK)
        for j in range(1,h-2,4):
            box(Vector3(0,j,0),Vector3(10.1,0.22,11.1),LIGHT if i%2 else TINT.a,true)
    build_batches()

func floor_neighbour(level: Level, i: int) -> bool:
    for j in [i-1,i+1,i-level.w,i+level.w]:
        if j >= 0 and j < level.cells.length() and (level.cells[j] != "#" or level.placements.has(j)): return true
    return false

func marker(t: String) -> void:
    var root := Node3D.new()
    add_child(root)
    root.position = tile_origin
    markers[t] = root
    var material := StandardMaterial3D.new()
    material.albedo_color = TINT[t]
    material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
    var ring := TorusMesh.new()
    ring.inner_radius = 0.71
    ring.outer_radius = 0.84
    shape(root,ring,material,Vector3(0,0.11,0))
    if t in "SE":
        var pole := CylinderMesh.new()
        pole.height = 3.0
        pole.top_radius = 0.045
        pole.bottom_radius = 0.055
        shape(root,pole,material,Vector3(0,1.5,0))
        var banner := BoxMesh.new()
        banner.size = Vector3(1.15,0.78,0.075)
        shape(root,banner,material,Vector3(0.57,2.56,0))
    else:
        shape(root,ring,material,Vector3(0,1.52,0)).rotation.x = PI*0.5
        var gem := BoxMesh.new()
        gem.size = Vector3.ONE*0.54
        shape(root,gem,material,Vector3(0,1.52,0)).rotation = Vector3(0.7,0.3,0.7)
    var label := Label3D.new()
    label.text = "RELAY  "+t.to_upper() if t in "ab" else ("FLAG" if t == "E" else "HOME")
    label.billboard = BaseMaterial3D.BILLBOARD_ENABLED
    label.modulate = TINT[t]
    label.outline_size = 16
    label.font_size = 64
    label.pixel_size = 0.006
    label.position.y = 2.87 if t in "ab" else 3.55
    root.add_child(label)

func shape(root: Node3D, mesh: Mesh, mat: Material, pos: Vector3) -> MeshInstance3D:
    var node := MeshInstance3D.new()
    node.mesh = mesh
    node.material_override = mat
    node.position = pos
    root.add_child(node)
    return node

func sync(sim: Rules) -> void:
    for gate in gates:
        var t: String = gates[gate]
        gate.visible = sim.mask != sim.level.need if t == "E" else not (sim.mask & Level.bit(t.to_lower()))
    for t in markers:
        var item: Node3D = markers[t]
        item.visible = sim.taken if t == "S" else (not sim.taken if t == "E" else not (sim.mask & Level.bit(t)))
        item.rotation.y = sim.tick*0.014
