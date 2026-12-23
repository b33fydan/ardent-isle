extends RefCounted
## The path sets the boom, tilt and lens. Conversation framing is temporary.
## The player keeps control of steering and the existing wall probes still apply.
## The desk edits absolute shot values. On the moving route each edit stores
## a trim relative to the framing at the Griffin's current location.
const CHANNELS := [
	["village_height", "Pivot height", .5, 5.5, .01, 1.97, " m"],
	["village_distance", "Camera distance", 2.25, 15., .05, 5.45, " m"],
	["village_angle", "Downward angle", -5., 52., .25, 5., "°"],
	["village_fov", "Field of view", 28., 95., .5, 59., "°"],
]
var base := Vector4(1.97, 5.45, 5., 59.)
var shot := Vector4(1.97, 5.45, 5., 59.)
var lateral := 1.22
var enabled := true
var weight := 0.0
var tilt := 0.0
var lens := 59.0
var optics: CameraAttributesPractical
var _lanterns: Array[MeshInstance3D] = []
var _bunting: Array[MeshInstance3D] = []
var listening := false
var conversation := 0.
var turn := 0.
var center := Vector3.ZERO
var _angle := 0.
var _across := Vector3.ZERO
var _ease := 0.


func greet(to_speaker: Vector3, heading: float) -> void:
	# Choose the nearer side of the line joining the two characters. Yaw on
	# the player stays intact, so ending a conversation restores their view.
	_across = to_speaker * .5
	var facing := angle_difference(heading, atan2(-to_speaker.x, -to_speaker.z))
	# A three-quarter view also keeps the stall posts out of the vendor's face.
	_angle = clampf(facing + (.81 if facing < 0. else -.81), -.93, .93)
	listening = true


func bind_lanterns(world: Node3D, names: Array[String]) -> void:
	_bunting.assign(world.find_children("Bunting*", "MeshInstance3D", true, false))
	for title in names:
		var hanging := world.find_child("Lantern" + title, true, false) as MeshInstance3D
		if hanging:
			_lanterns.append(hanging)


func clear_foreground(eye: Vector3, chest: Vector3) -> void:
	# Each light hangs from a long cord. Fade the cord as the camera goes
	# through it, without steering the player or moving a target mid-cast.
	for hanger in _lanterns:
		var diff := hanger.global_position - eye
		var fade := 1. - smoothstep(.85, 2.65, Vector2(diff.x, diff.z).length())
		_fade_lamp(hanger, fade)
	# High angles can put a string of flags across the Griffin. Measure where
	# the sight line passes the hanging paper so the posts can stay in place.
	var span := chest.z - eye.z
	for flags in _bunting:
		var center := flags.global_position
		var fraction := clampf((center.z-eye.z)/span, 0., 1.) if absf(span) > .001 else 0.
		var near := eye.lerp(chest, fraction)
		var middle := center.y - .35 + 1.1 * (1. - cos(minf(1.,absf(near.x)/9.7)*PI*.5))
		var gap := Vector2(near.z - center.z, near.y - middle).length()
		var obstructs := 1. - smoothstep(.78, 1.9, gap)
		var close := 1. - smoothstep(.6, 3.2, absf(eye.z - center.z))
		flags.transparency = maxf(obstructs, close)


func _fade_lamp(hanger: MeshInstance3D, fade: float) -> void:
	if hanger.transparency != fade:
		hanger.transparency = fade
		for piece in hanger.get_children():
			if piece is MeshInstance3D:
				piece.transparency = fade


func setup(camera: Camera3D) -> void:
	if RenderingServer.get_current_rendering_method() != "forward_plus":
		return
	optics = CameraAttributesPractical.new()
	optics.dof_blur_far_transition = 37.
	optics.dof_blur_near_distance = 1.8
	optics.dof_blur_near_transition = 1.6
	camera.attributes = optics


func value(index: int, settings: Dictionary) -> float:
	var row: Array = CHANNELS[index]
	var amount: float = settings[row[0]] if settings.village_fixed else base[index] + settings[row[0] + "_trim"]
	return clampf(amount, row[2], row[3])


func frame(back: Vector3, fov: float, z: float, side: float, zoom: float, dt: float,
		settings: Dictionary) -> Vector3:
	var along := -z
	# Give control back to the ridge rig well before the bridge warnings.
	var end := smoothstep(54., 72., along)
	weight = move_toward(weight, float(enabled), dt * 2.5)
	var mix := smoothstep(0., 1., weight) * (1. - end) * (1. - zoom)
	var square := smoothstep(0., 13., along)
	# Stay under the strings of flags. Once clear of the second line, crane
	# above the fork, then come down to meet the fruit pickers at eye level.
	var fork := smoothstep(31., 39., along) * (1. - smoothstep(41., 52., along))
	var market := smoothstep(4., 18., along) * (1. - smoothstep(20., 32., along))
	var fixed: bool = settings.get("village_fixed", false)
	lateral = settings.get("village_lateral", 1.22) if fixed else 1.22 + market * .34 - fork * .63
	var shoulder := lateral * side
	base = Vector4(1.97 + .13 * square + .46 * fork, 5.45 + square * 2.65 + fork * 2.15,
			3. + square * 1.75 + fork * 11. - settings.pitch, 59. - square * 11.5 - fork * 5.)
	shot = base
	if settings.has("village_fixed"):
		for i in CHANNELS.size():
			shot[i] = value(i, settings)
	_ease = move_toward(_ease, float(listening), dt * (1.35 if listening else 2.7))
	var pause := smoothstep(0.,1.,_ease)
	conversation = pause * mix
	turn = _angle * conversation
	center = _across * conversation
	tilt = mix * deg_to_rad(lerpf(shot.z + settings.pitch, 7., pause))
	lens = lerpf(fov, lerpf(shot.w, 46., pause), mix)
	if optics:
		optics.dof_blur_far_enabled = mix > .01
		optics.dof_blur_near_enabled = mix > .01
		optics.dof_blur_far_distance = lerpf(20. + fork * 5., 8., pause)
		optics.dof_blur_amount = mix * (.032 + .037 * fork + .042 * pause)
	var seat := Vector3(shoulder, shot.x, shot.y).lerp(Vector3(0,1.12,5.1), pause)
	return back.lerp(seat, mix)


func clear_lens() -> void:
	listening = false
	_ease = 0.
	for hanger in _lanterns:
		_fade_lamp(hanger, 0.)
	for flags in _bunting:
		flags.transparency = 0.
	if optics:
		optics.dof_blur_far_enabled = false
		optics.dof_blur_near_enabled = false
