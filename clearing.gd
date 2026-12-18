extends Node3D

# One player transform owns movement, hit detection and tracking for both rigs.
var hero := Node3D.new()
var chicken: Node3D = preload("res://art/hero.glb").instantiate()
const Griffin := preload("res://ridge_griffin.gd")
var griffin: Griffin
# A pinned Studio export. Experiments in F2 never overwrite the live ridge.
var setup: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://storm/griffin_flame.json"))
var quill := preload("res://quill_state.gd").new()
var field := preload("res://storm/phoenix_hud.gd").new()
var shoulder_view := preload("res://storm/griffin_view.gd").new()
var griffin_enabled := false
var quill_trail := Sparks.glow(Color("#50efff"),2.35)
var star_trail := Sparks.glow(Color("#ffcd42"),3.2)
var bird: Node3D = preload("res://art/phoenix.glb").instantiate()
var camera := Camera3D.new()
var env := Environment.new()
var shafts := preload("res://shafts.gd").new()
var contact := preload("res://contact_shadows.gd").new()
var clock := 0.0
const Plumage := preload("res://plumage.gd")
const Sparks := preload("res://sparks.gd")
var rig: Plumage
var sparks := Sparks.new()
var heat: OmniLight3D
var speed := Vector3.ZERO
var air_speed := 0.0
var cast := 0.0
var flash := 0.0
var shake := 0.0
var aim_zoom := 0.0
const Flight := preload("res://flight.gd")
const Air := preload("res://downdraft.gd")
const THRUM := preload("res://audio/downstroke.wav")
const CRY := preload("res://audio/cry.wav")
const RUSH := preload("res://audio/rush.wav")
const TUMBLE := preload("res://audio/tumble.wav")
const SLIDE := preload("res://audio/slide.wav")
const Handling := preload("res://isle_world/preview/handling.gd")
# M can compare the original ridge timing without changing heroes or restarting.
var motion := Handling.new()
var light_movement := true
var _want_light := true
var _previous_position := Vector3.ZERO
var _drawn := Vector3.ZERO
var _step_beat := 0
var _last_pat := -1.
var _resting := true
var _wave_push := 0.
const DODGE_TIME := .36
const STEP_LENGTH := 2.85
var flight := Flight.new()
var air := Air.new()
var gust := 0.0
var impact_age := 10.0
var force := 0.0
var dodge: float:
	get: return motion.dodge
	set(value): motion.dodge = value
var cooldown: float:
	get: return motion.cooldown
	set(value): motion.cooldown = value
var dash_axis := Vector3.ZERO
var shift_down := false
var lean := 0.0
var hurt := 0.0
var result := ""
var result_left := 0.0
var flap_count := 0
var backlight: OmniLight3D
var fill: OmniLight3D
var heading := 0.0
var bow := 0.0
var lit := 0
var ending := 0.0
var pulse: Node3D
var glow_line: OmniLight3D
var surge := 0.0
var wave_crossed := false
var shot: MeshInstance3D
var trail: Array[MeshInstance3D] = []
var shot_time := 0.0
var shot_origin: Vector3
var shot_end: Vector3
var on_target := false
var cursor := Vector2.ZERO
var using_mouse := false
var charm: Node3D
const Overlay := preload("res://overlay.gd")
const ASSIST := 64.0
const WING := preload("res://audio/wing.wav")
const NOTE := preload("res://audio/chord.wav")
const SPARK := preload("res://audio/spark.wav")
const DAWN := preload("res://audio/dawn.wav")
const STEP := preload("res://audio/step.wav")
var interface := Overlay.new()
var step_clock := 0.0
var last_move := 0.0
var leaving := false
var studio_active := false
var rain_enabled := false
const Rain := preload("res://storm/first_flame.gd")
var weather: Rain
var rain_audio: AudioStreamPlayer
var ridge: Node3D
var sun := DirectionalLight3D.new()
var edge := DirectionalLight3D.new()

func _ready() -> void:
	get_tree().auto_accept_quit = false
	add_child(preload("res://art/valley.glb").instantiate())
	ridge = preload("res://art/ridge.glb").instantiate()
	add_child(ridge)
	add_child(hero)
	hero.add_child(chicken)
	add_child(bird)
	rig = Plumage.new(bird,chicken)
	add_child(sparks)
	add_child(air)
	# Only the ridge and valley are stationary. Moving meshes receive bounce
	# light but must not be baked into the distance field at their first pose.
	for actor in [hero, bird, sparks, air]:
		for mesh in actor.find_children("*", "GeometryInstance3D", true, false):
			mesh.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	add_child(camera)
	camera.fov = 51.0
	camera.position = Vector3(1.49,1.41,4.91)
	camera.rotation.x = .118
	hero.rotation.y = 2.38
	bird.position = Vector3(4.15,5.00,-10.6)
	bird.rotation.y = -.39
	_lighting()
	_setup_encounter()
	for light in find_children("*", "Light3D", true, false):
		light.light_volumetric_fog_energy = 0
	add_child(shafts)
	shafts.setup(env)
	add_child(contact)
	contact.setup(ridge, rig.clothes.BootL, rig.clothes.BootR)
	var args := OS.get_cmdline_user_args()
	light_movement = get_tree().get_meta("first_flame_light", setup.light)
	_want_light = light_movement
	set_griffin(get_tree().get_meta("first_flame_griffin","--griffin" in args and "--studio" not in args))
	set_rain(get_tree().get_meta("first_flame_rain", "--rain" in OS.get_cmdline_user_args()))
	# Pose the models and place particles before the first draw, including on replay.
	_process(0.0)
	if "--studio" in OS.get_cmdline_user_args() and not get_tree().has_meta("studio_started"):
		get_tree().set_meta("studio_started", true)
		_open_studio.call_deferred()

func set_griffin(enabled: bool) -> void:
	if enabled == griffin_enabled:
		return
	griffin_enabled = enabled
	motion.configure(setup if enabled else {})
	field.visible = enabled
	shoulder_view.reset(_drawn)
	_sync_mouse()
	if not griffin:
		griffin = Griffin.new()
		hero.add_child(griffin)
	chicken.visible = not enabled
	griffin.visible = enabled
	if enabled:
		contact.bind_feet(griffin.left_foot,griffin.right_foot,true)
	else:
		contact.bind_feet(rig.clothes.BootL,rig.clothes.BootR,false)
	_pose_hero(0.)
	contact.follow(hero)

func _sync_mouse() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED if griffin_enabled and shoulder_view.lock_mouse else Input.MOUSE_MODE_HIDDEN
	using_mouse = false

func set_rain(enabled: bool) -> void:
	if enabled == rain_enabled:
		return
	rain_enabled = enabled
	if not weather:
		weather = Rain.new()
		add_child(weather)
		weather.setup(camera,ridge,env,sun,edge,fill)
		rain_audio = AudioStreamPlayer.new()
		rain_audio.stream = preload("res://audio/rain.wav")
		rain_audio.volume_db = -8.5
		add_child(rain_audio)
	weather.set_enabled(enabled)
	if enabled:
		rain_audio.play()
	else:
		rain_audio.stop()

func _light(at: Vector3, tint: Color, energy: float, reach: float) -> OmniLight3D:
	var light := OmniLight3D.new()
	light.position = at
	light.light_color = tint
	light.light_energy = energy
	light.omni_range = reach
	add_child(light)
	return light

func _lighting() -> void:
	var world := WorldEnvironment.new()
	var sky_mat := ShaderMaterial.new()
	sky_mat.shader = preload("res://dusk.gdshader")
	env.sky = Sky.new()
	env.sky.sky_material = sky_mat
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#c2adff")
	env.ambient_light_energy = .34
	# The fog hides the valley beyond the third cascade.
	env.sdfgi_cascades = 3
	env.sdfgi_min_cell_size = .15
	env.sdfgi_bounce_feedback = .35
	env.sdfgi_energy = 1.6
	env.sdfgi_enabled = "--gi" in OS.get_cmdline_user_args()
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 4.0
	env.glow_enabled = true
	env.glow_intensity = 1.16
	env.glow_bloom = .04
	env.glow_hdr_threshold = 1.09
	env.ssao_enabled = "--no-ao" not in OS.get_cmdline_user_args()
	env.ssao_radius = .48
	env.ssao_intensity = 2.3
	env.ssao_light_affect = .4
	env.fog_enabled = true
	env.fog_sky_affect = 0.0
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_depth_begin = 16.0
	env.fog_depth_end = 54
	env.fog_density = .88
	env.fog_light_color = Color("#613aa9")
	env.fog_light_energy = .78
	world.environment = env
	add_child(world)
	sun.rotation_degrees = Vector3(-37, -33, 0)
	sun.light_color = Color("#ffdfb8")
	sun.light_energy = .78
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 38
	sun.shadow_bias = .034
	add_child(sun)
	_light(Vector3(.5,3,-3.5),Color("#ffab52"),2.7,6)
	heat = _light(Vector3(3.5,3,-7),Color("#ff9c40"),5.0,10)
	fill = _light(Vector3(1,3.4,2),Color("#ffe8a3"),4.4,4.1)
	backlight = _light(Vector3(2,6,-14),Color("#ff7626"),43,13)

	edge.rotation_degrees = Vector3(-16, 159, 0)
	edge.light_color = Color("#ffad35")
	edge.light_energy = 1.28
	add_child(edge)

func _movement() -> Vector2:
	var move := Input.get_vector("ui_left","ui_right","ui_up","ui_down")
	move.x += int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A))
	move.y += int(Input.is_physical_key_pressed(KEY_S)) - int(Input.is_physical_key_pressed(KEY_W))
	return move.limit_length()

func control_yaw() -> float:
	return heading + shoulder_view.look.x * (1. - flight.wide) if griffin_enabled else heading

func _request_dodge() -> void:
	if light_movement and hurt <= 0:
		motion.dodge_buffer = setup.early if griffin_enabled else Handling.DODGE_EARLY
	_sidestep()

func _sidestep() -> void:
	if cooldown>0 or hurt>0 or hero.position.y > (0. if light_movement else .04):
		return
	var axis := _movement().x
	var right := Basis(Vector3.UP,control_yaw()).x
	if flight.phase in [Flight.Phase.LOCK,Flight.Phase.SWEEP] and not flight.checked:
		# Until the talons cross, preserve the player's left/right choice
		# relative to the marked lane even as the camera begins to swing.
		right = Vector3.RIGHT*flight.side
	if absf(axis)<.1:
		axis = -1 if hero.position.dot(right)>0 else 1
	dash_axis = right*signf(axis)
	lean = signf(axis)
	if light_movement:
		if griffin_enabled:
			motion.sidestep(dash_axis, speed, setup)
		else:
			motion.begin_dodge(dash_axis,speed)
		_sound(SLIDE,-7.5,1.1)
	else:
		cooldown = .68
		dodge = DODGE_TIME
		speed = Vector3.ZERO
		_sound(SLIDE,-6)
	sparks.burst(hero.position+Vector3.UP*.16,16,Color("#ffc163"),.68)

func _physics_process(delta: float) -> void:
	_previous_position = hero.position
	if _want_light != light_movement and dodge <= 0 and hero.position.y == 0:
		light_movement = _want_light
		motion.dodge_buffer = 0.
		motion.leap_buffer = 0.
		_wave_push = 0.
	var move := _movement()
	var shift := Input.is_key_pressed(KEY_SHIFT)
	if shift and not shift_down:
		_request_dodge()
	shift_down = shift
	var walk := Basis(Vector3.UP,control_yaw())*Vector3(move.x,0,move.y)
	if griffin_enabled:
		shoulder_view.bank = lerpf(shoulder_view.bank, -move.x * setup.lean * minf(1.,speed.length()/4.), 1.-exp(-delta*11.))
	if flight.phase in [Flight.Phase.LOCK,Flight.Phase.SWEEP] and not flight.checked:
		# Keep forward parallel to the ground markings during the camera turn.
		walk = Vector3(move.x,0,move.y)*flight.side
	hurt = Handling.spend(hurt,delta)
	if light_movement:
		_advance_light(delta,walk,-move.y)
	else:
		_advance_classic(delta,walk)
	hero.position.x = clampf(hero.position.x,-4.25,4.25)
	hero.position.z = clampf(hero.position.z,-1.92,3.0)

func _advance_light(delta: float, walk: Vector3, forward: float) -> void:
	motion.tick(delta)
	if motion.dodge_buffer > 0:
		_sidestep()
	# On both passes, forward is toward the phoenix, not world -Z.
	if hurt > 0:
		speed = speed.move_toward(Vector3.ZERO,delta*22.)
	else:
		var control: float = setup.air if griffin_enabled and hero.position.y > 0 else 1.
		speed = motion.move(delta,speed,walk,forward,aim_zoom,true,control)
	hero.position += speed*delta
	# The ember knockback is an external impulse, independent of the faster brakes.
	_wave_push = move_toward(_wave_push,0.,delta*22.)
	hero.position.z += _wave_push*delta
	var grounded := hero.position.y == 0
	if motion.takeoff(grounded,hurt <= 0):
		air_speed = setup.launch if griffin_enabled else Handling.LEAP
		if clock - _last_pat > .045:
			_sound(STEP,-17,1.6)
		_sound(WING,-17.5,2.55)
	elif not grounded or air_speed > 0:
		air_speed = Handling.fall(air_speed,delta,setup.gravity,setup.fall) if griffin_enabled else Handling.fall(air_speed,delta)
	hero.position.y = maxf(0.,hero.position.y+air_speed*delta)
	if hero.position.y == 0:
		if not grounded and air_speed < -3.:
			motion.touch_down(-air_speed)
			if hurt <= 0:
				_last_pat = clock
				_sound(STEP,-16,1.2)
		air_speed = 0.

func _advance_classic(delta: float, walk: Vector3) -> void:
	var desired := walk*lerpf(4.1,2.4,aim_zoom)
	cooldown = maxf(cooldown-delta,0)
	if dodge>0:
		var before := dodge/DODGE_TIME
		dodge = maxf(0,dodge-delta)
		var after := dodge/DODGE_TIME
		hero.position += dash_axis*STEP_LENGTH*(before**2-after**2)
	else:
		speed = speed.move_toward(desired if hurt<=0 else Vector3.ZERO,delta*22)
		hero.position += speed*delta
	air_speed -= 17.0*delta
	hero.position.y = maxf(0,hero.position.y+air_speed*delta)
	if hero.position.y == 0:
		air_speed = 0

func _process(delta: float) -> void:
	delta = minf(.06,delta)
	clock += delta
	quill.advance_status(delta)
	result_left = maxf(0,result_left-delta)
	# The camera, rig and its light follow the interpolated pose. Hits and
	# boundary checks always use the current physics position.
	_drawn = _previous_position.lerp(hero.position,Engine.get_physics_interpolation_fraction()) if light_movement else hero.position
	if not light_movement and speed.length()>.25 and hero.position.y==0 and hurt<=0:
		step_clock -= delta*speed.length()
		if step_clock<=0:
			_sound(STEP,-14,randf_range(.9,1.15))
			step_clock = .94
	cast = maxf(0,cast-delta*3.7)
	flash = maxf(0,flash-delta*1.9)
	shake = move_toward(shake,0,delta*.35)
	if lit==3:
		ending += delta
		bow = smoothstep(.85,2.4,ending)*(1.0-smoothstep(4.2,6.5,ending))
	_flight(delta)
	_frame(delta)
	shafts.follow(bird, flight.near_pass)
	_pose_hero(delta)
	contact.follow(hero)
	if rain_enabled:
		weather.follow(camera,bird,hero,gust,air,flight)
		weather.rain.set_hand_light(griffin.glow.global_position if griffin_enabled else Vector3.ZERO,griffin_enabled)
	_encounter(delta)
	interface.queue_redraw()

func _pose_hero(delta: float) -> void:
	var tilt := lean*sin(PI*dodge/(motion.duration if light_movement else DODGE_TIME))
	var beat: int
	if griffin_enabled:
		var facing := control_yaw() + PI
		hero.rotation.y = rotate_toward(hero.rotation.y,facing,deg_to_rad(setup.turn)*delta) if delta > 0 else facing
		griffin.animate(clock,delta,speed,_drawn.y,aim_zoom,tilt,cast,gust,hurt*2,shoulder_view)
		beat = griffin.foot_beat()
	else:
		hero.rotation.y = heading + 2.58 + .046*speed.z - .047*speed.x
		var gait := minf(speed.length()/6.6+absf(tilt),1.1) if light_movement else minf(speed.length()/4+absf(tilt),1.)
		rig.run(clock,-delta*Handling.PATTER if light_movement else delta,gait,_drawn.y,cast,gust,tilt,hurt*2)
		beat = floori(rig.stride/PI)
	var model: Node3D = griffin if griffin_enabled else chicken
	model.position = hero.basis.inverse() * (_drawn-hero.position)
	model.scale = motion.spring(delta) if light_movement else Vector3.ONE
	if light_movement and delta>0:
		var walking := speed.length()>.25 and hero.position.y==0 and hurt<=0 and dodge<=0
		if walking and (beat != _step_beat or _resting) and clock-_last_pat >= .09:
			_sound(STEP,randf_range(-18,-16),randf_range(1.12,1.44))
			_last_pat = clock
		_resting = not walking
		_step_beat = beat

func _flight(delta: float) -> void:
	var old := flight.phase
	flight.advance(delta,bird,hero.position,lit<3 and not shot and surge<=0)
	flight.pose(bird,hero.position,clock,flash,bow)
	rig.fly(clock,flight,flash,bow)
	if old!=flight.phase:
		# No extra fail state. A depleted guard recovers on the next perch.
		if flight.phase == Flight.Phase.HOVER and quill.health <= 0:
			quill.health = 100
			quill.armor = 100
		if flight.phase==Flight.Phase.LOCK:
			_sound(CRY,-6)
		elif flight.phase==Flight.Phase.SWEEP:
			_sound(RUSH,-4.8)
			impact_age = 10
	if flight.downbeat:
		# The pressure transient in downstroke.wav arrives 275 ms after
		# its leading rustle. Synchronise recoil and air movement to it.
		flap_count += 1
		impact_age = 0
		for s in [-1,1]:
			_wing_sound(s)
			sparks.burst(bird.to_global(Vector3(s*4.8,.8,0)),8,Color("#ffac43"),1.6)
	var strength := clampf(14.0/bird.position.distance_to(hero.position),.61,1.33)
	if impact_age<.275 and impact_age+delta>=.275:
		_push_air(strength)
	impact_age += delta
	force = maxf(force-delta*2.8,0)
	gust = lerpf(gust,force,1-exp(-delta*14))
	if flight.crossing(bird.position.z,hero.position.z):
		_cross()
	air.update_air(delta,flight)
	heat.position = bird.position + bird.basis*Vector3(-.85,-1.2,3.75)
	heat.light_energy = (4.6 + gust*1.9 + flash*9 - bow*1.25)*(1-.65*flight.near_pass)
	backlight.position = bird.position - bird.basis.z*4.3 + Vector3.UP*1.2
	var facing_camera := (camera.position-bird.position).normalized().dot(bird.basis.z)
	backlight.light_energy = lerpf(3.7,22.0,smoothstep(-.64,.75,facing_camera))*(1-.63*flight.near_pass)
	fill.position = _drawn + Basis(Vector3.UP,heading)*Vector3(1,3.4,2)
	sparks.drift(clock,gust,bird.position,camera.position)

func _push_air(strength: float) -> void:
	force = strength
	air.blow(hero.position,strength,heading)

func _wing_sound(side: int) -> void:
	var audio := AudioStreamPlayer3D.new()
	audio.stream = THRUM
	audio.unit_size = 17
	audio.max_db = -5.8
	audio.volume_db = -6.5
	audio.pitch_scale = 1.0+.022*sin(clock*1.4)+side*.018
	audio.position = bird.to_global(Vector3(side*5.0,.5,0))
	add_child(audio)
	audio.finished.connect(audio.queue_free)
	audio.play()

func _cross() -> void:
	_push_air(1.45)
	result_left = 1.5
	if absf(hero.position.x-flight.lane.x)>=Flight.WIDTH:
		flight.evades += 1
		result = "Clear!"
		_sound(NOTE,-7,1.52)
		shake = .056
	else:
		flight.hits += 1
		if griffin_enabled:
			quill.take_hit()
		result = "Caught!    A mark went dark" if lit>0 else "Caught!    Dodge to the side"
		lit = maxi(0,lit-1)
		hurt = .53
		motion = Handling.new()
		if griffin_enabled:
			motion.configure(setup)
		_wave_push = 0.
		shake = .16
		speed = Vector3(-signf(hero.position.x)*1.4,0,flight.side*9.5)
		air_speed = 3.35
		sparks.burst(hero.position+Vector3.UP,42,Color("#ff5d19"),2.1)
		_sound(TUMBLE,-3)

func _frame(delta: float) -> void:
	var follow := Vector3(_drawn.x,0,_drawn.z)
	var offset := bird.position-follow
	var wide := flight.wide
	var bias := shoulder_view.bearing_bias(setup,offset,lit) if griffin_enabled else .39
	var yaw := lerpf(bias,.31,wide)-atan2(offset.x,-offset.z)
	var facing := 0.0 if flight.side>0 else PI
	if flight.phase==Flight.Phase.CIRCLE:
		yaw += .11*flight.orbit_speed
	elif flight.phase in [Flight.Phase.LOCK,Flight.Phase.SWEEP]:
		# Never aim through a bird passing directly above the player.
		var align := smoothstep(.16,.84,flight.time) if flight.phase==Flight.Phase.SWEEP else 0.0
		yaw = facing+.31*(1-align)+flight.turn*PI*flight.pan_side
		follow = follow.lerp(flight.lane,.53*flight.near_pass)
	elif flight.phase==Flight.Phase.CLIMB:
		yaw = lerp_angle(facing+flight.turn*PI*flight.pan_side,yaw,smoothstep(.26,1.46,flight.time))
	# Keep the bearing and the shoulder boom in step while swapping sides.
	var tracking := 1. / maxf(.01,setup.follow) if griffin_enabled else 5.2
	heading = lerp_angle(heading,yaw,1-exp(-delta*lerpf(tracking,12,wide)))
	var zoom := Input.is_mouse_button_pressed(MOUSE_BUTTON_RIGHT) and lit<3 and flight.phase==Flight.Phase.HOVER
	if griffin_enabled:
		zoom = zoom and surge <= 0.
		shoulder_view.frame(self,delta,follow,zoom)
		return
	var base := Basis(Vector3.UP,heading)
	aim_zoom = lerpf(aim_zoom,1.0 if zoom else 0.0,1-exp(-delta*8))
	var track := clampf((offset.length()-12.5)*.013,-.05,.055)
	var close := flight.near_pass
	camera.fov = 51.0-aim_zoom*8.0+bow*4.0+wide*10+close*9+gust*1.1
	camera.position = follow+base*Vector3(1.49-aim_zoom*.04-.32*wide-.44*close,1.41+_drawn.y*(Handling.LEAP_FOLLOW if light_movement else .62)+aim_zoom*.44+wide*.92,4.91-aim_zoom*.55+wide*1.85+close*2.25)
	var rumble := .043*force*sin(impact_age*48)
	camera.position.y += .022*sin(clock*1.4)+shake*cos(clock*64)+rumble-.082*gust
	var tilt := lerpf(.118-track+aim_zoom*.041,.104-.058*close,wide)
	camera.rotation = Vector3(tilt+.007*gust,heading,shake*.21*sin(clock*45)+.0035*force*sin(impact_age*42))

func _sound(stream: AudioStream, db: float, pitch: float=1.0) -> void:
	var audio := AudioStreamPlayer.new()
	audio.stream = stream
	audio.volume_db = db
	audio.pitch_scale = pitch
	add_child(audio)
	audio.finished.connect(audio.queue_free)
	audio.play()

func _setup_encounter() -> void:
	var canvas := CanvasLayer.new()
	add_child(canvas)
	interface.world = self
	canvas.add_child(interface)
	interface.add_child(field)
	field.setup(self)
	field.hide()
	charm = Sparks.chip(Color("#fff68a"),4.5)
	charm.scale = Vector3(.18,.29,.18)
	add_child(charm)
	pulse = Node3D.new()
	add_child(pulse)
	for i in 54:
		var fleck := Sparks.chip(Color("#ff7425") if i%2 else Color("#ffcd5a"),2.4)
		fleck.position = Vector3((i-27)*.24,.13,0)
		fleck.scale = Vector3(.31,.11,.18)
		pulse.add_child(fleck)
	glow_line = _light(Vector3.ZERO,Color("#ff7211"),3.6,3.15)
	glow_line.reparent(pulse)
	for i in 11:
		var star := Sparks.chip(Color("#ffcd42"),3.2)
		star.hide()
		add_child(star)
		trail.append(star)
	pulse.hide()
	Input.mouse_mode = Input.MOUSE_MODE_HIDDEN
	_sound(preload("res://audio/ridge.wav"),-6.5)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		if griffin_enabled and shoulder_view.lock_mouse:
			if flight.phase == Flight.Phase.HOVER and lit < 3 and surge == 0:
				shoulder_view.orbit(event.screen_relative,setup,aim_zoom)
				last_move = clock
			return
		cursor = event.position
		last_move = clock
		using_mouse = true
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		if griffin_enabled and shoulder_view.lock_mouse:
			_launch(get_viewport().get_visible_rect().size * .5)
		else:
			cursor = event.position
			using_mouse = true
			_launch(event.position)
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_X:
				if griffin_enabled and lit < 3:
					quill.refill()
			KEY_Q:
				if griffin_enabled:
					shoulder_view.swap()
			KEY_TAB:
				if griffin_enabled:
					shoulder_view.lock_mouse = not shoulder_view.lock_mouse
					shoulder_view.look = Vector2.ZERO
					_sync_mouse()
			KEY_F2:
				_open_studio.call_deferred()
			KEY_F:
				_launch(camera.unproject_position(charm.global_position))
			KEY_SHIFT:
				shift_down = true
				_request_dodge()
			KEY_M:
				_want_light = not _want_light
				get_tree().set_meta("first_flame_light",_want_light)
			KEY_SPACE:
				if light_movement and hurt<=0:
					motion.queue_jump(setup.buffer if griffin_enabled else Handling.LEAP_EARLY)
				elif hero.position.y == 0 and hurt<=0 and dodge<=0:
					air_speed = 6.65
					_sound(WING,-16,2.25)
			KEY_R:
				stop_audio()
				get_tree().set_meta("first_flame_rain",rain_enabled)
				get_tree().set_meta("first_flame_griffin",griffin_enabled)
				get_tree().reload_current_scene()
			KEY_J:
				set_griffin(not griffin_enabled)
			KEY_B:
				set_rain(not rain_enabled)
			KEY_G:
				env.sdfgi_enabled = not env.sdfgi_enabled
			KEY_V:
				shafts.set_enabled(not shafts.visible)
			KEY_C:
				contact.visible = not contact.visible
			KEY_O:
				env.ssao_enabled = not env.ssao_enabled
			KEY_H:
				interface.visible = not interface.visible
				charm.visible = interface.visible and lit < 3 and surge <= 0 and not flight.queued and flight.phase==Flight.Phase.HOVER
			KEY_ESCAPE:
				_leave()

func _mark_position() -> Vector3:
	match lit:
		0: return bird.to_global(Vector3(.0,-1.38,1.72))
		1: return rig.feathers.ArmR.to_global(Vector3(2.26,.78,.98))
		_: return rig.feathers.ArmL.to_global(Vector3(-1.98,.73,1.08))

func _launch(point: Vector2) -> void:
	if shot or lit == 3 or surge > 0 or flight.queued or flight.phase != Flight.Phase.HOVER or hurt>0:
		return
	if griffin_enabled and not quill.fire():
		return
	var goal := _mark_position()
	on_target = point.distance_to(camera.unproject_position(goal)) < ASSIST
	var ink := Color("#fff1a4")
	if griffin_enabled:
		# Release from the visible tip before the follow-through. The path
		# stays fixed if the player swaps heroes during the cast.
		shot_origin = griffin.tip()
		ink = Color("#99ffff")
	else:
		shot_origin = rig.clothes.Horn.to_global(Vector3(.145,.414,.932))
	for star in trail:
		star.material_override = quill_trail if griffin_enabled else star_trail
	shot_end = camera.project_position(point,camera.global_position.distance_to(goal))
	shot = Sparks.chip(ink,5.6)
	shot.position = shot_origin
	shot.scale = Vector3(.135,.135,.38)
	add_child(shot)
	shot_time = 0
	cast = 1
	shake = .031
	_sound(SPARK,-6)
	sparks.burst(shot_origin,10,ink if griffin_enabled else Color("#ffc258"),.4)

func _kindle() -> void:
	lit += 1
	flash = 1
	shake = .072
	sparks.burst(shot.position,38,Color("#ffae31"),2.5)
	charm.hide()
	if lit == 3:
		_sound(DAWN,-4)
	else:
		_sound(NOTE,-4,1.0 if lit==1 else 1.26)
		flight.queued = true
		surge = 0.001
		wave_crossed = false

const WAVE_START := -5.25
const WAVE_DELAY := .57
const WAVE_SPEED := 6.6
const WAVE_CLEARANCE := .32

func wave_arrival() -> float:
	return WAVE_DELAY + (hero.position.z * flight.side - WAVE_START) / WAVE_SPEED

func _wave(delta: float) -> void:
	surge += delta
	# A spreading ridge of sparks rolls over the ledge after a wingbeat.
	var z := WAVE_START + (surge - WAVE_DELAY) * WAVE_SPEED
	pulse.visible = z > -4.4
	pulse.position.z = z*flight.side
	glow_line.position = Vector3(hero.position.x,.56,0)
	for i in 54:
		var piece := pulse.get_child(i) as Node3D
		piece.position.y = .21+.121*sin(clock*14+i*.81)
		piece.rotation.z = .53*cos(clock*14+i*.81)
		piece.rotation.x = i*.27+clock*6
		piece.position.z = .08*sin(i*.418+clock*4)
	if pulse.visible and int(surge*24) != int((surge-delta)*24):
		sparks.burst(pulse.position+Vector3(randf_range(-5,5),.25,0),4,Color("#ffb520"),.45)
	if not wave_crossed and surge >= wave_arrival():
		wave_crossed = true
		if hero.position.y < WAVE_CLEARANCE:
			if griffin_enabled:
				quill.take_hit()
			if light_movement:
				_wave_push = 6*flight.side
			else:
				speed.z = 6*flight.side
			shake = .09
			sparks.burst(hero.position+Vector3.UP*.36,14,Color("#ff941f"),.82)
	if z > 4.0:
		pulse.hide()
		surge = 0

func _encounter(delta: float) -> void:
	if not griffin_enabled and clock - last_move > 2.8:
		using_mouse = false
	if surge > 0:
		_wave(delta)
	if lit < 3:
		charm.visible = interface.visible and surge <= 0 and not flight.queued and flight.phase==Flight.Phase.HOVER
		charm.position = _mark_position()
		charm.rotation = Vector3(.75,clock*2,.72)
	elif ending > 1 and ending < 3.6:
		var tick := int(ending*9)
		if tick != int((ending-delta)*9):
			var origin := bird.position+Vector3(4.2*cos(tick*2.4),.5,1)
			sparks.burst(origin,9,Color("#ffcb4f"),2.3)
	if not shot:
		return
	shot_time = minf(1.0,shot_time+delta*2.8)
	if on_target:
		shot_end = _mark_position()
	var previous := shot.position
	shot.position = shot_origin.lerp(shot_end,shot_time)+Vector3.UP*.38*sin(PI*shot_time)
	for i in trail.size():
		var star := trail[i]
		var t := shot_time-(i+1)*.026
		star.visible = t>0 and shot_time<1.0
		star.position = shot_origin.lerp(shot_end,t)+Vector3.UP*.38*sin(PI*t)
		star.rotation.z = 4*t+i*.38
		star.scale = Vector3.ONE * (.116-i*.009)
	if previous.distance_to(shot.position) > .001:
		shot.look_at(previous)
	if shot_time >= 1.0:
		if on_target:
			_kindle()
		else:
			sparks.burst(shot.position,9,Color("#ffba42"),.62)
		shot.queue_free()
		shot = null


func _open_studio() -> void:
	if studio_active or leaving:
		return
	var studio := (load("res://studio/studio.tscn") as PackedScene).instantiate()
	studio_active = true
	process_mode = Node.PROCESS_MODE_DISABLED
	interface.get_parent().hide()
	hide()
	camera.clear_current(false)
	for child in get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stream_paused = true
	studio.connect("return_requested", _resume_encounter.bind(studio), CONNECT_ONE_SHOT)
	get_tree().root.add_child(studio)

func _resume_encounter(studio: Node) -> void:
	studio.queue_free()
	studio_active = false
	process_mode = Node.PROCESS_MODE_INHERIT
	camera.make_current()
	show()
	interface.get_parent().show()
	_sync_mouse()
	for child in get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stream_paused = false

func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST and is_inside_tree() and not studio_active:
		_leave()

func _leave() -> void:
	if leaving:
		return
	leaving = true
	set_process(false)
	set_physics_process(false)
	set_process_unhandled_input(false)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	stop_audio()
	await get_tree().create_timer(.1).timeout
	get_tree().quit()

func stop_audio() -> void:
	for child in get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
