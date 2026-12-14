# Exercise both attack directions at the boundaries of the playable ridge.
extends SceneTree

const Flight := preload("res://flight.gd")
var game
var failed := false

func _initialize() -> void:
	run.call_deferred()

func dash() -> void:
	for down in [true,false]:
		var event := InputEventKey.new()
		event.keycode = KEY_SHIFT
		event.pressed = down
		root.push_input(event,true)

func attempt(point: Vector3, side: int, test: String) -> void:
	game.hero.position = point
	game.speed = Vector3.ZERO
	game.air_speed = 0
	game.dodge = 0
	game.hurt = 0
	game.cooldown = 0
	var flight: Flight = game.flight
	flight.side = side
	flight.phase = Flight.Phase.LOCK
	flight.time = 0
	flight.checked = false
	flight.lane = point
	flight.queued = false
	game.heading = (PI if side<0 else 0.0)+.31
	var evades := flight.evades
	var hits := flight.hits
	var moved := false
	if test=="early":
		dash()
	if test=="back":
		Input.action_press("ui_down")
	if test=="forward":
		Input.action_press("ui_up")
	while flight.phase!=Flight.Phase.CLIMB:
		await process_frame
		if flight.phase==Flight.Phase.SWEEP and not moved:
			if (test=="dash" and flight.time>.7) or (test=="late" and flight.time>1.03):
				dash()
				moved = true
	Input.action_release("ui_up")
	Input.action_release("ui_down")
	var expected := int(test in ["dash","early"])
	if flight.evades-evades!=expected or flight.hits-hits!=1-expected:
		push_error("Unexpected %s outcome from %s facing %d" % [test,point,side])
		failed = true

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	game = current_scene
	var count := 0
	for side in [1,-1]:
		for x in [-4.25,0,4.25]:
			for z in [-1.92,3]:
				for test in ["dash","stay","back","forward","early","late"]:
					await attempt(Vector3(x,0,z),side,test)
					count += 1
	if failed:
		quit(1)
	else:
		print("PASS ",count," lane checks")
		game._leave()
		for i in 3:
			OS.delay_msec(50)
			await process_frame
