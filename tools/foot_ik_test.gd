# godot --headless --fixed-fps 60 --script tools/foot_ik_test.gd -- --studio --field --weather --combat-01 --walk-studio
extends "res://tools/studio_test.gd"

# Heel and talon ends from griffin_model.py, measured after both knee solves.
const TIPS := [Vector3(0.,-.098,-.161),Vector3(0.,-.10,.27),Vector3(-.114,-.10,.24),Vector3(.114,-.10,.24)]

func gap(foot: Node3D, ground: Node3D) -> float:
	var lowest := INF
	for tip in TIPS:
		var p := foot.to_global(tip)
		lowest = minf(lowest,p.y-ground.floor_at(p.x,p.z))
	return lowest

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
	var field = studio.walk
	var hero = field.hero
	var recipe: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(e.Score.WALK_01))
	click(e.inspector._presets["Walk 01"].get_global_rect().get_center())
	var history: int = e.score.history.size()
	var left: Node3D = s.rig.left_foot
	var right: Node3D = s.rig.right_foot
	check(s.rig.foot_ik.enabled and s.terrain.surface==1,"starts with IK enabled on the incline")
	var original: Transform3D = s.camera.transform
	click(e._feet.get_global_rect().get_center())
	check(s.feet_view and s.radius<3.,"Feet close-up")
	e.seek(0.)
	await frames(3)
	var on: Transform3D = left.global_transform
	var lens: Transform3D = s.camera.transform
	click(e._ik.get_global_rect().get_center())
	await frames(3)
	var off: Transform3D = left.global_transform
	check(not s.rig.foot_ik.enabled and off.basis.y.is_equal_approx(Vector3.UP) and gap(left,s.terrain)<-.1,"off leaves the authored plant level")
	key(KEY_F7)
	await frames(3)
	check(on.is_equal_approx(left.global_transform) and lens==s.camera.transform and s.phase==0. and not s.playing,"F7 restores the corrected plant at the same pose and camera")
	click(e._feet.get_global_rect().get_center())
	check(s.camera.transform.is_equal_approx(original),"Feet restores the wide view")
	var normals := [Vector3.UP,Vector3.UP.rotated(Vector3.RIGHT,deg_to_rad(-18.)),
		Vector3.UP.rotated(Vector3.RIGHT,deg_to_rad(18.)),Vector3.UP.rotated(Vector3.BACK,deg_to_rad(15.))]
	for i in e._surfaces.size():
		click(e._surfaces[i].get_global_rect().get_center())
		await frames(2)
		check(s.terrain.surface==i and s.phase==0.,"switch to "+s.terrain.SURFACES[i]+" while paused")
		if i==0:
			check(left.global_transform.is_equal_approx(off),"flat ground preserves baseline")
		if i<normals.size():
			check(left.global_basis.y.angle_to(normals[i])<.001 and absf(gap(left,s.terrain))<.001,"planted talons match "+s.terrain.SURFACES[i])
		var clearance := INF
		var lift := 0.
		var hip_step := 0.
		var prev_y: float = s.rig._bones.Pelvis.position.y
		var baseline := true
		for tick in 48:
			s.phase = tick/48.
			s.update_pose(0.,recipe)
			var y: float = s.rig._bones.Pelvis.position.y
			hip_step = maxf(hip_step,absf(y-prev_y))
			prev_y = y
			for foot in [left,right]:
				var distance := gap(foot,s.terrain)
				clearance = minf(clearance,distance)
				lift = maxf(lift,distance)
			if i==0:
				var l := left.global_transform
				var r := right.global_transform
				s.rig.foot_ik.enabled = false
				s.update_pose(0.,recipe)
				baseline = baseline and left.global_transform.is_equal_approx(l) and right.global_transform.is_equal_approx(r) and is_equal_approx(s.rig._bones.Pelvis.position.y,y)
				s.rig.foot_ik.enabled = true
		if i==0:
			check(baseline,"Walk 01 hips and both feet match IK off across all 48 samples on flat ground")
		check(hip_step<.013,"smooth weight transfer on "+s.terrain.SURFACES[i])
		check(clearance>-.002 and lift>.07,"%s full cycle, minimum clearance %.4f m and peak %.3f m" % [s.terrain.SURFACES[i],clearance,lift])
		s.phase = 0.
	e.select_mode("Stand")
	e.toggle()
	await frames(3)
	check(absf(left.global_position.y-right.global_position.y)>.01,"uneven stance adjusts foot heights independently")
	check(left.global_basis.y.angle_to(right.global_basis.y)>.04,"uneven stance adjusts foot tilt independently")
	check(e.score.draft==recipe and e.score.history.size()==history,"no edits or undo entries from terrain and IK changes")
	key(KEY_F7)
	key(KEY_F6)
	await frames(18)
	check(not studio.posing and not hero.griffin.foot_ik.enabled and hero.griffin.gait==recipe,"F6 carries IK off and Walk 01 to Combat 01")
	var land = field.land
	hero.place(Vector3(10.25,land.floor_at(10.25,-29.55),-29.55),0.)
	await create_timer(.5).timeout
	var foot: Node3D = hero.griffin.left_foot
	check(foot.global_basis.y.normalized().angle_to(Vector3.UP)<.001,"hill with field IK off")
	key(KEY_F7)
	await frames(4)
	var normal: Vector3 = land.normal_at(foot.global_position.x,foot.global_position.z)
	check(normal.angle_to(Vector3.UP)>.15 and foot.global_basis.y.angle_to(normal)<.02 and absf(gap(foot,land))<.003,"scaled field rig plants on the actual hillside")
	Input.action_press("ui_up",.7)
	await create_timer(.8).timeout
	Input.action_release("ui_up")
	check(land.footprints._marks.any(func(mark): return mark.visible and mark.basis.y.angle_to(Vector3.UP)>.08),"walking on a hill leaves tilted footprints")
	await create_timer(.25).timeout
	key(KEY_SPACE)
	await create_timer(.16).timeout
	check(not hero.is_on_floor() and hero.griffin.foot_ik._anchors==[Vector3.INF,Vector3.INF],"jump releases the feet")
	await create_timer(1.).timeout
	check(hero.is_on_floor() and absf(gap(foot,land))<.004,"terrain contact returns after landing")
	key(KEY_SHIFT)
	await create_timer(.10).timeout
	check(hero.dodge>0. and hero.griffin.foot_ik._anchors==[Vector3.INF,Vector3.INF],"dodge releases terrain anchors")
	await create_timer(.65).timeout
	check(hero.dodge==0. and absf(gap(foot,land))<.004,"terrain contact returns after a dodge")
	key(KEY_F6)
	await frames(3)
	check(studio.posing and s.rig.foot_ik.enabled and s.terrain.surface==4 and e.score.draft==recipe,"field toggle returns to the same uneven preview")
	check(not FileAccess.file_exists(studio._walk_path) and not FileAccess.file_exists(studio.profile_path),"comparison leaves profiles untouched")
	studio.leave()
	await frames(4)
	for child in current_scene.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	current_scene.queue_free()
	await frames(3)
	OS.delay_msec(150)
	quit(1 if failed else 0)
