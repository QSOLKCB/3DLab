extends RefCounted
## Level-Edit compiled tile maps. Rooms annotate the grid, never carve it.
var title: String
var rows: Array
var cells: String
var w: int
var h: int
var start: int
var goal: int
var need: int
var route: String
var placements := {}

func read_world(items: Variant) -> bool:
    if not items is Array or items.size() > 256:
        return false
    var parsed := {}
    for item in items:
        if not item is Array or item.size() != 3 or not whole(item[0],1,w-2) or not whole(item[1],1,h-2):
            return false
        if not item[2] is String or item[2] not in ["moss","slate","crate","pine","amber","cyan"]:
            return false
        var index := int(item[0])+int(item[1])*w
        var tile := "." if item[2] in ["moss","slate"] else "#"
        if parsed.has(index) or cells[index] != tile:
            return false
        parsed[index] = item[2]
    placements = parsed
    return true

static func whole(v: Variant, lo: int, hi: int) -> bool:
    return (v is float or v is int) and v >= lo and v <= hi and floor(v) == v

static func bit(tile: String) -> int:
    return 1 if tile == "a" else (2 if tile == "b" else 0)

func blocked(index: int, mask: int) -> bool:
    if index < 0 or index >= cells.length():
        return true
    match cells[index]:
        "#", "~": return true
        "A": return not (mask & 1)
        "B": return not (mask & 2)
        "E": return mask != need
    return false

func cell(x: float, z: float) -> int:
    return floori(z / 4.0 + 0.5) * w + floori(x / 4.0 + 0.5)

func point(index: int) -> Vector2i:
    return Vector2i(index % w, floori(float(index) / w))

# Search the same (cell, mask) space and N,E,S,W tie order as Level-Edit.
func search(skip := Rect2i()) -> Dictionary:
    var n := cells.length()
    var queue: Array[int] = []
    var parent := PackedInt32Array()
    parent.resize(4 * n)
    parent.fill(-1)
    var via := PackedByteArray()
    via.resize(4 * n)
    var offsets := [-w, 1, w, -1]
    var visited := {}
    if not skip.has_point(point(start)):
        queue.append(start)
        parent[start] = start
    var cursor := 0
    var end := -1
    while cursor < queue.size():
        var state := queue[cursor]
        cursor += 1
        var i := state % n
        var mask := floori(float(state) / n)
        visited[i] = true
        if i == goal:
            if end < 0:
                end = state
            continue
        for d in 4:
            var j: int = i + offsets[d]
            if blocked(j, mask) or skip.has_point(point(j)):
                continue
            var next := j + n * (mask | bit(cells[j]))
            if parent[next] != -1:
                continue
            parent[next] = state
            via[next] = d
            queue.append(next)
    var path := ""
    while end >= 0 and end != start:
        path = "NESW"[via[end]] + path
        end = parent[end]
    return {"path":path, "visited":visited}

func rectangle(v: Array) -> Rect2i:
    if not whole(v[0], 1, w-2) or not whole(v[1], 1, h-2):
        return Rect2i()
    if v.size() == 2:
        return Rect2i(int(v[0]), int(v[1]), 1, 1)
    if not whole(v[2], 1, w-1-int(v[0])) or not whole(v[3], 1, h-1-int(v[1])):
        return Rect2i()
    return Rect2i(int(v[0]), int(v[1]), int(v[2]), int(v[3]))

func prepare(doc: Variant) -> String:
    if not doc is Dictionary or doc.get("format") != "le/1":
        return "Use Level-Edit JSON exported from 3D Lab."
    for field in doc:
        if field not in ["format", "name", "rows", "rooms", "survey"]:
            return "Unexpected map field."
    if not doc.get("name") is String or doc.name.strip_edges().is_empty() or doc.name.to_utf16_buffer().size() > 104:
        return "Invalid level name."
    for ch in doc.name:
        if ch.unicode_at(0) < 32:
            return "Invalid level name."
    title = doc.name.strip_edges()
    if not doc.get("rows") is Array or doc.rows.size() < 3 or doc.rows.size() > 32 or not doc.rows[0] is String:
        return "Expected 3–32 tile rows."
    rows = doc.rows
    w = rows[0].length()
    h = rows.size()
    if w < 5 or w > 48:
        return "Expected 5–48 columns."
    for y in h:
        if not rows[y] is String or rows[y].length() != w:
            return "Inconsistent row width."
        for x in w:
            var tile: String = rows[y][x]
            if tile not in "#.~SEabAB" or (tile != "#" and (x == 0 or x == w-1 or y == 0 or y == h-1)):
                return "Invalid tile or open border."
    cells = "".join(rows)
    if cells.count("S") != 1 or cells.count("E") != 1:
        return "Place one spawn and one flag."
    for relay in "ab":
        if cells.count(relay) > 1 or (relay.to_upper() in cells and relay not in cells):
            return "Missing or duplicate relay."
    start = cells.find("S")
    goal = cells.find("E")
    need = (1 if "a" in cells else 0) | (2 if "b" in cells else 0)
    var rooms = doc.get("rooms", [])
    if not rooms is Array or rooms.size() > 256:
        return "Invalid rooms."
    var names := {}
    for room in rooms:
        if not room is Array or room.size() not in [4,5] or not rectangle(room).has_area():
            return "Invalid room."
        if room.size() == 5:
            var label = room[4]
            if not label is String or label.strip_edges() != label or label.is_empty() or label.to_utf16_buffer().size() > 64 or names.has(label.to_lower()):
                return "Invalid room name."
            for ch in label:
                if ch.unicode_at(0) < 32 or ch.unicode_at(0) in [127,8232,8233]:
                    return "Invalid room name."
            names[label.to_lower()] = true
    var base := search()
    route = base.path
    if route.is_empty():
        return "No route through the required relays to the flag."
    var survey = doc.get("survey", {})
    if not survey is Dictionary:
        return "Invalid survey."
    for field in survey:
        var items = survey[field]
        if field == "minSteps":
            if not whole(items, 0, route.length()):
                return "Route fails minimum length."
            continue
        if field not in ["optionalRooms","checkpoints"] or not items is Array or items.size() > 8:
            return "Invalid survey rule."
        var seen := {}
        var optional: bool = field == "optionalRooms"
        for v in items:
            if not v is Array or v.size() != (4 if optional else 2):
                return "Invalid survey dimensions."
            var area := rectangle(v)
            if not area.has_area() or seen.has(area):
                return "Invalid survey area."
            seen[area] = true
            var around: String = search(area).path
            if not optional and not around.is_empty():
                return "Checkpoint can be skipped."
            if optional:
                var reachable := false
                for p in base.visited:
                    if area.has_point(point(p)):
                        reachable = true
                        break
                if not reachable or around.is_empty():
                    return "Optional room must be reachable and skippable."
    return ""
