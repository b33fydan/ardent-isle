extends Node3D
## One triangulation supplies both the meadow and its walking surface.
const PAPER := preload("res://isle_world/materials/paper.tres")
const ALDER := preload("res://isle_world/art/river_alder.glb")
const MAPLE := preload("res://isle_world/art/flame_maple.glb")
const FIR := preload("res://isle_world/art/cedar.glb")
const PEAKS := preload("res://isle_world/art/river_peaks.glb")
const HALF := 68
const LEVEL := -.55
const EDGE := 51.
var wind := ShaderMaterial.new()
var water := ShaderMaterial.new()
var ground_cover := preload("res://studio/field/ground_cover.gd").new()
var footprints := preload("res://studio/field/footprints.gd").new()
var _sun := DirectionalLight3D.new()
var breeze := AudioStreamPlayer.new()
var paper := PAPER.duplicate() as ShaderMaterial
var soil := PAPER.duplicate() as ShaderMaterial
var _marks := PackedVector4Array()
var _index := 0
var _live := false
var _duration := 1.28
var rng := RandomNumberGenerator.new()
var _field := StaticBody3D.new()
var _heights := PackedFloat32Array()
var _trees := PackedVector3Array()
var _grove: Array[MeshInstance3D] = []


func _ready() -> void:
	rng.seed = 6009
	add_child(_field)
	_light()
	_ground()
	_river()
	_groves()
	add_child(ground_cover)
	ground_cover.plant(self)
	add_child(footprints)
	_meadow()
	clear_tracks()
	add_child(PEAKS.instantiate())
	for axis in [Vector3.RIGHT,Vector3.BACK]:
		for s in [-1.,1.]:
			var box := BoxShape3D.new()
			box.size = Vector3(1,38,108) if axis.x else Vector3(108,38,1)
			_solid(box,axis*EDGE*s + Vector3.UP*8.)
	var bed: AudioStreamWAV = preload("res://isle_world/audio/river_wind.wav").duplicate()
	bed.loop_mode = AudioStreamWAV.LOOP_FORWARD
	bed.loop_end = roundi(bed.get_length()*bed.mix_rate)
	breeze.stream = bed
	breeze.volume_db = -22.
	add_child(breeze)
	breeze.play()


func _light() -> void:
	var sky := Sky.new()
	var mat := ShaderMaterial.new()
	mat.shader = preload("res://studio/field/sky.gdshader")
	sky.sky_material = mat
	var env := Environment.new()
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#d7edff")
	env.ambient_light_energy = .62
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.tonemap_white = 4.
	env.ssao_enabled = RenderingServer.get_current_rendering_method()=="forward_plus"
	env.ssao_intensity = 2.3
	env.ssao_radius = .69
	env.ssao_light_affect = .56
	env.glow_enabled = true
	env.glow_bloom = .019
	env.glow_hdr_threshold = 1.4
	env.glow_intensity = .82
	env.fog_enabled = true
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_sky_affect = 0.
	env.fog_depth_begin = 14.
	env.fog_depth_end = 164.
	env.fog_light_color = Color("#c0e2e9")
	env.fog_light_energy = 1.
	env.fog_density = .78
	var skybox := WorldEnvironment.new()
	skybox.environment = env
	add_child(skybox)
	_sun.rotation_degrees = Vector3(-38,149,0)
	_sun.light_color = Color("#ffe1a7")
	_sun.light_energy = 1.52
	_sun.shadow_enabled = true
	# Keep the combat area on one shadow map even at zero rain. Switching
	# cascades at the first drop puts a visible seam across the dry slope.
	_sun.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL
	_sun.directional_shadow_max_distance = 36.
	_sun.shadow_bias = .035
	_sun.light_angular_distance = .44
	add_child(_sun)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-36,-34,0)
	fill.light_color = Color("#d5eaff")
	fill.light_energy = .40
	add_child(fill)


static func channel(x: float) -> float:
	return -12.4 - .24*x - 3.7*sin(x*.143)


static func width(x: float) -> float:
	return 3.32 + .54*cos(.27*x)


func _terrain(x: float,z: float) -> float:
	var bank := absf(z-channel(x))-width(x)
	var distance := Vector2(x,z).length()
	var swells := .62*sin(.21*x+.13*z)+.57*cos(.23*z-.13*x)+.85
	var hill := 6.3*exp(-Vector2(x-12.,z+38.).length_squared()/213.)
	hill += 5.8*exp(-Vector2(x+27.,z-9.).length_squared()/197.)
	hill += 5.9*exp(-Vector2(x-28.,z-16.).length_squared()/147.)
	hill += 3.9*exp(-Vector2(x+22.,z+29.).length_squared()/180.)
	hill += smoothstep(37.,61.,distance)*(6.+3.*cos(x*.19-z*.145))
	var turf := (swells+hill) * smoothstep(4.2,16.,distance)
	var bed := LEVEL - .35 + .32 * smoothstep(-2.1,0.,bank)
	return lerpf(bed, turf, smoothstep(-.35,6.8,bank))


func _vertex(x: int,z: int) -> Vector3:
	return Vector3(x,_heights[(z+HALF)*(HALF*2+1)+x+HALF],z)


func floor_at(x: float,z: float) -> float:
	var ix := floori(x)
	var iz := floori(z)
	var dx := x-ix
	var dz := z-iz
	var a := _vertex(ix,iz).y
	var b := _vertex(ix+1,iz+1).y
	if dx > dz:
		return a*(1.-dx)+b*dz+_vertex(ix+1,iz).y*(dx-dz)
	return a*(1.-dz)+b*dx+_vertex(ix,iz+1).y*(dz-dx)


func normal_at(x: float, z: float) -> Vector3:
	var ix := floori(x)
	var iz := floori(z)
	var a := _vertex(ix,iz)
	var c := _vertex(ix+1,iz+1)
	if x-ix > z-iz:
		return (c-a).cross(_vertex(ix+1,iz)-a).normalized()
	return (_vertex(ix,iz+1)-a).cross(c-a).normalized()


func _solid(shape: Shape3D, at: Vector3) -> void:
	var block := CollisionShape3D.new()
	block.shape = shape
	block.position = at
	_field.add_child(block)


func _ground() -> void:
	# One vertex per grid corner gives every adjoining face the same paint
	# and normal, independent of the weather. Keep floor_at's diagonal.
	const STRIDE := HALF*2+1
	var points := PackedVector3Array()
	for z in range(-HALF,HALF+1):
		for x in range(-HALF,HALF+1):
			var y := _terrain(x,z)
			_heights.append(y)
			points.append(Vector3(x,y,z))

	var paint := PackedColorArray()
	paint.resize(points.size())
	paint.fill(Color(0.,0.,0.,0.))
	var indices := PackedInt32Array()
	for z in range(-HALF,HALF):
		for x in range(-HALF,HALF):
			var noise := .48+.21*sin(x*.27+z*.28)+.16*cos(z*.56-x*.19)+.074*sin(x*1.8)
			var tone := Color("#447a51").lerp(Color("#b1bc59"),noise)
			var sand := 1.-smoothstep(.25,1.87,absf(z+.5-channel(x+.5))-width(x+.5))
			tone = tone.lerp(Color("#dfba79"),sand*.91)
			var ring := Vector2(x+.5,z+1.4).length()
			tone = tone.lerp(Color("#d6a369"),(1.-smoothstep(2.2,3.7,ring+noise*.8))*.76)
			var a := (z+HALF)*STRIDE+x+HALF
			var b := a+1
			var c := b+STRIDE
			var d := a+STRIDE
			indices.append_array(PackedInt32Array([a,b,c,a,c,d]))
			# Keep the original two paint samples per cell so the same seed
			# plants the same trees and grass. Alpha counts incident faces.
			var first := Color(tone*rng.randf_range(.959,1.038),1.)
			var second := Color(tone*rng.randf_range(.959,1.038),1.)
			paint[a] += first+second
			paint[b] += first
			paint[c] += first+second
			paint[d] += second

	var mesh := SurfaceTool.new()
	mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in points.size():
		# The paper shader reads alpha as wind weight. Ground stays still.
		mesh.set_color(Color(paint[i]/paint[i].a,0.))
		mesh.add_vertex(points[i])
	for i in indices:
		mesh.add_index(i)
	mesh.generate_normals()
	soil.set_shader_parameter("meadow",true)
	var turf := _finish(mesh.commit(),soil)
	turf.layers |= footprints.TURF
	_solid(turf.mesh.create_trimesh_shape(),Vector3.ZERO)


func _finish(mesh: ArrayMesh, material: Material) -> MeshInstance3D:
	var node := MeshInstance3D.new()
	node.mesh = mesh
	node.material_override = material
	add_child(node)
	return node


func _river() -> void:
	var mesh := SurfaceTool.new()
	mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
	for col in range(-136,136):
		for i in range(-9,9):
			for corner: Vector2 in [Vector2.ZERO,Vector2.RIGHT,Vector2.ONE,Vector2.ZERO,Vector2.ONE,Vector2.DOWN]:
				var x := (col+corner.x)*.5
				var t := (i+corner.y)/8.
				mesh.set_normal(Vector3.UP)
				mesh.set_uv(Vector2(x,t))
				mesh.add_vertex(Vector3(x,LEVEL,channel(x)+width(x)*t))
	water.shader = preload("res://studio/field/river.gdshader")
	_finish(mesh.commit(),water).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var stone := SphereMesh.new()
	stone.radial_segments = 6
	stone.rings = 2
	var rock := StandardMaterial3D.new()
	rock.albedo_color = Color("#737478")
	rock.roughness = .98
	var pebbles: Array[Transform3D] = []
	for i in 365:
		var x := rng.randf_range(-60.,60.)
		var z := channel(x) + (1. if i%2 else -1.)*(width(x)+rng.randf_range(-1.3,1.3))
		var scale := rng.randf_range(.12,1.36)
		var basis := Basis(Vector3.UP,x).scaled(Vector3(scale,scale*.39,scale*.68))
		pebbles.append(Transform3D(basis,Vector3(x,floor_at(x,z),z)))
	_batch(stone,rock,pebbles)


func _batch(mesh: Mesh, material: Material, transforms: Array[Transform3D]) -> void:
	if transforms.is_empty():
		return
	var batch := MultiMesh.new()
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = mesh
	batch.instance_count = transforms.size()
	for i in transforms.size():
		batch.set_instance_transform(i,transforms[i])
	var node := MultiMeshInstance3D.new()
	node.multimesh = batch
	node.material_override = material
	if material == wind:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(node)


func _groves() -> void:
	var kinds: Array[Mesh] = []
	for scene in [ALDER,MAPLE,FIR]:
		var model: Node = scene.instantiate()
		kinds.append(model.get_node("Root").mesh)
		model.free()
	var spots := [Vector3(-7.9,1.15,-3.),Vector3(9.,1.25,-5.4),Vector3(-4.3,1.,-17.),
			Vector3(-11.,1.4,-14.),Vector3(12.,1.04,-24.),Vector3(17.,1.37,-13.)]
	for i in 660:
		var x := rng.randf_range(-60.,60.)
		var z := rng.randf_range(-60.,60.)
		if Vector2(x,z).length()<16. or absf(x)<5.5 or absf(z-channel(x))<width(x)+1.65:
			continue
		if sin(x*.27)+cos(z*.22) < .28 and Vector2(x,z).length() < 41.:
			continue
		spots.append(Vector3(x,rng.randf_range(.66,1.54),z))
	for i in spots.size():
		var p: Vector3 = spots[i]
		var at := Vector3(p.x,floor_at(p.x,p.z),p.z)
		# Keep the hilltop overlook and the view down to the bend open.
		if at.z < -29. and absf(at.x-10.) < 7.:
			continue
		var blocked := false
		for prev in _trees:
			if at.distance_squared_to(prev) < 14.:
				blocked = true
				break
		if blocked:
			continue
		_trees.append(at)
		var kind := 2 if at.length()>34. or i%4==3 else (1 if i==1 or i==2 or i%6==0 else 0)
		var tree := MeshInstance3D.new()
		tree.mesh = kinds[kind]
		tree.material_override = paper
		tree.transform = Transform3D(Basis(Vector3.UP,rng.randf()).scaled(Vector3.ONE*p.y),at)
		add_child(tree)
		_grove.append(tree)
		if absf(at.x)<52. and absf(at.z)<52.:
			var trunk := CylinderShape3D.new()
			trunk.radius = .33*p.y
			trunk.height = 5.*p.y
			_solid(trunk,at+Vector3.UP*trunk.height*.42)


func clear_view(eye: Vector3, chest: Vector3) -> void:
	# The boom probes solid trunks. Let foliage fade independently as it
	# crosses the sight line, preserving the selected boom length on a hill.
	var ray := Vector2(eye.x-chest.x,eye.z-chest.z)
	var length_sq := maxf(.001,ray.length_squared())
	for tree in _grove:
		var at := tree.position
		if at.distance_squared_to(eye)>529.:
			if tree.transparency>0.:
				tree.transparency = 0.
			continue
		var along := Vector2(at.x-chest.x,at.z-chest.z).dot(ray)/length_sq
		var p := chest.lerp(eye,clampf(along,0.,1.))
		var k := tree.scale.y
		var altitude := (p.y-at.y)/k
		var radius := lerpf(.48,2.55*k,smoothstep(.55,1.85,altitude))
		var distance := Vector2(at.x-p.x,at.z-p.z).length()
		var fade := (1.-smoothstep(radius-.25,radius+1.,distance))*(1.-smoothstep(7.,9.,altitude))
		tree.transparency = fade*smoothstep(-.19,.03,along)


func _clump(flowers: bool) -> ArrayMesh:
	var m := SurfaceTool.new()
	m.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in (6 if flowers else 11):
		var a := rng.randf()*TAU
		var root := Vector3(cos(a),0.,sin(a))*rng.randf_range(.04,.38)
		var side := Vector3(sin(a),0.,-cos(a))*rng.randf_range(.026,.067)
		var point := root*1.45+Vector3.UP*rng.randf_range(.23,.52)
		var color := Color("#51894c").lerp(Color("#e5cb4f"),rng.randf())
		m.set_normal(Vector3.UP)
		m.set_color(color.srgb_to_linear())
		for p: Vector3 in [root-side,point,root+side]:
			m.set_uv(Vector2(0.,p.y/point.y))
			m.add_vertex(p)
		if flowers:
			var tint := Color("#fff9d1") if i%3 else Color("#ff811b")
			for j in 5:
				var dir := Vector3(cos(j*TAU/5.),.54,sin(j*TAU/5.))*.083
				m.set_color(tint.srgb_to_linear())
				m.set_uv(Vector2(0.,1.))
				m.add_vertex(point)
				m.add_vertex(point+dir+dir.cross(Vector3.UP)*.47)
				m.add_vertex(point+dir-dir.cross(Vector3.UP)*.47)
	return m.commit()


func _meadow() -> void:
	wind.shader = preload("res://studio/field/blades.gdshader")
	wind.set_shader_parameter("stroke",Vector4(0,0,0,-1))
	var grass := _clump(false)
	var florets := _clump(true)
	# Partition the meadow so off-camera banks cost no grass draw.
	for iz in range(-4,4):
		for ix in range(-4,4):
			var blades: Array[Transform3D] = []
			var blooms: Array[Transform3D] = []
			for i in 870:
				var x := (ix+rng.randf())*14.
				var z := (iz+rng.randf())*14.
				var y := floor_at(x,z)
				var dist := Vector2(x,z+1.4).length()
				if y < LEVEL+.11 or dist<2.45 or (dist<3.63 and rng.randf()<.58):
					continue
				var k := (.87+.23*cos(x*1.17+z*.49)+.17*sin(z*.87))*rng.randf_range(.45,1.35)
				var pose := Transform3D(Basis(Vector3.UP,TAU*rng.randf()).scaled(Vector3.ONE*k),Vector3(x,y-.047,z))
				var flower := rng.randf()<.068
				# Consume the same planting draws even on worn soil.
				if ground_cover.soil_at(x,z)>.53:
					continue
				if flower:
					blooms.append(pose)
				else:
					blades.append(pose)
			_batch(grass,wind,blades)
			_batch(florets,wind,blooms)


func weather(air: float, rain: float, cover: float) -> void:
	ground_cover.litter.weather(air,rain,cover)
	breeze.volume_db = lerpf(-26.,-14.,air)
	breeze.pitch_scale = .87+.39*air
	paper.set_shader_parameter("breeze",air*3.)
	paper.set_shader_parameter("surface_weather",Vector2(rain,cover))
	soil.set_shader_parameter("surface_weather",Vector2(rain,cover))
	wind.set_shader_parameter("breeze",air*3.)
	wind.set_shader_parameter("snow",cover)
	wind.set_shader_parameter("wet",rain)
	water.set_shader_parameter("rain",rain)
	_duration = lerpf(1.28,3.3,cover)


func press(point: Vector3, blade := false) -> void:
	_marks[_index] = Vector4(point.x,point.z,1.,1. if blade else 0.)
	_index = (_index+1)%_marks.size()
	_live = true
	soil.set_shader_parameter("has_tracks",true)


func clear_tracks() -> void:
	footprints.clear()
	_index = 0
	_marks.resize(12)
	_marks.fill(Vector4.ZERO)
	_live = false
	soil.set_shader_parameter("has_tracks",false)
	wind.set_shader_parameter("track",_marks)
	soil.set_shader_parameter("track",_marks)


func _process(delta: float) -> void:
	if not _live:
		return
	_live = false
	for i in _marks.size():
		_marks[i].z = maxf(0.,_marks[i].z-delta/_duration)
		_live = _live or _marks[i].z>0.
	if not _live:
		soil.set_shader_parameter("has_tracks",false)
	wind.set_shader_parameter("track",_marks)
	soil.set_shader_parameter("track",_marks)
