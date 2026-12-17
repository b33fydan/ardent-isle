extends Node3D
## What happens to the hero on the way up: the wing shadow over the square, the
## ember wave to leap and the low pass to dodge. Preview only. The world scene
## carries none of it, and the Phoenix is only ever a shadow here.

signal caught(what: String)
signal cleared(what: String)
signal sounded(what: String)

enum Wave { ARMED, ROLLING, DONE }
enum Pass { ARMED, LOCK, SWEEP, GONE, DONE }

const Ember := preload("res://isle_world/materials/ember.tres")
const Shade := preload("res://isle_world/preview/shadow.gdshader")
const STRIP := .05
const WAVE_TRIGGER := -83.0
const WAVE_START := -106.0
const WAVE_END := -77.0
const WAVE_SPEED := 6.2
const LEAP_CLEAR := .32
const PASS_TRIGGER := -97.0
const WARN := .9
const CONTACT := 1.05
const WIDTH := 1.95
const SPAN := 27.0
const SQUARE := 4.0
const SQUARE_SPAN := 36.0
const CHIPS := 60
const MARKS := 70
const STREAKS := 36

var hero: CharacterBody3D
var wave := Wave.ARMED
var wave_z := WAVE_START
var wave_cleared := false
var passing := Pass.ARMED
var pass_time := 0.0
var pass_z := -150.0
var lane_x := 0.0
var gust := 0.0
var shade := 0.0
var clock := 0.0
var _wave_checked := false
var _square := SQUARE + 1.0
var _from := -134.0
var _notice := 0.0
var _wings := Node3D.new()
var _shadow := ShaderMaterial.new()
var _wing_l := MeshInstance3D.new()
var _wing_r := MeshInstance3D.new()
var _chips := MultiMesh.new()
var _chip_node: MultiMeshInstance3D
var _chip_glow := OmniLight3D.new()
var _marks := MultiMesh.new()
var _mark_node: MultiMeshInstance3D
var _streaks := MultiMesh.new()
var _streak_node: MultiMeshInstance3D


func _ready() -> void:
	_shadow.shader = Shade
	var wing := PackedVector2Array([Vector2(.03, -.1), Vector2(.2, -.17), Vector2(.4, -.12), Vector2(.5, -.02),
		Vector2(.455, .02), Vector2(.41, .0), Vector2(.385, .07), Vector2(.33, .035), Vector2(.3, .115),
		Vector2(.24, .075), Vector2(.2, .15), Vector2(.13, .105), Vector2(.03, .13)])
	var trunk := PackedVector2Array([Vector2(0, -.2), Vector2(.035, -.12), Vector2(.035, .14), Vector2(.1, .36),
		Vector2(.035, .33), Vector2(0, .43), Vector2(-.035, .33), Vector2(-.1, .36), Vector2(-.035, .14), Vector2(-.035, -.12)])
	var mirrored := PackedVector2Array()
	for p in wing:
		mirrored.append(Vector2(-p.x, p.y))
	var body := MeshInstance3D.new()
	var parts: Array[MeshInstance3D] = [body, _wing_l, _wing_r]
	var outlines: Array[PackedVector2Array] = [trunk, mirrored, wing]
	for i in 3:
		parts[i].mesh = _cutout(outlines[i])
		parts[i].material_override = _shadow
		parts[i].cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		# The shader lifts the shadow onto the ramp, away from where the mesh sits.
		parts[i].extra_cull_margin = 16.0
		_wings.add_child(parts[i])
	_wings.hide()
	add_child(_wings)
	var chip := BoxMesh.new()
	chip.size = Vector3(.31, .11, .18)
	_chip_node = _swarm(_chips, chip, CHIPS)
	_chip_glow.light_color = Color("#ff7211")
	_chip_glow.omni_range = 4.6
	_chip_glow.hide()
	add_child(_chip_glow)
	var dash := BoxMesh.new()
	dash.size = Vector3(.12, .03, .62)
	_mark_node = _swarm(_marks, dash, MARKS)
	var streak := BoxMesh.new()
	streak.size = Vector3(.07, .07, 1.0)
	_streak_node = _swarm(_streaks, streak, STREAKS)


## A flat silhouette cut into strips across the route, so the shader can lay
## it over the foot of the ramp without the long triangles cutting through.
func _cutout(points: PackedVector2Array) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	var low := INF
	var high := -INF
	for p in points:
		low = minf(low, p.y)
		high = maxf(high, p.y)
	var edge := low
	while edge < high:
		var strip := PackedVector2Array([Vector2(-1, edge), Vector2(1, edge), Vector2(1, edge + STRIP), Vector2(-1, edge + STRIP)])
		for piece in Geometry2D.intersect_polygons(points, strip):
			for i in Geometry2D.triangulate_polygon(piece):
				tool.set_normal(Vector3.UP)
				tool.add_vertex(Vector3(piece[i].x, 0, piece[i].y))
		edge += STRIP
	return tool.commit()


func _swarm(swarm: MultiMesh, mesh: Mesh, count: int) -> MultiMeshInstance3D:
	swarm.transform_format = MultiMesh.TRANSFORM_3D
	swarm.use_colors = true
	swarm.mesh = mesh
	swarm.instance_count = count
	for i in count:
		swarm.set_instance_transform(i, Transform3D(Basis.IDENTITY.scaled(Vector3.ZERO), Vector3.ZERO))
		swarm.set_instance_color(i, Color(0, 0, 0, 0))
	var node := MultiMeshInstance3D.new()
	node.multimesh = swarm
	node.material_override = Ember
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.custom_aabb = AABB(Vector3(-12, -2, -160), Vector3(24, 12, 120))
	node.hide()
	add_child(node)
	return node


## The wing shadow that crosses the village square as the journey opens.
func sweep_square(delay: float) -> void:
	_square = -delay


## Put hazards back after a miss. A wave already leapt stays leapt.
func rearm() -> void:
	wave = Wave.DONE if wave_cleared else Wave.ARMED
	passing = Pass.ARMED
	_quiet()


func finish() -> void:
	wave = Wave.DONE
	wave_cleared = true
	passing = Pass.DONE
	_quiet()


func busy() -> bool:
	return wave == Wave.ROLLING or passing in [Pass.LOCK, Pass.SWEEP]


func crossed() -> bool:
	return wave == Wave.DONE and wave_cleared and passing == Pass.DONE


## True while the hero stands in the marked lane before the pass arrives.
func in_lane() -> bool:
	return passing in [Pass.LOCK, Pass.SWEEP] and absf(hero.global_position.x - lane_x) < WIDTH


## 1 down to 0 as the pass closes on the hero.
func time_left() -> float:
	if passing == Pass.LOCK:
		return 1.0
	return clampf(1.0 - pass_time / CONTACT, 0, 1) if passing == Pass.SWEEP else 0.0


func _quiet() -> void:
	_chip_node.hide()
	_chip_glow.hide()
	_mark_node.hide()
	_streak_node.hide()
	_notice = 0.0
	if _square > SQUARE:
		_wings.hide()
	hero.dodge_bias = 0.0


## Lay the wing shadow on the floor at a point. The bird itself is never drawn.
func _hover(ground: Vector3, heading: float, flap: float, strength: float, span: float) -> void:
	_wings.show()
	_wings.scale = Vector3.ONE * span
	_wings.position = Vector3(ground.x, 0, ground.z)
	_wings.rotation.y = heading
	# A wing on its way up or down throws a narrower shadow.
	_wing_l.scale.x = cos(flap * 2.3)
	_wing_r.scale.x = cos(flap * 2.3)
	_shadow.set_shader_parameter("strength", strength)


func _process(delta: float) -> void:
	delta = minf(delta, .06)
	clock += delta
	gust = move_toward(gust, 0, delta * .9)
	shade = move_toward(shade, 0, delta * 2.5)
	if hero == null or hero.staged:
		return
	var at := hero.global_position
	_fly_square(delta, at)
	_roll(delta, at)
	_dive(delta, at)


func _fly_square(delta: float, at: Vector3) -> void:
	if _square > SQUARE:
		return
	var before := _square
	_square += delta
	if _square < 0:
		return
	if before < 0:
		sounded.emit("wing")
	if _square > SQUARE:
		_wings.hide()
		return
	var u := _square / SQUARE
	var z := lerpf(16.0, -60.0, u)
	_hover(Vector3(2.4 * sin(u * 2.4) - 1.0, 0, z), 0.0, .3 * sin(u * TAU * 1.5), .8 * smoothstep(0.0, .06, u) * (1.0 - smoothstep(.9, 1.0, u)), SQUARE_SPAN)
	var over := exp(-pow((z - at.z) / 9.0, 2))
	shade = maxf(shade, over * .8)
	gust = maxf(gust, over * .9)


func _roll(delta: float, at: Vector3) -> void:
	if wave == Wave.ARMED:
		if at.z < WAVE_TRIGGER and at.z > WAVE_START + 6.0:
			wave = Wave.ROLLING
			wave_z = WAVE_START
			_wave_checked = false
			sounded.emit("wave")
		return
	if wave != Wave.ROLLING:
		return
	wave_z += WAVE_SPEED * delta
	_chip_node.show()
	_chip_glow.show()
	var fade := smoothstep(WAVE_START, WAVE_START + 3.0, wave_z) * (1.0 - smoothstep(WAVE_END - 2.0, WAVE_END, wave_z))
	for i in CHIPS:
		var phase := clock * 14 + i * .81
		var spot := Vector3((i - CHIPS * .5 + .5) * .172, .21 + .121 * sin(phase), wave_z + .08 * sin(i * .418 + clock * 4))
		_chips.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(i * .27 + clock * 6, 0, .53 * cos(phase))), spot))
		_chips.set_instance_color(i, Color(1.0, .42, .12, fade) if i % 2 else Color(1.0, .74, .3, fade))
	_chip_glow.position = Vector3(at.x, .56, wave_z)
	_chip_glow.light_energy = 3.6 * fade
	if not _wave_checked and wave_z >= at.z:
		_wave_checked = true
		if hero.lift < LEAP_CLEAR:
			caught.emit("wave")
		else:
			wave_cleared = true
			cleared.emit("wave")
	if wave_z > WAVE_END:
		# A wave the hero backed away from comes again.
		wave = Wave.DONE if wave_cleared else Wave.ARMED
		_chip_node.hide()
		_chip_glow.hide()


func _dive(delta: float, at: Vector3) -> void:
	# The shadow is laid ahead of the hero as drawn, between physics ticks, so
	# it keeps an even course on screen. The trigger and the catch stay on the
	# hero's own position.
	var seen: float = hero.drawn_at.z
	match passing:
		Pass.ARMED:
			# As soon as the wave is leapt and the hero is down again. Waiting for
			# the wave to roll off the deck let a runner outpace the pass.
			if wave_cleared and hero.lift < LEAP_CLEAR and at.z < PASS_TRIGGER and at.z > -114.0:
				passing = Pass.LOCK
				pass_time = 0.0
				lane_x = clampf(at.x, -2.4, 2.4)
				sounded.emit("cry")
			return
		Pass.DONE:
			return
		Pass.LOCK:
			pass_time += delta
			# The shadow settles on the deck ahead, close enough to read, then comes.
			pass_z = lerpf(seen - 23.0, seen - 12.0, smoothstep(0.0, 1.0, pass_time / WARN))
			if pass_time >= WARN:
				passing = Pass.SWEEP
				pass_time = 0.0
				_from = pass_z
				sounded.emit("rush")
		Pass.SWEEP:
			pass_time += delta
			var u := minf(pass_time / CONTACT, 1.0)
			pass_z = lerpf(_from, seen, u * u)
			if u >= 1.0:
				passing = Pass.GONE
				gust = 1.35
				if absf(at.x - lane_x) < WIDTH:
					caught.emit("pass")
				else:
					cleared.emit("pass")
		Pass.GONE:
			pass_time += delta
			pass_z += 42.0 * delta
			if pass_z > -52.0:
				passing = Pass.DONE
				_wings.hide()
				_streak_node.hide()
	var live := passing in [Pass.LOCK, Pass.SWEEP]
	_notice = move_toward(_notice, 1.0 if live else 0.0, delta * (5.0 if live else 2.6))
	hero.dodge_bias = 0.0
	if live:
		hero.dodge_bias = signf(at.x - lane_x)
		if hero.dodge_bias == 0.0:
			hero.dodge_bias = -1.0 if lane_x > 0 else 1.0
	_mark_node.visible = _notice > .01
	if _mark_node.visible:
		# Two edges and a row of chevrons that run toward the hero.
		var beat := .72 + .28 * sin(clock * 11)
		for i in MARKS:
			var where: Transform3D
			if i < 46:
				var row := i >> 1
				var edge := -1.0 if i & 1 else 1.0
				where = Transform3D(Basis.IDENTITY, Vector3(lane_x + edge * WIDTH, .13, -80.0 - row * 1.5))
			else:
				var row := (i - 46) >> 1
				var edge := -1.0 if i & 1 else 1.0
				var z := -112.0 + fposmod(row * 2.75 + clock * 9.0, 33.0)
				where = Transform3D(Basis(Vector3.UP, edge * .62), Vector3(lane_x + edge * .3, .13, z))
			_marks.set_instance_transform(i, where)
			_marks.set_instance_color(i, Color(1.0, .45, .1, _notice * beat) if i < 46 else Color(1.0, .78, .3, _notice))
	if passing == Pass.DONE:
		return
	_hover(Vector3(lane_x, 0, pass_z), PI, .3 * sin(clock * 7.0), .8 * (_notice if passing == Pass.LOCK else 1.0), SPAN)
	var near := exp(-pow((pass_z - at.z) / 7.0, 2))
	shade = maxf(shade, near * .85)
	_streak_node.visible = passing in [Pass.SWEEP, Pass.GONE]
	if _streak_node.visible:
		for i in STREAKS:
			var seed := fposmod(i * .618034, 1.0)
			var spot := Vector3(lane_x + (seed * 2.0 - 1.0) * 1.7, .5 + 1.9 * fposmod(i * .381, 1.0) + .2 * sin(clock * 9 + i), pass_z - 7.5 * fposmod(i * .277 + clock * 2.0, 1.0))
			_streaks.set_instance_transform(i, Transform3D(Basis.IDENTITY.scaled(Vector3(1, 1, 1.0 + 2.2 * seed)), spot))
			_streaks.set_instance_color(i, Color(1.0, .36 + .4 * seed, .1, 1.0))
