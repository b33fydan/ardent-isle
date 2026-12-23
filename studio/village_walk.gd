extends "res://isle_world/preview/journey.gd"
## Run the live approach in the Studio's isolated viewport. The desk forwards
## gameplay input explicitly so a slider click never casts a Quill charge.
const STOPS := {"Cottage": 0., "Market": -19.2, "Orchard": -39.}
var steps := preload("res://studio/weather/footsteps.gd").new()
const Paper := preload("res://isle_world/materials/paper.tres")
var village_skin := Paper.duplicate() as ShaderMaterial


func _ready() -> void:
	studio_preview = true
	add_child(steps)
	super._ready()
	# Use instance overrides so the journey's imported meshes and shared
	# material never receive snow or wetness from the Studio.
	for mesh: MeshInstance3D in world.find_children("*","MeshInstance3D",true,false):
		if mesh.mesh:
			for i in mesh.mesh.get_surface_count():
				if mesh.get_active_material(i)==Paper:
					mesh.set_surface_override_material(i,village_skin)
	hero.set_griffin(true)
	hero.view.lock_mouse = true


func apply_weather(settings: Dictionary) -> void:
	village_skin.set_shader_parameter("breeze",settings.wind*3.)
	village_skin.set_shader_parameter("surface_weather",Vector2(settings.rain,settings.cover))


func _sound(stream: AudioStream, db: float, pitch: float = 1.) -> void:
	if stream == STEP and not _leaving:
		steps.plant(hero.pace,0.)
		return
	super._sound(stream,db,pitch)


var overlay: Control:
	get: return hud.field


func visit(stop: String) -> void:
	_clear_shot()
	hero.cast = 0.
	hero.focus = false
	hero.frozen = false
	village.speaker = null
	village.nearby = null
	village.speaking = 0.
	_said_left = 0.
	_idle = 0.
	hero.place(Vector3(0., 0., STOPS[stop]))
	stage.follow(hero.drawn_at, 0.)


func area() -> String:
	return "Cottage" if hero.drawn_at.z > -7. else ("Market" if hero.drawn_at.z > -30. else "Orchard")


func handle_key(event: InputEventKey) -> bool:
	match event.keycode:
		KEY_SHIFT, KEY_SPACE:
			hero._unhandled_input(event)
		KEY_E, KEY_Q, KEY_X, KEY_F, KEY_C:
			_unhandled_input(event)
		_:
			return false
	return true


func silence() -> void:
	_leaving = true
	process_mode = Node.PROCESS_MODE_DISABLED
	for voice in steps.get_children():
		voice.stop()
	village.silence()
	for voice in _audio.get_children():
		voice.stop()
