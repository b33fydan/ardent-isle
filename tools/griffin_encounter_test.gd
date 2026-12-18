# godot --headless --fixed-fps 60 --script tools/griffin_encounter_test.gd -- --gi --shafts --contact --rain --griffin
extends "res://tools/playtest.gd"

var profile := "user://griffin-encounter-%s.json" % Crypto.new().generate_random_bytes(8).hex_encode()

func _initialize() -> void:
	root.child_entered_tree.connect(func(node):
		if node.has_signal("return_requested"):
			node.profile_path = profile)
	run.call_deferred()

func framed(point: Vector3) -> bool:
	return not game.camera.is_position_behind(point) and root.get_visible_rect().has_point(game.camera.unproject_position(point))

func check_hero() -> void:
	check(game.griffin_enabled and game.griffin.is_visible_in_tree() and not game.rig.clothes.Horn.is_visible_in_tree(),
		"only the Griffin is visible")
	check(game.contact.active and game.contact.feet == [game.griffin.left_foot, game.griffin.right_foot],
		"contact shadows track the Griffin's feet")

func wave_state() -> Array:
	return [game.hero.position, game.flight.phase, game.lit, game.surge, game.clock, game.rain_enabled]

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	game = current_scene
	await frames(24)
	var startup := "--griffin" in OS.get_cmdline_user_args()
	check(game.griffin_enabled == startup and not game.studio_active, "hero selection launches First Flame")
	if not game.griffin_enabled:
		key(KEY_J)
	if not game.contact.visible:
		key(KEY_C)
	if not game.rain_enabled:
		key(KEY_B)
	await frames(15)
	check_hero()
	var head: Node3D = game.griffin.find_child("Head",true,false)
	var quill: Node3D = game.griffin.find_child("CrystalQuill",true,false)
	var vane := quill.find_child("Vane",true,false) as MeshInstance3D
	check(vane.is_visible_in_tree() and framed(head.global_position) and framed(vane.global_position),
		"third-person camera frames the Griffin and Quill")
	var fov: float = game.camera.fov
	Input.action_press("ui_right")
	await frames(12)
	Input.action_release("ui_right")
	focus(true)
	await frames(28)
	check(game.hero.position.x > 0 and game.camera.fov < fov and framed(head.global_position)
		and game.charm.visible and framed(game.charm.global_position), "strafe and focus keep the head and chest mark in view")
	click(target())
	# Check the live feather in its own coordinates, allowing the small glow at the tip.
	check(game.shot != null and vane.get_aabb().grow(.18).has_point(vane.to_local(game.shot_origin)),
		"the cast starts on the Crystal Quill")
	focus(false)
	await wait_for(func(): return game.surge > 0)
	var state := wave_state()
	key(KEY_J)
	check(wave_state() == state and not game.griffin_enabled and game.rig.clothes.Horn.is_visible_in_tree(),
		"J restores the chicken without resetting the wave")
	await frames(3)
	check(game.contact.feet == [game.rig.clothes.BootL,game.rig.clothes.BootR], "chicken contacts return")
	key(KEY_J)
	await frames(3)
	check_hero()
	key(KEY_F2)
	await frames(6)
	var frozen := wave_state()
	await frames(5)
	check(game.studio_active and frozen == wave_state(), "studio suspends the active wave")
	key(KEY_F1)
	await frames(6)
	check(game.camera.current and game.rain_enabled and game.surge > frozen[3] and game.lit == 1,
		"return to the same storm and active mark")
	check_hero()
	for pass_number in [1,2]:
		await clear_wave()
		await phase(Flight.Phase.LOCK)
		check(game.air.ground.visible and framed(game.flight.lane), "dodge lane is in view")
		await phase(Flight.Phase.SWEEP)
		await wait_for(func(): return game.flight.time >= .6)
		key(KEY_SHIFT)
		await phase(Flight.Phase.HOVER)
		await frames(24)
		check(game.flight.evades == pass_number and game.lit == pass_number and framed(game.charm.global_position),
			"dodge preserves progress and the next wing is in view")
		key(KEY_F)
		await frames(30)
		check(game.lit == pass_number + 1, "assisted Quill cast lights a wing")
	await frames(160)
	check(game.bow > .8 and game.lit == 3 and game.flight.hits == 0, "Griffin completes the encounter")
	if game.griffin_enabled == startup:
		key(KEY_J)
	await replay()
	check(game.griffin_enabled != startup and game.rain_enabled, "replay keeps the chosen hero and rain")
	if FileAccess.file_exists(profile):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(profile))
	for child in game.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	game.queue_free()
	await frames(3)
	OS.delay_msec(150)
	quit(1 if failed else 0)
