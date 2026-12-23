extends Control
## Per-joint values are shown in artist units. At a key the controls show
## the actual value at that beat, stored as an offset from the base pose.
const UI := preload("res://studio/ui.gd")
const Score := preload("res://studio/walk/score.gd")
const Accents := preload("res://studio/walk/accents.gd")
const Gait := preload("res://studio/walk/gait.gd")
const PANEL := Color("#151723")
const RULE := Color("#32374a")
const TEAL := Color("#82e1cf")
var host
var score: Score
var group := "Stride"
var rows := Control.new()
var sliders := {}
var _tabs := {}
var _presets := {}
var _undo: Button
var _redo: Button
var _base: Button
var _key: Button
var _clear: Button
var _note: Label
var _state: Label
var _thumb: ImageTexture

func setup(editor) -> void:
	host = editor
	score = editor.score
	_thumb = _make_thumb()
	UI.line(self,Rect2(0,0,450,810),PANEL)
	UI.line(self,Rect2(0,0,1,810),RULE)
	UI.label(self,"Archon",Rect2(28,18,152,43),27,UI.LIGHT,true)
	_state = UI.label(self,"",Rect2(29,58,210,21),13,TEAL)
	var test := UI.button(self,"Test in field    F6",Rect2(254,25,167,45),host.test_field,"Try these edits in Quill Field. Hold Ctrl while moving to walk.",15)
	UI.style(test,false,true)
	var i := 0
	var spacing := 398. / score.styles.size()
	for title in score.styles:
		var hint := "Use %s for the whole cycle" % title
		_presets[title] = UI.button(self,title,Rect2(29+roundi(spacing*i),99,floori(spacing)-6,35),_style.bind(title),hint)
		i+=1
	_undo = UI.button(self,"↶",Rect2(149,27,40,35),undo.bind(true),"Undo   Ctrl + Z",20)
	_redo = UI.button(self,"↷",Rect2(195,27,40,35),undo.bind(false),"Redo   Ctrl + Y",20)
	UI.line(self,Rect2(29,199,392,1),RULE)
	i = 0
	for title in Gait.GROUPS:
		_tabs[title] = UI.button(self,title,Rect2(29+99*i,153,94,46),select_group.bind(title),"",16)
		i+=1
	_base = UI.button(self,"Whole cycle",Rect2(29,218,135,33),host.whole_cycle,"Apply changes to every step")
	_key = UI.button(self,"Pose key",Rect2(170,218,145,33),host.edit_nearest,"Pause on the closest diamond to change a single pose")
	_clear = UI.button(self,"Clear key",Rect2(321,218,100,33),_clear_key,"Erase all edits at the selected diamond")
	UI.place(self,rows,Rect2(29,272,392,373))
	UI.line(self,Rect2(29,650,392,1),RULE)
	_note = UI.label(self,"",Rect2(29,661,392,60),14,Color("#aeb4cc"))
	_note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	UI.button(self,"Revert",Rect2(29,739,93,43),_restore,"Return to the last saved walk")
	UI.button(self,"Copy JSON",Rect2(129,739,124,43),_copy,"Copy the whole walk and its four pose keys")
	var save := UI.button(self,"Save walk",Rect2(260,739,161,43),_save,"Remember for future Combat 01 and Quill Field sessions",15)
	UI.style(save,true)
	refresh()

func _make_thumb() -> ImageTexture:
	var image := Image.create_empty(18,18,false,Image.FORMAT_RGBA8)
	for x in 18:
		for y in 18:
			var r := Vector2(x-8.5,y-8.5).length()
			var ink := PANEL if r<3. else UI.GOLD
			ink.a = 1.-smoothstep(7.,8.,r)
			image.set_pixel(x,y,ink)
	return ImageTexture.create_from_image(image)

func select_group(title: String) -> void:
	group = title
	if group=="Stride" and host.beat>=0:
		host.whole_cycle()
	else:
		refresh()

func _style(title: String) -> void:
	score.style(title)
	host.whole_cycle()

func undo(back: bool) -> void:
	score.travel(back)
	refresh()

func _clear_key() -> void:
	if host.beat>=0:
		score.clear_beat(host.beat)
		refresh()

func _restore() -> void:
	score.restore()
	host.whole_cycle()

func _save() -> void:
	if score.save():
		host.notice("Walk saved for Combat 01 and Quill Field")
	else:
		host.notice(score.store.problem)
	_status()

func _copy() -> void:
	DisplayServer.clipboard_set(score.store.copy_text(score.draft))
	host.notice("Walk and pose keys copied as JSON")

func _status() -> void:
	var saved := score.draft == score.store.current
	_state.text = "Saved walk" if saved and FileAccess.file_exists(score.store._path) else ("Original walk" if saved else "Unsaved changes")
	_state.add_theme_color_override("font_color",TEAL if saved else UI.GOLD)
	_undo.disabled = score.history.is_empty()
	_redo.disabled = score.future.is_empty()
	_clear.disabled = host.beat<0 or not score.has_beat(host.beat)
	for title in _presets:
		var preset := score.original.duplicate()
		preset.merge(score.styles[title],true)
		UI.style(_presets[title],score.draft==preset)

func refresh() -> void:
	var at_key: bool = host.beat>=0
	for title in _tabs:
		var style := UI.box(UI.CLEAR,0)
		style.border_width_bottom = 2
		style.border_color = UI.GOLD if title==group else UI.CLEAR
		_tabs[title].add_theme_stylebox_override("normal",style)
		_tabs[title].add_theme_color_override("font_color",UI.GOLD if title==group else UI.MUTED)
	UI.style(_base,not at_key)
	UI.style(_key,at_key)
	_key.text = Accents.BEATS[host.beat] if at_key else "Pose key"
	_note.text = "Drag the timeline to scrub. Select a diamond to edit the pose at that point in the step."
	if at_key:
		_note.text = "Editing one pose. The Griffin eases into it from the previous diamond and out to the next."
	elif host.stage.mode=="Stand":
		_note.text = "Stand shows his resting pose. Switch to Walk to see foot lift, swing and other movement."
	_status()
	for child in rows.get_children():
		rows.remove_child(child)
		child.queue_free()
	sliders.clear()
	var settings := Accents.sample(score.draft,host.beat*.25,1.) if at_key else score.draft
	var i := 0
	for row in Gait.GROUPS[group]:
		if at_key and not row[0] in Accents.CHANNELS:
			continue
		_row(row,settings[row[0]],i*62)
		i+=1

func _row(row: Array, value: float, y: int) -> void:
	var axis: String = row[0]
	UI.label(rows,row[1],Rect2(0,y,270,25),16,UI.LIGHT)
	var field := UI.field(rows,Rect2(306,y-1,86,26))
	field.alignment = HORIZONTAL_ALIGNMENT_CENTER
	field.add_theme_color_override("font_color",UI.GOLD)
	field.add_theme_stylebox_override("normal",UI.box(Color("#242a3c"),4))
	field.tooltip_text = "Type a value and press Enter"
	field.text = str(roundi(value))+row[6]
	var bar := HSlider.new()
	bar.min_value = row[2]
	bar.max_value = row[3]
	bar.step = row[4]
	bar.value = value
	bar.tooltip_text = row[7]+"  Double-click to reset."
	bar.focus_mode = FOCUS_NONE
	bar.mouse_default_cursor_shape = CURSOR_POINTING_HAND
	bar.scrollable = false
	for part in ["grabber","grabber_highlight"]:
		bar.add_theme_icon_override(part,_thumb)
	for part in ["slider","grabber_area","grabber_area_highlight"]:
		var style := UI.box(RULE if part=="slider" else UI.GOLD,2)
		style.content_margin_top = 2.
		style.content_margin_bottom = 2.
		bar.add_theme_stylebox_override(part,style)
	UI.place(rows,bar,Rect2(0,y+28,392,23))
	sliders[axis] = bar
	bar.drag_ended.connect(func(_changed): score.end_drag())
	bar.gui_input.connect(func(event):
		if event is InputEventMouseButton and event.double_click:
			bar.value = score.draft[axis] if host.beat>=0 else row[5])
	bar.value_changed.connect(func(n):
		score.edit(axis,n,host.beat)
		field.text = str(roundi(n))+row[6]
		_status())
	field.focus_entered.connect(func():
		field.text = str(roundi(bar.value))
		field.select_all.call_deferred())
	field.focus_exited.connect(func():
		if field.text.is_valid_float():
			bar.value = field.text.to_float()
		field.text = str(roundi(bar.value))+row[6]
		score.end_drag())
