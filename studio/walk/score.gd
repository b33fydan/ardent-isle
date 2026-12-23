extends RefCounted
## Only Save changes the on-disk walk. Edits and key poses survive a round
## trip to the field without touching the movement or weather JSON.
const Profiles := preload("res://studio/profiles.gd")
const Accents := preload("res://studio/walk/accents.gd")
const WALK_01 := "res://studio/walk/walk-01.json"
var styles := {
	"Original": {},
	"Stalk": {"cadence":85., "crouch":12., "lean":16., "head_pitch":13., "sway":65.,
		"bounce":30., "lift":76., "arm_r":15., "quill":25., "sweep":14., "spread":10.},
	"Proud": {"cadence":92., "lean":-6., "lift":150., "head_pitch":5., "twist":120.,
		"arm_l":6., "elbow_r":15., "quill":23., "spread":36., "flutter":6., "tail":17.}
}
var store: Profiles
var draft: Dictionary
var original := Accents.defaults()
var history: Array[Dictionary] = []
var future: Array[Dictionary] = []
var _last := ""

func _init(path: String) -> void:
	store = Profiles.new(original,Accents.ranges(),path)
	draft = store.current.duplicate()
	# The previous local walk stays on its owner's machine. Walk 01 is
	# reproducible even after further edits to the active profile.
	if store.presets.has("Walk 00"):
		styles["Walk 00"] = store.presets["Walk 00"]
	styles["Walk 01"] = JSON.parse_string(FileAccess.get_file_as_string(WALK_01))

func has_beat(i: int) -> bool:
	for axis in Accents.CHANNELS:
		if not is_zero_approx(draft[Accents.key(i,axis)]):
			return true
	return false

func record(key := "") -> void:
	if key.is_empty() or key != _last:
		history.append(draft.duplicate())
		if history.size() > 64:
			history.pop_front()
	_last = key
	future.clear()

func end_drag() -> void:
	_last = ""

func travel(back: bool) -> void:
	var source := history if back else future
	var target := future if back else history
	if not source.is_empty():
		target.append(draft)
		draft = source.pop_back()
		end_drag()

func style(title: String) -> void:
	record()
	draft = original.duplicate()
	draft.merge(styles[title],true)

func edit(axis: String, value: float, beat: int) -> void:
	if beat < 0:
		record(axis)
		draft[axis] = value
	else:
		var channel := Accents.key(beat,axis)
		record(channel)
		draft[channel] = value - draft[axis]
		draft.keyed = true

func clear_beat(i: int) -> void:
	record()
	for axis in Accents.CHANNELS:
		draft[Accents.key(i,axis)] = 0.
	draft.keyed = has_beat(0) or has_beat(1) or has_beat(2) or has_beat(3)

func restore() -> void:
	record()
	draft = store.current.duplicate()

func save() -> bool:
	var previous := store.current
	store.current = draft.duplicate()
	if store.persist():
		return true
	store.current = previous
	return false
