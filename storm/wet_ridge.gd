extends RefCounted

# Keep the GLB's original materials and the separate contact-shadow overlay.
# The ridge includes loose paper and tuft geometry on the same surface.
const Flight := preload("res://flight.gd")
const Air := preload("res://downdraft.gd")
const FILM := preload("res://storm/wet_ridge.gdshader")
var _surfaces: Array[Dictionary] = []
var enabled := false

func setup(ridge: Node3D) -> void:
	set_wet(false)
	_surfaces.clear()
	for stone: MeshInstance3D in ridge.find_children("*", "MeshInstance3D", true, false):
		for index in stone.mesh.get_surface_count():
			var base := stone.get_active_material(index) as BaseMaterial3D
			if not base or not base.albedo_texture or not base.normal_texture:
				continue
			var film := ShaderMaterial.new()
			film.shader = FILM
			film.set_shader_parameter("paper",base.albedo_texture)
			film.set_shader_parameter("fibre",base.normal_texture)
			film.set_shader_parameter("relief",base.normal_scale)
			_surfaces.append({"stone":stone, "index":index, "film":film,
				"dry":stone.get_surface_override_material(index)})

func set_wet(value: bool) -> void:
	if value == enabled:
		return
	enabled = value
	for surface in _surfaces:
		surface.stone.set_surface_override_material(surface.index,surface.film if value else surface.dry)

# Keep the wave anchored where the downdraft first hit the ridge, even if the
# player jumps or slides away. Air.age already starts at impact.
func follow(air: Air, flight: Flight) -> void:
	if not enabled:
		return
	var phase := clampf(air.age / 1.03, 0., 1.)
	var strength := air.weight
	var center := air.source
	var lane := Vector3(flight.lane.x,Flight.WIDTH,smoothstep(0.,.48,flight.notice))
	var radius := .46 + (1.1 + 3.15*strength) * phase * (2.-phase)
	var kick := strength * smoothstep(0.,.04,phase) * (1.-smoothstep(.21,.93,phase))
	for surface in _surfaces:
		surface.film.set_shader_parameter("lane",lane)
		surface.film.set_shader_parameter("wave",Vector4(center.x,center.z,radius,kick))
