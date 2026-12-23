extends RefCounted
## Fits the two ankle targets before the rig solves its knees. Both the field
## and the preview expose a height function, safe between physics ticks.
var enabled := true
var _floor: Callable
var _actor: CharacterBody3D
var _frame: Transform3D
var _anchors := [Vector3.INF, Vector3.INF]

func _init(floor_at: Callable, actor: CharacterBody3D = null) -> void:
	_floor = floor_at
	_actor = actor

func reset() -> void:
	_anchors.fill(Vector3.INF)

func begin(frame: Transform3D, lift: float, dodge: float) -> bool:
	if not enabled or lift > .001 or dodge > .001 or (_actor and not _actor.is_on_floor()):
		reset()
		return false
	_frame = frame
	if _actor:
		# Explorer updates its visual root after posing. Use the same
		# interpolated position as this frame's footprints and camera.
		_frame.origin = _actor.drawn_at
	return true

func _height(at: Vector3) -> float:
	var p := _frame * Vector3(at.x,0.,at.z)
	var y: float = _floor.call(p.x,p.z)
	return (y - _frame.origin.y) / _frame.basis.y.y

func support_drop(stride: Vector3, track: Vector3, push: float) -> float:
	# Give a long stride room for its lowest plant throughout the cycle.
	# Waiting until the knee straightens makes the hips pop at toe-off.
	# Sampling the four end points keeps a scrubbed pose frame-independent.
	var reach := smoothstep(.15,.40,stride.length())
	if reach == 0.:
		return 0.
	var front := minf(_height(stride+track),_height(stride-track))
	# A rolling heel supplies about 6 cm of extra reach at full extension.
	var rear := minf(_height(-stride+track),_height(-stride-track)) + .06*push
	return clampf(-minf(front,rear)-.025,0.,.18)*reach

func _plant(i: int, at: Vector3, progress: float, walk: float) -> Vector3:
	# Ground speed on a hill differs from horizontal velocity. Keep a
	# weight-bearing ankle at its touchdown XZ, releasing on turns or stops.
	if walk < .95 or progress >= 1.:
		_anchors[i] = Vector3.INF
		return at
	var p := _frame * Vector3(at.x,0.,at.z)
	if _anchors[i] == Vector3.INF:
		_anchors[i] = p
		return at
	var delta: Vector3 = _anchors[i] - p
	delta.y = 0.
	if delta.length_squared() > .1*.1:
		_anchors[i] = p
		return at
	var correction := _frame.basis.inverse() * delta
	return at + correction * (1.-smoothstep(.81,1.,progress))

func fit(i: int, pose: Transform3D, sole: float, progress: float, lift: float,
		walk: float, pivot: Vector3, clearance: float) -> Transform3D:
	var ankle := pose.origin
	if _actor:
		ankle = _plant(i,ankle,progress,walk)
	# Measure across the pad so the ankle rolls smoothly over triangle edges.
	# All distances are in the rig's space, including the field's .76 scale.
	const HALF_PAD := .095
	var dx := Vector3.RIGHT * HALF_PAD
	var dz := Vector3.BACK * HALF_PAD
	var up := Vector3(_height(ankle-dx)-_height(ankle+dx),2.*HALF_PAD,
			_height(ankle-dz)-_height(ankle+dz)).normalized()
	var ground := _height(ankle)
	if up.y < .71 or absf(ground) > .38 or (up.y > .999999 and absf(ground)<.0015):
		return Transform3D(pose.basis,pose.origin+pivot)
	# Ease out through the free swing. Preserve Walk 01's own toe roll,
	# clearance and yaw. A rising slope still has to clear all three claws.
	var contact := 1.-smoothstep(.12,.94,lift)
	var tilt := Basis(Quaternion.IDENTITY.slerp(Quaternion(Vector3.UP,up),contact))
	var rotation := tilt * pose.basis
	# Rotate the heel lift in the slope's frame after locking the plant.
	ankle += tilt * pivot
	var base := ankle.y + (ground+sole*(1./up.y-1.))*contact
	for tip: Vector3 in [Vector3(0.,-.1,.27), Vector3(-.114,-.1,.24),
			Vector3(.114,-.1,.24), Vector3(0.,-.098,-.161)]:
		var claw := rotation * tip
		base = maxf(base,_height(ankle+claw)-claw.y+clearance)
	ankle.y = base
	return Transform3D(rotation,ankle)
