# Run with --fixed-fps 60 --script tools/studio_test.gd
extends SceneTree

var studio
var failed := false
var path := "user://studio-ui-test-%s.json" % Crypto.new().generate_random_bytes(8).hex_encode()

func _initialize() -> void:
	root.child_entered_tree.connect(func(node):
		if node.has_signal("return_requested"):
			studio = node
			node.profile_path = path)
	run.call_deferred()

func check(ok: bool, what: String) -> void:
	if ok:
		print("PASS ",what)
	else:
		push_error(what)
		failed = true

func frames(n: int) -> void:
	for i in n:
		await process_frame

func key(code: Key) -> void:
	for down in [true,false]:
		var e := InputEventKey.new()
		e.keycode = code
		e.pressed = down
		root.push_input(e,true)

func mouse(point: Vector2, button: MouseButton, down: bool) -> void:
	var e := InputEventMouseButton.new()
	e.button_index = button
	e.pressed = down
	e.position = point
	root.push_input(e,true)

func click(point: Vector2) -> void:
	mouse(point,MOUSE_BUTTON_LEFT,true)
	mouse(point,MOUSE_BUTTON_LEFT,false)

func drag(point: Vector2, delta: Vector2, button: MouseButton) -> void:
	mouse(point,button,true)
	var e := InputEventMouseMotion.new()
	e.position = point+delta
	e.relative = delta
	e.screen_relative = delta
	root.push_input(e,true)
	mouse(point+delta,button,false)

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	var game = current_scene
	await frames(22)
	key(KEY_F)
	await frames(30)
	var before: int = game.lit
	var settings := [game.env.sdfgi_enabled,game.shafts.visible,game.contact.visible,game.env.ssao_enabled]
	key(KEY_F2)
	await frames(12)
	if not is_instance_valid(studio):
		push_error("No studio on F2")
		quit(1)
		return
	var frozen: float = game.clock
	var lens = studio.course.lens
	check(before == 1 and game.studio_active and not game.visible and studio.editing, "F2 suspends an encounter in progress")
	check(studio.viewport.world_3d != game.get_world_3d() and studio.course.motor.is_on_floor(), "isolated court with active physics")
	var griffin = studio.course.avatar.model
	check(studio.s.hero == "Griffin" and griffin.has_method("frame_wings"), "Griffin starts on court")
	var blade = griffin.find_child("CrystalQuill",true,false)
	check(blade.get_parent().name == "WristR" and blade.get_node("Vane").material_override is ShaderMaterial, "Crystal Quill follows the right hand")
	check(studio.active_slot == "Flame" and studio.desk.tab == "Motion" and studio.s.light, "new profiles open on Flame movement")
	# Exercise legacy controls in A, leaving the new slot intact.
	key(KEY_1)
	studio.desk.select_tab("Camera")
	await frames(3)
	# Exercise the GUI at logical coordinates, including real keyboard and pointer routing.
	var distance: float = studio.s.distance
	drag(Vector2(1170,250),Vector2(90,0),MOUSE_BUTTON_LEFT)
	await frames(3)
	check(absf(studio.s.distance-distance) > .5, "camera slider responds to the mouse")
	click(Vector2(1350,226))
	check(studio._typing(), "camera number is editable")
	studio.desk.fields.distance.text = "4.75"
	key(KEY_ENTER)
	await frames(3)
	check(is_equal_approx(studio.s.distance,4.75), "numeric edit changes distance")
	studio.desk.sliders.pitch.value = -8
	check(is_equal_approx(lens.pitch,deg_to_rad(-8.)), "starting pitch updates live")
	var start := Vector2(studio.s.offset,studio.s.height)
	drag(Vector2(400,400),Vector2(-60,30),MOUSE_BUTTON_LEFT)
	check(studio.s.offset > start.x and studio.s.height > start.y,"dragging in the scene changes framing")
	drag(Vector2(380,380),Vector2(55,20),MOUSE_BUTTON_RIGHT)
	check(lens.yaw < -.05 and lens.pitch < -.06,"right drag orbits without moving the player")
	var side: float = studio.s.offset
	key(KEY_Q)
	check(is_equal_approx(studio.s.offset,-side),"shoulder swap")
	key(KEY_2)
	check(not is_equal_approx(studio.s.offset,-side),"B is independent of A")
	key(KEY_1)
	check(is_equal_approx(studio.s.offset,-side),"A restores its live values")
	click(Vector2(1345,681))
	await frames(3)
	check(studio.s.hero == "Chicken" and not studio.course.avatar.model.has_method("pose"),"switch to the original chicken")
	click(Vector2(1260,683))
	await frames(3)
	check(studio.s.hero == "Falcon-Man" and studio.course.avatar.model.has_method("pose"), "Falcon-Man remains selectable")
	click(Vector2(1150,683))
	await frames(3)
	check(studio.s.hero == "Griffin", "switch back to Griffin")
	click(Vector2(754,44))
	check(studio.s.explore and studio.desk.sliders.has("roam_distance"), "explore camera uses separate values")
	click(Vector2(937,44))
	await frames(20)
	check(studio.preview and is_equal_approx(lens.fov,studio.s.aim_fov),"aim preview reaches its configured FOV")
	click(Vector2(859,44))
	await frames(16)
	check(not studio.preview and not studio.s.explore, "combat camera")
	click(Vector2(1395,116))
	await frames(2)
	check(studio.desk.tab == "Presets" and studio._typing(),"open preset editor")
	studio.desk._name.text = "Court test"
	key(KEY_R)
	check(absf(lens.yaw)>.05,"typing does not trigger game actions")
	studio.desk._name.text = "Court test"
	click(Vector2(1350,272))
	await frames(4)
	check(studio.profiles.presets.has("Court test"), "save a named preset")
	studio.desk.select_tab("Camera")
	studio.adjust("distance", 6.5)
	studio.desk.show_presets()
	studio.desk._list.select(0)
	click(Vector2(1090,606))
	await frames(4)
	check(is_equal_approx(studio.s.distance,4.75),"load a named preset")
	studio.desk.select_tab("Camera")
	click(Vector2(1359,45))
	await frames(4)
	check(not studio.editing and not studio.desk.visible, "Play opens unobstructed view")
	griffin = studio.course.avatar.model
	var fan = griffin.find_child("FanL",true,false)
	var folded: float = fan.rotation.z
	key(KEY_SPACE)
	await frames(14)
	check(studio.course.motor.lift > .6,"jump key")
	check(fan.rotation.z > folded + .65, "flight feathers spread on takeoff")
	await frames(46)
	check(absf(fan.rotation.z - folded) < .16, "flight feathers settle after landing")
	key(KEY_CTRL)
	await frames(6)
	check(studio.course.motor.dodge > .2,"dodge key")
	key(KEY_R)
	await frames(6)
	check(studio.course.motor.position.distance_to(Vector3(0,0,6)) < .06,"respawn")
	mouse(Vector2(720,405),MOUSE_BUTTON_RIGHT,true)
	await frames(15)
	check(studio._aim and lens.focus>.95,"hold to aim")
	check(fan.rotation.z < folded - .22, "aim tucks the wings")
	mouse(Vector2(720,405),MOUSE_BUTTON_RIGHT,false)
	await frames(19)
	# Aim at the central disc, accounting for the shoulder offset.
	var goal := Vector3(0,4.1,-13)
	lens.yaw = asin(float(studio.s.offset)/19.)
	lens.pitch = atan2(4.1 - float(studio.s.height),19.)
	await frames(12)
	check(studio.course.on_target, "reticle picks a real target")
	click(Vector2(720,405))
	await frames(31)
	check(studio.course.hits == 1,"practice star reaches target")
	key(KEY_ESCAPE)
	check(studio.editing, "Esc releases the mouse")
	check(game.clock == frozen and game.lit == before, "all studio actions leave First Flame frozen")
	key(KEY_F1)
	await frames(6)
	check(game.clock > frozen and game.lit == before and game.visible and not game.studio_active and game.camera.current, "F1 resumes the same phoenix encounter")
	check(settings == [game.env.sdfgi_enabled,game.shafts.visible,game.contact.visible,game.env.ssao_enabled], "encounter lighting is preserved")
	key(KEY_F2)
	await frames(5)
	check(is_equal_approx(studio.s.distance,4.75) and studio.profiles.presets.has("Court test"), "reopen restores saved session")
	check(studio.s.hero == "Griffin" and studio.profiles.presets["Court test"].hero == "Griffin", "hero survives save and reload")
	key(KEY_F1)
	await frames(3)
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	for child in game.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	game.queue_free()
	await frames(2)
	OS.delay_msec(140)
	quit(1 if failed else 0)
