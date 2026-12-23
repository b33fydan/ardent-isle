# godot --headless --fixed-fps 60 --script tools/studio_village_test.gd
extends "res://tools/studio_test.gd"

const Tuning := preload("res://studio/tuning.gd")
const Profiles := preload("res://studio/profiles.gd")


func enter_value(key_name: String, number: float) -> void:
	var field: LineEdit = studio.desk.fields[key_name]
	click(field.get_global_rect().get_center())
	field.text = str(number)
	key(KEY_ENTER)
	await frames(3)


func modifier(down: bool) -> void:
	var ctrl := InputEventKey.new()
	ctrl.keycode = KEY_CTRL
	ctrl.physical_keycode = KEY_CTRL
	ctrl.pressed = down
	ctrl.ctrl_pressed = down
	Input.parse_input_event(ctrl)
	Input.flush_buffered_events()


func run() -> void:
	var old: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://storm/griffin_flame.json"))
	var text := JSON.stringify({"version":1, "active_slot":"Flame", "current":old,
			"slots":{"A":{"hero":"Falcon-Man"},"B":{"distance":5.75},"Flame":old},"presets":{"Before":old}})
	var file := FileAccess.open(path, FileAccess.WRITE)
	file.store_string(text)
	file.close()
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(10)
	var encounter = current_scene
	key(KEY_F2)
	await frames(8)
	var frozen: float = encounter.clock
	var court_position: Vector3 = studio.course.motor.position
	click(studio.hud.village.get_global_rect().get_center())
	await frames(15)
	var route = studio.walk
	var hero = route.hero
	var desk = studio.desk
	var rig = hero.village_camera
	check(route.world.scene_file_path == "res://isle_world/FirstFlameWorld.tscn" and hero.griffin_enabled
			and route.village.folk.size() == 9, "Village hosts the real world, Griffin and residents")
	check(studio.viewport.get_camera_3d() == hero.camera and not studio.course.is_inside_tree()
			and studio.editing and desk.tab == "Camera", "only the village camera runs in the isolated viewport")
	check(FileAccess.get_file_as_string(path) == text and not studio._dirty, "opening Village leaves the old profile byte-identical")
	check(rig.shot.is_equal_approx(Vector4(1.97,5.45,5.,59.)) and desk.sliders.size() == 4, "cottage starts on the journey framing")
	key(KEY_F)
	await frames(28)
	check(route.mask == 1 and route.quill.ammo == 5, "one assist lights one real lantern")
	modifier(true)
	Input.action_press("ui_up")
	await frames(32)
	check(absf(hero.pace-2.48) < .01 and hero.dodge == 0., "Ctrl walks even while tuning")
	var y: float = desk.sliders.village_height.get_global_rect().get_center().y
	var before: float = hero.position.z
	drag(Vector2(1160,y),Vector2(48,0),MOUSE_BUTTON_LEFT)
	await frames(15)
	check(hero.position.z < before-.4 and rig.shot.x > 2.4 and route.quill.ammo == 5, "a live height drag keeps walking without casting")
	modifier(false)
	Input.action_release("ui_up")
	await frames(15)
	click(desk._stops.Market.get_global_rect().get_center())
	await frames(12)
	check(hero.position.z < -13. and rig.shot.x > 2.5 and hero.camera.fov == 47.5, "market keeps the height adjustment as the lens changes")
	var look: float = hero.steer
	drag(Vector2(350,350),Vector2(36,30),MOUSE_BUTTON_RIGHT)
	await frames(3)
	check(hero.steer < look and rig.shot.z > 8., "right-drag updates heading and the angle dial")
	var boom: float = rig.shot.y
	mouse(Vector2(350,350),MOUSE_BUTTON_WHEEL_DOWN,true)
	mouse(Vector2(350,350),MOUSE_BUTTON_WHEEL_DOWN,false)
	await frames(3)
	check(is_equal_approx(rig.shot.y,boom+.25), "mouse wheel changes the village distance")
	var flags = route.world.find_child("BuntingMarket",true,false)
	hero.place(Vector3(0,0,-29.6))
	await frames(10)
	check(flags != null and flags.transparency > .95, "the market flags clear the lens at a high angle")
	click(desk._stops.Orchard.get_global_rect().get_center())
	await frames(22)
	check(flags != null and flags.transparency == 0., "the flags return once the camera is clear")
	check(route.area() == "Orchard" and hero.camera.fov == 42.5 and route.marks.size() == 2, "jump to the fork with both fruit targets in view")
	for pair in [["village_height",1.8],["village_distance",9.5],["village_angle",20.],["village_fov",46.]]:
		await enter_value(pair[0],pair[1])
	var custom := Vector4(1.8,9.5,20.,46.)
	check(rig.shot.is_equal_approx(custom) and absf(rad_to_deg(hero.camera.rotation.x)+20.) < .02
			and hero.camera.fov == 46., "all four numeric values reach the running camera")
	var placed: Vector3 = hero.camera.position
	click(Vector2(1100,548))
	await frames(6)
	check(studio.s.village_fixed and rig.shot.is_equal_approx(custom) and placed.distance_to(hero.camera.position) < .025,
			"pinning captures the lens and shoulder without a jump")
	key(KEY_R)
	await frames(14)
	check(route.area() == "Cottage" and rig.shot.is_equal_approx(custom), "fixed framing travels back to the cottage")
	key(KEY_C)
	await frames(30)
	check(hero.camera.fov == 59. and not rig.enabled, "C compares with the Studio shoulder view")
	key(KEY_C)
	key(KEY_F2)
	await frames(29)
	check(not studio.editing and not desk.visible and hero.camera.fov == 46., "Play keeps the pinned lens")
	mouse(Vector2(720,405),MOUSE_BUTTON_RIGHT,true)
	await frames(18)
	check(hero.camera.fov == 42. and hero.focus, "aim uses the original Quill lens")
	mouse(Vector2(720,405),MOUSE_BUTTON_RIGHT,false)
	await frames(18)
	check(hero.camera.fov == 46. and not hero.focus, "releasing aim restores the custom shot")
	key(KEY_F2)
	await frames(4)
	click(desk._route.get_global_rect().get_center())
	click(desk._stops.Orchard.get_global_rect().get_center())
	await frames(12)
	check(not studio.s.village_fixed and rig.shot.is_equal_approx(custom), "route and fixed shot recall independent values")
	click(desk._defaults.get_global_rect().get_center())
	await frames(5)
	check(rig.shot.is_equal_approx(Vector4(2.56,10.25,17.75,42.5)) and studio.s.village_fov == 46., "reset lens only resets the selected mode")
	click(desk._fixed.get_global_rect().get_center())
	key(KEY_1)
	await frames(8)
	check(studio.s.hero == "Falcon-Man" and hero.griffin_enabled and not studio.s.village_fixed, "slot A keeps its hero while previewing the Griffin")
	key(KEY_3)
	await frames(7)
	check(rig.shot.is_equal_approx(custom) and studio.s.village_fixed, "Flame recalls the pinned values")
	desk.select_tab("Motion")
	desk.sliders.forward.value = 5.5
	Input.action_press("ui_up")
	await frames(32)
	check(absf(hero.pace-5.5) < .02, "the motion panel also controls the live route")
	Input.action_release("ui_up")
	desk.sliders.forward.value = old.forward
	desk.select_tab("Camera")
	await frames(15)
	key(KEY_H)
	check(not route.hud.visible and not studio.hud.field.visible, "H hides the village overlay")
	key(KEY_H)
	key(KEY_V)
	await frames(8)
	check(studio.walk == null and studio.viewport.get_camera_3d() == studio.course.lens
		and studio.course.motor.position.distance_to(court_position) < .02, "Court restores its camera and the previous player position")
	key(KEY_V)
	await frames(10)
	check(studio.walk.hero.camera.fov == 46. and studio.walk.mask == 0, "returning restores the shot in a fresh village")
	key(KEY_F1)
	await frames(14)
	check(encounter.clock > frozen and encounter.visible and not encounter.studio_active, "F1 resumes the original encounter")
	var saved := Profiles.new(Tuning.defaults(),Tuning.ranges(),path)
	check(saved.current.village_fixed and saved.current.village_fov == 46. and saved.current.village_angle == 20.
			and saved.current.village_height == 1.8 and saved.current.village_distance == 9.5, "camera settings survive closing the Studio")
	var preserved := true
	for k in old:
		if old[k] is float:
			preserved = preserved and is_equal_approx(old[k],saved.current[k])
		else:
			preserved = preserved and old[k] == saved.current[k]
	check(preserved and saved.slots.B.distance == 5.75 and saved.presets.Before.fov == old.fov, "existing settings, other slots and presets survive")
	var data: Dictionary = JSON.parse_string(saved.copy_text(saved.current))
	check(data.village_angle == 20. and data.village_fixed, "JSON includes the camera for handoff")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	for voice in root.find_children("*","AudioStreamPlayer",true,false):
		voice.stop()
	OS.delay_msec(170)
	quit(1 if failed else 0)
