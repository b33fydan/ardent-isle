extends Node3D
## Preview lighting for the walkthrough: sky, fog, moonlight and the hero's fill.
## The reusable world carries none of this, so a host can bring its own.

const NIGHT := preload("res://isle_world/preview/night.gdshader")

var env := Environment.new()
var sky := ShaderMaterial.new()
var moon := DirectionalLight3D.new()
var rim := DirectionalLight3D.new()
var fill := OmniLight3D.new()
var shade := 0.0
## The Compatibility renderer, and so a browser build, draws the same scene
## darker than Forward+ and sinks dark paper to black. These, with a higher
## exposure and a gentler glow, lift it back toward the Forward+ picture.
## Forward+ and Mobile keep 1, 0 and 1.
var ambient_gain := 1.0
var sky_lift := 0.0
var fog_gain := 1.0
var _climb := 0.0
var _dawn := 0.0
var _vista := 0.0


func _ready() -> void:
	var holder := WorldEnvironment.new()
	sky.shader = NIGHT
	env.sky = Sky.new()
	env.sky.sky_material = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 4.0
	env.glow_enabled = true
	env.glow_intensity = 1.1
	env.glow_bloom = .04
	env.glow_hdr_threshold = 1.05
	var compatibility := RenderingServer.get_current_rendering_method() == "gl_compatibility"
	env.ssao_enabled = not compatibility
	env.ssao_radius = .6
	env.ssao_intensity = 2.2
	env.ssao_light_affect = .4
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_sky_affect = 0.0
	if compatibility:
		ambient_gain = 1.5
		sky_lift = .01
		fog_gain = 1.15
		env.tonemap_exposure = 1.6
		env.glow_intensity = .55
	holder.environment = env
	add_child(holder)
	moon.rotation_degrees = Vector3(-42, 26, 0)
	moon.light_color = Color("#b9c4ff")
	moon.shadow_enabled = true
	moon.directional_shadow_max_distance = 52
	moon.shadow_bias = .04
	add_child(moon)
	rim.rotation_degrees = Vector3(-15, 172, 0)
	rim.light_color = Color("#ff9d4d")
	add_child(rim)
	fill.light_color = Color("#ffe8b0")
	fill.omni_range = 4.6
	fill.shadow_enabled = false
	add_child(fill)
	_apply()


## How far up the route the hero is: 0 in the village, 1 at the summit.
func set_climb(amount: float) -> void:
	_climb = clampf(amount, 0.0, 1.0)
	_apply()


## The return shot from the summit needs its own fog range.
func set_vista(amount: float) -> void:
	_vista = clampf(amount, 0.0, 1.0)
	_apply()


func set_dawn(amount: float) -> void:
	_dawn = clampf(amount, 0.0, 1.0)
	_apply()


## The paper moon pales as the lights come back: 0 full, 1 gone.
func set_moonset(amount: float) -> void:
	sky.set_shader_parameter("moon_show", 1.0 - clampf(amount, 0.0, 1.0))


func follow(at: Vector3, heading: float) -> void:
	fill.position = at + Basis(Vector3.UP, heading) * Vector3(1.0, 3.2, 2.0)


func _apply() -> void:
	var warm := smoothstep(.45, 1.0, _climb)
	# Cooler moon shadows separate the amber stalls from the blue paper.
	# Ease back into the original lighting on the approach to the bridge.
	var night := 1. - smoothstep(.29, .41, _climb)
	env.ambient_light_color = Color("#9a8fe6").lerp(Color("#719ae2"), night).lerp(Color("#c2adff"), warm).lerp(Color("#ffd9c4"), _dawn * .5)
	env.ambient_light_energy = (.4 - .145 * night + .05 * warm + .22 * _dawn) * (1.0 - .45 * shade) * ambient_gain
	env.fog_light_color = Color("#3d2f8f").lerp(Color("#253c76"), night).lerp(Color("#613aa9"), warm).lerp(Color("#b06a9c"), _dawn * .6)
	env.fog_light_energy = (lerpf(.7, .82, warm) + .25 * _dawn) * fog_gain
	env.fog_depth_begin = lerpf(lerpf(20.0, 16.0, warm), 70.0, _vista)
	env.fog_depth_end = lerpf(lerpf(185.0, 120.0, warm), 520.0, _vista)
	env.fog_density = lerpf(.9, .62, _vista)
	moon.light_energy = (.74 - .23 * night - .2 * warm + .2 * _dawn) * (1.0 - .7 * shade)
	moon.light_color = Color("#b9c4ff").lerp(Color("#91baff"), night)
	rim.light_energy = .1 + .15 * night + 1.15 * warm
	fill.light_energy = 2.6 * (1.0 - _vista) * (1.0 - .4 * shade)
	sky.set_shader_parameter("ember", .32 + .68 * _climb)
	sky.set_shader_parameter("dawn", _dawn)
	sky.set_shader_parameter("lift", sky_lift)
