extends Node3D

# Direction in bird-local, level space. The fog bands and shadow rays stay
# parallel while the phoenix banks and turns.
const RAY := Vector3(-.64, -1.0, .65)
var beam := DirectionalLight3D.new()
var mist := FogVolume.new()
var env: Environment

func setup(environment: Environment) -> void:
	env = environment
	env.volumetric_fog_density = 0
	env.volumetric_fog_length = 32.0
	env.volumetric_fog_detail_spread = 1.0
	env.volumetric_fog_anisotropy = .4
	env.volumetric_fog_ambient_inject = 0
	env.volumetric_fog_gi_inject = 0
	env.volumetric_fog_temporal_reprojection_amount = .62
	var haze := ShaderMaterial.new()
	haze.shader = preload("res://wing_mist.gdshader")
	haze.set_shader_parameter("ray", RAY)
	mist.material = haze
	mist.size = Vector3(34, 24, 20)
	add_child(mist)
	beam.light_color = Color("#ffab2a")
	beam.light_bake_mode = Light3D.BAKE_DISABLED
	beam.light_indirect_energy = 0
	# Cast shadows into the mist without adding another surface or sky light.
	beam.light_cull_mask = 0
	beam.shadow_enabled = true
	beam.shadow_blur = .4
	beam.directional_shadow_max_distance = 34
	beam.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	beam.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	add_child(beam)
	set_enabled("--shafts" in OS.get_cmdline_user_args())

func set_enabled(enabled: bool) -> void:
	visible = enabled
	env.volumetric_fog_enabled = enabled

func follow(bird: Node3D, near_pass: float) -> void:
	if not visible:
		return
	var front := bird.basis.z.slide(Vector3.UP).normalized()
	mist.position = bird.position
	mist.look_at(mist.position - front)
	beam.look_at(beam.position + mist.basis * RAY)
	# Protect the dodge markings as the phoenix crosses the camera.
	beam.light_volumetric_fog_energy = 325.0 * (1.0 - .97 * near_pass)
