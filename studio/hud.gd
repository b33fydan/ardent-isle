extends Control

const UI := preload("res://studio/ui.gd")
const INK := Color("#100e21de")
var host
var field := preload("res://studio/field_hud.gd").new()
var show_details := true
var message := ""
var until := 0
var modes := {}
var phoenix: Button
var spawn: Button

func setup(parent) -> void:
	host = parent
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(field)
	field.setup(host)
	var names := ["Explore","Combat","Aim"]
	for i in 3:
		var key: String = names[i]
		modes[key] = UI.button(self, key, Rect2(715+i*93,24,88,36), host.choose_mode.bind(key))
	phoenix = UI.button(self,"First Flame    F1", Rect2(24,24,149,37), host.leave, "Return to the phoenix encounter")
	spawn = UI.button(self,"Respawn    R",Rect2(180,24,120,37), host.respawn, "Return to the start line")

func refresh() -> void:
	for key in modes:
		modes[key].visible = host.editing
		UI.style(modes[key], key == host.mode())
	phoenix.visible = host.editing
	spawn.visible = host.editing

func toggle() -> void:
	show_details = not show_details
	field.visible = show_details

func feedback(value: String) -> void:
	message = value
	until = Time.get_ticks_msec() + 900

func notice(value: String) -> void:
	message = value
	until = Time.get_ticks_msec() + 3000

func _text(value: String, point: Vector2, pixels: int, ink := UI.LIGHT) -> float:
	var font := ThemeDB.fallback_font
	draw_string(font, point, value, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, ink)
	return font.get_string_size(value,HORIZONTAL_ALIGNMENT_LEFT,-1,pixels).x

func _plate(rect: Rect2, color := INK) -> void:
	draw_style_box(UI.box(color,7,Color("#ffffff1e")),rect)

func _guide(actions: Array, y: int) -> void:
	var widths := []
	var total := 0.
	var font := ThemeDB.fallback_font
	for action in actions:
		var width := font.get_string_size(action[0],HORIZONTAL_ALIGNMENT_LEFT,-1,13).x + 17
		widths.append(width)
		total += width + 31 + font.get_string_size(action[1],HORIZONTAL_ALIGNMENT_LEFT,-1,14).x
	var x := roundf((size.x-total)*.5)
	_plate(Rect2(x-6,y,total+12,46))
	x += 10
	for i in actions.size():
		draw_style_box(UI.box(Color("#3c3346"),4), Rect2(x,y+10,widths[i],26))
		_text(actions[i][0],Vector2(x+8,y+28),13,UI.GOLD)
		x += widths[i] + 8
		x += _text(actions[i][1], Vector2(x,y+28),14) + 23

func _draw() -> void:
	if not host:
		return
	var scene = host.course
	var middle := (size * .5).round()
	if not show_details:
		return
	var dodge := "Shift" if host.s.light else "Ctrl"
	if host.editing:
		_guide([["WASD","Move"],["Space","Leap"],[dodge,"Dodge"],["F","Cast"],["T","Drill"],["RMB","Orbit"],["I","Guide"],["H","HUD"]], 744)
	else:
		var keys := [["F2","Tune"],["Space","Leap"],[dodge,"Dodge"],["RMB","Aim"],["LMB","Cast"],["X","Refill"],["T","Drill"],["Q","Swap"],["I","Guide"],["H","HUD"]]
		if not host.s.light:
			keys.insert(1,["Shift","Sprint"])
		_guide(keys,744)
	# Live telemetry sits just above the guide and stays out of the sight line.
	_plate(Rect2(24,678,234,42))
	draw_circle(Vector2(42,699),4,UI.JADE)
	_text(scene.motor.state, Vector2(55,704),15)
	_text("%.1f m/s" % scene.motor.speed,Vector2(145,704),15,UI.GOLD)
	var meter := clampf(scene.motor.speed / (host.s.forward if host.s.light else maxf(host.s.walk,host.s.sprint)),0.,1.)
	draw_rect(Rect2(40,714,199,2),UI.BORDER)
	draw_rect(Rect2(40,714,199*meter,2),UI.JADE)
	_plate(Rect2(size.x-161,678,137,42))
	for radius in [4,8,12]:
		draw_arc(Vector2(size.x-135,699),radius,0,TAU,24,UI.GOLD,1.6,true)
	_text(("%02d hit" if scene.hits == 1 else "%02d hits") % scene.hits,Vector2(size.x-108,704),15)
	if Time.get_ticks_msec() < until:
		var width := ThemeDB.fallback_font.get_string_size(message,HORIZONTAL_ALIGNMENT_LEFT,-1,16).x
		_plate(Rect2(middle.x - width*.5-20,94,width+40,42))
		_text(message, Vector2(middle.x-width*.5,121),16,UI.GOLD)
