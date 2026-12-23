extends MeshInstance3D
## Each row is a sampled world-space pose of the Quill. Taper the wake
## towards its tip as the stroke ages, with a thin bright cutting edge.
const LIFE := .165
const BAND := [.07,.57,.87,.94,.973,1.01]
const INK := [Color(.02,.36,.62,0.),Color(.03,.95,1.,.24),Color(.02,1.,.97,.54),
		Color(.48,1.,1.,.78),Color(.97,1.,1.,.98),Color(.55,.99,1.,0.)]
var _blade := ImmediateMesh.new()
var _points: Array[Vector3] = []
var _times: Array[float] = []
var _clock := 0.


func _ready() -> void:
	mesh = _blade
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.vertex_color_use_as_albedo = true
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	mat.albedo_color = Color(2.1,2.1,2.1)
	material_override = mat


func reset() -> void:
	_times.clear()
	_points.clear()
	_blade.clear_surfaces()


func sample_blade(hilt: Vector3, tip: Vector3) -> void:
	_times.append(_clock)
	_points.append(hilt)
	_points.append(tip)


func draw_wake(dt: float) -> void:
	if _times.is_empty():
		return
	_clock += dt
	while not _times.is_empty() and _clock-_times[0]>LIFE:
		_times.pop_front()
		_points.pop_front()
		_points.pop_front()
	_blade.clear_surfaces()
	if _times.size()<2:
		return
	for k in BAND.size()-1:
		_blade.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
		for i in _times.size():
			var age := (_clock-_times[i])/LIFE
			var alpha := 1.-smoothstep(.12,1.,age)
			for j in [k,k+1]:
				var c: Color = INK[j]
				_blade.surface_set_color(Color(c,c.a*alpha))
				_blade.surface_add_vertex(_points[2*i].lerp(_points[2*i+1],lerpf(BAND[j],.97,age*age)))
		_blade.surface_end()
