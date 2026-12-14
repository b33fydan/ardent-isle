# Run from the project directory with --fixed-fps 30 --script tools/playtest.gd
extends SceneTree
var game
var failed := false

func _initialize() -> void:
	run.call_deferred()

func frames(count: int) -> void:
	for i in count:
		await process_frame

func check(ok: bool, text: String) -> void:
	if not ok:
		failed = true
		push_error(text)
	else:
		print("PASS ",text)

func key(code: Key) -> void:
	for down in [true, false]:
		var event := InputEventKey.new()
		event.keycode = code
		event.pressed = down
		root.push_input(event, true)

func click(p: Vector2) -> void:
	for down in [true,false]:
		var event := InputEventMouseButton.new()
		event.button_index = MOUSE_BUTTON_LEFT
		event.pressed = down
		event.position = p
		root.push_input(event, true)

func focus(down: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_RIGHT
	event.pressed = down
	Input.parse_input_event(event)

func target() -> Vector2:
	return game.camera.unproject_position(game.charm.global_position)

const Flight = preload("res://flight.gd")

func wait_for(condition: Callable, timeout: int = 440) -> void:
	for i in timeout:
		if condition.call():
			return
		await process_frame
	push_error("Timeout in phase %s at %.3f" % [game.flight.phase,game.clock])
	failed = true
	quit(1)

func phase(which: Flight.Phase) -> void:
	await wait_for(func(): return game.flight.phase==which)

func replay() -> void:
	var old_id = game.get_instance_id()
	key(KEY_R)
	await scene_changed
	game = current_scene
	await frames(15)
	check(old_id!=game.get_instance_id() and game.lit==0 and game.hero.position==Vector3.ZERO and game.charm.visible and game.flight.hits==0 and game.flight.evades==0 and game.cooldown==0 and not game.air.ground.visible,"replay resets flight, hero, warning and marks")

func clear_wave() -> void:
	await wait_for(func(): return game.surge>0)
	await wait_for(func(): return game.surge>.99)
	key(KEY_SPACE)
	await wait_for(func(): return game.wave_crossed)
	check(game.hero.position.y>.32,"leap clears wave")
	await phase(Flight.Phase.CIRCLE)

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	game = current_scene
	await frames(20)
	check(game.lit==0 and game.charm.visible,"ready to cast")
	key(KEY_H)
	check(not game.interface.visible and not game.charm.visible,"hide HUD and marker")
	key(KEY_H)
	click(Vector2(80,80))
	await frames(20)
	check(game.lit==0 and game.shot==null,"a miss leaves all marks unlit")
	Input.action_press("ui_right")
	await frames(14)
	Input.action_release("ui_right")
	focus(true)
	await frames(13)
	check(game.hero.position.x>1 and game.camera.fov<45,"strafe and focus")
	click(target())
	focus(false)
	await frames(17)
	check(game.lit==1 and game.surge>0,"chest hit starts wave")
	key(KEY_F)
	await frames(20)
	check(game.lit==1 and game.pulse.visible,"wave locks casts")
	await phase(Flight.Phase.CIRCLE)
	check(game.wave_crossed and game.hero.position.z>.35,"missed leap pushes hero back")
	key(KEY_F)
	check(game.shot==null and not game.charm.visible,"cannot bypass a pass by casting")
	var angle := 0.0
	var last: Vector3 = game.bird.position
	var beats: int = game.flap_count
	var peak := 0.0
	var max_yaw := 0.0
	var previous_heading: float = game.heading
	for frame in 240:
		if game.flight.phase!=Flight.Phase.CIRCLE:
			break
		await process_frame
		var pos: Vector3 = game.bird.position
		angle += Vector2(last.x,last.z).angle_to(Vector2(pos.x,pos.z))
		last = pos
		peak = maxf(peak,game.gust)
		max_yaw = maxf(max_yaw,absf(angle_difference(previous_heading,game.heading)))
		previous_heading = game.heading
	check(absf(angle)>6.1 and max_yaw<.12,"continuous full orbit and smooth camera")
	check(game.flap_count-beats>=3 and peak>.51,"three or more downstrokes and ground gusts during lap")
	await phase(Flight.Phase.LOCK)
	check(game.air.ground.visible and game.flight.lane.x==game.hero.position.x,"lane locks at the hero")
	await phase(Flight.Phase.SWEEP)
	key(KEY_SPACE)
	await wait_for(func(): return game.flight.checked)
	check(game.flight.hits==1 and game.lit==0 and game.hurt>0,"staying in the lane costs a mark")
	await frames(18)
	check(game.flight.hits==1 and game.hero.position.z>1.1,"one knockback per pass")
	await replay()
	key(KEY_F)
	await clear_wave()
	await phase(Flight.Phase.LOCK)
	var line: Vector3 = game.flight.lane
	await phase(Flight.Phase.SWEEP)
	await frames(18)
	key(KEY_SHIFT)
	await frames(4)
	var distance_left: float = game.dodge
	key(KEY_SHIFT)
	check(game.dodge==distance_left and game.cooldown>0,"cannot chain a second dash during cooldown")
	await wait_for(func(): return game.flight.checked)
	check(game.flight.evades==1 and game.lit==1 and game.flight.lane==line and absf(game.hero.position.x-line.x)>Flight.WIDTH,"Shift clears the committed path and preserves the mark")
	await phase(Flight.Phase.HOVER)
	check(game.flight.side==-1 and game.charm.visible and root.get_visible_rect().has_point(target()),"turn to opposite horizon and accept casts")
	click(target())
	await frames(18)
	check(game.lit==2,"first wing accepts click")
	await clear_wave()
	await phase(Flight.Phase.LOCK)
	Input.action_press("ui_right")
	await frames(25)
	Input.action_release("ui_right")
	await wait_for(func(): return game.flight.checked)
	check(game.flight.evades==2 and game.flight.hits==0 and game.lit==2,"camera-relative strafe dodges reverse pass without Shift")
	await phase(Flight.Phase.HOVER)
	key(KEY_F)
	await frames(22)
	check(game.lit==3 and not game.charm.visible,"assisted wing cast completes encounter")
	await frames(80)
	check(game.bow>.85 and game.ending>2.6,"phoenix bows and offers replay")
	await frames(110)
	check(game.flight.phase==Flight.Phase.HOVER and game.flight.pass_count==2,"no further attack after victory")
	await replay()
	await phase(Flight.Phase.CIRCLE)
	check(game.clock<5 and game.lit==0,"the bird circles even if the player never casts")
	await phase(Flight.Phase.LOCK)
	await replay()
	if failed:
		quit(1)
	else:
		key(KEY_ESCAPE)
		# Fixed-time runs can advance several seconds between real mixer
		# callbacks. Let the audio driver finish releasing stopped voices.
		for i in 3:
			OS.delay_msec(50)
			await process_frame
