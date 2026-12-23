extends Node3D
## Only the Studio's isolated viewport owns this rig. A camera environment
## overrides the scene sky while the mixer is active. Originals stay intact.
const Profiles := preload("res://studio/profiles.gd")
const CONTACT := preload("res://studio/weather/footsteps.gd")
const SKY := preload("res://studio/weather/sky.gdshader")
const FALL := preload("res://studio/weather/fall.gdshader")
const HEAT := preload("res://studio/weather/mirage.gdshader")
const HOURS := {"Dawn":6.25,"Day":12.,"Dusk":18.5,"Night":23.}
const LABELS := {"hour":"Time of day","rain":"Rain","snow":"Snowfall","cover":"Snow cover",
	"fog":"Fog","wind":"Wind","mirage":"Heat mirage","dof":"Depth of field","rustle":"Grass rustle"}
const DEFAULTS := {"hour":12.,"rain":0.,"snow":0.,"cover":0.,"fog":0.,"wind":.33,
	"mirage":0.,"dof":0.,"rustle":.72,"original":true}
const RECIPES := {
	"Honey": {"hour":6.25,"wind":.42,"fog":.16,"dof":.28,"rustle":.85},
	"Squall": {"hour":18.5,"wind":.87,"rain":.82,"fog":.45,"dof":.22,"rustle":.8},
	"Frost": {"hour":23.,"wind":.29,"snow":.81,"cover":.86,"fog":.17,"dof":.26},
	"Heatwave": {"hour":14.,"wind":.14,"mirage":.86,"dof":.13,"rustle":.88}
}
# The morning and evening have distinct colour paths. Values are the top
# of the sky, horizon, distant haze, sun, ambient fill and two light energies.
const PALETTE := [
	[0., "101839","42559a","657ac0","bddbff","879ddc",.30,.74,.32],
	[4., "101839","42559a","657ac0","bddbff","879ddc",.30,.74,.32],
	[5.35,"403b85","f18472","bf8eab","ffbba0","b6b1fc",.43,.97,.34],
	[6.25,"5492bd","ffbe79","ffd89d","ffb366","e3d8e7",.54,2.02,.37],
	[9., "367cb9","e4f4ed","c6e6ea","ffdfa6","deebff",.62,1.65,.39],
	[14., "286bb2","dbf3ff","c0e2e9","ffe1a7","d7edff",.62,1.55,.4],
	[17., "6580b5","ffc46d","f5bd82","ffbd65","e3d2e4",.59,1.88,.42],
	[18.5,"573b89","ff7953","f78d75","ff8040","b8aced",.53,2.26,.45],
	[19.5,"282764","c25380","aa6798","db8aff","9897ed",.33,.97,.34],
	[21., "101839","42559a","657ac0","bddbff","879ddc",.30,.74,.32],
	[24., "101839","42559a","657ac0","bddbff","879ddc",.30,.74,.32]
]
var mix := DEFAULTS.duplicate()
var store: Profiles
var recipe := ""
var _cam: Camera3D
var _actor: Node3D
var _level: Node
var _env: Environment
var _sky := ShaderMaterial.new()
var _lens := CameraAttributesPractical.new()
var _sun: DirectionalLight3D
var _rim: DirectionalLight3D
var _initial: Array = []
var _rain: MultiMeshInstance3D
var _snow: MultiMeshInstance3D
var _veil := MeshInstance3D.new()
var _heat := ShaderMaterial.new()
var _rain_bed: AudioStreamPlayer
var _drift := 0.
var _focus := 0.
var _sun_color: Color
var _sun_energy := 0.
var _rim_color: Color
var _rim_energy := 0.


func _ready() -> void:
	process_priority = 6
	_sky.shader = SKY
	_rain = _precipitation(41200,false)
	_snow = _precipitation(12600,true)
	_heat.shader = HEAT
	var quad := QuadMesh.new()
	quad.size = Vector2(2.,2.)
	_veil.mesh = quad
	_veil.material_override = _heat
	_veil.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_veil.extra_cull_margin = 100.
	_veil.visible = false
	add_child(_veil)
	_rain_bed = CONTACT.loop(preload("res://studio/weather/rainfall.wav"))
	add_child(_rain_bed)


func configure(path: String, start_weather: bool) -> void:
	var ranges := {}
	for k in LABELS:
		ranges[k] = Vector2(0.,23.99 if k=="hour" else 1.)
	store = Profiles.new(DEFAULTS,ranges,path)
	if start_weather:
		if FileAccess.file_exists(path):
			mix = store.current.duplicate()
		else:
			preset("Honey")


func bind(scene: Node, hero: Node3D, camera: Camera3D) -> void:
	_level = scene
	_actor = hero
	_cam = camera
	_focus = 0.
	var holder := scene.find_children("*","WorldEnvironment",true,false)[0] as WorldEnvironment
	_env = holder.environment.duplicate() as Environment
	_env.sky = Sky.new()
	_env.sky.sky_material = _sky
	_env.reflected_light_source = Environment.REFLECTION_SOURCE_DISABLED
	var lights := scene.find_children("*","DirectionalLight3D",true,false)
	_sun = lights[0]
	_rim = lights[1]
	_initial = [_sun.rotation,_sun.light_color,_sun.light_energy,_rim.rotation,_rim.light_color,_rim.light_energy]
	apply()


func unbind() -> void:
	_cam.attributes = null
	_cam.environment = null
	_restore_lights()
	_cam = null
	_level = null
	_actor = null


func _restore_lights() -> void:
	_sun.rotation = _initial[0]
	_sun.light_color = _initial[1]
	_sun.light_energy = _initial[2]
	_rim.rotation = _initial[3]
	_rim.light_color = _initial[4]
	_rim.light_energy = _initial[5]


func _precipitation(amount: int, flakes: bool) -> MultiMeshInstance3D:
	var node := MultiMeshInstance3D.new()
	node.multimesh = MultiMesh.new()
	node.multimesh.transform_format = MultiMesh.TRANSFORM_3D
	node.multimesh.mesh = QuadMesh.new()
	node.multimesh.instance_count = amount
	node.custom_aabb = AABB(Vector3.ONE*-24.,Vector3.ONE*48.)
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var m := ShaderMaterial.new()
	m.shader = FALL
	m.set_shader_parameter("snow",flakes)
	node.material_override = m
	node.visible = false
	add_child(node)
	return node


func adjust(key: String, value: float) -> void:
	mix[key] = value
	if key != "rustle":
		mix.original = false
	recipe = ""
	apply()


func preset(which: String) -> void:
	mix = DEFAULTS.duplicate()
	recipe = which
	if RECIPES.has(which):
		mix.merge(RECIPES[which],true)
		mix.original = false
	apply()


func recall() -> void:
	mix = store.current.duplicate()
	recipe = ""
	apply()


func save_mix() -> bool:
	var previous := store.current
	store.current = mix.duplicate()
	if store.persist():
		return true
	store.current = previous
	return false


func apply() -> void:
	if not _cam:
		return
	_level.steps.rustle = mix.rustle
	_level.steps.cover = mix.cover
	_level.steps.rain = mix.rain
	_level.apply_weather(mix)
	if mix.original:
		_restore_lights()
		_cam.environment = null
	else:
		_palette()
		_cam.environment = _env
	_rain.visible = mix.rain>0.
	_snow.visible = mix.snow>0.
	_rain.multimesh.visible_instance_count = roundi(_rain.multimesh.instance_count*mix.rain)
	_snow.multimesh.visible_instance_count = roundi(_snow.multimesh.instance_count*mix.snow)
	for layer in [_rain,_snow]:
		layer.material_override.set_shader_parameter("air",mix.wind)
	_veil.visible = mix.mirage>0.
	_heat.set_shader_parameter("strength",mix.mirage)
	_lens.dof_blur_far_enabled = mix.dof>0.
	_lens.dof_blur_near_enabled = mix.dof>0.
	_lens.dof_blur_amount = .52*pow(mix.dof,1.48)
	_cam.attributes = _lens if mix.dof>0. else null
	if mix.rain>0. and not _rain_bed.playing:
		_rain_bed.play()


func _palette() -> void:
	var hour: float = mix.hour
	var index := 0
	while index<PALETTE.size()-2 and hour>PALETTE[index+1][0]:
		index += 1
	var a: Array = PALETTE[index]
	var b: Array = PALETTE[index+1]
	var t := smoothstep(a[0],b[0],hour)
	var overcast := clampf(mix.rain*.85+mix.snow*.51,0.,1.)
	var night := 1.-smoothstep(4.35,5.75,hour)+smoothstep(19.,21.,hour)
	var dusk := smoothstep(16.,19.,hour)
	var bearing := lerpf(.27,-.23,dusk)+night*.37
	var elev := lerpf(.16,.92,smoothstep(6.45,12.,hour)*(1.-smoothstep(14.,18.2,hour)))+.14*night
	var dir := Vector3(bearing,elev,-1.).normalized()
	var hues: Array[Color] = []
	for i in range(1,6):
		var c := Color(a[i]).lerp(Color(b[i]),t)
		hues.append(c.lerp(Color("8bafcb").lerp(Color("435876"),night),overcast*.72))
	for i in 4:
		_sky.set_shader_parameter(["zenith","horizon","haze","sun_tint"][i],hues[i])
	_sky.set_shader_parameter("night",night)
	_sky.set_shader_parameter("direction",dir)
	_sky.set_shader_parameter("air",mix.wind)
	_sky.set_shader_parameter("storm",overcast)
	_sky.set_shader_parameter("fog_amount",mix.fog)
	_env.ambient_light_color = hues[4]
	_env.ambient_light_energy = lerpf(a[6],b[6],t)*(1.+.32*overcast)
	_env.fog_enabled = true
	_env.fog_light_color = hues[2]
	_env.fog_light_energy = lerpf(.86,.24,night)
	_env.fog_sky_affect = .12*mix.fog
	_env.fog_density = .77+.23*mix.fog
	_env.fog_depth_begin = lerpf(15.,.65,sqrt(mix.fog))
	_env.fog_depth_end = lerpf(172.,24.,1.-pow(1.-mix.fog,2.65))
	_env.glow_intensity = lerpf(.82,1.09,night)
	_sun.look_at(_sun.global_position-dir,Vector3.UP)
	_rim.rotation_degrees = Vector3(-33,-26,0)
	_sun_color = hues[3]
	_sun_energy = lerpf(a[7],b[7],t)*(1.-.69*overcast)
	_rim_color = Color("c6e5ff").lerp(Color("a1bcff"),night)
	_rim_energy = lerpf(a[8],b[8],t)*(1.-.32*night)
	_lights()
	_snow.material_override.set_shader_parameter("tint",Color("f3fcff").lerp(Color("cce9ff"),night))
	_rain.material_override.set_shader_parameter("tint",Color("d7eeff").lerp(Color("95c1ff"),night))


func _lights() -> void:
	_sun.light_color = _sun_color
	_sun.light_energy = _sun_energy
	_rim.light_color = _rim_color
	_rim.light_energy = _rim_energy


func _process(dt: float) -> void:
	if not _cam:
		return
	if not mix.original and "stage" in _level:
		_lights() # The village re-lights the approach as the player climbs.
	if _rain_bed.playing:
		_rain_bed.volume_linear = lerpf(_rain_bed.volume_linear,mix.rain*.17,1.-exp(-dt*6.))
		if mix.rain==0. and _rain_bed.volume_linear<.0002:
			_rain_bed.stop()
	if _rain.visible or _snow.visible or _veil.visible:
		global_position = _cam.global_position
		_drift += dt*mix.wind
		for layer in [_rain,_snow]:
			if layer.visible:
				layer.material_override.set_shader_parameter("drift",_drift)
	if _cam.attributes or _veil.visible:
		var distance := maxf(1.,-_cam.to_local(_actor.global_position+Vector3.UP).z)
		_focus = lerpf(_focus,distance,1.-exp(-dt*13.)) if absf(_focus-distance)<2. else distance
		_heat.set_shader_parameter("focus_distance",_focus)
		_lens.dof_blur_far_distance = _focus+1.85
		_lens.dof_blur_far_transition = lerpf(21.,5.,mix.dof)
		_lens.dof_blur_near_distance = maxf(.3,_focus-1.45)
		_lens.dof_blur_near_transition = maxf(.2,_focus*.5)
