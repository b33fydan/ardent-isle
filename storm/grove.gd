extends Node3D
## Folded vegetation for the storm trail. Each tile shares the same three
## meshes. Wind and changing highlights run entirely on the GPU.

enum Plant { GRASS, FERN, CEDAR }
const UP := Vector3.UP
const TILE := 8.0
var _rng := RandomNumberGenerator.new()
var _surface := SurfaceTool.new()
var _batches := {}
var _leaves := ShaderMaterial.new()

func set_wetness(value: float) -> void:
	_leaves.set_shader_parameter("wetness",clampf(value,0.,1.))

func setup(ground: Callable, path: Callable, lamps := PackedVector3Array()) -> void:
	_rng.seed = 32457
	_leaves.shader = preload("res://storm/grove.gdshader")
	var meshes := [_grass(), _fern(), _cedar()]
	# Sample the actual block under each root so gaps, rises, and seams
	# between blocks all remain legible in the lantern light.
	for z in range(-28, 21):
		for x in range(-15, 15):
			var patch := sin(1.22 * x + 0.71 * z) * cos(0.47 * x - 0.92 * z)
			for attempt in 3:
				var p := Vector3(x + _rng.randf_range(.08,.92), 0, z + _rng.randf_range(.08,.92))
				var edge := absf(p.x - float(path.call(p.z)))
				if edge < 1.7 or edge > 13.5 or _near_lamp(p, lamps):
					continue
				var lush := .67 + .36 * patch - .033 * edge
				if _rng.randf() > lush * smoothstep(1.7, 2.4, edge):
					continue
				p.y = ground.call(p.x, p.z)
				var size := _rng.randf_range(.54,1.29) * lerpf(.55,1.0,smoothstep(1.7,2.7,edge))
				var kind := Plant.FERN if edge > 2.1 and _rng.randf() < .17 else Plant.GRASS
				_plant(kind, p, size)

	# Stagger the trees away from the path, leaving the near skyline open.
	for z in range(-44, 22, 5):
		for x in range(-34, 31, 5):
			var p := Vector3(x + _rng.randf_range(.5,4.5), 0, z + _rng.randf_range(.5,4.5))
			var edge := absf(p.x - float(path.call(p.z)))
			if (edge < 5.6 and p.z > -24.) or _rng.randf() < .27:
				continue
			p.y = ground.call(p.x, p.z)
			_plant(Plant.CEDAR, p, _rng.randf_range(.64,1.28))

	for key: Vector3i in _batches:
		var entries: Array = _batches[key]
		var batch := MultiMesh.new()
		batch.mesh = meshes[key.y]
		batch.transform_format = MultiMesh.TRANSFORM_3D
		batch.instance_count = entries.size()
		for i in entries.size():
			batch.set_instance_transform(i, entries[i])
		var clump := MultiMeshInstance3D.new()
		clump.multimesh = batch
		clump.material_override = _leaves
		clump.extra_cull_margin = .17
		add_child(clump)
	_batches.clear()

func _near_lamp(p: Vector3, lamps: PackedVector3Array) -> bool:
	for lamp in lamps:
		if Vector2(p.x - lamp.x, p.z - lamp.z).length_squared() < .38:
			return true
	return false

func _plant(kind: Plant, p: Vector3, size: float) -> void:
	var key := Vector3i(floori(p.x / TILE), kind, floori(p.z / TILE))
	if not _batches.has(key):
		_batches[key] = []
	var scale3 := Vector3(size, size * _rng.randf_range(.79,1.14), size)
	var turn := Basis(UP, _rng.randf() * TAU)
	_batches[key].append(Transform3D(turn.scaled(scale3), p))

func _vertex(at: Vector3, normal: Vector3, pigment: Color, weight: float) -> void:
	_surface.set_uv(Vector2(weight, clampf(weight * 1.6, .0, 1.)))
	_surface.set_normal(normal)
	_surface.set_color(pigment)
	_surface.add_vertex(at)

func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, color: Color,
		base: float, tip: float) -> void:
	var normal := (c - a).cross(b - a).normalized()
	if normal.y < 0.:
		normal = -normal
		var swap := a
		a = b
		b = swap
		swap = c
		c = d
		d = swap
	normal = (normal + UP * .28).normalized()
	_vertex(a,normal,color,base)
	_vertex(b,normal,color,base)
	_vertex(c,normal,color,tip)
	_vertex(c,normal,color,tip)
	_vertex(d,normal,color,tip)
	_vertex(a,normal,color,base)

func _grass() -> ArrayMesh:
	_surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in 13:
		var ray := Vector3.RIGHT.rotated(UP, 2.4 * j)
		var blade := ray.cross(UP) * _rng.randf_range(.019,.041)
		var color := Color("#789341").lerp(Color("#d5bd62"), _rng.randf() * .74).srgb_to_linear()
		var root := ray * _rng.randf_range(.02,.157) - UP * .016
		var height := _rng.randf_range(.24,.59)
		var bend := root + height * (UP * .61 + ray * .18)
		var knee := root + height * (UP * .83 + ray * .32)
		var tip := root + height * (UP + ray * .53)
		# Square steps cut into opposite sides of the tip.
		_quad(root-blade, root+blade, bend+blade, bend-blade, color, 0., .31)
		_quad(bend-blade, bend+blade*.45, knee+blade*.45, knee-blade, color, .31, .62)
		_quad(knee-blade*.39, knee+blade*.45, tip+blade*.45, tip-blade*.39, color, .62, height*1.9)
	_surface.index()
	return _surface.commit()

func _fern() -> ArrayMesh:
	_surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in 7:
		var ray := Vector3.RIGHT.rotated(UP, j * TAU / 7.)
		var side := ray.cross(UP)
		var span := _rng.randf_range(.33,.62)
		var rise := _rng.randf_range(.24,.42)
		var from := -UP * .01
		for step in 5:
			var t := float(step + 1) / 5.
			var to := ray * span * t + UP * rise * (2.5*t - 1.72*t*t)
			var reach := .116 * (1.1 - .66*t)
			for signum: float in [-1., 1.]:
				var tooth := side * reach * signum + ray * .057 - UP * .036
				var pigment := Color("#789940") if signum > 0. else Color("#598d49")
				_quad(from,from + tooth,to + tooth * .68,to,pigment.srgb_to_linear(),t-.2,t)
			from = to
	_surface.index()
	return _surface.commit()

func _cedar() -> ArrayMesh:
	_surface.begin(Mesh.PRIMITIVE_TRIANGLES)
	var bark := Color("#664337").srgb_to_linear()
	for j in 6:
		var a := Vector3.RIGHT.rotated(UP, j * TAU / 6.)
		var b := a.rotated(UP, TAU / 6.)
		_quad(a*.38-UP*.38,b*.38-UP*.38,b*.125+UP*8.,a*.125+UP*8.,bark,.0,.12)
	# Each crown has six offset tiers of broad, folded boughs.
	for tier in 6:
		var trunk := UP * (3.67 + tier * .97)
		for j in 9:
			var ray := Vector3.RIGHT.rotated(UP, .49 * tier + j * TAU / 9.)
			var side := ray.cross(UP)
			var radius := (2.18 - tier*.284) * _rng.randf_range(.82,1.18)
			var bend := trunk + ray * radius * .53 - UP * .99
			var tip := trunk + ray * radius - UP * _rng.randf_range(1.42,1.92)
			var color := Color("#264c43").lerp(Color("#56764c"), _rng.randf()*.83).srgb_to_linear()
			for signum: float in [-1.,1.]:
				var wing := side * signum * radius * .31
				var edge := bend + wing - UP * .24
				_quad(trunk, trunk + wing*.24 - UP*.16, edge, bend, color, .08, .34)
				_quad(bend, edge, tip + wing*.59 - UP*.22, tip, color, .34, .81)
	_surface.index()
	return _surface.commit()
