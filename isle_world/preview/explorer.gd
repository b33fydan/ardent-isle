extends CharacterBody3D
## Red Scarf on foot for the walkthrough: movement, leap, dodge and the chase camera.
## The world scene never refers to this. The journey script owns and places it.

## A boot touches down.
signal stepped
signal leapt
signal landed
signal dodged

const Plumage := preload("res://plumage.gd")
## How Red Scarf handles. The walk reaches full speed in a fifth of a second
## and stops in a seventh. The leap is a quick high hop that falls faster than
## it rises: 1.6 m up and 0.6 s in the air. The boss scene keeps its own, older
## numbers.
const WALK := 6.2
const EAGER := 1.6
const PUSH := 40.0
## Stopping and turning back bite this much harder than setting off. 1 for
## no harder.
const BRAKE := 1.3
const LEAP := 9.6
const RISE := 30.0
const FALL := 36.0
const DODGE_TIME := .3
const STEP_LENGTH := 3.3
const DODGE_REST := .5
## How much of the run carries on across a dodge. At 0 a dodge stops the run.
const CARRY := 1.0
## A Shift pressed this long before a dodge can start still counts.
const DODGE_EARLY := .15
## Radians a second the view turns with A and D, and when holding back.
const TURN := 2.0
const ABOUT := 5.5
## Walking speed kept while holding focus.
const FOCUS_PACE := .8
## Steps come quicker than the shared rig takes them, so the feet patter.
const PATTER := 1.9
## After a landing or a start from rest the next boot stays quiet this long,
## so neither is heard twice.
const STEP_GAP := .09
## Each step lifts the whole figure this far, in metres at the rig's full pace:
## most when the feet are furthest apart, nothing as they pass.
const HOP := .03
## The squash spring: how fast it rings, in radians a second, and how soon it
## dies out, which must stay below 1. Then the kick it gets on take-off, and on
## landing for each metre a second of fall, up to a most.
const SPRING := 24.0
const SPRING_DAMP := .45
const SPRING_LEAP := 4.0
const SPRING_LAND := .4
const SPRING_LAND_MOST := 4.0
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
const LEAP_FOLLOW := .56

var body: Node3D = preload("res://art/hero.glb").instantiate()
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
var dodge := 0.0
var cooldown := 0.0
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
var _dash := Vector3.ZERO
var _planar := Vector3.ZERO
var _ground := 0.0
var _floor_y := 0.0
var _leap_buffer := 0.0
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
## Squash, positive, and stretch, negative, on a small spring.
var _squash := 0.0
var _squash_speed := 0.0
## Movement runs on physics ticks and frames are drawn between them. These hold
## where the hero stood, how high and which way the view faced one tick ago.
var _was_at := Vector3.ZERO
var _was_lift := 0.0
var _was_steer := 0.0
var _drawn_lift := 0.0
## How much longer a Shift that came too soon is kept.
var _dodge_buffer := 0.0
## The part of the run that carries on across a dodge.
var _keep := Vector3.ZERO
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
	rig = Plumage.new(nobody, body)
	nobody.free()
	body.rotation.y = _face_goal
	camera.top_level = true
	camera.fov = LENS
	camera.near = .08
	camera.far = 800.0
	add_child(camera)
	_probe.radius = .24
	_floor_y = position.y
	_ground = position.y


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
			# Kept through a dodge that is under way, then a moment more.
			_leap_buffer = .14 + dodge
		KEY_SHIFT:
			_dodge_buffer = DODGE_EARLY
			sidestep()


func sidestep() -> void:
	if frozen or cooldown > 0 or hurt > 0 or not is_on_floor():
		return
	_dodge_buffer = 0.0
	var right := Basis(Vector3.UP, steer).x
	var axis := movement().x
	if absf(axis) < .1:
		var away := dodge_bias
		if away == 0.0:
			away = -1.0 if global_position.x > 0 else 1.0
		axis = away * (signf(right.x) if absf(right.x) > .2 else 1.0)
	_dash = right * signf(axis)
	lean = signf(axis)
	cooldown = DODGE_REST
	dodge = DODGE_TIME
	# A Space already waiting is kept through the dodge, as one pressed during
	# it is.
	if _leap_buffer > 0:
		_leap_buffer += DODGE_TIME
	# Only the part of the run along the dodge is replaced.
	_keep = (_planar - _dash * _dash.dot(_planar)) * CARRY
	_coasting = true
	dodged.emit()


## Knocked off balance by a miss.
func knock(push: Vector3) -> void:
	hurt = .55
	dodge = 0.0
	_planar = Vector3(push.x, 0, push.z)
	velocity.y = push.y
	shake = .16


func place(at: Vector3, heading: float = 0.0) -> void:
	global_position = at
	velocity = Vector3.ZERO
	_planar = Vector3.ZERO
	steer = heading
	look = 0.0
	gaze = 0.0
	hurt = 0.0
	dodge = 0.0
	cooldown = 0.0
	lift = 0.0
	_ground = at.y
	_floor_y = at.y
	_depth = 1.0
	_side = 1.0
	shoulder = 1.0
	_shoulder = 1.0
	_face_goal = heading + PI - .56
	body.rotation.y = _face_goal
	_leap_buffer = 0.0
	_dodge_buffer = 0.0
	_dash = Vector3.ZERO
	_keep = Vector3.ZERO
	_wish = Vector3.ZERO
	_coasting = false
	_turning = false
	_carried = false
	_back_held = 0.0
	_swing = 0.0
	_airborne = false
	_squash = 0.0
	_squash_speed = 0.0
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


func horn() -> Vector3:
	return (rig.clothes.Horn as Node3D).to_global(Vector3(.145, .414, .932))


## Count a timer down. The last sliver counts as nothing: eighteen sixtieths
## do not quite add up to .3, which left one still tick at the end of a dodge.
func _spend(left: float, delta: float) -> float:
	left -= delta
	return left if left > 1e-6 else 0.0


func _physics_process(delta: float) -> void:
	_was_at = global_position
	_was_lift = lift
	_was_steer = steer
	if staged:
		return
	cooldown = _spend(cooldown, delta)
	hurt = _spend(hurt, delta)
	_leap_buffer = maxf(_leap_buffer - delta, 0)
	_dodge_buffer = maxf(_dodge_buffer - delta, 0)
	if _dodge_buffer > 0:
		sidestep()
	var move := Vector2.ZERO if frozen or hurt > 0 else movement()
	# Holding back turns Red Scarf round. The camera swings in behind while the
	# held key keeps meaning the same way in the world.
	if move.y > .5 and (_carried or absf(move.x) < .3) and not route_lock:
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
	var speed := (WALK + EAGER * clampf(-wish.z, 0, 1)) * lerpf(1.0, FOCUS_PACE, aim_zoom)
	var goal := wish * speed
	if dodge > 0:
		var left := dodge / DODGE_TIME
		dodge = _spend(dodge, delta)
		var after := dodge / DODGE_TIME
		# The run carries on across the dodge, and a key held along it takes
		# over as the dodge slows, so the hero comes out of it at a walk.
		_keep = _keep.move_toward((goal - _dash * _dash.dot(goal)) * CARRY, delta * PUSH)
		var along := maxf(STEP_LENGTH * (left * left - after * after) / delta, _dash.dot(goal) * CARRY)
		_planar = _dash * along + _keep
	else:
		_dash = Vector3.ZERO
		# Only the player's own stop and turn back bite harder. A knock and a
		# hero held still for a scene slow down as they always did.
		var braking := not frozen and hurt <= 0 and (goal == Vector3.ZERO or _planar.dot(goal) < 0)
		_planar = _planar.move_toward(goal, delta * PUSH * (BRAKE if braking else 1.0))
	velocity.x = _planar.x
	velocity.z = _planar.z
	if is_on_floor():
		_ground = global_position.y
		if _leap_buffer > 0 and hurt <= 0 and dodge <= 0 and not frozen:
			_leap_buffer = 0
			velocity.y = LEAP
			# A leap straight off a landing still shows its stretch.
			_squash_speed = minf(_squash_speed, 0.0) - SPRING_LEAP
			leapt.emit()
		elif velocity.y < 0:
			velocity.y = 0
	else:
		velocity.y -= (RISE if velocity.y > 0 else FALL) * delta
	var falling := -velocity.y
	move_and_slide()
	if is_on_floor() and _airborne and falling > 3.0:
		_squash_speed = maxf(_squash_speed, 0.0) + minf(falling * SPRING_LAND, SPRING_LAND_MOST)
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
	if keyed and dodge <= 0 and _dash == Vector3.ZERO:
		_coasting = false
	if _face_hold <= 0 and (keyed or (pace > .5 and not _coasting)) and dodge <= 0 and _dash == Vector3.ZERO and hurt <= 0:
		var local := Basis(Vector3.UP, steer).inverse() * toward
		_face_goal = atan2(toward.x, toward.z) - .56 * clampf(-local.z / toward.length(), 0, 1)
	body.rotation.y = lerp_angle(body.rotation.y, _face_goal, 1 - exp(-delta * 15))
	var tilt := lean * sin(PI * dodge / DODGE_TIME)
	var gait := minf(pace / 6.6 + absf(tilt), 1.1)
	# The stride is stepped backward: that way round each foot lifts as it
	# swings forward and is down as it pushes back.
	rig.run(clock, -delta * PATTER, gait, _drawn_lift, cast, gust, tilt, hurt * 2)
	# A foot sounds as each sole comes down to the ground, which is where the
	# stride passes a whole half turn, and at once on a start from rest, so the
	# ear hears the steps the eye sees.
	var beat := floori(rig.stride / PI)
	var afoot := pace > .25 and is_on_floor() and hurt <= 0 and dodge <= 0
	if afoot and clock - _arrived >= STEP_GAP and (beat != _beat or (_resting and clock - _patted >= STEP_GAP)):
		if _resting:
			_arrived = clock
		_patted = clock
		stepped.emit()
	_beat = beat
	if is_on_floor():
		_resting = pace <= .25
	# A stretch as the feet leave the ground and a squash as they land. The
	# spring is stepped exactly, so it reads the same at any frame rate.
	var decay := SPRING_DAMP * SPRING
	var ring := SPRING * sqrt(1.0 - SPRING_DAMP * SPRING_DAMP)
	var fade := exp(-decay * delta)
	var turn := Vector2.from_angle(ring * delta)
	var was := _squash
	_squash = fade * (was * turn.x + (_squash_speed + decay * was) / ring * turn.y)
	_squash_speed = fade * (_squash_speed * turn.x - (SPRING * SPRING * was + decay * _squash_speed) / ring * turn.y)
	var press := clampf(_squash, -.2, .2)
	body.scale = SIZE * Vector3(1 + .55 * press, 1 - press, 1 + .55 * press)
	# Each step lifts the whole figure a little, in time with the rig's own bounce.
	# Off the ground it stands down, so a leap keeps its arc.
	var hop := HOP * gait * absf(sin(rig.stride)) * maxf(0.0, 1.0 - 4.0 * _drawn_lift)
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
	var view := drawn_steer + look - _glance.x * .34
	var base := Basis(Vector3.UP, view)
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
	camera.rotation = Vector3(_pitch + .007 * gust, view, shake * .21 * sin(clock * 45))
	camera.fov = lerpf(LENS, GAZE_LENS, gaze) - aim_zoom * 8.0 + swift * 3.0 + gust * 1.1
