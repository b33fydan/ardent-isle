extends RefCounted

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

const HEROES := ["Griffin", "Falcon-Man", "Chicken"]

static func defaults() -> Dictionary:
	var settings := {"hero": "Griffin", "explore": false, "invert_y": false}
	for row in CAMERA + EXPLORE + MOTION + JUMP + AIM:
		settings[row[0]] = row[5]
	return settings

static func ranges() -> Dictionary:
	var limits := {}
	for row in CAMERA + EXPLORE + MOTION + JUMP + AIM:
		limits[row[0]] = Vector2(row[2], row[3])
	return limits

static func rows(tab: String, explore: bool) -> Array:
	match tab:
		"Motion": return MOTION
		"Jump": return JUMP
		"Aim": return AIM
	return EXPLORE + CAMERA.slice(4) if explore else CAMERA

static func prefix(explore: bool, aiming: bool) -> String:
	return "aim_" if aiming else ("roam_" if explore else "")
