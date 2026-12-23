extends Node3D
## Resting leaves and stones stay in three instanced meshes. Index them by
## location so a step only tests nearby pieces. Only loose pieces tick.
const Shapes := preload("res://studio/field/litter_mesh.gd")
const MATERIAL := preload("res://studio/field/litter.gdshader")
const STONE := 2
const CELL := 2.
const LIMIT := 128

class Piece:
	var kind: int
	var slot: int
	var home: Vector3
	var at: Vector3
	var size: float
	var yaw: float
	var start_yaw: float
	var tint: Color
	var motion := Vector3.ZERO
	var spin := 0.
	var age := 0.
	var moving := false
	var bounced := false
	var last_cut := -1

var land: Node3D
var pieces: Array[Piece] = []
var active: Array[Piece] = []
var _changed: Dictionary = {}
var _cells: Dictionary = {}
var _counts := [0,0,0]
var _batches: Array[MultiMeshInstance3D] = []
var _rain := 0.
var _snow := 0.
var _air := .33
var _cut := 0


func add_piece(kind: int, at: Vector3, size: float, yaw: float, tint: Color) -> void:
	var item := Piece.new()
	item.kind = kind
	item.slot = _counts[kind]
	_counts[kind] += 1
	item.at = at
	item.home = at
	item.size = size
	item.yaw = yaw
	item.start_yaw = yaw
	item.tint = tint
	pieces.append(item)
	_index(item)


func build() -> void:
	for kind in _counts.size():
		var batch := MultiMeshInstance3D.new()
		var mat := ShaderMaterial.new()
		mat.shader = MATERIAL
		mat.set_shader_parameter("leaf",kind!=STONE)
		batch.material_override = mat
		var mesh := MultiMesh.new()
		mesh.transform_format = MultiMesh.TRANSFORM_3D
		mesh.use_colors = true
		mesh.mesh = Shapes.stone() if kind==STONE else Shapes.leaf(kind==0)
		mesh.instance_count = _counts[kind]
		mesh.custom_aabb = AABB(Vector3(-60,-2,-60),Vector3(120,28,120))
		batch.multimesh = mesh
		add_child(batch)
		_batches.append(batch)
	for item in pieces:
		_batches[item.kind].multimesh.set_instance_color(item.slot,item.tint)
		_rest(item)
	set_physics_process(false)


func weather(air: float, rain: float, snow: float) -> void:
	_air = air
	_rain = rain
	_snow = snow
	for batch in _batches:
		var mat := batch.material_override as ShaderMaterial
		mat.set_shader_parameter("air",air)
		mat.set_shader_parameter("rain",rain)
		mat.set_shader_parameter("snow",snow)


func _cell(p: Vector3) -> Vector2i:
	return Vector2i(floori(p.x/CELL),floori(p.z/CELL))


func _index(item: Piece) -> void:
	var cell := _cell(item.at)
	if not _cells.has(cell):
		_cells[cell] = []
	_cells[cell].append(item)


func _move(item: Piece, at: Vector3) -> void:
	var prev := _cell(item.at)
	item.at = at
	if _cell(at)!=prev:
		_cells[prev].erase(item)
		if _cells[prev].is_empty():
			_cells.erase(prev)
		_index(item)


func _draw_piece(item: Piece, rotation: Basis) -> void:
	var scale_y := .8 if item.kind==STONE else 1.
	var shape := rotation.scaled_local(Vector3(1.,scale_y,1.)*item.size)
	var lift := .003 if item.kind==STONE else .012
	_batches[item.kind].multimesh.set_instance_transform(item.slot,
			Transform3D(shape,item.at+Vector3.UP*lift))


func _rest(item: Piece) -> void:
	var normal: Vector3 = land.normal_at(item.at.x,item.at.z)
	_draw_piece(item,Basis(Quaternion(Vector3.UP,normal))*Basis(Vector3.UP,item.yaw))
	item.motion = Vector3.ZERO
	item.moving = false


func reset() -> void:
	for item: Piece in _changed:
		_move(item,item.home)
		item.yaw = item.start_yaw
		item.last_cut = -1
		_rest(item)
	_changed.clear()
	active.clear()
	set_physics_process(false)


func begin_cut() -> void:
	_cut += 1


func sweep(from: Vector3, to: Vector3, direction: Vector3, strength: float, strike := 0) -> void:
	var radius := .68 if strike==0 else (.87 if strike==3 else .60)
	var lo := _cell(from.min(to)-Vector3.ONE*radius)
	var hi := _cell(from.max(to)+Vector3.ONE*radius)
	var a := Vector2(from.x,from.z)
	var b := Vector2(to.x,to.z)
	var along := b-a
	var norm := maxf(.0001,along.length_squared())
	for z in range(lo.y,hi.y+1):
		for x in range(lo.x,hi.x+1):
			var cell := Vector2i(x,z)
			if not _cells.has(cell):
				continue
			for item: Piece in _cells[cell]:
				if (strike!=0 and item.last_cut==_cut) or (strike==0 and item.moving):
					continue
				var p := Vector2(item.at.x,item.at.z)
				var t := clampf((p-a).dot(along)/norm,0.,1.)
				var delta := p-(a+along*t)
				var distance := delta.length()
				var gap := absf(item.at.y-lerpf(from.y,to.y,t))
				if distance>=radius or gap>(1.74 if strike else .48):
					continue
				var falloff := 1.-.58*smoothstep(0.,radius,distance)
				if strike:
					falloff *= 1.-.75*smoothstep(.56,1.74,gap)
				var away := Vector3(delta.x,0.,delta.y).normalized()
				var impulse := direction+away*.78
				if strike==0 and item.kind!=STONE:
					# The feet push leaves to either side and into the wake.
					var side := Vector3(direction.z,0.,-direction.x)
					impulse = away*.38 + side*signf(side.dot(away))*1.9 - direction*.53
				_kick(item,impulse,strength*falloff,strike)


func _kick(item: Piece, direction: Vector3, strength: float, strike: int) -> void:
	if not item.moving:
		if active.size()>=LIMIT:
			return
		active.append(item)
		_changed[item] = true
		set_physics_process(true)
		item.moving = true
	if strike:
		item.last_cut = _cut
	var light := item.kind!=STONE
	var loose := strength*(1.-.28*_rain-.44*_snow)*(.77+.31*sin(item.slot*17.1))
	var speed := sqrt(maxf(loose,.01))
	var across := Vector3(direction.x,0.,direction.z).normalized()
	item.motion = across*speed*(2.36 if light else 1.32)
	item.motion.y = speed*(3.38 if light else 1.68)
	if strike==3:
		item.motion.y *= 1.44
		item.motion *= Vector3(.77,1.,.77)
	item.spin = (1. if item.slot%2 else -1.)*speed*(6.8 if light else 12.)
	item.age = 0.
	item.bounced = false


func _physics_process(dt: float) -> void:
	for i in range(active.size()-1,-1,-1):
		var item := active[i]
		var light := item.kind!=STONE
		item.age += dt
		if light:
			var wind := sin(item.age*9.+item.slot)
			item.motion.x += (_air*1.45+wind*2.3)*dt
			item.motion.z += (_air*.5-wind)*dt
			item.motion *= exp(-1.28*dt)
		item.motion.y -= (6.3 if light else 13.8)*dt
		var at := item.at+item.motion*dt
		var floor_y: float = land.floor_at(at.x,at.z)
		# A loose piece may reach the waterline, never the submerged bed.
		if floor_y<land.LEVEL+.026 or maxf(absf(at.x),absf(at.z))>58.:
			at = item.at
			floor_y = land.floor_at(at.x,at.z)
			item.motion *= Vector3(-.22,1.,-.22)
		item.yaw += item.spin*dt
		if at.y<=floor_y or item.age>2.:
			at.y = floor_y
			_move(item,at)
			if not light and not item.bounced and item.motion.y<-.96:
				item.bounced = true
				item.motion *= Vector3(.57,-.29,.57)
				item.spin *= .45
				continue
			_rest(item)
			active.remove_at(i)
		else:
			_move(item,at)
			var roll := item.age*item.spin
			var tilt := sin(roll)*1.18 if light else roll
			_draw_piece(item,Basis.from_euler(Vector3(tilt,item.yaw,.55*sin(roll*1.56))))
	if active.is_empty():
		set_physics_process(false)
