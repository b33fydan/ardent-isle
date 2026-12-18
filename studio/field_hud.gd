extends Control
## All drawing is in Studio canvas units. The 3D camera lives in a differently
## sized SubViewport and is interpolated after physics. Project its rendered pose.
const Practice := preload("res://studio/practice.gd")
const PAPER := Color("#fff9ec")
const INK := Color("#100f20")
const TEAL := Color("#63f6ea")
const AMBER := Color("#ffb461")
const CORAL := Color("#ff725e")
const RANK := [CORAL, Color("#d8a8ff"), AMBER]
const WIDTH := 216.
const HEIGHT := 86.
var studio
var course
var drill: Practice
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
var _plates: Array[Rect2] = []
var _discs: Array[Vector2] = []

func setup(host) -> void:
	studio = host
	course = host.course
	drill = course.practice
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
	var camera: Camera3D = course.lens
	return camera.unproject_position(point) * size / camera.get_viewport().get_visible_rect().size

func _process(dt: float) -> void:
	if not is_visible_in_tree() or not course.avatar.model or size.x < 1:
		_snap = true
		return
	var s: Dictionary = studio.s
	var lens: Camera3D = course.lens
	var centre := size * .5
	var anchor: Vector3 = course.avatar.global_position + Vector3.UP * 1.35
	var hero := centre if lens.is_position_behind(anchor) else project(anchor)
	var offset := hero - centre
	if absf(offset.x) > 28:
		side = -signf(offset.x)
	var scale_ui: float = s.card_scale
	var aim: float = course.lens.focus
	var turn := clampf(angle_difference(_previous_yaw, lens.rotation.y) / maxf(.001, dt), -3., 3.)
	_previous_yaw = lens.rotation.y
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
	_roll = lerpf(_roll, side * .034 + turn*.015 + course.motor.lean*.035, factor)
	var active: bool = studio.editing or studio._aim or course.motor.state != "Idle" or absf(turn) > .04 or course._cast > 0 or drill.recharge > 0 or drill.pressure or drill.hurt > 0 or not drill.impacts.is_empty()
	_idle = 0. if active or _snap else _idle + dt
	card_alpha = lerpf(card_alpha, 1. if _idle < 2.2 else s.card_idle, 1.-exp(-dt * (16. if active else 3.5)))
	if preview_idle and studio.editing and studio.desk.tab == "HUD":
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

func _card() -> void:
	var s: Dictionary = studio.s
	var a := card_alpha
	if a < .01:
		return
	draw_set_transform(card, _roll, Vector2.ONE * s.card_scale)
	_pane(Rect2(0,0,58,HEIGHT),s.card_glass*a)
	_pane(Rect2(61,0,WIDTH-61,HEIGHT),s.card_glass*a)
	var ready := Color(AMBER if drill.recharge > 0 else (CORAL if drill.ammo <= 1 else PAPER),a)
	_text(Vector2(9,36),"%02d" % drill.ammo,31,ready,true)
	draw_line(Vector2(10,45),Vector2(48,45),Color(PAPER,.36*a),1.)
	_text(Vector2(17,68),"%02d" % drill.reserve,18,Color(PAPER,a*.87))
	_quill(Vector2(74,9),Color(TEAL,a))
	_text(Vector2(99,21),"REFILLING" if drill.recharge > 0 else ("CRYSTAL QUILL" if s.hero == "Griffin" else "FOLDED STAR"),12,Color(AMBER if drill.recharge > 0 else PAPER,a),true)
	# Fade the unfilled parts with the rest of the card as well.
	_bar(Vector2(74,30),129,7,drill.armor*.01,Color(PAPER,a),int(s.pips))
	_bar(Vector2(74,40),129,4,drill.health*.01,Color(TEAL if drill.health > 35 else CORAL,a))
	var motor = course.motor
	var progress: float = 1. - motor.ready_in / motor.dodge_wait
	_ability(Vector2(75,54), true, 1. if motor.can_jump else 0., "Leap", a)
	_ability(Vector2(146,54), false, progress, "Dodge" if motor.ready_in <= 0 else "%.1fs" % motor.ready_in, a)
	draw_set_transform(Vector2.ZERO,0,Vector2.ONE)

func _totals() -> void:
	var pos := Vector2(size.x-192,24 if not studio.editing else 78)
	_pane(Rect2(pos,Vector2(168,35)),.63)
	var shield := pos+Vector2(13,9)
	draw_polyline(PackedVector2Array([shield,shield+Vector2(13,0),shield+Vector2(12,10),shield+Vector2(6.5,15),shield+Vector2(1,10),shield]),PAPER,1.8,true)
	_text(pos+Vector2(36,24),"%03d" % drill.armor,17,PAPER,true)
	draw_line(pos+Vector2(82,8),pos+Vector2(82,27),Color(PAPER,.27))
	draw_rect(Rect2(pos+Vector2(97,15),Vector2(15,5)),TEAL)
	draw_rect(Rect2(pos+Vector2(102,10),Vector2(5,15)),TEAL)
	_text(pos+Vector2(121,24),"%03d" % drill.health,17,TEAL,true)

func _radar() -> void:
	var pos := Vector2(84,85)
	var axis := Basis(Vector3.UP,-course.lens.yaw)
	draw_circle(pos,59,Color(INK,.53))
	for radius in [19,38,56]:
		draw_arc(pos,radius,0,TAU,60,Color(PAPER,.25),1.,true)
	draw_arc(pos,56,-PI*.7,-PI*.3,24,Color(TEAL,.8),2.,true)
	draw_colored_polygon(PackedVector2Array([pos+Vector2(0,-8),pos+Vector2(-6,6),pos+Vector2(0,3),pos+Vector2(6,6)]),PAPER)
	for target in drill.targets:
		if target.health == 0:
			continue
		var rel: Vector3 = axis * (target.body.global_position - course.motor.global_position)
		var delta := Vector2(rel.x,rel.z)
		var r := clampf(delta.length()*2.35,10.,53.)
		var bearing := delta.angle()
		var mark := pos + Vector2.from_angle(bearing)*r
		if target == drill.attacker:
			draw_arc(pos,ceilf(r/19.)*19.,bearing-.22,bearing+.22,15,CORAL,4.,true)
		draw_circle(mark,3.8 if target == drill.attacker else 2.6, RANK[target.rank-1] if target.visible else Color(PAPER,.56))

func _targets() -> void:
	var top := 72. if studio.editing else 18.
	var bounds := Rect2(12,top,size.x-24,size.y-top-145.)
	var centre := size * .5
	var occupied := Rect2(card,Vector2(WIDTH,HEIGHT)*studio.s.card_scale).grow(9.)
	var body: Vector3 = course.avatar.global_position
	var protect: bool = course.avatar.visible and not course.lens.is_position_behind(body+Vector3.UP*1.5)
	var head := Rect2()
	var wings := Rect2()
	if protect:
		var top_point := project(body+Vector3.UP*2.47)
		var feet := project(body)
		var height := top_point.distance_to(feet)
		head = Rect2(top_point-Vector2(.17,.04)*height,Vector2(.34,.85)*height)
		var spread: float = course.avatar.model._fan if course.avatar.model.has_method("frame_wings") else 0.
		var half := height * lerpf(.39,.84,spread)
		wings = Rect2(top_point + Vector2(-half,height*.205), Vector2(half*2.,height*lerpf(.64,.32,spread)))
	for target in drill.targets:
		if not target.visible or course.lens.is_position_behind(target.body.global_position):
			continue
		var world := target.body.global_position
		var above := project(world + Vector3.UP*.84)
		var dist: float = course.motor.global_position.distance_to(world)
		var focus: bool = course.on_target and project(world).distance_to(size*.5) < 60.
		var attacking := target == drill.attacker
		var color: Color = RANK[target.rank-1]
		var width := 140. if focus or attacking else 124.
		var pos := (above-Vector2(width*.5,41)).round()
		# Slide a plate a little if its edge covers another bullseye.
		for disc in _discs:
			if absf(disc.y - pos.y - 18.) < 34.:
				if absf(disc.x-pos.x) <= 26.:
					pos.x = disc.x + 26.
				elif absf(disc.x-pos.x-width) <= 26.:
					pos.x = disc.x - width - 26.
		var area := Rect2(pos, Vector2(width,37))
		if not bounds.encloses(area) or area.intersects(Rect2(centre-Vector2(24,24),Vector2(48,48))):
			continue
		if not focus and not attacking and (head.intersects(area) or wings.intersects(area)):
			continue
		if area.intersects(occupied):
			continue
		if studio.hud.until > Time.get_ticks_msec() and area.intersects(Rect2(centre.x-200,92,400,46)):
			continue
		if area.intersects(Rect2(size.x-196,20,178,97)) or (studio.s.radar and not studio.editing and pos.x<140 and pos.y<152):
			continue
		if _plates.any(func(other): return other.intersects(area.grow(5))):
			continue
		_plates.append(area)
		_pane(area, .76 if focus else .59)
		draw_line(pos+Vector2(0,1),pos+Vector2(0,36),color,2.)
		if target.health == 0:
			_text(pos+Vector2(9,23),"Reset  %.1f" % target.wait,13,PAPER)
			continue
		var symbol := pos + Vector2(13,12)
		draw_colored_polygon(PackedVector2Array([symbol-Vector2(5,0),symbol-Vector2(0,6),symbol+Vector2(5,0),symbol+Vector2(0,6)]),color)
		if target.rank > 1:
			draw_circle(symbol,2.,INK)
		_text(pos+Vector2(24,16),target.title,13,PAPER,true)
		_text(pos+Vector2(width-32,16),"%dm" % roundi(dist),11,Color(PAPER,.82))
		_bar(pos+Vector2(8,21),width-16,5,float(target.armor)/(20.*target.rank),PAPER,target.rank)
		_bar(pos+Vector2(8,28),width-16,3,target.health*.01,PAPER if target.flash > .12 else color)
		if attacking:
			_bar(pos+Vector2(0,-5),width,3,1.-drill.warning/Practice.WINDUP,CORAL)
	for hit in drill.impacts:
		if course.lens.is_position_behind(hit.point):
			continue
		var rise: float = hit.age
		var color := TEAL if hit.shield else (AMBER if hit.centre else PAPER)
		var pos := project(hit.point) + Vector2(24+rise*32,-12-rise*68)
		_text(pos,str(hit.amount),21,Color(color,1.-smoothstep(.34,.72,rise)),true)

func _reticle(centre: Vector2) -> void:
	var focus: float = course.lens.focus
	var radius := 10.-focus*4.
	var color := TEAL if course.on_target else PAPER
	for dir in [Vector2.RIGHT,Vector2.LEFT,Vector2.UP,Vector2.DOWN]:
		var a: Vector2 = centre+dir*radius
		var b: Vector2 = a + dir*6.
		draw_line(a,b,Color(INK,.72),3.6,true)
		draw_line(a,b,color,1.65,true)
		if course.hit_flash > 0:
			var diag: Vector2 = dir.rotated(PI/4)
			draw_line(centre+diag*11,centre+diag*18,Color(AMBER,course.hit_flash),2.,true)
	draw_circle(centre,2.6,INK)
	draw_circle(centre,1.6,color)
	var charging := drill.recharge > 0
	var fraction := 1.-drill.recharge/Practice.REFILL if charging else float(drill.ammo)/Practice.CAPACITY
	var angle := .78
	draw_arc(centre,22,-angle,angle,24,Color(INK,.56),3.5,true)
	draw_arc(centre,22,angle,angle-2.*angle*fraction,24,PAPER if charging else AMBER,2.2,true)

func _draw() -> void:
	if not studio or _snap:
		return
	if drill.hurt > 0.:
		draw_rect(Rect2(Vector2.ZERO,size),Color(CORAL,drill.hurt*.32))
	_plates.clear()
	_discs.clear()
	for target in drill.targets:
		if target.visible and not course.lens.is_position_behind(target.body.global_position):
			_discs.append(project(target.body.global_position))
	if studio.s.plates:
		_targets()
	_totals()
	if studio.s.radar and not studio.editing:
		_radar()
	_card()
	if studio.mode() != "Explore":
		_reticle(size*.5)
	if drill.attacker:
		var centre := size * .5
		var pct := 1.-drill.warning/Practice.WINDUP
		draw_arc(centre,36,-PI/2,TAU-PI/2,70,Color(INK,.63),5.,true)
		draw_arc(centre,36,-PI/2,TAU*pct-PI/2,70,CORAL if pct > .72 else AMBER,3.,true)
		# Put the call above the reticle, leaving the enemy plate and damage
		# number free at all aiming distances.
		var prompt := Rect2(centre+Vector2(-72,-84),Vector2(144,29))
		for disc in _discs:
			if prompt.grow(20.).has_point(disc):
				prompt.position.y = minf(prompt.position.y,disc.y-60.)
		for area in _plates:
			if area.intersects(prompt.grow(6)):
				prompt.position.y = minf(prompt.position.y,area.position.y-40.)
		_pane(prompt,.84)
		var key := "SHIFT" if studio.s.light else "CTRL"
		var text := "SPACE    Leap" if drill.wave else key+"    Dodge"
		_text(prompt.position+Vector2(17,20),text,15,AMBER,true)
