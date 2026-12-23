extends Node3D

const Sparks := preload("res://sparks.gd")
var practice := preload("res://studio/practice.gd").new()
var steps := preload("res://studio/weather/footsteps.gd").new()
var ground := preload("res://studio/training_ground.gd").new()
var motor := preload("res://studio/motor.gd").new()
var lens := preload("res://studio/orbit_camera.gd").new()
var avatar := preload("res://studio/avatar.gd").new()
var time := 0.0
var hits := 0
var hit_flash := 0.0
var on_target := false
var _cast := 0.0
var _snap := true
var _previous_view: Transform3D
var _next_view: Transform3D
var _previous_hero: Transform3D
var _next_hero: Transform3D
var _casts: Array[Tween] = []

func _ready() -> void:
	_light_court()
	add_child(steps)
	add_child(ground)
	practice.setup(ground)
	practice.result.connect(func(_label, hurt):
		if hurt:
			lens.trauma = .9
			_sound(preload("res://audio/tumble.wav"), -11)
		else:
			_sound(preload("res://audio/chord.wav"), -14, 1.3))
	add_child(motor)
	motor.add_child(avatar)
	add_child(lens)
	lens.reset(motor.position)
	motor.jumped.connect(func(): _sound(preload("res://audio/wing.wav"), -16, 1.8))
	motor.dodged.connect(func():
		lens.trauma = .6
		_sound(preload("res://audio/slide.wav"), -9))
	motor.landed.connect(func(force: float):
		lens.trauma = force
		steps.plant(6.,0.,1.+force*.75))
	motor.step.connect(func(): steps.plant(motor.speed,0.))

func apply_weather(settings: Dictionary) -> void:
	ground.apply_weather(settings.rain,settings.cover)

func _light_court() -> void:
	var world := WorldEnvironment.new()
	var sky_mat := ShaderMaterial.new()
	sky_mat.shader = preload("res://dusk.gdshader")
	var env := Environment.new()
	env.sky = Sky.new()
	env.sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#c8bbff")
	env.ambient_light_energy = .58
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 4.
	env.ssao_enabled = true
	env.ssao_radius = .55
	env.ssao_intensity = 2.1
	env.glow_enabled = true
	env.glow_intensity = .94
	env.glow_bloom = .035
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_sky_affect = 0.
	env.fog_depth_begin = 14.
	env.fog_depth_end = 72.
	env.fog_density = .84
	env.fog_light_color = Color("#703b8f")
	world.environment = env
	add_child(world)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-36, -41, 0)
	sun.light_color = Color("#ffdfa1")
	sun.light_energy = 1.6
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 46
	sun.shadow_bias = .04
	add_child(sun)
	var rim := DirectionalLight3D.new()
	rim.rotation_degrees = Vector3(-18, 155, 0)
	rim.light_color = Color("#ff9a5a")
	rim.light_energy = 1.9
	add_child(rim)
	var fill := OmniLight3D.new()
	fill.light_color = Color("#ffdeaa")
	fill.omni_range = 5.2
	fill.light_energy = 3.0
	fill.position = Vector3(1.8, 3.6, 2.1)
	motor.add_child(fill)

func reset() -> void:
	_snap = true
	for animation in _casts:
		if animation.is_valid():
			animation.kill()
	_casts.clear()
	for child in get_children():
		if child.is_in_group("studio_star"):
			child.queue_free()
	for target in get_tree().get_nodes_in_group("studio_target"):
		if is_ancestor_of(target):
			target.get_node("Face").scale = Vector3.ONE
	practice.reset()
	motor.reset()
	lens.reset(motor.position)
	hits = 0
	hit_flash = 0.
	_cast = 0.

func advance(dt: float, settings: Dictionary, movement: Vector2, aiming: bool, sprint: bool, jump: bool, dash: bool, shoot: bool) -> void:
	time += dt
	avatar.position = Vector3.ZERO
	motor.advance(dt, settings, lens.yaw, movement, aiming, sprint, jump, dash)
	if motor.position.y < -4.0:
		reset()
		lens.pitch = deg_to_rad(settings.pitch)
	var follow := motor.position
	if motor.light:
		follow.y -= (1. - motor.Handling.LEAP_FOLLOW) * motor.jump_height
	lens.update_view(dt, time, follow, settings, aiming)
	practice.tick(dt, motor, lens)
	avatar.select(settings.hero, settings.light)
	if avatar.model.has_method("frame_wings"):
		avatar.model.frame_wings(dt, settings, lens.focus)
	_cast = move_toward(_cast, 0, dt * 4.)
	hit_flash = move_toward(hit_flash, 0, dt * 3.)
	avatar.animate(motor, time, dt, lens.focus, _cast)
	_previous_view = _next_view
	_previous_hero = _next_hero
	_next_view = lens.transform
	_next_hero = avatar.global_transform
	if _snap:
		_previous_view = _next_view
		_previous_hero = _next_hero
		_snap = false
	# Keep a clear view when the spring is compressed against a wall.
	var focus := motor.position + Vector3.UP * 1.4
	avatar.visible = lens.global_position.distance_to(focus) > .85
	var origin := lens.global_position
	var far_end := origin - lens.global_basis.z * 90
	var ray := PhysicsRayQueryParameters3D.create(origin, far_end, 3)
	var space := get_world_3d().direct_space_state
	var hit := space.intersect_ray(ray)
	var from := motor.position + Vector3.UP * 1.42
	# Check from the hero as well so the star cannot pass through nearby cover.
	var point: Vector3 = hit.get("position", far_end)
	ray.from = from
	ray.to = point + (point - from).normalized() * .03
	var obstacle := space.intersect_ray(ray)
	if not obstacle.is_empty():
		hit = obstacle
	on_target = not hit.is_empty() and hit.collider.is_in_group("studio_target")
	if shoot and _cast <= 0 and practice.fire():
		var tip: Vector3 = avatar.model.tip() if avatar.model.has_method("tip") else from
		_cast_star(tip, hit, far_end)

func _process(_dt: float) -> void:
	# Render smoothly between fixed movement ticks on high-refresh displays.
	# Keep the collision capsule and targeting queries at the physics pose.
	if not _snap:
		var weight := Engine.get_physics_interpolation_fraction()
		lens.transform = _previous_view.interpolate_with(_next_view, weight)
		avatar.global_transform = _previous_hero.interpolate_with(_next_hero, weight)

func _cast_star(from: Vector3, hit: Dictionary, far_end: Vector3) -> void:
	_cast = 1.
	lens.trauma = .3
	_sound(preload("res://audio/spark.wav"), -10)
	var star := Sparks.chip(Color("#84fafa") if avatar.model.has_method("tip") else Color("#ffe98e"), 5.)
	star.scale = Vector3(.13, .13, .32)
	star.position = from
	var goal: Vector3 = hit.get("position", far_end)
	star.add_to_group("studio_star")
	add_child(star)
	if from.distance_to(goal) > .01:
		star.look_at(goal)
	var path := create_tween()
	_casts = _casts.filter(func(item): return item.is_valid())
	_casts.append(path)
	path.tween_property(star, "position", goal, clampf(from.distance_to(goal)/60., .04, .42))
	path.tween_callback(star.queue_free)
	if on_target:
		var target: MeshInstance3D = hit.collider.get_node("Face")
		path.tween_callback(func():
			practice.strike(hit.collider, goal)
			hits += 1
			hit_flash = 1.
			_sound(preload("res://audio/chord.wav"), -12, 1.25))
		path.tween_property(target, "scale", Vector3.ONE * 1.24, .07)
		path.tween_property(target, "scale", Vector3.ONE, .18)

func _sound(clip: AudioStream, volume: float, pitch := 1.) -> void:
	var player := AudioStreamPlayer.new()
	player.stream = clip
	player.volume_db = volume
	player.pitch_scale = pitch
	add_child(player)
	player.finished.connect(player.queue_free)
	player.play()
