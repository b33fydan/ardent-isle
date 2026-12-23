extends "res://isle_world/preview/explorer.gd"
## A committed cut shortens the stride. Only forward input closes the
## distance, so the blade never pulls an idle or retreating player along.
var opponent: Node3D
var striking := false


func brace() -> void:
	striking = true
	var toward := bearing()
	if is_on_floor() and toward!=Vector3.ZERO and toward.length()<1.8 and toward.dot(_planar)>0.:
		_planar = _planar.limit_length(2.1)


func bearing() -> Vector3:
	var toward := opponent.global_position-global_position
	toward.y = 0.
	var front := -Basis(Vector3.UP,steer).z
	if toward.length()<2.55 and front.dot(toward.normalized())>.5:
		return toward
	return Vector3.ZERO


func movement() -> Vector2:
	var axis := super.movement()
	if not striking or not is_on_floor():
		return axis
	var toward := bearing()
	if axis.y>=0. or toward==Vector3.ZERO:
		return axis*.48
	var relative := toward.rotated(Vector3.UP,-steer)
	var advance := clampf((relative.length()-1.34)*1.3,0.,.53)
	return Vector2(axis.x*.48,0.)-Vector2(relative.x,relative.z).normalized()*axis.y*advance


func guide_strike(hold: float) -> void:
	var toward := bearing()
	_face_goal = atan2(toward.x,toward.z) if toward!=Vector3.ZERO else steer+PI
	_face_hold = hold
