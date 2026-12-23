extends Control
signal test_requested
const UI := preload("res://studio/ui.gd")
const Stage := preload("res://studio/walk/stage.gd")
const Score := preload("res://studio/walk/score.gd")
const Timeline := preload("res://studio/walk/timeline.gd")
var stage := Stage.new()
var timeline := Timeline.new()
var inspector := preload("res://studio/walk/inspector.gd").new()
var score: Score
var beat := -1
var _modes := {}
var _angles := {}
var _rates := {}
var _pause: Button
var _readout: Label
var _message: Label
var _until := 0
var _compare: Button
var _ik: Button
var _step: Button
var low_step := true
var _feet: Button
var _surfaces: Array[Button] = []

func setup(book: Score) -> void:
	score = book
	size = Vector2(1440,810)
	UI.line(self,Rect2(0,0,1440,810),Color("#111420"))
	UI.place(self,stage,Rect2(0,0,990,650))
	# Keep the title readable over the wings when inspecting his feet.
	var shade := GradientTexture2D.new()
	shade.gradient = Gradient.new()
	shade.gradient.offsets = PackedFloat32Array([0.,.54,1.])
	shade.gradient.colors = PackedColorArray([Color("#111420e0"),Color("#111420b0"),Color("#11142000")])
	shade.fill_to = Vector2.DOWN
	var header := TextureRect.new()
	header.texture = shade
	header.mouse_filter = MOUSE_FILTER_IGNORE
	UI.place(self,header,Rect2(0,0,990,159))
	# Let the 3D preview receive orbit gestures before its viewport.
	var crest := Control.new()
	crest.mouse_filter = MOUSE_FILTER_IGNORE
	UI.place(self,crest,Rect2(30,28,42,50))
	crest.draw.connect(func():
		crest.draw_colored_polygon(PackedVector2Array([Vector2(5,37),Vector2(6,22),Vector2(11,15),Vector2(12,21),
			Vector2(15,10),Vector2(40,0)]),UI.GOLD)
		crest.draw_colored_polygon(PackedVector2Array([Vector2(8,39),Vector2(40,0),Vector2(34,17),
			Vector2(24,22),Vector2(31,21),Vector2(21,34)]),Color("#d5864c"))
		crest.draw_line(Vector2(0,47),Vector2(34,7),UI.GOLD,1.7,true))
	UI.label(self,"A R D E N T   I S L E",Rect2(86,22,220,20),12,UI.GOLD,true)
	UI.label(self,"Walk Studio",Rect2(85,39,240,41),29,UI.LIGHT,true)
	_ik = UI.button(self,"",Rect2(271,28,148,38),toggle_ik,
			"Toggle terrain correction without changing the gait or stride phase")
	_step = UI.button(self,"",Rect2(425,28,156,38),toggle_step,
			"Compare a lower knee and rolling heel with the saved step at the same walking speed")
	set_ik(true)
	set_low_step(true)
	_feet = UI.button(self,"Feet",Rect2(593,30,69,34),_toggle_feet,"Toggle a close view of the talons")
	var i := 0
	for angle in Stage.ANGLES:
		_angles[angle] = UI.button(self,angle,Rect2(667+i*74,30,69,34),stage.snap.bind(angle),"Reset framing to this angle",14)
		i+=1
	_compare = UI.button(self,"Hold original gait",Rect2(796,586,164,36),func(): pass,"Preview the original gait with the same Foot IK setting")
	UI.label(self,"Drag to orbit    ·    Right-drag to pan    ·    Scroll to zoom",Rect2(32,79,450,23),13,Color("#d2d9ed"))
	var x := 30
	for j in Stage.Terrain.SURFACES.size():
		var width: int = [71,111,124,120,94][j]
		_surfaces.append(UI.button(self,Stage.Terrain.SURFACES[j],Rect2(x,586,width,36),select_surface.bind(j)))
		x += width+6
	_mark_surface()
	_message = UI.label(self,"",Rect2(80,534,830,39),15,UI.LIGHT,true)
	_message.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_message.add_theme_stylebox_override("normal",UI.box(Color("#141723ee")))
	_message.hide()
	UI.line(self,Rect2(0,650,990,1),Color("#3d4255"))
	_pause = UI.button(self,"Pause",Rect2(32,670,93,38),toggle,"Play or pause    Space",15)
	UI.style(_pause,false,true)
	UI.button(self,"−",Rect2(132,670,36,38),step.bind(-1.),"Back 1/48 of a cycle    Left arrow",19)
	UI.button(self,"+",Rect2(174,670,36,38),step.bind(1.),"Advance 1/48 of a cycle    Right arrow",19)
	_readout = UI.label(self,"",Rect2(227,673,84,30),16,UI.GOLD,true)
	i = 0
	for mode in ["Stand","Walk","Run"]:
		_modes[mode] = UI.button(self,mode,Rect2(351+95*i,670,89,38),select_mode.bind(mode),"Preview "+mode.to_lower()+" on the platform",15)
		i+=1
	UI.label(self,"Playback",Rect2(676,670,83,38),14,UI.MUTED)
	i = 0
	for rate in [.25,.5,1.]:
		_rates[rate] = UI.button(self,String.num(rate,2)+"×",Rect2(753+71*i,670,65,38),_rate.bind(rate),"Change preview speed only")
		i+=1
	timeline.score = score
	timeline.seek.connect(seek)
	timeline.select_pose.connect(select_pose)
	UI.place(self,timeline,Rect2(0,724,990,86))
	UI.place(self,inspector,Rect2(990,0,450,810))
	inspector.setup(self)
	_rate(stage.playback)
	_refresh()
	if not score.store.problem.is_empty():
		notice(score.store.problem)

func notice(text: String) -> void:
	_message.text = text
	_message.show()
	_until = Time.get_ticks_msec()+2800

func set_ik(enabled: bool) -> void:
	stage.rig.foot_ik.enabled = enabled
	_switch(_ik,"Foot IK","F7",enabled)

func set_low_step(enabled: bool) -> void:
	low_step = enabled
	stage.rig.low_step = enabled
	_switch(_step,"Low step","F8",enabled)

func _switch(button: Button, title: String, key: String, enabled: bool) -> void:
	button.text = "%s   %s    %s" % [title,"ON" if enabled else "OFF",key]
	UI.style(button,enabled)
	if enabled:
		button.add_theme_stylebox_override("normal",UI.box(Color("#163835"),6,UI.JADE))
		button.add_theme_color_override("font_color",UI.JADE)

func toggle_step() -> void:
	set_low_step(not low_step)

func toggle_ik() -> void:
	set_ik(not stage.rig.foot_ik.enabled)

func _toggle_feet() -> void:
	stage.toggle_feet()
	UI.style(_feet,stage.feet_view)

func select_surface(index: int) -> void:
	if stage.terrain.surface!=index:
		stage.select_surface(index)
		_mark_surface()

func _mark_surface() -> void:
	for i in _surfaces.size():
		UI.style(_surfaces[i],i==stage.terrain.surface)

func _process(dt: float) -> void:
	var comparing := _compare.button_pressed
	stage.rig.low_step = low_step and not comparing
	stage.update_pose(dt,score.original if comparing else score.draft)
	_compare.text = "Original" if comparing else "Hold original gait"
	_readout.text = "%.1f%%" % (stage.phase*100.) if stage.mode!="Stand" else "Rest"
	timeline.phase = stage.phase
	timeline.beat = beat
	timeline.queue_redraw()
	for angle in _angles:
		var selected := is_zero_approx(angle_difference(deg_to_rad(stage.yaw),deg_to_rad(Stage.ANGLES[angle])))
		if _angles[angle].get_meta("lit",false)!=selected:
			UI.style(_angles[angle],selected)
			_angles[angle].set_meta("lit",selected)
	if _message.visible and Time.get_ticks_msec()>_until:
		_message.hide()

func _rate(value: float) -> void:
	stage.playback = value
	for rate in _rates:
		UI.style(_rates[rate],rate==value)

func _refresh() -> void:
	_pause.text = "Pause" if stage.playing else "Play"
	for mode in _modes:
		UI.style(_modes[mode],stage.mode==mode)

func select_mode(mode: String) -> void:
	stage.mode = mode
	if mode=="Stand":
		stage.phase = 0.
	stage.playing = true
	whole_cycle()

func whole_cycle() -> void:
	beat = -1
	_refresh()
	inspector.refresh()

func toggle() -> void:
	stage.playing = not stage.playing
	if stage.playing and beat>=0:
		whole_cycle()
	else:
		_refresh()

func step(direction: float) -> void:
	seek(fposmod(stage.phase+direction/48.,1.))

func seek(phase: float) -> void:
	var needs_refresh := beat>=0 or stage.mode=="Stand"
	if stage.mode=="Stand":
		stage.mode = "Walk"
	stage.playing = false
	stage.phase = phase
	if needs_refresh:
		whole_cycle()
	else:
		_refresh()

func edit_nearest() -> void:
	select_pose(roundi(stage.phase*4.)%4)

func select_pose(index: int) -> void:
	if stage.mode=="Stand":
		stage.mode = "Walk"
	stage.playing = false
	stage.phase = .25*index
	beat = index
	_refresh()
	inspector.select_group("Body" if inspector.group=="Stride" else inspector.group)

func test_field() -> void:
	get_viewport().gui_release_focus()
	test_requested.emit()

func handle_key(event: InputEventKey) -> bool:
	if not event.pressed or event.echo:
		return false
	if get_viewport().gui_get_focus_owner() is LineEdit and event.keycode not in [KEY_F6,KEY_F7,KEY_F8]:
		if event.keycode==KEY_ESCAPE:
			get_viewport().gui_release_focus()
			return true
		return false
	match event.keycode:
		KEY_F6, KEY_ESCAPE: test_field()
		KEY_F7: toggle_ik()
		KEY_F8: toggle_step()
		KEY_SPACE: toggle()
		KEY_LEFT: step(-1.)
		KEY_RIGHT: step(1.)
		KEY_Z, KEY_Y:
			if not event.is_command_or_control_pressed():
				return false
			inspector.undo(event.keycode==KEY_Z and not event.shift_pressed)
		_: return false
	return true
