extends Control
## The same projected card, reticle and instruments run in the Studio and on the ridge.
const Quill := preload("res://quill_state.gd")
const PAPER := Color("#fff9ec")
const INK := Color("#100f20")
const TEAL := Color("#63f6ea")
const AMBER := Color("#ffb461")
const CORAL := Color("#ff725e")
const WIDTH := 216.
const HEIGHT := 86.
var card := Vector2.ZERO
var card_alpha := 1.
var preview_idle := false
var side := 1.
var _roll := 0.
var _idle := 0.
var _previous_yaw := 0.
var _snap := true
var _font := FontVariation.new()
var _heavy := FontVariation.new()
var status: Quill
var camera: Camera3D

func setup_display(source: Quill, lens: Camera3D) -> void:
	status = source
	camera = lens
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	clip_contents = true
	process_priority = 2
	_font.base_font = ThemeDB.fallback_font
	_font.variation_embolden = .35
	_heavy.base_font = ThemeDB.fallback_font
	_heavy.variation_embolden = .78
	resized.connect(func(): _snap = true)

func project(point: Vector3) -> Vector2:
	return camera.unproject_position(point) * size / camera.get_viewport().get_visible_rect().size

func track_card(dt: float, s: Dictionary, anchor: Vector3, aim: float, bank: float,
		active: bool, preview := false) -> void:
	var centre := size * .5
	var hero := centre if camera.is_position_behind(anchor) else project(anchor)
	var offset := hero - centre
	if absf(offset.x) > 28:
		side = -signf(offset.x)
	var scale_ui: float = s.card_scale
	var turn := clampf(angle_difference(_previous_yaw, camera.rotation.y) / maxf(.001, dt), -3., 3.)
	_previous_yaw = camera.rotation.y
	# Reticle-relative, but a fraction of the shoulder's projected parallax
	# survives. Keep the nearest edge below the aiming point during a swap.
	var gap := maxf(18., 75. + s.card_x - 23.*aim - minf(30., absf(offset.x)*.09))
	var down := lerpf(87. + clampf(offset.y*.23, -30., 42.), 54. + clampf(offset.y*.035, -7., 8.), aim)
	var dest := centre + Vector2(side * gap - (WIDTH*scale_ui if side < 0 else 0.),
			maxf(44., down + s.card_y))
	dest.x += 6.*turn
	dest = dest.clamp(Vector2(18,100), size - Vector2(WIDTH, HEIGHT)*scale_ui - Vector2(18,138))
	var factor := 1. if _snap or s.card_lag <= .001 else 1.-exp(-dt / s.card_lag)
	card = card.lerp(dest, factor)
	_roll = lerpf(_roll, side * .034 + turn*.015 + bank*.035, factor)
	active = active or absf(turn) > .04 or status.recharge > 0 or status.hurt > 0
	_idle = 0. if active or _snap else _idle + dt
	card_alpha = lerpf(card_alpha, 1. if _idle < 2.2 else s.card_idle, 1.-exp(-dt * (16. if active else 3.5)))
	if preview_idle and preview:
		card_alpha = s.card_idle
	else:
		preview_idle = false
	_snap = false
	queue_redraw()

func _text(at: Vector2, value: String, px: int, color := PAPER, heavy := false) -> void:
	var face := _heavy if heavy else _font
	draw_string(face, at + Vector2(0,1.2), value, HORIZONTAL_ALIGNMENT_LEFT, -1, px, Color(INK,.6 * color.a))
	draw_string(face, at, value, HORIZONTAL_ALIGNMENT_LEFT, -1, px, color)

func _pane(rect: Rect2, opacity: float) -> void:
	var a := rect.position
	var b := rect.end
	var cut := minf(10., rect.size.y * .2)
	var dark := Color(INK, opacity)
	var edge := Color(INK, .76*opacity)
	draw_polygon(PackedVector2Array([a,Vector2(b.x,a.y),b-Vector2(0,cut),b-Vector2(cut,0),Vector2(a.x,b.y)]),
			PackedColorArray([dark,edge,edge,edge,dark]))

func _bar(at: Vector2, width: float, height: float, part: float, tint: Color, pieces := 1) -> void:
	var gap := 2. if height >= 6 else 1.
	var tile := (width - (pieces-1)*gap) / pieces
	for i in pieces:
		var corner := at + Vector2(i*(tile+gap),0)
		draw_rect(Rect2(corner,Vector2(tile,height)),Color(PAPER,.2*tint.a))
		var amount := clampf(part*pieces-i, 0., 1.)
		if amount > 0:
			draw_rect(Rect2(corner,Vector2(tile*amount,height)),tint)

func _quill(at: Vector2, ink: Color) -> void:
	draw_colored_polygon(PackedVector2Array([at+Vector2(0,13),at+Vector2(4,3),at+Vector2(17,-3),at+Vector2(11,9),at+Vector2(5,10),at+Vector2(10,5)]),ink)
	draw_line(at+Vector2(-2,15),at+Vector2(10,4),ink,1.8,true)

func _ability(at: Vector2, jump: bool, progress: float, caption: String, alpha: float) -> void:
	var color := Color(PAPER, alpha * (1. if progress >= .999 else .53))
	if jump:
		for dy in [0,5]:
			var top := at + Vector2(7,dy)
			draw_polyline(PackedVector2Array([top+Vector2(-6,6),top,top+Vector2(6,6)]),color,2.,true)
	else:
		for dx in [0,6]:
			var right := at + Vector2(8+dx,6)
			draw_polyline(PackedVector2Array([right+Vector2(-6,-6),right,right+Vector2(-6,6)]),color,2.,true)
	_text(at+Vector2(20,11), caption, 12, color)
	draw_rect(Rect2(at+Vector2(0,18),Vector2(56,2)),Color(PAPER,.2*alpha))
	draw_rect(Rect2(at+Vector2(0,18),Vector2(56*progress,2)),Color(TEAL if progress >= .999 else AMBER,alpha))

func draw_card(s: Dictionary, can_jump: bool, ready_in: float, dodge_wait: float) -> void:
	var a := card_alpha
	if a < .01:
		return
	draw_set_transform(card, _roll, Vector2.ONE * s.card_scale)
	_pane(Rect2(0,0,58,HEIGHT),s.card_glass*a)
	_pane(Rect2(61,0,WIDTH-61,HEIGHT),s.card_glass*a)
	var ready := Color(AMBER if status.recharge > 0 else (CORAL if status.ammo <= 1 else PAPER),a)
	_text(Vector2(9,36),"%02d" % status.ammo,31,ready,true)
	draw_line(Vector2(10,45),Vector2(48,45),Color(PAPER,.36*a),1.)
	_text(Vector2(17,68),"%02d" % status.reserve,18,Color(PAPER,a*.87))
	_quill(Vector2(74,9),Color(TEAL,a))
	_text(Vector2(99,21),"REFILLING" if status.recharge > 0 else ("CRYSTAL QUILL" if s.hero == "Griffin" else "FOLDED STAR"),12,Color(AMBER if status.recharge > 0 else PAPER,a),true)
	# Fade the unfilled parts with the rest of the card as well.
	_bar(Vector2(74,30),129,7,status.armor*.01,Color(PAPER,a),int(s.pips))
	_bar(Vector2(74,40),129,4,status.health*.01,Color(TEAL if status.health > 35 else CORAL,a))
	var progress: float = 1. - ready_in / dodge_wait
	_ability(Vector2(75,54), true, 1. if can_jump else 0., "Leap", a)
	_ability(Vector2(146,54), false, progress, "Dodge" if ready_in <= 0 else "%.1fs" % ready_in, a)
	draw_set_transform(Vector2.ZERO,0,Vector2.ONE)

func draw_totals(editing := false) -> void:
	var pos := Vector2(size.x-192,24 if not editing else 78)
	_pane(Rect2(pos,Vector2(168,35)),.63)
	var shield := pos+Vector2(13,9)
	draw_polyline(PackedVector2Array([shield,shield+Vector2(13,0),shield+Vector2(12,10),shield+Vector2(6.5,15),shield+Vector2(1,10),shield]),PAPER,1.8,true)
	_text(pos+Vector2(36,24),"%03d" % status.armor,17,PAPER,true)
	draw_line(pos+Vector2(82,8),pos+Vector2(82,27),Color(PAPER,.27))
	draw_rect(Rect2(pos+Vector2(97,15),Vector2(15,5)),TEAL)
	draw_rect(Rect2(pos+Vector2(102,10),Vector2(5,15)),TEAL)
	_text(pos+Vector2(121,24),"%03d" % status.health,17,TEAL,true)

func draw_rings(pos: Vector2) -> void:
	draw_circle(pos,59,Color(INK,.53))
	for radius in [19,38,56]:
		draw_arc(pos,radius,0,TAU,60,Color(PAPER,.25),1.,true)
	draw_arc(pos,56,-PI*.7,-PI*.3,24,Color(TEAL,.8),2.,true)
	draw_colored_polygon(PackedVector2Array([pos+Vector2(0,-8),pos+Vector2(-6,6),pos+Vector2(0,3),pos+Vector2(6,6)]),PAPER)

func draw_reticle(centre: Vector2, focus: float, on_target: bool, hit_flash: float) -> void:
	var radius := 10.-focus*4.
	var color := TEAL if on_target else PAPER
	for dir in [Vector2.RIGHT,Vector2.LEFT,Vector2.UP,Vector2.DOWN]:
		var a: Vector2 = centre+dir*radius
		var b: Vector2 = a + dir*6.
		draw_line(a,b,Color(INK,.72),3.6,true)
		draw_line(a,b,color,1.65,true)
		if hit_flash > 0:
			var diag: Vector2 = dir.rotated(PI/4)
			draw_line(centre+diag*11,centre+diag*18,Color(AMBER,hit_flash),2.,true)
	draw_circle(centre,2.6,INK)
	draw_circle(centre,1.6,color)
	var charging := status.recharge > 0
	var fraction := 1.-status.recharge/Quill.REFILL if charging else float(status.ammo)/Quill.CAPACITY
	var angle := .78
	draw_arc(centre,22,-angle,angle,24,Color(INK,.56),3.5,true)
	draw_arc(centre,22,angle,angle-2.*angle*fraction,24,PAPER if charging else AMBER,2.2,true)

func draw_warning(centre: Vector2, pct: float, clear := false) -> void:
	var tint := TEAL if clear else (CORAL if pct > .72 else AMBER)
	draw_arc(centre,36,-PI/2,TAU-PI/2,70,Color(INK,.63),5.,true)
	draw_arc(centre,36,-PI/2,TAU*pct-PI/2,70,tint,3.,true)

func draw_cue(cue: String, pct: float, clear: bool) -> void:
	draw_warning(size*.5, clampf(pct,0.,1.), clear)
	# The phoenix dives through the space above the sight.
	var prompt := Rect2(size*.5 + Vector2(-72,48),Vector2(144,29))
	_pane(prompt,.84)
	_text(prompt.position+Vector2(17,20),cue,15,TEAL if clear else AMBER,true)
