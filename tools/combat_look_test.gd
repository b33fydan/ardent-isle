# godot --headless --fixed-fps 60 --script tools/combat_look_test.gd -- --studio --field --weather --combat-01
extends "res://tools/studio_test.gd"

const Field := preload("res://studio/field/session.gd")
const Profiles := preload("res://studio/profiles.gd")
const Tuning := preload("res://studio/tuning.gd")


func check_ground(land) -> void:
	var ground: MeshInstance3D
	for node in land.get_children():
		if node is MeshInstance3D and node.material_override == land.soil:
			ground = node
			break
	if not ground:
		check(false, "field has a dedicated soil mesh")
		return
	var data := ground.mesh.surface_get_arrays(0)
	var points: PackedVector3Array = data[Mesh.ARRAY_VERTEX]
	var normals: PackedVector3Array = data[Mesh.ARRAY_NORMAL]
	var paint: PackedColorArray = data[Mesh.ARRAY_COLOR]
	var indices: PackedInt32Array = data[Mesh.ARRAY_INDEX]
	var corners := {}
	for i in points.size():
		var at := Vector2(points[i].x,points[i].z)
		if corners.has(at) or not normals[i].is_finite() or normals[i].y <= 0. or paint[i].a != 0.:
			check(false,"invalid shared terrain corner at "+str(at))
			return
		corners[at] = true
	check(corners.size() == land._heights.size() and indices.size() == 6*4*land.HALF*land.HALF,
			"one stationary vertex with a shared normal and color per terrain corner")
	var original := ground.mesh
	var rain: float = studio.weather.mix.rain
	for level in [0.,.01,.12,.29,.30,.32,.82,1.,0.]:
		studio.weather.adjust("rain",level)
		var sun: DirectionalLight3D = land._sun
		check(ground.mesh == original and ground.material_override == land.soil
				and is_equal_approx(land.soil.get_shader_parameter("surface_weather").x,level)
				and sun.directional_shadow_mode == DirectionalLight3D.SHADOW_ORTHOGONAL
				and sun.directional_shadow_max_distance == 36.,
				"continuous terrain shading at rain "+str(level))
	studio.weather.adjust("rain",rain)


func run() -> void:
	var saved := Profiles.new(Tuning.defaults(), Tuning.ranges(), path)
	saved.current.village_angle_trim = 17.25
	check(saved.persist(), "create a separate working profile")
	var original := FileAccess.get_sha256(path)
	var working := path.get_basename()+"_combat_01.json"
	var rain := working.get_basename()+"_weather.json"
	var study: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(Field.COMBAT_PROFILE))
	var mix: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(Field.COMBAT_RAIN))
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(48)
	if not studio or not studio.in_field or studio.profile_path != working:
		push_error("Run with -- --studio --field --weather --combat-01")
		quit(1)
		return
	var field = studio.walk
	check(not studio.editing and studio.active_slot == "A" and studio.s == study and study.size() == 62, "pinned study opens in Play")
	check(field.hero.village_camera.shot.is_equal_approx(Vector4(1.67,12.176203,17.75,59.)) and not studio.s.village_fixed, "Follow Route adds the combat trims")
	check(studio.weather.mix == mix and mix.rain == .82 and mix.dof == .48 and field.rain_filter_active, "rainy dusk and improved shadows")
	check_ground(field.land)
	check(not FileAccess.file_exists(working) and not FileAccess.file_exists(rain), "opening the study does not save")
	key(KEY_F5)
	check(not field.rain_filter_active and studio.weather.mix == mix and studio.s == study, "filter comparison keeps weather and movement")
	key(KEY_F5)
	check(field.rain_filter_active, "higher quality restored")
	mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,true)
	await frames(134)
	mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,false)
	check(field.target.hits == 3 and field.combo.landed == 7, "all three strikes land in rain")
	key(KEY_F3)
	check(studio.editing and studio.desk.tab == "Weather", "open the live mixer")
	studio.weather.adjust("rain",0.)
	check(not field.rain_filter_active, "dry field releases the shadow filter")
	studio.set_weather("Squall")
	check(field.rain_filter_active, "rain restores the filter")
	check(studio.weather.save_mix() and FileAccess.file_exists(rain), "save weather to the study only")
	studio.set_village(true)
	check(not field.rain_filter_active and not studio.in_field, "leaving the field releases the renderer override")
	await frames(3)
	studio.set_village(true,true)
	studio.adjust("sprint",7.5)
	studio._flush()
	check(FileAccess.file_exists(working) and FileAccess.get_sha256(path) == original, "isolated movement save")
	key(KEY_F1)
	await frames(5)
	check(current_scene.camera.current and not current_scene.studio_active, "phoenix camera restored")
	# Repeat the launcher in the same process, with saved variations.
	remove_meta("field_studio_started")
	key(KEY_F2)
	await frames(14)
	check(studio.s == study and studio.weather.mix == mix, "repeat launch restores both pinned references")
	studio.weather.recall()
	check(studio.weather.mix.dof == .22 and studio.weather.mix.rain == .82, "saved rain remains available by Recall")
	key(KEY_F1)
	await frames(5)
	key(KEY_F2)
	await frames(6)
	check(studio.profile_path == path and studio.s.village_angle_trim == 17.25, "ordinary Studio still reads its own camera")
	key(KEY_F1)
	await frames(5)
	check(FileAccess.get_sha256(path) == original and not FileAccess.file_exists(path.get_basename()+"_weather.json"), "standard profiles unchanged")
	for file in [working,rain,path]:
		if FileAccess.file_exists(file):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(file))
	for voice in root.find_children("*","AudioStreamPlayer",true,false):
		voice.stop()
	current_scene.queue_free()
	await frames(3)
	OS.delay_msec(160)
	quit(1 if failed else 0)
