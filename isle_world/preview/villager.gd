extends Node3D
## One errand per villager, with stops for work, watchfulness and conversation.
## Feet are phased by distance, so a carrier can slow down to greet the Griffin.
var title: String
var lines: Array
var route: PackedVector3Array
var stop := 0
var wait := 0.
var greeting := 0.
var speed := 0.
var _time := 0.
var _stride := 0.
var _turn := 0.
var _near := false
var _work := false
var _coat: Node3D
var _head: Node3D
var _arm: Node3D
var _carry: Node3D
var _left: Node3D
var _right: Node3D
var _voice := AudioStreamPlayer3D.new()
var _tap: AudioStreamPlayer3D


func setup(model: PackedScene, path: PackedVector3Array, heading: float,
		height: float, identity: String, phrases: Array, offset: float) -> void:
	title = identity
	name = title
	lines = phrases
	_time = offset
	route = path
	stop = 1 % path.size()
	position = path[0]
	rotation.y = heading
	_turn = heading
	scale = Vector3.ONE * height
	_work = path.size() == 1
	var puppet := model.instantiate()
	add_child(puppet)
	_coat = puppet.get_node("Root/Coat")
	_head = _coat.get_node("Face")
	_arm = _coat.get_node("SleeveL")
	_carry = _coat.get_node("SleeveR")
	_left = puppet.get_node("Root/FootL")
	_right = puppet.get_node("Root/FootR")
	_voice.stream = preload("res://isle_world/audio/hello.wav")
	_voice.volume_db = -16.
	_voice.pitch_scale = clampf(1. / height, .87, 1.36) + .04 * sin(offset)
	_voice.max_distance = 19.
	_voice.unit_size = 6.
	_voice.position.y = 1.22
	add_child(_voice)
	if not _work:
		_tap = AudioStreamPlayer3D.new()
		_tap.stream = preload("res://isle_world/audio/paper_tap.wav")
		_tap.volume_db = -25.
		_tap.unit_size = 4.
		_tap.max_distance = 13.
		_tap.pitch_scale = _voice.pitch_scale
		add_child(_tap)
	var lamp := _carry.get_node_or_null("Flame")
	if lamp:
		var light := OmniLight3D.new()
		light.light_color = Color("#ff9d38")
		light.omni_range = 2.35
		light.light_energy = 1.45
		light.omni_attenuation = 1.35
		lamp.add_child(light)


func greet() -> void:
	greeting = 1.6
	_voice.play()


func update(dt: float, player: Vector3, shadow: float, talking: bool) -> void:
	_time += dt
	wait = maxf(0., wait - dt)
	greeting = maxf(0., greeting - dt)
	var delta := player - position
	delta.y = 0.
	var distance := delta.length()
	if not _near and distance < 3.45:
		_near = true
		if not talking:
			greet()
	elif distance > 5.:
		_near = false
	var attention := talking or greeting > 0.
	var ahead := route[stop] - position
	if not _work and ahead.length_squared() < .01:
		stop = (stop + 1) % route.size()
		wait = 1.7 + .55 * cos(_time)
	var target := rotation.y
	if attention:
		target = atan2(delta.x, delta.z)
	elif _work:
		target = _turn
	elif wait < .45:
		target = atan2(ahead.x, ahead.z)
	var active := not _work and wait <= 0 and not attention and shadow < .2
	rotation.y = rotate_toward(rotation.y, target, dt * 4.8)
	var pace := 1.28 * scale.x if active and absf(angle_difference(rotation.y, target)) < .55 else 0.
	speed = move_toward(speed, pace, 5. * dt)
	var old := position
	position = position.move_toward(route[stop], speed * dt)
	# A pedestrian yields to the player, including when the player stops mid-route.
	if not _work and distance < 1.15:
		var away := -delta.normalized() if distance > .001 else Vector3.RIGHT
		position += away * minf(1.15 - distance, dt * 3.9)
		position.x = clampf(position.x, -7.8, 7.8)
	var beat := floori(_stride / PI)
	_stride += old.distance_to(position) * TAU / (.88 * scale.x)
	if not _work and distance < 9. and beat != floori(_stride / PI):
		_tap.play()
	var walk := minf(1., old.distance_to(position) / maxf(.001, dt))
	var step := sin(_stride) * walk
	var breath := sin(_time * 3.1)
	var bend := .5 + .5 * sin(_time * 2.41) if _work or wait > .3 else 0.
	if attention:
		bend = 0.
	var wave := smoothstep(0., .28, greeting) * (1. - smoothstep(1.33, 1.6, greeting))
	_left.rotation.x = step * .58
	_right.rotation.x = -_left.rotation.x
	_left.position.y = .34 + maxf(0.,cos(_stride)) * walk * .113
	_right.position.y = .34 + maxf(0.,-cos(_stride)) * walk * .113
	_coat.position.y = .48 + .03 * absf(step) + .014 * breath - .08 * shadow
	_coat.rotation = Vector3(.12 * walk + bend*.22 + .13 * shadow, step*.1, .06 * step + .034 * breath)
	_arm.rotation = Vector3(-step*.4 - .74*bend, 0., .12 + wave * (1.95 + .32*sin(_time*16.)))
	_carry.rotation.x = .19 * step - .65*bend
	var look := clampf(angle_difference(rotation.y, atan2(delta.x, delta.z)), -.86, .86)
	_head.rotation.y = lerp_angle(_head.rotation.y, look if distance < 5. else .26 * sin(_time * 1.6), 1. - exp(-dt*7.))
	_head.rotation.x = .1*breath + .17*bend - .68*shadow - .11*wave
	_head.rotation.z = .095 * sin(_time*1.42) + .26 * wave
