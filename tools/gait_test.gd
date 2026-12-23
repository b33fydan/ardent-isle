# godot --headless --script tools/gait_test.gd
extends SceneTree

const Rig := preload("res://ridge_griffin.gd")
const Gait := preload("res://studio/walk/gait.gd")
var rig := Rig.new()
var failed := false

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, label: String) -> void:
	if ok:
		print("PASS ", label)
	else:
		push_error(label)
		failed = true

func sample(phase: float, speed := 3.26) -> void:
	rig._phase = phase
	rig._pace = speed
	rig._heading = Vector3.BACK
	rig.animate(.45, 0., Vector3.BACK * speed, 0., 0., 0., 0., 0., 0.)

func snapshot() -> Array[Transform3D]:
	var result: Array[Transform3D] = []
	for bone in rig._bones.values():
		result.append(bone.transform)
	return result

func matches(reference: Array[Transform3D]) -> bool:
	var pose := snapshot()
	for i in pose.size():
		if not pose[i].is_equal_approx(reference[i]):
			return false
	return true

func run() -> void:
	root.add_child(rig)
	var neutral := true
	for phase in [0., .17, .57, .89]:
		rig.gait = {}
		sample(phase)
		var original := snapshot()
		rig.gait = Gait.defaults()
		sample(phase)
		neutral = neutral and matches(original)
	check(neutral, "neutral profile reproduces the original stride")
	var original_rate := rig._stride_rate(0.)
	rig.gait.cadence = 75.
	check(is_equal_approx(rig._stride_rate(0.), .75 * original_rate), "cadence adjusts live cycle rate")
	rig.gait.stance = 115.
	sample(.02)
	var ankle := rig.left_foot.global_position
	sample(.22)
	var travel := ankle.z - rig.left_foot.global_position.z
	check(is_equal_approx(ankle.y, rig.SOLE) and absf(travel - .2 * rig._pace / rig._stride_rate(0.)) < .001,
		"planted foot cancels ground travel through a slow, long contact")
	rig.gait = Gait.defaults()
	sample(.25, 0.)
	var blade := rig.quill.global_basis
	var hand := rig.quill.global_position
	var toe := rig.left_foot.global_transform
	rig.gait.arm_r = 35.
	rig.gait.elbow_r = 25.
	rig.gait.crouch = 18.
	sample(.25, 0.)
	check(blade.is_equal_approx(rig.quill.global_basis) and hand.distance_to(rig.quill.global_position) > .2,
		"raising the sword hand preserves the Quill's orientation")
	check(toe.is_equal_approx(rig.left_foot.global_transform), "crouch keeps the idle foot planted")
	var responsive := true
	for channel in Gait.ranges():
		if channel == "cadence":
			continue
		rig.gait = Gait.defaults()
		sample(.16)
		var normal := snapshot()
		rig.gait[channel] = Gait.ranges()[channel].y
		sample(.16)
		if matches(normal):
			push_error(channel)
			responsive = false
	check(responsive, "every pose and stride slider reaches the rig")
	var valid := true
	var bounds := Gait.ranges()
	for i in 3:
		for channel in bounds:
			rig.gait[channel] = bounds[channel][mini(i,1)]
		if i == 2:
			rig.gait.cadence = 70.
			rig.gait.crouch = 0.
			rig.gait.bounce = 0.
		for pace in [0., 3.26, 8.16]:
			for step in 40:
				sample(step / 40., pace)
				var planted := rig.left_foot if step < 20 else rig.right_foot
				if step % 20 == 0 and absf(planted.global_position.y - rig.SOLE) > .001:
					print("plant error ", i, " ", pace, " ", step, " ", planted.global_position)
					valid = false
				valid = valid and rig.tip().is_finite() and rig.left_foot.global_transform.is_finite() \
					and rig.right_foot.global_transform.is_finite()
	check(valid, "limits keep the legs finite and contacts grounded across idle, walk and run")
	rig.gait = Gait.defaults()
	sample(.0)
	var lean: float = rig._bones.Chest.rotation.x
	rig.gait.keyed = true
	rig.gait.beat0_lean = 16.
	sample(.0)
	var keyed := snapshot()
	check(is_equal_approx(rig._bones.Chest.rotation.x, lean + deg_to_rad(16.)) and rig.gait.lean == 0.,
		"keyed posture leaves the original settings intact")
	sample(.5)
	for i in 60:
		sample(.0)
	check(matches(keyed), "repeated sampling is stable while paused")
	rig.free()
	quit(int(failed))
