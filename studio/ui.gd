extends RefCounted

const PANEL := Color("#181726")
const FIELD := Color("#282537")
const LIGHT := Color("#fff2dc")
const GOLD := Color("#ffc074")
const MUTED := Color("#bdb6cf")
const BORDER := Color("#413b50")
const JADE := Color("#82e1c5")
const CLEAR := Color(0,0,0,0)

static func box(fill: Color, radius := 6, border := CLEAR) -> StyleBoxFlat:
	var style := StyleBoxFlat.new()
	style.bg_color = fill
	style.set_corner_radius_all(radius)
	if border.a > 0:
		style.set_border_width_all(1)
		style.border_color = border
	return style

static func place(parent: Node, item: Control, rect: Rect2) -> void:
	parent.add_child(item)
	item.position = rect.position
	item.size = rect.size

static func label(parent: Node, content: String, rect: Rect2, pixels := 15, color := LIGHT, bold := false) -> Label:
	var item := Label.new()
	item.text = content
	item.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	item.mouse_filter = Control.MOUSE_FILTER_IGNORE
	item.add_theme_font_size_override("font_size", pixels)
	item.add_theme_color_override("font_color", color)
	if bold:
		var font := FontVariation.new()
		font.base_font = ThemeDB.fallback_font
		font.variation_embolden = .65
		item.add_theme_font_override("font", font)
	place(parent, item, rect)
	return item

static func button(parent: Node, content: String, rect: Rect2, handler: Callable, hint := "", pixels := 14) -> Button:
	var item := Button.new()
	item.text = content
	item.tooltip_text = hint
	item.focus_mode = Control.FOCUS_NONE
	item.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
	item.add_theme_font_size_override("font_size", pixels)
	item.add_theme_stylebox_override("pressed", box(Color("#63412f")))
	item.add_theme_color_override("font_pressed_color", LIGHT)
	item.pressed.connect(handler)
	style(item, false)
	place(parent, item, rect)
	return item

static func style(item: Button, selected: bool, primary := false) -> void:
	var color := PANEL if primary else (GOLD if selected else LIGHT)
	var fill := GOLD if primary else (Color("#48342d") if selected else FIELD)
	item.add_theme_stylebox_override("normal", box(fill, 6, GOLD if selected else BORDER))
	item.add_theme_stylebox_override("hover", box(fill.lightened(.09), 6, GOLD))
	item.add_theme_color_override("font_color", color)
	item.add_theme_color_override("font_hover_color", color)

static func field(parent: Node, rect: Rect2) -> LineEdit:
	var entry := LineEdit.new()
	entry.select_all_on_focus = true
	entry.add_theme_stylebox_override("normal", box(Color("#100f1a"), 6, BORDER))
	entry.add_theme_stylebox_override("focus", box(CLEAR, 6, GOLD))
	entry.add_theme_color_override("font_color", LIGHT)
	entry.add_theme_font_size_override("font_size", 15)
	entry.text_submitted.connect(func(_value): entry.release_focus())
	place(parent, entry, rect)
	return entry

static func line(parent: Node, rect: Rect2, color := BORDER) -> ColorRect:
	var bar := ColorRect.new()
	bar.color = color
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	place(parent, bar, rect)
	return bar
