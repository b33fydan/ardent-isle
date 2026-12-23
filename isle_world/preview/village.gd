extends Node3D
## The market belongs to the playable journey. Its errands never gate a lantern
## or a checkpoint. Removing Explore at the summit takes all its voices with it.
const Villager := preload("res://isle_world/preview/villager.gd")
const Keeper := preload("res://isle_world/art/keeper.glb")
const Courier := preload("res://isle_world/art/courier.glb")
const Grower := preload("res://isle_world/art/grower.glb")
const PearStand := preload("res://isle_world/art/pear_stand.glb")
const PlumStand := preload("res://isle_world/art/plum_stand.glb")
const Lights := preload("res://isle_world/art/festoon.glb")
const Moth := preload("res://isle_world/preview/orchard_moth.gd")
const GOLD := Color("#ff9941")
var folk: Array[Villager] = []
var moth := Moth.new()
var nearby: Villager
var speaker: Villager
var message := ""
var speaking := 0.
var _light_pools: Array[OmniLight3D] = []
var _warmth := 0.
var _clock := 0.
var _mask := 0
var _pools := MultiMesh.new()
var _flies := MultiMesh.new()


func _ready() -> void:
	_stall(PearStand, Vector3(-7.28,0,-13.25), 1.27, "Pip", [
		"Help yourself to a pear. Mind the sleepy ones.",
		"That little moth has been trying all night.",
		"I see you found the good pears."])
	_stall(PlumStand, Vector3(7.32,0,-23.53), -1.22, "Damson", [
		"Every time those wings pass, another plum falls.",
		"Light both fruit lanterns to open the crossing.",
		"Quiet now. You can hear the mountain breathing."])
	for p: Vector3 in [Vector3(-6.6,0,-4), Vector3(6.8,0,-7.3),
			Vector3(-7.36,0,-24.5), Vector3(7.36,0,-29.5)]:
		var string := Lights.instantiate() as Node3D
		string.position = p
		add_child(string)
		_pool(p + Vector3(-signf(p.x)*.55,2.6,0))
	_person(Keeper, "Wick", 1.02, .8, [
		"Flick your Quill at the Hearth. I'll tend the little lights.",
		"There it is. A bit of sunrise in a jar.",
		"Keep your wings dry up there."],
		[Vector3(-3.15,0,-4.8), Vector3(-1.8,0,-10.1), Vector3(-5.95,0,-6.48)])
	_person(Courier, "Tuck", .85, -1.38, [
		"One letter for the ridge. No return address.",
		"The wind's putting all my letters in the pear trees!",
		"Tell the phoenix the post is late."],
		[Vector3(5.3,0,-9.2), Vector3(-4.8,0,-16.), Vector3(4.6,0,-18.1)])
	_person(Grower, "Pollen", .66, -.8, [
		"That's the biggest shadow I've ever seen!",
		"I bet your feathers glow in the dark.",
		"Is the sky warm up there?"],
		[Vector3(4.18,0,-2.4), Vector3(5.3,0,-6.73)])
	_person(Courier, "Flit", .74, .34, [
		"Something's hiding in the left orchard.",
		"If you hold still, it comes close.",
		"Off you go! I'll watch the stalls."],
		[Vector3(-4.8,0,-27.6), Vector3(-2.78,0,-20.22), Vector3(3.95,0,-24.6)])
	_person(Keeper, "Lumen", .9, .1, [
		"I can smell rain on your wings.",
		"Look for an orange moth at the Pear lantern.",
		"Past the arch, stay light on your feet."],
		[Vector3(3.85,0,-32.6), Vector3(3.4,0,-25.6), Vector3(-4.43,0,-31.7)])
	_person(Grower, "Bramble", .81, .55, [
		"The wind always comes from the pear trees.",
		"Stand between the moth and the wind.",
		"The bridge is open. Watch the sky."],
		[Vector3(-6.5,0,-38.4), Vector3(-6.6,0,-34.5)])
	_person(Keeper, "Dusk", .95, -.4, [
		"My light gets smaller every night.",
		"Both lamps together. That's the trick.",
		"A wingbeat first. Then the fire."],
		[Vector3(5.66,0,-55.5), Vector3(5.43,0,-44.)])
	_pool(Vector3(-6.2,2.4,-38.2))
	_pool(Vector3(5.83,2.5,-52.))
	moth.name = "OrchardMoth"
	add_child(moth)
	_details()


func _batch(batch: MultiMesh, mesh: Mesh, count: int) -> void:
	batch.transform_format = MultiMesh.TRANSFORM_3D
	batch.mesh = mesh
	batch.instance_count = count
	var group := MultiMeshInstance3D.new()
	group.multimesh = batch
	group.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(group)


func _details() -> void:
	# Feathered contact silhouettes on the flat paper tiles and paths.
	var shade := GradientTexture2D.new()
	shade.width = 64
	shade.height = 64
	shade.fill = GradientTexture2D.FILL_RADIAL
	shade.fill_from = Vector2(.5,.5)
	shade.fill_to = Vector2(.5,1.)
	shade.gradient = Gradient.new()
	shade.gradient.colors = PackedColorArray([Color("#080521b8"),Color("#08052100")])
	var ink := StandardMaterial3D.new()
	ink.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ink.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	ink.albedo_texture = shade
	var tile := PlaneMesh.new()
	tile.material = ink
	_batch(_pools, tile, folk.size()+1)
	var spark := PrismMesh.new()
	spark.material = preload("res://sparks.gd").glow(Color("#ffbe58"), 2.6)
	_batch(_flies, spark, 64)


func _drift(hero) -> void:
	var t := _clock
	for i in _flies.instance_count:
		var side := 1. if i % 2 == 0 else -1.
		var x := side * (3.95 + 2.12 * cos(t*.54 + 52.46*i))
		var y := 1.8 + 1.28 * sin(t*.74 + 13.4*i)
		var z := -4. - fmod(21.187*i, 55.) + sin(t*.43 + 43.1*i)
		var size := .04 * (.08 + .92 * pow(.5+.5*sin(t*2.9+i*67.), 2)) * (.44 + .56*_warmth)
		var spin := Basis.from_euler(Vector3(t+i, t*2., t*.86+i))
		_flies.set_instance_transform(i, Transform3D(spin.scaled(Vector3.ONE*size), Vector3(x,y,z)))
	for i in folk.size():
		var bird := folk[i]
		var floor_at := Vector3(bird.position.x, .046, bird.position.z)
		_pools.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(.86,1.,.57)*bird.scale.x), floor_at))
	var land := 1. - smoothstep(.05, 1.4, hero.lift)
	var under := Vector3(hero.drawn_at.x, .046, hero.drawn_at.z)
	_pools.set_instance_transform(folk.size(), Transform3D(Basis.from_scale(Vector3(1.21*land,1.,.88*land)), under))


func _pool(p: Vector3) -> void:
	var light := OmniLight3D.new()
	light.position = p
	light.omni_range = 6.85
	light.omni_attenuation = 1.38
	light.light_color = GOLD
	light.light_energy = 2.4
	light.light_bake_mode = Light3D.BAKE_DISABLED
	_light_pools.append(light)
	add_child(light)


func _stall(model: PackedScene, p: Vector3, angle: float, title: String, lines: Array) -> void:
	var stand := model.instantiate() as Node3D
	stand.position = p
	stand.rotation.y = angle
	add_child(stand)
	var counter := StaticBody3D.new()
	var block := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(3.55,3.38,2.05)
	block.shape = box
	block.position = Vector3(0,1.69,.08)
	counter.add_child(block)
	stand.add_child(counter)
	_person(Grower, title, 1.09, angle, lines, [p - stand.basis.z * .56])
	_pool(p + stand.basis.z * 1.38 + Vector3.UP * 2.31)


func _person(model: PackedScene, title: String, height: float, heading: float,
		lines: Array, points: PackedVector3Array) -> void:
	var resident := Villager.new()
	resident.setup(model, points, heading, height, title, lines, folk.size() * 1.63)
	folk.append(resident)
	add_child(resident)


func talk(hero) -> void:
	if not nearby or speaker:
		return
	speaker = nearby
	speaker.greet()
	message = speaker.lines[2 if (_mask & 6) == 6 else (1 if _mask else 0)]
	speaking = 3.7
	if hero.mouse_look and hero.village_camera.enabled and hero.pace < .45:
		hero.village_camera.greet(speaker.position - hero.drawn_at, hero.drawn_steer)


func update(dt: float, hero, mask: int, shade: float) -> void:
	_mask = mask
	_clock += dt
	nearby = null
	var at: Vector3 = hero.drawn_at
	speaking = maxf(0., speaking-dt)
	if speaker and (speaking == 0. or speaker.position.distance_to(at) > 6. or hero.focus):
		speaker = null
		speaking = 0.
	if not speaker or hero.pace > .45 or hero.lift > 0. or hero.cast > 0. or not hero.mouse_look:
		hero.village_camera.listening = false
	elif hero.village_camera.listening:
		hero.face_point(speaker.position, .08)
	_warmth = move_toward(_warmth, float(mask & 1), dt*.78)
	for i in _light_pools.size():
		var light := _light_pools[i]
		light.light_energy = (2.85 + 1.95 * _warmth + .22*sin(3.21*_clock+i*7.1)) * (1.-shade*.45)
	var closest := 3.75
	for resident in folk:
		resident.update(dt, at, shade, resident == speaker)
		var dist := resident.position.distance_to(at)
		var face := resident.position + Vector3.UP * resident.scale.y * 1.25
		if dist < closest and not hero.camera.is_position_behind(face):
			var pos: Vector2 = hero.camera.unproject_position(face)
			if get_viewport().get_visible_rect().grow(-60).has_point(pos):
				nearby = resident
				closest = dist
	moth.update(dt, hero, mask)
	var in_village: bool = at.z > -72.
	_pools.visible_instance_count = -1 if in_village else folk.size()
	if in_village:
		_drift(hero)


func homecoming(window: Vector3) -> void:
	speaker = null
	nearby = null
	_pools.visible_instance_count = 0
	_flies.visible_instance_count = 0
	for resident in folk:
		resident.hide()
	moth.land_at_home(window)


func silence() -> void:
	for voice in find_children("*", "AudioStreamPlayer3D", true, false):
		voice.stop()
