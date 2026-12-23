extends Control

signal return_requested
const Tuning := preload("res://studio/tuning.gd")
const Profiles := preload("res://studio/profiles.gd")
const Desk := preload("res://studio/desk.gd")
const VillageWalk := preload("res://studio/village_walk.gd")
const QuillField := preload("res://studio/field/session.gd")
const WalkEditor := preload("res://studio/walk/editor.gd")
var walk_editor: WalkEditor
var walk_score: WalkEditor.Score
var _walk_path: String
var posing := false
var _foot_ik := true
var _low_step := true
var walk
var in_field: bool:
	get: return walk is QuillField
var desk := Desk.new()
var hud := preload("res://studio/hud.gd").new()
var course := preload("res://studio/course.gd").new()
var weather := preload("res://studio/weather/atmosphere.gd").new()
var viewport := SubViewport.new()
var output := TextureRect.new()
var profile_path := "user://movement_studio.json"
var profiles: Profiles
var s: Dictionary
var active_slot := "A"
var editing := true
var preview := false
var _dirty := false
var _save_after := 0
var _swap_confirm := 0
var _last_screen_size := Vector2i.ZERO
var _drag := MOUSE_BUTTON_NONE
var _drag_origin := Vector2.ZERO
var _drag_pixels := Vector2.ZERO
var _drag_prefix := ""
var _jump := false
var _dash := false
var _cast := false
var _aim := false
var _leaving := false

func _ready() -> void:
	var args := OS.get_cmdline_user_args()
	_walk_path = profile_path.get_basename()+"_walk.json"
	var to_field := "--field" in args and not get_tree().has_meta("field_studio_started")
	var combat := to_field and "--combat-01" in args
	if combat:
		# The pinned shot is read-only. Edits, slots and saved mixes belong to
		# this experiment, even when launching over an existing Studio profile.
		profile_path = profile_path.get_basename()+"_combat_01.json"
	profiles = Profiles.new(Tuning.defaults(), Tuning.ranges(), profile_path)
	s = profiles.current.duplicate()
	active_slot = profiles.active_slot
	if combat:
		s = JSON.parse_string(FileAccess.get_file_as_string(QuillField.COMBAT_PROFILE))
		active_slot = "A"
		if not FileAccess.file_exists(profile_path):
			profiles.slots.A = s.duplicate()
	if active_slot == "Flame":
		desk.tab = "Motion"
	# New machines start with the exported framing. Existing slots win.
	if to_field and not combat and not FileAccess.file_exists(profile_path):
		s = JSON.parse_string(FileAccess.get_file_as_string(QuillField.PROFILE))
	var preview_griffin := "--griffin" in args and ("--studio" in args or self == get_tree().current_scene) and not get_tree().has_meta("griffin_started")
	if preview_griffin:
		get_tree().set_meta("griffin_started", true)
		s.hero = "Griffin"
	get_tree().auto_accept_quit = false
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	# The arena has its own physics space, camera, and lighting. The host
	# encounter remains suspended exactly where the user pressed F2.
	viewport.own_world_3d = true
	viewport.gui_disable_input = true
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	viewport.msaa_3d = Viewport.MSAA_2X
	add_child(viewport)
	output.texture = viewport.get_texture()
	output.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	output.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(output)
	viewport.add_child(course)
	viewport.add_child(weather)
	var start_weather := to_field and "--weather" in args
	weather.configure(profile_path.get_basename()+"_weather.json",start_weather and not combat)
	if combat:
		weather.mix = JSON.parse_string(FileAccess.get_file_as_string(QuillField.COMBAT_RAIN))
	weather.bind(course,course.motor,course.lens)
	course.lens.pitch = deg_to_rad(s.pitch)
	add_child(hud)
	hud.setup(self)
	course.practice.result.connect(func(label: String, _hurt: bool): hud.feedback(label))
	add_child(desk)
	desk.setup(self)
	_layout()
	hud.refresh()
	if to_field:
		get_tree().set_meta("field_studio_started", true)
		set_village(true, true)
		if combat:
			play()
			if "--walk-studio" in args:
				open_walk_editor()
			else:
				notice("Combat 01    /    Rain at dusk    ·    F3 Weather    ·    F6 Walk Studio")
		elif start_weather:
			desk.select_tab("Weather")
			if not weather.store.problem.is_empty():
				notice(weather.store.problem)
		else:
			play()
	elif "--village" in args and not get_tree().has_meta("village_studio_started"):
		get_tree().set_meta("village_studio_started", true)
		set_village(true)
	elif preview_griffin:
		play()
	if not profiles.problem.is_empty():
		notice(profiles.problem)

func open_walk_editor() -> void:
	if posing or not in_field:
		return
	posing = true
	walk.combo.attack(false)
	get_viewport().gui_release_focus()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	viewport.process_mode = Node.PROCESS_MODE_DISABLED
	viewport.render_target_update_mode = SubViewport.UPDATE_DISABLED
	output.hide()
	desk.hide()
	hud.hide()
	if not walk_editor:
		walk_editor = WalkEditor.new()
		add_child(walk_editor)
		walk_editor.setup(walk_score)
		walk_editor.test_requested.connect(_test_walk)
	walk_editor.stage.speed = s.forward
	walk_editor.set_ik(_foot_ik)
	walk_editor.set_low_step(_low_step)
	walk_editor.process_mode = Node.PROCESS_MODE_INHERIT
	walk_editor.show()

func _test_walk() -> void:
	posing = false
	_foot_ik = walk_editor.stage.rig.foot_ik.enabled
	walk.hero.griffin.foot_ik.enabled = _foot_ik
	_low_step = walk_editor.low_step
	walk.hero.griffin.low_step = _low_step
	walk_editor.hide()
	walk_editor.process_mode = Node.PROCESS_MODE_DISABLED
	viewport.process_mode = Node.PROCESS_MODE_INHERIT
	viewport.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	walk.hero.griffin.gait = walk_score.draft.duplicate()
	output.show()
	hud.show()
	play()
	notice("Ctrl + WASD   Walk    ·    F6   Walk Studio    ·    F7   Foot IK    ·    F8   Low step " + ("on" if _low_step else "off"))

func _layout() -> void:
	_last_screen_size = get_window().size
	var view := size
	if editing:
		view.x -= Desk.WIDTH
	desk.position = Vector2(view.x,0)
	desk.visible = editing
	output.size = view
	hud.size = view
	var scale_factor := minf(_last_screen_size.x / size.x, _last_screen_size.y / size.y)
	viewport.size = Vector2i((view * scale_factor).round()).max(Vector2i(2,2))
	viewport.size_2d_override = Vector2i(view) if walk else Vector2i.ZERO
	viewport.size_2d_override_stretch = walk != null
	if walk:
		walk.overlay.desk_open = editing

func set_village(active: bool, field := false) -> void:
	if active == (walk != null) and in_field == field:
		return
	get_viewport().gui_release_focus()
	_drag = MOUSE_BUTTON_NONE
	_aim = false
	preview = false
	_jump = false
	_dash = false
	_cast = false
	# Keep the practice run intact. Only one 3D scene is ever attached.
	weather.unbind()
	if walk:
		walk.silence()
		viewport.remove_child(walk)
		walk.queue_free()
		walk = null
	else:
		viewport.remove_child(course)
	viewport.audio_listener_enable_3d = active
	if active:
		walk = QuillField.new() if field else VillageWalk.new()
		viewport.add_child(walk)
		if field:
			if not walk_score:
				walk_score = WalkEditor.Score.new(_walk_path)
			walk.hero.griffin.gait = walk_score.draft.duplicate()
			walk.hero.griffin.foot_ik.enabled = _foot_ik
			walk.hero.griffin.low_step = _low_step
		_configure_walk()
		walk.visit("Cottage")
		walk.hud.visible = hud.show_details
		weather.bind(walk,walk.hero,walk.hero.camera)
	else:
		viewport.add_child(course)
		course.lens.make_current()
		weather.bind(course,course.motor,course.lens)
	hud.field.visible = not active and hud.show_details
	hud.until = 0
	_layout()
	if desk.tab=="Weather":
		desk.select_tab("Weather")
	else:
		desk.select_tab("Camera" if active else ("Motion" if s.light else "Camera"))

func _exit_tree() -> void:
	if is_instance_valid(course) and not course.get_parent():
		course.free()

func visit(stop: String) -> void:
	get_viewport().gui_release_focus()
	walk.visit(stop)
	desk.refresh()

func _configure_walk() -> void:
	walk.hero.setup = s
	walk.hero.motion.configure(s)

func camera_value(key: String) -> float:
	if walk:
		for i in Tuning.VILLAGE.size():
			if Tuning.VILLAGE[i][0] == key:
				return walk.hero.village_camera.value(i,s)
	return s[key]

func select_shot(fixed: bool) -> void:
	walk.hero.view.look.y = 0.
	walk.hero.village_camera.enabled = true
	walk.hero.village_camera.listening = false
	adjust("village_fixed", fixed)
	desk.refresh()

func pin_shot() -> void:
	s.village_lateral = walk.hero.village_camera.lateral
	for i in Tuning.VILLAGE.size():
		s[Tuning.VILLAGE[i][0]] = walk.hero.village_camera.value(i,s)
	select_shot(true)
	notice("Current framing saved as your fixed shot")

func reset_shot() -> void:
	if s.village_fixed:
		s.village_lateral = 1.22
	for row in Tuning.VILLAGE:
		if s.village_fixed:
			s[row[0]] = row[5]
		else:
			s[row[0] + "_trim"] = 0.
	select_shot(s.village_fixed)
	notice("Fixed shot reset" if s.village_fixed else "Original village route restored")

func mode() -> String:
	if preview or _aim:
		return "Aim"
	if walk:
		return "Fixed" if s.village_fixed else "Route"
	return "Explore" if s.explore else "Combat"

func refresh_mode() -> void:
	if walk:
		walk.overlay.preview_card = editing and desk.tab in ["HUD", "Guide"]
		if editing and desk.tab == "Camera":
			walk.hero.view.look.y = 0.
	desk.refresh()
	hud.refresh()

func choose_mode(which: String) -> void:
	preview = which == "Aim"
	if not preview:
		adjust("explore", which == "Explore")
	desk.select_tab("Aim" if preview else "Camera")

func toggle_preview() -> void:
	preview = not preview
	refresh_mode()

func swap() -> void:
	if walk:
		walk.hero.view.swap()
		return
	var key := Tuning.prefix(s.explore, preview or _aim) + "offset"
	adjust(key, -float(s[key]))
	desk.refresh()
	if is_zero_approx(s[key]):
		notice("Camera centered  ·  Adjust the offset to swap sides")

func invert() -> void:
	adjust("invert_y", not s.invert_y)
	desk.refresh()

func set_hero(hero: String) -> void:
	adjust("hero", hero)
	desk.refresh()

func _changed() -> void:
	profiles.active_slot = active_slot
	profiles.current = s
	profiles.slots[active_slot] = s.duplicate()
	_dirty = true
	_save_after = Time.get_ticks_msec() + 550
	_swap_confirm = 0

func adjust(key: String, value: Variant) -> void:
	if walk:
		for i in Tuning.VILLAGE.size():
			if Tuning.VILLAGE[i][0] == key:
				var rig = walk.hero.village_camera
				if s.village_fixed:
					s[key] = value
				else:
					s[key + "_trim"] = value - rig.base[i]
				if key == "village_angle":
					walk.hero.view.look.y = 0.
				rig.enabled = true
				rig.listening = false
				_changed()
				return
	s[key] = value
	if walk:
		_configure_walk()
	if key == "pitch":
		course.lens.pitch = deg_to_rad(s.pitch)
	_changed()

func apply_setup(values: Dictionary) -> void:
	var pitch_changed: bool = values.pitch != s.pitch
	s = values.duplicate()
	if walk:
		_configure_walk()
		walk.hero.view.look.y = 0.
	if pitch_changed:
		course.lens.pitch = deg_to_rad(s.pitch)
	_changed()
	desk.rebuild()
	hud.refresh()

func switch_slot(letter: String) -> void:
	if letter == active_slot or not profiles.slots.has(letter):
		return
	get_viewport().gui_release_focus()
	active_slot = letter
	apply_setup(profiles.slots[letter])
	notice("Setup " + letter)

func clone_slot() -> void:
	var other := "A" if active_slot == "B" else "B"
	if _swap_confirm < Time.get_ticks_msec():
		notice("Press again to replace setup " + other)
		_swap_confirm = Time.get_ticks_msec() + 3000
		return
	_swap_confirm = 0
	if profiles.store_slot(other,s):
		notice("Copied setup %s to %s" % [active_slot,other])
	else:
		notice(profiles.problem)

func restore_defaults() -> void:
	if desk.tab=="Weather":
		set_weather("")
		notice("Original scene lighting restored")
		return
	if walk and desk.tab == "Camera":
		reset_shot()
		return
	apply_setup(Tuning.flame() if active_slot == "Flame" else Tuning.defaults())
	if not walk:
		course.lens.reset(course.motor.position)
	course.lens.pitch = deg_to_rad(s.pitch)
	preview = false
	desk.select_tab("Motion" if active_slot == "Flame" else "Camera")
	notice("Studio defaults restored in " + active_slot)

func copy_setup() -> void:
	if desk.tab=="Weather":
		DisplayServer.clipboard_set(weather.store.copy_text(weather.mix))
		notice("Copied weather mix as JSON")
		return
	DisplayServer.clipboard_set(profiles.copy_text(s))
	notice("Copied setup " + active_slot + " as JSON")

func export_setup() -> void:
	var weather_page := desk.tab=="Weather"
	var file := weather.store.export_json(weather.mix,"weather") if weather_page else profiles.export_json(s)
	if file.is_empty():
		notice(weather.store.problem if weather_page else profiles.problem)
	else:
		notice("Exported  " + file.get_file())
		OS.shell_show_in_file_manager(file)

func _flush() -> void:
	if not _dirty:
		return
	_dirty = false
	if not profiles.persist():
		notice(profiles.problem)

func notice(text: String) -> void:
	hud.notice(text)

func respawn() -> void:
	if walk:
		visit("Cottage")
		return
	_jump = false
	_dash = false
	_cast = false
	course.reset()
	course.lens.pitch = deg_to_rad(s.pitch)
	notice("Back at the start line")

func guide() -> void:
	if not hud.show_details:
		hud.toggle()
	if not editing:
		_panel(true)
		if desk.tab == "Guide":
			return
	desk.select_tab("HUD" if desk.tab == "Guide" else "Guide")

func play() -> void:
	_panel(false)

func set_weather(title: String) -> void:
	weather.preset(title)
	desk.refresh()

func weather_panel() -> void:
	if not editing:
		_panel(true)
	desk.select_tab("Weather")

func cycle_weather() -> void:
	var choices: Array = weather.RECIPES.keys()
	var next: String = choices[(choices.find(weather.recipe)+1)%choices.size()]
	set_weather(next)
	notice("Weather    /    "+next+"    ·    F3 to edit")

func _panel(open: bool) -> void:
	if in_field:
		walk.combo.attack(false)
	get_viewport().gui_release_focus()
	editing = open
	_drag = MOUSE_BUTTON_NONE
	_aim = false
	preview = editing and desk.tab == "Aim"
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if editing else Input.MOUSE_MODE_CAPTURED
	_layout()
	refresh_mode()

func leave() -> void:
	if _leaving:
		return
	_leaving = true
	get_viewport().gui_release_focus()
	_flush()
	if walk:
		walk.silence()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	if return_requested.get_connections().is_empty():
		get_tree().change_scene_to_file("res://clearing.tscn")
	else:
		return_requested.emit()

func _notification(what: int) -> void:
	if not is_node_ready() or _leaving:
		return
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		if posing:
			return
		if in_field:
			walk.combo.attack(false)
		_drag = MOUSE_BUTTON_NONE
		if not editing:
			_panel(true)
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		_leaving = true
		get_viewport().gui_release_focus()
		_flush()
		if walk:
			walk.silence()
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		for kind in ["AudioStreamPlayer", "AudioStreamPlayer3D"]:
			for node in get_tree().root.find_children("*", kind, true, false):
				node.stop()
		await get_tree().create_timer(.12).timeout
		get_tree().quit()

func _process(_dt: float) -> void:
	if not posing and _last_screen_size != get_window().size:
		_layout()
	if _dirty and Time.get_ticks_msec() >= _save_after:
		_flush()
	hud.queue_redraw()

func _typing() -> bool:
	return get_viewport().gui_get_focus_owner() is LineEdit

func _physics_process(dt: float) -> void:
	if posing:
		return
	var movement := Vector2.ZERO
	var sprint := false
	var can_move := not _typing() and (DisplayServer.get_name() == "headless" or get_window().has_focus())
	if walk:
		walk.hero.frozen = not can_move
		walk.hero.focus = can_move and (preview or _aim)
		return
	if can_move:
		movement = Input.get_vector("ui_left","ui_right","ui_up","ui_down")
		movement.x += int(Input.is_physical_key_pressed(KEY_D)) - int(Input.is_physical_key_pressed(KEY_A))
		movement.y += int(Input.is_physical_key_pressed(KEY_S)) - int(Input.is_physical_key_pressed(KEY_W))
		sprint = Input.is_key_pressed(KEY_SHIFT)
	course.advance(dt,s,movement,preview or _aim,sprint,_jump,_dash,_cast)
	_jump = false
	_dash = false
	_cast = false

func _input(event: InputEvent) -> void:
	if _leaving:
		return
	if posing:
		if event is InputEventKey and walk_editor.handle_key(event):
			get_viewport().set_input_as_handled()
		return
	if in_field and event is InputEventKey and event.keycode == KEY_F and not event.pressed:
		walk.combo.attack(false)
	if event is InputEventKey and event.pressed and not event.echo:
		if _typing() and event.keycode not in [KEY_F1, KEY_F2, KEY_F3]:
			if event.keycode == KEY_ESCAPE:
				get_viewport().gui_release_focus()
				get_viewport().set_input_as_handled()
			return
		if walk and walk.handle_key(event):
			get_viewport().set_input_as_handled()
			return
		match event.keycode:
			KEY_V: set_village(not walk or in_field)
			KEY_G: set_village(not in_field, not in_field)
			KEY_F1: leave()
			KEY_F3: weather_panel()
			KEY_F6: open_walk_editor()
			KEY_F7:
				if not in_field:
					return
				_foot_ik = not _foot_ik
				walk.hero.griffin.foot_ik.enabled = _foot_ik
				notice("Foot IK    /    " + ("On" if _foot_ik else "Off") + "    ·    F7 to compare")
			KEY_F8:
				if not in_field:
					return
				_low_step = not _low_step
				walk.hero.griffin.low_step = _low_step
				notice("Low step    /    " + ("On" if _low_step else "Off") + "    ·    Ctrl + WASD to walk    ·    F8 to compare")
			KEY_F4:
				if event.alt_pressed:
					return
				cycle_weather()
			KEY_F5:
				if not in_field:
					return
				if weather.mix.rain > 0.:
					walk.toggle_rain_shadows()
					notice("Rain shadows    /    "+walk.shadow_label()+"    ·    F5 to compare")
				else:
					notice("F3    /    Add rain to compare shadow filters")
			KEY_F2, KEY_TAB: _panel(not editing)
			KEY_ESCAPE:
				if editing: leave()
				else: _panel(true)
			KEY_SPACE: _jump = true
			KEY_CTRL:
				if not walk:
					_dash = true
			KEY_SHIFT:
				if s.light:
					_dash = true
			KEY_F: _cast = true
			KEY_X: course.practice.refill()
			KEY_I: guide()
			KEY_H: hud.toggle()
			KEY_T:
				if walk:
					return
				var drill = course.practice
				drill.set_pressure(not drill.pressure)
				if not hud.show_details:
					hud.toggle()
				hud.feedback("Timing drill    /    Watch the ring" if drill.pressure else "Free practice")
			KEY_3: switch_slot("Flame")
			KEY_Q: swap()
			KEY_R: respawn()
			KEY_E: choose_mode("Combat" if s.explore else "Explore")
			KEY_1: switch_slot("A")
			KEY_2: switch_slot("B")
			_: return
		get_viewport().set_input_as_handled()
	if event is InputEventMouseMotion:
		if walk:
			if not editing or _drag == MOUSE_BUTTON_RIGHT:
				walk.hero.village_camera.listening = false
				if editing and desk.tab == "Camera" and walk.hero.village_camera.enabled:
					walk.hero.orbit(Vector2(event.screen_relative.x,0))
					_drag_pixels += event.screen_relative
					var pitch_delta: float = _drag_pixels.y * s.sensitivity * (-1 if s.invert_y else 1)
					desk.sliders.village_angle.value = _drag_origin.y + pitch_delta
				else:
					walk.hero.orbit(event.screen_relative)
			elif _drag == MOUSE_BUTTON_LEFT and desk.tab == "Camera":
				_move_slider("village_height", event.relative.y * .01)
			return
		if not editing or _drag == MOUSE_BUTTON_RIGHT:
			course.lens.orbit(event.screen_relative, s)
		elif _drag == MOUSE_BUTTON_LEFT:
			if desk.tab not in ["Camera","Aim"] or _drag_prefix != Tuning.prefix(s.explore, preview):
				_drag = MOUSE_BUTTON_NONE
				return
			var at := course.motor.position + Vector3.UP * 1.4
			_drag_pixels += event.relative
			var frame := _drag_origin + course.lens.frame_shift(_drag_pixels, at, output.size.y)
			desk.sliders[_drag_prefix+"offset"].value = frame.x
			desk.sliders[_drag_prefix+"height"].value = frame.y
	if event is InputEventMouseButton:
		if not editing:
			if event.button_index == MOUSE_BUTTON_RIGHT:
				_aim = event.pressed
			elif event.button_index == MOUSE_BUTTON_LEFT and in_field:
				walk.combo.attack(event.pressed)
			elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
				if walk:
					walk._launch(walk.aim_point(), false)
				else:
					_cast = true
		elif not event.pressed and event.button_index == _drag:
			_drag = MOUSE_BUTTON_NONE

func _move_slider(key: String, change: float) -> void:
	var bar: HSlider = desk.sliders[key]
	bar.value = camera_value(key) + change

func _gui_input(event: InputEvent) -> void:
	if posing or not editing or not event is InputEventMouseButton or not event.pressed or event.position.x >= output.size.x:
		return
	get_viewport().gui_release_focus()
	if event.button_index == MOUSE_BUTTON_RIGHT:
		_drag = MOUSE_BUTTON_RIGHT
		if walk:
			_drag_origin.y = camera_value("village_angle")
			_drag_pixels = Vector2.ZERO
	elif event.button_index in [MOUSE_BUTTON_LEFT,MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_UP]:
		if walk:
			if desk.tab != "Camera":
				desk.select_tab("Camera")
			if event.button_index == MOUSE_BUTTON_LEFT:
				_drag = MOUSE_BUTTON_LEFT
			else:
				_move_slider("village_distance", .25 if event.button_index == MOUSE_BUTTON_WHEEL_DOWN else -.25)
			accept_event()
			return
		if desk.tab not in ["Camera","Aim"]:
			desk.select_tab("Aim" if preview else "Camera")
		if desk.tab == "Aim" and not preview:
			desk.select_tab("Camera")
		if event.button_index == MOUSE_BUTTON_LEFT:
			_drag = MOUSE_BUTTON_LEFT
			_drag_prefix = Tuning.prefix(s.explore, preview)
			_drag_origin = Vector2(s[_drag_prefix+"offset"],s[_drag_prefix+"height"])
			_drag_pixels = Vector2.ZERO
		else:
			var key := Tuning.prefix(s.explore, preview) + "distance"
			_move_slider(key, .25 if event.button_index == MOUSE_BUTTON_WHEEL_DOWN else -.25)
	accept_event()
