extends SubViewportContainer
## A second, unscaled copy of the field rig. Drive it by absolute phase so a
## paused pose is repeatable, including the breathing and wing oscillations.
const Explorer := preload("res://isle_world/preview/explorer.gd")
const Rig := preload("res://ridge_griffin.gd")
const Terrain := preload("res://studio/walk/terrain.gd")
const ANGLES := {"Front":0., "¾":-32., "Side":-90., "Back":180.}
const FEET := Vector2(2.8,.155)
var viewport := SubViewport.new()
var camera := Camera3D.new()
var rig := Rig.new()
var terrain := Terrain.new()
var view := Rig.ShoulderView.new()
var yaw := -66.
var pitch := 10.
var radius := 6.35
var height := 1.21
var mode := "Walk"
var speed := 6.2
var phase := 0.
var playing := true
var playback := .5
var clock := 0.
var _drag := MOUSE_BUTTON_NONE
var feet_view := false
var _framing: Vector2

func _ready() -> void:
	stretch = true
	viewport.own_world_3d = true
	viewport.gui_disable_input = true
	viewport.msaa_3d = Viewport.MSAA_4X
	add_child(viewport)
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = Sky.new()
	var sky := ShaderMaterial.new()
	sky.shader = preload("res://studio/walk/horizon.gdshader")
	env.sky.sky_material = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#d0dfff")
	env.ambient_light_energy = .74
	env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 4.
	env.glow_enabled = true
	env.glow_intensity = .55
	env.ssao_enabled = RenderingServer.get_current_rendering_method() == "forward_plus"
	env.ssao_radius = .45
	env.ssao_intensity = 2.1
	camera.environment = env
	camera.fov = 32.
	viewport.add_child(camera)
	_light(Vector3(-48,-35,0),Color("#ffe0b6"),1.68,true)
	_light(Vector3(-18,138,0),Color("#b2e2ff"),2.05,false)
	_light(Vector3(-29,55,0),Color("#cddaff"),.44,false)
	viewport.add_child(terrain)
	rig.foot_ik = Rig.FootIK.new(terrain.floor_at)
	viewport.add_child(rig)
	_frame()
	mouse_default_cursor_shape = Control.CURSOR_DRAG

func _light(tilt: Vector3, tint: Color, strength: float, shadows: bool) -> void:
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = tilt
	sun.light_color = tint
	sun.light_energy = strength
	sun.shadow_enabled = shadows
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	sun.directional_shadow_max_distance = 12.
	sun.shadow_bias = .022
	sun.shadow_normal_bias = .7
	viewport.add_child(sun)

func toggle_feet() -> void:
	feet_view = not feet_view
	if feet_view:
		_framing = Vector2(radius,height)
		radius = FEET.x
		height = FEET.y
	else:
		radius = _framing.x
		height = _framing.y
	_frame()

func select_surface(index: int) -> void:
	terrain.set_surface(index)
	_frame()

func _frame() -> void:
	var aim := Vector3.UP*height
	var side := Vector3.BACK.rotated(Vector3.UP,deg_to_rad(yaw))
	# Don't let the high side of the dial hide the feet when orbiting.
	var grade := rad_to_deg(atan(terrain.floor_at(side.x,side.z)))
	var offset := Vector3.BACK.rotated(Vector3.RIGHT,-deg_to_rad(maxf(pitch,grade+3.))).rotated(Vector3.UP,deg_to_rad(yaw))
	camera.position = aim + offset*radius
	camera.look_at(aim)

func snap(angle: String) -> void:
	yaw = ANGLES[angle]
	pitch = 10.
	radius = FEET.x if feet_view else 6.35
	height = FEET.y if feet_view else 1.21
	_frame()

func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseButton:
		if event.pressed:
			get_viewport().gui_release_focus()
			match event.button_index:
				MOUSE_BUTTON_WHEEL_UP: radius = maxf(2.,radius*.9)
				MOUSE_BUTTON_WHEEL_DOWN: radius = minf(9.,radius/.9)
				MOUSE_BUTTON_LEFT, MOUSE_BUTTON_RIGHT: _drag = event.button_index
		elif event.button_index == _drag:
			_drag = MOUSE_BUTTON_NONE
	elif event is InputEventMouseMotion and _drag != MOUSE_BUTTON_NONE:
		if not event.button_mask:
			_drag = MOUSE_BUTTON_NONE
		elif _drag == MOUSE_BUTTON_RIGHT:
			height = clampf(height+event.relative.y*.001*radius,.12,2.45)
		else:
			yaw = wrapf(yaw-event.relative.x*.35,-180.,180.)
			pitch = clampf(pitch+event.relative.y*.25,-3.,65.)
	else:
		return
	_frame()
	accept_event()

func update_pose(delta: float, settings: Dictionary) -> void:
	rig.gait = settings
	# Explorer passes world velocity through the inverse of its .76-scale body.
	var pace := speed * (.4 if mode == "Walk" else 1.) / Explorer.SIZE
	rig._pace = 0. if mode == "Stand" else pace
	rig._heading = Vector3.ZERO if mode == "Stand" else Vector3.BACK
	if playing:
		clock += delta*playback
		if mode != "Stand":
			phase = fposmod(phase+delta*playback*rig._stride_rate(0.)*smoothstep(0.,1.6,pace),1.)
	rig._phase = phase
	rig._wind = clock * (5.+smoothstep(3.6,8.,rig._pace))
	rig.animate(clock,0.,Vector3.BACK*rig._pace,0.,0.,0.,0.,0.,0.,view)
