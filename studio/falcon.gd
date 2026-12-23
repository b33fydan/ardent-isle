extends Node3D

# The rig faces local +Z. The feet expose ankle pivots 10 cm above the sole.
const MODEL := preload("res://studio/falcon_model.glb")
const Accents := preload("res://studio/walk/accents.gd")
const FootIK := preload("res://studio/walk/foot_ik.gd")
const THIGH := .458
const SHIN := .456
const SOLE := .10

var left_foot: Node3D
var right_foot: Node3D
var foot_ik: FootIK
var low_step := false
# Only a rig bound to the walk editor receives a gait. Keep the source pose
# separate from its sampled offsets so scrubbing never changes the settings.
var gait := {}
var _sample := {}
var _targets: Array[Transform3D] = [Transform3D.IDENTITY, Transform3D.IDENTITY]
var _bones := {}
var _phase := 0.0
var _wind := 0.0
var _pace := 0.0
var _heading := Vector3.ZERO
var _probe := PhysicsRayQueryParameters3D.create(Vector3.ZERO, Vector3.DOWN, 1)

func _init(scene: PackedScene = MODEL) -> void:
	var model := scene.instantiate()
	add_child(model)
	for bone in model.find_children("*", "Node3D", true, false):
		_bones[bone.name] = bone
		if bone is GeometryInstance3D:
			bone.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	left_foot = _bones.FootL
	right_foot = _bones.FootR
	pose(0, 0, Vector3.ZERO, 0, 0, 0, 0, 0, 0)

func pose(t: float, delta: float, local_velocity: Vector3, lift: float, lean: float,
		aim: float, dodge: float, cast: float, land: float) -> void:
	var move := Vector3(local_velocity.x, 0, local_velocity.z)
	var air := smoothstep(0.0, .34, lift)
	var blend := 1.0 - exp(-18.0 * delta)
	_pace = lerpf(_pace, minf(move.length(), 10.0), blend)
	_heading = _heading.lerp(move.normalized(), blend)
	var walk := smoothstep(0.0, 1.6, _pace) * (1.0 - air) * (1.0 - dodge)
	var run := smoothstep(3.6, 8.0, _pace)
	var strafe := absf(_heading.x)
	var rate := _stride_rate(strafe)
	_phase = fposmod(_phase + delta * rate * walk, 1.0)
	_sample = Accents.sample(gait, _phase, walk)
	_wind = fposmod(_wind + delta * (5.0 + run), TAU)
	var support := (1. - air) * (1. - absf(dodge))
	var breath := sin(t * 2.8)
	_posture(walk, run, air, lean, aim, dodge, cast, land, breath, t, support)

	# Shorter stance at a sprint gives the foot time to swing forward.
	# Reduce the lateral stride on sidesteps so the two feet cannot cross.
	var stance := lerpf(.51, .265, run) - .075 * strafe
	var width := .179
	var toe := .1
	var clearance := 1.
	var adjust_hips := false
	if not _sample.is_empty():
		width += .01 * _sample.width * support
		toe += deg_to_rad(_sample.toe_out) * support
		clearance = _sample.lift * .01
		stance *= _sample.stance * .01
		# Match ground speed through contact even when a slower cadence
		# would require reaching farther than the leg allows.
		adjust_hips = _sample.stance != 100. or _sample.cadence != 100. or _sample.width != 0. \
			or _sample.bounce != 100. or _sample.sway != 100. or _sample.twist != 100.
		if adjust_hips:
			stance = minf(stance, .82 * rate / maxf(.01, _pace))
	var reach := minf(.41, _pace * stance / (2.0 * rate)) * walk
	var stride := _heading * reach
	stride.x = clampf(stride.x, -.14, .14)
	var follow_ground := foot_ik != null and foot_ik.begin(global_transform,lift,dodge)
	var grounded := foot_ik == null and lift == 0.0 and is_inside_tree() and Engine.is_in_physics_frame()
	var track := Vector3(width + .107 * dodge + .54 * absf(stride.x),0.,.035)
	# Fade the lower arc out before a run. Only a forward step rolls over
	# the front talon. A sidestep or a retreat needs its whole pad.
	var low := (1. - smoothstep(3.6,6.4,_pace)) * support if low_step else 0.
	var push := low * walk * smoothstep(.05,.32,stride.z) * minf(1.,clearance)
	if follow_ground:
		_bones.Pelvis.position.y -= foot_ik.support_drop(stride,track,push)
	for i in 2:
		var side := 1.0 if i == 0 else -1.0
		var tag := "L" if i == 0 else "R"
		var phase := fposmod(_phase + .5 * i, 1.0)
		var swing := clampf((phase - stance) / (1.0 - stance), 0.0, 1.0)
		var step := 1.0 - 2.0 * phase / stance if phase < stance else -cos(PI * swing)
		var swing_weight := sin(PI * swing) * walk
		var ankle := track * side + Vector3.UP * SOLE + stride * step
		var rise := (.146 + .149 * run) * swing_weight * clearance
		var pitch := .29 * swing_weight * minf(1., clearance)
		var pivot := Vector3.ZERO
		if low > 0. and walk > 0.:
			# Peel the heel off first, rotating around the planted middle
			# talon. As the ankle passes the hips it is already descending.
			var roll := .245 * push * smoothstep(.72,1.,phase/stance) * (1. - smoothstep(.09,.53,swing))
			var tip := Vector3(0.,-SOLE,.27)
			pivot = Basis(Vector3.UP,toe * side) * (tip - Basis(Vector3.RIGHT,roll) * tip)
			var arc := smoothstep(0.,.28,swing) * (1. - smoothstep(.28,1.,swing)) * walk
			var settle := smoothstep(.48,.84,swing) * (1. - smoothstep(.84,1.,swing))
			rise = lerpf(rise,.067 * arc * clearance,low)
			pitch = pitch * (1. - low) + roll - .042 * settle * push
			if swing > 0.:
				ankle += stride * ((_swing_path(swing,stance)-step) * low)
			# Keep the low swing aligned with the hill until the pad lands.
			swing_weight = lerpf(swing_weight,.20 * arc,low)
		ankle.y += rise + air * (.169 + side * .057)
		ankle.z += (.19 * air + .117 * dodge) * side
		var sole := Basis.from_euler(Vector3(pitch + .36 * air, toe * side, 0))
		if follow_ground:
			# Retain most of the low arc over a bump under the leading claws.
			var fit := foot_ik.fit(i,Transform3D(sole,ankle),SOLE,phase/stance,
					swing_weight,walk,pivot,.82 * rise * low)
			ankle = fit.origin
			sole = fit.basis
		elif low > 0.:
			ankle += pivot
		elif grounded:
			var surface := _slope(ankle)
			ankle.y += surface.origin.y
			sole = surface.basis * sole
		_targets[i] = Transform3D(sole, ankle)
		# Long or very wide steps can exceed the rig's physical reach.
		# Find a height that fits both legs before solving either knee.
		if (adjust_hips or follow_ground) and support > .99:
			var hip: Vector3 = _bones.Pelvis.transform * _bones["Thigh" + tag].position
			var offset := hip - ankle
			var span := THIGH + SHIN - .001
			if offset.length_squared() > span * span:
				var height := sqrt(maxf(0., span * span - offset.x * offset.x - offset.z * offset.z))
				_bones.Pelvis.position.y -= offset.y - height
		_upper_body(i, side, tag, walk, run, step, aim, air, cast, dodge, land, breath, lean)
	_leg("L", 1., _targets[0].origin, _targets[0].basis)
	_leg("R", -1., _targets[1].origin, _targets[1].basis)

# Walking.fbx reaches its rear limit just after toe-off and passes under
# the hip slightly beyond half swing. Match the speed of the planted foot
# at both joins, so the incoming talon is already sweeping back at contact.
func _swing_path(u: float, stance: float) -> float:
	const RELEASE := .09
	const CATCH := .022
	var speed := minf(2.2,2. * (1. - stance) / stance)
	if u < RELEASE:
		return -1. - speed * u * (1. - .5*u/RELEASE)
	if u > 1. - CATCH:
		return 1. + speed * (1.-u) * (1. - .5*(1.-u)/CATCH)
	var t := (u-RELEASE)/(1.-RELEASE-CATCH)
	t -= .4*t*t*(1.-t)*(1.-t)
	return lerpf(-1.-.5*speed*RELEASE,1.+.5*speed*CATCH,smoothstep(0.,1.,t))

func _posture(walk: float, run: float, air: float, lean: float, aim: float, dodge: float,
		cast: float, land: float, breath: float, t: float, support: float) -> void:
	var sway := sin(_phase * TAU) * walk
	var rise := cos(_phase * TAU * 2.0) * walk
	var shift := .033 * sway
	var tail := .15 * sway
	var down := 0.
	if not _sample.is_empty():
		shift *= _sample.sway * .01
		tail *= _sample.tail_sway * .01
		rise *= _sample.bounce * .01
		sway *= _sample.twist * .01
		down = .01 * _sample.crouch * support
	_bones.Pelvis.position = Vector3(shift, .95 - .045 * walk - .041 * rise - .168 * land - .22 * dodge - down, 0)
	_bones.Pelvis.rotation.y = -.087 * sway
	_bones.Chest.rotation = Vector3(
		.008 * breath + (.09 + .23 * run) * walk + .15 * land + .28 * dodge,
		.18 * sway - .27 * aim + .25 * cast,
		-.38 * lean + .028 * sway)
	_bones.Head.rotation = Vector3(
		-.033 - (.08 + .19 * run) * walk - .06 * breath - .12 * dodge,
		-.09 * sway + .26 * aim - .16 * cast + .085 * sin(t * 1.28) * (1.0 - aim),
		.23 * lean)
	_bones.Tail.rotation = Vector3(.19 * walk + .24 * air, tail + .17 * lean, .06 * sin(t * 3.2))
	if not _sample.is_empty():
		var posture := support * (1. - maxf(aim, cast))
		_bones.Chest.rotation.x += deg_to_rad(_sample.lean) * posture
		_bones.Head.rotation.x -= deg_to_rad(_sample.head_pitch) * posture
		_bones.Head.rotation.y += deg_to_rad(_sample.head_turn) * posture
		_bones.Tail.rotation.x += deg_to_rad(_sample.tail) * support

func _stride_rate(strafe: float) -> float:
	var rate := _base_rate(strafe)
	# Two footfalls per cycle. Keep at least 100 ms between contacts.
	return rate if gait.is_empty() else minf(5., rate * (gait.cadence * .01))

func _base_rate(strafe: float) -> float:
	return .96 + _pace * .222 + .35 * strafe

func _upper_body(i: int, side: float, tag: String, walk: float, run: float,
		step: float, aim: float, air: float, cast: float, dodge: float,
		land: float, breath: float, _lean: float) -> void:
	# Keep the casting hand outside the folded wing in shoulder view.
	var ready := maxf(aim, cast)
	var pump := (.53 + .37 * run) * walk * step * _heading.z
	var reach_angle := -.87 if i == 0 else -1.3
	var arm_yaw := -.52 * ready if i == 0 else -.27 * cast
	_bones["Arm" + tag].rotation = Vector3(
		lerpf(.17 + pump, reach_angle, ready) - .18 * cast,
		arm_yaw,
		side * (.254 + .17 * walk + .69 * air + .18 * dodge))
	_bones["Wrist" + tag].rotation.x = lerpf(
		-.45 - .83 * walk + .19 * pump, -.66, ready) + .42 * cast
	_bones["Wing" + tag].rotation = Vector3(
		.065 * breath + .081 * walk + .16 * air,
		side * (.045 * walk + .25 * air),
		side * (.022 * breath + .06 * walk + .94 * air + .24 * land - .08 * aim))
	for j in 6:
		var ripple := _wind - j * .89 + i * .72
		_bones["Silk%d_%d" % [i,j]].rotation = Vector3(
			.081 * sin(ripple), .063 * cos(ripple) + .058 * walk,
			.153 * sin(ripple - .42) - .014 + .026 * air)
# Probe only nearby course geometry. On an incline the ankle must sit one
# sole thickness above the plane along its normal, even when walking across it.
func _slope(ankle: Vector3) -> Transform3D:
	var at := to_global(Vector3(ankle.x, 0, ankle.z))
	_probe.from = at + Vector3.UP * .26
	_probe.to = at - Vector3.UP * .26
	var floor_hit := get_world_3d().direct_space_state.intersect_ray(_probe)
	if floor_hit.is_empty():
		return Transform3D.IDENTITY
	var normal: Vector3 = global_basis.transposed() * floor_hit.normal
	if normal.y > .9999 or normal.y < .75:
		return Transform3D.IDENTITY
	var offset := to_local(floor_hit.position).y
	# The stairs use a single smooth collision slope. Ease across each
	# visible nosing, keeping the talons level on the tread.
	var body: CollisionObject3D = floor_hit.collider
	var shape := body.shape_owner_get_shape(body.shape_find_owner(floor_hit.shape), 0)
	var rise: float = shape.get_meta("tread_rise", 0.0)
	if rise > 0:
		var steps := body.to_local(floor_hit.position).y / rise
		var fraction := steps - roundf(steps)
		offset += rise * (smoothstep(-.18, .12, fraction) - fraction)
		normal = Vector3.UP
	offset += SOLE * (1.0 / normal.y - 1.0)
	var tilt := Basis(Quaternion(Vector3.UP, normal))
	return Transform3D(tilt, Vector3.UP * clampf(offset, -.2, .28))

# Solve the knee from the hip and the foot target in model space. The front
# pole keeps both knees facing forward while strafing or reversing.
func _leg(tag: String, side: float, ankle: Vector3, sole: Basis) -> void:
	var pelvis: Node3D = _bones.Pelvis
	var thigh: Node3D = _bones["Thigh" + tag]
	var shin: Node3D = _bones["Shin" + tag]
	var foot: Node3D = _bones["Foot" + tag]
	var hip := pelvis.transform * thigh.position
	var axis := (ankle - hip).normalized()
	var span := clampf(hip.distance_to(ankle), .05, THIGH + SHIN - .0001)
	var along := (THIGH * THIGH - SHIN * SHIN + span * span) / (2.0 * span)
	var out := sqrt(maxf(0, THIGH * THIGH - along * along))
	var pole := Vector3(.16 * side, 0, 1).slide(axis).normalized()
	var knee := hip + axis * along + pole * out
	var top := _bone_basis(hip - knee)
	var bottom := _bone_basis(knee - (hip + axis * span))
	thigh.basis = pelvis.basis.transposed() * top
	shin.basis = top.transposed() * bottom
	foot.basis = bottom.transposed() * sole

func _bone_basis(up: Vector3) -> Basis:
	var y := up.normalized()
	var x := y.cross(Vector3.BACK).normalized()
	return Basis(x, y, x.cross(y))
