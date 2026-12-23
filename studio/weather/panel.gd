extends Control
const UI := preload("res://studio/ui.gd")
const Atmosphere := preload("res://studio/weather/atmosphere.gd")
var weather: Atmosphere
var dials := {}
var values := {}
var recipes := {}
var times := {}
var recall: Button


func setup(host, thumb: Texture2D) -> void:
	weather = host.weather
	var i := 0
	for title in Atmosphere.RECIPES:
		var button := UI.button(self,title,Rect2(i*96,-110,90,36),host.set_weather.bind(title),"Apply the "+title+" mix   ·   F4 cycles mixes",14)
		recipes[title] = button
		i += 1
	i = 0
	for label in Atmosphere.HOURS:
		var hour: float = Atmosphere.HOURS[label]
		times[hour] = UI.button(self,label,Rect2(i*96,0,90,34),func():
			weather.adjust("hour",hour)
			refresh(),"Change only the hour")
		i += 1
	i = 0
	for key in Atmosphere.LABELS:
		var y := 42 + i*38
		var label: String = Atmosphere.LABELS[key]
		UI.label(self,label,Rect2(0,y,126,32),14)
		values[key] = UI.label(self,"",Rect2(310,y,66,32),14,UI.GOLD,true)
		values[key].horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		var bar := HSlider.new()
		bar.max_value = 23.95 if key=="hour" else 1.
		bar.step = .05 if key=="hour" else .01
		bar.focus_mode = Control.FOCUS_NONE
		bar.mouse_default_cursor_shape = Control.CURSOR_POINTING_HAND
		bar.tooltip_text = {
			"cover":"Snow resting on the scenery, independently of falling snow.",
			"dof":"Keep the Griffin sharp as the camera changes distance.",
			"rustle":"Foot contacts in all locations, plus moving through grass in Quill Field.",
			"mirage":"Shimmer in the distance, beyond the Griffin."
		}.get(key,label)
		for icon in ["grabber","grabber_highlight"]:
			bar.add_theme_icon_override(icon,thumb)
		for part in ["slider","grabber_area","grabber_area_highlight"]:
			var style := UI.box(UI.BORDER if part=="slider" else UI.JADE,2)
			style.content_margin_top = 2.
			style.content_margin_bottom = 2.
			bar.add_theme_stylebox_override(part,style)
		UI.place(self,bar,Rect2(128,y,179,32))
		dials[key] = bar
		bar.value_changed.connect(func(amount: float):
			weather.adjust(key,amount)
			refresh())
		i += 1
	UI.button(self,"Save mix",Rect2(0,391,182,36),func():
		host.notice("Weather saved separately from movement" if weather.save_mix() else weather.store.problem)
		refresh(),"Keep this mix for the next Weather Studio launch")
	recall = UI.button(self,"Recall mix",Rect2(193,391,185,36),func():
		weather.recall()
		refresh()
		host.notice("Saved mix restored"),"Return to the last saved weather")
	refresh()


func refresh() -> void:
	for title in recipes:
		UI.style(recipes[title],weather.recipe == title)
	for hour in times:
		UI.style(times[hour],not weather.mix.original and is_equal_approx(weather.mix.hour,hour))
	for key in dials:
		var v: float = weather.mix[key]
		dials[key].set_value_no_signal(v)
		var text := "%d%%" % roundi(100.*v)
		if key=="hour":
			var minutes := roundi(60.*v)
			text = "Scene" if weather.mix.original else "%02d:%02d" % [minutes/60,minutes%60]
		values[key].text = text
	recall.disabled = not FileAccess.file_exists(weather.store._path) or not weather.store.problem.is_empty()
