# godot --headless --fixed-fps 30 --script res://isle_world/tests/village_test.gd -- --griffin
extends "res://isle_world/tests/journey_test.gd"


func stroll(down: bool) -> void:
	var event := InputEventKey.new()
	event.keycode = KEY_CTRL
	event.physical_keycode = KEY_CTRL
	event.ctrl_pressed = down
	event.pressed = down
	Input.parse_input_event(event)
	Input.flush_buffered_events()


func run() -> void:
	await start()
	var village = game.village
	var hero = game.hero
	var eye: Camera3D = hero.camera
	var original: Dictionary = hero.setup.duplicate(true)
	check(hero.griffin_enabled and village.folk.size() == 9, "nine villagers share the Griffin's journey")
	var wick = village.get_node("Wick")
	var start_at: Vector3 = wick.position
	await frames(135)
	check(wick.position.distance_to(start_at) > 2., "Wick makes the first round of the square")
	check(game.hud.field.quiet and game.hud.field.modulate.a < .01, "the Quill card rests while exploring")
	key(KEY_F)
	await frames(24)
	check(game.mask == 1 and game.quill.ammo == 5, "F lights the Hearth with one charge")
	stroll(true)
	hold("ui_up", true)
	await frames(45)
	check(absf(hero.pace - 2.48) < .01, "Ctrl gives a 2.48 m/s stroll")
	stroll(false)
	await frames(15)
	check(absf(hero.pace - 6.2) < .01, "release Ctrl for Studio speed")
	await wait_for(func(): return hero.global_position.z < -16., 90)
	release()
	await frames(21)
	check(absf(eye.fov-47.5) < .05 and eye.global_position.z-hero.drawn_at.z > 7.8, "camera pulls back through the market")
	check(hero.village_camera._lanterns.size() == 3 and hero.village_camera._lanterns[0].transparency > .35,
			"the Hearth cord fades on its way past the lens")
	key(KEY_C)
	await frames(23)
	check(eye.fov == 59. and not game.hud.field.quiet and game.hud.field.modulate.a > .99,
			"C restores the Studio lens and card")
	key(KEY_C)
	await frames(19)
	focus(true)
	await frames(15)
	check(eye.fov == 42. and not game.hud.field.quiet, "aim works from the cinematic view")
	focus(false)
	hero.place(Vector3(-5.52,0,-12.93),1.18)
	await frames(25)
	var pip = village.get_node("Pip")
	check(village.nearby == pip and pip.greeting > 0., "Pip sees the Griffin at the counter")
	key(KEY_E)
	await frames(3)
	check(village.speaker == pip and village.message == pip.lines[1], "E prompts a reply about the lit Hearth")
	await frames(26)
	var screen := root.get_visible_rect().grow(-40)
	var face: Vector3 = pip.position + Vector3.UP * 1.45
	check(hero.village_camera.conversation > .99 and screen.has_point(eye.unproject_position(face))
			and screen.has_point(eye.unproject_position(hero.position + Vector3.UP)),
			"the conversation frames both faces without changing steering")
	var facing: float = hero.steer
	hold("ui_down",true)
	await frames(15)
	release()
	check(hero.village_camera.conversation == 0. and is_equal_approx(hero.steer, facing),
			"walking interrupts the close-up and keeps the original heading")
	hero.place(Vector3(0,0,-26.))
	await frames(5)
	check(not village.speaker, "walking away ends the conversation")
	hold("ui_up",true)
	var low: float = eye.position.y
	var last: Vector3 = eye.position
	var biggest := 0.
	for i in 85:
		await process_frame
		biggest = maxf(biggest, last.distance_to(eye.position))
		last = eye.position
		if hero.position.z < -39.:
			break
	release()
	await frames(14)
	check(biggest < .39 and eye.position.y-low > 2. and absf(eye.fov-42.5) < .1,
			"the boom rises continuously over the fork (largest step %.2f m)" % biggest)
	check(game.marks.size()==2 and game.checkpoint==1, "both fruit lanterns in view from the orchard")
	key(KEY_F)
	await frames(18)
	check(game.mask == 3 and village.moth.visible, "the moth wakes with Pear")
	await frames(95)
	check(not village.moth.helped and hero.shelter == 0., "exploring elsewhere leaves the moth alone")
	check(await walk_to(Vector3(-4.86,0,-43.64), 180, .65), "walk to the sheltered side of Pear")
	await frames(18)
	check(hero.shelter > .9 and not village.moth.helped, "the resting Griffin spreads his wing")
	await frames(118)
	check(village.moth.helped and hero.shelter < .05, "the spark survives and the Griffin folds his wing")
	key(KEY_F)
	await frames(25)
	check(game.mask == 7 and game._gate.disabled, "Plum opens the crossing")
	hero.place(Vector3(0,0,-73.))
	await frames(24)
	check(eye.fov == 59. and not game.hud.field.quiet and original == hero.setup,
			"the original camera and settings return by the bridge")
	var window: Vector3 = game.world.home_window_position()
	village.homecoming(window)
	check(village.moth.visible and village.moth._body.position.distance_to(window) < .5,
			"the sheltered moth returns to the round window")
	print("%d checks passed%s" % [passed, "" if not failed else ", with failures"])
	if failed:
		village.silence()
		quit(1)
		return
	root.propagate_notification(Node.NOTIFICATION_WM_CLOSE_REQUEST)
	OS.delay_msec(170)
