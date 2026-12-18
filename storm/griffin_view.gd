extends RefCounted
## Studio shoulder camera relative to the phoenix's bearing. As the phoenix
## circles, ease out of manual aim and back into the original fly-by shot.
var look := Vector2.ZERO
var lock_mouse := true
var bank := 0.
var side := 1.
var _desired_side := 1.
var _pivot := Vector3.ZERO
var _focus := 0.

func reset(at: Vector3) -> void:
	look = Vector2.ZERO
	bank = 0.
	_pivot = at
	_focus = 0.

func swap() -> void:
	_desired_side *= -1.

func orbit(pixels: Vector2, s: Dictionary, aim: float) -> void:
	var sensitivity := deg_to_rad(float(s.sensitivity) * lerpf(1., s.aim_look, aim))
	look.x = clampf(look.x - pixels.x * sensitivity, -.95, .95)
	look.y = clampf(look.y - pixels.y * sensitivity * (-1 if s.invert_y else 1), -.65, .65)

func bearing_bias(s: Dictionary, relative: Vector3, lit: int) -> float:
	var distance := maxf(1., Vector2(relative.x,relative.z).length())
	var bias := .06 + asin(clampf(s.offset * side / distance, -.8, .8))
	# When the active wing is on the same side of the frame as the
	# Griffin, leave room for its mark beyond his crest and shoulder.
	if lit == 1 or lit == 2:
		var wing := 1. if lit == 1 else -1.
		bias -= wing * smoothstep(0., 1., -side * wing) * atan2(2.1, distance)
	return bias

func frame(game, dt: float, follow: Vector3, zoom: bool) -> void:
	var s: Dictionary = game.setup
	var lens: Camera3D = game.camera
	var wide: float = game.flight.wide
	var close: float = game.flight.near_pass
	if game.surge > 0. or wide >= 1. or game.lit == 3:
		look = look.move_toward(Vector2.ZERO, dt * 3.)
	side = move_toward(side, _desired_side, dt * 2. / s.transition)
	_focus = move_toward(_focus, float(zoom), dt / s.transition)
	var mix := smoothstep(0., 1., _focus)
	game.aim_zoom = mix
	var distance := lerpf(lerpf(s.distance, s.aim_distance, mix), 6.76 + close*2.25, wide)
	var offset := lerpf(lerpf(s.offset, s.aim_offset, mix)*side, 1.17 - .44*close, wide)
	var height := lerpf(lerpf(s.height, s.aim_height, mix), 2.33, wide)
	lens.fov = lerpf(lerpf(s.fov, s.aim_fov, mix), 61. + close*9., wide)
	var smoothing := float(s.follow) * lerpf(1., .45, mix)
	var target: Vector3 = follow + Vector3.UP * game._drawn.y * game.Handling.LEAP_FOLLOW
	_pivot = _pivot.lerp(target, 1. - exp(-dt / smoothing)) if smoothing > .001 else target
	_pivot = target + (_pivot - target).limit_length(distance * .32)
	var yaw: float = game.control_yaw()
	# The targets are overhead. As the lens narrows, raise the aim frame
	# with the perch so even the upper wing stays reachable on either side.
	var to_bird: Vector3 = game.bird.position - _pivot
	var range_xz := maxf(1., Vector2(to_bird.x, to_bird.z).length())
	var elevation := atan2(to_bird.y - height, range_xz)
	var level := deg_to_rad(s.pitch)
	var pitch := lerpf(level, maxf(level, elevation - .10), mix) + look.y
	pitch = lerpf(pitch, .104 - .058*close, wide)
	var boom := Basis.from_euler(Vector3(pitch*(1.-wide), yaw, 0))
	lens.position = _pivot + Vector3.UP * height + boom.x * offset + boom.z * distance
	var shake: float = s.shake * (game.shake * 9. + game.force * .5)
	lens.rotation = Vector3(pitch + .03 * shake * sin(game.clock * 73.), yaw, .038 * shake * sin(game.clock * 51.))
