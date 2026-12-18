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

func aim_with_mouse() -> void:
	var centre := root.get_visible_rect().size * .5
	for i in 3:
		var motion := InputEventMouseMotion.new()
		motion.screen_relative = (target() - centre) * .8
		root.push_input(motion, true)
		await frames(2)
	check(game.field.aim_point() == centre and game.field.on_mark(), "mouse look puts the live mark under the fixed reticle")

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
	check(game.field.is_visible_in_tree() and game.field.status == game.quill and game.field.camera == game.camera
		and game.field.card.y > game.field.size.y*.5, "the floating card follows the active ridge camera and Quill")
	check(fov == 59. and game.setup.pips == 5. and game.setup.card_scale == .75
		and game.setup.radar and game.setup.plates and game.setup.card_lag == .12, "exported shoulder lens and five-pip layout")
	key(KEY_H)
	check(not game.field.is_visible_in_tree() and not game.charm.visible, "H hides the whole HUD and active mark")
	key(KEY_H)
	await frames(2)
	Input.action_press("ui_right")
	await frames(12)
	Input.action_release("ui_right")
	focus(true)
	await frames(28)
	check(game.hero.position.x > 0 and game.camera.fov < fov and framed(head.global_position)
		and game.charm.visible and framed(game.charm.global_position), "strafe and focus keep the head and chest mark in view")
	check(game.camera.fov == 42. and game.shoulder_view.lock_mouse, "RMB reaches the exported aim angle")
	await aim_with_mouse()
	click(root.get_visible_rect().size * .5)
	key(KEY_F)
	check(game.quill.ammo == 5 and game.on_target, "a reticle shot spends one quill and blocks a second cast")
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
	check(not game.field.is_visible_in_tree() and is_equal_approx(game.motion.forward_speed, 7.8), "J returns to the chicken HUD and original run")
	check(game.contact.feet == [game.rig.clothes.BootL,game.rig.clothes.BootR], "chicken contacts return")
	key(KEY_J)
	await frames(3)
	check_hero()
	key(KEY_X)
	await frames(2)
	check(game.quill.recharge > 0 and game.quill.ammo == 5, "X starts a real refill")
	key(KEY_F2)
	await frames(6)
	var frozen := wave_state()
	var recharge: float = game.quill.recharge
	await frames(5)
	check(game.quill.recharge == recharge and not game.field.is_visible_in_tree(), "Studio freezes the ridge card and refill")
	check(game.studio_active and frozen == wave_state(), "studio suspends the active wave")
	key(KEY_F1)
	await frames(6)
	check(game.camera.current and game.rain_enabled and game.surge > frozen[3] and game.lit == 1,
		"return to the same storm and active mark")
	check_hero()
	for pass_number in [1,2]:
		await clear_wave()
		check(game.quill.armor == 100 and game.quill.reserve == 23 and game.quill.ammo == 7 - pass_number,
			"clean leap preserves armor and the refill transfers only the missing quill")
		await phase(Flight.Phase.LOCK)
		check(game.air.ground.visible and framed(game.flight.lane), "dodge lane is in view")
		await phase(Flight.Phase.SWEEP)
		await wait_for(func(): return game.flight.time >= .6)
		key(KEY_SHIFT)
		await phase(Flight.Phase.HOVER)
		await frames(24)
		check(game.flight.evades == pass_number and game.lit == pass_number and framed(game.charm.global_position),
			"dodge preserves progress and the next wing is in view")
		key(KEY_Q)
		focus(true)
		await frames(20)
		check(game.shoulder_view.side == (-1. if pass_number == 1 else 1.) and game.camera.fov == 42.
			and root.get_visible_rect().grow(-32.).has_point(target())
			and absf(target().x - game.camera.unproject_position(head.global_position).x) > 120., "Q swaps sides and keeps the wing mark inside the aim frame")
		key(KEY_F)
		focus(false)
		await frames(30)
		check(game.lit == pass_number + 1, "assisted Quill cast lights a wing")
	await frames(160)
	check(game.bow > .8 and game.lit == 3 and game.flight.hits == 0, "Griffin completes the encounter")
	check(game.field._snap and game.quill.armor == 100, "the three-mark win clears the HUD without taking damage")
	if game.griffin_enabled == startup:
		key(KEY_J)
	await replay()
	check(game.griffin_enabled != startup and game.rain_enabled, "replay keeps the chosen hero and rain")
	check(game.quill.ammo == 6 and game.quill.reserve == 24 and game.quill.armor == 100, "retry starts a fresh Quill and guard")
	if FileAccess.file_exists(profile):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(profile))
	for child in game.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	game.queue_free()
	await frames(3)
	OS.delay_msec(150)
	quit(1 if failed else 0)
