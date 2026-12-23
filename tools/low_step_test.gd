# godot --headless --fixed-fps 60 --script tools/low_step_test.gd -- --studio --field --weather --combat-01 --walk-studio
extends "res://tools/studio_test.gd"

# Compare the solved knees (shin origins), not just the input ankle curve.
func measure(stage, leg: String, enabled: bool) -> Vector4:
	var rig = stage.rig
	rig.low_step = enabled
	var hip: Node3D = rig._bones["Thigh"+leg]
	var knee: Node3D = rig._bones["Shin"+leg]
	var ankle: Node3D = rig._bones["Foot"+leg]
	var bottom := INF
	var top := -INF
	var angle := -INF
	var high := -INF
	var reach := 0.
	var at := 0.
	for sample in 240:
		stage.phase = fposmod(sample/240.+(.5 if leg=="R" else 0.),1.)
		stage.update_pose(0.,rig.gait)
		var femur := knee.global_position-hip.global_position
		bottom = minf(bottom,knee.global_position.y)
		top = maxf(top,knee.global_position.y)
		angle = maxf(angle,rad_to_deg(atan2(femur.z,-femur.y)))
		if ankle.global_position.y > high:
			high = ankle.global_position.y
			reach = ankle.global_position.z
			at = sample/240.
	return Vector4(angle,(top-bottom)*stage.Explorer.SIZE,reach,at)

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(23)
	if not studio or not studio.posing:
		push_error("Expected --studio --field --weather --combat-01 --walk-studio")
		quit(1)
		return
	var e = studio.walk_editor
	var s = e.stage
	e.inspector._style("Walk 01")
	var recipe: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(e.Score.WALK_01))
	var history: int = e.score.history.size()
	e.select_surface(0)
	e.seek(.83)
	await frames(3)
	var rig = s.rig
	var lens: Transform3D = s.camera.transform
	var knee: Node3D = rig._bones.ShinL
	var height: float = knee.global_position.y
	var wing: Transform3D = rig._bones.WingL.global_transform
	var quill: Transform3D = rig.quill.global_transform
	check(rig.low_step and rig.foot_ik.enabled,"low step and IK start enabled")
	click(e._step.get_global_rect().get_center())
	await frames(2)
	check(not rig.low_step and knee.global_position.y>height+.075,"button recalls the higher Walk 01 knee at the same phase")
	check(s.phase==.83 and s.camera.transform==lens and not s.playing,"comparison preserves paused pose and camera")
	check(wing.is_equal_approx(rig._bones.WingL.global_transform) and quill.is_equal_approx(rig.quill.global_transform),"wing and Quill pose stay intact")
	key(KEY_F8)
	await frames(2)
	check(rig.low_step and is_equal_approx(height,knee.global_position.y),"F8 restores the lower step")
	for leg in ["L","R"]:
		var before := measure(s,leg,false)
		var after := measure(s,leg,true)
		print("Leg ",leg,"  [peak degrees, knee travel m, forward reach at peak ankle, phase]  ",before," -> ",after)
		check(before.x>55. and after.x<49. and after.y<before.y*.75,leg+" knee lift is reduced")
		check(after.z<-.15 and after.w>.54 and after.w<.67,leg+" heel peaks behind the hips before passing")
	for mode in ["Stand","Run"]:
		s.mode = mode
		var same := true
		for tick in 48:
			s.phase = tick/48.
			rig.low_step = false
			s.update_pose(0.,recipe)
			var left: Transform3D = rig.left_foot.global_transform
			var right: Transform3D = rig.right_foot.global_transform
			rig.low_step = true
			s.update_pose(0.,recipe)
			same = same and left.is_equal_approx(rig.left_foot.global_transform) and right.is_equal_approx(rig.right_foot.global_transform)
		check(same,mode+" keeps both original foot paths")
	e.select_mode("Walk")
	e.seek(.35)
	key(KEY_F7)
	await frames(2)
	check(rig.low_step and not rig.foot_ik.enabled,"F7 terrain and F8 step controls are independent")
	key(KEY_F7)
	key(KEY_F8)
	key(KEY_F6)
	await frames(12)
	var hero = studio.walk.hero
	check(not studio.posing and not hero.griffin.low_step and hero.griffin.foot_ik.enabled,"F6 carries the baseline into the field")
	# Give the pose speed filter time to settle before comparing steady rates.
	hero.place(Vector3(-2.,studio.walk.land.floor_at(-2.,3.),3.),0.)
	Input.action_press("ui_up",.7)
	await create_timer(1.).timeout
	var speed: float = hero.pace
	var rate: float = hero.griffin._stride_rate(0.)
	key(KEY_F8)
	await create_timer(.35).timeout
	Input.action_release("ui_up")
	print("Speed and cycles/s ",speed," ",rate," -> ",hero.pace," ",hero.griffin._stride_rate(0.))
	check(hero.griffin.low_step and hero.griffin.foot_ik.enabled and hero.griffin.gait==recipe,"field toggle keeps IK and the active recipe")
	check(is_equal_approx(speed,studio.s.forward*.4) and is_equal_approx(speed,hero.pace)
			and is_equal_approx(rate,hero.griffin._stride_rate(0.)),"field speed and cadence stay constant")
	key(KEY_F6)
	await frames(3)
	check(studio.posing and s.rig.low_step and e.score.draft==recipe and e.score.history.size()==history,"return with new step, saved settings and undo history intact")
	check(not FileAccess.file_exists(studio._walk_path) and not FileAccess.file_exists(studio.profile_path),"A/B comparison leaves profiles alone")
	studio.leave()
	await frames(4)
	for child in current_scene.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	current_scene.queue_free()
	await frames(3)
	OS.delay_msec(160)
	quit(1 if failed else 0)
