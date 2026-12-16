extends Node3D
## First Flame world: scenery, collision, markers and visual reactions.
##
## The host owns the camera, player, environment, sunlight, input and story.
## It drives this scene with two calls, safe to repeat in any order after ready:
##   set_lantern_mask(mask)  bits 1, 2, 4 = Hearth, Pear, Plum
##   set_dawn(amount)        0 respects the mask, 1 lights every lamp and window
## See HANDOFF.md for the full interface.

const HEARTH := 1
const PEAR := 2
const PLUM := 4
const LANTERNS: Array[String] = ["Hearth", "Pear", "Plum"]
const LANTERN_TINT: Array[Color] = [Color(1.0, .72, .36), Color(.86, 1.0, .46), Color(.74, .58, 1.0)]
const LANTERN_ORDER: Array[float] = [.746, .593, .542]
const HOME_ORDER := .94
const RAMP := .06
const REFLECTION := .03
const Paper := preload("res://isle_world/materials/paper.tres")
const LampSkin := preload("res://isle_world/materials/lamp.tres")
const WindowGlass := preload("res://isle_world/materials/window.tres")
const Halo := preload("res://isle_world/materials/halo.tres")
const Ember := preload("res://isle_world/materials/ember.tres")
const GUIDE_HEARTH: Array[Vector3] = [Vector3(2, 1.2, -10.6), Vector3(1.4, .8, -16), Vector3(.2, .9, -23), Vector3(0, 1.1, -31)]
const GUIDE_PEAR: Array[Vector3] = [Vector3(-4, 1.1, -46.8), Vector3(-3.4, .8, -60), Vector3(-1, .9, -70), Vector3(0, 1.2, -77.5)]
const GUIDE_PLUM: Array[Vector3] = [Vector3(4, 1.1, -58.8), Vector3(3, .8, -66), Vector3(1, .9, -72), Vector3(0, 1.2, -77.5)]
const MOTES := 14
const WAVE := 120

@export var pane_xforms: Array[Transform3D] = []
@export var pane_order := PackedFloat32Array()
@export var pane_kind := PackedInt32Array()
@export var pane_tint := PackedColorArray()
@export var pane_group := PackedInt32Array()
@export var lamp_points := PackedVector3Array()
@export var lamp_size := PackedFloat32Array()
@export var lamp_order := PackedFloat32Array()
@export var lamp_tint := PackedColorArray()
@export var lamp_group := PackedInt32Array()

var _mask := 0
var _dawn := 0.0
var _gust := 0.0
var _clock := 0.0
var _built := false
var _dirty := true
var _target := PackedFloat32Array()
var _level := PackedFloat32Array()
var _lantern_level := PackedFloat32Array([0, 0, 0])
var _gate := 0.0
var _guide := PackedFloat32Array([0, 0])
var _panes := MultiMesh.new()
var _hearts := MultiMesh.new()
var _halos := MultiMesh.new()
var _motes := MultiMesh.new()
var _wave := MultiMesh.new()
var _mote_node: MultiMeshInstance3D
var _wave_node: MultiMeshInstance3D
var _wave_light: OmniLight3D
var _skins: Array[ShaderMaterial] = []
var _glint: ShaderMaterial
var _lights: Array[OmniLight3D] = []
var _hangers: Array[Node3D] = []
var _boughs: Array[Node3D] = []
var _fruit: Array[Node3D] = []
var _fruit_bough := PackedInt32Array()
var _veil: Array[Node3D] = []
var _veil_x := PackedFloat32Array()
var _vane: Node3D


func set_lantern_mask(mask: int) -> void:
	_mask = mask & 7
	_retarget()


func set_dawn(amount: float) -> void:
	_dawn = clampf(amount, 0.0, 1.0)
	_retarget()


func get_lantern_mask() -> int:
	return _mask


func get_dawn() -> float:
	return _dawn


## Brightness the lantern is heading for: 0 dark, 1 lit. bit is 1, 2 or 4.
func lantern_level(bit: int) -> float:
	var index := 0 if bit == HEARTH else (1 if bit == PEAR else 2)
	return maxf(float(_mask & bit != 0), _lit(LANTERN_ORDER[index]))


## Brightness Red Scarf's round window is heading for. It is the last to wake.
func home_window_level() -> float:
	return _lit(HOME_ORDER)


## Where Red Scarf's round window is, in world space, for framing the reveal.
func home_window_position() -> Vector3:
	for i in pane_group.size():
		if pane_group[i] == 9 and pane_kind[i] == 1:
			return global_transform * pane_xforms[i].origin
	return global_position


## Target brightness of every window pane, then every lamp, in scene order.
func light_levels() -> PackedFloat32Array:
	return _target.duplicate()


## How far the veil at the bridge is drawn back: 0 closed, 1 open.
func bridge_invitation() -> float:
	return maxf(float(_mask & (PEAR | PLUM) == (PEAR | PLUM)), _lit(.44))


## Optional: a burst of wind through grass, bunting and hanging strips, 0 to 1.
func set_gust(amount: float) -> void:
	_gust = clampf(amount, 0.0, 1.5)


## Optional: skip the easing and show the current mask and dawn at once.
func settle() -> void:
	if not _built:
		return
	for i in _level.size():
		_level[i] = _target[i]
	for i in 3:
		_lantern_level[i] = lantern_level(1 << i)
	_gate = bridge_invitation()
	_guide[0] = _guide_target(0)
	_guide[1] = _guide_target(1)
	_show()
	_pose_veil()


func _lit(order: float) -> float:
	return smoothstep(order, order + RAMP, _dawn)


func _guide_target(which: int) -> float:
	var hearth := _mask & HEARTH != 0
	var both := _mask & (PEAR | PLUM) == (PEAR | PLUM)
	var fade := 1.0 - smoothstep(0.0, .08, _dawn)
	if which == 0:
		return float(hearth and not both) * fade
	return float(both) * fade


func _retarget() -> void:
	if not _built:
		return
	var hearth := float(_mask & HEARTH != 0)
	var both := float(_mask & (PEAR | PLUM) == (PEAR | PLUM))
	var panes := pane_order.size()
	for i in panes:
		var level := _lit(pane_order[i])
		if pane_group[i] == 1:
			# Windows facing the Hearth catch its reflection. They are not alight.
			level = maxf(level, REFLECTION * hearth)
		_target[i] = level
	for i in lamp_order.size():
		var level := _lit(lamp_order[i])
		if lamp_group[i] == 1:
			level = maxf(level, hearth)
		elif lamp_group[i] == 2:
			level = maxf(level, both)
		_target[panes + i] = level
	_dirty = true


func _ready() -> void:
	_build()
	_built = true
	_retarget()
	settle()


func _build() -> void:
	var panes := pane_order.size()
	var lamps := lamp_order.size()
	_target.resize(panes + lamps)
	_level.resize(panes + lamps)
	var quad := QuadMesh.new()
	quad.size = Vector2.ONE
	_panes = _swarm("Panes", quad, WindowGlass, panes, true)
	var cube := BoxMesh.new()
	_hearts = _swarm("LampHearts", cube, WindowGlass, lamps, true)
	_halos = _swarm("Halos", quad, Halo, panes + lamps + 3, true)
	for i in panes:
		var at := pane_xforms[i]
		_panes.set_instance_transform(i, at)
		_panes.set_instance_custom_data(i, Color(pane_kind[i], fposmod(i * .618, 1.0), 0, 0))
		var wash := at
		var widen := 5.2 if pane_kind[i] == 1 else 3.0
		wash.basis = Basis(at.basis.x * widen, at.basis.y * widen, at.basis.z)
		wash.origin += at.basis.z.normalized() * .09
		_halos.set_instance_transform(i, wash)
		_halos.set_instance_custom_data(i, Color(0, 0, 0, 0))
	for i in lamps:
		var size := lamp_size[i]
		_hearts.set_instance_transform(i, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * size), lamp_points[i]))
		_hearts.set_instance_custom_data(i, Color(3, fposmod(i * .382, 1.0), 0, 0))
		_halos.set_instance_transform(panes + i, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * size * 9.0), lamp_points[i]))
		_halos.set_instance_custom_data(panes + i, Color(1, 0, 0, 0))
	var markers := get_node("Markers")
	for i in 3:
		var title := LANTERNS[i]
		var spot: Vector3 = (markers.get_node(title) as Node3D).position
		_halos.set_instance_transform(panes + lamps + i, Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * 5.2), spot))
		_halos.set_instance_custom_data(panes + lamps + i, Color(1, 0, 0, 0))
		var skin := LampSkin.duplicate() as ShaderMaterial
		skin.set_shader_parameter("tint", LANTERN_TINT[i])
		_skins.append(skin)
		var glow := find_child("Glow" + title, true, false) as MeshInstance3D
		if glow:
			glow.material_override = skin
		_hangers.append(find_child("Lantern" + title, true, false) as Node3D)
		_lights.append(get_node_or_null("Glow/Light" + title) as OmniLight3D)
	_glint = LampSkin.duplicate() as ShaderMaterial
	_glint.set_shader_parameter("tint", Color(1.0, .78, .42))
	_glint.set_shader_parameter("energy", 2.2)
	var pond := find_child("PondGlint", true, false) as MeshInstance3D
	if pond:
		pond.material_override = _glint
	# Parts that move: boughs with fruit that lags behind, the vane and the veil.
	var orchard := get_node_or_null("Scenery/Orchard")
	if orchard:
		for part in orchard.find_children("Bough*", "Node3D", true, false):
			_boughs.append(part)
		for part in orchard.find_children("Fruit*", "Node3D", true, false):
			_fruit.append(part)
			_fruit_bough.append(_boughs.find(part.get_parent()))
	var crossing := get_node_or_null("Scenery/Crossing")
	if crossing:
		for part in crossing.find_children("Veil*", "Node3D", true, false):
			_veil.append(part)
			_veil_x.append((part as Node3D).position.x)
	_vane = find_child("Vane", true, false) as Node3D
	# Guide motes and the ember wave that carries the dawn downhill.
	_motes = _swarm("GuideMotes", _fleck(.17, .075), Ember, MOTES * 3, false)
	_mote_node = get_node("GuideMotes")
	_mote_node.hide()
	_wave = _swarm("DawnWave", _fleck(.36, .17), Ember, WAVE, false)
	_wave_node = get_node("DawnWave")
	_wave_node.hide()
	_wave_light = OmniLight3D.new()
	_wave_light.name = "DawnWaveLight"
	_wave_light.light_color = Color(1.0, .62, .26)
	_wave_light.omni_range = 19.0
	_wave_light.light_energy = 0.0
	_wave_light.hide()
	add_child(_wave_light)


## A creased paper ember: two triangles folded along the long axis.
func _fleck(length: float, width: float) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var nose := Vector3(0, 0, -length * .5)
	var tail := Vector3(0, 0, length * .5)
	for side: float in [-1.0, 1.0]:
		var wing := Vector3(side * width * .5, width * .22, length * .08)
		tool.set_normal(Vector3(-side * .35, 1, 0).normalized())
		tool.add_vertex(nose)
		tool.add_vertex(wing if side > 0 else tail)
		tool.add_vertex(tail if side > 0 else wing)
	return tool.commit()


func _swarm(title: String, mesh: Mesh, material: Material, count: int, custom: bool) -> MultiMesh:
	var swarm := MultiMesh.new()
	swarm.transform_format = MultiMesh.TRANSFORM_3D
	swarm.use_colors = true
	swarm.use_custom_data = custom
	swarm.mesh = mesh
	swarm.instance_count = count
	for i in count:
		swarm.set_instance_transform(i, Transform3D(Basis.IDENTITY.scaled(Vector3.ZERO), Vector3.ZERO))
		swarm.set_instance_color(i, Color(0, 0, 0, 0))
	var node := MultiMeshInstance3D.new()
	node.name = title
	node.multimesh = swarm
	node.material_override = material
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.custom_aabb = AABB(Vector3(-90, -50, -200), Vector3(180, 110, 230))
	add_child(node)
	return swarm


func _process(delta: float) -> void:
	delta = minf(delta, .1)
	_clock += delta
	if _dirty:
		_ease(delta)
	_wind()
	_drift()


func _ease(delta: float) -> void:
	var blend := 1.0 - exp(-delta * 6.5)
	var busy := false
	for i in _level.size():
		var gap := _target[i] - _level[i]
		if absf(gap) > .003:
			_level[i] += gap * blend
			busy = true
		else:
			_level[i] = _target[i]
	for i in 3:
		var goal := lantern_level(1 << i)
		var gap := goal - _lantern_level[i]
		if absf(gap) > .003:
			_lantern_level[i] += gap * (1.0 - exp(-delta * 9.0))
			busy = true
		else:
			_lantern_level[i] = goal
	var open := bridge_invitation()
	if absf(open - _gate) > .002:
		_gate = move_toward(_gate, open, delta * .8)
		busy = true
	else:
		_gate = open
	for i in 2:
		var goal := _guide_target(i)
		if absf(goal - _guide[i]) > .002:
			_guide[i] = move_toward(_guide[i], goal, delta * 1.2)
			busy = true
		else:
			_guide[i] = goal
	_show()
	_pose_veil()
	_dirty = busy


func _show() -> void:
	var panes := pane_order.size()
	for i in panes:
		var tint := pane_tint[i]
		var level := _level[i]
		_panes.set_instance_color(i, Color(tint.r, tint.g, tint.b, level))
		_halos.set_instance_color(i, Color(tint.r, tint.g, tint.b, level * (1.5 if pane_kind[i] == 1 else .8)))
	for i in lamp_order.size():
		var tint := lamp_tint[i]
		var level := _level[panes + i]
		_hearts.set_instance_color(i, Color(tint.r, tint.g, tint.b, level))
		_halos.set_instance_color(panes + i, Color(tint.r, tint.g, tint.b, level * .55))
	for i in 3:
		var level := _lantern_level[i]
		var tint := LANTERN_TINT[i]
		_skins[i].set_shader_parameter("level", level)
		_halos.set_instance_color(panes + lamp_order.size() + i, Color(tint.r, tint.g, tint.b, level * .5))
		var light := _lights[i]
		if light:
			light.visible = level > .01
			light.light_energy = 3.2 * level
	_glint.set_shader_parameter("level", _lantern_level[0])


func _pose_veil() -> void:
	for i in _veil.size():
		var strip := _veil[i]
		var x := _veil_x[i]
		var side := -1.0 if x < 0 else 1.0
		var open := smoothstep(0.0, 1.0, clampf(_gate * 1.5 - .5 * absf(x) / 5.0, 0.0, 1.0))
		strip.position.x = x + side * open * (5.25 - absf(x)) * .82
		strip.rotation.z = side * open * .5
		strip.scale.y = 1.0 - .42 * open


func _wind() -> void:
	Paper.set_shader_parameter("gust", _gust)
	var push := _gust * .35
	for i in _boughs.size():
		var bough := _boughs[i]
		bough.rotation.z = _sway(_clock, i) + push
		bough.rotation.x = .6 * _sway(_clock * .83 + 2.0, i + 5)
	# Folded fruit follows a moment later and swings wider than its branch.
	for i in _fruit.size():
		var owner_index := _fruit_bough[i]
		var late := _clock - .42 - .05 * (i % 3)
		_fruit[i].rotation.z = -2.6 * (_sway(late, owner_index) + push) + .05 * sin(_clock * 2.3 + i)
		_fruit[i].rotation.x = -1.8 * _sway(late * .83 + 2.0, owner_index + 5)
	if _vane:
		_vane.rotation.y = .7 * sin(_clock * .31) + .22 * sin(_clock * 1.27 + 1.0) + _gust * 2.4
	for i in _hangers.size():
		var hanger := _hangers[i]
		if hanger:
			hanger.rotation.z = .011 * sin(_clock * 1.1 + i * 2.0) + .03 * _gust
			hanger.rotation.x = .008 * sin(_clock * .87 + i)


func _sway(time: float, seed: int) -> float:
	return .034 * sin(time * .9 + seed * 1.7) + .016 * sin(time * 2.1 + seed * .6)


func _along(path: Array[Vector3], u: float) -> Vector3:
	var scaled := clampf(u, 0.0, .9999) * (path.size() - 1)
	var index := int(scaled)
	return path[index].lerp(path[index + 1], scaled - index)


func _drift() -> void:
	var showing := _guide[0] > .01 or _guide[1] > .01
	_mote_node.visible = showing
	if showing:
		for i in MOTES * 3:
			var lane := i / MOTES
			var path := GUIDE_HEARTH if lane == 0 else (GUIDE_PEAR if lane == 1 else GUIDE_PLUM)
			var strength := _guide[0] if lane == 0 else _guide[1]
			var u := fposmod(_clock * .13 + float(i % MOTES) / MOTES, 1.0)
			var at := _along(path, u) + Vector3(.25 * sin(_clock * 2.0 + i), .18 * sin(_clock * 3.1 + i * 1.3), .2 * cos(_clock * 1.7 + i))
			var size := sin(PI * u) * strength
			_motes.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(_clock * 2.0 + i, i, _clock + i)).scaled(Vector3.ONE * size), at))
			_motes.set_instance_color(i, Color(.62, .27 + .1 * sin(i), .07, strength))
	var crest := smoothstep(0.0, .05, _dawn) * (1.0 - smoothstep(.87, .97, _dawn))
	_wave_node.visible = crest > .01
	_wave_light.visible = crest > .01
	if crest > .01:
		var front := lerpf(-176.0, 12.0, clampf((_dawn - .04) / .8, 0.0, 1.0))
		for i in WAVE:
			var behind := float(i % 12) * .85 + 1.2 * sin(i * 1.9)
			var z := front - behind
			var reach := (9.5 if z > -70.0 else 6.0) + 3.0
			var x := (fposmod(i * .618034, 1.0) * 2.0 - 1.0) * reach + .7 * sin(_clock * 2.7 + i)
			var lift := .28 + 1.9 * absf(sin(i * 2.1 + _clock * 3.6)) * (1.0 - behind / 12.0)
			var at := Vector3(x, _floor(z) + lift, z)
			var size := crest * (1.25 - behind / 14.0)
			_wave.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(_clock * 5.0 + i, i * .7, _clock * 3.0)).scaled(Vector3.ONE * size), at))
			_wave.set_instance_color(i, Color(1.0, .42 + .3 * fposmod(i * .37, 1.0), .13, crest))
		_wave_light.position = Vector3(0, _floor(front) + 2.2, front - 2.0)
		_wave_light.light_energy = 5.0 * crest


func _floor(z: float) -> float:
	if z >= -120.0:
		return 0.0
	return (-z - 120.0) / 5.0 if z >= -180.0 else 12.0
