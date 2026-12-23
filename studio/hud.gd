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
var court: Button
var village: Button
var meadow: Button
var pose: Button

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
	court = UI.button(self, "Court", Rect2(346,24,88,37), host.set_village.bind(false), "Switch to the training court")
	village = UI.button(self, "Village", Rect2(439,24,101,37), host.set_village.bind(true), "Walk the Griffin from cottage to orchard   [V]")
	meadow = UI.button(self, "Field   G", Rect2(545,24,105,37), host.set_village.bind(true,true), "Spar with the straw sentry   [G]")
	pose = UI.button(self, "Walk Studio    F6", Rect2(666,24,158,37), host.open_walk_editor, "Pose the Griffin and tune his stride")

func refresh() -> void:
	for key in modes:
		modes[key].visible = host.editing and not host.walk
		UI.style(modes[key], key == host.mode())
	phoenix.visible = host.editing
	spawn.visible = host.editing
	spawn.text = "Reset    R" if host.in_field else ("Cottage    R" if host.walk else "Respawn    R")
	court.visible = host.editing
	village.visible = host.editing
	meadow.visible = host.editing
	pose.visible = host.editing and host.in_field
	UI.style(court, not host.walk)
	UI.style(village, host.walk != null and not host.in_field)
	UI.style(meadow, host.in_field)

func toggle() -> void:
	show_details = not show_details
	field.visible = show_details and not host.walk
	if host.walk:
		host.walk.hud.visible = show_details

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
	var gap := 14 if actions.size() >= 12 else 23
	var font := ThemeDB.fallback_font
	for action in actions:
		var width := font.get_string_size(action[0],HORIZONTAL_ALIGNMENT_LEFT,-1,13).x + 17
		widths.append(width)
		total += width + 8 + gap + font.get_string_size(action[1],HORIZONTAL_ALIGNMENT_LEFT,-1,14).x
	var x := roundf((size.x-total)*.5)
	_plate(Rect2(x-6,y,total+12,46))
	x += 10
	for i in actions.size():
		draw_style_box(UI.box(Color("#3c3346"),4), Rect2(x,y+10,widths[i],26))
		_text(actions[i][0],Vector2(x+8,y+28),13,UI.GOLD)
		x += widths[i] + 8
		x += _text(actions[i][1], Vector2(x,y+28),14) + gap

func _draw() -> void:
	if not host:
		return
	var scene = host.course
	var middle := (size * .5).round()
	if not show_details:
		return
	if host.walk:
		if host.in_field:
			var keys := [["WASD","Move"],["F" if host.editing else "LMB / F","Tap or hold"],["Shift","Dodge"],
					["Space","Leap"],["R","Reset"],["F2","Play" if host.editing else "Tune"],["F3","Weather"]]
			if host.weather.mix.rain > 0.:
				if host.editing:
					# Leave room for the tuning desk. F3 is already on the Weather tab.
					keys[-1] = ["F5","Shadows · "+host.walk.shadow_label()]
				else:
					keys.append(["F5","Shadows · "+host.walk.shadow_label()])
			keys.append(["H","HUD"])
			if not host.editing:
				keys.append(["F6","Walk Studio"])
				keys.append(["F7","Foot IK"])
				keys.append(["F8","Low step"])
			_guide(keys,744)
		else:
			_village_hud()
		_message(middle)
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
	_message(middle)

func _village_hud() -> void:
	var hero = host.walk.hero
	if host.editing:
		var mode: String = host.mode()
		if not hero.village_camera.enabled:
			mode = "Shoulder"
		if hero.village_camera.listening:
			mode = "Talk"
		if host.walk.hud.field.quiet:
			_plate(Rect2(size.x-305,24,281,37))
			draw_circle(Vector2(size.x-287,43),4,UI.JADE)
			_text(mode, Vector2(size.x-276,48),15)
			_text("%.2f m/s" % hero.pace, Vector2(size.x-187,48),15,UI.MUTED)
			_text("%.1f° FOV" % hero.camera.fov, Vector2(size.x-110,48),15,UI.GOLD)
	if not host.walk.hud.field.quiet or host.walk.village.speaker or host.walk.village.nearby or host.walk.village.moth.hint != "":
		return
	if hero.drawn_at.z < -62.:
		_guide([["R","Back to cottage"],["V","Training court"]],744)
	elif host.editing:
		_guide([["WASD","Move"],["Ctrl","Walk"],["E","Talk"],["F","Light"],["Space","Leap"],["Shift","Dodge"],["H","HUD"]],744)
	else:
		_guide([["F2","Tune"],["WASD","Move"],["Ctrl","Walk"],["E","Talk"],["F","Light"],["RMB","Aim"],["C","Camera"],["H","HUD"]],744)

func _message(middle: Vector2) -> void:
	if Time.get_ticks_msec() < until:
		var width := ThemeDB.fallback_font.get_string_size(message,HORIZONTAL_ALIGNMENT_LEFT,-1,16).x
		_plate(Rect2(middle.x - width*.5-20,94,width+40,42))
		_text(message, Vector2(middle.x-width*.5,121),16,UI.GOLD)
