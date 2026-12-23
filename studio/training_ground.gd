extends Node3D
## The high court. Distances are in metres, with the spawn looking down -Z.
## Batch the cut paper into a single surface. Only interactive targets need
## their own meshes. All course geometry uses simple collision proxies.

const X := Vector3.RIGHT
const Y := Vector3.UP
const Z := Vector3.BACK
const INK := Color("#392641")
const SLATE := Color("#564059")
const BARK := Color("#733638")
const RED := Color("#e04a30")
const GOLD := Color("#f0ad52")
const CREAM := Color("#ffe8a5")

var _paper := StandardMaterial3D.new()
var _coating := preload("res://isle_world/materials/paper.tres").duplicate() as ShaderMaterial
var _faces := SurfaceTool.new()
var _ground := StaticBody3D.new()
var _rng := RandomNumberGenerator.new()

func _ready() -> void:
	_rng.seed = 358
	var valley := preload("res://art/valley.glb").instantiate()
	valley.scale = Vector3(1.42, 1.22, 1.42)
	add_child(valley)
	_paper.vertex_color_use_as_albedo = true
	_paper.vertex_color_is_srgb = true
	_paper.albedo_texture = preload("res://art/cardstock.png")
	_paper.roughness = .95
	_paper.metallic_specular = .2
	_paper.cull_mode = BaseMaterial3D.CULL_DISABLED
	_ground.name = "Slate"
	add_child(_ground)
	_faces.begin(Mesh.PRIMITIVE_TRIANGLES)
	_court()
	_ascent()
	_gate()
	_obstacles()
	_finish_surface(_ground)
	_target(Vector3(0, 4.1, -13))
	_target(Vector3(-4.4, 1.7, -2))
	_target(Vector3(4.7, 1.7, -5.5))
	_target(Vector3(9, 1.7, -10))
	_target(Vector3(-11, 4.1, -13))
	_target(Vector3(7, 1.7, 12))
	_target(Vector3(-7, 1.7, 12))

func apply_weather(rain: float, snow: float) -> void:
	_coating.set_shader_parameter("breeze",0.)
	_coating.set_shader_parameter("surface_weather",Vector2(rain,snow))
	_ground.get_node("Face").material_override = _coating if rain+snow>0. else _paper

func _finish_surface(parent: Node3D) -> void:
	var art := MeshInstance3D.new()
	art.name = "Face"
	art.mesh = _faces.commit()
	art.material_override = _paper
	parent.add_child(art)
	_faces.clear()

func _tri(a: Vector3, b: Vector3, c: Vector3, ink: Color, face: Vector3) -> void:
	# Godot considers clockwise faces front-facing. The same world-aligned
	# paper grain runs across every fold.
	var normal := (c-a).cross(b-a).normalized()
	if normal.dot(face) < 0:
		var swap := b
		b = c
		c = swap
		normal = -normal
	_faces.set_normal(normal)
	_faces.set_color(ink)
	for v: Vector3 in [a,b,c]:
		var uv := Vector2(v.x, v.y)
		if absf(normal.y) > .7:
			uv = Vector2(v.x, v.z)
		elif absf(normal.x) > .7:
			uv = Vector2(v.z, v.y)
		_faces.set_uv(uv * .66)
		_faces.add_vertex(v)

func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, ink: Color, face: Vector3) -> void:
	_tri(a,b,c,ink,face)
	_tri(a,c,d,ink,face)

func _rect(at: Vector3, x: Vector3, y: Vector3, ink: Color, face := Y) -> void:
	_quad(at-x-y, at+x-y, at+x+y, at-x+y, ink, face)

func _body(shape: Shape3D, at: Vector3, parent: StaticBody3D) -> CollisionShape3D:
	var collider := CollisionShape3D.new()
	collider.shape = shape
	collider.position = at
	parent.add_child(collider)
	return collider

func _solid(at: Vector3, size: Vector3) -> void:
	var shape := BoxShape3D.new()
	shape.size = size
	_body(shape, at, _ground)

func _box(at: Vector3, size: Vector3, ink: Color, solid := false) -> void:
	var dx := X * size.x * .5
	var dy := Y * size.y * .5
	var dz := Z * size.z * .5
	_rect(at+dy, dx, dz, ink)
	_rect(at-dy, dx, dz, ink.darkened(.4), -Y)
	for signum: float in [-1,1]:
		_rect(at+dz*signum, dx, dy, ink.darkened(.20), Z*signum)
		_rect(at+dx*signum, dz, dy, ink.darkened(.27), X*signum)
	if solid:
		_solid(at,size)

func _court() -> void:
	# A continuous floor under offset paving keeps shard seams out of physics.
	_solid(Vector3(0,-1,-1), Vector3(32,2,32))
	for row in 16:
		var x := -16.0
		while x < 16.0:
			var width := minf(16-x, _rng.randf_range(2.25,4.1))
			var slab := Vector3(x + width*.5, 0, 14-row*2)
			var color := SLATE.lerp(Color("#985849"), _rng.randf_range(.0,.32))
			_rect(slab, X*width*.5, Z, color)
			_rect(slab+Vector3(0,.003,.99), X*width*.5, Z*.01, INK)
			_rect(slab+Vector3(width*.5-.01,.003,0), X*.01, Z, INK)
			x += width
	# Folded facets drop into the valley below the lip of the course.
	for direction: Vector3 in [X,-X,Z,-Z]:
		var tangent := Y.cross(direction)
		for i in 16:
			var edge := -Z + direction*16 + tangent*(2*i-15)
			var point := edge - Y*_rng.randf_range(5,10) - direction*_rng.randf_range(.6,3)
			_quad(edge-tangent,edge+tangent,point+tangent,point-tangent,INK,direction)
			_tri(edge-tangent,edge+tangent,point+direction*.6,SLATE,direction)
			_rect(edge-direction*.3+Y*.012, tangent*.94, direction*.048, GOLD)
			# Low origami grasses frame the corners without hiding the drop.
			if absf(i-7.5) < 4:
				continue
			for j in 7:
				var root := edge - direction*.1 + tangent * _rng.randf_range(-1,1)
				var top := root + direction*_rng.randf_range(.1,.7) + Y*_rng.randf_range(.22,.86)
				var fold := root.lerp(top,.58)
				_tri(root,fold-tangent*.18,top,BARK,-direction)
				_tri(root,fold+tangent*.13,top,RED,-direction)
	# One-metre pacing marks along the warm central inlay.
	_rect(Vector3(0,.008,2.5), X*2.5, Z*6.5, Color("#71414c"))
	for side: float in [-1,1]:
		_rect(Vector3(side*2.38,.013,2.5), X*.024, Z*6.5, GOLD)
		for i in range(-4,10):
			var tick := .28 if i%5==0 else .11
			_rect(Vector3(side*(2.36-tick),.014,i), X*tick, Z*.024, GOLD)
		for i in [0,1,2]:
			var p := Vector3(0,.014,-2.95+i*.48)
			var end := p+Vector3(side*.76,0,.31)
			_quad(p,p+Z*.14,end+Z*.05,end,CREAM if i==0 else GOLD,Y)
	# Spawn medallion, inlaid with a four-point compass rose.
	var origin := Vector3(0,.013,6)
	for i in 32:
		var a := X.rotated(Y,TAU*i/32.0)
		var b := X.rotated(Y,TAU*(i+1)/32.0)
		_quad(origin+a*1.48,origin+b*1.48,origin+b*1.54,origin+a*1.54,GOLD,Y)
		if i%8==0:
			_tri(origin+a*1.82,origin+b*1.54,origin+a*1.54,GOLD,Y)
			_tri(origin+a*1.37,origin,origin+Y.cross(a)*.32,GOLD,Y)
			_tri(origin+a*1.37,origin,origin-Y.cross(a)*.32,CREAM,Y)

func _slope(x: float, width: float, steps: bool) -> void:
	# Ramp and stairs have the same continuous 1:2.5 collision slope.
	var shape := ConvexPolygonShape3D.new()
	if steps:
		shape.set_meta("tread_rise", .2)
	var vertices := PackedVector3Array()
	for side: float in [-1,1]:
		var edge := Vector3(x+side*width*.5,0,-4)
		vertices.append_array([edge,edge-Z*6,edge-Z*6+Y*2.4])
		if not steps:
			_tri(edge,edge-Z*6,edge-Z*6+Y*2.4,INK,X*side)
	shape.points = vertices
	_body(shape, Vector3.ZERO, _ground)
	for i in 12:
		var base := Vector3(x,i*.2,-4-i*.5)
		var half := X * width*.5
		if steps:
			_box(base+Vector3(0,.1-i*.1,-.25), Vector3(width,.2*(i+1),.5), SLATE)
			_rect(base+Vector3(0,.204,-.038), half, Z*.037, GOLD)
		else:
			var run := Vector3(0,.2,-.5)
			_rect(base+run*.5, half, run*.5, Color("#814447") if i%2==0 else Color("#89494b"))
			for side: float in [-1,1]:
				_rect(base+run*.5+Vector3(side*2.38,.01,0), X*.045, run*.5, GOLD)

func _ascent() -> void:
	_slope(0,5,false)
	_slope(-5.6,3.8,true)
	_box(Vector3(-4.5,1.2,-13.5), Vector3(18,2.4,7), SLATE, true)
	_rect(Vector3(-4.5,2.407,-10.09), X*9, Z*.08, GOLD)
	for i in 5:
		var p := Vector3(-11,0,5-3.36*i)
		_plinth(p, 2.8, 2.24, .5+.44*i)
		for j in i+1:
			_rect(p+Vector3((j-i*.5)*.28,.506+.44*i,0), X*.055, Z*.28, CREAM)

func _plinth(p: Vector3, width: float, depth: float, height: float) -> void:
	_solid(p+Y*height*.5,Vector3(width,height,depth))
	_box(p+Y*(height-.12)*.5,Vector3(width,height-.12,depth),SLATE)
	_box(p+Y*(height-.12),Vector3(width+.02,.07,depth+.02),GOLD)
	_box(p+Y*(height-.045),Vector3(width+.04,.09,depth+.04),BARK)

func _obstacles() -> void:
	# Close camera passage, a lower cover wall and a separate vaulting lane.
	_plinth(Vector3(7,0,-.5),1.4,7,2.9)
	_plinth(Vector3(11,0,-.5),1.4,7,3.5)
	_plinth(Vector3(5,0,6),3.4,1.4,1.05)
	_plinth(Vector3(-5.8,0,2.5),3.6,1.5,1.2)
	for i in 3:
		_plinth(Vector3(13.4,0,7-i*5),2.6,.7,.4+.27*i)
	for side: float in [-1,1]:
		_plinth(Vector3(11*side,0,10.5),2.4,2.4,1.6)

func _gate() -> void:
	# An open pass beneath a scarlet lintel and folded gilt wings.
	var crown := Vector3(0,6.65,-14.9)
	_box(crown, Vector3(10.6,.46,.7), BARK, true)
	_box(crown+Y*.26, Vector3(11,.08,.85), GOLD)
	for side: float in [-1,1]:
		var post := Vector3(side*3.2,2.4,crown.z)
		_box(post+Y*2.5, Vector3(.58,5,.58), BARK, true)
		for h in [.25,3.72,4.95]:
			_box(post+Y*h, Vector3(.74,.22,.74), GOLD)
		# Forked silk standards on the outer eaves.
		var ribbon := crown + X*side*4.43 - Y*.23
		for fold: float in [-1,1]:
			var hem := ribbon+X*fold*.64
			var bottom := hem-Y*3.28
			_quad(hem,ribbon,ribbon-Y*2.6+Z*.25,bottom,RED if fold>0 else BARK,Z)
			_quad(bottom,bottom+Y*.15,ribbon-Y*2.45+Z*.27,ribbon-Y*2.6+Z*.27,GOLD,Z)
			var star := ribbon + Z*.3 - Y*1.28
			_tri(star+Y*.74,star+X*.38*fold,star-Y*.74,GOLD if fold>0 else CREAM,Z)
		for i in 4:
			var base := crown + Vector3(side*(.5+i*.45),.27,.3)
			var tip := crown + Vector3(side*(3.5+i*.58),2.28-i*.41,.3)
			var seam := base.lerp(tip,.5) + Z*.21
			_tri(base,seam+Y*.38,tip,CREAM,Z)
			_tri(base,seam-Y*.36,tip,GOLD,Z)
	var crest := crown+Y*.69+Z*.52
	_tri(crest-Y*.98,crest-X*.65,crest+Y*1.25,RED,Z)
	_tri(crest-Y*.98,crest+X*.65,crest+Y*1.25,GOLD,Z)

func _target(center: Vector3) -> void:
	var target := StaticBody3D.new()
	target.position = center
	target.collision_layer = 2
	target.add_to_group("studio_target")
	add_child(target)
	var drum := CylinderShape3D.new()
	drum.radius = .75
	drum.height = .18
	var collider := _body(drum, Vector3.ZERO, target)
	collider.rotation.x = PI*.5
	_faces.begin(Mesh.PRIMITIVE_TRIANGLES)
	_box(-Y*1.11,Vector3(.13,1.18,.12),BARK)
	_box(-Y*1.63,Vector3(.78,.14,.48),INK)
	var radii := [0.0,.16,.28,.48,.6,.7,.75]
	var colors := [CREAM,RED,CREAM,RED,GOLD,INK]
	for j in 12:
		var a := X.rotated(Z,j*TAU/12)
		var b := X.rotated(Z,(j+1)*TAU/12)
		_quad(a*.75-Z*.09,b*.75-Z*.09,b*.75+Z*.09,a*.75+Z*.09,INK,a+b)
		for side: float in [-1,1]:
			var p := Z*.09*side
			_tri(p,p+a*radii[1],p+b*radii[1],colors[0],Z*side)
			for i in range(1,6):
				var r: float = radii[i]
				var s: float = radii[i+1]
				_quad(p+a*r,p+b*r,p+b*s,p+a*s,colors[i],Z*side)
	_finish_surface(target)
