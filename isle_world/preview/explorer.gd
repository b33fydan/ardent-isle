extends CharacterBody3D
## Red Scarf on foot for the walkthrough: movement, leap, dodge and the chase camera.
## The world scene never refers to this. The journey script owns and places it.

signal stepped
signal leapt
signal dodged

const Plumage := preload("res://plumage.gd")
## How Red Scarf handles. The walk reaches full speed in about a sixth of a
## second. The leap is a quick high hop that falls faster than it rises:
## 1.5 m up and 0.6 s in the air. The boss scene keeps its own, older numbers.
const WALK := 6.2
const EAGER := 1.6
const PUSH := 40.0
const LEAP := 9.6
const RISE := 30.0
const FALL := 36.0
const DODGE_TIME := .3
const STEP_LENGTH := 3.3
const DODGE_REST := .5
## Radians a second the view turns with A and D, and when holding back.
const TURN := 2.0
const ABOUT := 5.5
## Walking speed kept while holding focus.
const FOCUS_PACE := .8
## Steps come quicker than the shared rig takes them, so the feet patter.
const PATTER := 1.9
## The shared hero model stands 2.8 m to the top of its comb. On the walk up
## it is drawn smaller, so the village reads larger around it.
const SIZE := .8
## The hero's shape from behind, in metres at full size: the top of the comb
## and of the scarf, and how far the horn reaches to the right, the neck to
## the left and the scarf beyond it.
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
var _step := 0.0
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
			_leap_buffer = .14
		KEY_SHIFT:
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
	_dash = right * signf(axis)
	lean = signf(axis)
	cooldown = DODGE_REST
	dodge = DODGE_TIME
	_planar = Vector3.ZERO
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
	_turning = false
	_carried = false
	_back_held = 0.0
	_swing = 0.0
	_airborne = false
	_squash = 0.0
	_squash_speed = 0.0
	body.scale = Vector3.ONE * SIZE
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


func face_point(at: Vector3, hold: float = .7) -> void:
	var to := at - global_position
	_face_goal = atan2(to.x, to.z) - .4
	_face_hold = hold


func horn() -> Vector3:
	return (rig.clothes.Horn as Node3D).to_global(Vector3(.145, .414, .932))


func _physics_process(delta: float) -> void:
	if staged:
		return
	cooldown = maxf(cooldown - delta, 0)
	hurt = maxf(hurt - delta, 0)
	_leap_buffer = maxf(_leap_buffer - delta, 0)
	var move := Vector2.ZERO if frozen or hurt > 0 else movement()
	# Holding back turns Red Scarf round. The camera swings in behind while the
	# held key keeps meaning the same way in the world.
	if move.y > .5 and absf(move.x) < .3 and not route_lock:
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
		var gap := angle_difference(steer, _turn_goal)
		steer += signf(gap) * minf(absf(gap), ABOUT * delta)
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
	var frame := _carry if _carried else Basis(Vector3.UP, steer)
	var wish := frame * Vector3(move.x, 0, move.y)
	var speed := (WALK + EAGER * clampf(-wish.z, 0, 1)) * lerpf(1.0, FOCUS_PACE, aim_zoom)
	if dodge > 0:
		var before := dodge / DODGE_TIME
		dodge = maxf(0, dodge - delta)
		var after := dodge / DODGE_TIME
		_planar = _dash * STEP_LENGTH * (before * before - after * after) / delta
	else:
		if _dash != Vector3.ZERO:
			_dash = Vector3.ZERO
			_planar = Vector3.ZERO
		_planar = _planar.move_toward(wish * speed, delta * PUSH)
	velocity.x = _planar.x
	velocity.z = _planar.z
	if is_on_floor():
		_ground = global_position.y
		if _leap_buffer > 0 and hurt <= 0 and dodge <= 0 and not frozen:
			_leap_buffer = 0
			velocity.y = LEAP
			_squash_speed -= 4.0
			leapt.emit()
		elif velocity.y < 0:
			velocity.y = 0
	else:
		velocity.y -= (RISE if velocity.y > 0 else FALL) * delta
	var falling := -velocity.y
	move_and_slide()
	if is_on_floor() and _airborne and falling > 3.0:
		_squash_speed += minf(falling * .5, 5.0)
	_airborne = not is_on_floor()
	lift = 0.0 if is_on_floor() else maxf(0, global_position.y - _ground)


func _process(delta: float) -> void:
	delta = minf(delta, .06)
	clock += delta
	cast = maxf(0, cast - delta * 3.7)
	shake = move_toward(shake, 0, delta * .35)
	pace = 0.0 if staged else Vector2(_planar.x, _planar.z).length()
	if pace > .25 and is_on_floor() and hurt <= 0:
		_step -= delta * pace
		if _step <= 0:
			_step = 1.4
			stepped.emit()
	_face_hold = maxf(0, _face_hold - delta)
	if _face_hold <= 0 and pace > .5 and dodge <= 0 and hurt <= 0:
		var local := Basis(Vector3.UP, steer).inverse() * _planar
		_face_goal = atan2(_planar.x, _planar.z) - .56 * clampf(-local.z / pace, 0, 1)
	body.rotation.y = lerp_angle(body.rotation.y, _face_goal, 1 - exp(-delta * 15))
	var tilt := lean * sin(PI * dodge / DODGE_TIME)
	rig.run(clock, delta * PATTER, minf(pace / 6.6 + absf(tilt), 1.1), lift, cast, gust, tilt, hurt * 2)
	# A stretch as the feet leave the ground and a squash as they land.
	_squash_speed += (-420.0 * _squash - 24.0 * _squash_speed) * delta
	_squash = clampf(_squash + _squash_speed * delta, -.2, .2)
	body.scale = SIZE * Vector3(1 + .55 * _squash, 1 - _squash, 1 + .55 * _squash)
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
	var view := steer + look - _glance.x * .34
	var base := Basis(Vector3.UP, view)
	_floor_y = lerpf(_floor_y, global_position.y - lift, 1 - exp(-delta * 10))
	aim_zoom = lerpf(aim_zoom, 1.0 if focus else 0.0, 1 - exp(-delta * 8))
	var swift := clampf(pace / 7.0, 0, 1)
	var seat := SEAT.lerp(GAZE_SEAT, gaze)
	var anchor := Vector3(global_position.x, _floor_y + lift * .62, global_position.z)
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
