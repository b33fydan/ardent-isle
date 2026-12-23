extends Node3D
## Dry ground gets a longer-lived talon print underneath the brief scuff.
## A separate render layer keeps decals off the Griffin, grass, rocks and river.
const TURF := 1 << 15
const LIMIT := 96
const LIFETIME := 10.
const SIZE := Vector3(.30,.18,.39)

class Mark extends Decal:
	var age := 0.
	var strength := 0.

var _marks: Array[Mark] = []


func _ready() -> void:
	var mask := _talons()
	for i in LIMIT:
		var mark := Mark.new()
		mark.texture_albedo = mask
		mark.cull_mask = TURF
		mark.size = SIZE
		mark.distance_fade_enabled = true
		mark.distance_fade_begin = 18.
		mark.distance_fade_length = 7.
		mark.hide()
		add_child(mark)
		_marks.append(mark)
	set_process(false)


func clear() -> void:
	for mark in _marks:
		mark.hide()
	set_process(false)


func _slot(at: Vector3) -> Mark:
	# Repeated steps against a wall should not stack up into a black pool.
	var slot := _marks[0]
	for mark in _marks:
		if not mark.visible:
			slot = mark
		elif mark.position.distance_squared_to(at)<.012:
			return mark
		elif slot.visible and mark.age>slot.age:
			slot = mark
	return slot


func plant(ankle: Vector3, forward: Vector3) -> void:
	var land := get_parent()
	# The ankle sits behind the middle of the foot. Follow the toe yaw,
	# even while sidestepping or backing up toward the camera.
	var at := ankle + Vector3(forward.x,0.,forward.z).normalized()*.04
	at.y = land.floor_at(at.x,at.z)
	if at.y<=land.LEVEL+.02:
		return
	var up: Vector3 = land.normal_at(at.x,at.z)
	var side := up.cross(forward).normalized()
	var mark := _slot(at)
	mark.transform = Transform3D(Basis(side,up,side.cross(up)),at)
	var weather: Vector2 = land.soil.get_shader_parameter("surface_weather")
	var soil: float = land.ground_cover.soil_at(at.x,at.z)
	mark.strength = .32+.08*soil+.05*weather.x+.09*weather.y
	mark.age = 0.
	mark.modulate.a = mark.strength
	mark.show()
	set_process(true)


func _process(dt: float) -> void:
	var live := false
	for mark in _marks:
		if not mark.visible:
			continue
		mark.age += dt
		if mark.age>=LIFETIME:
			mark.hide()
		else:
			mark.modulate.a = mark.strength*(1.-smoothstep(0.,LIFETIME,mark.age))
			live = true
	if not live:
		set_process(false)


static func _claw(p: Vector2, root: Vector2, tip: Vector2, width: float) -> float:
	var axis := tip-root
	var t := clampf((p-root).dot(axis)/axis.length_squared(),0.,1.)
	var radius := width*(1.-smoothstep(.32,1.07,t))
	return 1.-smoothstep(-.007,.01,(p-root-axis*t).length()-radius)


static func _talons() -> ImageTexture:
	# One shared soft-edged stamp. Three splayed front toes, heel and short
	# rear claw follow the proportions of the .76-scale field rig.
	var image := Image.create(64,80,false,Image.FORMAT_RGBA8)
	for y in image.get_height():
		for x in image.get_width():
			var p := Vector2(((x+.5)/64.-.5)*SIZE.x,((y+.5)/80.-.5)*SIZE.z)
			var pad := 1.-smoothstep(.041,.073,Vector2(p.x,(p.y+.037)*1.28).length())
			var pressure := maxf(pad*.84,_claw(p,Vector2(0.,-.077),Vector2(0.,-.164),.022))
			pressure = maxf(pressure,_claw(p,Vector2(0.,.028),Vector2(0.,.169),.032))
			p.x = absf(p.x)
			pressure = maxf(pressure,_claw(p,Vector2(.052,.004),Vector2(.112,.131),.031))
			image.set_pixel(x,y,Color(.12,.08,.06,pressure))
	image.generate_mipmaps()
	return ImageTexture.create_from_image(image)
