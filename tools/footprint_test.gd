# godot --headless --fixed-fps 60 --script tools/footprint_test.gd -- --studio --field --weather --combat-01
extends "res://tools/studio_test.gd"

var prints


func active() -> Array:
	return prints._marks.filter(func(mark): return mark.visible)


func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(36)
	if not studio or not studio.in_field:
		push_error("Run with -- --studio --field")
		quit(1)
		return
	var field = studio.walk
	var hero = field.hero
	var land = field.land
	prints = land.footprints
	var fps := roundi(1./root.get_process_delta_time())
	key(KEY_F)
	await frames(fps)
	check(active().is_empty() and not prints.is_processing(), "idle and stationary slashes leave no steps")
	var receivers: Array = land.find_children("*","GeometryInstance3D",true,false).filter(
		func(item): return (item.layers & prints.TURF)!=0)
	check(receivers.size()==1 and receivers.front().material_override==land.soil, "only the terrain receives prints")
	hero.place(Vector3(-.75,0.,2.))
	await frames(roundi(fps*.3))
	Input.action_press("ui_up",.67)
	await frames(roundi(fps*1.65))
	Input.action_release("ui_up")
	await frames(roundi(fps*.35))
	var row := active()
	row.sort_custom(func(a,b): return a.age>b.age)
	check(row.size()>=4 and row.all(func(m): return m.basis.z.dot(Vector3.FORWARD)>.9),
			"walking plants a forward-facing trail")
	var alternate := true
	for i in range(1,row.size()):
		alternate = alternate and (row[i].position.x+.75)*(row[i-1].position.x+.75)<0.
	check(alternate, "prints alternate between left and right feet")
	check(row.size()>=4 and row.front().modulate.a>0.
			and row.front().modulate.a/row.front().strength<row.back().modulate.a/row.back().strength,
			"earlier prints fade first")
	prints._process(prints.LIFETIME*.5)
	check(active().size()==row.size() and active().all(func(m): return m.modulate.a<m.strength*.5),
			"trail is still visible after five seconds")
	prints._process(prints.LIFETIME*.5)
	check(active().is_empty() and not prints.is_processing(), "trail fades completely and sleeps")
	key(KEY_SPACE)
	await frames(roundi(fps*.25))
	check(hero.lift>.1 and active().is_empty(), "no midair marks")
	await frames(fps)
	check(active().size()==2, "landing stamps both feet")
	key(KEY_R)
	await frames(3)
	check(active().is_empty() and not prints.is_processing(), "R clears the trail")
	prints.plant(Vector3(0.,0.,land.channel(0.)), Vector3.FORWARD)
	check(active().is_empty(), "the riverbed cannot receive a print")
	for i in 24:
		prints.plant(Vector3(7.,0.,-33.), Vector3.RIGHT)
	check(active().size()==1 and active().front().basis.y.is_equal_approx(land.normal_at(7.04,-33.)),
			"repeated plants follow the slope without stacking")
	for i in prints.LIMIT+5:
		prints.plant(Vector3(i*.25,0.,4.),Vector3.RIGHT)
	check(active().size()==prints.LIMIT and prints.get_child_count()==prints.LIMIT, "bounded pool")
	studio.leave()
	await frames(5)
	for voice in root.find_children("*","AudioStreamPlayer",true,false):
		voice.stop()
	current_scene.queue_free()
	await frames(3)
	OS.delay_msec(170)
	quit(1 if failed else 0)
