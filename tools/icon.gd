# Render the Mac app portrait from the actual 3D head.
extends SceneTree
func _initialize():
	run.call_deferred()
func run():
	var viewport := SubViewport.new()
	viewport.size = Vector2i(1024,1024)
	viewport.own_world_3d = true
	viewport.transparent_bg = true
	viewport.msaa_3d = Viewport.MSAA_4X
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(viewport)
	var bird := preload("res://art/phoenix.glb").instantiate()
	var head = bird.find_child("Head",true,false)
	head.get_parent().remove_child(head)
	bird.free()
	viewport.add_child(head)
	head.find_child("Jaw",true,false).rotation.x=-.245
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_energy = .56
	env.environment.ambient_light_color = Color("#ffecfa")
	viewport.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-38,52,0)
	sun.light_energy = 1.55
	sun.shadow_enabled = true
	viewport.add_child(sun)
	var fill := DirectionalLight3D.new()
	fill.rotation_degrees = Vector3(-34,-90,0)
	fill.light_energy = .98
	fill.light_color = Color("#ffb043")
	viewport.add_child(fill)
	var camera := Camera3D.new()
	camera.projection = Camera3D.PROJECTION_ORTHOGONAL
	camera.size = 5.99
	viewport.add_child(camera)
	var aim:= Vector3(.15,1.655,1.78)
	camera.position = aim+Vector3(5.15,2.42,9.9)
	camera.look_at(aim)
	for i in 4:
		await process_frame
	await RenderingServer.frame_post_draw
	var frame:=viewport.get_texture().get_image()
	frame.save_png("res://art/icon.png")
	quit()
