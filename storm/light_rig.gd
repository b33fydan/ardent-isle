extends Node3D

const Lantern := preload("res://storm/lantern.gd")
var lamps := PackedVector3Array()
var hand := Node3D.new()
var env := Environment.new()
var _lights: Array[OmniLight3D] = []
var _key := DirectionalLight3D.new()

func setup(ground: Callable) -> void:
	var world := WorldEnvironment.new()
	env.sky = Sky.new()
	var sky_mat := ShaderMaterial.new()
	sky_mat.shader = preload("res://storm/squall.gdshader")
	env.sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#8baadb")
	env.ambient_light_energy = .068
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 5.
	env.tonemap_exposure = .96
	env.ssao_enabled = true
	env.ssao_radius = .7
	env.ssao_intensity = 2.7
	env.ssr_max_steps = 72
	env.ssr_fade_in = .1
	env.ssr_fade_out = 1.4
	env.ssr_depth_tolerance = .16
	env.glow_enabled = true
	env.glow_blend_mode = Environment.GLOW_BLEND_MODE_ADDITIVE
	env.glow_intensity = .45
	env.glow_strength = .94
	env.glow_hdr_threshold = .92
	env.volumetric_fog_length = 38.
	env.volumetric_fog_detail_spread = 2.5
	env.volumetric_fog_density = .034
	env.volumetric_fog_albedo = Color("#ccd9eb")
	env.volumetric_fog_anisotropy = .44
	env.volumetric_fog_ambient_inject = .062
	env.volumetric_fog_sky_affect = .38
	env.volumetric_fog_temporal_reprojection_enabled = true
	env.volumetric_fog_temporal_reprojection_amount = .84
	env.fog_enabled = true
	env.fog_density = .009
	env.fog_light_color = Color("#42527e")
	env.fog_light_energy = .43
	env.fog_sky_affect = .06
	world.environment = env
	add_child(world)
	_key.position = Vector3(-.41,.53,-1.)
	add_child(_key)
	_key.look_at(Vector3.ZERO)
	_key.light_color = Color("#95bfff")
	_key.light_energy = .131
	_key.light_volumetric_fog_energy = .21
	_key.shadow_enabled = true
	_key.directional_shadow_max_distance = 49.
	_key.shadow_bias = .046
	_key.light_angular_distance = .6
	for site in [Vector3(-.56,.275,4.35),Vector3(1.38,1.53,-2.54),
			Vector3(-2.32,1.33,-10.7),Vector3(-.52,.68,-20.46)]:
		var height: float = site.y
		site.y += ground.call(site.x, site.z)
		lamps.append(site)
		var model := Lantern.new()
		add_child(model)
		model.position = site
		model.rotation.y = .38 * lamps.size()
		model.setup(height)
		model.emission_energy = 5.8
		var body := StaticBody3D.new()
		var shape := CollisionShape3D.new()
		var column := CylinderShape3D.new()
		column.radius = .19
		column.height = height + .28
		shape.shape = column
		shape.position.y = .28 - column.height * .5
		body.add_child(shape)
		model.add_child(body)
		var point := _lamp_light()
		add_child(point)
		point.position = site
		_lights.append(point)
	# Soft bounce from the wall of the upper terrace.
	var bounce := OmniLight3D.new()
	bounce.position = lamps[3]+Vector3(0, -.24, 2.9)
	bounce.omni_range = 8.
	bounce.omni_attenuation = 1.38
	bounce.light_color = Color("#ffb578")
	bounce.light_energy = 2.64
	bounce.light_volumetric_fog_energy = .23
	bounce.light_specular = .15
	add_child(bounce)
	add_child(hand)
	var carried := Lantern.new()
	hand.add_child(carried)
	carried.setup(0.)
	carried.scale = Vector3.ONE * .385
	carried.emission_energy = 2.7
	var light := _lamp_light()
	hand.add_child(light)
	light.omni_range = 5.8
	light.light_energy = 2.05
	light.light_volumetric_fog_energy = .49
	light.light_size = .12
	hand.hide()
	set_storm(true)

func _lamp_light() -> OmniLight3D:
	var point := OmniLight3D.new()
	point.light_cull_mask = 1 | 4
	point.light_color = Color("#ffbd77")
	point.omni_range = 8.7
	point.omni_attenuation = 1.67
	point.light_size = .1
	point.shadow_enabled = true
	point.shadow_bias = .042
	point.shadow_normal_bias = .38
	point.light_volumetric_fog_energy = .305
	return point

func set_storm(enabled: bool) -> void:
	env.ssr_enabled = enabled
	env.volumetric_fog_enabled = enabled

func flicker(time: float) -> void:
	for i in _lights.size():
		var t := time + 2.31*i
		_lights[i].light_energy = (1.45 if i == 0 else 4.5) * (1.+.018*sin(6.*t)+.009*sin(t*16.))
