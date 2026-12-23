# godot --headless --fixed-fps 60 --script tools/weather_test.gd -- --studio --field --weather
extends "res://tools/studio_test.gd"

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(15)
	if not studio or not studio.in_field:
		push_error("Expected -- --studio --field --weather")
		quit(1)
		return
	var game = current_scene
	var clock: float = game.clock
	var env = game.env
	var field = studio.walk
	var desk = studio.desk
	var w = studio.weather
	var hero = field.hero
	var motion: Dictionary = studio.s.duplicate()
	var mix_path: String = path.get_basename()+"_weather.json"
	check(studio.editing and desk.tab=="Weather" and w.recipe=="Honey","weather launcher opens desk on a fresh profile")
	check(w._cam == hero.camera and hero.camera.environment!=env,"separate camera environment")
	check(desk.mixer.dials.size()==9 and desk.mixer.recipes.size()==4,"all dials and recipes present")
	for title in ["Squall","Frost","Heatwave","Honey"]:
		click(desk.mixer.recipes[title].get_global_rect().get_center())
		check(w.recipe==title,"recipe click "+title)
	var panel = desk.mixer
	for dial in ["rain","snow","cover","fog","wind","mirage","dof","rustle"]:
		var rect: Rect2 = panel.dials[dial].get_global_rect()
		drag(rect.get_center(),Vector2(25,0),MOUSE_BUTTON_LEFT)
		check(w.mix[dial]>.55 and w.mix[dial]<.8,"drag changes "+dial)
	var both: Dictionary = w.mix.duplicate()
	for hour in w.HOURS.values():
		click(panel.times[hour].get_global_rect().get_center())
		check(is_equal_approx(w.mix.hour,hour) and w.mix.rain==both.rain and w.mix.snow==both.snow,"time only at "+str(hour))
	await frames(5)
	check(w._rain.visible and w._snow.visible and w._veil.visible and w._rain_bed.playing,"snow, rain, ambience and mirage together")
	check(w._lens.dof_blur_far_enabled and w._lens.dof_blur_near_enabled and w._lens.dof_blur_far_distance>w._focus,"lens brackets the hero")
	check(field.land.paper != field.land.PAPER and field.land.soil!=field.land.paper and field.land.PAPER.get_shader_parameter("surface_weather")!=Vector2(w.mix.rain,w.mix.cover),"weather never edits shared cardstock")
	check(w.save_mix() and FileAccess.file_exists(mix_path),"save separate weather profile")
	var saved: Dictionary = w.mix.duplicate()
	key(KEY_F4)
	check(w.recipe=="Honey","F4 cycles from a custom mix")
	click(panel.recall.get_global_rect().get_center())
	check(w.mix==saved,"recall exact mix")
	desk._defaults.pressed.emit()
	check(hero.camera.environment==null and hero.camera.attributes==null and not w._rain.visible and not w._snow.visible and not w._veil.visible,"Original clears visual overrides")
	check(studio.s==motion and not FileAccess.file_exists(path),"movement settings untouched")
	var steps = field.steps
	var old := -1
	for i in 14:
		steps.plant(5.,0.)
		if old==steps.last_clip:
			failed = true
		old = steps.last_clip
	check(not failed and steps.clips.size()==24 and is_equal_approx(steps.clips[0].get_length(),.5),"24 PCM clips with no immediate repeat")
	for i in 4:
		w.adjust("rain",.75 if i==1 else 0.)
		w.adjust("cover",.72 if i==2 else 0.)
		steps.plant(6.2,.26 if i==3 else 0.)
		check(steps.last_surface==i,"dry / wet / powder / water "+str(i))
	hero.stepped.emit()
	await frames(3)
	check(field.chaff.count>0 and field.land._live,"foot contact flicks chaff and compresses grass")
	await frames(96)
	check(field.chaff.count==0 and not field.land._live,"idle settles and restores grass")
	studio.set_weather("Frost")
	key(KEY_F2)
	await frames(5)
	check(not studio.editing and w._snow.visible,"play preserves snow")
	key(KEY_F)
	await frames(15)
	check(field.target.hits==1,"live strike still registers in the snow")
	key(KEY_F3)
	check(studio.editing and desk.tab=="Weather","F3 releases pointer and opens weather")
	key(KEY_V)
	await frames(12)
	check(w._cam==studio.walk.hero.camera and w._snow.visible and desk.tab=="Weather","village inherits the sky and lens")
	key(KEY_V)
	await frames(8)
	check(w._cam==studio.course.lens and studio.course.lens.attributes==w._lens,"court takes the same focus controls")
	key(KEY_G)
	await frames(12)
	check(studio.in_field and studio.walk.steps.cover>.8 and w._snow.visible,"returning field has the same surface and sky")
	check(game.clock==clock and not FileAccess.file_exists(path),"suspended encounter and independent motion file")
	var reloaded = w.Profiles.new(w.store._defaults,w.store._ranges,mix_path)
	check(is_equal_approx(reloaded.current.hour,saved.hour) and is_equal_approx(reloaded.current.rain,saved.rain) and reloaded.problem.is_empty(),"saved weather reloads from disk")
	key(KEY_F1)
	await frames(8)
	check(game.clock>clock and game.env==env and game.camera.current,"F1 resumes the original encounter")
	if FileAccess.file_exists(mix_path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(mix_path))
	for voice in root.find_children("*","AudioStreamPlayer",true,false):
		voice.stop()
	game.queue_free()
	await frames(3)
	OS.delay_msec(160)
	quit(1 if failed else 0)
