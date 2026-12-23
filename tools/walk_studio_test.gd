# godot --headless --fixed-fps 60 --script tools/walk_studio_test.gd -- --studio --field --weather --combat-01 --walk-studio
extends "res://tools/studio_test.gd"

const Accents := preload("res://studio/walk/accents.gd")

func gesture(point: Vector2, delta: Vector2) -> void:
	mouse(point,MOUSE_BUTTON_LEFT,true)
	var event := InputEventMouseMotion.new()
	event.button_mask = MOUSE_BUTTON_MASK_LEFT
	event.position = point+delta
	event.relative = delta
	event.screen_relative = delta
	root.push_input(event,true)
	mouse(event.position,MOUSE_BUTTON_LEFT,false)

func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(22)
	if not studio or not studio.posing:
		push_error("Expected --studio --field --weather --combat-01 --walk-studio")
		quit(1)
		return
	var game = current_scene
	var e = studio.walk_editor
	var stage = e.stage
	var field = studio.walk
	var book = e.score
	var panel = e.inspector
	var weather: Dictionary = studio.weather.mix.duplicate()
	var camera: Dictionary = studio.s.duplicate()
	var frozen: float = field.hero.clock
	var phase: float = stage.phase
	check(studio.in_field and stage.rig!=field.hero.griffin and stage.rig.get_world_3d()!=field.hero.get_world_3d(),"isolated Griffin preview in Combat 01")
	await frames(5)
	check(stage.phase!=phase and stage.playing and field.hero.clock==frozen,"loop advances while the existing field is suspended")
	key(KEY_SPACE)
	var foot: Transform3D = stage.rig.left_foot.global_transform
	phase = stage.phase
	await frames(7)
	check(stage.phase==phase and stage.rig.left_foot.global_transform.is_equal_approx(foot) and field.hero.motion.leap_buffer==0.,"space freezes the pose without queuing a jump")
	key(KEY_RIGHT)
	check(is_equal_approx(stage.phase,fposmod(phase+1./48.,1.)),"advance by one sample")
	key(KEY_LEFT)
	gesture(Vector2(442,315),Vector2(50,20))
	check(stage.yaw < -40. and stage.pitch>10.,"orbit the preview by dragging the model")
	click(Vector2(848,44))
	check(stage.yaw==-90. and stage.pitch==10.,"side view restores framing")
	var radius: float = stage.radius
	mouse(Vector2(490,300),MOUSE_BUTTON_WHEEL_UP,true)
	mouse(Vector2(490,300),MOUSE_BUTTON_WHEEL_UP,false)
	check(stage.radius<radius,"wheel zoom only affects the workbench")
	click(panel._presets["Walk 01"].get_global_rect().get_center())
	var recipe: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(e.Score.WALK_01))
	check(book.draft==recipe and book.draft.size()==72 and book.draft.cadence==80. and book.draft.lift==140.,"Walk 01 recalls the complete export")
	var plant := Accents.sample(book.draft,0.,1.)
	var opposite := Accents.sample(book.draft,.5,1.)
	check(plant.spread==10. and plant.sweep==15. and plant.tail==-8. and opposite.spread==0. and opposite.sweep==0. and opposite.tail==0.,"Walk 01 accents the left plant only")
	click(panel._undo.get_global_rect().get_center())
	click(panel._presets.Stalk.get_global_rect().get_center())
	check(book.draft.crouch==12. and book.draft.cadence==85.,"stalking pose preset")
	click(panel._undo.get_global_rect().get_center())
	check(book.draft==book.original,"undo a whole preset")
	click(panel._redo.get_global_rect().get_center())
	check(book.draft.lean==16.,"redo a whole preset")
	gesture(Vector2(1128,311),Vector2(180,0))
	check(book.draft.cadence>100.,"dragging the real cadence slider changes the walk")
	click(Vector2(1164,171))
	check(panel.group=="Body","body controls")
	click(Vector2(1372,349))
	if root.gui_get_focus_owner() is LineEdit:
		root.gui_get_focus_owner().text = "9"
		root.gui_release_focus()
	check(book.draft.lean==9.,"typed pose change reaches the draft")
	click(Vector2(268,751))
	check(e.beat==1 and not stage.playing and stage.phase==.25,"timeline diamond snaps to a passing pose")
	if not panel.sliders.has("lean"):
		quit(1)
		return
	panel.sliders.lean.value = 19.
	await frames(4)
	check(stage.rig._sample.lean==19. and book.draft.lean==9. and book.has_beat(1),"single pose changes without moving its neighbors")
	check(is_equal_approx(Accents.sample(book.draft,.125,1.).lean,14.) and Accents.sample(book.draft,.50,1.).lean==9.,"key interpolates smoothly")
	click(Vector2(1361,233))
	check(not book.has_beat(1) and not book.draft.keyed,"remove one pose key")
	click(panel._undo.get_global_rect().get_center())
	check(book.has_beat(1),"undo clear key")
	gesture(Vector2(351,751),Vector2(233,0))
	check(e.beat==-1 and stage.phase>.59 and stage.phase<.61 and not stage.playing,"scrubbing interpolates without recording a key")
	click(Vector2(1233,234))
	check(e.beat==2 and stage.phase==.5,"nearest key shortcut")
	click(Vector2(1366,173))
	panel.sliders.spread.value = 33.
	check(book.has_beat(2),"wing movement on the other plant")
	click(Vector2(387,686))
	await frames(3)
	check(stage.mode=="Stand" and stage.rig._pace==0. and e.beat==-1,"resting pose excludes walk accents")
	click(Vector2(572,686))
	await frames(3)
	check(stage.mode=="Run" and stage.rig._pace>8.,"run follows the field speed and scale")
	click(Vector2(489,685))
	click(Vector2(790,686))
	await frames(3)
	check(stage.playback==.25 and is_equal_approx(stage.rig._pace,studio.s.forward*.4/field.hero.SIZE),"walk matches Ctrl speed regardless of preview rate")
	mouse(Vector2(873,603),MOUSE_BUTTON_LEFT,true)
	await frames(3)
	check(stage.rig.gait==book.original and book.has_beat(2),"hold compare shows the untouched Griffin")
	mouse(Vector2(873,603),MOUSE_BUTTON_LEFT,false)
	await frames(3)
	check(stage.rig.gait==book.draft,"release compare restores edits")
	check(not FileAccess.file_exists(studio._walk_path),"preview does not save implicitly")
	click(Vector2(1332,762))
	var readback = e.Score.new(studio._walk_path)
	check(readback.draft==book.draft and readback.store.problem.is_empty(),"saving and reopening retains the keyed poses")
	click(Vector2(1064,117))
	click(Vector2(1064,754))
	check(book.draft==readback.draft,"revert comes back to last save")
	click(Vector2(1325,46))
	await frames(10)
	check(not studio.posing and not studio.editing and field.hero.clock>frozen and field.hero.griffin.gait==book.draft,"test button resumes the field with edited pose")
	Input.action_press("ui_up",.7)
	await frames(28)
	Input.action_release("ui_up")
	check(field.land.footprints._marks.any(func(m):return m.visible),"edited walk leaves talon tracks")
	key(KEY_F6)
	var parked: Vector3 = field.hero.position
	await frames(6)
	check(studio.posing and e.visible and field.hero.position==parked,"F6 returns to the same editor and pauses the field")
	key(KEY_F)
	key(KEY_SHIFT)
	key(KEY_R)
	click(panel._presets.Proud.get_global_rect().get_center())
	check(field.hero.position==parked and field.combo.stage==0 and field.hero.dodge==0. and field.hero.griffin.gait==readback.draft,"edits and combat controls stay isolated")
	key(KEY_F6)
	await frames(5)
	check(field.hero.griffin.gait.spread==36. and studio.weather.mix==weather and studio.s==camera,"in-session draft applies without changing weather or camera")
	key(KEY_R)
	key(KEY_F)
	await frames(24)
	check(field.target.hits==1,"Crystal Quill still connects with a custom guard")
	key(KEY_F2)
	click(Vector2(724,40))
	check(studio.posing,"open from the Movement Studio desk")
	key(KEY_ESCAPE)
	check(not studio.posing,"escape returns to play")
	var walk_path: String = studio._walk_path
	check(not FileAccess.file_exists(path) and not FileAccess.file_exists(studio.profile_path),"no legacy profile writes")
	key(KEY_F1)
	await frames(5)
	check(not game.studio_active and game.visible,"safely return to First Flame")
	if FileAccess.file_exists(walk_path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(walk_path))
	for child in game.get_children():
		if child is AudioStreamPlayer or child is AudioStreamPlayer3D:
			child.stop()
	game.queue_free()
	await frames(3)
	OS.delay_msec(140)
	quit(1 if failed else 0)
