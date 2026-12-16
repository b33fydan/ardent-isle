# Plays the walkthrough in a window and saves a frame at every beat, at chicken
# height, the way a player sees it. Captures belong outside Git: pass a folder.
#   "$GODOT" --path . --script res://isle_world/tests/capture.gd -- /path/to/folder
extends "res://isle_world/tests/journey_test.gd"

var out := "user://first-flame-captures"
var samples: PackedFloat32Array = []
var sampling := false


func snap(title: String) -> void:
	await RenderingServer.frame_post_draw
	var path := out.path_join(title + ".png")
	root.get_texture().get_image().save_png(path)
	print("saved ", path)


func _process(_delta: float) -> bool:
	if sampling:
		samples.append(Performance.get_monitor(Performance.TIME_FPS))
	return false


func report(title: String) -> void:
	if samples.size() < 30:
		return
	var sorted := samples.duplicate()
	sorted.sort()
	print("FPS %s: median %.0f, low 5%% %.0f, %d samples at %s" % [title, sorted[sorted.size() / 2], sorted[sorted.size() / 20], sorted.size(), root.size])
	samples.clear()


func run() -> void:
	var extra := OS.get_cmdline_user_args()
	if extra.size() > 0:
		out = extra[0]
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(out))
	await start()
	sampling = true
	var world: Node3D = game.world
	await wait_for(func() -> bool: return game.clock > 1.0, 200)
	await snap("01_opening_cottage")
	await wait_for(func() -> bool: return game.cues._square > 1.25, 200)
	await snap("02_wing_shadow")
	await wait_for(func() -> bool: return game._intro > 3.6, 400)
	await snap("03_square")
	click(lantern_on_screen(0))
	await wait_for(func() -> bool: return game.mask == 1, 100)
	await frames(50)
	await snap("04_hearth_lit")
	await walk_to(Vector3(-.5, 0, -33.5))
	await frames(30)
	await snap("05_orchard_fork")
	click(lantern_on_screen(1))
	await wait_for(func() -> bool: return game.mask & 2 != 0, 100)
	await walk_to(Vector3(3.2, 0, -45))
	await frames(40)
	await snap("06_orchard_pear_lit")
	click(lantern_on_screen(2))
	await wait_for(func() -> bool: return game.mask == 7, 100)
	await frames(70)
	await snap("07_orchard_both_lit")
	await walk_to(Vector3(2.5, 0, -62))
	await walk_to(Vector3(0, 0, -72.5))
	await frames(40)
	await snap("08_bridge_open")
	await walk_to(Vector3(0, 0, -85.5))
	await wait_for(func() -> bool: return game.cues.wave == 1 and game.cues.wave_z > game.hero.global_position.z - 7.0, 600)
	await snap("09_ember_wave")
	await wait_for(func() -> bool: return game.cues.wave_z > game.hero.global_position.z - 2.0, 300)
	key(KEY_SPACE)
	await wait_for(func() -> bool: return game.cues.wave_cleared or game.misses > 0, 200)
	await snap("10_leap")
	await wait_for(func() -> bool: return game.cues.wave == 2, 400)
	await walk_to(Vector3(-.8, 0, -98.5))
	await wait_for(func() -> bool: return game.cues.passing == 1 and game.cues.pass_time > .55, 200)
	await snap("11_lane_and_shadow")
	await wait_for(func() -> bool: return game.cues.passing == 2 and game.cues.pass_time > .3, 200)
	key(KEY_SHIFT)
	await wait_for(func() -> bool: return game.cues.passing >= 3, 200)
	await snap("12_low_pass")
	await wait_for(func() -> bool: return game.cues.passing == 4, 300)
	await walk_to(Vector3(0, 0, -132))
	await frames(20)
	await snap("13_ascent")
	await walk_to(Vector3(.6, 0, -150))
	await wait_for(func() -> bool: return game.hero.gaze > .98, 400)
	await frames(30)
	await snap("14_look_back")
	await walk_to(Vector3(0, 0, -168))
	await frames(10)
	await snap("15_last_arch")
	report("exploring")
	await walk_to(Vector3(0, 0, -179), 600)
	await wait_for(func() -> bool: return game.act == 1 and not game._busy, 300)
	var boss: Node3D = game.summit.boss
	await frames(45)
	await snap("16_boss_reveal")
	var guard := 0
	while boss.lit < 3 and guard < 14:
		guard += 1
		await wait_for(func() -> bool: return boss.flight.phase == Flight.Phase.HOVER and boss.charm.visible, 3000)
		var before: int = boss.lit
		key(KEY_F)
		await frames(40)
		if boss.lit <= before or boss.lit == 3:
			continue
		await wait_for(func() -> bool: return boss.surge > .99, 800)
		key(KEY_SPACE)
		await wait_for(func() -> bool: return boss.flight.phase == Flight.Phase.SWEEP, 3000)
		await wait_for(func() -> bool: return boss.flight.time > .58, 200)
		key(KEY_SHIFT)
		await wait_for(func() -> bool: return boss.flight.checked, 400)
	await wait_for(func() -> bool: return boss.bow > .95, 600)
	await snap("17_boss_bow")
	report("boss")
	await wait_for(func() -> bool: return game.act == 2 and game.awakening != null and game.awakening.clock > 1.3, 600)
	await snap("18_vista_dawn_0")
	await wait_for(func() -> bool: return game.awakening.dawn >= .5, 900)
	await snap("19_vista_dawn_05")
	await wait_for(func() -> bool: return game.awakening.done and game.hud.card > .95, 1500)
	await snap("20_vista_dawn_1")
	report("awakening")
	print("misses ", game.misses, ", boss hits ", boss.flight.hits if is_instance_valid(boss) else -1)
	root.propagate_notification(Node.NOTIFICATION_WM_CLOSE_REQUEST)
	for i in 6:
		OS.delay_msec(50)
		await process_frame
