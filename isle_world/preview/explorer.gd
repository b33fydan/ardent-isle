extends CharacterBody3D
## Player on foot for the walkthrough: movement, leap, dodge and the chase camera.
## The world scene never refers to this. The journey script owns and places it.

## A boot touches down.
signal stepped
signal leapt
signal landed
signal dodged

const Plumage := preload("res://plumage.gd")
const Handling := preload("res://isle_world/preview/handling.gd")
const GriffinView := preload("res://storm/griffin_view.gd")
const VillageCamera := preload("res://isle_world/preview/village_camera.gd")
const Griffin := preload("res://ridge_griffin.gd")
## Radians a second the view turns with A and D, and when holding back.
const TURN := 2.0
const ABOUT := 5.5
## Steps come quicker than the shared rig takes them, so the feet patter.
const PATTER := Handling.PATTER
## After a landing or a start from rest the next boot stays quiet this long,
## so neither is heard twice.
const STEP_GAP := .09
## Each step lifts the whole figure this far, in metres at the rig's full pace:
## most when the feet are furthest apart, nothing as they pass.
const HOP := .03
## The shared hero model stands 2.5 m to the top of its comb. On the walk up
## it is drawn smaller, so the village reads larger around it.
const SIZE := .76
## The outline the journey keeps cold lanterns clear of, from behind, in metres
## at full size and a little generous: the top of the comb and of the scarf,
## and how far the horn reaches to the right, the neck to the left and the
## scarf beyond it.
const COMB := 2.85
const SILK_TOP := 2.3
const HORN_REACH := 1.1
const NECK_REACH := .6
const SILK_REACH := 2.0
## The chase camera's seat behind the hero: to the side, above the feet, back.
## It sits above the comb and looks a little down, so a lantern down the path
## shows over the hero's head. The long look down the mountain has its own
## seat and a narrower lens.
const LENS := 58.0
const SEAT := Vector3(1.9, 3.0, 6.8)
const TILT := -.05
const GAZE_LENS := 37.0
const GAZE_SEAT := Vector3(1.15, 2.41, 5.81)
## How much of a leap's height the camera rises with. The less it follows,
## the higher the leap shows on screen.
const LEAP_FOLLOW := Handling.LEAP_FOLLOW
# The narrow deck has decorative lantern posts at x = +/-5.16 m.
const BRIDGE_EYE_LIMIT := 3.9

var body := Node3D.new()
var chicken: Node3D = preload("res://art/hero.glb").instantiate()
var griffin: Griffin
var griffin_enabled := false
var setup := GriffinView.profile()
var view := GriffinView.new()
var village_camera := VillageCamera.new()
var shelter := 0.
var mouse_look: bool:
	get: return griffin_enabled and view.lock_mouse
var rig: Plumage
var camera := Camera3D.new()
var clock := 0.0
## Heading that movement is relative to. 0 faces up the route, toward -Z.
var steer := 0.0
## Extra camera yaw on top of steer: the opening swing and the look back.
var look := 0.0
## Where the camera stands: 1 over the right shoulder, -1 the left, 0 straight
## behind. The journey picks the one that keeps cold lanterns clear of the body.
var shoulder := 1.0
var lantern_lift := 0.
var _lift_boom := 0.
## 0 to 1: lift and narrow the camera for the long view down the mountain.
var gaze := 0.0
## Cursor offset from the middle of the screen, -1 to 1, for a gentle glance.
var peek := Vector2.ZERO
## Height above the ground the hero last stood on.
var lift := 0.0
## Where the hero is drawn this frame and which way the view faces: part way
## from the last physics tick to the latest. Anything that must sit still
## against the drawn hero follows these, not the position and steer. A node
## whose frame comes before the hero's calls settle() first.
var drawn_at := Vector3.ZERO
var drawn_steer := 0.0
var cast := 0.0
var gust := 0.0
var hurt := 0.0
var motion := Handling.new()
var dodge: float:
	get: return motion.dodge
var cooldown: float:
	get: return motion.cooldown
var lean := 0.0
var shake := 0.0
var focus := false
var aim_zoom := 0.0
## No input while frozen. Staged also parks the camera for the closing shot.
var frozen := false
var staged := false
## On the crossing the camera stays square to the lanes and A/D only sidesteps.
var route_lock := false
## Which way a bare Shift should go along world X when a lane is marked.
var dodge_bias := 0.0
var pace := 0.0
var _planar := Vector3.ZERO
var _ground := 0.0
var _floor_y := 0.0
var _face_goal := PI - .56
var _face_hold := 0.0
var _pitch := TILT
var _depth := 1.0
var _side := 1.0
var _shoulder := 1.0
var _glance := Vector2.ZERO
## Which half of the stride the feet are in, when the hero last landed or set
## off, when a boot last sounded and whether the hero is standing: for sounding
## each boot as it touches down.
var _beat := 0
var _arrived := -1.0
var _patted := -1.0
var _resting := true
var _probe := SphereShape3D.new()
var _back_held := 0.0
var _carried := false
var _carry := Basis.IDENTITY
var _turning := false
var _turn_goal := 0.0
var _swing := 0.0
var _airborne := false
## Movement runs on physics ticks and frames are drawn between them. These hold
## where the hero stood, how high and which way the view faced one tick ago.
var _was_at := Vector3.ZERO
var _was_lift := 0.0
var _was_steer := 0.0
var _drawn_lift := 0.0
## Where the keys point, in the world. The body faces it at once.
var _wish := Vector3.ZERO
## A dodge has been made and no key has been held since it ended. What is left
## of its speed is not a way to face.
var _coasting := false


func _ready() -> void:
	collision_layer = 4
	collision_mask = 1
	floor_snap_length = .35
	floor_constant_speed = true
	var capsule := CapsuleShape3D.new()
	capsule.radius = .42
	capsule.height = 1.3
	var shape := CollisionShape3D.new()
	shape.shape = capsule
	shape.position.y = .65
	add_child(shape)
	body.scale = Vector3.ONE * SIZE
	add_child(body)
	var nobody := Node3D.new()
	body.add_child(chicken)
	rig = Plumage.new(nobody, chicken)
	set_griffin(get_tree().get_meta("first_flame_griffin", "--griffin" in OS.get_cmdline_user_args()))
	nobody.free()
	body.rotation.y = _face_goal
	camera.top_level = true
	camera.fov = LENS
	camera.near = .08
	camera.far = 800.0
	village_camera.setup(camera)
	add_child(camera)
	_probe.radius = .24
	_floor_y = position.y
	_ground = position.y


func set_griffin(enabled: bool) -> void:
	griffin_enabled = enabled
	village_camera.clear_lens()
	shelter = 0.
	motion.configure(setup if enabled else {})
	view.reset(global_position)
	focus = false
	aim_zoom = 0.
	if enabled and not griffin:
		griffin = Griffin.new()
		body.add_child(griffin)
	if griffin:
		griffin.visible = enabled
	chicken.visible = not enabled


func orbit(pixels: Vector2) -> void:
	if route_lock or staged or frozen:
		return
	view.orbit(pixels, setup, aim_zoom, true)
	# Apply mouse yaw immediately, including between physics ticks.
	steer = wrapf(steer + view.look.x, -PI, PI)
	_was_steer = wrapf(_was_steer + view.look.x, -PI, PI)
	view.look.x = 0.


func movement() -> Vector2:
	var move := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
	move.x += int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A))
	move.y += int(Input.is_physical_key_pressed(KEY_S)) - int(Input.is_physical_key_pressed(KEY_W))
	return move.limit_length()


func _unhandled_input(event: InputEvent) -> void:
	var key := event as InputEventKey
	if frozen or key == null or not key.pressed or key.echo:
		return
	match key.keycode:
		KEY_SPACE:
			motion.queue_jump(setup.buffer if griffin_enabled else Handling.LEAP_EARLY)
		KEY_SHIFT:
			motion.dodge_buffer = setup.early if griffin_enabled else Handling.DODGE_EARLY
			sidestep()


func sidestep() -> void:
	if frozen or cooldown > 0 or hurt > 0 or not is_on_floor():
		return
	var right := Basis(Vector3.UP, steer).x
	var axis := movement().x
	if absf(axis) < .1:
		var away := dodge_bias
		if away == 0.0:
			away = -1.0 if global_position.x > 0 else 1.0
		axis = away * (signf(right.x) if absf(right.x) > .2 else 1.0)
	lean = signf(axis)
	if griffin_enabled:
		motion.sidestep(right * lean, _planar, setup)
	else:
		motion.begin_dodge(right * lean, _planar)
	_coasting = true
	dodged.emit()


## Knocked off balance by a miss.
func knock(push: Vector3) -> void:
	hurt = .55
	motion = Handling.new()
	if griffin_enabled:
		motion.configure(setup)
	_planar = Vector3(push.x, 0, push.z)
	velocity.y = push.y
	shake = .16


func place(at: Vector3, heading: float = 0.0) -> void:
	global_position = at
	shelter = 0.
	village_camera.clear_lens()
	velocity = Vector3.ZERO
	_planar = Vector3.ZERO
	steer = heading
	look = 0.0
	view.reset(at)
	lantern_lift = 0.
	_lift_boom = 0.
	aim_zoom = 0.
	gaze = 0.0
	hurt = 0.0
	motion = Handling.new()
	if griffin_enabled:
		motion.configure(setup)
	lift = 0.0
	_ground = at.y
	_floor_y = at.y
	_depth = 1.0
	_side = 1.0
	shoulder = 1.0
	_shoulder = 1.0
	_face_goal = heading + PI - (0. if mouse_look else .56)
	body.rotation.y = _face_goal
	_wish = Vector3.ZERO
	_face_hold = 0.
	_resting = true
	_coasting = false
	_turning = false
	_carried = false
	_back_held = 0.0
	_swing = 0.0
	_airborne = false
	body.scale = Vector3.ONE * SIZE
	body.position = Vector3.ZERO
	_was_at = at
	_was_lift = 0.0
	_was_steer = heading
	drawn_at = at
	_drawn_lift = 0.0
	drawn_steer = heading
	if is_inside_tree() and not staged:
		_frame(1.0)


## Stand still at a spot for the closing shot. Another camera takes the view.
func stage_at(at: Vector3, facing: float) -> void:
	frozen = true
	staged = true
	place(at)
	_face_goal = facing
	body.rotation.y = facing
	camera.current = false


func face_point(at: Vector3, hold: float = .35) -> void:
	var to := at - global_position
	_face_goal = atan2(to.x, to.z) - .4
	_face_hold = hold


func cast_origin() -> Vector3:
	if griffin_enabled:
		return griffin.tip()
	return (rig.clothes.Horn as Node3D).to_global(Vector3(.145, .414, .932))


func _physics_process(delta: float) -> void:
	_was_at = global_position
	_was_lift = lift
	_was_steer = steer
	if staged:
		return
	motion.tick(delta)
	hurt = Handling.spend(hurt, delta)
	if motion.dodge_buffer > 0:
		sidestep()
	var move := Vector2.ZERO if frozen or hurt > 0 else movement()
	# Holding back turns Red Scarf round. The camera swings in behind while the
	# held key keeps meaning the same way in the world.
	if not mouse_look and move.y > .5 and (_carried or absf(move.x) < .3) and not route_lock:
		_back_held += delta
		if _back_held > .3 and not _carried:
			_carried = true
			_carry = Basis(Vector3.UP, steer)
			_turn_goal = steer + PI
			_turning = true
	else:
		_back_held = 0.0
		_carried = false
	if route_lock:
		_turning = false
		_swing = 0.0
		steer = lerp_angle(steer, 0.0, 1 - exp(-delta * 3.0))
	elif mouse_look:
		# The mouse steers. A/D strafe, S backs up, as on the ridge.
		_turning = false
		_swing = 0.
	elif _turning:
		_swing = 0.0
		# Half a turn is as far one way as the other. The view always comes
		# round the same way; rounding used to pick, and one heading in ten
		# went the other.
		var gap := angle_difference(steer, _turn_goal)
		steer -= minf(absf(gap), ABOUT * delta)
		_turning = absf(gap) > .01
	elif not frozen and not _carried:
		# A and D carry the camera round in an arc, easing in over a tenth of
		# a second. Heading up or down the route alone eases it square again,
		# so the way on stays in view.
		_swing = move_toward(_swing, move.x, delta * 10)
		steer -= _swing * TURN * delta
		if absf(move.y) > .3 and absf(move.x) < .25:
			var along := 0.0 if cos(steer) > -.25 else PI
			steer = lerp_angle(steer, along, 1 - exp(-delta * .8))
	else:
		_swing = 0.0
	var frame := Basis(Vector3.UP, steer)
	var wish := frame * Vector3(move.x, 0, move.y)
	if _carried:
		# The back key keeps the way it first pointed. A and D go to the left and
		# right of the view as it will be once it has come round.
		wish = (_carry.z * move.y - _carry.x * move.x).limit_length()
	_wish = wish
	var control: float = setup.air if griffin_enabled and not is_on_floor() else 1.
	var forward := -move.y if griffin_enabled else -wish.z
	# Scale the requested stride, keeping the full Studio acceleration, leap
	# and dash. The lane past the orchard always runs at the normal pace.
	if griffin_enabled and global_position.z > -70. and Input.is_key_pressed(KEY_CTRL) and not focus:
		wish *= .4
	_planar = motion.move(delta, _planar, wish, forward, aim_zoom, not frozen and hurt <= 0, control)
	if griffin_enabled:
		view.bank = lerpf(view.bank, -move.x * setup.lean * minf(1., _planar.length()/4.), 1.-exp(-delta*11.))
	velocity.x = _planar.x
	velocity.z = _planar.z
	if is_on_floor():
		_ground = global_position.y
		if motion.takeoff(true, hurt <= 0 and not frozen):
			velocity.y = setup.launch if griffin_enabled else Handling.LEAP
			leapt.emit()
		elif velocity.y < 0:
			velocity.y = 0
	else:
		velocity.y = Handling.fall(velocity.y, delta, setup.gravity, setup.fall) if griffin_enabled else Handling.fall(velocity.y, delta)
	var falling := -velocity.y
	move_and_slide()
	if is_on_floor() and _airborne and falling > 3.0:
		motion.touch_down(falling)
		if hurt <= 0:
			# The clock moves once a frame, after the ticks: stamp the frame to come.
			_arrived = clock + delta
			landed.emit()
	_airborne = not is_on_floor()
	lift = 0.0 if is_on_floor() else maxf(0, global_position.y - _ground)


## Work out where the hero is drawn this frame: part way from the last physics
## tick to this one, so the hero and the view move evenly on a screen that does
## not refresh in step with the ticks. A frame's ticks are over before any
## node's frame begins, so a node whose frame comes first, as the journey's
## does, may call this and get the same answer the hero will.
func settle() -> void:
	var between := Engine.get_physics_interpolation_fraction()
	drawn_at = _was_at.lerp(global_position, between)
	_drawn_lift = lerpf(_was_lift, lift, between)
	drawn_steer = lerp_angle(_was_steer, steer, between)


func _process(delta: float) -> void:
	delta = minf(delta, .06)
	clock += delta
	cast = maxf(0, cast - delta * 3.7)
	shake = move_toward(shake, 0, delta * .35)
	pace = 0.0 if staged else Vector2(_planar.x, _planar.z).length()
	settle()
	_face_hold = maxf(0, _face_hold - delta)
	# The body turns to where the keys point at once; its speed catches up.
	# With no key held it faces the way it is going, but never on what a dodge
	# left behind: the hero comes out of a dodge looking where it looked going
	# in, until a key says otherwise. Until the first tick after a dodge _wish
	# is still the dodge's own last reading of the keys, and _dash is still
	# set: a key let go as the dodge ended must not count as held.
	var keyed := _wish.length() > .1
	var toward := _wish if keyed else _planar
	# A key held once the dodge is over ends the coasting, even while a cast
	# or the look back is holding the facing.
	if keyed and dodge <= 0 and motion.dash == Vector3.ZERO:
		_coasting = false
	if mouse_look and not staged and _face_hold <= 0:
		_face_goal = drawn_steer + PI
	elif _face_hold <= 0 and (keyed or (pace > .5 and not _coasting)) and dodge <= 0 and motion.dash == Vector3.ZERO and hurt <= 0:
		var local := Basis(Vector3.UP, steer).inverse() * toward
		var angle := .12 if griffin_enabled else .56
		_face_goal = atan2(toward.x, toward.z) - angle * clampf(-local.z / toward.length(), 0, 1)
	if griffin_enabled:
		body.rotation.y = rotate_toward(body.rotation.y, _face_goal, deg_to_rad(setup.turn) * delta)
	else:
		body.rotation.y = lerp_angle(body.rotation.y, _face_goal, 1 - exp(-delta * 15))
	var tilt := lean * sin(PI * dodge / motion.duration)
	var gait := minf(pace / 6.6 + absf(tilt), 1.1)
	var beat: int
	if griffin_enabled:
		griffin.animate(clock, delta, _planar, _drawn_lift, aim_zoom, tilt, cast, gust, hurt*2, view)
		if shelter > 0.:
			griffin.shelter_ember(shelter)
		beat = griffin.foot_beat()
	else:
		# Run the original chicken rig backwards so the planted foot pushes back.
		rig.run(clock, -delta * PATTER, gait, _drawn_lift, cast, gust, tilt, hurt * 2)
		beat = floori(rig.stride / PI)
	var afoot := pace > .25 and is_on_floor() and hurt <= 0 and dodge <= 0
	if afoot and clock - _arrived >= STEP_GAP and (beat != _beat or (_resting and clock - _patted >= STEP_GAP)):
		if _resting:
			_arrived = clock
		_patted = clock
		stepped.emit()
	_beat = beat
	if is_on_floor():
		_resting = pace <= .25
	body.scale = SIZE * motion.spring(delta)
	# Each step lifts the whole figure a little, in time with the rig's own bounce.
	# Off the ground it stands down, so a leap keeps its arc.
	var hop := 0.0 if griffin_enabled else HOP * gait * absf(sin(rig.stride)) * maxf(0.0, 1.0 - 4.0 * _drawn_lift)
	body.position = drawn_at - global_position + Vector3.UP * hop
	if not staged:
		_frame(delta)


func _reach(space: PhysicsDirectSpaceState3D, from: Vector3, to: Vector3) -> float:
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = _probe
	query.transform = Transform3D(Basis.IDENTITY, from)
	query.motion = to - from
	query.collision_mask = 1
	query.exclude = [get_rid()]
	return space.cast_motion(query)[0]


func _arm(current: float, free: float, delta: float) -> float:
	return minf(free, lerpf(current, free, 1 - exp(-delta * 6)))


## Over the shoulder at chicken height. Walls shorten the arm first and
## slide the camera in behind the hero second, so the body never leaves view.
func _frame(delta: float) -> void:
	_glance = _glance.lerp(peek, 1 - exp(-delta * 4.5))
	var yaw := drawn_steer + look - _glance.x * .34
	if griffin_enabled:
		_griffin_frame(delta, yaw)
		return
	var base := Basis(Vector3.UP, yaw)
	_floor_y = lerpf(_floor_y, drawn_at.y - _drawn_lift, 1 - exp(-delta * 10))
	aim_zoom = lerpf(aim_zoom, 1.0 if focus else 0.0, 1 - exp(-delta * 8))
	var swift := clampf(pace / 7.0, 0, 1)
	var seat := SEAT.lerp(GAZE_SEAT, gaze)
	var anchor := Vector3(drawn_at.x, _floor_y + _drawn_lift * LEAP_FOLLOW, drawn_at.z)
	var head := anchor + Vector3.UP * 1.15
	var back := anchor + base * Vector3(0, seat.y + aim_zoom * .44, seat.z - aim_zoom * .55 + swift * .4)
	var space := get_world_3d().direct_space_state
	_depth = _arm(_depth, _reach(space, head, back), delta)
	back = head.lerp(back, _depth)
	_shoulder = move_toward(_shoulder, shoulder, delta * 2.4)
	var out := back + base * Vector3((seat.x - aim_zoom * .04) * _shoulder, 0, 0)
	_side = _arm(_side, _reach(space, back, out), delta)
	var eye := back.lerp(out, _side)
	eye.y += (1.0 - _depth) * .7
	var rise := get_floor_normal().dot(base.z) if is_on_floor() else 0.0
	_pitch = lerpf(_pitch, TILT + .5 * rise - _glance.y * .1 + aim_zoom * .04, 1 - exp(-delta * 4))
	camera.global_position = eye + Vector3.UP * (.022 * sin(clock * 1.4) + shake * cos(clock * 64) - .08 * gust)
	camera.rotation = Vector3(_pitch + .007 * gust, yaw, shake * .21 * sin(clock * 45))
	camera.fov = lerpf(LENS, GAZE_LENS, gaze) - aim_zoom * 8.0 + swift * 3.0 + gust * 1.1


## Use the same boom as the summit. The village still needs wall probes,
## a slope adjustment and its own long view back down the climb.
func _griffin_frame(delta: float, yaw: float) -> void:
	aim_zoom = view.advance(delta, setup, focus and not route_lock)
	var seat := view.mount(setup, aim_zoom).lerp(GAZE_SEAT, gaze)
	var lens := lerpf(lerpf(setup.fov, setup.aim_fov, aim_zoom), GAZE_LENS, gaze)
	seat = village_camera.frame(seat, lens, drawn_at.z, view.side, aim_zoom, delta, setup)
	yaw += village_camera.turn
	_lift_boom = lerpf(_lift_boom, lantern_lift, 1. - exp(-delta * 6.))
	seat.y += _lift_boom * (1. - aim_zoom) * (1. - village_camera.conversation)
	var anchor := drawn_at - Vector3.UP * _drawn_lift * (1. - LEAP_FOLLOW)
	var pivot := view.follow_target(anchor, delta, setup, aim_zoom, seat.z)
	pivot += village_camera.center
	var rise := get_floor_normal().dot(Basis(Vector3.UP, yaw).z) if is_on_floor() else 0.
	_pitch = lerpf(_pitch, deg_to_rad(setup.pitch) + .5 * rise, 1. - exp(-delta * 5.))
	if route_lock:
		view.look.y = move_toward(view.look.y, 0., delta*2.)
	var pitch := _pitch + (view.look.y - _glance.y*.1) * (1. - gaze) * (1. - village_camera.conversation) - village_camera.tilt
	var boom := Basis.from_euler(Vector3(pitch * (1. - gaze), yaw, 0))
	var head := anchor + Vector3.UP * 1.15
	var back := pivot + Vector3.UP * seat.y + boom.z * seat.z
	var space := get_world_3d().direct_space_state
	_depth = _arm(_depth, _reach(space, head, back), delta)
	back = head.lerp(back, _depth)
	var out := back + boom.x * seat.x
	_side = _arm(_side, _reach(space, back, out), delta)
	var eye := back.lerp(out, _side) + Vector3.UP * ((1. - _depth) * .7)
	# Only the outer part of a sidestep needs a shorter shoulder offset.
	var deck := smoothstep(73., 78., -eye.z) * (1. - smoothstep(114., 119., -eye.z))
	eye.x = lerpf(eye.x, clampf(eye.x, -BRIDGE_EYE_LIMIT, BRIDGE_EYE_LIMIT), deck)
	camera.global_position = eye
	village_camera.clear_foreground(eye, head)
	camera.rotation = view.rotation(pitch, yaw, clock, setup.shake * (shake * 9. + gust * .5))
	camera.fov = village_camera.lens
