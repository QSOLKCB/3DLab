extends RefCounted
## 3DL-005. Keep the simulation in scalar doubles. Only rendering uses Vector3.
const Level = preload("res://level.gd")
const DT := 1.0 / 120.0
var level: Level
var settings: Dictionary
var x := 0.0
var z := 0.0
var y := 0.0
var vy := 0.0
var yaw := 0.0
var pitch := 0.0
var tick := 0
var cell: int
var mask := 0
var taken := false
var split := -1
var finish := -1
var blocked_x := 0
var blocked_z := 0
var signature := 0
var events: Array = []
var recording: bool
var notice := ""
var notice_until := 0

func _init(map: Level, options: Dictionary, trace := false) -> void:
    level = map
    settings = options
    recording = trace
    cell = level.start
    var origin := level.point(cell)
    x = origin.x * 4.0
    z = origin.y * 4.0
    event("spawn", cell)

func event(kind: String, index: int) -> void:
    if recording:
        events.append([tick, kind, index])

func safe(px: float, pz: float) -> bool:
    for dx in [-0.34,0.34]:
        for dz in [-0.34,0.34]:
            if level.blocked(level.cell(px+dx, pz+dz), mask):
                return false
    return true

func look(dx: float, dy: float) -> void:
    var sensitivity: float = 0.00245 * settings.sens / 100.0
    yaw -= dx * sensitivity
    pitch = clampf(pitch - dy * sensitivity * (-1 if settings.invert else 1), -1.37, 1.37)

func step(side: float, forward: float, sprint: bool, jump: bool) -> void:
    if finish >= 0:
        return
    tick += 1
    var scale := maxf(1.0, sqrt(side * side + forward * forward))
    var d: float = (9.0 if sprint else 5.6) * settings.walk * 0.01 * DT / scale
    var px := x + (side*cos(yaw) - forward*sin(yaw)) * d
    var pz := z - (side*sin(yaw) + forward*cos(yaw)) * d
    var blocked := 0
    # Resolve X first to match wall sliding and corners in sim.js.
    if safe(px, z):
        x = px
    else:
        blocked_x += 1
        blocked |= 1
    if safe(x, pz):
        z = pz
    else:
        blocked_z += 1
        blocked |= 2
    if jump and y == 0.0:
        vy = 4.3 * settings.jump / 100.0
    y += vy * DT
    y -= 0.5 * 11.0 * DT * DT
    if y <= 0.0:
        y = 0.0
        vy = 0.0
    else:
        vy -= 11.0 * DT
    var prev := cell
    cell = level.cell(x,z)
    var tile := level.cells[cell]
    var bit := Level.bit(tile)
    if bit and not (mask & bit):
        mask |= bit
        var key := tile.to_upper()
        event("relay " + key, cell)
        for j in level.cells.length():
            if level.cells[j] == key:
                event("open " + key, j)
        notice = "Relay " + key + " online"
        notice_until = tick + 120
    if cell != prev and tile in "AB":
        event("cross " + tile, cell)
    if cell == level.goal and not taken:
        taken = true
        split = tick
        event("flag", cell)
        notice = "Flag secured   /   Return to base"
        notice_until = tick + 120
    if taken and cell == level.start:
        finish = tick
        event("capture", cell)
    if recording:
        var code := cell*64 + mask*16 + blocked*4 + int(taken)*2 + int(y>0)
        signature = (signature*65599 + code) & 0x7fffffff

func checkpoint() -> Array:
    return [tick, x, z, y, vy, blocked_x, blocked_z, signature]

func objective() -> String:
    if finish >= 0: return "Flag captured"
    if taken: return "Return to spawn"
    if mask == level.need: return "Take the flag"
    var targets := PackedStringArray()
    if level.need & 1 and not (mask & 1): targets.append("A")
    if level.need & 2 and not (mask & 2): targets.append("B")
    return "Find relay " + " + ".join(targets)

static func clock(ticks: int) -> String:
    if ticks < 0: return "—"
    var cs := roundi(ticks * 100.0 / 120.0)
    return "%d:%02d.%02d" % [floori(cs / 6000.0), floori(cs / 100.0) % 60, cs % 100]
