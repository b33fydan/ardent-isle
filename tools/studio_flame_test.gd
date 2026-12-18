# godot --headless --fixed-fps 60 --script tools/studio_flame_test.gd
extends "res://tools/studio_test.gd"

const Tuning := preload("res://studio/tuning.gd")
const Profiles := preload("res://studio/profiles.gd")
const DT := 1./60.

func ticks(n: int, direction := Vector2.ZERO, leap := false, dodge := false) -> void:
	for i in n:
		await physics_frame
		studio.course.advance(DT, studio.s, direction, false, false, leap and i == 0, dodge and i == 0, false)

func reset_hero() -> void:
	studio.respawn()
	await ticks(5)

func run() -> void:
	# Build a legacy file without touching the user's setups or creating a new file on open.
	var prior := {"falcon":true, "distance":3.25, "accel":27.}
	var data := {"version":1, "slots":{"A":prior,"B":{"hero":"Chicken","walk":3.2}}, "presets":{"West":prior},"current":prior}
	var f := FileAccess.open(path, FileAccess.WRITE)
	f.store_string(JSON.stringify(data))
	f.close()
	change_scene_to_file("res://studio/studio.tscn")
	await scene_changed
	await frames(10)
	var c = studio.course
	var motor = c.motor
	var hud = studio.hud.field
	var desk = studio.desk
	var practice = c.practice
	check(studio.active_slot == "Flame" and studio.s == Tuning.flame(), "legacy profile starts on a new Griffin slot")
	check(studio.profiles.slots.A.hero == "Falcon-Man" and studio.profiles.slots.B.walk == 3.2 and studio.profiles.presets.West.accel == 27., "A, B and named presets retain values")
	check(FileAccess.get_file_as_string(path) == JSON.stringify(data), "viewing an old profile does not write it")
	check(c.avatar.model.has_method("tip") and motor.is_on_floor(), "First Flame rig and grounded motor")
	check(desk.tab == "Motion" and desk.sliders.has("forward"), "new slot opens at motion settings")
	key(KEY_SHIFT)
	key(KEY_SPACE)
	await frames(6)
	check(motor.dodge > .3 and motor.motion.leap_buffer > .1, "Shift and Space reach the live controller together")
	key(KEY_R)
	await frames(5)
	check(motor.is_on_floor() and motor.motion.dodge == 0 and motor.motion.leap_buffer == 0, "reset clears both pending actions")

	studio.set_physics_process(false)
	await reset_hero()
	await ticks(12,Vector2.UP)
	check(absf(motor.speed - 7.8) < .01, "full forward speed after twelve ticks")
	var z: float = motor.position.z
	await ticks(1,Vector2.UP,false,true)
	await ticks(1,Vector2.UP,true)
	desk.select_tab("Dodge")
	desk.sliders.dodge_time.value = .45
	desk.sliders.dodge_length.value = 2.1
	await ticks(15,Vector2.UP)
	check(motor.motion.dodge > 0 and motor.is_on_floor(), "slider edits leave the current dodge intact")
	await ticks(1,Vector2.UP)
	check(absf(motor.position.x + 3.3) < .01 and absf(z - motor.position.z - 2.34) < .01, "3.30 m across while running 2.34 m forward")
	check(not motor.is_on_floor() and motor.velocity.y > 9.5, "last dodge tick starts a buffered leap")
	await reset_hero()
	await ticks(27,Vector2.ZERO,false,true)
	check(absf(motor.position.x + 2.1) < .01 and motor.motion.dodge == 0, "next dodge takes live distance and duration")
	await ticks(6)
	await ticks(1,Vector2.ZERO,false,true)
	check(motor.motion.dodge == 0, "recovery prevents an immediate second dodge")
	await ticks(5)
	check(motor.motion.dodge > 0, "early dodge press triggers exactly when ready")
	await reset_hero()
	desk.sliders.carry.value = 0.
	await ticks(14,Vector2.UP)
	z = motor.position.z
	await ticks(27,Vector2.UP,false,true)
	check(absf(z-motor.position.z) < .01, "zero carry stops the forward run")
	await reset_hero()
	desk.select_tab("Motion")
	desk.sliders.forward.value = 5.5
	desk.sliders.accel.value = 18.
	await ticks(10,Vector2.UP)
	check(absf(motor.speed - 3.) < .01, "live acceleration")
	await ticks(15,Vector2.UP)
	check(absf(motor.speed - 5.5) < .01, "live forward speed")
	desk.sliders.brake.value = 33.
	await ticks(11)
	check(motor.speed < .01, "live braking")
	await reset_hero()
	desk.select_tab("Jump")
	var ground: float = motor.position.y
	await ticks(20,Vector2.ZERO,true)
	check(absf(motor.position.y-ground-1.6167)<.015, "First Flame jump reaches the same apex")
	await ticks(22)
	desk.sliders.launch.value = 6.
	desk.sliders.gravity.value = 20.
	await ticks(18,Vector2.ZERO,true)
	check(absf(motor.position.y-ground-.95)<.015, "changed takeoff speed and gravity match the displayed arc")
	await reset_hero()
	key(KEY_I)
	check(desk.tab == "Guide" and hud.visible, "I opens the live HUD guide")
	key(KEY_I)
	check(desk.tab == "HUD", "return to the card controls")
	desk.sliders.card_scale.value = 1.2
	desk.sliders.pips.value = 9
	studio._flush()
	var readback := Profiles.new(Tuning.defaults(),Tuning.ranges(),path)
	check(readback.active_slot == "Flame" and readback.current.forward == 5.5 and readback.current.pips == 9 and readback.current.card_scale == 1.2, "Flame and HUD preferences persist")
	check(readback.slots.A.distance == 3.25 and readback.slots.B.hero == "Chicken" and readback.presets.West.hero == "Falcon-Man", "preserving old slots after a save")
	key(KEY_1)
	check(not studio.s.light and studio.s.hero == "Falcon-Man", "classic setup on 1")
	key(KEY_3)
	check(studio.s.light and studio.s.forward == 5.5, "custom Flame restored on 3")
	studio.restore_defaults()
	await reset_hero()
	studio.set_physics_process(true)
	await frames(36)
	check(practice.targets.size() == 7 and practice.targets[0].visible and not practice.targets[6].visible, "visible court targets and behind-camera filtering")
	check(hud.card.x > studio.output.size.x*.5 and hud.card.y > studio.output.size.y*.5, "card below and clear of the reticle")
	key(KEY_Q)
	await frames(30)
	check(hud.side < 0 and hud.card.x + hud.WIDTH < studio.output.size.x*.5, "shoulder swap shifts the card to the other side")
	key(KEY_Q)
	studio.play()
	await frames(200)
	check(hud.card_alpha < .42, "unobstructed Play fades the card at rest")
	key(KEY_H)
	check(not hud.visible, "hide overlay")
	key(KEY_H)
	var lens = c.lens
	lens.yaw = asin(float(studio.s.offset)/19.)
	lens.pitch = atan2(4.1 - float(studio.s.height),19.)
	await frames(15)
	var target = practice.targets[0]
	check(c.on_target and hud.project(target.body.position).distance_to(studio.output.size*.5) < 5., "world projection lines up with a real hit")
	key(KEY_F)
	await frames(34)
	check(c.hits == 1 and practice.ammo == 5 and target.armor == 40 and target.health == 100, "Quill hit strips a pip before health")
	check(not practice.impacts.is_empty() and hud.card_alpha > .93, "impact and shot wake the HUD")
	for i in 3:
		key(KEY_F)
		await frames(35)
	check(target.health == 50 and target.armor == 0, "bullseye depletes exposed health")
	key(KEY_X)
	await frames(24)
	check(practice.recharge > 0 and not practice.fire(), "refill timer locks casting")
	await frames(55)
	check(practice.ammo == 6 and practice.reserve == 20, "manual refill spends the correct reserve")
	for i in 6:
		check(practice.fire(), "spend charge %d" % (i+1))
	check(practice.recharge > 0 and not practice.fire(), "automatic refill when empty")
	await frames(76)
	check(practice.ammo == 6 and practice.reserve == 14, "automatic refill completes")
	key(KEY_R)
	await frames(8)
	key(KEY_T)
	await frames(70)
	check(practice.attacker != null and practice.warning > 0 and practice.wave, "timed threat warns before hitting")
	await frames(73)
	check(practice.armor == 65 and practice.health == 100, "a missed wave spends armor first")
	await frames(115)
	check(practice.attacker != null and not practice.wave, "the second drill calls for a dodge")
	key(KEY_SHIFT)
	await frames(70)
	check(practice.armor == 65, "the sidestep clears the attack lane")
	key(KEY_R)
	await frames(5)
	check(practice.armor == 100 and not practice.pressure and c.hits == 0 and target.armor == 60 and practice.ammo == 6, "reset restores all practice values")
	key(KEY_T)
	await frames(117)
	key(KEY_SPACE)
	await frames(27)
	check(practice.armor == 100 and not practice.attacker, "jump clears a wave when the ring fills")
	await frames(98)
	check(practice.attacker != null and not practice.wave, "target winds up another attack")
	if practice.attacker:
		var source = practice.attacker.body
		for i in 5:
			practice.strike(source, source.position)
		check(not practice.attacker and practice.armor == 100, "breaking an attacker interrupts the cast")
	key(KEY_R)
	key(KEY_T)
	await frames(525)
	check(practice.armor == 0 and practice.health == 95, "three missed hits overflow into health")
	key(KEY_T)
	check(not practice.pressure and practice.health == 100, "ending a drill restores free practice")
	studio._dirty = false
	for child in c.get_children():
		if child is AudioStreamPlayer:
			child.stop()
	studio.queue_free()
	await frames(3)
	OS.delay_msec(170)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	quit(1 if failed else 0)
