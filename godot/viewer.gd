extends Node3D
## Local GLB preview. Pass a local exported GLB after -- or drop it on the window.
var camera := Camera3D.new()
var label := Label.new()
var subject: Node3D
var player: AnimationPlayer
var clips := PackedStringArray()
var clip_index := 0
var caption := ""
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
        if loaded and player:
            for clip in clips:
                player.play(clip)
                player.advance(player.current_animation_length * 0.25)
                print("Sampled ", clip, " at ", player.current_animation_position)
        if not loaded:
            print(label.text)
        get_tree().quit(0 if loaded else 1)

func _drop(files: PackedStringArray) -> void:
    if files.size():
        _load_glb(files[0])

# Validate the same bytes we hand to Godot. Do not resolve resources
# relative to a dropped file or load secondary files from disk.
func _embedded(value: Variant, depth := 0) -> bool:
    if depth > 96:
        return false
    if value is Dictionary:
        for key in value:
            if key == "uri" or key == "url" or not _embedded(value[key], depth+1):
                return false
    elif value is Array:
        for entry in value:
            if not _embedded(entry, depth+1):
                return false
    return true

func _load_glb(path: String) -> bool:
    label.text = "Choose a self-contained GLB 2.0 file up to 32 MiB."
    if path.get_extension().to_lower() != "glb":
        return false
    var file := FileAccess.open(path, FileAccess.READ)
    if not file or file.get_length() > 32 * 1024 * 1024:
        return false
    var bytes := file.get_buffer(file.get_length())
    file.close()
    if bytes.size() < 28 or bytes.decode_u32(0) != 0x46546c67 or bytes.decode_u32(4) != 2:
        return false
    if bytes.decode_u32(8) != bytes.size() or bytes.decode_u32(16) != 0x4e4f534a:
        return false
    var end := bytes.decode_u32(12) + 20
    if end > 4194304 or end+8 > bytes.size() or bytes.decode_u32(end+4) != 0x004e4942:
        return false
    var manifest = JSON.parse_string(bytes.slice(20, end).get_string_from_utf8())
    if not manifest is Dictionary or not _embedded(manifest):
        return false
    var extensions = manifest.get("extensionsUsed", [])
    if not extensions is Array:
        return false
    if "KHR_draco_mesh_compression" in extensions or "EXT_meshopt_compression" in extensions:
        var choice := "Current pose GLB" if "KHR_draco_mesh_compression" in extensions else "Uncompressed GLB"
        label.text = "Open in 3D Lab and export " + choice + " for this viewer."
        return false
    var doc := GLTFDocument.new()
    var state := GLTFState.new()
    if doc.append_from_buffer(bytes, "", state) != OK:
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
    caption = "%s    /    %d meshes    /    %.3f × %.3f × %.3f m" % [path.get_file(), count, bounds.size.x, bounds.size.y, bounds.size.z]
    caption += "\nDrag to orbit    ·    Wheel to zoom    ·    Space to spin    ·    R to reset    ·    Drop a GLB to replace"
    var players := subject.find_children("*", "AnimationPlayer", true, false)
    player = players[0] as AnimationPlayer if players.size() else null
    clips = player.get_animation_list() if player else PackedStringArray()
    clip_index = 0
    label.text = caption
    if clips.size():
        _play_clip()
    print(label.text)
    _refresh()
    return true

func _play_clip() -> void:
    var clip := clips[clip_index]
    var animation := player.get_animation(clip)
    animation.loop_mode = Animation.LOOP_LINEAR
    player.play(clip)
    label.text = caption + "\n%s    ·    P to pause or resume    ·    C for next clip" % clip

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
        elif event.keycode == KEY_P and clips.size():
            if player.is_playing():
                player.pause()
            else:
                player.play()
        elif event.keycode == KEY_C and clips.size():
            clip_index = (clip_index+1) % clips.size()
            _play_clip()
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
