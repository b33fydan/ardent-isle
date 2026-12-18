# Run with --fixed-fps 60 --disable-vsync --audio-driver Dummy --script tools/compare_gi.gd
extends SceneTree

const ENCOUNTER := preload("res://clearing.tscn")
const FRAMES := 960
const SHOTS := {
	"gi": [155, 206, 420, 783, 797],
	"shafts": [155, 174, 206, 716, 797],
	"contact": [155, 174, 225, 420, 952],
	"rain": [155, 206, 420, 716, 783, 797, 952],
	"ao": [155, 174, 206, 420, 716, 783, 797, 952],
}
var feature := "gi"
var output: String
var results: FileAccess
var offscreen := "--offscreen" in OS.get_cmdline_user_args()
var deadline := 0

func _initialize() -> void:
	for key in SHOTS:
		if "--compare-" + key in OS.get_cmdline_user_args():
			feature = key
	output = "res://.qa/%s/" % feature
	process_frame.connect(check_progress)
	run.call_deferred()

func check_progress() -> void:
	# A backend that skips non-presented frames must never yield an FPS result.
	if deadline and Engine.get_process_frames() > deadline:
		push_error("Renderer stopped drawing. Retry without --offscreen.")
		quit(1)

func run() -> void:
	if DisplayServer.get_name() == "headless" or RenderingServer.get_current_rendering_method() != "forward_plus":
		push_error("Run in a rendered window with Forward+.")
		quit(1)
		return
	if Engine.max_fps != 0 or DisplayServer.window_get_vsync_mode() != DisplayServer.VSYNC_DISABLED:
		push_error("Disable the frame limit and VSync before benchmarking.")
		quit(1)
		return
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(output))
	print("Comparing ", feature)
	RenderingServer.viewport_set_measure_render_time(root.get_viewport_rid(), true)
	for i in 5:
		await RenderingServer.frame_post_draw
	var pixels := root.get_texture().get_image().get_size()
	print("GPU ", RenderingServer.get_video_adapter_name(), " / ", RenderingServer.get_current_rendering_driver_name(),
			" / ", pixels, " / VSync ", DisplayServer.window_get_vsync_mode(), " / cap ", Engine.max_fps, " / offscreen ", offscreen)
	var args := OS.get_cmdline_user_args()
	# Separate launches give both sides the same starting frame for temporal fog.
	if feature == "ao" and "--capture-ao-buffer" in args:
		root.debug_draw = Viewport.DEBUG_DRAW_SSAO
		await replay(true, "capture")
		root.debug_draw = Viewport.DEBUG_DRAW_DISABLED
	elif "--capture-off" in args or "--capture-on" in args:
		await replay("--capture-on" in args, "capture")
	elif "--capture" in args:
		for enabled in [false, true]:
			await replay(enabled, "capture")
	else:
		var path := output + "%dx%d%s.csv" % [pixels.x, pixels.y, "-offscreen" if offscreen else ""]
		results = FileAccess.open(path, FileAccess.WRITE)
		if not results:
			push_error("Could not open " + path)
			quit(1)
			return
		results.store_line("replay,%s,frame,elapsed_us,gpu_ms" % feature)
		for enabled in [false, true]:
			await replay(enabled, "warmup")
		var order := [false, true, true, false, true, false, false, true]
		for i in order.size():
			await replay(order[i], "timed", i + 1)
		results.close()
	var end := Time.get_ticks_msec() + 350
	while Time.get_ticks_msec() < end:
		await process_frame
	quit()

func replay(enabled: bool, mode: String, index := 0) -> void:
	seed(42)
	var game = ENCOUNTER.instantiate()
	root.add_child(game)
	game.set_process_unhandled_input(false)
	game.env.sdfgi_enabled = feature != "gi" or enabled
	game.shafts.set_enabled(feature in ["contact", "ao", "rain"] or (feature == "shafts" and enabled))
	game.contact.visible = feature in ["ao", "rain"] or (feature == "contact" and enabled)
	game.set_rain(feature == "rain" and enabled)
	game.contact.follow(game.hero)
	game.env.ssao_enabled = feature != "ao" or enabled
	print("SDFGI ", game.env.sdfgi_enabled, " / volumetrics ", game.env.volumetric_fog_enabled,
			" / contact ", game.contact.visible, " / SSAO ", game.env.ssao_enabled, " / rain ", game.rain_enabled)
	if offscreen:
		# Forward+ still processes pending GPU resources every frame in this scene.
		# Skip presentation, then check one draw per simulation step below.
		RenderingServer.render_loop_enabled = false
	deadline = Engine.get_process_frames() + FRAMES + 35
	var label := "on" if enabled else "off"
	if root.debug_draw == Viewport.DEBUG_DRAW_SSAO:
		label = "buffer"
	var shots: Array = SHOTS[feature]
	if mode == "capture" and not offscreen:
		game.interface.hide()
		game.charm.hide()
	# Give the lighting probes time to converge before starting the stopwatch.
	var lead := 1 if mode == "capture" else 30
	while game.clock < (lead - 0.5) / 60.0:
		await RenderingServer.frame_post_draw
	var intervals := PackedInt64Array()
	intervals.resize(FRAMES)
	var gpu := PackedFloat64Array()
	gpu.resize(FRAMES)
	var viewport := root.get_viewport_rid()
	var start_frame := Engine.get_process_frames()
	var start := Time.get_ticks_usec()
	var prev := start
	for frame in range(1, FRAMES + 1):
		await RenderingServer.frame_post_draw
		var now := Time.get_ticks_usec()
		intervals[frame - 1] = now - prev
		gpu[frame - 1] = RenderingServer.viewport_get_measured_render_time_gpu(viewport)
		prev = now
		# Include a jump in the contact stills only. Timed runs keep the same passive replay.
		if mode == "capture" and feature == "contact" and frame == 202:
			var jump := InputEventKey.new()
			jump.keycode = KEY_SPACE
			jump.pressed = true
			game._unhandled_input(jump)
		if mode == "capture" and frame in shots:
			var image := root.get_texture().get_image()
			var path := output + "%s%s-%03d.png" % ["hud-" if offscreen else "", label, frame]
			if image.save_png(path) != OK:
				push_error("Could not save " + path)
				quit(1)
				return
			print(path, " ", image.get_size(), " clock ", game.clock)
	deadline = 0
	if Engine.get_process_frames() - start_frame != FRAMES or not is_equal_approx(game.clock, (FRAMES + lead) / 60.0) or game.flight.pass_count != 1:
		push_error("Replay timing mismatch at %.4f s (pass %d). Run with --fixed-fps 60." % [game.clock,game.flight.pass_count])
		quit(1)
		return
	if mode != "capture":
		var ms := (prev - start) / (1000.0 * FRAMES)
		var total := 0.0
		for t in gpu:
			total += t
		print("%s %s %.2f FPS %.3f ms, GPU %.3f ms, clock %.3f pass %d" % [mode, label, 1000 / ms, ms, total / FRAMES, game.clock, game.flight.pass_count])
		if mode == "timed":
			for i in FRAMES:
				results.store_line("%d,%s,%d,%d,%.4f" % [index, label, i + 1, intervals[i], gpu[i]])
			results.flush()
	for node in game.get_children():
		if node is AudioStreamPlayer or node is AudioStreamPlayer3D:
			node.stop()
	RenderingServer.render_loop_enabled = true
	game.queue_free()
	await process_frame
