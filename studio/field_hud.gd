extends "res://floating_hud.gd"

const Practice := preload("res://studio/practice.gd")
const RANK := [CORAL, Color("#d8a8ff"), AMBER]
var studio
var course
var drill: Practice
var _plates: Array[Rect2] = []
var _discs: Array[Vector2] = []

func setup(host) -> void:
	studio = host
	course = host.course
	drill = course.practice
	setup_display(drill, course.lens)

func _process(dt: float) -> void:
	if not is_visible_in_tree() or not course.avatar.model or size.x < 1:
		_snap = true
		return
	var active: bool = studio.editing or studio._aim or course.motor.state != "Idle" or course._cast > 0 or drill.pressure or not drill.impacts.is_empty()
	track_card(dt, studio.s, course.avatar.global_position + Vector3.UP * 1.35,
			course.lens.focus, course.motor.lean, active, studio.editing and studio.desk.tab == "HUD")

func _radar() -> void:
	var pos := Vector2(84,85)
	var axis := Basis(Vector3.UP,-course.lens.yaw)
	draw_rings(pos)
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
	draw_totals(studio.editing)
	if studio.s.radar and not studio.editing:
		_radar()
	draw_card(studio.s, course.motor.can_jump, course.motor.ready_in, course.motor.dodge_wait)
	if studio.mode() != "Explore":
		draw_reticle(size*.5, course.lens.focus, course.on_target, course.hit_flash)
	if drill.attacker:
		var centre := size * .5
		var pct := 1.-drill.warning/Practice.WINDUP
		draw_warning(centre, pct)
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
