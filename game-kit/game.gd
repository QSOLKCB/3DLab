extends Node3D
const Replay = preload("res://replay.gd")
const Rules = preload("res://rules.gd")
const Arena = preload("res://arena.gd")
const Hud = preload("res://hud.gd")
var run: Replay
var sim: Rules
var arena: Arena
var hud: Hud
var camera: Camera3D
var record_path: String
var heading := 0.0

func _ready() -> void:
    var args := OS.get_cmdline_user_args()
    var path := "res://run.json"
    if args.size() > 0 and args[-1] != "--verify":
        path = args[-1]
    if "--verify" in args or DisplayServer.get_name() == "headless":
        var candidate := Replay.new()
        var issue := candidate.read_file(path)
        if not issue: issue = candidate.verify()
        if not issue and candidate.sim.finish < 0: issue = "Run did not capture the flag."
        if issue:
            printerr("FAIL   ",issue)
            get_tree().quit(1)
        else:
            print("PASS   ",candidate.level.title,"   ",candidate.level.route.length()," steps   ",candidate.sim.tick," ticks")
            print(JSON.stringify(candidate.sim.events))
            get_tree().quit(0)
        return
    camera = Camera3D.new()
    camera.fov = 74
    camera.near = 0.025
    add_child(camera)
    var layer := CanvasLayer.new()
    add_child(layer)
    hud = Hud.new()
    layer.add_child(hud)
    hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
    get_window().files_dropped.connect(_drop)
    open_map(path)

func _drop(files: PackedStringArray) -> void:
    if files.size() == 1: open_map(files[0])

func open_map(path: String) -> void:
    var candidate := Replay.new()
    var issue := candidate.read_file(path)
    set_paused(true)
    if issue:
        hud.error = issue
        hud.queue_redraw()
        print("Rejected   ",issue)
        return
    if arena: arena.queue_free()
    run = candidate
    arena = Arena.new()
    add_child(arena)
    arena.build(run.level)
    hud.can_replay = not run.commands.is_empty()
    record_path = "user://"+JSON.stringify(run.level.rows).sha256_text()+".best"
    hud.best = -1
    if FileAccess.file_exists(record_path):
        var record := FileAccess.get_file_as_string(record_path).to_int()
        if record > 0: hud.best = record
    reset(false)
    print("Loaded   ",run.level.title,"   ",run.level.route.length()," steps")

func set_paused(value: bool) -> void:
    hud.paused = value
    Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if value or hud.demo else Input.MOUSE_MODE_CAPTURED
    hud.queue_redraw()

func reset(demo: bool) -> void:
    hud.demo = demo
    if demo:
        run.begin()
        sim = run.sim
    else:
        sim = Rules.new(run.level,run.settings)
    hud.sim = sim
    hud.status = ""
    hud.error = ""
    heading = 0
    set_paused(not demo)
    sync()

func _notification(what: int) -> void:
    if what == NOTIFICATION_WM_WINDOW_FOCUS_OUT and hud and sim:
        set_paused(true)

func _unhandled_input(e: InputEvent) -> void:
    if not sim: return
    if e is InputEventKey and e.pressed and not e.echo:
        match e.keycode:
            KEY_R:
                reset(false)
                set_paused(false)
            KEY_T:
                if hud.can_replay: reset(true)
            KEY_ESCAPE, KEY_P, KEY_ENTER:
                if not hud.status:
                    hud.error = ""
                    set_paused(not hud.paused)
    if e is InputEventMouseMotion and not hud.paused and not hud.demo:
        sim.look(e.relative.x,e.relative.y)

func axis(positive: Key, negative: Key) -> int:
    return int(Input.is_key_pressed(positive)) - int(Input.is_key_pressed(negative))

func _physics_process(_delta: float) -> void:
    if not sim or hud.paused: return
    if hud.demo:
        var cmd: Array = run.commands[run.cursor]
        var target := atan2(-float(cmd[1]),float(cmd[2])) + float(cmd[5])
        heading = lerp_angle(heading,target,0.09)
        run.advance()
        if run.complete:
            var issue := Replay.difference(run.result(),run.expected)
            if not issue and sim.finish < 0: issue = "Missing capture."
            hud.status = "Browser replay matched" if not issue else "Replay mismatch"
            hud.error = issue
            print(hud.status,"   ",sim.tick,"   ",issue)
            set_paused(true)
    else:
        sim.look(axis(KEY_L,KEY_J)*4,axis(KEY_K,KEY_I)*4)
        heading = sim.yaw
        sim.step(axis(KEY_D,KEY_A),axis(KEY_W,KEY_S),Input.is_key_pressed(KEY_SHIFT),Input.is_key_pressed(KEY_SPACE))
        if sim.finish >= 0:
            hud.status = "Flag captured"
            if hud.best < 0 or sim.finish < hud.best:
                hud.best = sim.finish
                hud.status = "New record"
                var file := FileAccess.open(record_path,FileAccess.WRITE)
                if file: file.store_string(str(hud.best))
            print("Capture   ",sim.finish,"   ",hud.status)
            set_paused(true)
    sync()

func sync() -> void:
    arena.sync(sim)
    camera.position = Vector3(sim.x,sim.y+1.7,sim.z)
    camera.rotation = Vector3(sim.pitch,heading,0)
    hud.heading = heading
    hud.queue_redraw()
