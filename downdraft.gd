extends Node3D

const Sparks := preload("res://sparks.gd")
const Flight := preload("res://flight.gd")
var lines: Array[MeshInstance3D] = []
var marks: Array[MeshInstance3D] = []
var ground := Node3D.new()
var leaves := MultiMesh.new()
var flecks := MultiMeshInstance3D.new()
var age := 2.0
var weight := 0.0
var source := Vector3.ZERO
var direction := 0.0

func _ready() -> void:
	add_child(ground)
	for s in [-1,1]:
		var rail := Sparks.chip(Color("#ff6822"),1.8)
		rail.position = Vector3(s*Flight.WIDTH,.063,.55)
		ground.add_child(rail)
		lines.append(rail)
		for i in 12:
			var arrow := Sparks.chip(Color("#ffc23d"),1.9)
			arrow.position = Vector3(.35*s,.062,0)
			arrow.rotation.y = .53*s
			ground.add_child(arrow)
			marks.append(arrow)
	ground.hide()
	leaves.transform_format = MultiMesh.TRANSFORM_3D
	leaves.use_colors = true
	leaves.instance_count = 68
	leaves.mesh = BoxMesh.new()
	flecks.multimesh = leaves
	var card := StandardMaterial3D.new()
	card.vertex_color_use_as_albedo = true
	flecks.material_override = card
	flecks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(flecks)
	for i in leaves.instance_count:
		leaves.set_instance_color(i,[Color("#ffaf36"),Color("#ff5a1c"),Color("#ffe8ae")][i%3])
	flecks.hide()

func blow(point: Vector3, strength: float, from_angle: float) -> void:
	source = Vector3(point.x,.058,point.z)
	weight = strength
	direction = from_angle
	age = 0

func update_air(delta: float, flight: Flight) -> void:
	ground.visible = flight.notice>0
	if ground.visible:
		ground.position.x = flight.lane.x
		var pulse := flight.notice*(.84+.16*cos(flight.time*19))
		for rail in lines:
			rail.scale = Vector3(.024+.051*pulse,.016,9.65)
		for i in marks.size():
			var arrow := marks[i]
			var z := fposmod(i%12*.79+flight.time*5.2,9.48)-4.74
			arrow.position.z = .55+flight.side*z
			arrow.rotation.y = signf(arrow.position.x)*.53*flight.side
			arrow.scale = Vector3(.76,.02,.093)*pulse
	age += delta
	var t := age/1.03
	flecks.visible = t<1
	if t>=1:
		return
	for i in leaves.instance_count:
		var a := i*2.39996
		var reach := (1.1+weight*(1.8+i%6*.54))*(1-(1-t)**2)
		var at := source + Vector3(cos(a),0,sin(a))*(.71+reach)
		at += Vector3(sin(direction),0,cos(direction))*t*weight*1.45
		at.y += sin(PI*t)*(.25+i%9*.16)*weight
		var spin := Basis.from_euler(Vector3(i+age*8,a-age*6,2*a+t*5))
		var scale := Vector3(.09,.014,.185)*sin(PI*t)**.5
		leaves.set_instance_transform(i,Transform3D(spin.scaled_local(scale),at))
