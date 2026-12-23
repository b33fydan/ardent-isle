extends Control
## Walkthrough overlay: three lantern marks, one short hint at a time, cast
## reticles and the closing card. It draws what the journey script reports.

const PAPER := Color("#fff1c7")
const SUN := Color("#ffb444")
const DARK := Color("#180f2eda")
const TINTS: Array[Color] = [Color("#ffb85c"), Color("#d4f56e"), Color("#bf9bff")]

var field := preload("res://isle_world/preview/journey_hud.gd").new()
var journey: Node
var shown := ""
var fade := 0.0
var title := 0.0
var card := 0.0
var card_title := ""
var card_line := ""


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	process_priority = 1
	add_child(field)
	field.setup(journey)


func _process(delta: float) -> void:
	# Project after the hero's camera settles for this frame.
	if journey.act == 0:
		journey._reticles()
	var want: String = journey.hint
	if want != shown:
		fade = maxf(0, fade - delta * 6)
		if fade <= 0:
			shown = want
	else:
		fade = minf(1, fade + delta * 4)
	queue_redraw()


func _letter(text: String, origin: Vector2, pixels: int, color: Color, centered := false, alpha := 1.0) -> void:
	var font := get_theme_default_font()
	var loc := origin.round()
	if centered:
		loc.x -= roundf(font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels).x * .5)
	draw_string_outline(font, loc, text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, 4, Color(DARK, DARK.a * alpha))
	draw_string(font, loc, text, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, Color(color, alpha))


func _diamond(p: Vector2, radius: float, fill: Color, border: Color) -> void:
	var x := Vector2.RIGHT * radius * .83
	var y := Vector2.DOWN * radius * 1.26
	var shape := PackedVector2Array([p - y, p + x, p + y, p - x])
	draw_colored_polygon(shape, fill)
	shape.append(p - y)
	draw_polyline(shape, border, 1.8, true)


func _draw() -> void:
	var middle := size.x * .5
	if title > 0:
		_letter("FIRST  FLAME", Vector2(middle, size.y * .17), 30, PAPER, true, title)
	if card > 0:
		# In the clear sky above the cottage, where the title sat at the start.
		_letter(card_title, Vector2(middle, size.y * .17), 30, PAPER, true, card)
		_letter(card_line, Vector2(middle, size.y * .17 + 38), 17, SUN, true, card)
	if journey.act != 0 or (field.visible and journey.hero.gaze > .55):
		return
	var scenic := field.visible and field.quiet
	_market_caption(scenic)
	if scenic:
		if journey.hero.village_camera.listening:
			return
		for mark: Dictionary in journey.marks:
			_diamond(mark.at, 6. if mark.near else 4., TINTS[mark.index], DARK)
		if not journey.marks.is_empty():
			draw_circle(journey.aim_point(), 2.3, PAPER)
		return
	var left := 177. if field.visible and journey.hero.setup.radar else 38.
	if not field.desk_open:
		for i in 3:
			_diamond(Vector2(left + 23 * i, 41), 9, TINTS[i] if journey.mask & (1 << i) else DARK, PAPER)
		if journey.lane_warning and not field.visible:
			_dodge_panel(journey.cues.time_left())
		elif shown != "":
			_letter(shown, Vector2(left + 71, 48), 19, PAPER, false, fade)
	var spin: float = journey.clock
	for mark: Dictionary in journey.marks:
		var at: Vector2 = mark.at
		var r := 21.0 + 2.0 * sin(spin * 4.3)
		for i in 4:
			var a := PI * .5 * i + spin * .43
			draw_arc(at, r, a, a + 1, 14, DARK, 4, true)
			draw_arc(at, r, a, a + 1, 14, PAPER if mark.near else TINTS[mark.index], 2, true)
		_diamond(at, 7, TINTS[mark.index], PAPER)
	if journey.using_mouse and not field.visible:
		var cursor: Vector2 = journey.cursor
		for dir: Vector2 in [Vector2.RIGHT, Vector2.UP, Vector2.LEFT, Vector2.DOWN]:
			draw_line(cursor + dir * 5, cursor + dir * 12, DARK, 4, true)
			draw_line(cursor + dir * 5, cursor + dir * 12, PAPER, 1.8, true)


func _market_caption(scenic: bool) -> void:
	if journey.hero.focus or journey.hero.drawn_at.z < -68.:
		return
	var market = journey.village
	var center := Vector2(size.x * .5, size.y - 45.)
	if market.speaker:
		_letter(market.speaker.title, center - Vector2(0,27), 17, SUN, true)
		_letter(market.message, center, 19, PAPER, true)
	elif market.moth.hint != "":
		_letter(market.moth.hint, center, 18, PAPER, true)
	elif market.nearby:
		_letter("E    Talk to " + market.nearby.title, center, 18, PAPER, true)
	elif scenic and journey._intro > 2.4 and not journey.studio_preview:
		var tip := shown
		if journey._said_left <= 0:
			var z: float = journey.hero.drawn_at.z
			if z > -6.:
				tip = "WASD   Move      Ctrl   Walk      C   Camera"
				if (journey.mask & 1) == 0 and not journey.marks.is_empty():
					tip += "      F   Light Hearth"
			elif not journey.marks.is_empty():
				tip = "F   Light a lantern      Hold right mouse to aim"
			elif z > -30.:
				tip = ""
		_letter(tip, center, 17, PAPER, true, fade)


func _dodge_panel(remaining: float) -> void:
	var center := Vector2(size.x * .5, size.y - 57)
	var panel := PackedVector2Array()
	for corner: Vector2 in [Vector2(-136, 0), Vector2(-113, -25), Vector2(113, -25), Vector2(136, 0), Vector2(113, 25), Vector2(-113, 25)]:
		panel.append(corner + center)
	draw_colored_polygon(panel, DARK)
	panel.append(panel[0])
	draw_polyline(panel, SUN, 1.6, true)
	_letter("SHIFT   Dodge", center + Vector2(0, 7), 21, PAPER, true)
	var spin: float = journey.clock
	for s: float in [-1.0, 1.0]:
		var edge := center + Vector2(s * (92 + 3 * sin(13 * spin)), 0)
		draw_polyline(PackedVector2Array([edge + Vector2(0, -8), edge + Vector2(s * 8, 0), edge + Vector2(0, 8)]), SUN, 3, true)
	if remaining > 0:
		draw_line(center + Vector2(-110 * remaining, 25), center + Vector2(110 * remaining, 25), PAPER, 4, true)
