# Run with --headless --fixed-fps 60 --script tools/first_flame_movement_test.gd
extends "res://tools/playtest.gd"

func step(count: int) -> void:
	for i in count:
		game._physics_process(1.0 / 60.0)

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	game = current_scene
	# Hold the phoenix still and drive the real ridge controller one tick at a time.
	game.set_process(false)
	game.set_physics_process(false)
	game.set_griffin(true)
	game.heading = 0.
	game.hero.position = Vector3(0,0,3)
	Input.action_press("ui_up")
	step(10)
	check(game.light_movement and is_equal_approx(game.speed.z, -6.2), "Griffin reaches the exported 6.2 m/s after ten ticks")
	key(KEY_SHIFT)
	key(KEY_SPACE)
	var start_z: float = game.hero.position.z
	step(17)
	check(game.hero.position.y == 0 and game.dodge > 0, "early jump waits while dodging")
	step(1)
	check(is_equal_approx(game.hero.position.x, 3.3) and game.dodge == 0, "dodge covers 3.3 m in 0.30 s")
	check(is_equal_approx(start_z - game.hero.position.z, 1.86), "dodge carries the full forward run")
	check(game.hero.position.y > 0 and game.air_speed > 0, "buffered jump takes off on the last dodge tick")
	Input.action_release("ui_up")
	key(KEY_M)
	step(10)
	check(game.light_movement and game.hero.position.y > 0, "switch waits until landing")
	check(game.speed.is_zero_approx(), "Griffin brakes within ten ticks")
	step(36)
	check(not game.light_movement and game.hero.position.y == 0, "Classic engages on the ground")
	Input.action_press("ui_right")
	step(13)
	check(is_equal_approx(game.speed.x, 4.1), "Classic keeps the original speed")
	Input.action_release("ui_right")
	step(14)
	var start_x: float = game.hero.position.x
	key(KEY_SHIFT)
	step(22)
	check(is_equal_approx(game.hero.position.x, start_x - 2.85), "Classic keeps the 2.85 m sidestep")
	key(KEY_M)
	step(1)
	check(game.light_movement and game.griffin_enabled, "return to Light without restarting or swapping heroes")
	game.stop_audio()
	game.queue_free()
	await frames(3)
	# Give the audio mixer real time to retire the last few steps.
	OS.delay_msec(170)
	quit(1 if failed else 0)
