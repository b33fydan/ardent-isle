extends Control
## The four diamonds are fixed contact and passing poses. Dragging anywhere
## along the ruler previews the interpolated pose without writing a key.
signal seek(phase: float)
signal select_pose(index: int)
const UI := preload("res://studio/ui.gd")
const Accents := preload("res://studio/walk/accents.gd")
const INSET := 41.
var phase := 0.
var beat := -1
var score
var _drag := false
var _hot := -1

func _ready() -> void:
	mouse_default_cursor_shape = CURSOR_POINTING_HAND
	tooltip_text = "Drag the ruler to scrub. Select a diamond to edit just that pose."
	mouse_exited.connect(func(): _hot = -1)

func _gui_input(event: InputEvent) -> void:
	if not event is InputEventMouse:
		return
	var u := clampf((event.position.x-INSET)/(size.x-2.*INSET),0.,1.)
	var index := roundi(u*4.)
	_hot = index%4 if absf(u*4.-index)<.072 else -1
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT:
		get_viewport().gui_release_focus()
		_drag = event.pressed
		if event.pressed and (_hot>=0 or event.position.y>43.):
			_drag = false
			select_pose.emit(index%4)
		elif _drag:
			seek.emit(u)
	elif _drag and event is InputEventMouseMotion:
		if event.button_mask & MOUSE_BUTTON_MASK_LEFT:
			seek.emit(u)
		else:
			_drag = false
	accept_event()

func _draw() -> void:
	var width := size.x-2.*INSET
	var x := INSET+phase*width
	var font := ThemeDB.fallback_font
	var line := Color("#495066")
	draw_rect(Rect2(INSET,26,width,3),line)
	draw_rect(Rect2(INSET,26,x-INSET,3),UI.GOLD)
	for i in 81:
		var at := Vector2(INSET+i*width/80.,27.)
		if i%20!=0:
			var h := 9 if i%5==0 else 4
			draw_line(at-Vector2(0,6),at-Vector2(0,6+h),line,1.,true)
			continue
		var j := (i/20)%4
		var active := j==beat or j==_hot
		var ink := UI.GOLD if active else (UI.JADE if score.has_beat(j) else Color("#949bb3"))
		var polygon := PackedVector2Array([at+Vector2(-8,0),at+Vector2(0,-8),at+Vector2(8,0),at+Vector2(0,8)])
		draw_colored_polygon(polygon,ink)
		if not score.has_beat(j) and not active:
			draw_colored_polygon(PackedVector2Array([at+Vector2(-5,0),at+Vector2(0,-5),at+Vector2(5,0),at+Vector2(0,5)]),Color("#181a26"))
		var title: String = Accents.BEATS[j] if i!=80 else "Loop"
		var left := clampf(at.x-font.get_string_size(title,HORIZONTAL_ALIGNMENT_LEFT,-1,14).x*.5,14.,size.x-56.)
		draw_string(font,Vector2(left,60),title,HORIZONTAL_ALIGNMENT_LEFT,-1,14,ink)
	draw_line(Vector2(x,3),Vector2(x,40),UI.GOLD,2.,true)
	draw_colored_polygon(PackedVector2Array([Vector2(x-6,1),Vector2(x+6,1),Vector2(x,9)]),UI.GOLD)
