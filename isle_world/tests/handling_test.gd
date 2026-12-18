# Measures how Red Scarf handles on the walk up and checks it against the
# figures in HANDOFF.md, driven as a player drives it: Space, Shift and R are
# key events, the movement keys are held actions. Run from the project
# directory at 75 frames a second, so that frames fall between physics ticks:
#   "$GODOT" --headless --path . --fixed-fps 75 --script res://isle_world/tests/handling_test.gd
# The first check counts ticks against frames and stops if the rate is wrong.
# It cannot tell a fixed 75 from a window that happens to run at 75.
# Most figures are held from both sides, so a dial turned either way fails
# here until the figure is changed in this file and in the notes. A nudge of a
# few per cent can still pass.
extends "res://isle_world/tests/journey_test.gd"

const Explorer := preload("res://isle_world/preview/explorer.gd")

## Flat places with room to move: the bridge deck, where the view stays square,
## the lane below the orchard, where it turns, and the ramp, where it looks back.
const DECK := Vector3(0, 0, -84)
const LANE := Vector3(0, 0, -20)
const RAMP := Vector3(0, 6.05, -150)
## A full run is about 5,400 frames, and under 10,000 if every wait in it runs
## out. Past this many the test has stuck.
const PATIENCE := 12000
## Headings to turn about from. On the build before the view was made to come
## round one way only, it came round to the left from the first four. That
## rested on rounding in the view's easing: with another easing constant or
## hold-back delay that build can come round to the right from all six.
const TURNS: Array[float] = [1.35, 1.9, 2.2, 2.6, 0.0, -2.0]

var hero: Explorer
var late: Node
var steps: Array[int] = []
var leaps: Array[int] = []
var dodges: Array[int] = []
var now := 0
var spent := 0


## A script error stops run() where it stands and leaves the tree turning for
## ever, with no last line to read. Count the frames and fail instead.
func _process(_delta: float) -> bool:
	spent += 1
	if spent == PATIENCE:
		check(false, "the test did not finish within %d frames" % PATIENCE)
		quit(1)
	return false


func ticks(count: int) -> void:
	for i in count:
		await physics_frame
		now += 1


## Stand the hero somewhere, still, with every key up.
func stand(at: Vector3, heading: float = 0.0) -> void:
	release()
	hero.focus = false
	hero.place(at, heading)
	await ticks(40)
	steps.clear()
	leaps.clear()
	dodges.clear()


## A node that speaks up once every other node has had its frame, which is the
## moment the picture is taken.
func after_frame() -> Node:
	var code := GDScript.new()
	code.source_code = "extends Node\nsignal done\nfunc _process(_delta: float) -> void:\n\tdone.emit()\n"
	code.reload()
	var node := Node.new()
	node.set_script(code)
	node.process_priority = 1000
	root.add_child(node)
	return node


## How far the middle of a boot's sole is above the ground the hero stands on.
## A boot that cannot be found is nowhere near the ground.
func sole(title: String) -> float:
	if hero.griffin_enabled:
		var ankle: Node3D = hero.griffin.left_foot if title == "BootL" else hero.griffin.right_foot
		return ankle.to_global(Vector3.DOWN * .1).y - hero.global_position.y
	var boot := hero.rig.clothes.get(title) as Node3D
	if boot == null:
		return INF
	var mesh := boot as MeshInstance3D
	if mesh == null:
		var found := boot.find_children("*", "MeshInstance3D", true, false)
		if found.is_empty():
			return INF
		mesh = found[0]
	var box := mesh.get_aabb()
	var middle := mesh.global_transform * Vector3(box.position.x + box.size.x * .5, box.position.y, box.position.z + box.size.z * .5)
	return middle.y - hero.global_position.y


## A place or a step as seen from above.
func plan(v: Vector3) -> Vector2:
	return Vector2(v.x, v.z)


func across() -> float:
	return hero.global_position.x


## Speed over the ground as of the last physics tick.
func speed() -> float:
	return Vector2(hero.velocity.x, hero.velocity.z).length()


func run() -> void:
	await start()
	hero = game.hero
	late = after_frame()
	await wait_for(func() -> bool: return game._intro > 3.4, 600)
	var counted := [0]
	var count_tick := func() -> void: counted[0] += 1
	physics_frame.connect(count_tick)
	await frames(75)
	physics_frame.disconnect(count_tick)
	check(counted[0] == 60, "75 frames to %d physics ticks" % counted[0])
	if failed:
		print("Run with --fixed-fps 75: the figures are for frames that fall between physics ticks.")
		quit(1)
		return
	await ticks(1)
	# The hazards stand down: this test is about the hero alone.
	game.cues.finish()
	hero.stepped.connect(func() -> void: steps.append(now))
	hero.leapt.connect(func() -> void: leaps.append(now))
	hero.dodged.connect(func() -> void: dodges.append(now))
	var tick := 1.0 / Engine.physics_ticks_per_second

	# The journey keeps the original keyboard controller for the chicken.
	# With the Griffin, verify the saved Studio values against actual travel.
	var griffin := hero.griffin_enabled
	var full_speed := 6.2 if griffin else 7.8
	var ramp_ticks := 9 if griffin else 12
	var brake_ticks := 8 if griffin else 9
	var stop_distance := .32 if griffin else .52
	# Setting off and stopping.
	await stand(DECK)
	hold("ui_up", true)
	var to_pace := 0
	for i in 90:
		await ticks(1)
		if to_pace == 0 and speed() >= full_speed * .95:
			to_pace = i + 1
	var top := speed()
	var when := "%.2f s after the key" % (to_pace * tick) if to_pace > 0 else "never"
	check(absf(top - full_speed) < .05 and absi(to_pace - ramp_ticks) <= 1, "full pace uphill is %.2f m/s, within 5 %% of it %s" % [top, when])
	var from := hero.global_position
	hold("ui_up", false)
	var to_rest := 0
	while speed() > .01 and to_rest < 60:
		await ticks(1)
		to_rest += 1
	var slid := hero.global_position.distance_to(from)
	check(absi(to_rest - brake_ticks) <= 1 and absf(slid - stop_distance) < .015, "letting go stops the hero in %.2f s and %.2f m" % [to_rest * tick, slid])

	# A boot sounds as its sole comes down, from the first frame of a start.
	await stand(DECK)
	hold("ui_up", true)
	var first := -1
	var lifted := 0.0
	var heard := 0
	for i in 150:
		var before := steps.size()
		await late.done
		if steps.size() > before:
			heard += 1
			if first < 0:
				first = i
			elif heard > 2:
				lifted = maxf(lifted, minf(sole("BootL"), sole("BootR")))
	hold("ui_up", false)
	check(first >= 0 and first <= 1 and heard >= 16 and heard <= 19 and lifted < .03, "a boot sounds on the first frame of a start, then %d more in 2 s, each as a sole comes down: its middle within %.3f m of the ground" % [heard - 1, lifted])

	# Drawn between ticks: every frame of a run moves the same distance, and the
	# fill light and the camera keep their places against the hero as drawn. The
	# light is watched from the standing start, where one that ran a frame
	# behind would slip back as the hero sets off. The camera's arm eases out as
	# the run begins, so the camera is watched once it has.
	await stand(DECK)
	await late.done
	var lamp := plan(game.stage.fill.global_position - hero.body.global_position)
	var strayed := 0.0
	var least := INF
	var most := 0.0
	var seat_low := INF
	var seat_high := 0.0
	var was := hero.body.global_position
	hold("ui_up", true)
	for i in 200:
		await late.done
		var at := hero.body.global_position
		strayed = maxf(strayed, plan(game.stage.fill.global_position - at).distance_to(lamp))
		if i >= 150:
			var step := plan(at - was).length()
			least = minf(least, step)
			most = maxf(most, step)
			var seat := plan(hero.camera.global_position - at).length()
			seat_low = minf(seat_low, seat)
			seat_high = maxf(seat_high, seat)
		was = at
	hold("ui_up", false)
	check(absf(least - full_speed/75.) < .001 and most - least < .001, "at a run every frame draws the hero %.4f to %.4f m further on: none stands still" % [least, most])
	check(strayed < .001, "the fill light keeps its place against the drawn hero from a standing start, within %.4f m" % strayed)
	# Check the other camera axis while strafing with the Griffin or
	# following a bend with the original keyboard steering.
	if griffin:
		await stand(LANE + Vector3.LEFT * 4.)
	else:
		await stand(LANE, PI / 2)
	var across_key := "ui_right" if griffin else "ui_up"
	hold(across_key, true)
	await ticks(60)
	var side_from := Vector2.ZERO
	var side_strayed := 0.0
	await late.done
	was = hero.body.global_position
	var crossed := 0.0
	for i in 40:
		await late.done
		var at := hero.body.global_position
		# The view turns here, so the seat is read in the view's own frame: its
		# distance alone would not show a seat that swings round the hero out
		# of step with the view.
		var seat := plan((hero.camera.global_position - at) * Basis(Vector3.UP, hero.camera.global_rotation.y))
		if i == 0:
			side_from = seat
		side_strayed = maxf(side_strayed, seat.distance_to(side_from))
		crossed += absf(at.x - was.x)
		was = at
	hold(across_key, false)
	check(seat_high - seat_low < .001 and side_strayed < .001 and crossed > 1.5, "the camera keeps its place behind the drawn hero at a run: within %.4f m up the route, and within %.4f m over %.1f m across it" % [seat_high - seat_low, side_strayed, crossed])

	if griffin:
		check(hero.mouse_look and absf(hero.steer) < .01 and absf(hero.velocity.x - full_speed) < .01,
			"Griffin strafes at 6.2 m/s without turning the camera")
		await stand(LANE)
		focus(true)
		hold("ui_up", true)
		await ticks(30)
		check(absf(speed() - 4.96) < .01 and hero.camera.fov == 42., "aim keeps 80 percent speed at 42 degrees")
		hold("ui_up", false)
		focus(false)
		# Exercise the alternate cursor and keyboard steering as well.
		key(KEY_TAB)
		check(not hero.mouse_look, "Tab restores keyboard steering")
	# The view turns evenly too.
	await stand(LANE)
	hold("ui_left", true)
	await ticks(30)
	least = INF
	most = 0.0
	await late.done
	var yaw := hero.camera.global_rotation.y
	for i in 30:
		await late.done
		var turned := absf(rad_to_deg(angle_difference(yaw, hero.camera.global_rotation.y)))
		yaw = hero.camera.global_rotation.y
		least = minf(least, turned)
		most = maxf(most, turned)
	hold("ui_left", false)
	check(absf(most - 1.53) < .03 and most - least < .05, "with A held the view turns %.2f to %.2f degrees every frame" % [least, most])

	# The leap, and a leap asked for during a dodge or just before one.
	await stand(DECK)
	key(KEY_SPACE)
	var high := 0.0
	var air := 0
	for i in 80:
		await ticks(1)
		high = maxf(high, hero.lift)
		if hero.lift > 0:
			air += 1
	check(absf(high - 1.62) < .05 and air == 37, "a leap rises %.2f m and lasts %.2f s" % [high, air * tick])
	await stand(DECK)
	key(KEY_SHIFT)
	await ticks(2)
	key(KEY_SPACE)
	await ticks(30)
	var paired := leaps.size() == 1 and dodges.size() == 1
	var waited := leaps[0] - dodges[0] + 1 if paired else -1
	check(paired and waited == 18, "Space pressed during a dodge leaps on the dodge's last tick, tick %d of 18" % waited)
	await stand(DECK)
	key(KEY_SPACE)
	await ticks(31)
	key(KEY_SPACE)
	await ticks(3)
	key(KEY_SHIFT)
	await ticks(40)
	var chained := leaps.size() == 2 and dodges.size() == 1
	check(chained and dodges[0] > leaps[0] and leaps[1] - dodges[0] + 1 == 18, "Space, then Shift, both just before a landing: a dodge on landing, then the leap (%d dodges, %d leaps after the first)" % [dodges.size(), leaps.size() - 1])

	# The dodge: its length, the run it keeps, and a Shift that comes early.
	await stand(DECK)
	var side := across()
	var facing := hero.body.rotation.y
	key(KEY_SHIFT)
	var lasted := 0
	while hero.dodge > 0 and lasted < 60:
		await ticks(1)
		lasted += 1
	check(absf(absf(across() - side) - 3.3) < .05 and lasted == 18, "a dodge from standing covers %.2f m in %.2f s" % [absf(across() - side), lasted * tick])
	await ticks(4)
	var swung := absf(rad_to_deg(angle_difference(facing, hero.body.rotation.y)))
	check(swung < 2.0, "and leaves the hero facing the way it was, within %.1f degrees" % swung)
	key(KEY_SHIFT)
	check(dodges.size() == 1, "a second Shift during the rest does not dodge at once")
	await ticks(10)
	var kept := dodges.size() == 2
	check(kept and dodges[1] - dodges[0] + 1 == 30, "but it is kept, and dodges on the rest's last tick, tick %d of 30" % (dodges[1] - dodges[0] + 1 if kept else -1))
	await stand(DECK)
	key(KEY_SHIFT)
	await ticks(20)
	key(KEY_SHIFT)
	await ticks(20)
	check(dodges.size() == 1, "a Shift 0.17 s before the rest ends is too early, and is dropped")
	await stand(DECK)
	hold("ui_up", true)
	await ticks(40)
	side = across()
	key(KEY_SHIFT)
	var slowest := INF
	for i in 18:
		await ticks(1)
		slowest = minf(slowest, -hero.velocity.z)
	hold("ui_up", false)
	if griffin:
		check(absf(hero.camera.global_position.x) <= Explorer.BRIDGE_EYE_LIMIT + .001,
			"the shoulder camera stays inside the bridge lanterns during a running dodge")
	check(slowest > full_speed - .1 and absf(absf(across() - side) - 3.3) < .05, "a dodge at a run keeps the run: never under %.2f m/s up the route while %.2f m across" % [slowest, absf(across() - side)])
	await stand(DECK)
	hold("ui_up", true)
	await ticks(40)
	facing = hero.body.rotation.y
	key(KEY_SHIFT)
	await ticks(9)
	hold("ui_up", false)
	await ticks(60)
	swung = absf(rad_to_deg(angle_difference(facing, hero.body.rotation.y)))
	check(swung < 2.0, "letting go of the run half way through a dodge leaves the hero facing as it ran, within %.1f degrees" % swung)
	await stand(DECK)
	hold("ui_up", true)
	await ticks(40)
	facing = hero.body.rotation.y
	key(KEY_SHIFT)
	await ticks(18)
	hold("ui_up", false)
	await ticks(60)
	swung = absf(rad_to_deg(angle_difference(facing, hero.body.rotation.y)))
	# The same with a key that points another way than the hero faces: back,
	# first held half way through a dodge from standing.
	await stand(DECK)
	facing = hero.body.rotation.y
	key(KEY_SHIFT)
	await ticks(9)
	hold("ui_down", true)
	await ticks(9)
	hold("ui_down", false)
	await ticks(60)
	var veered := absf(rad_to_deg(angle_difference(facing, hero.body.rotation.y)))
	check(swung < 2.0 and veered < 2.0, "and so does letting go just as the dodge ends: of the run, within %.1f degrees, and of a key first held in the dodge, within %.1f" % [swung, veered])
	# A dodge made earlier with no key held does not decide a later facing: a
	# short step taken while a cast holds the body ends the same way with it as
	# without it, from the same spot.
	var spot := LANE
	var ended: Array[float] = []
	var staged_right := true
	var turned_free := INF
	for after_dodge: bool in [true, false]:
		await stand(spot)
		if after_dodge:
			key(KEY_SHIFT)
			await ticks(60)
			spot = hero.global_position
		staged_right = staged_right and dodges.size() == (1 if after_dodge else 0)
		key(KEY_F)
		await ticks(2)
		staged_right = staged_right and hero.cast > .5
		hold("ui_left", true)
		await ticks(16)
		# The cast must still hold the body as the key is let go, and the step
		# must turn it once the cast lets go: otherwise nothing is tried here.
		staged_right = staged_right and hero._face_hold > 0
		var held_to := hero.body.rotation.y
		hold("ui_left", false)
		await ticks(60)
		turned_free = minf(turned_free, absf(rad_to_deg(angle_difference(held_to, hero.body.rotation.y))))
		ended.append(angle_difference(hero.steer, hero.body.rotation.y))
	swung = absf(rad_to_deg(angle_difference(ended[0], ended[1])))
	check(staged_right and turned_free > 45.0 and swung < 2.0, "a step taken during a cast turns the hero %.0f degrees once the cast lets go, and ends facing the same way after an earlier dodge as without one, within %.1f degrees%s" % [turned_free, swung, "" if staged_right else ", but not as staged: the dodge, the cast or its hold on the body was missing"])

	# The body turns to the keys at once.
	await stand(DECK)
	hold("ui_left", true)
	await ticks(40)
	facing = hero.body.rotation.y
	hold("ui_left", false)
	hold("ui_right", true)
	var began := -1
	for i in 30:
		await late.done
		if began < 0 and absf(angle_difference(facing, hero.body.rotation.y)) > deg_to_rad(10.0):
			began = i
	hold("ui_right", false)
	check(began >= 0 and began <= 2, "on a turn back the body starts round %d frames after the key" % began)

	# Holding back brings the view half a turn round, the same way from every
	# heading. Half a turn is as far by either, and rounding used to pick: from
	# the first four of these it came round the other way.
	var round_right := 0
	# Off the bridge first: its hold on the view lasts a tick after the hero is
	# moved away, and would shift the first heading.
	await stand(LANE)
	for heading: float in TURNS:
		await stand(LANE, heading)
		hold("ui_down", true)
		# Where the view stands on the last frame before it starts round. It
		# eases toward the route while back is held, so that is not the heading.
		var stood := hero.steer
		var turns := false
		for i in 120:
			turns = hero._carried
			if turns:
				break
			stood = hero.steer
			await process_frame
		if turns:
			# It comes round by the right and never past half a turn, read on every
			# frame. It ends half a turn from there, stands down, and has not moved
			# a tenth of a second later with back still held.
			var off := func() -> bool: return angle_difference(stood - .001, hero.steer) > .002
			var done: bool = await wait_for(func() -> bool: return off.call() or not hero._turning, 128)
			var settled := hero.steer
			await ticks(6)
			if done and not off.call() and absf(angle_difference(stood, settled)) > 3.1 and absf(angle_difference(settled, hero.steer)) < .001:
				round_right += 1
		release()
	check(round_right == TURNS.size(), "holding back brings the view half a turn round to the right, and no further, from %d of %d headings" % [round_right, TURNS.size()])

	# Holding back, then adding a side key while the view swings round. A is
	# the left of the view as it will be, which is +X when it began up the route.
	for held: String in ["ui_left", "ui_right"]:
		await stand(LANE)
		hold("ui_down", true)
		var about: bool = await wait_for(func() -> bool: return hero._carried, 120)
		await ticks(5)
		hold(held, true)
		slowest = INF
		for i in 60:
			await ticks(1)
			slowest = minf(slowest, hero.pace)
		var heading := hero.velocity
		release()
		var hand := 1.0 if held == "ui_left" else -1.0
		check(about and slowest > 5.0 and heading.z > 3.0 and heading.x * hand > 3.0, "back with %s added mid-turn keeps going down the route and to that side: never under %.2f m/s, ending %.1f m/s down it and %.1f across" % ["A" if held == "ui_left" else "D", slowest, heading.z, heading.x])

	# Leaving the look back down the mountain with a side key.
	var jolt := 0.0
	var looked := 0
	for offset: float in [.19, -.19]:
		for held: String in ["ui_left", "ui_right"]:
			await stand(RAMP, offset)
			if await wait_for(func() -> bool: return hero.gaze > .98, 600):
				looked += 1
			await late.done
			yaw = hero.camera.global_rotation.y
			hold(held, true)
			for i in 45:
				await late.done
				jolt = maxf(jolt, absf(rad_to_deg(angle_difference(yaw, hero.camera.global_rotation.y))))
				yaw = hero.camera.global_rotation.y
			release()
	check(looked == 4 and jolt < 15.0, "the look back comes in %d of 4 tries, and leaving it with A or D never turns the view more than %.1f degrees in a frame" % [looked, jolt])

	# The low pass's shadow settles ahead of the hero as drawn and then comes at
	# it, and keeps an even course on screen through both: its step from frame
	# to frame changes only a little.
	await stand(Vector3(0, 0, -98))
	hold("ui_up", true)
	await ticks(30)
	game.cues.passing = Cues.Pass.ARMED
	await late.done
	await late.done
	var ahead: float = game.cues.pass_z - hero.body.global_position.z
	var stride := 0.0
	var bump := 0.0
	var settling := 0
	var lurch := 0.0
	var coming := 0
	for i in 130:
		await late.done
		var sweeping: bool = game.cues.passing == Cues.Pass.SWEEP
		if (not sweeping and game.cues.passing != Cues.Pass.LOCK) or (sweeping and game.cues.pass_time > .6 * Cues.CONTACT):
			break
		var gap: float = game.cues.pass_z - hero.body.global_position.z
		if sweeping:
			# As the sweep begins the shadow lets go of the hero, and its step
			# changes once by design.
			coming += 1
			if coming > 3:
				lurch = maxf(lurch, absf(gap - ahead - stride))
		else:
			if settling > 0:
				bump = maxf(bump, absf(gap - ahead - stride))
			settling += 1
		stride = gap - ahead
		ahead = gap
	game.cues.finish()
	hold("ui_up", false)
	check(settling >= 50 and bump < .04 and coming >= 40 and lurch < .02, "the low pass's shadow keeps an even course against the drawn hero: its step never changes by more than %.3f m over %d frames as it settles, nor %.3f m over %d as it comes" % [bump, settling, lurch, coming])

	# Nothing is kept across a restart or a miss.
	await stand(DECK)
	game.checkpoint = 2
	key(KEY_SHIFT)
	await ticks(2)
	key(KEY_SPACE)
	key(KEY_R)
	await wait_for(func() -> bool: return not game._busy, 300)
	await ticks(30)
	check(leaps.is_empty() and hero.is_on_floor(), "Space in a dodge, then R: no leap at the checkpoint")
	game.cues.finish()
	await stand(DECK)
	game._miss("test")
	var taken: bool = hero.frozen
	# Pressed while the knock is wearing off: without the freeze, keys pressed
	# here are still waiting when it ends, a moment before the hero is put back.
	await ticks(28)
	key(KEY_SHIFT)
	key(KEY_SPACE)
	await wait_for(func() -> bool: return not game._busy, 300)
	await ticks(30)
	check(taken and dodges.is_empty() and leaps.is_empty() and not hero.frozen, "a miss takes the keys away at once: Shift and Space do nothing, and control comes back")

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
