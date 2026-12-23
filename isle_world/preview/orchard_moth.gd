extends Node3D
## A quiet, optional encounter. Light Pear, then stand upwind through a gust.
## The spark and its owner turn up again at the round window on the return.
const Sparks := preload("res://sparks.gd")
const ORIGIN := Vector3(-2.84, 1.68, -44.21)
const SHELTER := Vector3(-4.86, 0., -43.64)
var helped := false
var gust := 0.
var hint := ""
var _clock := 0.
var _flight := 0.
var _held := 0.
var _leaving := Vector3.ZERO
var _body := preload("res://isle_world/art/fold_moth.glb").instantiate() as Node3D
var _spark := Sparks.chip(Color("#ffaf33"), 4.)
var _glow := OmniLight3D.new()
var _wind := AudioStreamPlayer3D.new()
var _leaves: Array[MeshInstance3D] = []


func _ready() -> void:
	hide()
	add_child(_body)
	_body.add_child(_spark)
	_spark.position.y = -.24
	_spark.scale = Vector3(.09,.14,.09)
	_body.add_child(_glow)
	_glow.light_color = Color("#ffab44")
	_glow.omni_range = 2.7
	_wind.position = ORIGIN
	_wind.stream = preload("res://isle_world/audio/rustle.wav")
	_wind.max_distance = 17.
	_wind.unit_size = 5.
	_wind.volume_db = -10.
	add_child(_wind)
	for i in 13:
		var leaf := Sparks.chip(Color("#ffb64c") if i%2 else Color("#ffeca3"), .55)
		add_child(leaf)
		_leaves.append(leaf)


func _flutter(time: float) -> void:
	var flap := sin(time * 28.) * .89
	_body.get_node("Root/FoldL").rotation.y = flap
	_body.get_node("Root/FoldR").rotation.y = -flap
	_spark.rotation.z = time * 4.


func update(dt: float, hero, mask: int) -> void:
	hint = ""
	var at: Vector3 = hero.drawn_at
	var active: bool = (mask & 2) and hero.griffin_enabled and at.distance_to(ORIGIN) < 23.
	visible = (active and not helped) or (helped and _flight < 4.)
	var guard: bool = visible and not helped and hero.is_on_floor() and not hero.focus \
			and hero.pace < .2 and hero.cast <= 0. and at.distance_to(SHELTER) < 1.7
	hero.shelter = move_toward(hero.shelter, float(guard), dt*2.8)
	if not visible:
		gust = 0.
		if _wind.playing:
			_wind.stop()
		return
	_clock += dt
	_flutter(_clock)
	if helped:
		_fly_home(dt)
		return
	var beat := fmod(_clock, 3.)
	var wind := smoothstep(.78, 1.53, beat) * (1. - smoothstep(1.66, 2.73, beat))
	if wind > .1 and gust <= .1:
		_wind.play()
	gust = wind
	var exposure: float = wind * (1.-hero.shelter)
	_body.position = ORIGIN + Vector3(.98*exposure, sin(_clock*4.)*.19-.48*exposure, .18*cos(_clock*3.))
	_body.rotation.z = -.7*exposure + .18*sin(_clock*3.8)
	_glow.light_energy = 2.1 - 1.9 * exposure
	_spark.visible = exposure < .95
	for i in _leaves.size():
		var leaf := _leaves[i]
		var t := fmod(_clock*.77 + i*.38, 1.)
		leaf.position = SHELTER + Vector3(t*9.-5., .85 + .55*sin(t*8.+i), cos(i*1.7))
		leaf.rotation = Vector3(t*4.,i,t*8.)
		leaf.scale = Vector3(.27,.042,.062) * maxf(.001, sin(t*PI) * wind)
	if at.distance_to(ORIGIN) < 10.:
		hint = "Stand still just left of the moth to shield its spark"
		if at.distance_to(SHELTER) < 1.7:
			hint = "Hold still through the gust"
	_held = _held + dt * wind if guard else 0.
	if _held > .75:
		helped = true
		_leaving = _body.position
		_glow.light_energy = 4.
		_spark.show()
		_wind.stream = preload("res://audio/chord.wav")
		_wind.pitch_scale = 1.7
		_wind.play()
		for leaf in _leaves:
			leaf.hide()


func _fly_home(dt: float) -> void:
	gust = move_toward(gust, 0., dt*2.)
	_flight += dt
	if _flight < 2.9:
		hint = "A little light is flying home"
	var t := _flight * _flight
	_body.position = _leaving + Vector3(sin(_flight*4.)*.75, _flight*1.7, t*2.9)
	_body.rotation.z = -.35*cos(_flight*4.)


func land_at_home(window: Vector3) -> void:
	visible = helped
	if helped:
		_body.position = window + Vector3(.21, .06, -.32)
		_body.rotation = Vector3(0, PI, .24)
		_glow.light_energy = 1.
		_flutter(.018)
