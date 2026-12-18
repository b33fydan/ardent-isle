# godot --headless --fixed-fps 60 --script tools/phoenix_rain_test.gd -- --gi --shafts --contact --rain
extends SceneTree

var game
var failed := false

func _initialize() -> void:
	root.child_entered_tree.connect(func(node):
		if node.has_signal("return_requested"):
			node.profile_path = "user://rain-test-%d.json" % OS.get_process_id())
	run.call_deferred()

func check(ok: bool, label: String) -> void:
	if ok:
		print("PASS ", label)
	else:
		failed = true
		push_error(label)

func frames(n: int) -> void:
	for i in n:
		await process_frame

func key(code: Key) -> void:
	for down in [true, false]:
		var e := InputEventKey.new()
		e.keycode = code
		e.pressed = down
		root.push_input(e, true)

func options() -> Array:
	return [game.env.sdfgi_enabled, game.shafts.visible, game.contact.visible, game.env.ssao_enabled]

func look() -> Array:
	var env: Environment = game.env
	return [env.sky.sky_material, env.ambient_light_color, env.ambient_light_energy,
		env.fog_light_color, env.fog_density, env.volumetric_fog_density, env.ssr_enabled,
		game.fill.light_color, game.fill.light_energy, game.contact.stones[0].get_active_material(0)]

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	game = current_scene
	await frames(10)
	var startup := "--rain" in OS.get_cmdline_user_args()
	check(game.rain_enabled == startup, "honor rain startup option")
	game.set_rain(false)
	await frames(2)
	var dry := look()
	var initial := options()
	key(KEY_F)
	await frames(28)
	var state := [game.lit, game.surge, game.clock, game.flight.phase, game.hero.transform]
	key(KEY_B)
	check(game.rain_enabled and game.lit == 1 and state == [game.lit, game.surge, game.clock, game.flight.phase, game.hero.transform], "B preserves the active wave and player pose")
	await frames(3)
	var wet := look()
	check(game.rain_audio.playing and game.rain_audio.stream.loop_mode == AudioStreamWAV.LOOP_FORWARD, "rain ambience loops")
	check(wet.back() != dry.back() and options() == initial, "wet ridge preserves lighting options")
	check(not game.contact.visible or game.contact.stones[0].material_overlay == game.contact.shade, "contacts coexist with wet material")
	game.set_rain(true)
	key(KEY_F2)
	await frames(6)
	var frozen: float = game.clock
	await frames(4)
	check(game.studio_active and game.rain_audio.stream_paused and not game.visible and game.clock == frozen, "studio suspends rainy encounter")
	key(KEY_F1)
	await frames(5)
	check(game.camera.current and not game.rain_audio.stream_paused and game.clock > frozen and game.rain_enabled and game.lit == 1 and options() == initial, "resume the same rainy encounter")
	key(KEY_B)
	await frames(2)
	check(not game.rain_enabled and not game.rain_audio.playing and look() == dry, "restore dry sky, fog, fill and ridge")
	key(KEY_B)
	for code in [KEY_G, KEY_V, KEY_C, KEY_O]:
		key(code)
	key(KEY_B)
	await frames(2)
	check(options() == initial.map(func(value): return not value) and game.env.volumetric_fog_enabled == game.shafts.visible, "weather respects changes made to lighting while wet")
	if not startup:
		key(KEY_B)
	key(KEY_R)
	await scene_changed
	game = current_scene
	await frames(5)
	check(game.rain_enabled != startup and game.lit == 0, "replay keeps the chosen weather over the startup flag")
	for child in game.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	game.queue_free()
	await frames(3)
	OS.delay_msec(150)
	quit(1 if failed else 0)
