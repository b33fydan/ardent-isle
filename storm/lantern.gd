extends Node3D
## A folded bronze lamp. The origin is the light centre, including when carried.

const BRONZE := 0.0
const GOLD := 1.0
const WOOD := 2.0
const PAPER := 3.0
const X := Vector3.RIGHT
const Y := Vector3.UP
const Z := Vector3.BACK
const SIDES := [X, Z, -X, -Z]

var _material := ShaderMaterial.new()
var _faces := SurfaceTool.new()
var emission_energy := 4.0:
	set(value):
		emission_energy = value
		_material.set_shader_parameter("emission_energy", value)

func setup(post_height: float) -> void:
	_material.shader = preload("res://storm/lantern.gdshader")
	_material.set_shader_parameter("emission_energy", emission_energy)
	_faces.begin(Mesh.PRIMITIVE_TRIANGLES)
	_faces.set_material(_material)
	if post_height > .275:
		_band(-post_height, .085, -.275, .067, WOOD)
		if post_height > .42:
			_band(-.413, .078, -.401, .078, GOLD)
			_band(-.401, .078, -.34, .082, BRONZE)
			_band(-.34, .082, -.275, .139, WOOD)
	# Stepped foot, brass sill and four translucent-looking paper panes.
	_band(-.275, .131, -.24, .185, BRONZE)
	_band(-.24, .185, -.231, .185, GOLD)
	_band(-.231, .185, -.185, .164, BRONZE)
	_band(-.185, .164, -.175, .161, GOLD)
	_band(-.175, .141, .133, .159, PAPER)
	for n: Vector3 in SIDES:
		var right := Y.cross(n)
		var corner := n + right
		_beam(corner*.144 - Y*.181, corner*.162 + Y*.137, .018, Z, BRONZE)
		_beam(corner*.144 - Y*.181, corner*.146 - Y*.15, .022, Z, GOLD)
		_beam(corner*.16 + Y*.106, corner*.162 + Y*.137, .022, Z, GOLD)
		# Shadow of a small stepped paper cutout on each pane.
		for side: float in [-1, 1]:
			var step := side * right
			for j in 3:
				var p := n*.16 + step*(.13 - j*.017) + Y*.132
				_quad(p, p-step*.018, p-step*.018-Y*(.055-j*.018), p-Y*(.055-j*.018), n, BRONZE)
			var foot := n*.147 - Y*.173
			var peak := n*.152 - Y*.107
			_beam(foot + step*.066, peak, .006, n, BRONZE)
			_beam(foot + step*.035, peak-Y*.031, .005, n, GOLD)
	# Two successive pitches give each side a folded pagoda silhouette.
	_band(.133, .183, .161, .187, BRONZE)
	_band(.161, .187, .167, .215, GOLD)
	_band(.167, .215, .183, .215, BRONZE)
	_band(.183, .215, .196, .149, BRONZE)
	_band(.196, .149, .244, .073, BRONZE)
	_band(.244, .073, .252, .072, GOLD)
	_band(.252, .072, .275, .05, BRONZE)
	for n: Vector3 in SIDES:
		var ridge := n + Y.cross(n)
		_beam(ridge*.21 + Y*.183, ridge*.149 + Y*.196, .005, Y, GOLD)
		_beam(ridge*.149 + Y*.196, ridge*.071 + Y*.245, .005, Y, GOLD)
	# Octagonal handle. Overlap the square joints at each bend.
	for j in 8:
		var a := (j+.5)*TAU/8.
		var b := a + TAU/8.
		var start := Y*.34 + (X*sin(a)+Y*cos(a))*.074
		var end := Y*.34 + (X*sin(b)+Y*cos(b))*.074
		var extension := (end-start).normalized()*.004
		_beam(start-extension, end+extension, .009, Z, GOLD)
	var lamp := MeshInstance3D.new()
	lamp.name = "Lantern"
	lamp.layers = 2
	lamp.mesh = _faces.commit()
	_faces.clear()
	lamp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(lamp)

# Ring radii are measured to flat faces. Every section shares one draw surface.
func _band(bottom: float, low: float, top: float, high: float, kind: float) -> void:
	for n: Vector3 in SIDES:
		var right := Y.cross(n)
		var a := n-right
		var b := n+right
		_quad(Y*bottom+a*low, Y*bottom+b*low, Y*top+b*high, Y*top+a*high, n, kind)
	if kind != PAPER:
		_cap(Y*bottom, X*low, Z*low, -Y, kind)
		_cap(Y*top, X*high, Z*high, Y, kind)

func _beam(a: Vector3, b: Vector3, radius: float, axis: Vector3, kind: float) -> void:
	var along := (b-a).normalized()
	var u := along.cross(axis).normalized()*radius
	var w := u.cross(along)
	_cap(a, u, w, -along, kind)
	_cap(b, u, w, along, kind)
	for k: float in [-1, 1]:
		_quad(a+k*u-w, a+k*u+w, b+k*u+w, b+k*u-w, k*u, kind)
		_quad(a+k*w-u, a+k*w+u, b+k*w+u, b+k*w-u, k*w, kind)

func _cap(p: Vector3, u: Vector3, w: Vector3, face: Vector3, kind: float) -> void:
	_quad(p-u-w, p+u-w, p+u+w, p-u+w, face, kind)

func _quad(a: Vector3, b: Vector3, c: Vector3, d: Vector3, face: Vector3, kind: float) -> void:
	var normal := (c-a).cross(b-a).normalized()
	if normal.dot(face) < 0.:
		var swap := d
		d = b
		b = swap
		normal = -normal
	_faces.set_normal(normal)
	_faces.set_uv(Vector2(kind, 0.))
	for p: Vector3 in [a, b, c, a, c, d]:
		_faces.add_vertex(p)
