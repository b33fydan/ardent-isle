extends Node
## Host the original boss in its own local coordinates, carry equipment
## across the fade and keep the journey intact when the player retries.

signal won

const BOSS := "res://clearing.tscn"
## Seconds after the third mark at which the journey moves on. The bow is at
## its deepest from 2.4 to 4.2.
const LEAVE_AT := 4.3

# Carry equipment into the first attempt only. R still starts a fresh fight.
const Quill := preload("res://quill_state.gd")
const GriffinView := preload("res://storm/griffin_view.gd")
var approach_quill: Quill
var view: GriffinView
var show_hud := true
var boss: Node3D
var tries := 0
var bowed := false
var finished := false


func _ready() -> void:
	_raise()


func _raise() -> void:
	boss = (load(BOSS) as PackedScene).instantiate()
	if tries == 0 and approach_quill:
		boss.quill = approach_quill
	if view:
		boss.shoulder_view = view
	boss.interface.visible = show_hud
	add_child(boss)
	tries += 1
	bowed = false


## The boss answers R by reloading the whole running scene. Catch the key first
## and give the player a fresh fight with the journey intact.
func _input(event: InputEvent) -> void:
	var key := event as InputEventKey
	if boss and not boss.studio_active and key and key.pressed and not key.echo and key.keycode == KEY_R:
		get_viewport().set_input_as_handled()
		if not finished:
			retry.call_deferred()


func remember_choices() -> void:
	get_tree().set_meta("first_flame_griffin", boss.griffin_enabled)
	get_tree().set_meta("first_flame_rain", boss.rain_enabled)
	boss.stop_audio()


func retry() -> void:
	if finished or boss == null or boss.studio_active:
		return
	remember_choices()
	show_hud = boss.interface.visible
	remove_child(boss)
	boss.queue_free()
	_raise()


func _process(_delta: float) -> void:
	if finished or boss == null or boss.studio_active:
		return
	if boss.lit == 3:
		# The journey carries on, so the boss's own "Play again" card stays away.
		boss.interface.visible = false
		bowed = bowed or boss.bow > .85
		if bowed and boss.ending >= LEAVE_AT:
			finished = true
			won.emit()
