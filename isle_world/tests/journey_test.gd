# Plays the whole walkthrough with real input events and checks every beat.
# Run from the project directory:
#   "$GODOT" --headless --path . --fixed-fps 30 --script res://isle_world/tests/journey_test.gd
extends SceneTree

const Cues := preload("res://isle_world/preview/cues.gd")

const Flight := preload("res://flight.gd")
const SCENE := "res://isle_world/preview/Walkthrough.tscn"
const MOVES: Array[String] = ["ui_up", "ui_down", "ui_left", "ui_right"]

var game: Node
var failed := false
var passed := 0


func _initialize() -> void:
	run.call_deferred()


func check(ok: bool, text: String) -> void:
	if ok:
		passed += 1
		print("PASS ", text)
	else:
		failed = true
		print("FAIL ", text)
		push_error(text)


func frames(count: int) -> void:
	for i in count:
		await process_frame


func key(code: Key) -> void:
	for down: bool in [true, false]:
		var event := InputEventKey.new()
		event.keycode = code
		event.physical_keycode = code
		event.pressed = down
		root.push_input(event, true)


func click(p: Vector2) -> void:
	for down: bool in [true, false]:
		var event := InputEventMouseButton.new()
		event.button_index = MOUSE_BUTTON_LEFT
		event.pressed = down
		event.position = p
		root.push_input(event, true)


func focus(down: bool) -> void:
	var event := InputEventMouseButton.new()
	event.button_index = MOUSE_BUTTON_RIGHT
	event.pressed = down
	root.push_input(event, true)


func release() -> void:
	for action in MOVES:
		Input.action_release(action)


func hold(action: String, on: bool) -> void:
	if on:
		Input.action_press(action)
	else:
		Input.action_release(action)


## Walk with the movement actions, relative to the hero's own heading.
func walk_to(target: Vector3, timeout: int = 900, near: float = .8) -> bool:
	for i in timeout:
		if game.act != 0:
			break
		var hero: Node3D = game.hero
		var away: Vector3 = target - hero.global_position
		away.y = 0
		if away.length() < near:
			release()
			return true
		var local: Vector3 = Basis(Vector3.UP, hero.steer).inverse() * away
		hold("ui_up", local.z < -.35)
		hold("ui_down", local.z > .35)
		hold("ui_right", local.x > .45)
		hold("ui_left", local.x < -.45)
		await physics_frame
	release()
	return false


## Hold back until hero and camera have turned to face up or down the route.
func face(uphill: bool) -> void:
	var want := 1.0 if uphill else -1.0
	for i in 120:
		if cos(game.hero.steer) * want > .98:
			break
		Input.action_press("ui_down")
		await physics_frame
	release()
	await frames(6)


func wait_for(condition: Callable, timeout: int = 600) -> bool:
	for i in timeout:
		if condition.call():
			return true
		await process_frame
	return false


func count(kind: String) -> int:
	return root.find_children("*", kind, true, false).size()


func lantern_on_screen(index: int) -> Vector2:
	var at: Vector3 = game._lanterns[index]
	return game.hero.camera.unproject_position(at)


func start() -> void:
	change_scene_to_file(SCENE)
	await scene_changed
	game = current_scene
	await frames(12)


func run() -> void:
	await start()
	var with_griffin := "--griffin" in OS.get_cmdline_user_args()
	check(game.hero.griffin_enabled == with_griffin and game.hero.chicken.visible != with_griffin, "the requested hero starts outside the cottage")
	var first_id := game.get_instance_id()
	var world: Node3D = game.world
	check(ProjectSettings.get_setting("application/run/main_scene") == "res://clearing.tscn", "project default scene is still the boss")
	check(game.act == 0 and game.mask == 0 and world.get_lantern_mask() == 0 and world.get_dawn() == 0.0, "journey opens dark in the village")
	check(game.hero.global_position.distance_to(Vector3.ZERO) < .2 and game.hero.is_on_floor() and not game.hero.frozen, "hero stands at Spawn in control from the first frame")
	check(count("Camera3D") == 1 and root.get_camera_3d() == game.hero.camera and count("WorldEnvironment") == 1, "one camera and one environment while exploring")
	await frames(20)
	var settled_nodes := int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT))
	check(game.hero.look > 2.0 and game.hero.movement() == Vector2.ZERO, "the view opens on Red Scarf's face with the cottage behind")
	await wait_for(func() -> bool: return game.cues._wings.visible, 60)
	check(game.cues._wings.visible and game.clock < 2.0, "a wing shadow crosses the square as the journey opens")
	await wait_for(func() -> bool: return game.cues._wings.global_position.z < game.hero.global_position.z - 6.0, 200)
	check(game.cues._wings.visible and absf(game.hero.look) < .5 and game.stage.shade < .6, "the shadow runs on ahead toward the Hearth as the camera comes round")
	await wait_for(func() -> bool: return game.cues._square > Cues.SQUARE, 300)
	check(absf(game.hero.look) < .01 and not game.cues._wings.visible and game.clock < 6.5, "the shadow passes and the camera sits behind the hero")
	if with_griffin:
		check(game.hero.mouse_look and game.hud.field.is_visible_in_tree()
			and game.hud.field.status == game.quill and game.hero.camera.fov == 59., "the cottage opens with the live Quill and shoulder camera")
		key(KEY_TAB)
	click(Vector2(60, 60))
	await frames(20)
	check(game.mask == 0 and game.shot == null, "a cast into the sky lights nothing")
	check(game.marks.size() == 1 and game.marks[0].index == 0, "the Hearth is in reach and marked from the first step")
	if with_griffin:
		key(KEY_TAB)
		key(KEY_H)
		check(not game.hud.field.is_visible_in_tree(), "H hides the full journey HUD")
		key(KEY_H)
		key(KEY_J)
		check(not game.hud.field.is_visible_in_tree() and not game.hero.mouse_look, "J restores the original chicken controls")
		key(KEY_J)
		key(KEY_Q)
		focus(true)
		await frames(12)
		check(game.hero.camera.fov == 42. and game.hero.view.side == -1. and game.hud.field.side == -1.,
			"the aim lens and card cross shoulders together")
		key(KEY_Q)
		await frames(12)
		var centre := root.get_visible_rect().size * .5
		for i in 3:
			var mouse := InputEventMouseMotion.new()
			mouse.screen_relative = (lantern_on_screen(0) - centre) * .8
			root.push_input(mouse, true)
			await frames(2)
		check(game.hero.mouse_look and game.marks[0].near and game.aim_point() == centre
			and absf(game.hero.steer) > .02, "mouse look aims the fixed reticle at the Hearth")
		click(centre)
		focus(false)
		key(KEY_TAB)
	else:
		click(lantern_on_screen(0))
	if with_griffin:
		check(game.hero.griffin.visible and game._shot_origin.is_equal_approx(game.hero.griffin.tip()), "the Hearth cast leaves the tip of the Crystal Quill")
	await frames(18)
	check(game.mask == 1 and world.get_lantern_mask() == 1 and world.lantern_level(1) == 1.0, "a click on the Hearth kindles it")
	# With the Hearth alone the crossing stays shut.
	await walk_to(Vector3(0, 0, -33.5))
	await face(true)
	await frames(45)
	# The hero's shape on screen: the head, the horn to the right, the neck and
	# the scarf streaming out to the left. A lantern is clear when it shows over
	# the head, beside the whole shape, or over the scarf.
	var eye: Camera3D = game.hero.camera
	var feet: Vector3 = game.hero.global_position
	var right: Vector3 = eye.global_basis.x
	var size: float = game.hero.SIZE
	var head: Vector2 = eye.unproject_position(feet + Vector3.UP * 2.85 * size)
	var horn: Vector2 = eye.unproject_position(feet + (Vector3.UP * 1.2 + right * 1.1) * size)
	var neck: Vector2 = eye.unproject_position(feet + (Vector3.UP * 2.3 - right * .6) * size)
	var silk: Vector2 = eye.unproject_position(feet + (Vector3.UP * 2.3 - right * 2.0) * size)
	var hidden := 0
	for i: int in [1, 2]:
		var on := lantern_on_screen(i)
		if not (on.y < head.y or on.x > horn.x or on.x < silk.x or (on.x < neck.x and on.y < silk.y)):
			hidden += 1
	check(hidden == 0, "at the fork both fruit lanterns stand clear of the hero's shape (Pear %s, Plum %s, head %s)" % [Vector2i(lantern_on_screen(1)), Vector2i(lantern_on_screen(2)), Vector2i(head)])
	await walk_to(Vector3(-4.5, 0, -36))
	check(game.checkpoint == 1, "the orchard gate is a checkpoint")
	await walk_to(Vector3(-6.2, 0, -62))
	await walk_to(Vector3(0, 0, -74))
	var through := await walk_to(Vector3(0, 0, -81), 90)
	check(not through and game.hero.global_position.z > -78.0 and world.bridge_invitation() == 0.0 and game.hint == "Both fruit lanterns must glow", "the crossing is shut until both fruit lanterns glow")
	# Order one: Pear, then Plum, both with the mouse.
	click(lantern_on_screen(1))
	await frames(4)
	check(game.shot != null and game.shot_target == -1, "a lantern behind the camera cannot be clicked")
	await frames(20)
	await walk_to(Vector3(0, 0, -36))
	check(cos(game.hero.steer) < -.9, "holding back turns hero and camera to face down the route")
	await face(true)
	await frames(20)
	check(cos(game.hero.steer) > .9 and game.marks.size() == 2, "and again to face the climb, with both fruit lanterns marked")
	click(lantern_on_screen(1))
	await frames(18)
	check(game.mask == 3 and world.bridge_invitation() == 0.0, "Pear first: lit, crossing still shut")
	click(lantern_on_screen(2))
	await frames(18)
	if game.mask != 7:
		print("DEBUG plum: pos ", game.hero.global_position, " steer ", game.hero.steer, " on ", lantern_on_screen(2), " far ", game.hero.global_position.distance_to(game._lanterns[2]), " marks ", game.marks, " target ", game.shot_target, " busy ", game._busy)
	check(game.mask == 7 and world.bridge_invitation() == 1.0 and world.lantern_level(4) == 1.0, "then Plum: all three lit and the crossing invites")
	await frames(4)
	check(game._gate.disabled, "the gate collider is gone")
	# Missed crossing: stand in the wave.
	await walk_to(Vector3(0, 0, -76))
	check(game.checkpoint == 2, "the crossing is a checkpoint")
	await walk_to(Vector3(.5, 0, -85))
	check(game.cues.wave == 1, "the ember wave starts once the hero is on the deck")
	await wait_for(func() -> bool: return game.misses == 1, 200)
	check(game.misses == 1, "standing in the wave is a miss")
	var began: float = game.clock
	await wait_for(func() -> bool: return not game._busy, 120)
	check(game.clock - began < 1.3 and game.hero.global_position.distance_to(Vector3(0, 0, -76)) < 1.0 and game.mask == 7 and world.get_lantern_mask() == 7 and game.cues.wave == 0, "a miss returns to the crossing in about a second with lanterns still lit")
	if with_griffin:
		check(game.quill.armor == 65 and game.quill.ammo == 1, "wave damage and five casts survive the checkpoint")
		key(KEY_TAB)
		check(game.hero.mouse_look, "return to shoulder controls before the crossing")
	# Leap the wave.
	await walk_to(Vector3(0, 0, -86))
	await wait_for(func() -> bool: return game.cues.wave == 1 and game.cues.wave_z > game.hero.global_position.z - 2.0, 200)
	key(KEY_SPACE)
	await wait_for(func() -> bool: return game.cues.wave_cleared or game.misses > 1, 60)
	check(game.cues.wave_cleared and game.misses == 1 and game.hero.lift > .32, "Space leaps the wave")
	await wait_for(func() -> bool: return game.cues.wave == 2, 200)
	# The low pass: first stay in the lane, then dodge.
	await walk_to(Vector3(1.0, 0, -98.5))
	check(game.cues.passing == 1 and game.cues.lane_x == clampf(game.hero.global_position.x, -2.4, 2.4) and game.lane_warning, "the lane locks on the hero and is shown before the pass")
	check(game.cues._wings.visible and game.cues._mark_node.visible and count("Camera3D") == 1, "only a shadow and a marked lane announce the Phoenix")
	await wait_for(func() -> bool: return game.misses == 2, 120)
	check(game.misses == 2, "staying in the lane is a miss")
	await wait_for(func() -> bool: return not game._busy, 120)
	check(game.cues.wave == 2 and game.cues.passing == 0 and game.hero.global_position.z > -77.0, "back at the crossing the cleared wave stays cleared")
	await walk_to(Vector3(-1.5, 0, -98.5))
	await wait_for(func() -> bool: return game.cues.passing == 2, 60)
	await frames(8)
	key(KEY_SHIFT)
	await wait_for(func() -> bool: return game.cues.passing >= 3, 60)
	await frames(2)
	if game.misses != 2 or game.hint != "Clear!":
		print("DEBUG dodge: x ", game.hero.global_position.x, " lane ", game.cues.lane_x, " misses ", game.misses, " hint ", game.hint)
	check(game.misses == 2 and absf(game.hero.global_position.x - game.cues.lane_x) >= 1.95 and game.hint == "Clear!", "Shift dodges the pass")
	await wait_for(func() -> bool: return game.cues.passing == 4, 120)
	# Retry from a checkpoint.
	await walk_to(Vector3(0, 0, -124))
	check(game.checkpoint == 3 and game.cues.crossed(), "the foot of the ascent is a checkpoint")
	var foot: Vector3 = game.hero.global_position
	check(foot.z < -123.0 and absf(foot.y - (-foot.z - 120.0) / 5.0) < .05 and game.hero.is_on_floor(), "bridge meets ramp without a snag and the ramp carries the hero up")
	key(KEY_R)
	await wait_for(func() -> bool: return game._busy, 10)
	began = game.clock
	await wait_for(func() -> bool: return not game._busy, 60)
	check(game.clock - began < .6 and game.hero.global_position.distance_to(Vector3(0, 0, -120)) < .5 and game.mask == 7 and game.get_instance_id() == first_id, "R returns to the last checkpoint at once with progress kept")
	# The pause on the climb.
	await walk_to(Vector3(0, 0, -150))
	await frames(100)
	check(game.hero.gaze > .9 and game.looked_back and absf(angle_difference(game.hero.steer + game.hero.look, PI)) < .05, "standing still on the climb turns the view back to the village")
	var village: Vector3 = world.get_node("Markers/Hearth").global_position
	check(not game.hero.camera.is_position_behind(village) and root.get_visible_rect().has_point(game.hero.camera.unproject_position(village)), "the village is in frame from the climb")
	# Summit handoff.
	await walk_to(Vector3(0, 0, -179), 400)
	await wait_for(func() -> bool: return game.act == 1 and not game._busy, 120)
	var boss: Node3D = game.summit.boss
	check(game.act == 1 and not game.explore.is_inside_tree() and not game.hero.is_inside_tree(), "the exploration scene leaves the tree for the boss")
	check(boss.scene_file_path == "res://clearing.tscn" and boss.transform == Transform3D.IDENTITY and boss.get_parent().get_class() == "Node", "the real boss scene runs in its own local coordinates")
	check(count("Camera3D") == 1 and root.get_camera_3d() == boss.camera and count("WorldEnvironment") == 1 and count("CharacterBody3D") == 0, "one camera, one environment and no second player during the boss")
	check(boss.griffin_enabled == with_griffin and boss.light_movement, "the summit keeps the hero and the light movement")
	if with_griffin:
		check(boss.quill == game.quill and boss.quill.armor == 30 and boss.quill.ammo == 1
			and not game.hud.field.is_visible_in_tree(), "only the summit card remains with the actual journey armor and Quill")
		check(boss.field.is_visible_in_tree() and boss.field.status == boss.quill
			and is_equal_approx(boss.motion.forward_speed, 6.2), "summit loads the Griffin's storm HUD and Studio run speed")
	check(boss.hero.is_inside_tree() and boss.hero != game.hero.body and boss.hero.position == Vector3.ZERO, "the boss brings its own hero")
	await frames(20)
	check(boss.lit == 0 and boss.charm.visible, "the boss is ready to cast at")
	# Retry inside the boss must not reload the journey.
	key(KEY_F)
	await frames(22)
	check(boss.lit == 1, "the first mark lights")
	key(KEY_R)
	await frames(3)
	check(current_scene == game and game.get_instance_id() == first_id and game.act == 1 and game.mask == 7, "R in the boss keeps the journey")
	check(game.summit.boss != boss and game.summit.tries == 2 and game.summit.boss.lit == 0 and count("Camera3D") == 1, "and gives a fresh fight")
	boss = game.summit.boss
	check(boss.griffin_enabled == with_griffin and boss.rain_enabled == ("--rain" in OS.get_cmdline_user_args()), "summit retry keeps hero and weather")
	await frames(20)
	# Earn the three marks.
	var guard := 0
	while boss.lit < 3 and guard < 12:
		guard += 1
		await wait_for(func() -> bool: return boss.flight.phase == Flight.Phase.HOVER and boss.charm.visible, 900)
		var before: int = boss.lit
		key(KEY_F)
		await frames(22)
		if boss.lit <= before or boss.lit == 3:
			continue
		await wait_for(func() -> bool: return boss.surge > .99, 300)
		key(KEY_SPACE)
		await wait_for(func() -> bool: return boss.flight.phase == Flight.Phase.SWEEP, 900)
		await frames(18)
		key(KEY_SHIFT)
		await wait_for(func() -> bool: return boss.flight.checked, 200)
	check(boss.lit == 3 and boss.flight.hits == 0, "three marks earned in the original fight")
	await wait_for(func() -> bool: return game.summit == null or game.summit.finished, 400)
	check(game.summit != null and game.summit.bowed and boss.bow > .85 and not boss.interface.visible, "the Phoenix bows before the journey moves on")
	# Awakening.
	await wait_for(func() -> bool: return game.act == 2 and not game._busy, 200)
	check(game.act == 2 and game.summit == null and not is_instance_valid(boss) or boss.is_queued_for_deletion(), "the boss is freed")
	await frames(2)
	var wake: Node3D = game.awakening
	check(game.explore.is_inside_tree() and count("Camera3D") == 2 and root.get_camera_3d() == wake.camera and count("WorldEnvironment") == 1, "the world returns under the awakening camera")
	check(wake.camera.global_position.distance_to(Vector3(0, 15, -185)) < .2 and not wake.camera.is_position_behind(village) and root.get_visible_rect().has_point(wake.camera.unproject_position(village)), "the shot looks back from Vista toward the Hearth")
	check(game.stage.env.fog_depth_end > 2.0 * wake.camera.global_position.distance_to(village) and wake.camera.far > 400.0 and wake.camera.fov < 31.0, "the return shot has its own fog range and lens")
	check(world.get_dawn() == 0.0 and world.get_lantern_mask() == 7 and wake.clock < 1.8, "the night silhouette holds for a beat")
	var others_done_at := -1.0
	var window_started_at := -1.0
	for i in 500:
		await process_frame
		var levels: PackedFloat32Array = world.light_levels()
		var slowest := 1.0
		for j in levels.size():
			if world.pane_group.size() > j and world.pane_group[j] == 9 and world.pane_kind[j] == 1:
				continue
			slowest = minf(slowest, levels[j])
		if slowest >= 1.0 and others_done_at < 0:
			others_done_at = world.get_dawn()
		if world.home_window_level() > 0.0 and window_started_at < 0:
			window_started_at = world.get_dawn()
		if wake.done:
			break
	check(others_done_at > 0 and window_started_at >= others_done_at, "the little round window is the last light to come back (others %.3f, window %.3f)" % [others_done_at, window_started_at])
	check(world.get_dawn() == 1.0 and world.home_window_level() == 1.0 and wake.done, "every lamp and window is lit at the end")
	var window: Vector3 = world.home_window_position()
	check(root.get_visible_rect().grow(-200).has_point(wake.camera.unproject_position(window)) and wake.camera.fov < 10.0, "the closing frame rests on Red Scarf's window")
	await frames(40)
	check(game.hud.card > .9 and game.hud.card_line == "R    Play again", "the closing card offers a replay")
	# Full replay.
	key(KEY_R)
	await wait_for(func() -> bool: return game.act == 0 and game.clock < 1.0, 120)
	await frames(32)
	check(current_scene == game and game.act == 0 and game.mask == 0 and game.world != world and game.world.get_dawn() == 0.0 and game.world.get_lantern_mask() == 0, "replay starts a clean journey")
	check(game.hero.griffin_enabled == with_griffin, "replay keeps the chosen hero")
	check(game.hero.global_position.distance_to(Vector3.ZERO) < .3 and game.checkpoint == 0 and game.misses == 0 and game.cues.wave == 0, "hero, checkpoint and hazards reset")
	var replay_nodes := int(Performance.get_monitor(Performance.OBJECT_NODE_COUNT))
	check(replay_nodes == settled_nodes and int(Performance.get_monitor(Performance.OBJECT_ORPHAN_NODE_COUNT)) == 0, "replay leaves nothing behind (%d nodes, was %d)" % [replay_nodes, settled_nodes])
	if with_griffin:
		check(game.quill.armor == 100 and game.quill.ammo == 6 and game.hud.field.is_visible_in_tree(),
			"replay restores the full card at the cottage")
		key(KEY_TAB)
	# Order two: Plum, then Pear, with the keyboard alone.
	world = game.world
	await wait_for(func() -> bool: return game._intro > 3.2, 200)
	key(KEY_F)
	await frames(18)
	check(game.mask == 1, "F lights the Hearth without a mouse")
	if with_griffin:
		key(KEY_X)
		key(KEY_F)
		check(game.quill.recharge > 0. and not game.shot and game.quill.ammo == 5, "X refills and prevents casts while charging")
		await frames(38)
		check(game.quill.reserve == 23 and game.quill.ammo == 6, "the journey reloads one spent charge")
	await walk_to(Vector3(4.5, 0, -36))
	await walk_to(Vector3(5.5, 0, -47))
	await frames(6)
	key(KEY_F)
	await frames(18)
	check(game.mask == 5 and world.bridge_invitation() == 0.0, "Plum first: lit, crossing still shut")
	# A carries the camera round in an arc until the Pear comes into view.
	Input.action_press("ui_left")
	await wait_for(func() -> bool: return game.marks.size() == 1 and game.marks[0].index == 1, 200)
	release()
	check(game.marks.size() == 1 and absf(game.hero.steer) > .3, "A and D arc the view round to find a lantern")
	key(KEY_F)
	await frames(18)
	if game.mask != 7:
		print("DEBUG pear: pos ", game.hero.global_position, " steer ", game.hero.steer, " on ", lantern_on_screen(1), " marks ", game.marks, " target ", game.shot_target)
	check(game.mask == 7 and world.bridge_invitation() == 1.0, "then Pear: the other order opens the crossing too")
	release()
	# The crossing at a run: W held from the gate to the ascent, the wave leapt
	# in stride and no pause for either hazard.
	await walk_to(Vector3(0, 0, -62))
	await face(true)
	Input.action_press("ui_up")
	await wait_for(func() -> bool: return game.cues.wave == 1 and game.cues.wave_z > game.hero.global_position.z - 3.0, 300)
	key(KEY_SPACE)
	await wait_for(func() -> bool: return game.cues.passing == 1 or game.hero.global_position.z < -124.0, 300)
	var lock: float = game.hero.global_position.z
	check(game.cues.wave_cleared and game.cues.passing == 1 and game.hero.lift < Cues.LEAP_CLEAR and lock > -103.0, "at a run the low pass still comes, as the hero lands from the wave (z %.1f)" % lock)
	var stale := false
	var caution := false
	while game.cues.passing in [1, 2] and game.cues.time_left() > .5:
		stale = stale or game.hint.contains("wave")
		caution = caution or game.lane_warning
		await process_frame
	check(caution and not stale, "the lane is called and the wave already leapt is not")
	key(KEY_SHIFT)
	await wait_for(func() -> bool: return game.cues.passing >= 3 or game.misses > 0, 60)
	var met: float = game.hero.global_position.z
	check(game.misses == 0 and game.cues.passing == 3 and met > -118.0, "it meets the hero on the deck, and Shift dodges it at a run (z %.1f)" % met)
	await wait_for(func() -> bool: return game.checkpoint == 3 or game.hero.global_position.z < -140.0, 300)
	check(game.checkpoint == 3, "and the ascent is a checkpoint at a run too (z %.1f)" % game.hero.global_position.z)
	release()
	print("%d checks passed%s" % [passed, "" if not failed else ", with failures"])
	if failed:
		quit(1)
		return
	# Leave the way a player does: the journey stops its voices and quits.
	root.propagate_notification(Node.NOTIFICATION_WM_CLOSE_REQUEST)
	# Let this coroutine and its captured Nodes go before the quit timer fires.
	# The Windows mixer also needs real time when test frames are accelerated.
	OS.delay_msec(170)
