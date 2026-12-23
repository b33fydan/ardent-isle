extends "res://floating_hud.gd"
## Only the journey's targets and hazards live here. The Quill, card,
## reticle and timing ring are the same ones the player uses on the ridge.
const Explorer := preload("res://isle_world/preview/explorer.gd")
const Cues := preload("res://isle_world/preview/cues.gd")
const RADAR := Vector2(84,85)
var game
var hero: Explorer
var cues: Cues
var summit: Vector3
var bridge: Vector3
var quiet := false
var desk_open := false
var preview_card := false

func setup(host) -> void:
	game = host
	hero = game.hero
	cues = game.cues
	summit = game._marker("Summit")
	bridge = game._marker("Bridge")
	setup_display(game.quill, hero.camera)

func _process(dt: float) -> void:
	if not is_visible_in_tree() or game.act != 0:
		_snap = true
		return
	var active: bool = preview_card or hero.pace > .1 or hero.lift > 0 or hero.aim_zoom > 0 or hero.cast > 0 \
			or cues.busy() or game.clock - game._last_move < .18
	track_card(dt, hero.setup, hero.drawn_at + Vector3.UP * 1.35 * Explorer.SIZE,
			hero.aim_zoom, hero.view.bank, active, preview_card)
	# Let the market fill the frame. The Quill card returns for every action.
	quiet = not preview_card and hero.mouse_look and hero.village_camera.enabled and hero.drawn_at.z > -68. \
			and not hero.focus and hero.aim_zoom < .05 and hero.cast <= 0. \
			and game.quill.recharge <= 0. and not game.shot
	var alpha := 0. if quiet else 1. - smoothstep(.1, .65, hero.gaze)
	modulate.a = move_toward(modulate.a, alpha, 6. * dt)

func _blip(at: Vector3, color: Color, threat := false) -> void:
	var local := Basis(Vector3.UP, -camera.rotation.y) * (at - hero.drawn_at)
	var flat := Vector2(local.x, local.z)
	var angle := flat.angle()
	var point := RADAR + Vector2.from_angle(angle) * clampf(flat.length()*2.2, 10., 53.)
	if threat:
		draw_arc(RADAR, 56., angle-.25, angle+.25, 16, CORAL, 4., true)
	draw_circle(point, 5., INK)
	draw_circle(point, 3.7, color)

func _radar() -> void:
	draw_rings(RADAR)
	if cues.passing in [Cues.Pass.LOCK, Cues.Pass.SWEEP]:
		_blip(Vector3(cues.lane_x,0,cues.pass_z), CORAL, true)
	elif cues.wave == Cues.Wave.ROLLING and not cues.wave_cleared:
		_blip(Vector3(hero.global_position.x,0,cues.wave_z), CORAL, true)
	elif game.mask & 6 == 6:
		_blip(bridge if hero.drawn_at.z > bridge.z + 2. else summit, AMBER)
	else:
		for i in 3:
			if (game.mask & (1 << i)) == 0 and (i > 0 or hero.drawn_at.z > -30.):
				_blip(game._lanterns[i], game.TINTS[i])

func _plate(mark: Dictionary, occupied: Array[Rect2]) -> void:
	var index: int = mark.index
	var color: Color = game.TINTS[index]
	var dist := hero.global_position.distance_to(game._lanterns[index])
	var pos: Vector2 = (mark.at - Vector2(64, 72)).round()
	# Keep a target label above the reticle, even when both rings touch.
	var sight: Rect2 = occupied[0]
	if sight.grow(6.).intersects(Rect2(pos,Vector2(128,30))):
		pos.y = sight.position.y - 36.
	var area := Rect2(pos,Vector2(128,30))
	if not Rect2(14,76,size.x-28,size.y-138).encloses(area):
		return
	for other in occupied:
		if other.intersects(area):
			return
	occupied.append(area.grow(5.))
	_pane(area,.72 if mark.near else .59)
	draw_line(pos+Vector2(0,1),pos+Vector2(0,29),color,2.)
	_text(pos+Vector2(10,20),game.LANTERNS[index].to_upper(),13,color,true)
	_text(pos+Vector2(90,20),"%dm" % roundi(dist),12,PAPER)

func _warning() -> void:
	if game._busy:
		return
	if cues.wave == Cues.Wave.ROLLING and not cues.wave_cleared:
		var gap := maxf(.01, hero.global_position.z - Cues.WAVE_START)
		var above := hero.lift >= Cues.LEAP_CLEAR
		draw_cue("Airborne" if above else "SPACE    Leap", (cues.wave_z - Cues.WAVE_START)/gap, above)
	elif cues.passing in [Cues.Pass.LOCK,Cues.Pass.SWEEP]:
		var elapsed := cues.pass_time + (Cues.WARN if cues.passing == Cues.Pass.SWEEP else 0.)
		var clear := not cues.in_lane()
		draw_cue("Stay clear" if clear else "SHIFT    Dodge", elapsed/(Cues.WARN+Cues.CONTACT), clear)

func _draw() -> void:
	if not game or _snap or game.act != 0:
		return
	if status.hurt > 0:
		draw_rect(Rect2(Vector2.ZERO,size),Color(CORAL,status.hurt*.32))
	var point: Vector2 = game.aim_point()
	var on_target := false
	var occupied: Array[Rect2] = [Rect2(point-Vector2(26,26), Vector2(52,52)),
		Rect2(card, Vector2(WIDTH,HEIGHT)*hero.setup.card_scale).grow(8.), Rect2(16,16,135,135)]
	if game.hud.title > 0:
		occupied.append(Rect2(size.x*.5-130, size.y*.17-36, 260, 50))
	for mark in game.marks:
		occupied.append(Rect2(mark.at-Vector2(26,26),Vector2(52,52)))
		on_target = on_target or mark.near
	if hero.setup.plates:
		for mark in game.marks:
			_plate(mark, occupied)
	if hero.setup.radar and not desk_open:
		_radar()
	draw_totals()
	draw_card(hero.setup, hero.is_on_floor() and hero.dodge <= 0 and hero.hurt <= 0 and not hero.frozen,
			hero.cooldown, hero.motion.rest)
	draw_reticle(point, hero.aim_zoom, on_target, game.hit_flash)
	_warning()
	if game.studio_preview:
		return
	var mode := "Cursor" if hero.mouse_look else "Mouse look"
	var move := "Move" if hero.mouse_look else "Steer"
	_text(Vector2(30,size.y-25), "WASD   %s     Click   Cast     RMB   Aim     F   Assist     Space   Leap     Shift   Dodge     Q   Shoulder     X   Refill     Tab   %s     H   HUD     R   Checkpoint" % [move,mode],16)
