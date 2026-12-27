extends Control
const Rules = preload("res://rules.gd")
const Level = preload("res://level.gd")
const Arena = preload("res://arena.gd")
const DARK := Color("0c101ef0")
const MILK := Color("eef4ff")
const MUTE := Color("b6c4d9")
const HOT := Color("ff8851")
var sim: Rules
var best := -1
var paused := true
var demo := false
var status := ""
var error := ""
var heading := 0.0
var can_replay := false

func text_at(x: float, y: float, value: String, px := 17, tint := MILK, width := -1.0) -> void:
    draw_string(ThemeDB.fallback_font, Vector2(x,y),value,HORIZONTAL_ALIGNMENT_LEFT,width,px,tint)

func panel(x: float,y: float,w: float,h: float) -> void:
    var style := StyleBoxFlat.new()
    style.bg_color = DARK
    style.set_corner_radius_all(12)
    draw_style_box(style,Rect2(x,y,w,h))

func _draw() -> void:
    if not sim:
        text_at(30,75,error,22,HOT)
        return
    var level := sim.level
    var mid := size*0.5
    panel(24,24,354,125)
    text_at(44,52,"3D LAB     /     005     •     "+("REPLAY" if demo else "SIGNAL RUSH"),14,HOT)
    text_at(43,90,sim.objective(),28)
    text_at(44,126,Rules.clock(sim.tick),20,Arena.LIGHT)
    text_at(176,125,"Best   "+Rules.clock(best),16,MUTE)
    var k := maxf(4.0,floorf(minf(15.0, minf(242.0/level.w,180.0/level.h))))
    var a := Vector2(size.x-42-level.w*k,42)
    panel(a.x-16,24,level.w*k+32,level.h*k+34)
    for i in level.cells.length():
        var t := level.cells[i]
        var pos := a+Vector2(level.point(i))*k
        var color := Color("202c41")
        if t == "#": color = Arena.RIM
        elif t == "~": color = HOT
        elif t in "abAB" and not (sim.mask & Level.bit(t.to_lower())): color = Arena.TINT[t.to_lower()]
        elif t == "S" or (t == "E" and not sim.taken): color = Arena.TINT[t]
        draw_rect(Rect2(pos,Vector2.ONE*(k-0.4)),color)
        if k>=11 and t in "abABSE" and color != Color("202c41"):
            text_at(pos.x+2,pos.y+k-2,t,11,Arena.INK)
    var player := a+(Vector2(sim.x,sim.z)/4+Vector2.ONE*0.5)*k
    draw_set_transform(player,-heading)
    draw_colored_polygon(PackedVector2Array([Vector2(0,-9),Vector2(6,6),Vector2(0,3),Vector2(-6,6)]),Color.WHITE)
    draw_set_transform(Vector2.ZERO)
    if not paused and sim.tick < sim.notice_until and sim.finish < 0:
        panel(mid.x-168,42,336,44)
        text_at(mid.x-148,71,sim.notice,18,Arena.LIGHT)
    if error:
        panel(24,164,650,48)
        text_at(42,195,error,17,HOT)
    if paused or status:
        var x := mid.x-266
        var y := mid.y-94
        panel(x,y,532,202)
        text_at(x+27,y+37,level.title.to_upper(),16,Arena.LIGHT,472)
        text_at(x+26,y+86,status if status else ("Run paused" if sim.tick else "Signal Rush"),32)
        var hint := "ENTER   Resume" if sim.tick else "ENTER   Start run"
        if status: hint = "R   New run"
        text_at(x+28,y+125,hint+("      /      T   Replay browser route" if can_replay else ""),18,HOT)
        var footer := "Collect the relays, take the flag and return home."
        if sim.split >= 0: footer = "Flag  "+Rules.clock(sim.split)+"       Capture  "+Rules.clock(sim.finish)
        text_at(x+28,y+171,footer,16,MUTE)
    else:
        draw_circle(mid,2.6,Color.WHITE)
    panel(24,size.y-70,size.x-48,46)
    var controls := "WASD   Move       Mouse   Look       Shift   Sprint       Space   Jump       Esc   Pause       R   Restart"
    if demo: controls = "REFERENCE RUN      /      Tick %d      /      Esc   Pause      /      R   Play manually" % sim.tick
    text_at(44,size.y-41,controls,16,MUTE)
