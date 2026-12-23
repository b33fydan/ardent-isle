extends "res://studio/falcon.gd"

const GRIFFIN := preload("res://studio/griffin_model.glb")
var _glass := ShaderMaterial.new()
var _spread := 0.0
var _fan := 0.0
var _shoulder := 0.0

func frame_wings(dt: float, settings: Dictionary, focus: float) -> void:
	# Fold the near wing away from the sight line. Leave both wings relaxed
	# while freely orbiting in Explore, and ease across shoulder swaps.
	var offset := lerpf(settings.offset, settings.aim_offset, focus)
	var amount := 1.0 - smoothstep(.85, 1.32, absf(offset))
	if settings.explore:
		amount *= focus
	_shoulder = lerpf(_shoulder, signf(offset) * amount, 1.0 - exp(-dt * 14.0))

func _init() -> void:
	super(GRIFFIN)
	_glass.shader = preload("res://studio/crystal_quill.gdshader")
	_bones.Vane.material_override = _glass
	_bones.Vane.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

func pose(t: float, delta: float, local_velocity: Vector3, lift: float, lean: float,
		aim: float, dodge: float, cast: float, land: float) -> void:
	# Lead with the shoulder, let the primaries follow and lag through touchdown.
	var target := smoothstep(.0, .54, lift) * (1.0 - aim)
	_spread = lerpf(_spread, target, 1.0 - exp(-delta * 14.))
	_fan = lerpf(_fan, _spread, 1.0 - exp(-delta * 16.))
	super.pose(t, delta, local_velocity, lift, lean, aim, dodge, cast, land)
	_bones.Tuft.rotation = Vector3(.12 * sin(t*3.4), .29 * sin(t*2.7), .17 * cos(t*2.8) + .32 * _fan)
	_glass.set_shader_parameter("pulse", cast)

func _upper_body(i: int, side: float, tag: String, walk: float, run: float,
		step: float, aim: float, air: float, cast: float, dodge: float,
		land: float, breath: float, lean: float) -> void:
	var swing := walk * step * _heading.z
	var posture := (1. - air) * (1. - absf(dodge)) * (1. - maxf(aim, cast))
	if not _sample.is_empty():
		swing *= _sample.swing * .01
	var arm: Node3D = _bones["Arm" + tag]
	var wrist: Node3D = _bones["Wrist" + tag]
	if i == 0:
		arm.rotation = Vector3(lerpf(.08 + (.46 + .33 * run) * swing, -.83, aim),
			-.38 * aim, .28 + .17 * walk + .73 * air + .22 * dodge)
		wrist.rotation.x = -.41 - .68 * walk + .31 * swing
	else:
		# Stabilize the feather in chest space as the elbow pumps. It dips below
		# the target line when aiming and sweeps forward with a practice cast.
		arm.rotation = Vector3(.08 + .32 * swing - .52 * aim - .72 * cast,
			.18 * aim, -.45 - .14 * walk - .24 * air)
		wrist.rotation.x = -.85 - .23 * walk + .08 * breath - .23 * cast
	if not _sample.is_empty():
		arm.rotation.x -= deg_to_rad(_sample.arm_l if i == 0 else _sample.arm_r) * posture
		wrist.rotation.x -= deg_to_rad(_sample.elbow_l if i == 0 else _sample.elbow_r) * posture
	if i == 1:
		var elevation := 1.06 + .035 * breath + .13 * walk + .09 * swing + .44 * aim - .52 * cast
		if not _sample.is_empty():
			elevation -= deg_to_rad(_sample.quill) * posture
		var direction := Basis(Vector3.UP, .14 + .32 * run + .36 * aim + .51 * cast)
		_bones.CrystalQuill.basis = (arm.basis * wrist.basis).transposed() * direction * Basis(Vector3.BACK, elevation)

	var beat := sin(_wind * 2.0)
	var tuck := maxf(aim * .35, .36 * maxf(0, -side * _shoulder) * (1. - _spread))
	_bones["Wing" + tag].rotation = Vector3(
		.036 * breath + .13 * walk + .24 * dodge + .085 * beat * _spread,
		side * (.10 * walk + 1.35 * tuck + .06 * dodge),
		side * (.027 * breath - .29 * _spread + .12 * land + .07 * tuck) - lean * .17)
	_bones["Fan" + tag].rotation = Vector3(
		.03 * sin(_wind + .55) + .15 * run + .23 * dodge,
		side * (.045 * breath + .16 * _fan),
		side * (.024 * sin(_wind) + .09 * walk + 1.38 * _fan + .18 * beat * _spread - tuck + .19 * land))
	if not _sample.is_empty():
		# The outer feathers trail the body bounce by a fraction of a step.
		var flutter := sin(_phase * TAU * 2. - .65) * walk * deg_to_rad(_sample.flutter)
		_bones["Wing" + tag].rotation.y += side * deg_to_rad(_sample.sweep) * posture
		_bones["Fan" + tag].rotation.z += side * (deg_to_rad(_sample.spread) + flutter) * posture
