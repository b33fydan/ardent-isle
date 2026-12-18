extends Control

const UI := preload("res://studio/ui.gd")
const Tuning := preload("res://studio/tuning.gd")
const WIDTH := 426
const TABS := ["Camera", "Motion", "Jump", "Aim"]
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
var _presets: Button
var _save: Button
var _invert: Button
var _marker: ColorRect
var _context: Label
var _thumb: Texture2D

func setup(parent) -> void:
	host = parent
	size = Vector2(WIDTH, 810)
	UI.line(self, Rect2(0,0,WIDTH,810), UI.PANEL)
	UI.line(self, Rect2(0,0,1,810))
	UI.label(self, "A R D E N T   I S L E", Rect2(24,16,244,18), 12, UI.GOLD, true)
	UI.label(self, "Movement Studio", Rect2(23,35,260,37), 25, UI.LIGHT, true)
	var play := UI.button(self, "Play    F2", Rect2(289,22,113,44), host.play, "Hide the desk and capture the mouse", 16)
	UI.style(play, false, true)
	UI.line(self, Rect2(24,85,378,1))
	slots.A = UI.button(self, "Setup A", Rect2(24,102,82,36), host.switch_slot.bind("A"), "Live setup A   [1]")
	slots.B = UI.button(self, "Setup B", Rect2(110,102,82,36), host.switch_slot.bind("B"), "Live setup B   [2]")
	_clone = UI.button(self, "A → B", Rect2(197,102,62,36), host.clone_slot, "Copy the active setup into the other slot")
	_presets = UI.button(self, "Presets", Rect2(272,102,76,36), show_presets, "Save, load or manage named presets")
	_save = UI.button(self, "+", Rect2(352,102,50,36), new_preset, "Save as a named preset", 20)
	for i in TABS.size():
		var label: String = TABS[i]
		var btn := UI.button(self, label, Rect2(24+i*95,155,93,43), select_tab.bind(label), "", 15)
		btn.add_theme_stylebox_override("normal", UI.box(UI.CLEAR))
		tabs[label] = btn
	UI.line(self, Rect2(24,198,378,1))
	_marker = UI.line(self, Rect2(24,197,93,3), UI.GOLD)
	UI.place(self, _content, Rect2(24,212,378,439))
	UI.line(self, Rect2(24,654,378,1))
	UI.label(self, "Hero", Rect2(24,665,96,36), 15, UI.MUTED)
	var hints := ["Griffin with the Crystal Quill", "Original studio falcon", "Original First Flame hero"]
	for i in Tuning.HEROES.size():
		var hero: String = Tuning.HEROES[i]
		_heroes[hero] = UI.button(self, hero, Rect2(92+105*i,666,100,36), host.set_hero.bind(hero), hints[i])
	_context = UI.label(self, "", Rect2(24,708,378,26), 13, UI.MUTED)
	UI.button(self, "Defaults", Rect2(24,745,106,41), host.restore_defaults, "Reset this setup to the original studio values")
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
	for key in slots:
		UI.style(slots[key], host.active_slot == key)
	_clone.text = "A → B" if host.active_slot == "A" else "B → A"
	for hero in _heroes:
		UI.style(_heroes[hero], host.s.hero == hero)
	UI.style(_presets, tab == "Presets")
	if tab == "Camera":
		UI.style(_invert, host.s.invert_y)
		_invert.text = "Invert Y    " + ("On" if host.s.invert_y else "Off")
	for key in sliders:
		sliders[key].set_value_no_signal(host.s[key])
		_update_number(key)
	var count: int = host.profiles.presets.size()
	_context.text = "Editing %s    /    %s    /    %d saved preset%s" % [host.active_slot, host.mode(), count, "" if count == 1 else "s"]

func _update_number(key: String) -> void:
	var entry: LineEdit = fields[key]
	if not entry.has_focus():
		entry.text = String.num(host.s[key], 2) + entry.get_meta("unit")

func select_tab(which: String) -> void:
	tab = which
	if which == "Aim":
		host.preview = true
	elif which == "Camera":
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
	for key in tabs:
		tabs[key].add_theme_color_override("font_color", UI.GOLD if tab == key else UI.MUTED)
	_marker.visible = tab != "Presets"
	_marker.position.x = 24 + 95 * TABS.find(tab)
	if tab == "Presets":
		_preset_page()
	else:
		var rows := Tuning.rows(tab, host.s.explore)
		for i in rows.size():
			_add_slider(rows[i], i * (47 if tab == "Camera" else 53))
		match tab:
			"Camera":
				_invert = UI.button(_content, "", Rect2(0,382,169,38), host.invert)
				UI.button(_content, "Swap shoulder    Q", Rect2(177,382,201,38), host.swap)
			"Aim":
				UI.button(_content, "Toggle aim preview", Rect2(0,382,189,38), host.toggle_preview)
				UI.button(_content, "Swap shoulder    Q", Rect2(197,382,181,38), host.swap)
			"Jump":
				UI.label(_content, "Try the stepping stones on the left", Rect2(1,282,370,26), 16,UI.GOLD,true)
				UI.label(_content, "Ledge grace lets you jump just after stepping\noff a platform.\n\nJump buffer remembers an early press of\nSpace just before you land.", Rect2(1,313,370,117), 15,UI.MUTED)
	refresh()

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
	bar.value = host.s[key]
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
	bar.value_changed.connect(func(value):
		host.adjust(key, value)
		_update_number(key))
	number.focus_entered.connect(func():
		number.text = String.num(host.s[key], 2)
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
