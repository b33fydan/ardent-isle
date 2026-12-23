extends MeshInstance3D
## Rebuild the brass dial only when the user changes surface. The rig reads
## the same continuous height as the vertices, including between frame steps.
const SURFACES := ["Flat","Uphill 18°","Downhill 18°","Sidehill 15°","Uneven"]
const RINGS := 48
const SEGMENTS := 144
const RADIUS := 1.74
var surface := 1

func _ready() -> void:
	var dial := ShaderMaterial.new()
	dial.shader = preload("res://studio/walk/dial.gdshader")
	material_override = dial
	set_surface(surface)

func floor_at(x: float, z: float) -> float:
	match surface:
		1: return z * tan(deg_to_rad(18.))
		2: return -z * tan(deg_to_rad(18.))
		3: return x * tan(deg_to_rad(15.))
		4:
			return .087*sin(5.2*x+1.2*z) + .057*sin(5.6*z-2.*x) + .025*(cos(4.*x-3.*z)-1.)
	return 0.

func set_surface(index: int) -> void:
	surface = index
	var top := SurfaceTool.new()
	top.begin(Mesh.PRIMITIVE_TRIANGLES)
	top.set_uv(Vector2.ZERO)
	top.add_vertex(Vector3.ZERO)
	for ring in range(1,RINGS+1):
		_ring(top,ring*RADIUS/RINGS,0.)
		var first := 1+(ring-1)*SEGMENTS
		if ring==1:
			for i in SEGMENTS:
				top.add_index(0)
				top.add_index(first+i)
				top.add_index(first+(i+1)%SEGMENTS)
		else:
			_join(top,first-SEGMENTS)
	# Separate vertices keep the outer bevel crisp.
	_ring(top,RADIUS,0.)
	_ring(top,RADIUS,.145)
	_join(top,1+RINGS*SEGMENTS)
	top.generate_normals()
	mesh = top.commit()

func _ring(top: SurfaceTool, radius: float, depth: float) -> void:
	top.set_uv(Vector2(0.,depth))
	for i in SEGMENTS:
		var at := Vector2.from_angle(i*TAU/SEGMENTS)*radius
		top.add_vertex(Vector3(at.x,floor_at(at.x,at.y)-depth,at.y))

func _join(top: SurfaceTool, first: int) -> void:
	for i in SEGMENTS:
		var a := first+i
		var b := first+(i+1)%SEGMENTS
		top.add_index(a)
		top.add_index(a+SEGMENTS)
		top.add_index(b)
		top.add_index(b)
		top.add_index(a+SEGMENTS)
		top.add_index(b+SEGMENTS)
