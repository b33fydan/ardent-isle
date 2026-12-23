extends RefCounted

const Handling := preload("res://isle_world/preview/handling.gd")
const VILLAGE := preload("res://isle_world/preview/village_camera.gd").CHANNELS

# key, label, lower bound, upper bound, step, initial value, unit
const CAMERA := [
	["distance", "Camera distance", 1.8, 9.0, .05, 4.25, " m"],
	["height", "Pivot height", .45, 3.2, .01, 1.61, " m"],
	["offset", "Shoulder offset", -2.2, 2.2, .01, .82, " m"],
	["fov", "Field of view", 35., 95., 1., 56., "°"],
	["pitch", "Starting pitch", -55., 45., .5, -3.5, "°"],
	["follow", "Follow smoothing", 0., .40, .01, .08, " s"],
	["sensitivity", "Look sensitivity", .02, .32, .01, .13, "°/px"],
	["shake", "Camera shake", 0., 1., .01, .18, ""],
]
const EXPLORE := [
	["roam_distance", "Camera distance", 1.8, 10., .05, 5.6, " m"],
	["roam_height", "Pivot height", .45, 3.2, .01, 1.48, " m"],
	["roam_offset", "Lateral offset", -2.2, 2.2, .01, 0., " m"],
	["roam_fov", "Field of view", 35., 95., 1., 64., "°"],
]
const MOTION := [
	["walk", "Walk speed", 1., 9., .1, 4.5, " m/s"],
	["sprint", "Sprint speed", 3., 16., .1, 8., " m/s"],
	["accel", "Acceleration", 3., 75., 1., 26., " m/s²"],
	["brake", "Deceleration", 3., 90., 1., 34., " m/s²"],
	["turn", "Turn speed", 90., 1440., 15., 660., "°/s"],
	["lean", "Body lean", 0., 1., .01, .45, ""],
	["dodge_length", "Dodge distance", .5, 6., .1, 2.9, " m"],
	["dodge_time", "Dodge duration", .16, .80, .01, .34, " s"],
]
const JUMP := [
	["jump", "Jump height", .3, 3., .05, 1.35, " m"],
	["gravity", "Gravity", 6., 42., .5, 19., " m/s²"],
	["air", "Air control", 0., 1., .01, .4, ""],
	["grace", "Ledge grace", 0., .25, .01, .1, " s"],
	["buffer", "Jump buffer", 0., .25, .01, .12, " s"],
]
const AIM := [
	["aim_distance", "Aim distance", 1.3, 6., .05, 2.65, " m"],
	["aim_height", "Aim pivot height", .45, 3.2, .01, 1.88, " m"],
	["aim_offset", "Shoulder offset", -2.2, 2.2, .01, .79, " m"],
	["aim_fov", "Aim field of view", 20., 80., 1., 42., "°"],
	["aim_look", "Aim sensitivity", .1, 1.5, .05, .6, "×"],
	["aim_move", "Aim movement", .1, 1., .05, .55, "×"],
	["transition", "Blend time", .03, .6, .01, .2, " s"],
]

# Only new controls live here. Shared keys keep the legacy slots' ranges.
const FLAME := [
	["forward", "Forward speed", 1., 16., .1, Handling.WALK + Handling.EAGER, " m/s"],
	["side", "Strafe & reverse", 1., 12., .1, Handling.WALK, " m/s"],
]
const LEAP := [
	["launch", "Takeoff speed", 3., 15., .1, Handling.LEAP, " m/s"],
	["fall", "Fall gravity", 6., 70., .5, Handling.FALL, " m/s²"],
]
const DODGE := [
	["recovery", "Recovery after dodge", 0., 1.5, .01, Handling.DODGE_REST - Handling.DODGE_TIME, " s"],
	["carry", "Momentum retained", 0., 1., .05, Handling.CARRY, "×"],
	["early", "Dodge buffer", 0., .3, .01, Handling.DODGE_EARLY, " s"],
]
const HUD := [
	["card_scale", "Card size", .65, 1.4, .05, 1., "×"],
	["card_x", "Side offset", -80., 170., 1., 0., " px"],
	["card_y", "Vertical offset", -65., 105., 1., 0., " px"],
	["card_lag", "Follow smoothing", 0., .45, .01, .09, " s"],
	["card_glass", "Glass opacity", .0, 1., .05, .7, ""],
	["card_idle", "Idle opacity", 0., 1., .05, .35, ""],
	["pips", "Armor segments", 3., 12., 1., 6., ""],
]
const HEROES := ["Griffin", "Falcon-Man", "Chicken"]

static func defaults() -> Dictionary:
	var settings := {"hero": "Griffin", "explore": false, "invert_y": false, "light": false, "plates": true, "radar": true}
	for row in CAMERA + EXPLORE + MOTION + JUMP + AIM + FLAME + LEAP + DODGE + HUD:
		settings[row[0]] = row[5]
	settings.village_fixed = false
	settings.village_lateral = 1.22
	for row in VILLAGE:
		settings[row[0]] = row[5]
		settings[row[0] + "_trim"] = 0.
	return settings

static func flame() -> Dictionary:
	var setup := defaults()
	setup.merge({
		"light": true, "accel": Handling.PUSH, "brake": Handling.PUSH * Handling.BRAKE,
		"dodge_time": Handling.DODGE_TIME, "dodge_length": Handling.STEP_LENGTH,
		"buffer": Handling.LEAP_EARLY, "gravity": Handling.RISE, "air": 1.,
		"grace": 0., "aim_move": Handling.FOCUS_PACE,
		"distance": 4.9, "offset": 1.12, "height": 1.56, "pitch": -4.,
		"aim_distance": 3.25, "aim_offset": .98, "aim_height": 1.84
	}, true)
	return setup

static func ranges() -> Dictionary:
	var limits := {}
	for row in CAMERA + EXPLORE + MOTION + JUMP + AIM + FLAME + LEAP + DODGE + HUD:
		limits[row[0]] = Vector2(row[2], row[3])
	for row in VILLAGE:
		limits[row[0]] = Vector2(row[2], row[3])
		limits[row[0] + "_trim"] = Vector2(row[2] - row[3], row[3] - row[2])
	limits.village_lateral = Vector2(0.,2.2)
	return limits

static func rows(tab: String, explore: bool, light := false) -> Array:
	match tab:
		"Motion": return FLAME + MOTION.slice(2,6) if light else MOTION.slice(0,6)
		"Jump":
			if light:
				var rise: Array = JUMP[1].duplicate()
				rise[1] = "Rise gravity"
				return [LEAP[0], rise, LEAP[1]] + JUMP.slice(2)
			return JUMP
		"Dodge": return MOTION.slice(6) + DODGE if light else MOTION.slice(6)
		"HUD": return HUD
		"Aim": return AIM
	return EXPLORE + CAMERA.slice(4) if explore else CAMERA

static func prefix(explore: bool, aiming: bool) -> String:
	return "aim_" if aiming else ("roam_" if explore else "")
