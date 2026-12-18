# Plays the walkthrough in a window and saves a frame at every beat, through
# the game's own camera, the way a player sees it. Captures belong outside Git:
# pass a folder.
#   "$GODOT" --path . --script res://isle_world/tests/capture.gd -- /path/to/folder
# Add a size after the folder, such as 1920x1080, to measure at that size. The
# window then goes borderless with only a corner of it on the screen, so the
# whole frame is rendered without taking the display over.
# The window stays on top while it runs: Godot stops drawing a window that is
# covered or on another Space, and the frame saved then is a stale one.
extends "res://isle_world/tests/journey_test.gd"

var out := "user://first-flame-captures"
var samples: PackedFloat32Array = []
var sampling := false
var undrawn := 0
var _drawn_for := 0.0


func snap(title: String) -> void:
	if not DisplayServer.window_can_draw():
		print("waiting: the capture window is hidden")
		while not DisplayServer.window_can_draw():
			await process_frame
	await RenderingServer.frame_post_draw
	var path := out.path_join(title + ".png")
	root.get_texture().get_image().save_png(path)
	print("saved ", path)


## Frame rate counts only while the window is really being drawn. Hidden behind
## another Space or window, the engine idles at about 145 loops a second, and
## the engine's own figure is a one-second average, so wait that long as well.
func _process(delta: float) -> bool:
	if DisplayServer.window_can_draw():
		_drawn_for += delta
	else:
		_drawn_for = 0.0
	if sampling:
		if _drawn_for > 1.2:
			samples.append(Performance.get_monitor(Performance.TIME_FPS))
		else:
			undrawn += 1
	return false


func report(title: String) -> void:
	if samples.size() < 30:
		return
	var sorted := samples.duplicate()
	sorted.sort()
	print("FPS %s: median %.0f, low 5%% %.0f, %d samples at %s, %d frames skipped while hidden" % [title, sorted[sorted.size() / 2], sorted[sorted.size() / 20], sorted.size(), root.size, undrawn])
	samples.clear()
	undrawn = 0


func run() -> void:
	var extra := OS.get_cmdline_user_args()
	if extra.size() > 0:
		out = extra[0]
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(out))
	root.always_on_top = true
	if extra.size() > 1 and extra[1].contains("x"):
		var wide := extra[1].split("x")
		var screen := DisplayServer.screen_get_size()
		root.borderless = true
		root.size = Vector2i(int(wide[0]), int(wide[1]))
		root.position = DisplayServer.screen_get_position() + screen - Vector2i(288, 162)
	await start()
	sampling = true
	var world: Node3D = game.world
	await wait_for(func() -> bool: return game.clock > 1.0, 200)
	await snap("01_opening_cottage")
	await wait_for(func() -> bool: return game.cues._square > 1.25, 200)
	await snap("02_wing_shadow")
	await wait_for(func() -> bool: return game._intro > 3.6, 400)
	await snap("03_square")
	if game.hero.mouse_look:
		key(KEY_TAB)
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
	if game.hero.griffin_enabled:
		key(KEY_TAB)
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
	var hits: int = boss.flight.hits
	await snap("17_boss_bow")
	report("boss")
	await wait_for(func() -> bool: return game.act == 2 and game.awakening != null and game.awakening.clock > 1.3, 600)
	await snap("18_vista_dawn_0")
	await wait_for(func() -> bool: return game.awakening.dawn >= .5, 900)
	await snap("19_vista_dawn_05")
	await wait_for(func() -> bool: return game.awakening.done and game.hud.card > .95, 1500)
	await snap("20_vista_dawn_1")
	report("awakening")
	print("misses ", game.misses, ", boss hits ", hits)
	root.propagate_notification(Node.NOTIFICATION_WM_CLOSE_REQUEST)
	# Let this coroutine and its captured Nodes go before the quit timer fires.
	# The Windows mixer also needs real time when test frames are accelerated.
	OS.delay_msec(170)
