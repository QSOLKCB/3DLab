extends RefCounted
const Level = preload("res://level.gd")
const Rules = preload("res://rules.gd")
const Triggers = preload("res://triggers.gd")
var triggers: Triggers
const DEFAULT := {"walk":100, "jump":100, "sens":100, "invert":false}
var level := Level.new()
var settings: Dictionary = DEFAULT
var commands: Array = []
var expected: Dictionary
var sim: Rules
var cursor := 0
var elapsed := 0
var checks: Array = []
var complete := false

func read_file(path: String) -> String:
    if path.get_extension().to_lower() != "json":
        return "Drop a Level-Edit JSON or run.json file."
    var handle := FileAccess.open(path, FileAccess.READ)
    if handle == null or handle.get_length() > 4194304:
        return "Choose a readable local JSON file up to 4 MiB."
    var json := JSON.new()
    if json.parse(handle.get_as_text()) != OK:
        return "Invalid JSON."
    return prepare(json.data)

func prepare(doc: Variant) -> String:
    if not doc is Dictionary:
        return "Expected a JSON object."
    if doc.get("format") == "le/1":
        return level.prepare(doc)
    if doc.get("format") != "3dlab.game/1":
        return "Export the compiled map or Godot game kit from 3D Lab."
    var problem := level.prepare(doc.get("level"))
    if not problem.is_empty():
        return problem
    if not level.read_world(doc.get("world", [])):
        return "Invalid scenery or collision tile."
    if doc.get("route") != level.route:
        return "Shortest route differs from the browser."
    var opts = doc.get("settings")
    if not opts is Dictionary or not Level.whole(opts.get("walk"),60,160) or not Level.whole(opts.get("jump"),50,160) or not Level.whole(opts.get("sens"),25,200) or not opts.get("invert") is bool:
        return "Invalid movement settings."
    if not doc.get("expected") is Dictionary or not doc.get("commands") is Array or doc.commands.is_empty() or doc.commands.size() > 12288:
        return "Invalid reference run."
    var total := 0
    for cmd in doc.commands:
        if not cmd is Array or cmd.size() != 6 or not Level.whole(cmd[0],1,100000) or not cmd[3] is bool or not cmd[4] is bool:
            return "Invalid input command."
        for i in [1,2,5]:
            if not (cmd[i] is int or cmd[i] is float) or not is_finite(cmd[i]) or absf(cmd[i]) > (100.0 if i == 5 else 1.0):
                return "Invalid movement or yaw."
        total += int(cmd[0])
        if total > 1800000:
            return "Replay exceeds the tick limit."
    if doc.has("script"):
        triggers = Triggers.new()
        if total > Triggers.MAX_TICKS or not triggers.configure(doc.script,level):
            return "Invalid trigger program or tick limit."
        if not doc.expected.get("triggers") is Array or doc.expected.triggers.size() > Triggers.MAX_EVENTS:
            return "Invalid trigger log."
    else:
        triggers = null
    settings = opts
    commands = doc.commands
    expected = doc.expected
    return ""

func begin() -> void:
    sim = Rules.new(level, settings, true)
    if triggers:
        triggers.reset()
        triggers.observe(sim)
    cursor = 0
    elapsed = 0
    checks.clear()
    complete = false

func advance() -> void:
    if complete: return
    var cmd: Array = commands[cursor]
    sim.yaw = cmd[5]
    sim.step(cmd[1],cmd[2],cmd[3],cmd[4])
    if triggers:
        triggers.observe(sim)
        if triggers.overflow:
            complete = true
            return
    elapsed += 1
    if elapsed == int(cmd[0]) or sim.finish >= 0:
        checks.append(sim.checkpoint())
        cursor += 1
        elapsed = 0
        complete = cursor == commands.size() or sim.finish >= 0

func result() -> Dictionary:
    var data := {"events":sim.events, "checks":checks, "mask":sim.mask, "taken":sim.taken,
        "split":null if sim.split < 0 else sim.split/2.0,
        "finish":null if sim.finish < 0 else sim.finish/2.0}

    if triggers:
        data["triggers"] = triggers.events
    return data

func mismatch() -> String:
    if triggers and triggers.overflow:
        return "Trigger event budget exceeded."
    return difference(result(), expected)

static func difference(actual: Variant, ref: Variant, path := "run") -> String:
    if actual is Dictionary:
        if not ref is Dictionary or ref.size() != actual.size(): return path
        for key in actual:
            if not ref.has(key): return path+"."+key
            var error := difference(actual[key],ref[key],path+"."+key)
            if error: return error
    elif actual is Array:
        if not ref is Array or ref.size() != actual.size(): return path+".length"
        for i in actual.size():
            var error := difference(actual[i],ref[i],path+"[%d]" % i)
            if error: return error
    elif actual is float or actual is int:
        if not (ref is float or ref is int) or not is_finite(ref) or absf(actual-ref) > (0.0000001 if actual is float else 0.0):
            return path
    elif typeof(actual) != typeof(ref) or actual != ref:
        return path
    return ""

func verify() -> String:
    if commands.is_empty(): return "Missing browser commands."
    begin()
    while not complete:
        advance()
    return mismatch()
