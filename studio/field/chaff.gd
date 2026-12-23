extends MultiMeshInstance3D
## One fixed-size draw for kicked-up grass, snow dust and droplets. A contact
## imparts velocity once. A change in the Griffin's heading never drags debris.
const LIMIT := 128
var air := .32
var snow := 0.
var count := 0
var _next := 0
var _bits: Array[Vector3] = []
var _velocity: Array[Vector3] = []
var _life := PackedFloat32Array()
var _size := PackedFloat32Array()
var _floor := PackedFloat32Array()
var _colors := PackedColorArray()
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	_rng.seed = 4290
	_bits.resize(LIMIT)
	_velocity.resize(LIMIT)
	_life.resize(LIMIT)
	_size.resize(LIMIT)
	_floor.resize(LIMIT)
	_colors.resize(LIMIT)
	var material := StandardMaterial3D.new()
	material.cull_mode = BaseMaterial3D.CULL_DISABLED
	material.vertex_color_use_as_albedo = true
	material.roughness = .79
	var cut := SurfaceTool.new()
	cut.begin(Mesh.PRIMITIVE_TRIANGLES)
	for v in [Vector3(-.5,0,0),Vector3(0,.22,.2),Vector3(.5,0,0),
			Vector3(.5,0,0),Vector3(0,-.23,.1),Vector3(-.5,0,0)]:
		cut.add_vertex(v)
	cut.generate_normals()
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.use_colors = true
	multimesh.mesh = cut.commit()
	multimesh.instance_count = LIMIT
	multimesh.visible_instance_count = 0
	material_override = material
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func burst(at: Vector3, motion: Vector3, water: bool, strength: float, soil := 0.) -> void:
	var power := clampf(motion.length()/6.2,.4,1.1)*strength
	for i in int((12 if water else 9)*power):
		var j := _next
		_next = (_next+1)%LIMIT
		var spread := Vector3.RIGHT.rotated(Vector3.UP,_rng.randf()*TAU)
		_bits[j] = at + spread * _rng.randf_range(.03,.15)
		_floor[j] = at.y
		_velocity[j] = spread*_rng.randf_range(.28,1.06)*power - motion*.092
		_velocity[j].y = _rng.randf_range(.68,1.75)*sqrt(power)
		_life[j] = _rng.randf_range(.32,.78)
		_size[j] = _rng.randf_range(.023,.075) * (.76 if water else 1.)
		var color := Color("#bcffff") if water else Color("#709240").lerp(Color("#ffdb6e"),_rng.randf())
		if not water and soil>.12:
			var clod := Color("#633620").lerp(Color("#db9957"),_rng.randf())
			color = color.lerp(clod,smoothstep(.12,.62,soil))
			_size[j] *= 1.+soil*.57
		_colors[j] = color.lerp(Color("#eefaff"),snow if not water else 0.).srgb_to_linear()


func clear() -> void:
	_life.fill(0.)
	multimesh.visible_instance_count = 0


func _process(dt: float) -> void:
	count = 0
	for i in LIMIT:
		if _life[i]<=0.:
			continue
		_life[i] -= dt
		_velocity[i].x += air*dt
		_velocity[i].y -= 6.7*dt
		_bits[i] += _velocity[i]*dt
		if _bits[i].y<_floor[i]:
			_life[i] = 0.
			continue
		var spin := Basis.from_euler(Vector3(i*1.3,_life[i]*11.,_life[i]*20.))
		spin = spin.scaled(Vector3.ONE*_size[i]*smoothstep(0.,.14,_life[i]))
		multimesh.set_instance_transform(count,Transform3D(spin,_bits[i]))
		multimesh.set_instance_color(count,_colors[i])
		count += 1
	multimesh.visible_instance_count = count
