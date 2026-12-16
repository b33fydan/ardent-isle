# Checks the reusable world against its interface, on its own, with no host:
#   "$GODOT" --headless --path . --fixed-fps 30 --script res://isle_world/tests/world_test.gd
extends SceneTree

const WORLD := "res://isle_world/FirstFlameWorld.tscn"
const MARKERS := {
	"Spawn": Vector3(0, 0, 0), "Hearth": Vector3(2, 1.4, -10), "Orchard": Vector3(0, 0, -32),
	"Pear": Vector3(-4, 1.4, -46), "Plum": Vector3(4, 1.4, -58), "Bridge": Vector3(0, 0, -76),
	"Wave": Vector3(0, 0, -88), "Pass": Vector3(0, 0, -105), "Ascent": Vector3(0, 0, -120),
	"Summit": Vector3(0, 12, -180), "Vista": Vector3(0, 15, -185),
}
const ORDER: Array[String] = ["Spawn", "Hearth", "Orchard", "Pear", "Plum", "Bridge", "Wave", "Pass", "Ascent", "Summit", "Vista"]
const BANNED: Array[String] = ["Camera3D", "CharacterBody3D", "RigidBody3D", "WorldEnvironment", "DirectionalLight3D",
	"AudioStreamPlayer", "AudioStreamPlayer3D", "AnimationPlayer", "Timer", "Control", "CanvasLayer"]

var passed := 0
var failed := false
var world: Node3D
var space: PhysicsDirectSpaceState3D


func _initialize() -> void:
	run.call_deferred()


func check(ok: bool, what: String) -> void:
	if ok:
		passed += 1
		print("PASS ", what)
	else:
		failed = true
		print("FAIL ", what)
		push_error(what)


func floor_y(z: float) -> float:
	if z >= -120.0:
		return 0.0
	return (-z - 120.0) / 5.0 if z >= -180.0 else 12.0


func everything(node: Node, into: Array[Node]) -> void:
	into.append(node)
	for child in node.get_children(true):
		everything(child, into)


func blocked(at: Vector3) -> bool:
	var query := PhysicsPointQueryParameters3D.new()
	query.position = at
	query.collision_mask = 1
	return not space.intersect_point(query, 1).is_empty()


func ray(from: Vector3, to: Vector3, exclude: Array[RID] = []) -> Dictionary:
	var query := PhysicsRayQueryParameters3D.create(from, to, 1, exclude)
	return space.intersect_ray(query)


## Free width across the route at one depth, wall to wall through the centre line.
func clear_width(z: float) -> float:
	var y := floor_y(z) + .7
	var middle := Vector3(0, y, z)
	if blocked(middle):
		return 0.0
	var left := ray(middle, Vector3(-30, y, z))
	var right := ray(middle, Vector3(30, y, z))
	if left.is_empty() or right.is_empty():
		return INF
	return right.position.x - left.position.x


func walk(body: CharacterBody3D, from: Vector3, to_z: float) -> Dictionary:
	body.global_position = from
	body.velocity = Vector3.ZERO
	var step := 1.0 / Engine.physics_ticks_per_second
	var worst := 0.0
	var worst_z := 0.0
	var stalled := 0
	var airborne := 0
	var heading := signf(to_z - from.z)
	for i in 4000:
		var before := body.global_position.z
		body.velocity = Vector3(0, body.velocity.y - 17.0 * step, heading * 5.2)
		body.move_and_slide()
		await physics_frame
		var at := body.global_position
		if i > 12:
			var off := absf(at.y - floor_y(at.z))
			if off > worst:
				worst = off
				worst_z = at.z
			if absf(at.z - before) < 5.2 * step * .6:
				stalled += 1
			if not body.is_on_floor():
				airborne += 1
		if (at.z - to_z) * heading >= 0.0:
			break
	return {"worst": worst, "worst_z": worst_z, "stalled": stalled, "airborne": airborne, "x": body.global_position.x, "z": body.global_position.z}


func run() -> void:
	var packed := load(WORLD) as PackedScene
	check(packed != null, "FirstFlameWorld.tscn loads")
	if packed == null:
		quit(1)
		return

	# Calls made before the scene enters the tree must not be lost or crash.
	var early := packed.instantiate() as Node3D
	early.set_lantern_mask(5)
	early.set_dawn(0.0)
	root.add_child(early)
	check(early.get_lantern_mask() == 5 and early.lantern_level(1) == 1.0 and early.lantern_level(2) == 0.0 and early.lantern_level(4) == 1.0,
		"a mask set before the scene is ready is shown once it is")
	early.free()

	var before_nodes := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	world = packed.instantiate() as Node3D
	root.add_child(world)
	for i in 4:
		await physics_frame
	space = root.get_world_3d().direct_space_state

	# --- shape of the scene
	check(world is Node3D and world.get_class() == "Node3D" and world.transform == Transform3D.IDENTITY, "the root is a Node3D at identity")
	check(world.has_method("set_lantern_mask") and world.has_method("set_dawn"), "the root implements set_lantern_mask(mask) and set_dawn(amount)")
	var markers := world.get_node_or_null("Markers") as Node3D
	check(markers != null and markers.get_parent() == world and markers.get_class() == "Node3D" and markers.transform == Transform3D.IDENTITY,
		"Markers is a direct child Node3D at identity")
	var exact := markers != null and markers.get_child_count() == ORDER.size()
	if markers:
		for title in ORDER:
			var marker := markers.get_node_or_null(title) as Marker3D
			if marker == null or marker.get_parent() != markers or not marker.position.is_equal_approx(MARKERS[title]) or marker.basis != Basis.IDENTITY:
				exact = false
				print("  marker ", title, " is ", marker.position if marker else "missing")
	check(exact, "the eleven Marker3D children carry the exact names and positions")
	var monotone := true
	for i in range(2, ORDER.size()):
		if MARKERS[ORDER[i]].z >= MARKERS[ORDER[i - 1]].z and ORDER[i - 1] != "Spawn":
			monotone = false
	check(monotone, "the route runs toward -Z from marker to marker")

	var all: Array[Node] = []
	everything(world, all)
	var found: Array[String] = []
	var scripted: Array[String] = []
	var lights := 0
	var bodies := 0
	var layered := true
	var areas_clear := true
	for node in all:
		for kind in BANNED:
			if node.is_class(kind):
				found.append("%s (%s)" % [node.name, kind])
		if node != world and node.get_script() != null:
			scripted.append(String(node.name))
		if node is Light3D:
			lights += 1
		if node is StaticBody3D:
			bodies += 1
			if (node as StaticBody3D).collision_layer != 1:
				layered = false
		elif node is CollisionObject3D and (node as CollisionObject3D).collision_layer & 1 != 0:
			areas_clear = false
	check(found.is_empty(), "no camera, player, WorldEnvironment, sunlight, audio or interface in the world %s" % [found])
	check(scripted.is_empty(), "only the root carries a script %s" % [scripted])
	var methods: Array[String] = []
	for entry in (world.get_script() as Script).get_script_method_list():
		methods.append(entry.name)
	check(not ("_input" in methods or "_unhandled_input" in methods or "_unhandled_key_input" in methods or "_physics_process" in methods),
		"the world reads no input and moves nothing on its own account")
	check(root.get_camera_3d() == null and root.get_world_3d().environment == null, "the world brings no active camera and no environment")
	check(bodies >= 3 and layered and areas_clear, "footing, boundaries and solid obstacles are StaticBody3D on layer 1, and nothing else is (%d bodies)" % bodies)
	check(lights <= 4, "no per-window lights: %d Light3D nodes for %d panes and %d lamps" % [lights, world.pane_order.size(), world.lamp_order.size()])
	var shapes := true
	for title: String in ["Hearth", "Pear", "Plum"]:
		var lantern := world.find_child("Lantern" + title, true, false) as Node3D
		var where: Vector3 = MARKERS[title]
		if lantern == null or not lantern.is_visible_in_tree():
			shapes = false
			continue
		var meshes := lantern.find_children("*", "MeshInstance3D", true, false)
		if lantern is MeshInstance3D:
			meshes.append(lantern)
		var near := false
		for mesh: MeshInstance3D in meshes:
			var box := mesh.global_transform * mesh.get_aabb()
			if box.grow(.6).has_point(where) and box.size.length() > .3:
				near = true
		if not near:
			shapes = false
	world.set_lantern_mask(0)
	world.set_dawn(0.0)
	world.settle()
	check(shapes, "each lantern is a visible shape at its marker while unlit")

	# --- footing, measured with rays once physics is running
	var footing := world.get_node("Collision/Footing") as StaticBody3D
	var others: Array[RID] = [(world.get_node("Collision/Boundaries") as StaticBody3D).get_rid(), (world.get_node("Collision/Obstacles") as StaticBody3D).get_rid()]
	var worst := 0.0
	var holes := 0
	var samples := 0
	var z := 5.9
	while z >= -189.9:
		for x: float in [-4.6, -2.3, 0.0, 2.3, 4.6]:
			var hit := ray(Vector3(x, 40, z), Vector3(x, -8, z), others)
			samples += 1
			if hit.is_empty() or hit.collider != footing:
				holes += 1
			else:
				worst = maxf(worst, absf(hit.position.y - floor_y(z)))
		z -= .35
	check(holes == 0, "continuous footing from Z=+6 to Z=-190 (%d rays, %d holes)" % [samples, holes])
	check(worst < .005, "floor is y=0 to z=-120, (-z-120)/5 on the ramp to z=-180, then y=12 (worst error %.4f m)" % worst)

	var narrowest := 99.0
	var narrow_at := 0.0
	var open_least := 99.0
	var bridge_least := 99.0
	var bridge_most := 0.0
	z = 5.0
	while z >= -189.0:
		var width := clear_width(z)
		if width < narrowest:
			narrowest = width
			narrow_at = z
		if z <= 4.0 and z >= -66.0:
			open_least = minf(open_least, width)
		if z <= -79.0 and z >= -113.0:
			bridge_least = minf(bridge_least, width)
			bridge_most = maxf(bridge_most, width)
		z -= 1.0
	check(narrowest >= 9.95, "the clear path is at least 10 m wide everywhere (narrowest %.1f m at z=%.0f)" % [narrowest, narrow_at])
	check(open_least >= 15.95, "village and orchard open to at least 16 m (least %.1f m)" % open_least)
	check(bridge_least >= 9.95 and bridge_most <= 10.15, "the bridge is 10 m between its rails (%.1f to %.1f m)" % [bridge_least, bridge_most])
	check(blocked(Vector3(0, 1, 6.6)) and blocked(Vector3(0, 13, -190.6)) and blocked(Vector3(-5.6, 1, -96)) and blocked(Vector3(5.6, 1, -96)) and blocked(Vector3(9.6, 1, -20)),
		"boundaries close the south end, the summit edge, both rails and the village sides")

	var sight := true
	for pair: Array in [[Vector3(0, 1.2, -1), "Hearth"], [Vector3(-3, 1.2, -2), "Hearth"], [Vector3(0, 1.2, -33), "Pear"], [Vector3(0, 1.2, -33), "Plum"],
			[Vector3(3.5, 1.2, -40), "Pear"], [Vector3(-3.5, 1.2, -44), "Plum"], [Vector3(-5, 1.2, -62), "Pear"], [Vector3(0, 1.2, -70), "Plum"]]:
		if not ray(pair[0], MARKERS[pair[1]]).is_empty():
			sight = false
			print("  blocked: ", pair)
	check(sight, "nothing solid stands between the path and a lantern")

	# --- a body the size of the hero crosses every seam
	var body := CharacterBody3D.new()
	var capsule := CapsuleShape3D.new()
	capsule.radius = .42
	capsule.height = 1.3
	var shape := CollisionShape3D.new()
	shape.shape = capsule
	shape.position.y = .65
	body.add_child(shape)
	body.collision_layer = 4
	body.collision_mask = 1
	body.floor_snap_length = .5
	body.floor_max_angle = deg_to_rad(50)
	root.add_child(body)
	var smooth_run := true
	for x: float in [0.0, -4.4, 4.4, 2.0]:
		var up: Dictionary = await walk(body, Vector3(x, .05, -66), -186.0)
		var down: Dictionary = await walk(body, Vector3(x, 12.05, -186), -66.0)
		for trip: Dictionary in [up, down]:
			if trip.stalled > 0 or trip.worst > .03 or trip.airborne > 0 or absf(trip.x - x) > .02:
				smooth_run = false
				print("  lane x=", x, " ", trip)
	check(smooth_run, "no snag where orchard, bridge, ramp and summit meet, uphill or down, along four lanes")
	var held: Dictionary = await walk(body, Vector3(0, .05, 2), 12.0)
	check(held.z < 6.0, "the south boundary holds a walking body (stopped at z=%.2f)" % held.z)
	body.free()

	# --- lantern mask
	var masks_ok := true
	var lamp_groups: PackedInt32Array = world.lamp_group
	var panes: int = world.pane_order.size()
	for mask in 8:
		world.set_lantern_mask(mask)
		world.settle()
		var levels: PackedFloat32Array = world.light_levels()
		for i in 3:
			var want := float(mask & (1 << i) != 0)
			var light := world.get_node("Glow/Light" + ORDER[[1, 3, 4][i]]) as OmniLight3D
			if world.lantern_level(1 << i) != want or light.visible != (want > 0.0):
				masks_ok = false
		if world.get_lantern_mask() != mask or world.home_window_level() != 0.0:
			masks_ok = false
		if world.bridge_invitation() != float(mask & 6 == 6):
			masks_ok = false
		# Street lamps answer their lantern; every home window stays cold.
		for i in lamp_groups.size():
			var want := 0.0
			if lamp_groups[i] == 1:
				want = float(mask & 1 != 0)
			elif lamp_groups[i] == 2:
				want = float(mask & 6 == 6)
			if levels[panes + i] != want:
				masks_ok = false
		for i in panes:
			if levels[i] > .25:
				masks_ok = false
	check(masks_ok, "all eight masks: bits 1, 2, 4 light Hearth, Pear, Plum and nothing else wakes")
	world.set_lantern_mask(0)
	world.settle()
	var dark := true
	for level in world.light_levels():
		if level != 0.0:
			dark = false
	check(dark and world.lantern_level(1) + world.lantern_level(2) + world.lantern_level(4) == 0.0, "mask 0 is dark")
	world.set_lantern_mask(7)
	check(world.lantern_level(1) * world.lantern_level(2) * world.lantern_level(4) == 1.0, "mask 7 lights all three")
	world.set_lantern_mask(15)
	check(world.get_lantern_mask() == 7, "bits above 4 are ignored")

	# --- dawn
	var dawn_ok := true
	for mask: int in [0, 3, 7]:
		world.set_lantern_mask(mask)
		world.set_dawn(1.0)
		for level in world.light_levels():
			if level != 1.0:
				dawn_ok = false
		if world.lantern_level(1) != 1.0 or world.lantern_level(2) != 1.0 or world.lantern_level(4) != 1.0 or world.home_window_level() != 1.0:
			dawn_ok = false
	check(dawn_ok, "dawn 1.0 lights every lamp and window whatever the mask")
	world.set_lantern_mask(2)
	world.set_dawn(0.0)
	world.settle()
	var respects: bool = world.lantern_level(2) == 1.0 and world.lantern_level(1) == 0.0 and world.lantern_level(4) == 0.0 and world.home_window_level() == 0.0
	for level in world.light_levels():
		if level != 0.0:
			respects = false
	check(respects, "dawn 0.0 falls back to the mask")

	world.set_lantern_mask(0)
	var rising: Array[PackedFloat32Array] = []
	var steady := true
	for step in 201:
		world.set_dawn(step / 200.0)
		var now: PackedFloat32Array = world.light_levels()
		now.append(world.home_window_level())
		if step > 0:
			for i in now.size():
				if now[i] < rising[step - 1][i]:
					steady = false
		rising.append(now)
	var same := true
	for step in range(200, -1, -1):
		world.set_dawn(step / 200.0)
		var now: PackedFloat32Array = world.light_levels()
		now.append(world.home_window_level())
		if now != rising[step]:
			same = false
	check(steady and same, "intermediate dawn scrubs the cascade forward and back to the same picture")

	var downhill := true
	var lamp_points: PackedVector3Array = world.lamp_points
	var lamp_order: PackedFloat32Array = world.lamp_order
	for i in lamp_order.size():
		for j in lamp_order.size():
			# Red Scarf's own door lamp and chimney (group 9) are held back on purpose.
			if lamp_groups[i] != 9 and lamp_points[i].z < lamp_points[j].z - 4.0 and lamp_order[i] > lamp_order[j] + .001:
				downhill = false
				print("  lamp ", lamp_points[i], " ", lamp_order[i], " waits for ", lamp_points[j], " ", lamp_order[j])
	var pane_order: PackedFloat32Array = world.pane_order
	var pane_xforms: Array[Transform3D] = world.pane_xforms
	for i in pane_order.size():
		for j in pane_order.size():
			if pane_xforms[i].origin.z < pane_xforms[j].origin.z - 6.0 and pane_order[i] > pane_order[j] + .03 and world.pane_kind[i] != 1:
				downhill = false
				print("  pane ", pane_xforms[i].origin, " ", pane_order[i], " waits for ", pane_xforms[j].origin, " ", pane_order[j])
	check(downhill, "lights wake from the summit down: higher lamps and windows never wait for lower ones")

	var last_other := 0.0
	var first_home := 2.0
	for step in 1001:
		var amount := step / 1000.0
		world.set_dawn(amount)
		var levels: PackedFloat32Array = world.light_levels()
		var home := -1
		for i in panes:
			if world.pane_group[i] == 9 and world.pane_kind[i] == 1:
				home = i
		var others_done := true
		for i in levels.size():
			if i != home and levels[i] < 1.0:
				others_done = false
		if not others_done:
			last_other = amount
		if world.home_window_level() > 0.0 and first_home > 1.0:
			first_home = amount
	check(first_home > last_other and first_home < 1.0, "the little round window is the last light to come back (others done by %.3f, window starts at %.3f)" % [last_other, first_home])
	var window: Vector3 = world.home_window_position()
	check(window.distance_to(Vector3(0, 5, 14)) < 12.0 and window.z > 6.0 and window.y > 2.5, "Red Scarf's round window faces the mountain from behind Spawn %s" % window)

	# --- repeated calls
	world.set_dawn(0.0)
	world.set_lantern_mask(0)
	world.settle()
	for i in 3:
		await process_frame
	var nodes_before := Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	var objects_before := Performance.get_monitor(Performance.OBJECT_COUNT)
	var resources_before := Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)
	var children_before := all.size()
	for i in 600:
		world.set_lantern_mask(i % 8)
		world.set_dawn(fposmod(i * .137, 1.0))
		world.set_gust(fposmod(i * .31, 1.0))
		if i % 40 == 0:
			world.settle()
			await process_frame
	world.set_dawn(0.0)
	world.set_lantern_mask(0)
	world.set_gust(0.0)
	world.settle()
	for i in 3:
		await process_frame
	var again: Array[Node] = []
	everything(world, again)
	check(again.size() == children_before and Performance.get_monitor(Performance.OBJECT_NODE_COUNT) == nodes_before
		and Performance.get_monitor(Performance.OBJECT_COUNT) == objects_before and Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT) == resources_before,
		"1200 repeated calls leave the same %d nodes and %d objects" % [children_before, int(objects_before)])
	dark = true
	for level in world.light_levels():
		if level != 0.0:
			dark = false
	check(dark and world.bridge_invitation() == 0.0, "dawn and mask reset to a dark world")

	world.free()
	await process_frame
	check(Performance.get_monitor(Performance.OBJECT_NODE_COUNT) == before_nodes, "freeing the world leaves nothing behind")
	print("%d checks passed%s" % [passed, "" if not failed else ", with failures"])
	quit(1 if failed else 0)
