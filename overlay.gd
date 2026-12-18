extends Control

const Flight := preload("res://flight.gd")
const PAPER := Color("#fff1c7")
const SUN := Color("#ffb444")
const DARK := Color("#180f2eda")
var world: Node3D

func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

func _letter(text: String, origin: Vector2, pixels: int, color: Color, centered=false) -> void:
	var font := get_theme_default_font()
	var loc := origin.round()
	if centered:
		loc.x -= roundf(font.get_string_size(text,HORIZONTAL_ALIGNMENT_LEFT,-1,pixels).x*.5)
	draw_string_outline(font, loc, text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, 4, DARK)
	draw_string(font, loc, text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, color)

func _diamond(p: Vector2, radius: float, fill: Color, border: Color) -> void:
	var x := Vector2.RIGHT*radius*.83
	var y := Vector2.DOWN*radius*1.26
	var shape := PackedVector2Array([p-y,p+x,p+y,p-x])
	draw_colored_polygon(shape,fill)
	shape.append(p-y)
	draw_polyline(shape,border,1.8,true)

func _draw() -> void:
	if world.lit == 3:
		if world.ending > 2.6:
			_letter("The phoenix awakens", Vector2(size.x*.5,size.y-72), 28, PAPER, true)
			_letter("R    Play again",Vector2(size.x*.5,size.y-37),17,SUN,true)
		return
	var x := 177. if world.griffin_enabled and world.setup.radar else 38.
	for i in 3:
		_diamond(Vector2(x+23*i,41),9,SUN if i < world.lit else DARK,PAPER)
	var instruction := "Light the three marks"
	var help := "WASD   Move      Click   Cast      Right click   Focus      Space   Leap      Shift   Dodge      F   Assist      B   Rain      J   Hero      H   Hide"
	help += "      M   Movement  " + ("Light" if world.light_movement else "Classic")
	if world.griffin_enabled:
		help = "WASD   Move     Click   Cast     RMB   Aim     F   Assist     Space   Leap     Shift   Dodge     Q   Shoulder     X   Refill     Tab   " + ("Cursor" if world.shoulder_view.lock_mouse else "Mouse look") + "     H   HUD     F2   Studio"
	if world.surge > 0:
		instruction = "Space    Leap over the wave"
	elif world.flight.phase != Flight.Phase.HOVER:
		instruction = "Watch the wings"
		help = "A / D    Move sideways       Shift    Dodge       H    Hide"
		if world.flight.phase == Flight.Phase.CIRCLE and world.flight.time>Flight.LAP-1.40:
			instruction = "Get ready to dodge"
		if world.flight.notice>0 and not world.flight.checked:
			var clear_lane: bool = absf(world.hero.position.x-world.flight.lane.x)>=Flight.WIDTH
			instruction = "Stay clear" if clear_lane else "Sidestep the dive"
			if not clear_lane and not world.griffin_enabled:
				help = ""
				var remaining := 1.0
				if world.flight.phase==Flight.Phase.SWEEP:
					remaining = clampf(1.0-world.flight.time/Flight.CONTACT,0,1)
				_dodge_hint(remaining)
		if world.flight.checked and world.flight.phase!=Flight.Phase.CIRCLE:
			instruction = world.result if world.result_left>0 else "Find the next mark"
	_letter(instruction,Vector2(x+71,48),19,PAPER)
	if not help.is_empty():
		# Give the controls some contrast against the moving puddle highlights.
		var bottom := Vector2(0,size.y)
		var span := Vector2(size.x,0)
		var fade := Vector2.UP*76
		draw_polygon(PackedVector2Array([bottom,bottom+span,bottom+span+fade,bottom+fade]),
			PackedColorArray([DARK,DARK,Color(DARK,0),Color(DARK,0)]))
		_letter(help,Vector2(30,size.y-25),16,PAPER)
	if world.charm.visible:
		var mark: Vector2 = world.camera.unproject_position(world.charm.global_position)
		var near: bool = world.field.on_mark() if world.griffin_enabled else world.using_mouse and mark.distance_to(world.cursor)<world.ASSIST
		var r := 21.0 + 2.0*sin(world.clock*4.3)
		for i in 4:
			var a: float = PI*.5*i + world.clock*.43
			draw_arc(mark,r,a,a+1,14,DARK,4,true)
			draw_arc(mark,r,a,a+1,14,PAPER if near else SUN,2,true)
		_diamond(mark, 9, SUN, PAPER)
	if world.using_mouse and not world.griffin_enabled:
		for dir in [Vector2.RIGHT,Vector2.UP,Vector2.LEFT,Vector2.DOWN]:
			draw_line(world.cursor+dir*5,world.cursor+dir*12,DARK,4,true)
			draw_line(world.cursor+dir*5,world.cursor+dir*12,PAPER,1.8,true)

func _dodge_hint(remaining: float) -> void:
	var center := Vector2(size.x*.5,size.y-57)
	var panel := PackedVector2Array()
	for corner in [Vector2(-136,0),Vector2(-113,-25),Vector2(113,-25),Vector2(136,0),Vector2(113,25),Vector2(-113,25)]:
		panel.append(corner+center)
	draw_colored_polygon(panel,DARK)
	panel.append(panel[0])
	draw_polyline(panel,SUN,1.6,true)
	_letter("SHIFT   Dodge",center+Vector2(0,7),21,PAPER,true)
	for s in [-1,1]:
		var edge := center+Vector2(s*(92+3*sin(13*world.clock)),0)
		draw_polyline(PackedVector2Array([edge+Vector2(0,-8),edge+Vector2(s*8,0),edge+Vector2(0,8)]),SUN,3,true)
	if remaining>0:
		draw_line(center+Vector2(-110*remaining,25),center+Vector2(110*remaining,25),PAPER,4,true)
