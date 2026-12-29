extends RefCounted
## Replay-only observers. The downloaded map supplies data, never code.
const Level = preload("res://level.gd")
const Rules = preload("res://rules.gd")
const MAX_TICKS := 120000
const MAX_EVENTS := 2048
var rules: Array = []
var active := 0
var mask := 0
var taken := false
var events: Array = []
var overflow := false

func configure(program: Variant, level: Level) -> bool:
    if not program is Dictionary or program.size() != 2 or program.get("format") != "3dlab.triggers/1":
        return false
    if not program.get("rules") is Array or program.rules.size() > 16:
        return false
    for r in program.rules:
        if not r is Array or r.size() != 5 or not r[0] is String or r[0] not in ["zone","checkpoint"]:
            return false
        if not Level.whole(r[1],0,level.w-1) or not Level.whole(r[2],0,level.h-1):
            return false
        if not Level.whole(r[3],1,level.w-int(r[1])) or not Level.whole(r[4],1,level.h-int(r[2])):
            return false
        if r[0] == "checkpoint" and (r[3] != 1 or r[4] != 1):
            return false
    rules = program.rules
    return true

func reset() -> void:
    active = 0
    mask = 0
    taken = false
    events.clear()
    overflow = false

func record_event(sim: Rules, kind: String, id := 0) -> void:
    if events.size() >= MAX_EVENTS:
        overflow = true
        return
    events.append([sim.tick,kind,id,sim.cell])

func observe(sim: Rules) -> void:
    if sim.tick == 0:
        record_event(sim,"spawn")
    var p := sim.level.point(sim.cell)
    for i in rules.size():
        var r: Array = rules[i]
        var inside: bool = p.x >= r[1] and p.x < r[1]+r[3] and p.y >= r[2] and p.y < r[2]+r[4]
        var bit := 1 << i
        if inside and not (active & bit):
            active |= bit
            record_event(sim,"enter" if r[0] == "zone" else "checkpoint",i+1)
        elif not inside and r[0] == "zone" and (active & bit):
            active &= ~bit
            record_event(sim,"leave",i+1)
    if (sim.mask ^ mask) & 1: record_event(sim,"relay A")
    if (sim.mask ^ mask) & 2: record_event(sim,"relay B")
    if sim.taken and not taken: record_event(sim,"flag")
    if sim.finish >= 0: record_event(sim,"capture")
    mask = sim.mask
    taken = sim.taken
