extends RefCounted
## Four additive pose keys around the stride. A missing key contributes zero,
## including across the last-to-first seam. Sampling never changes the preset.
const CHANNELS := ["crouch", "lean", "head_pitch", "head_turn", "arm_l", "arm_r",
		"elbow_l", "elbow_r", "quill", "spread", "sweep", "tail"]
const BEATS := ["Left plant", "Right passing", "Right plant", "Left passing"]
const Gait := preload("res://studio/walk/gait.gd")
static var bounds := Gait.ranges()

static func defaults() -> Dictionary:
	var result := Gait.defaults()
	result.keyed = false
	for i in 4:
		for channel in CHANNELS:
			result[key(i,channel)] = 0.
	return result

static func ranges() -> Dictionary:
	var result := bounds.duplicate()
	for i in 4:
		for channel in CHANNELS:
			var limit: Vector2 = bounds[channel]
			result[key(i,channel)] = Vector2(limit.x-limit.y, limit.y-limit.x)
	return result

static func key(index: int, channel: String) -> String:
	return "beat%d_%s" % [index, channel]

static func sample(base: Dictionary, phase: float, weight: float) -> Dictionary:
	if weight <= 0. or not base.get("keyed", false):
		return base
	var result := base.duplicate()
	var beat := fposmod(phase, 1.) * 4.
	var index := floori(beat)
	var t := smoothstep(0., 1., beat-index)
	for channel in CHANNELS:
		var start: float = base.get(key(index,channel), 0.)
		var end: float = base.get(key((index+1)%4,channel), 0.)
		var limit: Vector2 = bounds[channel]
		result[channel] = clampf(base[channel] + weight * lerpf(start,end,t),limit.x,limit.y)
	return result
