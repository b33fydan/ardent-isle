extends Node3D

const Route := preload("res://storm/route.gd")
const SPAWN := Vector3(.52,.035,10.4)
const EYE := 1.6
enum Mode { WALK, GRIFFIN, FLY, TOUR }

var weather := preload("res://storm/weather.gd").new()
var camera := preload("res://studio/orbit_camera.gd").new()
var actor := preload("res://studio/motor.gd").new()
var avatar := preload("res://studio/avatar.gd").new()
var settings := preload("res://studio/tuning.gd").defaults()
var guide := preload("res://storm/guide.gd").new()
var mode := Mode.WALK
var carry := false
var clock := 0.
var tour_time := 0.
var _jump := false
var _dodge := false
var _bob := 0.
var _sway := 0.
var _fly_speed := Vector3.ZERO
var _previous := Vector3.ZERO
var _next := Vector3.ZERO
var _held := false
var _light := OmniLight3D.new()
var _quill: Node3D
var _wrist: Node3D
var _from_view: Transform3D
var _to_view: Transform3D
var _snap := true

func _ready() -> void:
	get_window().title = "Ardent Isle   /   Lantern Hollow"
	get_window().content_scale_aspect = Window.CONTENT_SCALE_ASPECT_EXPAND
	add_child(camera)
	add_child(weather)
	weather.setup(camera)
	add_child(actor)
	actor.add_child(avatar)
	avatar.select("Griffin")
	_quill = avatar.model.find_child("CrystalQuill",true,false)
	_wrist = avatar.model.find_child("WristL",true,false)
	_light.omni_range = 2.02
	_light.light_color = Color("#54dfff")
	_light.light_energy = .57
	_light.light_volumetric_fog_energy = .18
	avatar.add_child(_light)
	# Faint sky bounce on the player keeps the folded wings legible against
	# dark trees without lifting black levels across the valley.
	var rim := OmniLight3D.new()
	rim.light_color = Color("#b9d4ff")
	rim.light_energy = 2.75
	rim.omni_range = 5.1
	rim.position = Vector3(1.12,3.54,-2.2)
	rim.light_cull_mask = 4
	rim.light_volumetric_fog_energy = 0.
	avatar.add_child(rim)
	settings.walk = 3.1
	settings.sprint = 6.9
	settings.roam_distance = 4.57
	settings.roam_height = 1.60
	settings.roam_offset = .38
	settings.roam_fov = 58.
	settings.explore = true
	var grade := ColorRect.new()
	grade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	grade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var vignette := ShaderMaterial.new()
	vignette.shader = preload("res://storm/lens.gdshader")
	grade.material = vignette
	add_child(grade)
	add_child(guide)
	guide.setup(self)
	home()
	if DisplayServer.get_name() != "headless":
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	if "--tour" in OS.get_cmdline_user_args():
		tour()
	if "--dry" in OS.get_cmdline_user_args():
		weather.set_storm(false)

func home() -> void:
	mode = Mode.WALK
	actor.reset()
	actor.position = SPAWN
	actor.facing = PI + deg_to_rad(5.)
	camera.reset(SPAWN)
	camera.yaw = deg_to_rad(5.)
	camera.pitch = deg_to_rad(-11.)
	camera.fov = 63.
	camera.position = SPAWN + Vector3.UP*EYE
	_bob = 0.
	_sway = 0.
	carry = false
	change_mode(Mode.WALK)

func tour() -> void:
	tour_time = 0.
	change_mode(Mode.TOUR)
	carry = Route.sample(camera, 0.)

func change_mode(target: Mode) -> void:
	# Stepping out of a flyover puts the feet on the corresponding cell.
	if mode == Mode.TOUR:
		camera.yaw = camera.rotation.y
		camera.pitch = camera.rotation.x
	if mode in [Mode.TOUR, Mode.FLY] and target in [Mode.WALK, Mode.GRIFFIN]:
		var point := camera.position
		point.y = weather.hollow.ground(point.x,point.z) + .04
		actor.reset()
		actor.position = point
		actor.facing = PI + camera.yaw
		camera.pivot = point
	mode = target
	_snap = true
	_previous = actor.position
	_next = _previous
	_jump = false
	_dodge = false
	_fly_speed = Vector3.ZERO
	avatar.position = Vector3.ZERO
	avatar.visible = mode == Mode.GRIFFIN
	guide.update_mode()

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		_held = false

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and event.pressed:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		elif event.button_index == MOUSE_BUTTON_RIGHT:
			_held = event.pressed
		elif event.pressed and event.button_index == MOUSE_BUTTON_LEFT and mode != Mode.TOUR:
			carry = not carry
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and mode != Mode.TOUR:
		camera.yaw = wrapf(camera.yaw-event.screen_relative.x*.002*camera.fov/63.,-PI,PI)
		camera.pitch = clampf(camera.pitch-event.screen_relative.y*.002*camera.fov/63.,-1.55,1.55)
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_ESCAPE:
				if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
					Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
					_held = false
				else:
					get_tree().quit()
			KEY_H, KEY_F1: guide.toggle()
			KEY_F3: guide.stats = not guide.stats
			KEY_V: change_mode(Mode.WALK if mode == Mode.GRIFFIN else Mode.GRIFFIN)
			KEY_F: change_mode(Mode.WALK if mode == Mode.FLY else Mode.FLY)
			KEY_L:
				if mode != Mode.TOUR: carry = not carry
			KEY_B:
				weather.set_storm(not weather.wet)
				guide.update_mode()
			KEY_T:
				if mode == Mode.TOUR: change_mode(Mode.FLY)
				else: tour()
			KEY_R: home()
			KEY_SPACE: _jump = true
			KEY_CTRL: _dodge = true

func _axis() -> Vector2:
	if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		return Vector2.ZERO
	return Vector2(int(Input.is_physical_key_pressed(KEY_D))-int(Input.is_physical_key_pressed(KEY_A)),
		int(Input.is_physical_key_pressed(KEY_S))-int(Input.is_physical_key_pressed(KEY_W))).limit_length()

func _physics_process(dt: float) -> void:
	if mode == Mode.FLY or mode == Mode.TOUR:
		return
	var boost := Input.is_key_pressed(KEY_SHIFT)
	_previous = _next
	avatar.position = Vector3.ZERO
	actor.advance(dt,settings,camera.yaw,_axis(),false,boost,_jump,_dodge)
	_jump = false
	_dodge = false
	if actor.position.y < -2. or absf(actor.position.x) > 32. or actor.position.z < -39. or actor.position.z > 22.:
		home()
		return
	_next = actor.position
	if mode == Mode.GRIFFIN:
		avatar.animate(actor,clock,dt,0.,0.)
		camera.update_view(dt,clock,_next,settings,false)
		_from_view = camera.transform if _snap else _to_view
		_to_view = camera.transform
		_snap = false
		avatar.visible = camera.position.distance_to(_next+Vector3.UP*1.4) > 1.24
		if avatar.visible:
			_light.global_position = _quill.to_global(Vector3.UP*.67)

func _process(dt: float) -> void:
	clock += dt
	weather.rig.flicker(clock)
	var at := _previous.lerp(_next,Engine.get_physics_interpolation_fraction())
	if mode == Mode.TOUR:
		tour_time += dt
		carry = Route.sample(camera,tour_time)
		if tour_time >= Route.LENGTH:
			change_mode(Mode.FLY)
	elif mode == Mode.GRIFFIN:
		avatar.global_position = at
		if not _snap:
			camera.transform = _from_view.interpolate_with(_to_view,Engine.get_physics_interpolation_fraction())
	else:
		_bob += actor.speed*dt*2.92
		var walking := mode == Mode.WALK and actor.is_on_floor()
		_sway = lerpf(_sway,minf(actor.speed*.33,1.) if walking else 0.,1.-exp(-dt*10.))
		camera.rotation = Vector3(camera.pitch,camera.yaw,.006*sin(_bob)*_sway)
		camera.fov = lerpf(camera.fov, 20. if _held else 63.,1.-exp(-dt*11.))
		if mode == Mode.WALK:
			camera.position = at+Vector3.UP*(EYE+.03*sin(_bob*2.)*_sway-.17*actor.dodge)
			camera.position += camera.basis.x*.024*cos(_bob)*_sway
		else:
			var axis := _axis()
			var climb := 0.
			if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
				climb = float(Input.is_key_pressed(KEY_SPACE))-float(Input.is_key_pressed(KEY_CTRL))
			var wish := camera.basis * Vector3(axis.x,0,axis.y)+Vector3.UP*climb
			_fly_speed = _fly_speed.lerp(wish.limit_length()*(10. if Input.is_key_pressed(KEY_SHIFT) else 4.2),1.-exp(-dt*7.))
			var p := (camera.position+_fly_speed*dt).clamp(Vector3(-27,0,-37),Vector3(27,24,19))
			p.y = maxf(p.y,weather.hollow.ground(p.x,p.z)+.31)
			camera.position = p
	var arm := camera.global_transform
	var h := tan(deg_to_rad(camera.fov*.5))
	var aspect := get_viewport().get_visible_rect().size.aspect()
	var offset := Vector3(.521*h*aspect,-.473*h,-.68)
	offset.y += .01*sin(clock*2.5) + .013*sin(_bob)*_sway
	arm.origin = camera.to_global(offset)
	arm.basis = camera.basis * Basis.from_euler(Vector3(.06,.4,.038*sin(clock*2.)))
	if mode == Mode.GRIFFIN:
		arm.origin = _wrist.to_global(Vector3(.035,-.394,0)) - Vector3.UP*.151
		arm.basis = avatar.global_basis
	weather.hold(arm,carry and (mode != Mode.GRIFFIN or avatar.visible))
