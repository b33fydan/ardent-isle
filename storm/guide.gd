extends Control

const UI := preload("res://studio/ui.gd")
const PAPER := Color("#fdf2dc")
const AMBER := Color("#ffcd7d")
const PANEL := Color("#071019df")
const VIEWS := ["First person", "Griffin", "Free flight", "Camera tour"]
const KEYS := [
	["W A S D", "Move     /     Shift to sprint"],
	["Space   Ctrl", "Jump and dodge     /     Fly up and down"],
	["V", "Griffin or first person"],
	["F", "Free flight"],
	["L", "Carry a lantern"],
	["Right mouse", "Hold to zoom in first person or flight"],
	["B", "Compare storm and dry weather"],
	["T", "Play tour or take over in flight"],
	["R", "Return to the trailhead"],
	["F3", "Frame rate"],
	["Esc", "Release mouse     /     Esc again to exit"]
]
var host
var stats := false
var help := false
var _notice := 0.
var _intro := 8.

func setup(world) -> void:
	host = world
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE

func update_mode() -> void:
	_notice = 2.

func toggle() -> void:
	help = not help
	_intro = 0.

func _process(dt: float) -> void:
	_notice = maxf(0.,_notice-dt)
	_intro = maxf(0.,_intro-dt)
	queue_redraw()

func _line(at: Vector2, value: String, pixels: int, tint := PAPER) -> void:
	draw_string(ThemeDB.fallback_font, at, value, HORIZONTAL_ALIGNMENT_LEFT, -1, pixels, tint)

func _draw() -> void:
	if not host:
		return
	var state: String = VIEWS[host.mode] + ("   /   Rain" if host.weather.wet else "   /   Dry")
	if help:
		draw_style_box(UI.box(PANEL,10,Color("#ffe4ad38")),Rect2(32,32,504,523))
		_line(Vector2(59,72),"A R D E N T    I S L E      /      " + state.to_upper(),13,AMBER)
		_line(Vector2(58,115),"Lantern Hollow",31)
		draw_line(Vector2(59,137),Vector2(505,137), Color("#ffe4ad44"))
		for i in KEYS.size():
			_line(Vector2(59,169+i*31),KEYS[i][0],15,AMBER)
			_line(Vector2(194,169+i*31),KEYS[i][1],15)
		_line(Vector2(59,524),"H    Close guide",14)
	elif _intro > 0.:
		var fade := minf(1., _intro)
		_line(Vector2(40, size.y-74),"L A N T E R N    H O L L O W",15,AMBER*Color(1,1,1,fade))
		_line(Vector2(40, size.y-43),"T   Tour      V   Griffin      L   Lantern      B   Weather      H   Controls",16,PAPER*Color(1,1,1,fade))
	elif _notice > 0.:
		_line(Vector2(40, size.y-43),state,17, PAPER*Color(1,1,1,minf(1.,_notice*2.)))
	if stats:
		_line(Vector2(size.x-136,52),"%d FPS" % Engine.get_frames_per_second(),18)
