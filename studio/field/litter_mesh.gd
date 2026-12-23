extends RefCounted
## Unit-sized cut paper shapes. Instance transforms supply size and orientation.

static func _triangle(mesh: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, value: float) -> void:
	mesh.set_color(Color(value,value,value))
	mesh.set_normal((c-a).cross(b-a).normalized())
	mesh.add_vertex(a)
	mesh.add_vertex(b)
	mesh.add_vertex(c)


static func leaf(maple: bool) -> ArrayMesh:
	var mesh := SurfaceTool.new()
	mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
	# A raised central crease with irregular lobes and a tapered petiole.
	var edge := [Vector3(0,.04,.33),Vector3(.135,.015,.29),Vector3(.32,.04,.085),
			Vector3(.18,.012,.06),Vector3(.37,.045,-.24),Vector3(.15,.022,-.175),
			Vector3(.105,.066,-.325),Vector3(0,.15,-.56)] if maple else [
			Vector3(0,.02,.32),Vector3(.14,.015,.18),Vector3(.20,.04,-.1),
			Vector3(.11,.034,-.34),Vector3(0,.11,-.54)]
	var ridge := Vector3(0,.105,-.045)
	for side in [-1.,1.]:
		var sign_x := Vector3(side,1.,1.)
		for i in edge.size()-1:
			var a: Vector3 = edge[i]*sign_x
			var b: Vector3 = edge[i+1]*sign_x
			var value := (.78 if side < 0. else .98) - .07*(i%2)
			_triangle(mesh,ridge,a if side<0. else b,b if side<0. else a,value)
	_triangle(mesh,Vector3(-.028,.046,.31),Vector3(.02,.046,.31),Vector3(-.045,.055,.53),.44)
	_triangle(mesh,Vector3(-.022,.05,.33),Vector3(.022,.05,.33),ridge+Vector3.UP*.006,1.)
	return mesh.commit()


static func stone() -> ArrayMesh:
	var mesh := SurfaceTool.new()
	mesh.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rim := [Vector3(-.5,.02,.05),Vector3(-.36,.01,.36),Vector3(.17,.04,.39),
			Vector3(.52,.02,.14),Vector3(.28,.02,-.32),Vector3(-.28,.0,-.4)]
	var peak := Vector3(.06,.44,-.08)
	for i in rim.size():
		var a: Vector3 = rim[i]
		var b: Vector3 = rim[(i+1)%rim.size()]
		var u := a.lerp(peak,.38+.14*(i%2))
		var v := b.lerp(peak,.38+.14*((i+1)%2))
		_triangle(mesh,a,u,b,.59)
		_triangle(mesh,b,u,v,.76)
		_triangle(mesh,u,peak,v,1.-.09*(i%3))
		_triangle(mesh,a,b,Vector3(0.,-.15,0.),.39)
	return mesh.commit()
