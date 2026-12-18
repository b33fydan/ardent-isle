# godot --headless --script tools/studio_profiles_test.gd
extends SceneTree

const Profiles := preload("res://studio/profiles.gd")
const DEFAULTS := {"speed": 4.5, "lean": true}
const LIMITS := {"speed": Vector2(1, 10)}
var failures := 0

func check(ok: bool, label: String) -> void:
	if ok:
		print("PASS ", label)
	else:
		failures += 1
		push_error(label)

func _initialize() -> void:
	# An isolated store and exports folder. Never touch the player's profiles.
	var base := OS.get_environment("TEMP")
	if base.is_empty():
		base = OS.get_cache_dir()
	var folder := base.path_join("ardent-studio-" + Crypto.new().generate_random_bytes(8).hex_encode())
	var path := folder.path_join("profiles.json")
	var studio := Profiles.new(DEFAULTS, LIMITS, path)
	check(studio.current == DEFAULTS and studio.slots.A == DEFAULTS and studio.slots.B == DEFAULTS, "fresh defaults")
	var tune := {"speed": 7.25, "lean": false}
	studio.current = tune
	check(studio.save_named("  Élan  ", tune), "save a named preset")
	check(not studio.save_named("élan", DEFAULTS) and studio.presets.size() == 1, "refuse duplicates")
	check(not studio.save_named("   ", tune) and not studio.save_named("line\nbreak", tune), "refuse invalid names")
	check(studio.store_slot("A", tune) and not studio.store_slot("X", tune), "store only in A or B")
	tune.speed = 9.0
	check(studio.slots.A.speed == 7.25 and studio.presets["Élan"].speed == 7.25, "independent snapshots")
	check(studio.store_slot("B", {"speed": 99, "lean": 0, "extra": true}), "store sanitized input")
	var restored := Profiles.new(DEFAULTS, LIMITS, path)
	check(restored.current == tune and restored.presets == studio.presets, "restore last session and presets")
	check(restored.slots.A.speed == 7.25 and restored.slots.B == {"speed": 10.0, "lean": true}, "restore both slots with validated settings")
	check(restored.save_named("Élan", tune, true) and restored.presets["Élan"] == tune, "explicit preset update")
	check(not studio.delete_named("Élan") and studio.presets.has("Élan"), "prevent stale session overwrite")
	check(restored.delete_named("élan") and Profiles.new(DEFAULTS, LIMITS, path).presets.is_empty(), "persist deletion")
	restored.current = {"speed": -1.0}
	check(restored.persist() and Profiles.new(DEFAULTS, LIMITS, path).current == {"speed": 1.0, "lean": true}, "persist validated current settings")
	check(JSON.parse_string(studio.copy_text({"speed": NAN, "lean": "bad"})) == DEFAULTS, "invalid values fall back to defaults")
	var first := studio.export_json(tune)
	var second := studio.export_json(DEFAULTS)
	check(first.is_absolute_path() and first != second and JSON.parse_string(FileAccess.get_file_as_string(first)) == tune, "unique readable exports")
	var tuning = preload("res://studio/tuning.gd")
	var heroes := Profiles.new(tuning.defaults(), tuning.ranges(), path)
	for old in [true,false]:
		var setup: Dictionary = JSON.parse_string(heroes.copy_text({"falcon":old, "distance":3.25}))
		check(setup.hero == ("Falcon-Man" if old else "Chicken") and setup.distance == 3.25, "preserve legacy hero and camera settings")
	check(JSON.parse_string(heroes.copy_text({"hero":"unknown"})).hero == "Griffin", "invalid hero falls back to Griffin")
	for invalid in ["{ broken", '{"version":"unexpected"}', '{"version":1, "slots":[]}']:
		var broken := FileAccess.open(path, FileAccess.WRITE)
		broken.store_string(invalid)
		broken.close()
		var recovery := Profiles.new(DEFAULTS, LIMITS, path)
		check(not recovery.problem.is_empty() and not recovery.persist() and FileAccess.get_file_as_string(path) == invalid, "preserve corrupt user data")
	for file in [first, second, path]:
		if not file.is_empty():
			DirAccess.remove_absolute(file)
	DirAccess.remove_absolute(folder.path_join("movement_exports"))
	check(DirAccess.remove_absolute(folder) == OK, "no temporary files left")
	quit(1 if failures else 0)
