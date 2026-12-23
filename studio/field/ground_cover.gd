extends Node3D
## One seeded ground map serves the soil shader, the grass planter and contacts.
## It has its own stream so changing a patch cannot move a tree or a river rock.
const SPAN := 112.
const SCALE := 8
const SIZE := int(SPAN)*SCALE
const LEAF := [Color("#ee9731"),Color("#c44621"),Color("#ed6123"),
		Color("#ffc24b"),Color("#ac4926"),Color("#f2b536"),Color("#a3863b")]
const ROCK := [Color("#928375"),Color("#c2a78c"),Color("#736260"),
		Color("#79727a"),Color("#b39b79"),Color("#574e50")]
var litter := preload("res://studio/field/litter.gd").new()
var _soil := Image.create(SIZE,SIZE,false,Image.FORMAT_R8)
var _rng := RandomNumberGenerator.new()
var _land: Node3D


func plant(land: Node3D) -> void:
	_land = land
	_rng.seed = 71942
	add_child(litter)
	litter.land = land
	# Broken edges around the sentry and a worn path on either approach.
	for patch: Vector3 in [Vector3(-1.13,-1.12,1.23),Vector3(.82,-.94,1.53),
			Vector3(1.93,-2.68,.85),Vector3(-.56,.53,.87),Vector3(-1.72,1.9,.84),
			Vector3(.74,3.55,1.24),Vector3(-.32,5.95,1.05),Vector3(-.4,-4.32,1.15),
			Vector3(1.7,-7.,1.24),Vector3(10.7,-37.2,1.26)]:
		var center := Vector2(patch.x,patch.y)
		_patch(center,patch.z)
		_cluster(center,patch.z*.9,14,5)
	for i in 300:
		var center := Vector2(_rng.randf_range(-51.,51.),_rng.randf_range(-51.,51.))
		if center.length()<5. or land.floor_at(center.x,center.y)<land.LEVEL+.08:
			continue
		var size := _rng.randf_range(.58,1.85)
		_patch(center,size)
		_cluster(center,size,_rng.randi_range(3,10),_rng.randi_range(2,7))
	for tree: Vector3 in land._trees:
		if absf(tree.x)>51. or absf(tree.z)>51.:
			continue
		var center := Vector2(tree.x,tree.z)
		_cluster(center,2.1,18,3)
		_cluster(center+Vector2(1.64,.82),.84,8,0)
	# Thin windrows between the bigger drifts. Keep some quiet green space.
	for i in 210:
		var center := Vector2(_rng.randf_range(-50.,50.),_rng.randf_range(-50.,50.))
		_cluster(center,1.42,6,2)
	# Catch loose leaves on the grassy edges of the worn lane too.
	for edge: Vector2 in [Vector2(-2.,-.27),Vector2(1.94,-.26),Vector2(-.27,1.37),
			Vector2(.48,4.78),Vector2(-1.69,-3.24),Vector2(1.51,-4.86)]:
		_cluster(edge,.94,11,3)
	_soil.generate_mipmaps()
	land.soil.set_shader_parameter("soil_mask",ImageTexture.create_from_image(_soil))
	land.soil.set_shader_parameter("soil_span",SPAN)
	litter.build()


func soil_at(x: float, z: float) -> float:
	var u := clampi(floori(x*SCALE)+SIZE/2,0,SIZE-1)
	var v := clampi(floori(z*SCALE)+SIZE/2,0,SIZE-1)
	return _soil.get_pixel(u,v).r


func _patch(center: Vector2, size: float) -> void:
	# Overlap a handful of softer lobes. The material uses the existing
	# cardstock grain to feather the boundary, including on tilted ground.
	for i in 6:
		var offset := Vector2.from_angle(_rng.randf()*TAU)*_rng.randf_range(.31,.96)*size
		var origin := (center + (Vector2.ZERO if i==0 else offset))*SCALE+Vector2.ONE*(SIZE*.5)
		var radius := size*SCALE*(1. if i==0 else _rng.randf_range(.29,.66))
		var r := ceili(radius)
		for y in range(maxi(0,int(origin.y)-r),mini(SIZE,int(origin.y)+r+1)):
			for x in range(maxi(0,int(origin.x)-r),mini(SIZE,int(origin.x)+r+1)):
				var d := Vector2(x+.5,y+.5)-origin
				var value := 1.-(d.x*d.x+1.5*d.y*d.y)/(radius*radius)
				if value>0. and value>_soil.get_pixel(x,y).r:
					_soil.set_pixel(x,y,Color(value,0.,0.))


func _cluster(center: Vector2, radius: float, leaves: int, stones: int) -> void:
	for i in leaves+stones:
		var leaf := i<leaves
		var offset := Vector2.from_angle(_rng.randf()*TAU)*sqrt(_rng.randf())*radius
		var p := center + offset*Vector2(1.1,.82)
		var y: float = _land.floor_at(p.x,p.y)
		if y<_land.LEVEL+.035 or p.distance_squared_to(Vector2(.84,-1.42))<.15:
			continue
		var kind := _rng.randi_range(0,1) if leaf else 2
		var palette := LEAF if leaf else ROCK
		var tint: Color = palette[_rng.randi_range(0,palette.size()-1)]
		var size := _rng.randf_range(.19,.38) if leaf else _rng.randf_range(.079,.275)
		litter.add_piece(kind,Vector3(p.x,y,p.y),size,_rng.randf()*TAU,tint.srgb_to_linear())
