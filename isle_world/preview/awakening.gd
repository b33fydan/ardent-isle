extends Node3D
## The return shot. From Vista the lights come back down the mountain and the
## little round window of Red Scarf's cottage is the last to glow. This shot has
## its own lens; the stage gives it its own fog range.

signal reached(tier: int)
signal settled

const HOLD := 1.8
const SPREAD := 9.8
const WIDE := 30.0
const CLOSE := 9.4
## Dawn amounts at which the light reaches the ramp, the crossing, the orchard,
## the village, the cottage door and the round window.
const TIERS: Array[float] = [.06, .3, .54, .66, .875, .965]

var camera := Camera3D.new()
var world: Node3D
var stage: Node3D
var clock := 0.0
var dawn := 0.0
var done := false
var vista := Vector3(0, 15, -185)
var hearth := Vector3(2, 1.4, -10)
var window := Vector3(0, 6.5, 7.5)
var _tier := 0


func begin(new_world: Node3D, new_stage: Node3D) -> void:
	world = new_world
	stage = new_stage
	vista = (world.get_node("Markers/Vista") as Node3D).global_position
	hearth = (world.get_node("Markers/Hearth") as Node3D).global_position
	window = world.home_window_position()
	camera.near = .3
	camera.far = 900.0
	add_child(camera)
	camera.make_current()
	world.set_dawn(0.0)
	world.settle()
	stage.shade = 0.0
	stage.set_climb(1.0)
	stage.set_vista(1.0)
	stage.set_dawn(0.0)
	stage.set_moonset(0.0)
	_pose()


func _process(delta: float) -> void:
	clock += minf(delta, .06)
	dawn = clampf((clock - HOLD) / SPREAD, 0, 1)
	world.set_dawn(dawn)
	stage.set_dawn(.4 * smoothstep(.45, 1.0, dawn))
	# The moon leaves before the push-in would cut it at the top of the frame.
	stage.set_moonset(smoothstep(.16, .5, dawn))
	_pose()
	while _tier < TIERS.size() and dawn >= TIERS[_tier]:
		reached.emit(_tier)
		_tier += 1
	if not done and clock > HOLD + SPREAD + 1.3:
		done = true
		settled.emit()


func _pose() -> void:
	var push := smoothstep(0.0, 1.0, clampf((clock - .5) / (HOLD + SPREAD + .4), 0, 1))
	# Zoom at an even rate: interpolate the lens on a log scale.
	camera.fov = WIDE * pow(CLOSE / WIDE, push)
	var aim := hearth.lerp(window, smoothstep(.2, .95, push))
	var breath := Vector3(.05 * sin(clock * .5), .04 * sin(clock * .37), 0) * (1.0 - push)
	camera.look_at_from_position(vista + breath, aim)
