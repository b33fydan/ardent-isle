extends RefCounted
## First Flame walking, braking, dodge carry, input buffers and leap timing.
## The journey owns steering and collision. The ridge owns its camera, lane
## controls and bounds. Both feed this same simulation at the physics rate.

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
## Walking speed kept while holding focus.
const FOCUS_PACE := .8
## The squash spring: how fast it rings, in radians a second, and how soon it
## dies out, which must stay below 1. Then the kick it gets on take-off, and on
## landing for each metre a second of fall, up to a most.
const SPRING := 24.0
const SPRING_DAMP := .45
const SPRING_LEAP := 4.0
const SPRING_LAND := .4
const SPRING_LAND_MOST := 4.0
const LEAP_EARLY := .14
const PATTER := 1.9
const LEAP_FOLLOW := .56
# Studio can edit these per instance without touching the journey defaults.
var walk_speed := WALK
var forward_speed := WALK + EAGER
var acceleration := PUSH
var braking_rate := PUSH * BRAKE
var focus_pace := FOCUS_PACE
# Snapshot an entire sidestep so edits during a dodge affect the next one.
var duration := DODGE_TIME
var rest := DODGE_REST
var _length := STEP_LENGTH
var _carry := CARRY
var dodge := 0.0
var cooldown := 0.0
var dash := Vector3.ZERO
var _keep := Vector3.ZERO
var leap_buffer := 0.0
var dodge_buffer := 0.0
var _squash := 0.0
var _squash_speed := 0.0

func configure(settings: Dictionary = {}) -> void:
	walk_speed = settings.get("side", WALK)
	forward_speed = settings.get("forward", WALK + EAGER)
	acceleration = settings.get("accel", PUSH)
	braking_rate = settings.get("brake", PUSH * BRAKE)
	focus_pace = settings.get("aim_move", FOCUS_PACE)

func sidestep(axis: Vector3, planar: Vector3, settings: Dictionary) -> void:
	begin_dodge(axis, planar, settings.dodge_time, settings.dodge_length,
			settings.dodge_time + settings.recovery, settings.carry)

func queue_jump(buffer := LEAP_EARLY) -> void:
	leap_buffer = maxf(buffer, .0001) + dodge

func begin_dodge(axis: Vector3, planar: Vector3, seconds := DODGE_TIME,
		distance := STEP_LENGTH, interval := DODGE_REST, carry := CARRY) -> void:
	duration = seconds
	_length = distance
	rest = maxf(interval, duration)
	_carry = carry
	dodge_buffer = 0.
	dash = axis
	cooldown = rest
	dodge = duration
	if leap_buffer > 0:
		leap_buffer += duration
	_keep = (planar - dash * dash.dot(planar)) * _carry

func tick(delta: float) -> void:
	cooldown = spend(cooldown, delta)
	leap_buffer = maxf(leap_buffer - delta, 0)
	dodge_buffer = maxf(dodge_buffer - delta, 0)

## Count a timer down. The last sliver counts as nothing: eighteen sixtieths
## do not quite add up to .3, which left one still tick at the end of a dodge.
static func spend(left: float, delta: float) -> float:
	left -= delta
	return left if left > 1e-6 else 0.0


func move(delta: float, planar: Vector3, wish: Vector3, forward: float,
		aim_zoom: float, free: bool, control := 1.0) -> Vector3:
	var speed := lerpf(walk_speed, forward_speed, clampf(forward, 0, 1)) * lerpf(1.0, focus_pace, aim_zoom)
	var goal := wish * speed
	if dodge > 0:
		var left := dodge / duration
		dodge = spend(dodge, delta)
		var after := dodge / duration
		# The run carries on across the dodge, and a key held along it takes
		# over as the dodge slows, so the hero comes out of it at a walk.
		_keep = _keep.move_toward((goal - dash * dash.dot(goal)) * _carry, delta * acceleration)
		var along := maxf(_length * (left * left - after * after) / delta, dash.dot(goal) * _carry)
		planar = dash * along + _keep
	else:
		dash = Vector3.ZERO
		# Only the player's own stop and turn back bite harder. A knock and a
		# hero held still for a scene slow down as they always did.
		var braking := free and (goal == Vector3.ZERO or planar.dot(goal) < 0)
		planar = planar.move_toward(goal, delta * control * (braking_rate if braking else acceleration))
	return planar

func takeoff(grounded: bool, free: bool) -> bool:
	if not grounded or not free or dodge > 0 or leap_buffer <= 0:
		return false
	leap_buffer = 0
	_squash_speed = minf(_squash_speed, 0.0) - SPRING_LEAP
	return true

static func fall(velocity: float, delta: float, rise := RISE, drop := FALL) -> float:
	return velocity - (rise if velocity > 0 else drop) * delta

func touch_down(falling: float) -> void:
	_squash_speed = maxf(_squash_speed, 0.0) + minf(falling * SPRING_LAND, SPRING_LAND_MOST)

func spring(delta: float) -> Vector3:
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
	return Vector3(1 + .55 * press, 1 - press, 1 + .55 * press)
