extends Node3D

# Only weather-owned parameters are restored. GI, wing shafts, contacts and
# occlusion can all change independently while it's raining.
const Flight := preload("res://flight.gd")
const Air := preload("res://downdraft.gd")
const Lantern := preload("res://storm/lantern.gd")
const LAMPS := [Vector3(-3.62,.62,-2.97),Vector3(5.17,.68,-1.39)]
var rain := preload("res://storm/rain.gd").new()
var film := preload("res://storm/wet_ridge.gd").new()
var _lanterns: Array[Node3D] = []
var _wash := OmniLight3D.new()
var _overrides: Array[Dictionary] = []

func _remember(target: Object, wet: Dictionary) -> void:
	var dry := {}
	for key in wet:
		dry[key] = target.get(key)
	_overrides.append({"target":target,"wet":wet,"dry":dry})

func setup(camera: Camera3D, ridge: Node3D, env: Environment,
		sun: DirectionalLight3D, edge: DirectionalLight3D, fill: OmniLight3D) -> void:
	var sky := Sky.new()
	var clouds := ShaderMaterial.new()
	clouds.shader = preload("res://storm/squall.gdshader")
	sky.sky_material = clouds
	_remember(env,{
		"sky":sky, "ambient_light_color":Color("#8ca5ed"), "ambient_light_energy":.21,
		"fog_light_color":Color("#466396"), "fog_light_energy":.43,
		"fog_depth_begin":10., "fog_depth_end":39., "fog_density":.93,
		"ssr_enabled":true, "ssr_max_steps":84, "ssr_fade_in":.13,
		"ssr_fade_out":1.6, "ssr_depth_tolerance":.18,
		"glow_bloom":.023, "glow_intensity":1.05
	})
	_remember(sun,{"light_color":Color("#b4d5ff"), "light_energy":.56})
	_remember(edge,{"light_color":Color("#ff9045"), "light_energy":1.02})
	_remember(fill,{"light_color":Color("#ffe4b3"), "light_energy":2.44})
	film.setup(ridge)
	for pos: Vector3 in LAMPS:
		var lamp := Lantern.new()
		add_child(lamp)
		lamp.position = pos
		lamp.rotation.y = .48
		lamp.setup(pos.y+.064)
		lamp.emission_energy = 5.8
		var light := OmniLight3D.new()
		light.light_cull_mask = 1
		light.omni_range = 5.
		light.omni_attenuation = 1.55
		light.light_color = Color("#ffac56")
		light.light_energy = 2.8
		light.light_bake_mode = Light3D.BAKE_DISABLED
		light.shadow_enabled = true
		light.light_size = .12
		light.light_volumetric_fog_energy = 0.
		lamp.add_child(light)
		_lanterns.append(lamp)
	# A soft reflection of the breast travels along the lip of the ledge.
	_wash.light_color = Color("#ff822e")
	_wash.light_size = .93
	_wash.light_bake_mode = Light3D.BAKE_DISABLED
	_wash.light_volumetric_fog_energy = 0.
	_wash.light_specular = .48
	_wash.omni_range = 8.
	_wash.omni_attenuation = 1.4
	add_child(_wash)
	add_child(rain)
	rain.brightness = .64
	rain.setup_ridge(camera,ridge,PackedVector3Array(LAMPS))

func set_enabled(enabled: bool) -> void:
	visible = enabled
	set_process_mode(PROCESS_MODE_INHERIT if enabled else PROCESS_MODE_DISABLED)
	film.set_wet(enabled)
	for entry in _overrides:
		var values: Dictionary = entry.wet if enabled else entry.dry
		for key in values:
			entry.target.set(key,values[key])

func _exit_tree() -> void:
	# Detach our surface overrides while the ridge and its independent
	# contact-shadow overlay are still alive during replay or shutdown.
	film.set_wet(false)

func follow(camera: Camera3D, bird: Node3D, hero: Node3D, gust: float, air: Air, flight: Flight) -> void:
	rain.follow_phoenix(bird,hero,gust)
	film.follow(air,flight)
	_wash.position = Vector3(bird.position.x*.43,1.62,bird.position.z*.43)
	_wash.light_energy = 3.35+gust*1.4
	for lamp in _lanterns:
		lamp.visible = camera.position.distance_to(lamp.position)>1.6
