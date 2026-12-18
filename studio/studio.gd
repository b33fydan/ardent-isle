extends Control

signal return_requested
const Tuning := preload("res://studio/tuning.gd")
const Profiles := preload("res://studio/profiles.gd")
const Desk := preload("res://studio/desk.gd")
var desk := Desk.new()
var hud := preload("res://studio/hud.gd").new()
var course := preload("res://studio/course.gd").new()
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
	profiles = Profiles.new(Tuning.defaults(), Tuning.ranges(), profile_path)
	s = profiles.current.duplicate()
	active_slot = profiles.active_slot
	if active_slot == "Flame":
		desk.tab = "Motion"
	# A one-time launch preview. Merely opening it doesn't write either setup.
	var args := OS.get_cmdline_user_args()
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
	course.lens.pitch = deg_to_rad(s.pitch)
	add_child(hud)
	hud.setup(self)
	course.practice.result.connect(func(label: String, _hurt: bool): hud.feedback(label))
	add_child(desk)
	desk.setup(self)
	_layout()
	hud.refresh()
	if preview_griffin:
		play()
	if not profiles.problem.is_empty():
		notice(profiles.problem)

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

func mode() -> String:
	if preview or _aim:
		return "Aim"
	return "Explore" if s.explore else "Combat"

func refresh_mode() -> void:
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
	s[key] = value
	if key == "pitch":
		course.lens.pitch = deg_to_rad(s.pitch)
	_changed()

func apply_setup(values: Dictionary) -> void:
	var pitch_changed: bool = values.pitch != s.pitch
	s = values.duplicate()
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
	apply_setup(Tuning.flame() if active_slot == "Flame" else Tuning.defaults())
	course.lens.reset(course.motor.position)
	course.lens.pitch = deg_to_rad(s.pitch)
	preview = false
	desk.select_tab("Motion" if active_slot == "Flame" else "Camera")
	notice("Studio defaults restored in " + active_slot)

func copy_setup() -> void:
	DisplayServer.clipboard_set(profiles.copy_text(s))
	notice("Copied setup " + active_slot + " as JSON")

func export_setup() -> void:
	var file := profiles.export_json(s)
	if file.is_empty():
		notice(profiles.problem)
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

func _panel(open: bool) -> void:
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
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	if return_requested.get_connections().is_empty():
		get_tree().change_scene_to_file("res://clearing.tscn")
	else:
		return_requested.emit()

func _notification(what: int) -> void:
	if not is_node_ready() or _leaving:
		return
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		_drag = MOUSE_BUTTON_NONE
		if not editing:
			_panel(true)
	if what == NOTIFICATION_WM_CLOSE_REQUEST:
		_leaving = true
		get_viewport().gui_release_focus()
		_flush()
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		for kind in ["AudioStreamPlayer", "AudioStreamPlayer3D"]:
			for node in get_tree().root.find_children("*", kind, true, false):
				node.stop()
		await get_tree().create_timer(.12).timeout
		get_tree().quit()

func _process(_dt: float) -> void:
	if _last_screen_size != get_window().size:
		_layout()
	if _dirty and Time.get_ticks_msec() >= _save_after:
		_flush()
	hud.queue_redraw()

func _typing() -> bool:
	return get_viewport().gui_get_focus_owner() is LineEdit

func _physics_process(dt: float) -> void:
	var movement := Vector2.ZERO
	var sprint := false
	if not _typing() and (DisplayServer.get_name() == "headless" or get_window().has_focus()):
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
	if event is InputEventKey and event.pressed and not event.echo:
		if _typing() and event.keycode not in [KEY_F1, KEY_F2]:
			if event.keycode == KEY_ESCAPE:
				get_viewport().gui_release_focus()
				get_viewport().set_input_as_handled()
			return
		match event.keycode:
			KEY_F1: leave()
			KEY_F2, KEY_TAB: _panel(not editing)
			KEY_ESCAPE:
				if editing: leave()
				else: _panel(true)
			KEY_SPACE: _jump = true
			KEY_CTRL: _dash = true
			KEY_SHIFT:
				if s.light:
					_dash = true
			KEY_F: _cast = true
			KEY_X: course.practice.refill()
			KEY_I: guide()
			KEY_H: hud.toggle()
			KEY_T:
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
			elif event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
				_cast = true
		elif not event.pressed and event.button_index == _drag:
			_drag = MOUSE_BUTTON_NONE

func _move_slider(key: String, change: float) -> void:
	var bar: HSlider = desk.sliders[key]
	bar.value = float(s[key]) + change

func _gui_input(event: InputEvent) -> void:
	if not editing or not event is InputEventMouseButton or not event.pressed or event.position.x >= output.size.x:
		return
	get_viewport().gui_release_focus()
	if event.button_index == MOUSE_BUTTON_RIGHT:
		_drag = MOUSE_BUTTON_RIGHT
	elif event.button_index in [MOUSE_BUTTON_LEFT,MOUSE_BUTTON_WHEEL_DOWN,MOUSE_BUTTON_WHEEL_UP]:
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
