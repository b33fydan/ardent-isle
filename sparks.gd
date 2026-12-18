extends Node3D

var embers := MultiMesh.new()
var motes: Array[Vector3] = []
var wisps: Array[MeshInstance3D] = []
var curls: Array[MeshInstance3D] = []
var rng := RandomNumberGenerator.new()

static func glow(color: Color, power: float) -> StandardMaterial3D:
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = color
	mat.emission_enabled = true
	mat.emission = color
	mat.emission_energy_multiplier = power
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	return mat

static func chip(ink: Color, energy: float) -> MeshInstance3D:
	var particle := MeshInstance3D.new()
	particle.gi_mode = GeometryInstance3D.GI_MODE_DISABLED
	particle.mesh = BoxMesh.new()
	particle.material_override = glow(ink,energy)
	particle.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return particle

# Narrow folded crescents, tapered to a point, peel off the phoenix in the updraft.
func _cinder_arc(index: int) -> MeshInstance3D:
	var curl := MeshInstance3D.new()
	var ribbon := ImmediateMesh.new()
	ribbon.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in 14:
		var strip: Array[Vector3] = []
		for k in 2:
			var t := (j+k)/14.0
			var angle := (t-.55)*(2.6+.48*sin(index))
			var width := .16*maxf(0,sin(PI*t))**.74 * (1.22 if (j+k)%4 == 1 else .75)
			var edge := Vector3(cos(angle),sin(angle),0)
			var p := edge*(.72+.49*t+.64*smoothstep(.66,1.0,t)) + Vector3(0,0,.32*t)
			strip.append(p + edge * width)
			strip.append(p + Vector3(0,0,width*.66))
			strip.append(p - edge * width*.58)
		for vert in [0,1,4,0,4,3,1,2,5,1,5,4]:
			ribbon.surface_set_color(Color(1.0, .16+.047*j, .05) if vert%3!=2 else Color(1.0,.12,.02))
			ribbon.surface_add_vertex(strip[vert])
	ribbon.surface_end()
	curl.mesh = ribbon
	curl.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var mat := glow(Color("#ffcf52"), 1.65)
	mat.vertex_color_use_as_albedo = true
	mat.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
	curl.material_override = mat
	curl.name = "Fire%d" % index
	return curl

func _ready() -> void:
	for i in 13:
		var curl := _cinder_arc(i)
		add_child(curl)
		curls.append(curl)
	rng.seed = 24
	embers.transform_format = MultiMesh.TRANSFORM_3D
	embers.use_colors = true
	embers.mesh = BoxMesh.new()
	embers.instance_count = 240
	var flecks := MultiMeshInstance3D.new()
	flecks.multimesh = embers
	var mat := glow(Color("#ff7823"), 3.1)
	mat.vertex_color_use_as_albedo = true
	flecks.material_override = mat
	flecks.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(flecks)
	for i in embers.instance_count:
		motes.append(Vector3(rng.randf_range(-10,12),rng.randf_range(-2,11),rng.randf_range(-15,1.3)))
		embers.set_instance_color(i, Color(1,.29+rng.randf()*.69,.11))
	for i in 35:
		var wisp := MeshInstance3D.new()
		var mesh := ImmediateMesh.new()
		mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
		for side in [-1,1]:
			for k in 6:
				var u := k/6.0
				var v := (k+1)/6.0
				var a := Vector3(u, .18*sin(PI*u),.0)
				var b := Vector3(v, .18*sin(PI*v),.0)
				var left := a+Vector3(0,-.037,side*.13*sin(PI*u))
				var right := b+Vector3(0,-.037,side*.13*sin(PI*v))
				for point in [a,b,left,b,left,right]:
					mesh.surface_add_vertex(point)
		mesh.surface_end()
		wisp.mesh = mesh
		wisp.material_override = glow(Color("#ffd590") if i%3 == 0 else Color("#ff5717"),.75)
		wisp.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		wisps.append(wisp)
		add_child(wisp)

func drift(t: float, wind: float, center: Vector3, eye: Vector3) -> void:
	for i in embers.instance_count:
		var p := motes[i]
		var speed := .7+(i%13)*.088
		p.y = fposmod(p.y+t*speed,13.0)-2.0
		p.x += sin(t*speed+i)*.58 + .5*wind
		var size := (.014+.012*(i%5)) * (.65+.35*sin(i+t*3.6))
		size *= smoothstep(.7,3.35,p.distance_to(eye))
		embers.set_instance_transform(i,Transform3D(Basis(Vector3.UP,t+i).scaled(Vector3.ONE*size),p))
	for i in curls.size():
		var curl := curls[i]
		var k := fposmod(t*(.26+.025*(i%3))+.618*i,1)
		var side := -1.0 if i%2 else 1.0
		var x := side*(2.15+absf(sin(i*1.51)) * 4.62 + k*1.3)
		# The arcs rise along both sides of the silhouette, leaving the face clear.
		curl.position = center + Vector3(x, k*8.6-5.35, 2.63+cos(i*2.83+k*3.2))
		curl.rotation = Vector3(.54*sin(3*k+i), .68*cos(k*6.0+i), (PI if side<0 else 0.0)+side*(k*4.1+i))
		curl.scale = Vector3.ONE * (.54+.19*(i%5)) * sin(k*PI)*smoothstep(1.7,5.3,curl.position.distance_to(eye))
	for i in wisps.size():
		var wisp := wisps[i]
		var phase := i*2.41+t*(.36+.064*(i%4))
		var r := 3.1 + (i%6)*.84
		var p := center + Vector3(r*cos(phase),fposmod(1.84*i-t*.86,9.5)-5.5,r*sin(phase))
		wisp.position = p
		wisp.rotation = Vector3(t*2.2+i, -phase-1.57, sin(phase*3)*.63)
		wisp.scale = Vector3.ONE * (.35+.17*(i%4))*smoothstep(1.6,4.5,p.distance_to(eye))

func burst(at: Vector3, count: int, color: Color, radius: float) -> void:
	for i in count:
		var p := chip(color,2)
		p.position = at
		p.scale = Vector3(.04,.06,.18)*rng.randf_range(.6,1.5)
		add_child(p)
		var dir := Vector3(rng.randf_range(-1,1),rng.randf_range(-.72,1),rng.randf_range(-1,1)).normalized()
		p.look_at(at+dir)
		var duration := rng.randf_range(.28,.72)
		var tween := p.create_tween().set_parallel()
		tween.tween_property(p,"position",at+dir*radius*rng.randf_range(.45,1.4),duration).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
		tween.tween_property(p,"scale",Vector3.ONE*.001,duration).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
		tween.chain().tween_callback(p.queue_free)
