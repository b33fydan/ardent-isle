extends Node3D

var hollow := preload("res://storm/hollow.gd").new()
var grove := preload("res://storm/grove.gd").new()
var rain := preload("res://storm/rain.gd").new()
var rig := preload("res://storm/light_rig.gd").new()
var wet := true

func setup(camera: Camera3D) -> void:
	add_child(hollow)
	add_child(rig)
	rig.setup(hollow.ground)
	add_child(grove)
	grove.setup(hollow.ground, hollow.path, rig.lamps)
	add_child(rain)
	rain.intensity = 1.28
	rain.setup(camera, hollow.ground, rig.lamps)

func set_storm(enabled: bool) -> void:
	wet = enabled
	rig.set_storm(wet)
	hollow.soil.set_shader_parameter("wetness", float(wet))
	grove.set_wetness(float(wet))
	rain.visible = wet

func hold(at: Transform3D, enabled: bool) -> void:
	rig.hand.global_transform = at
	rig.hand.visible = enabled
	rain.set_hand_light(at.origin, enabled)
