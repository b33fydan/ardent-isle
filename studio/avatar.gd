extends Node3D

const Plumage := preload("res://plumage.gd")
const Motor := preload("res://studio/motor.gd")
var model: Node3D
var _chicken: Plumage
var _hero := ""
var _light := false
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

func select(hero: String, light := false) -> void:
	if model and _hero == hero and _light == light:
		return
	if model:
		model.queue_free()
	_feet.clear()
	_hero = hero
	_light = light
	if hero != "Chicken":
		_chicken = null
		if hero == "Griffin":
			model = preload("res://ridge_griffin.gd").new() if light else preload("res://studio/griffin.gd").new()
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
	model.scale = motor.motion.spring(dt) if _light else Vector3.ONE
	var lift := minf(3.0, motor.lift)
	if not _chicken:
		var bank := motor.lean - motor.dash_side * motor.dodge * .82 if _light else motor.lean
		model.pose(t, dt, basis.inverse() * motor.velocity, lift, bank, aim, motor.dodge, cast, motor.land)
		if _light and _hero == "Griffin":
			# Keep the blade below the status card in the closer aim view.
			model.quill.rotate_object_local(Vector3.BACK, .075 + .34 * aim)
			model.glow.light_energy = .86 + cast * 2.1
			motor.footfall(model.foot_beat())
		elif _light:
			motor.footfall(floori(model._phase * 2.))
	else:
		_chicken.run(t, dt, minf(1., motor.speed / 4.), minf(1.3, lift), cast, motor.land, motor.lean, 0)
		if _light:
			motor.footfall(floori(_chicken.stride / PI))
	for i in 2:
		var p := _feet[i].global_position - Vector3.UP * (.6 if _chicken else .1)
		_patches[i].global_position = p
		_patches[i].modulate.a = .65 * (1.0 - smoothstep(.04, .36, lift + maxf(0, p.y - global_position.y)))
