extends Node3D

# Cells own their upper face and the exposed part of each cliff. Reuse the
# same height field for footsteps, vegetation, rain impacts and the trail.
const WIDTH := 36
const NORTH := -45
const SOUTH := 26
const DIRECTIONS := [Vector2i.LEFT, Vector2i.RIGHT, Vector2i.UP, Vector2i.DOWN]
var _field := PackedFloat32Array()
var _faces := SurfaceTool.new()
var soil := ShaderMaterial.new()

func path(z: float) -> float:
	return 1.42 * sin(z*.31 + 1.) - .56 * cos(z*.52)

func _height(x: float, z: float) -> float:
	var side := x - path(z)
	var d := absf(side)
	var edge := 2.22 + .74*sin(z*.87+signf(side)*1.8) + .28*sin(x*2.5+z*.42)
	var mound := maxf(0.,d-edge)*(.47+.21*cos(z*.38+x*.45)) + .30*sin(z*.56-x*.59)
	# A sheltered amphitheatre with a stepped outcrop at the end of the path.
	var ridge := minf((-z - 16.4 - x*.21)*1.05, 8.9 - absf(x+1.5)*.67)
	var hill := maxf(0., ridge + .5*sin(x*1.65+z*.81))
	var outer := maxf(0., maxf(d-8.,z-15.)) * .32
	return floorf(clampf(maxf(hill,mound+outer)+.32,0.,14.))

func ground(x: float, z: float) -> float:
	var i := clampi(floori(x), -WIDTH, WIDTH-1)
	var j := clampi(floori(z), NORTH, SOUTH-1)
	return _field[(j-NORTH)*2*WIDTH + i+WIDTH]

func _ready() -> void:
	for z in range(NORTH, SOUTH):
		for x in range(-WIDTH, WIDTH):
			_field.append(_height(x+.5,z+.5))
	soil.shader = preload("res://storm/wet_ground.gdshader")
	_faces.begin(Mesh.PRIMITIVE_TRIANGLES)
	for z in range(NORTH, SOUTH):
		for x in range(-WIDTH, WIDTH):
			var y := ground(x,z)
			var at := Vector3(x+.5,y,z+.5)
			_quad(at, Vector3.RIGHT, Vector3.BACK, Vector3.UP)
			for d: Vector2i in DIRECTIONS:
				var dy := y-ground(x+d.x,z+d.y)
				if dy > .01:
					var n := Vector3(d.x,0,d.y)
					_quad(at+.5*(n-Vector3.UP*dy),n.cross(Vector3.UP),Vector3.UP*dy,n)
	_faces.index()
	var terrain := MeshInstance3D.new()
	terrain.mesh = _faces.commit()
	terrain.material_override = soil
	add_child(terrain)
	terrain.create_trimesh_collision()
	_faces.clear()

func _quad(at: Vector3, across: Vector3, along: Vector3, n: Vector3) -> void:
	var a := at-(across+along)*.5
	var b := a+across
	var c := b+along
	var d := a+along
	_faces.set_normal(n)
	for point in [a,b,c,a,c,d]:
		_faces.add_vertex(point)
