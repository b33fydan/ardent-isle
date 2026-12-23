extends RefCounted

# Movement Studio owns its data. Nothing is written to the encounter or project.
const VERSION := 1
const MAX_NAME := 48
var presets := {}
var slots := {}
var current := {}
var active_slot := "A"
var problem := ""
var _defaults: Dictionary
var _ranges: Dictionary
var _path: String
var _loaded_hash := ""
var _load_error := ""

func _init(defaults: Dictionary, ranges: Dictionary, path: String = "user://movement_studio.json") -> void:
	_defaults = defaults.duplicate()
	_ranges = ranges.duplicate()
	_path = ProjectSettings.globalize_path(path)
	current = _defaults.duplicate()
	slots = {"A": _defaults.duplicate(), "B": _defaults.duplicate()}
	if defaults.has("light"):
		# A separate slot leaves even a pair of heavily edited legacy setups intact.
		active_slot = "Flame"
		slots.Flame = preload("res://studio/tuning.gd").flame()
		current = slots.Flame.duplicate()
	if FileAccess.file_exists(_path):
		_loaded_hash = FileAccess.get_sha256(_path)
		if _loaded_hash.is_empty() or not _load():
			_load_error = "Cannot read the studio file. Export your settings to keep them."
			problem = _load_error

func _load() -> bool:
	var json := JSON.new()
	if json.parse(FileAccess.get_file_as_string(_path)) != OK or not json.data is Dictionary:
		return false
	var data: Dictionary = json.data
	var version: Variant = data.get("version")
	if not (version is int or version is float) or version != VERSION:
		return false
	if not data.get("current") is Dictionary \
			or not data.get("presets") is Dictionary or not data.get("slots") is Dictionary:
		return false
	var names := {}
	for key in data.presets:
		var label: String = key.strip_edges()
		if not _valid_name(label) or names.has(label.to_lower()) or not data.presets[key] is Dictionary:
			return false
		names[label.to_lower()] = true
	for key in slots:
		if key == "Flame" and not data.slots.has(key):
			continue
		if not data.slots.get(key) is Dictionary:
			return false
		slots[key] = _clean(data.slots[key])
	if not slots.has("Flame") or data.slots.has("Flame"):
		current = _clean(data.current)
		var selected: Variant = data.get("active_slot")
		if selected is String and slots.has(selected):
			active_slot = selected
		else:
			active_slot = "B" if current == slots.B and current != slots.A else "A"
	for key in data.presets:
		presets[key.strip_edges()] = _clean(data.presets[key])
	return true

func _clean(settings: Dictionary) -> Dictionary:
	var result := _defaults.duplicate()
	for key in _defaults:
		var value: Variant = settings.get(key)
		if key == "hero":
			if value is String and value in preload("res://studio/tuning.gd").HEROES:
				result.hero = value
			elif settings.get("falcon") is bool:
				# Keep both characters selectable in pre-griffin setups.
				result.hero = "Falcon-Man" if settings.falcon else "Chicken"
		elif _defaults[key] is bool:
			if value is bool:
				result[key] = value
		elif (value is int or value is float) and is_finite(value):
			var limits: Vector2 = _ranges[key]
			result[key] = clampf(value, limits.x, limits.y)
	return result

func _valid_name(label: String) -> bool:
	if label.is_empty() or label.length() > MAX_NAME:
		return false
	for i in label.length():
		if label.unicode_at(i) < 32:
			return false
	return true

func _existing_name(label: String) -> String:
	for key in presets:
		if key.to_lower() == label.to_lower():
			return key
	return ""

func save_named(label: String, settings: Dictionary, overwrite: bool = false) -> bool:
	label = label.strip_edges()
	if not _valid_name(label):
		problem = "Use a preset name of 1–%d characters." % MAX_NAME
		return false
	var existing := _existing_name(label)
	if not existing.is_empty():
		if not overwrite:
			problem = "That preset already exists."
			return false
		label = existing
	var updated := presets.duplicate()
	updated[label] = _clean(settings)
	return _commit(updated, slots)

func delete_named(label: String) -> bool:
	var updated := presets.duplicate()
	if not updated.erase(_existing_name(label.strip_edges())):
		problem = "Choose a saved preset first."
		return false
	return _commit(updated, slots)

func store_slot(letter: String, settings: Dictionary) -> bool:
	if letter not in ["A", "B"]:
		problem = "Choose slot A or B."
		return false
	var updated := slots.duplicate()
	updated[letter] = _clean(settings)
	return _commit(presets, updated)

func persist() -> bool:
	return _commit(presets, slots)

func _commit(named: Dictionary, snapshots: Dictionary) -> bool:
	if not _load_error.is_empty():
		problem = _load_error
		return false
	var hash_now := FileAccess.get_sha256(_path) if FileAccess.file_exists(_path) else ""
	if hash_now != _loaded_hash:
		problem = "Studio file changed elsewhere. Export your settings and reopen the studio."
		return false
	var data := {"version": VERSION, "active_slot": active_slot, "current": _clean(current), "presets": named, "slots": snapshots}
	var text := JSON.stringify(data, "  ", false)
	if not _write(_path, text):
		return false
	_loaded_hash = text.sha256_text()
	presets = named
	slots = snapshots
	return true

func copy_text(settings: Dictionary) -> String:
	return JSON.stringify(_clean(settings), "  ")

func export_json(settings: Dictionary, prefix := "movement") -> String:
	var folder := _path.get_base_dir().path_join("movement_exports")
	var stamp := Time.get_datetime_string_from_system().replace(":", "-")
	var path := folder.path_join("%s-%s-%s.json" % [prefix, stamp, _unique_id()])
	return path if _write(path, copy_text(settings)) else ""

func _unique_id() -> String:
	return Crypto.new().generate_random_bytes(8).hex_encode()

func _write(path: String, text: String) -> bool:
	# Write and verify a sibling before replacing the live file.
	problem = "Could not save studio settings. Check free space and permissions."
	if DirAccess.make_dir_recursive_absolute(path.get_base_dir()) != OK:
		return false
	var temp := path + "." + _unique_id() + ".tmp"
	var file := FileAccess.open(temp, FileAccess.WRITE)
	if not file:
		return false
	file.store_string(text)
	file.close()
	if FileAccess.get_sha256(temp) != text.sha256_text() or DirAccess.rename_absolute(temp, path) != OK:
		DirAccess.remove_absolute(temp)
		return false
	problem = ""
	return true
