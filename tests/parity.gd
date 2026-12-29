extends SceneTree
const Replay = preload("res://replay.gd")

func _initialize() -> void:
    var f := FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.READ)
    if f == null:
        quit(1)
        return
    var runs := 0
    var invalid := 0
    var ticks := 0
    while f.get_position() < f.get_length():
        var item = JSON.parse_string(f.get_line())
        var replay := Replay.new()
        var issue := replay.prepare(item.run)
        if not item.valid:
            if not issue:
                printerr("Accepted invalid map ", invalid)
                quit(1)
                return
            invalid += 1
            continue
        if not issue: issue = replay.verify()
        if issue:
            printerr("Case ",runs,"   ",item.run.level.name,"   ",issue)
            if replay.sim:
                printerr("Expected ",JSON.stringify(item.run.expected).left(900))
                printerr("Actual   ",JSON.stringify(replay.result()).left(900))
            quit(1)
            return
        if replay.sim.finish >= 0:
            var last := replay.sim.checkpoint()
            replay.sim.step(1,1,true,true)
            if last != replay.sim.checkpoint():
                quit(1)
                return
        runs += 1
        ticks += replay.sim.tick
    print("Godot   ",runs," traces   ",ticks," ticks   ",invalid," rejected maps")
    quit(0 if runs >= 2044 and invalid >= 15 else 1)
