extends "res://floating_hud.gd"
## Read the ridge's real attacks, mark progress and movement availability.
const Flight := preload("res://flight.gd")
var game

func setup(host) -> void:
	game = host
	setup_display(game.quill, game.camera)

func _process(dt: float) -> void:
	if not is_visible_in_tree() or game.lit >= 3:
		if not _snap:
			_snap = true
			queue_redraw()
		return
	var active: bool = game.speed.length() > .1 or game.hero.position.y > 0 or game.aim_zoom > 0 or game.cast > 0 \
			or game.surge > 0 or game.flight.phase != Flight.Phase.HOVER or game.clock - game.last_move < .18
	track_card(dt, game.setup, game.griffin.global_position + Vector3.UP * 1.35,
			game.aim_zoom, game.shoulder_view.bank, active)

func aim_point() -> Vector2:
	return size * .5 if game.shoulder_view.lock_mouse or not game.using_mouse else game.cursor

func on_mark() -> bool:
	return game.charm.visible and aim_point().distance_to(project(game.charm.global_position)) < game.ASSIST

func _radar() -> void:
	var origin := Vector2(84,85)
	draw_rings(origin)
	var local: Vector3 = Basis(Vector3.UP,-camera.rotation.y) * (game.bird.position - game.hero.position)
	var planar := Vector2(local.x,local.z)
	var bearing := planar.angle()
	var radius := clampf(planar.length() * 3., 10., 53.)
	var inbound: bool = game.flight.notice > 0 and not game.flight.checked
	if inbound:
		draw_arc(origin,56,bearing-.25,bearing+.25,16,CORAL,4.,true)
	draw_circle(origin + Vector2.from_angle(bearing)*radius,4.,CORAL if inbound else AMBER)

func _plate() -> void:
	var point: Vector3 = game.bird.to_global(Vector3(0,4.12,1.))
	if camera.is_position_behind(point) or game.flight.near_pass > .1:
		return
	var pos := (project(point) - Vector2(73,39)).round()
	if pos.y < -58.:
		return
	pos.y = maxf(15., pos.y)
	var area := Rect2(pos, Vector2(146,36))
	if not Rect2(12,12,size.x-24,size.y-128).encloses(area):
		return
	if area.intersects(Rect2(0,0,510,74)) or area.intersects(Rect2(size.x-200,0,200,70)):
		return
	if area.intersects(Rect2(card,Vector2(WIDTH,HEIGHT)*game.setup.card_scale).grow(9.)):
		return
	if area.intersects(Rect2(size*.5 - Vector2(80,95), Vector2(160,150))):
		return
	if game.charm.visible and area.grow(26).has_point(project(game.charm.global_position)):
		return
	var dist: float = game.bird.position.distance_to(game.hero.position)
	_pane(area,.67)
	draw_line(pos+Vector2(0,1),pos+Vector2(0,35),AMBER,2.)
	_text(pos+Vector2(10,17),"PHOENIX",13,PAPER,true)
	_text(pos+Vector2(107,17),"%dm" % roundi(dist),12,PAPER)
	_bar(pos+Vector2(10,23),126,6,game.lit/3.,AMBER,3)

func _warning() -> void:
	var flight: Flight = game.flight
	var pct: float
	var clear := false
	var cue: String
	if game.surge > 0 and not game.wave_crossed:
		pct = game.surge / game.wave_arrival()
		clear = game.hero.position.y >= game.WAVE_CLEARANCE
		cue = "Airborne" if clear else "SPACE    Leap"
	elif flight.phase in [Flight.Phase.LOCK,Flight.Phase.SWEEP] and not flight.checked:
		pct = (flight.time + (Flight.WARN if flight.phase == Flight.Phase.SWEEP else 0.)) / (Flight.WARN + Flight.CONTACT)
		clear = absf(game.hero.position.x - flight.lane.x) >= Flight.WIDTH
		cue = "Stay clear" if clear else "SHIFT    Dodge"
	else:
		return
	draw_warning(size*.5, clampf(pct,0.,1.), clear)
	# The phoenix dives through the space above the sight.
	var prompt := Rect2(size*.5 + Vector2(-72,48),Vector2(144,29))
	_pane(prompt,.84)
	_text(prompt.position+Vector2(17,20),cue,15,TEAL if clear else AMBER,true)

func _draw() -> void:
	if not game or _snap or game.lit >= 3:
		return
	if status.hurt > 0:
		draw_rect(Rect2(Vector2.ZERO,size),Color(CORAL,status.hurt*.32))
	if game.setup.plates:
		_plate()
	if game.setup.radar:
		_radar()
	draw_totals()
	var grounded: bool = game.hero.position.y == 0 and game.dodge <= 0 and game.hurt <= 0
	draw_card(game.setup, grounded, game.cooldown, game.motion.rest if game.light_movement else .68)
	draw_reticle(aim_point(), game.aim_zoom, on_mark(), game.flash)
	_warning()
