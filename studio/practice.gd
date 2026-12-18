extends RefCounted
## Private to one High Court. No practice damage, ammunition or timers leave it.
signal result(label: String, hurt: bool)

const Motor := preload("res://studio/motor.gd")
const CAPACITY := 6
const RESERVE := 24
const REFILL := 1.2
const WINDUP := 1.45
const NAMES := ["Sunspire", "Briar", "Cinder", "Kestrel", "Gale", "Reed", "Ash"]
const RANKS := [3, 1, 2, 1, 2, 1, 1]

class Target:
	var body: StaticBody3D
	var title: String
	var rank: int
	var visible := false
	var armor: int
	var health := 100
	var wait := 0.
	var flash := 0.

	func _init(node: StaticBody3D, label: String, level: int) -> void:
		body = node
		title = label
		rank = level
		restore()

	func restore() -> void:
		health = 100
		armor = rank * 20
		wait = 0.
		flash = 0.

var targets: Array[Target] = []
var impacts: Array[Dictionary] = []
var ammo := CAPACITY
var reserve := RESERVE
var recharge := 0.
var armor := 100
var health := 100
var pressure := false
var attacker: Target
var warning := 0.
var wave := false
var hurt := 0.
var _rest := 0.
var _start: Vector3
var _side: Vector3

func setup(ground: Node3D) -> void:
	for child in ground.get_children():
		if child.is_in_group("studio_target"):
			var index := targets.size()
			targets.append(Target.new(child, NAMES[index], RANKS[index]))

func reset() -> void:
	ammo = CAPACITY
	reserve = RESERVE
	recharge = 0.
	set_pressure(false)
	impacts.clear()
	for target in targets:
		target.restore()

func refill() -> void:
	if recharge == 0. and ammo < CAPACITY:
		recharge = REFILL

func fire() -> bool:
	if ammo <= 0 or recharge > 0:
		return false
	ammo -= 1
	if ammo == 0:
		refill()
	return true

func strike(body: StaticBody3D, point: Vector3) -> void:
	for target in targets:
		if target.body != body or target.health <= 0:
			continue
		var shield := target.armor > 0
		var centre := Vector2(point.x-body.position.x, point.y-body.position.y).length() <= .23
		var damage := 20 if shield else (50 if centre else 25)
		if shield:
			target.armor -= damage
		else:
			damage = mini(damage, target.health)
			target.health -= damage
		target.flash = .22
		target.wait = 2.5 if target.health == 0 else 6.
		impacts.append({"point": point, "age": 0., "amount": damage, "shield": shield, "centre": centre})
		if target == attacker and target.health == 0:
			_end_attack("Interrupted", false)
		return

func set_pressure(enabled: bool) -> void:
	pressure = enabled
	armor = 100
	health = 100
	attacker = null
	warning = 0.
	wave = false
	hurt = 0.
	_rest = .85

func _end_attack(label: String, hit: bool) -> void:
	if hit:
		hurt = .45
		var absorbed := mini(armor, 35)
		armor -= absorbed
		health = maxi(0, health - (35 - absorbed))
		if health <= 0:
			label = "Drill complete    /    T to retry"
			pressure = false
	attacker = null
	warning = 0.
	_rest = 1.65
	result.emit(label, hit)

func tick(dt: float, motor: Motor, camera: Camera3D) -> void:
	if recharge > 0.:
		recharge = move_toward(recharge, 0., dt)
		if recharge == 0.:
			# The court supplies a fresh reserve after a full set.
			if reserve == 0:
				reserve = RESERVE
			var loaded := mini(CAPACITY - ammo, reserve)
			ammo += loaded
			reserve -= loaded
	for i in range(impacts.size()-1,-1,-1):
		impacts[i].age += dt
		if impacts[i].age > .72:
			impacts.remove_at(i)
	hurt = move_toward(hurt, 0., dt)
	var space := camera.get_world_3d().direct_space_state
	var best: Target
	var alignment := .65
	for target in targets:
		target.flash = move_toward(target.flash, 0., dt)
		if target.wait > 0:
			target.wait -= dt
			if target.wait <= 0:
				target.restore()
		var at := target.body.global_position
		target.visible = camera.is_position_in_frustum(at) and space.intersect_ray(
				PhysicsRayQueryParameters3D.create(camera.global_position, at, 1)).is_empty()
		if not target.visible or target.health <= 0:
			continue
		var score := camera.global_position.direction_to(at).dot(-camera.global_basis.z)
		if score > alignment:
			alignment = score
			best = target
	if not pressure:
		return
	if attacker == null:
		_rest -= dt
		if _rest <= 0 and best:
			attacker = best
			wave = not wave
			warning = WINDUP
			_start = motor.global_position
			_side = Basis(Vector3.UP, camera.rotation.y).x
	else:
		warning = move_toward(warning, 0., dt)
		if warning == 0.:
			var clear := absf((motor.global_position-_start).dot(_side)) >= 1.95
			if wave:
				clear = not motor.is_on_floor() and motor.jump_height >= .32
			_end_attack("Clear" if clear else "Hit    /    −35", not clear)
