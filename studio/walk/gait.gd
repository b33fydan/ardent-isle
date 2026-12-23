extends RefCounted
## Artist-facing controls use degrees, centimetres and percentages. The rig's
## original stride uses 100% for gains and zero for pose offsets.

# key, title, minimum, maximum, step, neutral, unit, help
const GROUPS := {
	"Stride": [
		["cadence", "Cadence", 70., 130., 1., 100., "%", "Faster steps shorten the stride at the same travel speed."],
		["stance", "Ground contact", 75., 120., 1., 100., "%", "How much of each cycle a talon spends on the ground."],
		["lift", "Foot lift", 55., 185., 1., 100., "%", "Raise the foot as it passes the planted leg."],
		["width", "Stance width", -5., 12., 1., 0., " cm", "Move each foot inward or outward from its usual track."],
		["toe_out", "Toe angle", -10., 22., 1., 0., "°", "Turn both feet outward for a wider stance."],
		["bounce", "Body bounce", 0., 165., 1., 100., "%", "Raise and lower the hips twice per cycle."],
	],
	"Body": [
		["crouch", "Crouch", 0., 19., 1., 0., " cm", "Lower the hips and bend the knees with the feet planted."],
		["lean", "Forward lean", -12., 24., 1., 0., "°", "Tip the chest forward or pull it back."],
		["head_pitch", "Chin lift", -25., 25., 1., 0., "°", "Lift the beak relative to the chest."],
		["head_turn", "Head turn", -40., 40., 1., 0., "°", "Turn the head to his left with positive values."],
		["sway", "Hip sway", 0., 180., 1., 100., "%", "Shift his weight from side to side."],
		["twist", "Body twist", 0., 170., 1., 100., "%", "Rotate the shoulders against the hips on each step."],
	],
	"Arms": [
		["arm_l", "Left arm", -25., 55., 1., 0., "°", "Bring the free arm forward from the shoulder."],
		["elbow_l", "Left elbow", -20., 40., 1., 0., "°", "Bend the free arm further at the elbow."],
		["arm_r", "Right arm", -25., 55., 1., 0., "°", "Bring the sword arm forward from the shoulder."],
		["elbow_r", "Right elbow", -20., 40., 1., 0., "°", "Bend the sword arm while preserving the blade angle."],
		["swing", "Arm swing", 0., 160., 1., 100., "%", "Set how far the arms pump against the stepping legs."],
		["quill", "Quill lift", -15., 55., 1., 0., "°", "Raise the Crystal Quill toward an upright guard."],
	],
	"Wings": [
		["spread", "Wing spread", 0., 70., 1., 0., "°", "Unfold both fans outward from the wing joints."],
		["sweep", "Wing sweep", -8., 24., 1., 0., "°", "Sweep both wings back behind the shoulders."],
		["flutter", "Feather bounce", 0., 16., 1., 0., "°", "Let the wing tips follow the rise and fall of each step."],
		["tail", "Tail lift", -8., 34., 1., 0., "°", "Raise the tail from its base."],
		["tail_sway", "Tail swing", 0., 240., 1., 100., "%", "Swing the tail with the shifting hips."],
	],
}

static func defaults() -> Dictionary:
	var data := {}
	for group in GROUPS.values():
		for row in group:
			data[row[0]] = row[5]
	return data

static func ranges() -> Dictionary:
	var limits := {}
	for group in GROUPS.values():
		for row in group:
			limits[row[0]] = Vector2(row[2], row[3])
	return limits
