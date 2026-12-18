extends Node3D

var feet: Array[Node3D]
var stones: Array[Node]
var active := false
var shade := ShaderMaterial.new()
var bases := PackedVector3Array()
var tips := PackedVector3Array()
var _local_bases := PackedVector3Array()
var _local_tips := PackedVector3Array()

func setup(ridge: Node3D, left: Node3D, right: Node3D) -> void:
	stones = ridge.find_children("*", "MeshInstance3D", true, false)
	shade.shader = preload("res://contact_shadow.gdshader")
	bases.resize(2)
	tips.resize(8)
	bind_feet(left, right, false)
	visible = "--contact" in OS.get_cmdline_user_args()

func bind_feet(left: Node3D, right: Node3D, griffin: bool) -> void:
	feet = [left, right]
	_local_bases.clear()
	_local_tips.clear()
	for i in 2:
		if griffin:
			# The ankle pivots sit 10 cm above the talons in studio/griffin_model.py.
			_local_bases.append(Vector3.ZERO)
			for toe in [-1, 0, 1]:
				_local_tips.append(Vector3(.114*toe, -.100, .270 - .030*abs(toe)))
			_local_tips.append(Vector3(0, -.098, -.161))
		else:
			# Chicken boots pivot just below the coat in tools/birds.py.
			var x := -.035 if i == 0 else .035
			_local_bases.append(Vector3(x, -.49, .025))
			for toe in [-1, 0, 1]:
				_local_tips.append(Vector3(x + .156*toe, -.561, .307 - .062*abs(toe)))
			_local_tips.append(Vector3(x, -.558, -.145))

func follow(hero: Node3D) -> void:
	var near_ground := visible and hero.global_position.y < .65
	if active != near_ground:
		active = near_ground
		for stone in stones:
			stone.material_overlay = shade if active else null
	if not active:
		return
	for i in 2:
		var foot := feet[i].global_transform
		bases[i] = foot * _local_bases[i]
		for j in 4:
			var k := i*4 + j
			tips[k] = foot * _local_tips[k]
	shade.set_shader_parameter("center", hero.global_position)
	shade.set_shader_parameter("bases", bases)
	shade.set_shader_parameter("tips", tips)
