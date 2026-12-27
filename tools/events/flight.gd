extends SceneTree

# A second implementation of the station rules, independent of Lua.
func _initialize() -> void:
    var path: String = OS.get_cmdline_user_args()[0]
    var rows: Array = JSON.parse_string(FileAccess.get_file_as_string(path))
    var events: Array = []
    var previous := Vector2i.ZERO
    for row: Array in rows:
        var tick := int(row[0])
        var tile := Vector2i(floori(row[1] / row[4]), floori(row[2] / row[4]))
        var metres := int(row[3])
        if events.is_empty() or tile != previous:
            events.append(["enter", tick, tile.x, tile.y])
            previous = tile
        if metres > 0 and metres % 1000 == 0:
            events.append(["kilometre", tick, int(metres / 1000.0)])
    print(JSON.stringify(events))
    quit()
