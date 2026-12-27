extends Node3D
## Runtime static GLB preview. Pass a local exported GLB after -- or drop it on the window.
var camera := Camera3D.new()
var label := Label.new()
var subject: Node3D
var orbit := Vector2(0.87, 0.21)
var spin := false
var distance := 4.0
var extent := 1.0

func _ready() -> void:
    add_child(camera)
    camera.current = true
    var world := WorldEnvironment.new()
    world.environment = Environment.new()
    world.environment.background_mode = Environment.BG_COLOR
    world.environment.background_color = Color("#1a2030")
    world.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    world.environment.ambient_light_color = Color("#bbd4ff")
    world.environment.ambient_light_energy = 0.8
    add_child(world)
    var sun := DirectionalLight3D.new()
    sun.rotation_degrees = Vector3(-38, 38, 0)
    sun.light_energy = 2.0
    add_child(sun)
    add_child(label)
    label.position = Vector2(24, 24)
    get_window().files_dropped.connect(_drop)
    var args := OS.get_cmdline_user_args()
    var path := ProjectSettings.globalize_path("res://kite.glb")
    if not FileAccess.file_exists(path):
        path = ProjectSettings.globalize_path("res://../site/media/kite.glb")
    if args.size() > 0:
        path = args[0]
    var loaded := _load_glb(path)
    if DisplayServer.get_name() == "headless":
        get_tree().quit(0 if loaded else 1)

func _drop(files: PackedStringArray) -> void:
    if files.size():
        _load_glb(files[0])

func _load_glb(path: String) -> bool:
    var doc := GLTFDocument.new()
    var state := GLTFState.new()
    if path.get_extension().to_lower() != "glb" or doc.append_from_file(path, state) != OK:
        label.text = "Choose a local binary glTF (.glb) exported from 3D Lab"
        return false
    var next := doc.generate_scene(state) as Node3D
    if not next:
        return false
    add_child(next)
    var bounds := AABB()
    var count := 0
    var parts := next.find_children("*", "MeshInstance3D", true, false)
    if next is MeshInstance3D:
        parts.append(next)
    for node in parts:
        var mesh := node as MeshInstance3D
        if not mesh.mesh:
            continue
        var box := mesh.global_transform * mesh.get_aabb()
        bounds = box if count == 0 else bounds.merge(box)
        count += 1
    if count == 0:
        next.queue_free()
        label.text = "No meshes found"
        return false
    if subject:
        subject.queue_free()
    subject = next
    subject.position -= bounds.get_center()
    extent = maxf(0.01, bounds.size.length())
    _reset_view()
    camera.near = extent * 0.0003
    camera.far = extent * 100
    label.text = "%s    /    %d meshes    /    %.3f × %.3f × %.3f m" % [path.get_file(), count, bounds.size.x, bounds.size.y, bounds.size.z]
    label.text += "\nDrag to orbit    ·    Wheel to zoom    ·    Space to spin    ·    R to reset    ·    Drop a GLB to replace"
    print(label.text)
    _refresh()
    return true

func _reset_view() -> void:
    spin = false
    orbit = Vector2(0.87, 0.21)
    distance = extent * 1.1

func _process(delta: float) -> void:
    if spin:
        orbit.x += delta * 0.55
        _refresh()

func _refresh() -> void:
    camera.position = Vector3(sin(orbit.x)*cos(orbit.y), sin(orbit.y), cos(orbit.x)*cos(orbit.y))*distance
    camera.look_at(Vector3.ZERO)

func _unhandled_input(event: InputEvent) -> void:
    if event is InputEventKey and event.pressed and not event.echo:
        if event.keycode == KEY_SPACE:
            spin = not spin
        elif event.keycode == KEY_R:
            _reset_view()
    if event is InputEventMouseMotion and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
        spin = false
        orbit += Vector2(-event.relative.x, event.relative.y) * 0.007
        orbit.y = clampf(orbit.y, -1.52, 1.52)
    if event is InputEventMouseButton and event.pressed:
        if event.button_index == MOUSE_BUTTON_WHEEL_UP:
            distance *= 0.87
        elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
            distance *= 1.15
    distance = clampf(distance, extent * 0.001, extent * 15.0)
    _refresh()
