extends CharacterBody3D

# The visual model faces local +Z. The camera looks down -Z.
signal landed(force: float)
signal jumped
signal dodged
signal step

const Handling := preload("res://isle_world/preview/handling.gd")
var motion := Handling.new()
var light := false
var dash_side := 0.
var _walking := false
var _beat := 0
var jump_height: float:
	get: return maxf(0., position.y - _takeoff)
var ready_in: float:
	get: return motion.cooldown if light else _cooldown
var dodge_wait: float:
	get: return motion.rest if light else _dash_time + .24
var can_jump: bool:
	get: return (is_on_floor() or _grace > 0.) and not (motion.dodge > 0 or _dash_left > 0)

const SPAWN := Vector3(0, 0.04, 6)
var facing := PI
var lift := 0.0
var land := 0.0
var lean := 0.0
var dodge := 0.0
var state := "Idle"
var speed := 0.0
var _grace := 0.0
var _jump_queued := -1.0
var _stride := 0.0
var _takeoff := 0.0
var _dash_time := 0.0
var _dash_length := 0.0
var _dash_dir := Vector3.ZERO
var _dash_left := 0.0
var _cooldown := 0.0

func _ready() -> void:
	collision_layer = 4
	collision_mask = 3
	floor_snap_length = .32
	floor_constant_speed = true
	var capsule := CapsuleShape3D.new()
	capsule.radius = .4
	capsule.height = 2.16
	var shape := CollisionShape3D.new()
	shape.shape = capsule
	shape.position.y = capsule.height / 2.0
	add_child(shape)
	reset()

func reset() -> void:
	position = SPAWN
	facing = PI
	velocity = Vector3.ZERO
	lift = 0
	land = 0
	lean = 0
	speed = 0
	dodge = 0
	state = "Idle"
	_grace = 0
	_jump_queued = -1
	_stride = 0
	_takeoff = 0
	_dash_left = 0
	_cooldown = 0
	motion = Handling.new()
	_walking = false
	dash_side = 0.
	reset_physics_interpolation()

func advance(dt: float, s: Dictionary, yaw: float, axis: Vector2, aim: bool, sprint: bool, jump: bool, dash: bool) -> void:
	var direction := Basis(Vector3.UP, yaw) * Vector3(axis.x, 0, axis.y).limit_length()
	var grounded := is_on_floor()
	_grace = float(s.grace) if grounded else maxf(0, _grace - dt)
	land = move_toward(land, 0.0, dt * 5.0)
	if light != s.light:
		light = s.light
		motion = Handling.new()
		_dash_left = 0.
		_cooldown = 0.
		_jump_queued = -1.
		_walking = false
	var running := (axis.y < -.1 if light else sprint) and not aim
	var dashing: bool
	if light:
		dashing = _advance_flame(dt, s, direction, yaw, axis.limit_length(), aim, jump, dash, grounded)
	else:
		dashing = _advance_classic(dt, s, direction, yaw, aim, running, jump, dash, grounded)
	var fall_speed := -velocity.y
	var previous := position
	move_and_slide()
	if is_on_floor():
		if not grounded and fall_speed > 2.0:
			land = clampf(fall_speed / 7.0, .15, 1)
			if light:
				motion.touch_down(fall_speed)
			landed.emit(land)
		_takeoff = position.y
		lift = 0
	else:
		lift = maxf(.1, absf(position.y - _takeoff))
	speed = Vector2(position.x-previous.x, position.z-previous.z).length() / dt
	if not light and is_on_floor() and speed > .3 and not dashing:
		_stride += speed * dt
		if _stride >= 1.05:
			_stride = fmod(_stride, 1.05)
			step.emit()
	else:
		_stride = 0
	var goal := yaw + PI
	if s.explore and not aim:
		goal = atan2(direction.x, direction.z) if direction.length_squared() > .01 else facing
	var bank := clampf(angle_difference(facing, goal) * .8, -1., 1.) if s.explore and not aim else -axis.x
	lean = lerpf(lean, bank * float(s.lean) * minf(1, speed / 4.0), 1.0 - exp(-dt*11))
	facing = rotate_toward(facing, goal, deg_to_rad(s.turn) * dt)
	if not is_on_floor():
		state = "Rising" if velocity.y > 0 else "Falling"
	elif dashing:
		state = "Dodge"
	elif speed < .15:
		state = "Idle"
	else:
		state = ("Run" if light else "Sprint") if running else "Walk"

# Keep the original multi-direction sprint and dash for pre-Flame setups.
func _advance_classic(dt: float, s: Dictionary, direction: Vector3, yaw: float, aim: bool,
		running: bool, jump: bool, dash: bool, grounded: bool) -> bool:
	_jump_queued = float(s.buffer) if jump else _jump_queued - dt
	_cooldown = maxf(0, _cooldown - dt)
	if dash and grounded and _cooldown <= 0.0:
		_dash_time = s.dodge_time
		_dash_length = s.dodge_length
		_dash_left = _dash_time
		_cooldown = _dash_time + .24
		_dash_dir = direction.normalized() if direction.length_squared() > .01 else Vector3.FORWARD.rotated(Vector3.UP, yaw)
		dodged.emit()
	var top: float = maxf(s.walk, s.sprint) if running else s.walk
	if aim:
		top *= s.aim_move
	var flat := Vector3(velocity.x, 0, velocity.z)
	var dashing := _dash_left > 0
	if dashing:
		# Integrate a decelerating dash analytically so frame rate cannot change range.
		var before := _dash_left / _dash_time
		_dash_left = maxf(0, _dash_left - dt)
		var after := _dash_left / _dash_time
		flat = _dash_dir * _dash_length * (before * before - after * after) / dt
		dodge = sin(PI * after)
	else:
		dodge = 0
		var accel: float = s.brake if direction.is_zero_approx() else s.accel
		flat = flat.move_toward(direction * top, accel * dt * (1.0 if grounded else float(s.air)))
	velocity.x = flat.x
	velocity.z = flat.z
	if _jump_queued >= 0 and (grounded or _grace > 0) and not dashing:
		velocity.y = sqrt(2.0 * s.gravity * s.jump) + .5 * s.gravity * dt
		_jump_queued = -1
		_grace = 0
		jumped.emit()
	elif grounded:
		velocity.y = 0
	velocity.y -= s.gravity * dt
	return dashing

# Only steering, ledges, slopes and the tuning inputs belong to the court.
# Use the same integrator, launch, early presses and spring as the ridge.
func _advance_flame(dt: float, s: Dictionary, direction: Vector3, yaw: float, axis: Vector2,
		aim: bool, jump: bool, dash: bool, grounded: bool) -> bool:
	motion.walk_speed = s.side
	motion.forward_speed = s.forward
	motion.acceleration = s.accel
	motion.braking_rate = s.brake
	motion.focus_pace = s.aim_move
	var flat := Vector3(velocity.x, 0, velocity.z)
	# As on the ridge, an immediately legal key press starts before the tick.
	# A buffered request is tested again just after the cooldown expires.
	if dash:
		motion.dodge_buffer = s.early
		if grounded and motion.cooldown == 0.:
			_sidestep(s, yaw, axis, flat)
	motion.tick(dt)
	if motion.dodge_buffer > 0. and grounded and motion.cooldown == 0. and motion.dodge == 0.:
		_sidestep(s, yaw, axis, flat)
	if jump:
		motion.queue_jump(s.buffer)
	var dashing := motion.dodge > 0
	flat = motion.move(dt, flat, direction, -axis.y, float(aim), true, 1.0 if grounded else s.air)
	velocity.x = flat.x
	velocity.z = flat.z
	dodge = sin(PI * motion.dodge / motion.duration)
	if motion.takeoff(grounded or _grace > 0., true):
		velocity.y = s.launch
		_grace = 0.
		jumped.emit()
	elif grounded:
		velocity.y = 0.
	else:
		velocity.y = Handling.fall(velocity.y, dt, s.gravity, s.fall)
	return dashing

func _sidestep(s: Dictionary, yaw: float, axis: Vector2, flat: Vector3) -> void:
	var right := Basis(Vector3.UP, yaw).x
	# Prefer the open side away from the low wall at spawn.
	dash_side = signf(axis.x) if absf(axis.x) > .1 else (-1. if position.dot(right) >= 0 else 1.)
	motion.begin_dodge(right * dash_side, flat, s.dodge_time, s.dodge_length,
			s.dodge_time + s.recovery, s.carry)
	dodged.emit()

func footfall(beat: int) -> void:
	var walking := is_on_floor() and speed > .25 and motion.dodge <= 0.
	if walking and (not _walking or beat != _beat):
		step.emit()
	_walking = walking
	_beat = beat
