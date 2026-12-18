extends Camera3D

const Tuning := preload("res://studio/tuning.gd")
var yaw := 0.0
var pitch := -.06
var focus := 0.0
var pivot: Vector3
var trauma := 0.0
var _spring := 1.0
var _probe := PhysicsShapeQueryParameters3D.new()

func _ready() -> void:
	near = .05
	far = 180
	current = true
	var sphere := SphereShape3D.new()
	sphere.radius = .18
	_probe.shape = sphere
	_probe.collision_mask = 3

func reset(at: Vector3) -> void:
	pivot = at
	yaw = 0
	pitch = -.06
	trauma = 0
	_spring = 1

func orbit(pixels: Vector2, s: Dictionary) -> void:
	var scale_per_px := deg_to_rad(float(s.sensitivity) * lerpf(1, s.aim_look, focus))
	yaw = wrapf(yaw - pixels.x * scale_per_px, -PI, PI)
	pitch = clampf(pitch - pixels.y * scale_per_px * (-1 if s.invert_y else 1), -1.22, 1.05)

func update_view(dt: float, t: float, actor: Vector3, s: Dictionary, aiming: bool) -> void:
	focus = move_toward(focus, 1. if aiming else 0., dt / s.transition)
	var mix := smoothstep(0., 1., focus)
	var prefix := Tuning.prefix(s.explore, false)
	var distance := lerpf(s[prefix+"distance"], s.aim_distance, mix)
	var height := lerpf(s[prefix+"height"], s.aim_height, mix)
	var side := lerpf(s[prefix+"offset"], s.aim_offset, mix)
	fov = lerpf(s[prefix+"fov"], s.aim_fov, mix)
	var smoothing := float(s.follow) * lerpf(1., .45, mix)
	pivot = pivot.lerp(actor, 1.0 - exp(-dt / smoothing)) if smoothing > .001 else actor
	# A long follow time should never let the anchor pass through cover.
	pivot = actor + (pivot - actor).limit_length(distance * .32)
	var anchor := actor + Vector3.UP * height
	var frame := Basis.from_euler(Vector3(pitch, yaw, 0))
	var boom := pivot - actor + frame.z * distance + frame.x * side
	_probe.transform = Transform3D(Basis.IDENTITY, anchor)
	_probe.motion = boom
	var travel := get_world_3d().direct_space_state.cast_motion(_probe)[0]
	_spring = minf(travel, _spring + dt * 3.8)
	global_position = anchor + boom * _spring
	trauma = move_toward(trauma, 0, dt * 4.4)
	var shake := trauma * float(s.shake)
	rotation = Vector3(pitch + .03 * shake * sin(t*73.), yaw, .038 * shake * sin(t*51.))

func frame_shift(pixels: Vector2, at: Vector3, viewport_height: float) -> Vector2:
	# Convert a screen drag at the chest into metres along camera right and world up.
	var depth := maxf(.2, (global_position - at).dot(global_basis.z))
	var metres_per_pixel := 2.0 * depth * tan(deg_to_rad(fov * .5)) / viewport_height
	return Vector2(-pixels.x, pixels.y / maxf(.4, cos(pitch))) * metres_per_pixel
