extends Node3D
## Isolated Studio viewport. The three desk buttons share the same positions
## as the village destinations, with field-specific names and spawn points.
const LABELS := {"Cottage":"Sparring", "Market":"River", "Orchard":"Hilltop"}
const SPOTS := {"Cottage":Vector2.ZERO, "Market":Vector2(2.2,-8.8), "Orchard":Vector2(10,-38)}
const PROFILE := "res://studio/field/griffin_field.json"
const COMBAT_PROFILE := "res://studio/field/combat-01.json"
const COMBAT_RAIN := "res://studio/field/combat-01-rain.json"
const SHADOW_SETTING := "rendering/lights_and_shadows/directional_shadow/soft_shadow_filter_quality"
var land := preload("res://studio/field/landscape.gd").new()
var hero := preload("res://studio/field/duelist.gd").new()
var target := preload("res://studio/field/sentry.gd").new()
var combo := preload("res://studio/field/combo.gd").new()
var hud := CanvasLayer.new()
var overlay := preload("res://studio/field/readout.gd").new()
var steps := preload("res://studio/weather/footsteps.gd").new()
var chaff := preload("res://studio/field/chaff.gd").new()
var _wing := AudioStreamPlayer.new()
var _side := 1.
var _stride_from := Vector3.INF
var _scuff := Vector3.INF
var _prefer_ultra := true
var rain_filter_active := false


func apply_weather(settings: Dictionary) -> void:
	land.weather(settings.wind,settings.rain,settings.cover)
	chaff.air = settings.wind
	chaff.snow = settings.cover
	_set_rain_filter(_prefer_ultra and settings.rain > 0.)


func toggle_rain_shadows() -> void:
	_prefer_ultra = not _prefer_ultra
	_set_rain_filter(_prefer_ultra and steps.rain > 0.)


func shadow_label() -> String:
	return "Ultra" if rain_filter_active else "Original"


func _set_rain_filter(enabled: bool) -> void:
	# The filter is renderer-wide. Only borrow it for wet Quill Field, and
	# restore the project's quality before another scene takes over.
	if enabled == rain_filter_active:
		return
	rain_filter_active = enabled
	var quality: RenderingServer.ShadowQuality = ProjectSettings.get_setting_with_override(SHADOW_SETTING)
	RenderingServer.directional_soft_shadow_filter_set_quality(
			RenderingServer.SHADOW_QUALITY_SOFT_ULTRA if enabled else quality)


func _exit_tree() -> void:
	_set_rain_filter(false)


func _ready() -> void:
	add_child(land)
	add_child(hero)
	hero.set_griffin(true)
	hero.griffin.foot_ik = hero.griffin.FootIK.new(land.floor_at,hero)
	hero.set_process_unhandled_input(false)
	hero.view.lock_mouse = true
	hero.collision_mask |= 8
	hero.opponent = target
	hero.camera.make_current()
	target.position = Vector3(.84,0.,-1.42)
	add_child(target)
	combo.hero = hero
	combo.target = target
	combo.wind = land.wind
	add_child(combo)
	hero.dodged.connect(combo.reset)
	add_child(hud)
	hud.add_child(overlay)
	overlay.bind_field(hero,combo)
	add_child(steps)
	add_child(chaff)
	add_child(_wing)
	_wing.stream = preload("res://audio/wing.wav")
	_wing.volume_db = -15.
	hero.stepped.connect(_footfall.bind(1.))
	hero.landed.connect(_footfall.bind(1.7))
	hero.stepped.connect(_print_step)
	hero.landed.connect(_print_landing)
	hero.leapt.connect(_wing.play)
	hero.dodged.connect(_footfall.bind(1.36))
	combo.cut_air.connect(_begin_cut)
	combo.swept.connect(_blade_wake)


func _begin_cut(strike: int) -> void:
	land.ground_cover.litter.begin_cut()
	_scuff = Vector3.INF
	if hero.is_on_floor():
		_scatter(1.15+.4*strike,hero.drawn_at-hero.body.global_basis.z*.1)


func _blade_wake(strike: int, old_hilt: Vector3, old_tip: Vector3, hilt: Vector3, tip: Vector3) -> void:
	if not hero.is_on_floor() or hero.drawn_at.y<land.LEVEL:
		return
	# The same swept segment as the visible ribbon, including missed cuts.
	# Interpolate across long frames to avoid skipping the middle of the arc.
	var sweep := tip-old_tip
	var direction := Vector3(sweep.x,0.,sweep.z).normalized()
	if strike==3:
		direction = (direction*.35+hero.body.global_basis.z.normalized()).normalized()
	var steps_in_arc := maxi(1,ceili(sweep.length()/.29))
	for i in range(1,steps_in_arc+1):
		var t := float(i)/steps_in_arc
		var a := old_hilt.lerp(hilt,t)
		var b := old_tip.lerp(tip,t)
		land.ground_cover.litter.sweep(a,b,direction,1.83 if strike==3 else 1.52,strike)
		var cut := a.lerp(b,.78)
		var ground := land.floor_at(cut.x,cut.z)
		if ground<land.LEVEL or cut.y-ground>1.19:
			continue
		cut.y = ground
		if cut.distance_squared_to(_scuff)<.36:
			continue
		var soil := land.ground_cover.soil_at(cut.x,cut.z)
		if soil>.24:
			_scuff = cut
			land.press(cut,true)
			chaff.burst(cut+Vector3.UP*.025,-direction*5.,false,1.55 if strike==3 else .92,soil)


func _footfall(weight: float) -> void:
	_side = -_side
	var contact := hero.drawn_at + hero.body.global_basis.x.normalized()*.15*_side
	var depth := _scatter(weight,contact)
	if depth<=0.:
		var drive := Vector3(hero.velocity.x,0.,hero.velocity.z).normalized()
		land.ground_cover.litter.sweep(contact,contact,drive*.44,weight*clampf(hero.pace/6.2,.48,1.25))
	steps.plant(maxf(hero.pace,6. if weight>1. else 0.),depth,weight)


func _print_step() -> void:
	var rig := hero.griffin
	var foot := rig.left_foot if rig.foot_beat()==0 else rig.right_foot
	# The step signal follows the leg solve, before the body is moved to
	# this frame's interpolated position.
	land.footprints.plant(hero.drawn_at + (foot.global_position-hero.body.global_position),foot.global_basis.z)


func _print_landing() -> void:
	# Landing is emitted by physics while the previous pose is still aloft.
	for foot in [hero.griffin.left_foot,hero.griffin.right_foot]:
		land.footprints.plant(hero.global_position + (foot.global_position-hero.body.global_position),foot.global_basis.z)


func _scatter(weight: float, at: Vector3) -> float:
	at.y = land.floor_at(at.x,at.z)
	var depth := land.LEVEL-at.y
	if depth>0.:
		at.y = land.LEVEL
	else:
		land.press(at)
	var speed := hero.velocity
	speed.y = 0.
	chaff.burst(at+Vector3.UP*.025,speed,depth>0.,weight,land.ground_cover.soil_at(at.x,at.z))
	return depth


func _process(_dt: float) -> void:
	combo.guide_strike()
	# Sweep between plants as well, especially through a fast dodge. A jump
	# or teleport should never clear the strip of ground underneath it.
	var here := hero.drawn_at
	var gap := here.distance_to(_stride_from)
	if not hero.is_on_floor() or here.y<land.LEVEL:
		_stride_from = Vector3.INF
	elif gap>1.25 or hero.pace<.25:
		_stride_from = here
	elif gap>.16:
		var drive := (here-_stride_from).normalized()
		land.ground_cover.litter.sweep(_stride_from,here,drive*.48,clampf(hero.pace/7.,.28,1.18))
		_stride_from = here
	steps.brush(_dt,hero.pace,hero.is_on_floor(),land.LEVEL-hero.drawn_at.y)
	land.water.set_shader_parameter("walker",hero.drawn_at)
	target.clear_view(hero.camera.global_position,hero.drawn_at+Vector3.UP)
	land.clear_view(hero.camera.global_position,hero.drawn_at+Vector3.UP)


func visit(stop: String) -> void:
	combo.reset()
	hero.griffin.foot_ik.reset()
	chaff.clear()
	_stride_from = Vector3.INF
	land.ground_cover.litter.reset()
	land.clear_tracks()
	target.reset()
	hero.shake = 0.
	hero.focus = false
	hero.frozen = false
	var p: Vector2 = SPOTS[stop]
	hero.place(Vector3(p.x,land.floor_at(p.x,p.y),p.y),PI-.22 if stop=="Orchard" else 0.)


func area() -> String:
	return "Cottage" if hero.drawn_at.z > -7. else ("Market" if hero.drawn_at.z > -30. else "Orchard")


func handle_key(event: InputEventKey) -> bool:
	match event.keycode:
		KEY_SHIFT, KEY_SPACE:
			hero._unhandled_input(event)
		KEY_F:
			combo.attack(true)
		KEY_C:
			hero.village_camera.enabled = not hero.village_camera.enabled
		KEY_E, KEY_X:
			pass
		_:
			return false
	return true


func silence() -> void:
	_set_rain_filter(false)
	process_mode = Node.PROCESS_MODE_DISABLED
	for voice in find_children("*","AudioStreamPlayer",true,false):
		voice.stop()
