extends Node3D

# Two GPU draws. The field of streaks wraps outside the camera's view, while
# the little sprays are anchored to the actual heights of the stone and grass.
const DROPS := 73500
const IMPACTS := 3500
const BEADS := 5
const RAIN := preload("res://storm/rain.gdshader")

var intensity := 1.0:
	set(value):
		intensity = clampf(value, 0.0, 1.5)
		for layer in _layers:
			layer.set_shader_parameter("intensity", intensity)
var brightness := 1.0:
	set(value):
		brightness = maxf(value, 0.)
		for layer in _layers:
			layer.set_shader_parameter("brightness", brightness)
var _layers: Array[ShaderMaterial] = []
var _camera: Camera3D
var _fall: MultiMeshInstance3D
var _left: Node3D
var _right: Node3D

func setup(camera: Camera3D, ground: Callable, lights: PackedVector3Array) -> void:
	var points := PackedVector3Array()
	var random := RandomNumberGenerator.new()
	random.seed = 7403
	for i in IMPACTS:
		var x := random.randf_range(-12., 12.)
		var z := random.randf_range(-25., 15.)
		var y: float = ground.call(x, z)
		points.append(Vector3(x, y, z))
	_install(camera, lights, points, false)

func setup_ridge(camera: Camera3D, ridge: Node3D, lamps: PackedVector3Array) -> void:
	# Scatter by triangle area on the tops of the overlapping hexagonal
	# stones. Do not seed sprays on the skirts, grass or valley below.
	var points := PackedVector3Array()
	var random := RandomNumberGenerator.new()
	random.seed = 3151
	for stone: MeshInstance3D in ridge.find_children("*", "MeshInstance3D", true, false):
		var faces := stone.mesh.get_faces()
		for i in range(0, faces.size(), 3):
			var a := faces[i]
			if a.y < -.045 or a.y > .015:
				continue
			var b := faces[i+1] - a
			var c := faces[i+2] - a
			if absf(b.y) > .001 or absf(c.y) > .001:
				continue
			var area := absf(b.cross(c).y) * .5
			if area < .035:
				continue
			for j in floori(area * 8. + random.randf()):
				var p := a + b.lerp(c, random.randf()) * sqrt(random.randf())
				points.append(to_local(stone.to_global(p)))
	_install(camera, lamps, points, true)

func follow_phoenix(bird: Node3D, hero: Node3D, gust: float) -> void:
	if not _left:
		_left = bird.find_child("CinderL9", true, false)
		_right = bird.find_child("CinderR9", true, false)
	var center := bird.global_position
	var pulse := Vector4(center.x, center.y, center.z, gust)
	for layer in _layers:
		layer.set_shader_parameter("phoenix", pulse)
		layer.set_shader_parameter("wing_l", _left.global_position)
		layer.set_shader_parameter("wing_r", _right.global_position)
		layer.set_shader_parameter("player", hero.global_position)

func _install(camera: Camera3D, lights: PackedVector3Array, points: PackedVector3Array, ridge: bool) -> void:
	_camera = camera
	var lamps := lights.duplicate()
	lamps.resize(4)
	for i in range(lights.size(), 4):
		lamps[i] = Vector3(0., -100., 0.)
	_fall = _layer(DROPS, lamps, false)
	# Moving the culling bounds with the camera doesn't move any drops.
	_fall.custom_aabb = AABB(Vector3.ONE * -21., Vector3.ONE * 42.)
	add_child(_fall)
	var spray := _layer(points.size() * BEADS, lamps, true)
	for i in points.size():
		var hit := Transform3D(Basis.IDENTITY, points[i] + Vector3.UP * .009)
		for j in BEADS:
			spray.multimesh.set_instance_transform(i * BEADS + j, hit)
	add_child(spray)
	for layer in _layers:
		layer.set_shader_parameter("ridge", ridge)

func _process(_delta: float) -> void:
	if _camera:
		_fall.global_position = _camera.global_position

func set_hand_light(pos: Vector3, enabled: bool) -> void:
	var light := Vector4(pos.x, pos.y, pos.z, 1. if enabled else 0.)
	for layer in _layers:
		layer.set_shader_parameter("hand", light)

func _layer(count: int, lamps: PackedVector3Array, splash: bool) -> MultiMeshInstance3D:
	var mat := ShaderMaterial.new()
	mat.shader = RAIN
	mat.set_shader_parameter("lamps", lamps)
	mat.set_shader_parameter("splash", splash)
	mat.set_shader_parameter("brightness", brightness)
	mat.set_shader_parameter("intensity", intensity)
	_layers.append(mat)
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = QuadMesh.new()
	batch.instance_count = count
	var layer := MultiMeshInstance3D.new()
	layer.multimesh = batch
	layer.material_override = mat
	layer.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	layer.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	layer.ignore_occlusion_culling = true
	return layer
