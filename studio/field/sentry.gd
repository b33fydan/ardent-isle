extends StaticBody3D
## Only the straw assembly moves. The foot and collider stay planted.
const Sparks := preload("res://sparks.gd")
const HIT := preload("res://isle_world/audio/bale_hit.wav")
var model := preload("res://isle_world/art/straw_sentry.glb").instantiate()
var bale: Node3D
var mask: Node3D
var flash := OmniLight3D.new()
var sound := AudioStreamPlayer.new()
var hits := 0
var last_hit := 0
var _base := Vector3.ZERO
var _spring := Vector3.ZERO
var _lift := 0.
var _speed := 0.
var _chips: Array[MeshInstance3D] = []
var _velocities: Array[Vector3] = []
var _age := 1.
var _rng := RandomNumberGenerator.new()
var _parts: Array[Node] = []
var fade := 0.
var _burst := MeshInstance3D.new()


func _ready() -> void:
	collision_layer = 8
	var block := CollisionShape3D.new()
	var trunk := CylinderShape3D.new()
	trunk.radius = .43
	trunk.height = 1.95
	block.shape = trunk
	block.position.y = trunk.height*.5
	add_child(block)
	add_child(model)
	_parts = model.find_children("*","GeometryInstance3D",true,false)
	bale = model.get_node("Root/Bale")
	mask = bale.get_node("Mask")
	_base = bale.position
	flash.omni_range = 2.8
	flash.light_energy = 0.
	flash.light_color = Color("#ffbf5c")
	add_child(flash)
	sound.stream = HIT
	sound.volume_db = -4.
	add_child(sound)
	_rng.seed = 831
	_make_burst()
	for i in 28:
		var chip := Sparks.chip(Color("#fff5be") if i%3 else Color("#ff7822"),3.9)
		chip.visible = false
		add_child(chip)
		_chips.append(chip)
		_velocities.append(Vector3.ZERO)


func _make_burst() -> void:
	var star := ImmediateMesh.new()
	star.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 12:
		var d := Vector3.RIGHT.rotated(Vector3.BACK,(i+.13)*TAU/12.)
		var edge := d.cross(Vector3.BACK)*.043
		var tip := d*(.39 if i%2 else (.93 if i%3 else .69))
		star.surface_add_vertex(d*.075-edge)
		star.surface_add_vertex(tip)
		star.surface_add_vertex(d*.075+edge)
	star.surface_end()
	_burst.mesh = star
	_burst.material_override = Sparks.glow(Color("#ffcc55"),4.)
	_burst.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_burst.visible = false
	add_child(_burst)


func clear_view(eye: Vector3, chest: Vector3) -> void:
	var center := global_position+Vector3.UP
	var near := Geometry3D.get_closest_point_to_segment(center,eye,chest)
	var distance := center.distance_to(near)
	var between := (center-chest).dot((eye-chest).normalized())>.16
	fade = maxf(1.-smoothstep(1.8,3.65,eye.distance_to(center)),
			.92*(1.-smoothstep(.42,1.09,distance)) if between else 0.)
	for part in _parts:
		part.transparency = fade


func reset() -> void:
	hits = 0
	last_hit = 0
	_spring = Vector3.ZERO
	_speed = 0.
	_lift = 0.
	_age = 1.
	bale.position = _base
	bale.rotation = Vector3.ZERO
	mask.rotation = Vector3.ZERO
	flash.light_energy = 0.
	_burst.visible = false
	sound.stop()
	for chip in _chips:
		chip.visible = false


func strike(stage: int, contact: Vector3, travel: Vector3) -> void:
	last_hit = stage
	hits += 1
	_age = 0.
	var heavy := stage == 3
	_spring = Vector3(travel.z, .52 if stage == 1 else -.56, -travel.x)*(10. if heavy else 7.)
	_speed = 5.45 if heavy else 1.2
	sound.pitch_scale = [1.,1.09,.94,.73][stage]
	sound.play()
	flash.global_position = contact
	flash.light_energy = 5. if heavy else 2.9
	var camera := get_viewport().get_camera_3d()
	_burst.visible = true
	_burst.global_position = contact+camera.global_basis.z*.12
	_burst.global_basis = camera.global_basis*Basis(Vector3.BACK,.65*stage)
	_burst.scale = Vector3.ONE*.53
	for i in _chips.size():
		var chip := _chips[i]
		chip.visible = heavy or i<19
		chip.global_position = contact+Vector3.BACK*.14
		var v := Vector3(_rng.randf_range(-1.,1.),_rng.randf_range(-.6,1.),_rng.randf_range(-1.,1.)).normalized()
		v = (v + .33*travel + Vector3.UP*(.98 if heavy else .45))*_rng.randf_range(3.8,8.9)
		_velocities[i] = v
		chip.basis = Basis.looking_at(v,Vector3.UP)
		chip.scale = Vector3(.05,.038,.19+.082*(i%4))


func _process(dt: float) -> void:
	dt = minf(dt,.05)
	# Damped return and a short vertical hop on the sliding post.
	_spring -= bale.rotation*135.*dt
	bale.rotation += _spring*dt
	_spring *= exp(-8.*dt)
	mask.rotation = -.52*bale.rotation
	if _speed>0. or _lift>0.:
		_speed -= dt*23.
		_lift = maxf(0.,_lift+_speed*dt)
		bale.position = _base+Vector3.UP*_lift
	if _age>.5:
		return
	_age += dt
	if _burst.visible:
		_burst.visible = _age<.135
		var extent := (.53+.53*smoothstep(0.,.05,_age))*(1.-smoothstep(.05,.14,_age))
		_burst.scale = Vector3.ONE*maxf(.01,extent)*(1.26 if last_hit==3 else .89)
	flash.light_energy = move_toward(flash.light_energy,0.,dt*43.)
	for i in _chips.size():
		var chip := _chips[i]
		if not chip.visible:
			continue
		var t := 1.-_age/(.22+.048*(i%6))
		if t<=0.:
			chip.visible = false
			continue
		_velocities[i].y -= 19.*dt
		chip.position += _velocities[i]*dt
		chip.scale = Vector3(.05,.038,.19+.082*(i%4))*t
