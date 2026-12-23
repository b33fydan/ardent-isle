extends Control

const UI := preload("res://studio/ui.gd")
const Tuning := preload("res://studio/tuning.gd")
const WIDTH := 426
const TABS := ["Camera", "Motion", "Jump", "Dodge", "Aim", "HUD", "Weather"]
const TAB_X := [0, 62, 121, 168, 221, 258, 300, 378]
const Mixer := preload("res://studio/weather/panel.gd")
var mixer: Mixer
var _sample_start := 0
var _draws := 0
var host
var tab := "Camera"
var sliders := {}
var fields := {}
var tabs := {}
var slots := {}
var _content := Control.new()
var _name: LineEdit
var _list: ItemList
var _confirm := ""
var _clone: Button
var _heroes := {}
var _stops := {}
var _hero_label: Label
var _defaults: Button
var _route: Button
var _fixed: Button
var _shot_tip: Label
var _place := ""
var _presets: Button
var _save: Button
var _invert: Button
var _detail: Label
var _plates: Button
var _radar: Button
var _marker: ColorRect
var _context: Label
var _thumb: Texture2D

func setup(parent) -> void:
	host = parent
	process_priority = 2
	size = Vector2(WIDTH, 810)
	UI.line(self, Rect2(0,0,WIDTH,810), UI.PANEL)
	UI.line(self, Rect2(0,0,1,810))
	UI.label(self, "A R D E N T   I S L E", Rect2(24,16,244,18), 12, UI.GOLD, true)
	UI.label(self, "Movement Studio", Rect2(23,35,260,37), 25, UI.LIGHT, true)
	var play := UI.button(self, "Play    F2", Rect2(289,22,113,44), host.play, "Hide the desk and capture the mouse", 16)
	UI.style(play, false, true)
	UI.line(self, Rect2(24,85,378,1))
	slots.Flame = UI.button(self, "Flame", Rect2(24,102,76,36), host.switch_slot.bind("Flame"), "First Flame movement   [3]")
	slots.A = UI.button(self, "A", Rect2(105,102,43,36), host.switch_slot.bind("A"), "Live setup A   [1]")
	slots.B = UI.button(self, "B", Rect2(153,102,43,36), host.switch_slot.bind("B"), "Live setup B   [2]")
	_clone = UI.button(self, "→ B", Rect2(201,102,60,36), host.clone_slot, "Copy the active setup into the other slot")
	_presets = UI.button(self, "Presets", Rect2(272,102,76,36), show_presets, "Save, load or manage named presets")
	_save = UI.button(self, "+", Rect2(352,102,50,36), new_preset, "Save as a named preset", 20)
	for i in TABS.size():
		var label: String = TABS[i]
		var btn := UI.button(self, label, Rect2(24+TAB_X[i],155,TAB_X[i+1]-TAB_X[i]-2,43), select_tab.bind(label), "Mix weather    F3" if label=="Weather" else "", 13)
		btn.add_theme_stylebox_override("normal", UI.box(UI.CLEAR))
		tabs[label] = btn
	UI.line(self, Rect2(24,198,378,1))
	_marker = UI.line(self, Rect2(24,197,93,3), UI.GOLD)
	UI.place(self, _content, Rect2(24,212,378,439))
	UI.line(self, Rect2(24,654,378,1))
	_hero_label = UI.label(self, "Hero", Rect2(24,665,68,36), 15, UI.MUTED)
	var hints := ["Griffin with the Crystal Quill", "Original studio falcon", "Original First Flame hero"]
	for i in Tuning.HEROES.size():
		var hero: String = Tuning.HEROES[i]
		_heroes[hero] = UI.button(self, hero, Rect2(92+105*i,666,100,36), host.set_hero.bind(hero), hints[i])
	var places: Array = host.VillageWalk.STOPS.keys()
	for i in places.size():
		var stop: String = places[i]
		_stops[stop] = UI.button(self, stop, Rect2(92+105*i,666,100,36), host.visit.bind(stop), "Walk from the " + stop.to_lower())
	_context = UI.label(self, "", Rect2(24,708,378,26), 13, UI.MUTED)
	_defaults = UI.button(self, "Defaults", Rect2(24,745,106,41), host.restore_defaults)
	UI.button(self, "Copy JSON", Rect2(137,745,126,41), host.copy_setup, "Copy these values to paste into a prompt")
	UI.button(self, "Export file", Rect2(270,745,132,41), host.export_setup, "Write a new JSON file and show it in its folder")
	_thumb = _make_thumb()
	rebuild()

func _make_thumb() -> ImageTexture:
	var image := Image.create_empty(16,16,false,Image.FORMAT_RGBA8)
	for x in 16:
		for y in 16:
			var r := Vector2(x-7.5,y-7.5).length()
			var ink := UI.PANEL if r < 2.5 else UI.GOLD
			ink.a = 1. - smoothstep(6.,7.3,r)
			image.set_pixel(x,y,ink)
	return ImageTexture.create_from_image(image)

func refresh() -> void:
	var village: bool = host.walk != null
	var framing := village and tab == "Camera"
	_hero_label.text = "Go to" if village else "Hero"
	_defaults.text = "Reset lens" if framing else "Defaults"
	_defaults.tooltip_text = "Reset just this camera mode" if framing else "Reset this setup to the original Studio values"
	for control in [slots.Flame,slots.A,slots.B,_clone,_presets,_save]:
		control.visible = tab!="Weather"
	if tab=="Weather":
		mixer.refresh()
		_defaults.text = "Original"
		_defaults.tooltip_text = "Restore the scene lighting and clear weather"
	for key in _stops:
		_stops[key].visible = village
		_stops[key].text = host.QuillField.LABELS[key] if host.in_field else key
		_stops[key].tooltip_text = "Go to " + _stops[key].text.to_lower()
	if village:
		_place = ""
		follow_shot()
	for key in slots:
		UI.style(slots[key], host.active_slot == key)
	_clone.text = "→ A" if host.active_slot == "B" else "→ B"
	_info()
	if tab == "HUD":
		UI.style(_plates, host.s.plates)
		UI.style(_radar, host.s.radar)
	for hero in _heroes:
		_heroes[hero].visible = not village
		UI.style(_heroes[hero], host.s.hero == hero)
	UI.style(_presets, tab == "Presets")
	if framing:
		UI.style(_route, not host.s.village_fixed)
		UI.style(_fixed, host.s.village_fixed)
		_shot_tip.text = ("Keep these four values along the entire walk." if host.s.village_fixed else "Adjust the framing along the whole route.")
	elif tab == "Camera":
		UI.style(_invert, host.s.invert_y)
		_invert.text = "Invert Y    " + ("On" if host.s.invert_y else "Off")
	for key in sliders:
		sliders[key].set_value_no_signal(host.camera_value(key))
		_update_number(key)
	var count: int = host.profiles.presets.size()
	_context.text = "%s    /    %s    /    %d saved preset%s" % ["Griffin" if village else ("First Flame" if host.s.light else "Classic"), host.mode(), count, "" if count == 1 else "s"]
	if tab=="Weather":
		_context.text = "F4   Next mix    /    F2   Play    /    Measuring…"
		_sample_start = 0

func _process(_delta: float) -> void:
	# After the Explorer has calculated this frame's shot, sync the readouts.
	if is_visible_in_tree() and tab=="Weather":
		var now := Time.get_ticks_usec()
		if _sample_start==0:
			_sample_start = now
			_draws = 0
		else:
			_draws += 1
			if now-_sample_start>=500000:
				var frame_ms := (now-_sample_start)*.001/_draws
				_context.text = "F4   Next mix    /    F2   Play    /    %d FPS    ·    %.1f ms" % [roundi(1000./frame_ms),frame_ms]
				_sample_start = now
				_draws = 0
	if is_visible_in_tree() and host.walk:
		follow_shot()

func follow_shot() -> void:
	var location: String = host.walk.area()
	if _place != location:
		_place = location
		for place in _stops:
			UI.style(_stops[place], place == _place)
	if tab != "Camera":
		return
	for key in sliders:
		var value: float = host.camera_value(key)
		sliders[key].set_value_no_signal(value)
		_update_number(key)

func _update_number(key: String) -> void:
	var entry: LineEdit = fields[key]
	if not entry.has_focus():
		entry.text = str(int(host.s[key])) if key == "pips" else String.num(host.camera_value(key), 2) + entry.get_meta("unit")

func select_tab(which: String) -> void:
	tab = which
	if which == "Aim":
		host.preview = true
	elif which in ["Camera","Weather"] or host.walk:
		host.preview = false
	rebuild()
	host.refresh_mode()

func rebuild() -> void:
	get_viewport().gui_release_focus()
	sliders.clear()
	fields.clear()
	for child in _content.get_children():
		_content.remove_child(child)
		child.queue_free()
	var active := "HUD" if tab == "Guide" else tab
	for key in tabs:
		tabs[key].add_theme_color_override("font_color", UI.GOLD if active == key else UI.MUTED)
	_marker.visible = tab != "Presets"
	_detail = null
	if _marker.visible:
		var index := TABS.find(active)
		_marker.position.x = 24 + TAB_X[index]
		_marker.size.x = TAB_X[index+1] - TAB_X[index] - 2
	if tab == "Weather":
		mixer = Mixer.new()
		UI.place(_content,mixer,Rect2(0,0,378,436))
		mixer.setup(host,_thumb)
	elif tab == "Presets":
		_preset_page()
	elif host.walk and tab == "Camera":
		_village_camera()
	elif tab == "Guide":
		_guide_page()
	else:
		var rows := Tuning.rows(tab, host.s.explore, host.s.light or host.walk != null)
		for i in rows.size():
			_add_slider(rows[i], i * (47 if tab == "Camera" else 53))
		match tab:
			"Camera":
				_invert = UI.button(_content, "", Rect2(0,382,169,38), host.invert)
				UI.button(_content, "Swap shoulder    Q", Rect2(177,382,201,38), host.swap)
			"Aim":
				UI.button(_content, "Toggle aim preview", Rect2(0,382,189,38), host.toggle_preview)
				UI.button(_content, "Swap shoulder    Q", Rect2(197,382,181,38), host.swap)
			"Motion", "Jump", "Dodge":
				var y := rows.size() * 53 + 8
				UI.line(_content, Rect2(0,y,378,1))
				_detail = UI.label(_content, "", Rect2(1,y+8,378,32),15,UI.JADE,true)
				var flame: bool = host.s.light or host.walk != null
				var tip := "Hold W to run. Tap Shift for a sidestep." if flame else "Hold Shift to sprint. Press Ctrl to dodge."
				if tab == "Jump":
					tip = "Press Space during a dodge to jump on exit." if flame else "Try the stepping stones on the left."
				if tab == "Dodge":
					tip = "Hold W through Shift to keep moving forward.\nUse A or D to choose a side." if flame else "Use Ctrl to dash in your movement direction."
				UI.label(_content, tip, Rect2(1,y+38,378,52),15,UI.MUTED)
			"HUD":
				_plates = UI.button(_content, "Target plates", Rect2(0,380,133,38), _toggle.bind("plates"))
				_radar = UI.button(_content, "Radar in Play", Rect2(140,380,130,38), _toggle.bind("radar"))
				UI.button(_content, "Guide   I", Rect2(277,380,101,38), host.guide)
	refresh()

func _village_camera() -> void:
	_route = UI.button(_content, "Follow route", Rect2(0,1,185,37), host.select_shot.bind(false), "Adjust the moving cinematic camera")
	_fixed = UI.button(_content, "Fixed shot", Rect2(193,1,185,37), host.select_shot.bind(true), "Recall your fixed framing")
	for i in Tuning.VILLAGE.size():
		_add_slider(Tuning.VILLAGE[i], 54 + i*56)
	_shot_tip = UI.label(_content, "", Rect2(0,275,378,28), 14, UI.JADE)
	UI.button(_content, "Pin this view", Rect2(0,317,185,37), host.pin_shot, "Copy the four route values to Fixed shot")
	UI.button(_content, "Swap shoulder   Q", Rect2(193,317,185,37), host.swap)
	UI.label(_content,"Drag for height. Right-drag to turn and tilt.\nScroll for distance. Press C for shoulder view.",Rect2(0,367,378,51),14,UI.MUTED)

func _guide_page() -> void:
	UI.label(_content, "Reading the HUD", Rect2(0,0,230,36), 19,UI.LIGHT,true)
	UI.button(_content, "HUD settings", Rect2(242,0,136,36), select_tab.bind("HUD"))
	var notes := [
		["Armor and health", "White segments absorb hits first. The teal bar\nshows health. Exact values sit at top right.", UI.JADE],
		["Quill charges", "The upper number counts casts left. The lower\none is your reserve. X refills from it.", UI.GOLD],
		["Reticle and abilities", "Amber shows charges. White tracks the refill.\nLeap and Dodge brighten when ready.", UI.LIGHT],
		["Practice targets", "Break white armor, then hit the center for 50.\nThe radar in Play shows direction and range.", Color("#d8a8ff")],
		["T   Timing drill", "Leap or move sideways before the ring fills.\nR resets the drill, all targets and your armor.", Color("#ff9982")],
	]
	if host.in_field:
		notes = [
			["Crystal Quill", "Tap F or left-click in Play for a single cut.\nTap three times or hold to finish the chain.", UI.JADE],
			["Crosscut  /  Backhand  /  Rising slice", "Each mark lights on contact. The third cut\nlifts the straw sentry off its stand.", UI.GOLD],
			["Straw sentry", "The counter shows hits. The sentry never dies.\nPress R to reset and stand within reach.", UI.LIGHT],
			["Footwork", "Space leaps. Shift breaks out of a swing.\nHold Ctrl to walk and use Q to swap shoulders.", Color("#d8a8ff")],
			["Field camera", "Press C for the close view. Use the Camera tab\nto tune the moving shot or pin a fixed view.", Color("#ff9982")],
		]
	for i in notes.size():
		var y := 51 + i * 77
		UI.line(_content, Rect2(0,y+3,3,15), notes[i][2])
		UI.label(_content, notes[i][0], Rect2(12,y,360,21),15,notes[i][2],true)
		UI.label(_content, notes[i][1], Rect2(12,y+21,365,45),15,UI.LIGHT)

func _toggle(key: String) -> void:
	host.adjust(key, not host.s[key])
	refresh()

func _info() -> void:
	if not _detail:
		return
	var s: Dictionary = host.s
	var flame := bool(s.light) or host.walk != null
	match tab:
		"Motion":
			var pace: float = s.forward if flame else s.walk
			_detail.text = "Full speed in %.2f s    /    Stop in %.2f s" % [pace / s.accel, pace / s.brake]
		"Jump":
			# Integrate using the same fixed step as the character on a flat floor.
			var dt := 1. / Engine.physics_ticks_per_second
			var up: float = s.launch if flame else sqrt(2. * s.jump * s.gravity) - .5 * s.gravity * dt
			var ticks := 0
			var height := 0.
			var apex := 0.
			while ticks == 0 or height > 0.:
				ticks += 1
				height += up * dt
				apex = maxf(apex, height)
				up = Tuning.Handling.fall(up, dt, s.gravity, s.fall if flame else s.gravity)
			_detail.text = "Apex %.2f m    /    Air time %.2f s" % [apex, ticks * dt]
		"Dodge":
			_detail.text = "Ready again in %.2f s" % [s.dodge_time + (s.recovery if flame else .24)]

func _add_slider(row: Array, y: int) -> void:
	var key: String = row[0]
	UI.label(_content, row[1], Rect2(1,y,255,25), 15)
	var number := UI.field(_content, Rect2(283,y,95,26))
	number.alignment = HORIZONTAL_ALIGNMENT_CENTER
	number.set_meta("unit", row[6])
	number.add_theme_font_size_override("font_size", 14)
	number.add_theme_color_override("font_color", UI.GOLD)
	number.add_theme_stylebox_override("normal", UI.box(UI.FIELD,4))
	number.tooltip_text = "Click to type a value"
	fields[key] = number
	var bar := HSlider.new()
	bar.min_value = row[2]
	bar.max_value = row[3]
	bar.step = row[4]
	bar.value = host.camera_value(key)
	bar.focus_mode = Control.FOCUS_NONE
	bar.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	bar.add_theme_icon_override("grabber", _thumb)
	bar.add_theme_icon_override("grabber_highlight", _thumb)
	for part in ["slider","grabber_area","grabber_area_highlight"]:
		var style := UI.box(UI.BORDER if part == "slider" else UI.GOLD, 2)
		style.content_margin_top = 2.
		style.content_margin_bottom = 2.
		bar.add_theme_stylebox_override(part, style)
	UI.place(_content, bar, Rect2(0,y+25,378,22))
	sliders[key] = bar
	if key == "card_idle":
		var overlay = host.walk.overlay if host.walk else host.hud.field
		bar.drag_started.connect(func(): overlay.preview_idle = true)
		bar.drag_ended.connect(func(_changed): overlay.preview_idle = false)
	bar.value_changed.connect(func(value):
		host.adjust(key, value)
		_info()
		_update_number(key))
	number.focus_entered.connect(func():
		number.text = String.num(host.camera_value(key), 2)
		number.select_all.call_deferred())
	number.focus_exited.connect(func():
		if number.text.is_valid_float() and is_finite(number.text.to_float()):
			bar.value = number.text.to_float()
		_update_number(key))

func show_presets() -> void:
	select_tab("Camera" if tab == "Presets" else "Presets")

func new_preset() -> void:
	select_tab("Presets")
	_name.grab_focus()

func _preset_page() -> void:
	_confirm = ""
	UI.label(_content,"Save setup " + host.active_slot, Rect2(0,1,378,27),17,UI.LIGHT,true)
	_name = UI.field(_content, Rect2(0,39,262,40))
	_name.placeholder_text = "  Preset name"
	_name.max_length = 48
	_name.text_submitted.connect(func(_text): _save_named())
	UI.button(_content,"Save",Rect2(270,39,108,40),_save_named)
	UI.label(_content,"Saved presets",Rect2(0,96,378,30),15,UI.MUTED)
	_list = ItemList.new()
	_list.add_theme_stylebox_override("panel", UI.box(Color("#100f1a"), 6, UI.BORDER))
	_list.add_theme_font_size_override("font_size", 15)
	_list.add_theme_constant_override("v_separation", 8)
	_list.add_theme_color_override("font_color", UI.LIGHT)
	_list.add_theme_stylebox_override("selected",UI.box(Color("#614332")))
	_list.add_theme_stylebox_override("selected_focus",UI.box(Color("#614332")))
	_list.item_activated.connect(func(_index): _named("Load"))
	_list.item_selected.connect(func(_index): _confirm = "")
	UI.place(_content, _list, Rect2(0,133,378,226))
	var names: Array = host.profiles.presets.keys()
	names.sort_custom(func(a,b): return a.naturalnocasecmp_to(b) < 0)
	for key in names:
		_list.add_item("  " + key)
	if names.is_empty():
		UI.label(_content, "No presets saved yet", Rect2(104,221,240,36), 15, UI.MUTED)
	for i in 3:
		var action: String = ["Load","Update","Delete"][i]
		UI.button(_content, action, Rect2(i*128,377,122,40), _named.bind(action))

func _save_named() -> void:
	var title := _name.text.strip_edges()
	if host.profiles.save_named(title, host.s):
		host.notice("Saved  " + title)
		rebuild()
	else:
		host.notice(host.profiles.problem)

func _named(action: String) -> void:
	var selected := _list.get_selected_items()
	if selected.is_empty():
		host.notice("Select a saved preset first")
		return
	var title := _list.get_item_text(selected[0]).strip_edges()
	if action == "Load":
		host.apply_setup(host.profiles.presets[title])
		host.notice("Loaded  " + title)
		return
	if _confirm != action + title:
		_confirm = action + title
		host.notice("Press %s again to confirm  ·  %s" % [action,title])
		return
	var ok: bool = host.profiles.delete_named(title) if action == "Delete" else host.profiles.save_named(title,host.s,true)
	if ok:
		host.notice(("Deleted  " if action == "Delete" else "Updated  ") + title)
		rebuild()
	else:
		host.notice(host.profiles.problem)
