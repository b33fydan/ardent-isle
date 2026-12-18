extends Node3D

const Plumage := preload("res://plumage.gd")
const Motor := preload("res://studio/motor.gd")
var model: Node3D
var _chicken: Plumage
var _hero := ""
var _feet: Array[Node3D] = []
var _patches: Array[Decal] = []

func _ready() -> void:
	var texture := GradientTexture2D.new()
	texture.fill = GradientTexture2D.FILL_RADIAL
	texture.fill_from = Vector2(.5, .5)
	texture.fill_to = Vector2(1, .5)
	texture.gradient = Gradient.new()
	texture.gradient.colors = PackedColorArray([Color.BLACK, Color(0,0,0,0)])
	for i in 2:
		var patch := Decal.new()
		patch.texture_albedo = texture
		patch.cull_mask = 1
		patch.size = Vector3(.64, .7, .85)
		add_child(patch)
		_patches.append(patch)

func select(hero: String) -> void:
	if model and _hero == hero:
		return
	if model:
		model.queue_free()
	_feet.clear()
	_hero = hero
	if hero != "Chicken":
		_chicken = null
		if hero == "Griffin":
			model = preload("res://studio/griffin.gd").new()
		else:
			model = preload("res://studio/falcon.gd").new()
		add_child(model)
		_feet = [model.left_foot, model.right_foot]
	else:
		model = preload("res://art/hero.glb").instantiate()
		add_child(model)
		_chicken = Plumage.new(model, model)
		_feet = [_chicken.clothes.BootL, _chicken.clothes.BootR]
	for mesh in model.find_children("*", "MeshInstance3D", true, false):
		mesh.layers = 4

func animate(motor: Motor, t: float, dt: float, aim: float, cast: float) -> void:
	rotation.y = motor.facing
	var lift := minf(3.0, motor.lift)
	if not _chicken:
		model.pose(t, dt, basis.inverse() * motor.velocity, lift, motor.lean, aim, motor.dodge, cast, motor.land)
	else:
		_chicken.run(t, dt, minf(1., motor.speed / 4.), minf(1.3, lift), cast, motor.land, motor.lean, 0)
	for i in 2:
		var p := _feet[i].global_position - Vector3.UP * (.6 if _chicken else .1)
		_patches[i].global_position = p
		_patches[i].modulate.a = .65 * (1.0 - smoothstep(.04, .36, lift + maxf(0, p.y - global_position.y)))
