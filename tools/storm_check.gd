# godot --headless --fixed-fps 60 --script tools/storm_check.gd
# Add --disable-vsync --resolution 1920x1080, omit --headless and append
# -- --measure to compare matched views of the same trailhead.
extends SceneTree

var demo
var failed := false

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, label: String) -> void:
	if ok:
		print("PASS ",label)
	else:
		push_error(label)
		failed = true

func frames(count: int) -> void:
	for i in count:
		await process_frame

func key(code: Key) -> void:
	for down in [true, false]:
		var event := InputEventKey.new()
		event.keycode = code
		event.pressed = down
		root.push_input(event,true)

func run() -> void:
	demo = preload("res://storm/storm.tscn").instantiate()
	root.add_child(demo)
	await frames(20)
	var weather = demo.weather
	var shell = weather.hollow
	check(demo.actor.is_on_floor() and demo.mode == demo.Mode.WALK, "walk on terrain")
	check(weather.rig.lamps.size() == 4 and weather.rain.visible, "four static lamps and rain")
	key(KEY_L)
	await frames(2)
	check(weather.rig.hand.visible, "travelling lamp")
	key(KEY_B)
	await frames(2)
	check(not weather.rain.visible and not weather.rig.env.ssr_enabled and not weather.rig.env.volumetric_fog_enabled and weather.rig.hand.visible, "dry comparison keeps travelling light")
	key(KEY_B)
	key(KEY_V)
	await frames(8)
	check(weather.rain.visible and weather.rig.env.ssr_enabled and weather.rig.env.volumetric_fog_enabled, "restore storm")
	check(demo.avatar.visible and demo._light.visible and demo._quill.is_inside_tree(), "griffin and Crystal Quill")
	key(KEY_SPACE)
	await frames(14)
	check(demo.actor.lift > .5, "jump")
	await frames(52)
	check(demo.actor.is_on_floor(), "land")
	key(KEY_F)
	await frames(3)
	check(demo.mode == demo.Mode.FLY and not demo.avatar.visible, "fly")
	key(KEY_T)
	await frames(5)
	check(demo.mode == demo.Mode.TOUR and demo.tour_time > .0, "start tour")
	var camera := Camera3D.new()
	var clear := true
	for i in 2472:
		demo.Route.sample(camera,i/60.)
		var p := camera.position
		if not p.is_finite() or p.y < shell.ground(p.x,p.z)+.2:
			clear = false
	camera.free()
	check(clear, "full tour clears terrain at 60 Hz")
	key(KEY_T)
	check(demo.mode == demo.Mode.FLY, "take over tour")
	key(KEY_T)
	demo.tour_time = demo.Route.LENGTH - .025
	await frames(5)
	check(demo.mode == demo.Mode.FLY, "finish tour")
	key(KEY_R)
	await frames(18)
	check(demo.mode == demo.Mode.WALK and not demo.carry and demo.actor.position.distance_to(demo.SPAWN)<.05, "return to start")
	key(KEY_H)
	check(demo.guide.help, "open controls")
	if "--measure" in OS.get_cmdline_user_args():
		demo.guide.hide()
		await measure()
	demo.queue_free()
	await frames(3)
	quit(1 if failed else 0)

func measure() -> void:
	check(DisplayServer.get_name() != "headless", "benchmark requires a rendered window")
	if failed:
		return
	var viewport := root.get_viewport_rid()
	RenderingServer.viewport_set_measure_render_time(viewport,true)
	print("Render size ",root.get_texture().get_image().get_size(),"  VSync ", DisplayServer.window_get_vsync_mode())
	# Time full frame intervals outside simulation time. Warm each pass and
	# reverse the order to reduce bias from clocks rising under sustained load.
	for wet in [false,true,true,false]:
		demo.weather.set_storm(wet)
		for i in 60:
			await RenderingServer.frame_post_draw
		var gpu := 0.
		var started := Time.get_ticks_usec()
		for i in 240:
			await RenderingServer.frame_post_draw
			gpu += RenderingServer.viewport_get_measured_render_time_gpu(viewport)
		var ms := (Time.get_ticks_usec()-started)/240000.0
		print("%s %.2f ms  %.1f FPS  GPU %.3f ms" % ["Storm" if wet else "Dry",ms,1000./ms,gpu/240.])
