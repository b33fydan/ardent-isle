# godot --headless --fixed-fps 60 --script tools/studio_motion_test.gd
extends SceneTree

const Motor := preload("res://studio/motor.gd")
const Tuning := preload("res://studio/tuning.gd")
const Ground := preload("res://studio/training_ground.gd")
const DT := 1.0 / 60.0
var hero := Motor.new()
var settings := Tuning.defaults()
var failures := 0

func _initialize() -> void:
	run.call_deferred()

func check(ok: bool, label: String) -> void:
	if ok:
		print("PASS ", label)
	else:
		failures += 1
		push_error("%s at %s, velocity %s, state %s" % [label, hero.position, hero.velocity, hero.state])

func ticks(count: int, axis := Vector2.ZERO, action := "", yaw := 0.0) -> void:
	for i in count:
		await physics_frame
		hero.advance(DT, settings, yaw, axis, action == "aim", action == "sprint", action == "jump", action == "dash")

func place(x := 0.0, z := 6.0) -> void:
	hero.reset()
	hero.position = Vector3(x, .04, z)
	await ticks(12)

func run() -> void:
	root.add_child(Ground.new())
	root.add_child(hero)
	await place()
	check(hero.is_on_floor() and hero.state == "Idle", "settle on spawn")
	await ticks(5, Vector2.UP)
	check(absf(hero.speed - settings.accel * DT * 5) < .02, "accelerate from rest")
	await ticks(15, Vector2.UP)
	check(absf(hero.speed - settings.walk) < .02, "walk speed")
	await ticks(20, Vector2.UP, "sprint")
	check(absf(hero.speed - settings.sprint) < .02, "sprint speed")
	await ticks(15, Vector2.UP, "aim")
	check(absf(hero.speed - settings.walk * settings.aim_move) < .02, "aim slows movement")
	await ticks(8)
	check(hero.speed < .01 and hero.state == "Idle", "brake to rest")
	await place()
	await ticks(15, Vector2.UP, "", PI/2)
	check(hero.position.x < -.5 and absf(hero.position.z - 6) < .01, "move with camera yaw")

	await place()
	var floor_y := hero.position.y
	var apex := floor_y
	await ticks(1, Vector2.ZERO, "jump")
	for i in 60:
		await ticks(1)
		apex = maxf(apex, hero.position.y)
		if hero.is_on_floor():
			break
	check(absf(apex - floor_y - settings.jump) < .02, "reach configured jump height")
	check(hero.land > 0 and hero.is_on_floor() and absf(hero.position.y - floor_y) < .01, "land on runway")
	for control in [0.0, 1.0]:
		settings.air = control
		await place()
		await ticks(1, Vector2.ZERO, "jump")
		await ticks(12, Vector2.RIGHT)
		check(not hero.is_on_floor() and absf(hero.speed - control * settings.walk) < .02, "air control %d" % control)
	settings = Tuning.defaults()
	await place()
	await ticks(1, Vector2.LEFT, "dash")
	await ticks(ceili(settings.dodge_time / DT))
	check(absf(hero.position.x + settings.dodge_length) < .02, "dodge distance")

	for x in [0.0, -5.6]:
		await place(x, -3.2)
		await ticks(120, Vector2.UP)
		check(hero.is_on_floor() and hero.position.z < -10.5 and absf(hero.position.y - 2.4) < .02,
				"climb ramp" if x == 0 else "climb stairs")
	await place()
	await ticks(75, Vector2.RIGHT)
	check(hero.is_on_wall() and absf(hero.position.x - 2.9) < .02, "cover wall stops movement")
	await place(0, 14)
	await ticks(60, Vector2.DOWN)
	check(hero.state == "Falling" and hero.position.y < -1, "fall beyond course edge")
	await place()
	check(hero.is_on_floor() and hero.position.distance_to(Motor.SPAWN) < .05, "reset after fall")
	quit(1 if failures else 0)
