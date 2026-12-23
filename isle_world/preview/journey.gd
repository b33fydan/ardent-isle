extends Node
## First Flame walkthrough: one playable journey from the cottage door, through
## the original boss, to the village waking. Player, camera, lights, sound,
## checkpoints, cues and replay all live here in preview/. FirstFlameWorld.tscn
## stays scenery and is driven only through set_lantern_mask() and set_dawn().

enum Act { EXPLORE, SUMMIT, AWAKENING }

const World := preload("res://isle_world/FirstFlameWorld.tscn")
const Explorer := preload("res://isle_world/preview/explorer.gd")
const Stage := preload("res://isle_world/preview/stage.gd")
const Cues := preload("res://isle_world/preview/cues.gd")
const Village := preload("res://isle_world/preview/village.gd")
const Quill := preload("res://quill_state.gd")
const Hud := preload("res://isle_world/preview/hud.gd")
const Summit := preload("res://isle_world/preview/summit.gd")
const Awakening := preload("res://isle_world/preview/awakening.gd")
const Sparks := preload("res://sparks.gd")
const NIGHT := preload("res://isle_world/audio/night.wav")
const SPARK := preload("res://audio/spark.wav")
const NOTE := preload("res://audio/chord.wav")
const STEP := preload("res://audio/step.wav")
const WING := preload("res://audio/wing.wav")
const SLIDE := preload("res://audio/slide.wav")
const TUMBLE := preload("res://audio/tumble.wav")
const THRUM := preload("res://audio/downstroke.wav")
const RUSH := preload("res://audio/rush.wav")
const CRY := preload("res://audio/cry.wav")
const DAWN := preload("res://audio/dawn.wav")
const LANTERNS: Array[String] = ["Hearth", "Pear", "Plum"]
const TINTS: Array[Color] = [Color("#ffb85c"), Color("#d4f56e"), Color("#bf9bff")]
const PITCH: Array[float] = [1.0, 1.335, 1.498]
const WAKE_PITCH: Array[float] = [2.0, 1.682, 1.498, 1.26, 1.122, 1.0]
const CHECKPOINTS: Array[String] = ["Spawn", "Orchard", "Bridge", "Ascent"]
const REACH := 24.0
const ASSIST := 64.0
const SUMMIT_GATE := -177.2
const NIGHT_INK := Color("#0d0718")

var act := Act.EXPLORE
## In the Studio the desk owns the mouse, window and end of the walking route.
var studio_preview := false
## Lantern bits the player has lit: 1 Hearth, 2 Pear, 4 Plum.
var mask := 0
var checkpoint := 0
var clock := 0.0
var hint := ""
var marks: Array[Dictionary] = []
var cursor := Vector2.ZERO
var using_mouse := false
var lane_warning := false
var misses := 0
var looked_back := false
var explore: Node3D
var world: Node3D
var stage: Stage
var hero: Explorer
var cues: Cues
var village: Village
var hud: Hud
var quill: Quill
var hit_flash := 0.
var summit: Summit
var awakening: Awakening
var shot: MeshInstance3D
var shot_target := -1
var _shot_time := 0.0
var _shot_origin := Vector3.ZERO
var _shot_end := Vector3.ZERO
var _trail: Array[MeshInstance3D] = []
var _teal := Sparks.glow(Color("#50efff"), 2.35)
var _gold := Sparks.glow(Color("#ffcd42"), 3.2)
var _lanterns: Array[Vector3] = []
var _gate: CollisionShape3D
var _veil: ColorRect
var _audio: Node
var _bed: AudioStreamPlayer
var _busy := false
var _said := ""
var _said_left := 0.0
var _rest := 0.0
var _idle := 0.0
var _intro := 0.0
var _last_move := -10.0
var _nudge := 0.0
## When a boot last sounded, on the hero's clock.
var _pat_at := -1.0
## The look back's turn last frame, so it can keep to one side.
var _back := 0.0
var _leaving := false


func _ready() -> void:
	_begin()


func _begin() -> void:
	act = Act.EXPLORE
	mask = 0
	checkpoint = 0
	quill = Quill.new()
	hit_flash = 0.
	clock = 0.0
	hint = ""
	marks.clear()
	using_mouse = false
	lane_warning = false
	misses = 0
	looked_back = false
	shot = null
	shot_target = -1
	summit = null
	awakening = null
	_trail.clear()
	_busy = false
	_said_left = 0.0
	_rest = 0.0
	_idle = 0.0
	_intro = 0.0
	_last_move = -10.0
	_nudge = 0.0
	_pat_at = -1.0
	_back = 0.0
	if not studio_preview:
		Input.mouse_mode = Input.MOUSE_MODE_HIDDEN
		get_tree().auto_accept_quit = false
	# Everything that explores lives under one node, so it can leave the tree
	# whole while the boss runs.
	explore = Node3D.new()
	explore.name = "Explore"
	add_child(explore)
	world = World.instantiate()
	explore.add_child(world)
	stage = Stage.new()
	stage.name = "Stage"
	explore.add_child(stage)
	_lanterns.clear()
	for title in LANTERNS:
		_lanterns.append(_marker(title))
	hero = Explorer.new()
	hero.name = "Explorer"
	explore.add_child(hero)
	hero.village_camera.bind_lanterns(world, LANTERNS)
	hero.look = 2.7
	hero.place(_marker("Spawn"))
	hero.look = 2.7
	hero.camera.make_current()
	# The hero's own sounds: a light pat for each boot, a tick and a short
	# flutter for a leap and a pat to land on. The tick is left out when a boot
	# has only just sounded, so a running leap is not heard as a double tap.
	hero.stepped.connect(func() -> void:
		_pat_at = hero.clock
		_sound(STEP, randf_range(-18, -16), randf_range(1.12, 1.44)))
	hero.leapt.connect(func() -> void:
		if hero.clock - _pat_at > .045:
			_sound(STEP, -17, 1.6)
		_sound(WING, -17.5, 2.55))
	hero.landed.connect(func() -> void:
		_pat_at = hero.clock
		_sound(STEP, -16, 1.2))
	hero.dodged.connect(_on_dodge)
	cues = Cues.new()
	cues.name = "Cues"
	cues.hero = hero
	explore.add_child(cues)
	cues.caught.connect(_miss)
	cues.cleared.connect(_clear)
	cues.sounded.connect(_cue)
	village = Village.new()
	village.name = "LanternMarket"
	explore.add_child(village)
	# The crossing stays shut until both fruit lanterns glow. The world only
	# draws the veil; this host decides.
	var wall := StaticBody3D.new()
	wall.name = "CrossingGate"
	wall.position = Vector3(0, 4, -78.0)
	_gate = CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(10.6, 8, .6)
	_gate.shape = box
	wall.add_child(_gate)
	explore.add_child(wall)
	for i in 7:
		var star := Sparks.chip(Color("#ffcd42"), 3.2)
		star.hide()
		explore.add_child(star)
		_trail.append(star)
	_audio = Node.new()
	_audio.name = "Audio"
	add_child(_audio)
	var night: AudioStreamWAV = NIGHT.duplicate()
	night.loop_mode = AudioStreamWAV.LOOP_FORWARD
	night.loop_end = int(night.get_length() * night.mix_rate)
	_bed = AudioStreamPlayer.new()
	_bed.stream = night
	_bed.volume_db = -15.0
	_audio.add_child(_bed)
	_bed.play()
	var canvas := CanvasLayer.new()
	canvas.layer = 2
	add_child(canvas)
	hud = Hud.new()
	hud.journey = self
	canvas.add_child(hud)
	if studio_preview:
		_intro = 5.
		hero.look = 0.
		hud.field.visible = true
		wall.position.z = -65.
		box.size.x = 36.
		set_process_unhandled_input(false)
		hero.set_process_unhandled_input(false)
		return
	_sync_controls()
	var curtain := CanvasLayer.new()
	curtain.layer = 20
	add_child(curtain)
	_veil = ColorRect.new()
	_veil.color = NIGHT_INK
	_veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_veil.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	curtain.add_child(_veil)
	_fade(0.0, 1.0)
	cues.sweep_square(1.5)


func _marker(title: String) -> Vector3:
	return (world.get_node("Markers/" + title) as Node3D).global_position


func _fade(to: float, seconds: float, tint: Variant = null) -> Signal:
	if tint != null:
		_veil.color = Color(tint as Color, _veil.color.a)
	var tween := create_tween()
	tween.tween_property(_veil, "color:a", to, seconds)
	return tween.finished


func _sound(stream: AudioStream, db: float, pitch: float = 1.0) -> void:
	if _leaving:
		return
	var voice := AudioStreamPlayer.new()
	voice.stream = stream
	voice.volume_db = db
	voice.pitch_scale = pitch
	_audio.add_child(voice)
	voice.finished.connect(voice.queue_free)
	voice.play()


func _burst(at: Vector3, count: int, color: Color, radius: float) -> void:
	for i in count:
		var p := Sparks.chip(color, 2)
		p.position = at
		p.scale = Vector3(.04, .06, .18) * randf_range(.6, 1.5)
		explore.add_child(p)
		var dir := Vector3(randf_range(-1, 1), randf_range(-.72, 1), randf_range(-1, 1)).normalized()
		p.look_at(at + dir)
		var duration := randf_range(.28, .72)
		var tween := p.create_tween().set_parallel()
		tween.tween_property(p, "position", at + dir * radius * randf_range(.45, 1.4), duration).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tween.tween_property(p, "scale", Vector3.ONE * .001, duration).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		tween.chain().tween_callback(p.queue_free)


func _say(text: String, seconds: float) -> void:
	_said = text
	_said_left = seconds


func _process(delta: float) -> void:
	delta = minf(delta, .06)
	clock += delta
	_said_left = maxf(0, _said_left - delta)
	if act == Act.EXPLORE and not hero.griffin_enabled and clock - _last_move > 2.8:
		using_mouse = false
	match act:
		Act.EXPLORE:
			quill.advance_status(delta)
			hit_flash = move_toward(hit_flash, 0., 1.9 * delta)
			_explore(delta)
		Act.AWAKENING:
			marks.clear()
			hint = ""
			hud.title = 0.0
			if awakening:
				hud.card = move_toward(hud.card, 1.0 if awakening.done else 0.0, delta * 1.1)
		_:
			marks.clear()


func _explore(delta: float) -> void:
	# This frame comes before the hero's own: have it say where it is drawn now,
	# so the fill light and the look back follow this frame and not the last.
	hero.settle()
	var at := hero.global_position
	# The view opens on Red Scarf's face with the cottage behind, then comes
	# round to the square. The player has control throughout.
	if _intro < 5.0:
		_intro += delta
		if _intro < 3.2:
			hero.look = 2.7 * (1.0 - smoothstep(.25, 3.0, _intro))
	hud.title = smoothstep(.3, 1.1, _intro) * (1.0 - smoothstep(3.3, 4.6, _intro))
	var open := mask & 6 == 6 and not studio_preview
	if _gate.disabled != open:
		_gate.set_deferred("disabled", open)
	if at.z < -33.0:
		checkpoint = maxi(checkpoint, 1)
	if open and at.z < -75.0:
		checkpoint = maxi(checkpoint, 2)
	if cues.crossed() and at.z < -119.0:
		checkpoint = maxi(checkpoint, 3)
	_nudge = maxf(0, _nudge - delta)
	if not open and at.z < -76.9:
		_nudge = 2.4
	hero.route_lock = at.z < -79.5 and at.z > -116.0
	# On the climb, standing still turns the camera back to the village.
	var still := hero.pace < .2 and hero.movement().length() < .1 and not _busy and shot == null
	_idle = _idle + delta if still else 0.0
	if hero.griffin_enabled and (hero.focus or clock - _last_move < .35):
		_idle = 0.
		still = false
	_rest = _rest + delta if still and at.z < -126.0 and at.z > -170.0 else 0.0
	var want := 1.0 if _rest > 1.1 else 0.0
	hero.gaze = move_toward(hero.gaze, want, delta * (.8 if want > 0 else 2.8))
	if _intro >= 3.2:
		# The short way round to the village changes side as the view passes
		# square. While the look back fades, keep to the side it began on.
		var back := angle_difference(hero.drawn_steer, PI)
		if hero.gaze > 0.0 and absf(back - _back) > PI:
			back += TAU * signf(_back - back)
		_back = back
		hero.look = back * smoothstep(0.0, 1.0, hero.gaze)
	if hero.gaze > .5:
		looked_back = true
		hero.face_point(at + Vector3(.6, 0, 10), .2)
	stage.shade = cues.shade
	stage.set_vista(hero.gaze * .85)
	stage.set_climb(clampf(-at.z / 180.0, 0, 1))
	stage.follow(hero.drawn_at, hero.drawn_steer + hero.look)
	village.update(delta, hero, mask, cues.shade)
	world.set_gust(maxf(cues.gust, village.moth.gust))
	hero.gust = cues.gust
	lane_warning = cues.in_lane()
	hero.peek = Vector2.ZERO
	if using_mouse:
		var frame := get_viewport().get_visible_rect().size
		var u := cursor.x / frame.x * 2.0 - 1.0
		var v := cursor.y / frame.y * 2.0 - 1.0
		hero.peek = Vector2(signf(u) * smoothstep(.45, 1.0, absf(u)), signf(v) * smoothstep(.5, 1.0, absf(v)))
	_frame_lanterns(at)
	_fly_shot(delta)
	hint = _hint()
	if at.z < SUMMIT_GATE and not _busy:
		_enter_summit()


func _hint() -> String:
	if _said_left > 0:
		return _said
	var z := hero.global_position.z
	if cues.wave == Cues.Wave.ROLLING and not cues.wave_cleared:
		return "Space    Leap over the wave"
	if cues.passing in [Cues.Pass.LOCK, Cues.Pass.SWEEP]:
		return "Sidestep the dive" if lane_warning else "Stay clear"
	if _nudge > 0:
		return "Both fruit lanterns must glow"
	if hero.gaze > .5:
		return ""
	if _idle > 12.0 and z < -70.0:
		return "R    Back to the last checkpoint"
	if mask & 1 == 0 and z > -30.0:
		if _intro < 2.4:
			return ""
		return "Light the Hearth    /    Click or F" if hero.griffin_enabled else "Click the cold lantern    or press F"
	var fruit := mask & 6
	if fruit == 0:
		return "WASD    Follow the embers" if z > -30.0 else "Wake the two fruit lanterns"
	if fruit != 6:
		return "One more fruit lantern sleeps"
	if z > -79.0:
		return "The crossing is open"
	if z < -126.0 and z > -168.0 and not looked_back:
		return "Stand still to look back"
	return ""


## Clear the player's silhouette at the fork. Lift the Griffin's boom
## just enough to see the lanterns, leaving the chosen shoulder alone.
func _frame_lanterns(at: Vector3) -> void:
	var frame := Basis(Vector3.UP, hero.steer)
	var ahead: Array[Vector3] = []
	for i in 3:
		if mask & (1 << i):
			continue
		var local := (_lanterns[i] - at) * frame
		if local.z < -1.5 and local.length() < 32.0:
			ahead.append(local)
	if hero.griffin_enabled:
		var gap := .3 if ahead.is_empty() else _clearance(ahead, hero.view.side)
		hero.lantern_lift = .42 * (1. - smoothstep(-.055, 0., gap))
		return
	if ahead.is_empty():
		hero.shoulder = 1.
		return
	# Change sides only for a clearly better view.
	var best := hero.shoulder
	var most := _clearance(ahead, best) + .02
	for side: float in [1.0, 0.0, -1.0]:
		var gap := _clearance(ahead, side)
		if gap > most:
			most = gap
			best = side
	hero.shoulder = best


## How clear of the hero's shape the cold lanterns ahead are, in radians as the
## camera on that side sees them: the least gap, below zero when a lantern is
## behind the body or the scarf. One seen over the head, or over the scarf that
## streams out to the left, is clear whichever side the camera stands.
func _clearance(ahead: Array[Vector3], side: float) -> float:
	var seat := Explorer.SEAT
	if hero.griffin_enabled:
		seat = Vector3(hero.setup.offset, hero.setup.height, hero.setup.distance)
	var size := Explorer.SIZE
	var body := atan2(-seat.x * side, seat.z)
	var horn := atan2((2.25 if hero.griffin_enabled else Explorer.HORN_REACH) * size, seat.z)
	var neck := atan2((1.2 if hero.griffin_enabled else Explorer.NECK_REACH) * size, seat.z)
	var silk := atan2(Explorer.SILK_REACH * size, seat.z)
	# The mark drawn round a lantern needs room of its own above the shape.
	var head_top := atan2(Explorer.COMB * size - seat.y, seat.z) + .03
	var silk_top := atan2(Explorer.SILK_TOP * size - seat.y, seat.z) + .03
	var least := .3
	for local in ahead:
		var across := atan2(local.x - seat.x * side, seat.z - local.z) - body
		var up := atan2(local.y - seat.y, seat.z - local.z)
		var by_body := maxf(maxf(-neck - across, across - horn), up - head_top)
		var by_scarf := maxf(maxf(-silk - across, across + neck), up - silk_top)
		least = minf(least, minf(by_body, by_scarf))
	return least


func _reticles() -> void:
	marks.clear()
	var eye := hero.camera
	var frame := get_viewport().get_visible_rect()
	for i in 3:
		if mask & (1 << i):
			continue
		var at := _lanterns[i]
		if eye.is_position_behind(at) or hero.global_position.distance_to(at) > REACH:
			continue
		var on := eye.unproject_position(at)
		if frame.has_point(on):
			var near := (using_mouse or hero.mouse_look) and on.distance_to(aim_point()) <= ASSIST
			marks.append({"at": on, "index": i, "near": near})


func aim_point() -> Vector2:
	return get_viewport().get_visible_rect().size * .5 if hero.mouse_look or not using_mouse else cursor


func _sync_controls() -> void:
	using_mouse = false
	hero.view.look = Vector2.ZERO
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if hero.mouse_look else Input.MOUSE_MODE_HIDDEN
	hud.field.visible = hero.griffin_enabled


func _unhandled_input(event: InputEvent) -> void:
	if act == Act.SUMMIT:
		return
	if event is InputEventMouseMotion and act == Act.EXPLORE:
		_last_move = clock
		if hero.mouse_look:
			if event.screen_relative.length_squared() > 1.:
				hero.village_camera.listening = false
			hero.orbit(event.screen_relative)
		else:
			cursor = event.position
			using_mouse = true
	elif event is InputEventMouseButton:
		if act != Act.EXPLORE:
			return
		if event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			if not hero.mouse_look:
				cursor = event.position
				using_mouse = true
			_launch(aim_point(), false)
		elif event.button_index == MOUSE_BUTTON_RIGHT:
			hero.focus = event.pressed
	elif event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_E:
				if act == Act.EXPLORE and not _busy and not hero.focus:
					village.talk(hero)
			KEY_C:
				if act == Act.EXPLORE and hero.griffin_enabled and hero.drawn_at.z > -72.:
					hero.village_camera.listening = false
					hero.village_camera.enabled = not hero.village_camera.enabled
					_say("Cinematic camera" if hero.village_camera.enabled else "Shoulder camera", 1.5)
			KEY_TAB:
				if act == Act.EXPLORE and hero.griffin_enabled:
					hero.view.lock_mouse = not hero.view.lock_mouse
					_sync_controls()
			KEY_Q:
				if act == Act.EXPLORE and hero.griffin_enabled:
					hero.view.swap()
			KEY_X:
				if act == Act.EXPLORE and hero.griffin_enabled and not _busy:
					quill.refill()
			KEY_F:
				if act == Act.EXPLORE:
					_launch(Vector2.ZERO, true)
			KEY_R:
				if act == Act.EXPLORE:
					restart_from_checkpoint()
				else:
					replay()
			KEY_J:
				if act == Act.EXPLORE:
					hero.set_griffin(not hero.griffin_enabled)
					_sync_controls()
					get_tree().set_meta("first_flame_griffin", hero.griffin_enabled)
			KEY_H:
				hud.visible = not hud.visible
			KEY_ESCAPE:
				_leave()


## The host decides when a cast hits: a click within reach of an unlit
## lantern, or F for the nearest one ahead.
func _launch(point: Vector2, assisted: bool) -> void:
	if shot or _busy or hero.frozen or hero.hurt > 0:
		return
	if hero.griffin_enabled and not quill.fire():
		return
	var eye := hero.camera
	var frame := get_viewport().get_visible_rect().grow(160)
	var pick := -1
	var best := INF
	for i in 3:
		if mask & (1 << i):
			continue
		var at := _lanterns[i]
		var far := hero.global_position.distance_to(at)
		if far > REACH or eye.is_position_behind(at):
			continue
		var on := eye.unproject_position(at)
		var score := far if assisted else point.distance_to(on)
		if (assisted and not frame.has_point(on)) or (not assisted and score > ASSIST):
			continue
		if score < best:
			best = score
			pick = i
	shot_target = pick
	_shot_origin = hero.cast_origin()
	if pick >= 0:
		_shot_end = _lanterns[pick]
	elif assisted:
		_shot_end = _shot_origin - eye.global_basis.z * 9.0 + Vector3.UP * .6
	else:
		_shot_end = eye.project_position(point, 12.0)
	hero.face_point(_shot_end)
	var ink := Color("#99ffff") if hero.griffin_enabled else Color("#fff1a4")
	for star in _trail:
		star.material_override = _teal if hero.griffin_enabled else _gold
	shot = Sparks.chip(ink, 5.6)
	shot.position = _shot_origin
	shot.scale = Vector3(.135, .135, .38)
	explore.add_child(shot)
	_shot_time = 0.0
	_idle = 0.0
	hero.cast = 1.0
	hero.shake = .031
	_sound(SPARK, -6)
	_burst(_shot_origin, 10, ink if hero.griffin_enabled else Color("#ffc258"), .4)


func _fly_shot(delta: float) -> void:
	if shot == null:
		return
	_shot_time = minf(1.0, _shot_time + delta * 2.8)
	var previous := shot.position
	shot.position = _shot_origin.lerp(_shot_end, _shot_time) + Vector3.UP * .38 * sin(PI * _shot_time)
	for i in _trail.size():
		var star := _trail[i]
		var t := _shot_time - (i + 1) * .026
		star.visible = t > 0 and _shot_time < 1.0
		star.position = _shot_origin.lerp(_shot_end, t) + Vector3.UP * .38 * sin(PI * t)
		star.rotation.z = 4 * t + i * .38
		star.scale = Vector3.ONE * (.116 - i * .012)
	if previous.distance_to(shot.position) > .001:
		shot.look_at(previous)
	if _shot_time >= 1.0:
		if shot_target >= 0:
			_kindle(shot_target)
		else:
			_burst(shot.position, 9, Color("#ffba42"), .62)
		_clear_shot()


func _clear_shot() -> void:
	if shot:
		shot.queue_free()
		shot = null
	for star in _trail:
		star.hide()


func _kindle(index: int) -> void:
	hit_flash = 1.
	var both_before := mask & 6 == 6
	mask |= 1 << index
	world.set_lantern_mask(mask)
	hero.shake = .06
	_burst(_lanterns[index], 34, TINTS[index], 2.3)
	_sound(NOTE, -4, PITCH[index])
	if mask & 6 == 6 and not both_before:
		# Both fruit lanterns answer together and the crossing opens.
		_say("The crossing is open", 3.0)
		get_tree().create_timer(.42).timeout.connect(func() -> void:
			if act == Act.EXPLORE:
				_sound(NOTE, -6, PITCH[1])
				_sound(NOTE, -6, PITCH[2])
				_sound(WING, -13, .7))


func _on_dodge() -> void:
	_sound(SLIDE, -7.5, 1.1)
	_burst(hero.global_position + Vector3.UP * .16, 12, Color("#ffc163"), .68)


func _cue(what: String) -> void:
	match what:
		"wing":
			_sound(WING, -6, .55)
			_sound(THRUM, -9, .8)
		"wave":
			_sound(THRUM, -7)
		"cry":
			_sound(CRY, -8)
		"rush":
			_sound(RUSH, -5)


func _clear(_what: String) -> void:
	_say("Clear!", 1.4)
	_sound(NOTE, -7, 1.52)
	hero.shake = .056


## Caught by the wave or the pass: a tumble, then straight back to the start
## of the crossing with every lantern still lit.
func _miss(_what: String) -> void:
	if _busy:
		return
	_busy = true
	misses += 1
	if hero.griffin_enabled:
		quill.take_hit()
	hero.knock(Vector3(-signf(hero.global_position.x) * 1.4, 3.35, 9.5))
	# No key counts until the hero is put back.
	hero.frozen = true
	_burst(hero.global_position + Vector3.UP, 36, Color("#ff5d19"), 2.1)
	_sound(TUMBLE, -3)
	_say("Caught!    Back to the crossing", 2.4)
	await get_tree().create_timer(.4).timeout
	await _fade(1.0, .16, NIGHT_INK)
	_respawn(2)
	await _fade(0.0, .3)
	_busy = false


func _respawn(index: int) -> void:
	_clear_shot()
	if quill.health <= 0:
		quill.armor = 100
		quill.health = 100
	hero.frozen = false
	hero.place(_marker(CHECKPOINTS[index]))
	_intro = maxf(_intro, 3.2)
	if index >= 3:
		cues.finish()
	else:
		cues.rearm()


func restart_from_checkpoint() -> void:
	if _busy or act != Act.EXPLORE:
		return
	_busy = true
	await _fade(1.0, .14, NIGHT_INK)
	_respawn(checkpoint)
	_idle = 0.0
	await _fade(0.0, .26)
	_busy = false


## Hand over to the real boss. The exploration scene leaves the tree whole
## first: no second camera, input, light rig or sound runs beside the fight.
func _enter_summit() -> void:
	if act != Act.EXPLORE or _busy:
		return
	_busy = true
	hero.frozen = true
	await _fade(1.0, .28, NIGHT_INK)
	act = Act.SUMMIT
	_clear_shot()
	for voice in _audio.get_children():
		if voice != _bed:
			voice.queue_free()
	_bed.stream_paused = true
	village.silence()
	summit = Summit.new()
	summit.approach_quill = quill
	summit.view = hero.view
	summit.show_hud = hud.visible
	hud.hide()
	remove_child(explore)
	summit.name = "Summit"
	summit.won.connect(_enter_awakening)
	add_child(summit)
	await _fade(0.0, .45)
	_busy = false


## The bow is done: free the boss and bring the world back at Vista.
func _enter_awakening() -> void:
	_busy = true
	await _fade(1.0, .55, Color("#ffe9b8"))
	summit.remember_choices()
	remove_child(summit)
	summit.queue_free()
	summit = null
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN
	act = Act.AWAKENING
	add_child(explore)
	move_child(explore, 0)
	cues.finish()
	village.homecoming(world.home_window_position())
	hero.set_griffin(get_tree().get_meta("first_flame_griffin", hero.griffin_enabled))
	# The player stands under the last arch, looking down at the dark village.
	hero.stage_at(Vector3(-1.7, 10.32, -171.6), .22)
	awakening = Awakening.new()
	awakening.name = "Awakening"
	awakening.reached.connect(_on_wake)
	explore.add_child(awakening)
	awakening.begin(world, stage)
	hud.field.hide()
	hud.card = 0.0
	hud.card_title = "Home is warm again"
	hud.card_line = "R    Play again"
	hud.show()
	_bed.volume_db = -19.0
	_bed.stream_paused = false
	await _fade(0.0, 1.0)
	_busy = false


func _on_wake(tier: int) -> void:
	_sound(NOTE, -9 if tier < 5 else -5, WAKE_PITCH[tier])
	if tier == 5:
		_sound(NOTE, -9, 1.498)
		_sound(DAWN, -8)


## Start the whole journey again from the cottage door with nothing carried over.
func replay() -> void:
	if _busy or act != Act.AWAKENING:
		return
	_busy = true
	await _fade(1.0, .35, NIGHT_INK)
	for child in get_children():
		remove_child(child)
		child.queue_free()
	_begin()


## Stop every voice before quitting, as the boss does, so the mixer lets go.
func _leave() -> void:
	if _leaving:
		return
	_leaving = true
	set_process(false)
	set_process_unhandled_input(false)
	# No new footsteps or hazard cues once the mixer starts shutting down.
	explore.process_mode = Node.PROCESS_MODE_DISABLED
	village.silence()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	for voice in _audio.get_children():
		(voice as AudioStreamPlayer).stop()
	await get_tree().create_timer(.1).timeout
	get_tree().quit()


func _notification(what: int) -> void:
	# During the fight the boss answers the close button itself.
	if what == NOTIFICATION_WM_CLOSE_REQUEST and not studio_preview and is_inside_tree() and act != Act.SUMMIT:
		_leave()


func _exit_tree() -> void:
	# During the boss the exploration scene is detached; do not leave it behind.
	if is_instance_valid(explore) and not explore.is_inside_tree():
		explore.free()
