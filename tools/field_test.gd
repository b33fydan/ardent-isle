# godot --headless --fixed-fps 60 --script tools/field_test.gd -- --studio --field
extends "res://tools/studio_test.gd"

var fps := 60

func seconds(duration: float) -> void:
	await frames(roundi(fps*duration))


func run() -> void:
	change_scene_to_file("res://clearing.tscn")
	await scene_changed
	await frames(10)
	fps = roundi(1./root.get_process_delta_time())
	print("STEP ",fps)
	await seconds(.5)
	if not is_instance_valid(studio) or not studio.in_field:
		push_error("Run with -- --studio --field")
		quit(1)
		return
	var encounter = current_scene
	var frozen: float = encounter.clock
	var field = studio.walk
	var hero = field.hero
	var rig = hero.village_camera
	var chain = field.combo
	var cover = field.land.ground_cover
	var litter = cover.litter
	var dummy = field.target
	var start: Vector4 = rig.shot
	check(not studio.editing and hero.griffin_enabled and hero.camera.current and hero.is_on_floor(), "live Griffin, camera and collision on direct field launch")
	check(studio.s.size()==62 and start.is_equal_approx(Vector4(1.690624,6.561602,-1.318551,59.))
		and not studio.s.village_fixed and studio.s.card_scale==.65, "exported route camera, HUD and motion profile")
	check(field.get_children().filter(func(n):return n is StaticBody3D).size()==1 and dummy.is_inside_tree(), "single planted target")
	check(field.land._trees.size()>70 and field.land.floor_at(10,-38)>5., "groves and raised overlook")
	check(cover.soil_at(.82,-.94)>.8 and cover.soil_at(-.32,5.95)>.8,
			"bare soil on both sides of sparring")
	check(litter.active.is_empty() and not litter.is_physics_processing()
			and litter.pieces.all(func(p):return p.at.y>field.land.LEVEL and p.at==p.home),
			"loose pieces start on dry land and sleep until contact")
	var tree: MeshInstance3D = field.land._grove[0]
	var foliage := tree.position+Vector3.UP*2.
	field.land.clear_view(foliage+Vector3.BACK*2.,foliage+Vector3.FORWARD*2.)
	check(tree.transparency>.8,"foreground canopy clears the player")
	field.land.clear_view(hero.camera.global_position,hero.drawn_at+Vector3.UP)
	check(tree.transparency==0.,"tree returns after rotating away")
	click(Vector2(640,360))
	await seconds(.6)
	check(chain.stage==0 and chain.grace>0. and dummy.hits==1 and dummy.last_hit==1, "one click strikes exactly once and leaves a continuation window")
	var moved: Array = litter._changed.keys()
	check(moved.any(func(p):return p.kind==litter.STONE) and moved.any(func(p):return p.kind!=litter.STONE)
			and moved.all(func(p):return p.home.length()<3.), "first cut only disturbs nearby stones and leaves")
	check(Array(field.land._marks).any(func(p):return p.w>0. and p.z>0.),"blade scuffs the dirt")
	key(KEY_F)
	await seconds(.28)
	check(chain.stage==2 and dummy.hits==2 and dummy.last_hit==2, "F continues from the mouse crosscut into the backhand")
	var finisher: int = litter._cut+1
	key(KEY_F)
	var low := 10.
	var high := -10.
	var rise := 0.
	var touched := false
	var leaf_height := 0.
	var stone_height := 0.
	for i in roundi(fps*1.7):
		await process_frame
		for p in litter.active:
			if p.last_cut!=finisher:
				continue
			var height: float = p.at.y-field.land.floor_at(p.at.x,p.at.z)
			if p.kind==litter.STONE:
				stone_height = maxf(stone_height,height)
			else:
				leaf_height = maxf(leaf_height,height)
		if chain.stage==3:
			low = minf(low,hero.griffin.tip().y)
			high = maxf(high,hero.griffin.tip().y)
			rise = maxf(rise,dummy.bale.position.y-.38)
			touched = touched or (chain.stop>0. and dummy.last_hit==3 and hero.shake>0.)
	check(low>=-.05 and low<.45 and high>2.4 and high-low>2.1, "blade sweeps from ankle height to overhead")
	check(touched and rise>.4 and dummy.hits==3 and chain.landed==7 and chain.stage==0, "all three cuts connect, with hit pause and upward launch")
	check(absf(dummy.bale.position.y-.38)<.01 and dummy.bale.rotation.length()<.04, "sentry settles on its post")
	check(leaf_height>.52 and stone_height<leaf_height, "rising cut lifts leaves above pebbles")
	# Light pieces can be caught again midair, outlasting the sentry's recoil.
	for i in fps:
		if litter.active.is_empty():
			break
		await process_frame
	check(litter.active.is_empty() and litter._changed.keys().all(func(p):
		return is_equal_approx(p.at.y,field.land.floor_at(p.at.x,p.at.z))) and
			litter._changed.keys().any(func(p):return p.at.distance_to(p.home)>.12),
			"pieces settle at new positions on the heightfield")
	for i in 5:
		click(Vector2(620,400))
	await seconds(2.)
	check(dummy.hits==6 and chain.stage==0 and chain.buffered==0, "rapid clicks queue at most two follow-ups")
	for repeat in 5:
		mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,true)
		await seconds(2.12)
		mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,false)
	check(dummy.hits==21 and is_instance_valid(dummy) and dummy.is_visible_in_tree() and not dummy.is_queued_for_deletion(), "five held chains, no auto-loop, no death or replacement")
	key(KEY_R)
	await seconds(.15)
	check(dummy.hits==0 and chain.stage==0 and hero.global_position.length()<.01, "reset clears impact and returns to sparring")
	check(litter._changed.is_empty() and litter.active.is_empty() and moved.all(func(p):return p.at==p.home),
			"reset restores the original drift")
	check(litter.pieces.all(func(p):return p in litter._cells[litter._cell(p.at)]),
			"settling and reset keep the spatial index in sync")
	hero.place(Vector3(0.,field.land.floor_at(0.,6.8),6.8))
	await seconds(.12)
	Input.action_press("ui_up")
	await seconds(.53)
	Input.action_release("ui_up")
	check(not litter.active.is_empty() and litter.active.size()<=litter.LIMIT
			and litter._changed.keys().any(func(p):return p.kind==litter.STONE)
			and litter._changed.keys().any(func(p):return p.kind!=litter.STONE)
			and field.land._live and field.chaff.count>0, "running scatters stones and leaves and kicks up soil")
	key(KEY_R)
	await seconds(.15)
	check(litter.active.is_empty() and not litter.is_physics_processing(), "reset during flight stops the simulation")
	Input.action_press("ui_up")
	mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,true)
	await seconds(1.37)
	mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,false)
	Input.action_release("ui_up")
	await seconds(.65)
	check(dummy.hits==3 and hero.position.distance_to(dummy.position)>1. and not hero.striking, "forward input plants the Griffin within reach during a chain")
	key(KEY_R)
	Input.action_press("ui_up")
	await seconds(.19)
	mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,true)
	await seconds(1.38)
	mouse(Vector2(620,400),MOUSE_BUTTON_LEFT,false)
	Input.action_release("ui_up")
	await seconds(.69)
	check(dummy.hits==3 and hero.position.z>dummy.position.z, "a running approach can brake into all three hits")
	key(KEY_R)
	hero.place(Vector3(0,0,2.5))
	key(KEY_F)
	await seconds(1.)
	check(dummy.hits==0 and chain.grace==0. and chain.stage==0, "out-of-range swing misses and combo expires")
	check(not litter._changed.is_empty(), "a missed slash still moves ground cover")
	hero.place(Vector3.ZERO,PI)
	await seconds(.2)
	key(KEY_F)
	await seconds(.4)
	check(chain.stage==1 and dummy.hits==0,"no snap or hit behind the player")
	key(KEY_R)
	await seconds(.15)
	key(KEY_F)
	await frames(2)
	key(KEY_SHIFT)
	await frames(2)
	check(hero.dodge>0. and chain.stage==0 and dummy.hits==0, "dodge cancels a windup")
	await seconds(.55)
	key(KEY_SPACE)
	await seconds(.21)
	check(hero.lift>.8, "field retains the Griffin leap")
	key(KEY_R)
	await seconds(.2)
	key(KEY_F2)
	await frames(3)
	check(studio.editing and studio.desk._stops.Market.text=="River" and studio.hud.meadow.visible, "field desk shows the three stops")
	click(studio.desk._stops.Market.get_global_rect().get_center())
	await seconds(.2)
	check(field.area()=="Market" and rig.shot.y>start.y+1. and dummy.hits==0 and hero.is_on_floor(), "river overlook changes camera without attacking")
	Input.action_press("ui_up")
	var depth := 0.
	for i in roundi(fps*2.5):
		await process_frame
		depth = maxf(depth,field.land.LEVEL-hero.global_position.y)
	Input.action_release("ui_up")
	await seconds(.4)
	check(depth>.27 and depth<.5 and hero.global_position.z< -22. and hero.is_on_floor(), "walk across the riverbed onto the opposite bank")
	click(studio.desk._stops.Orchard.get_global_rect().get_center())
	await seconds(.25)
	check(hero.global_position.y>5. and hero.is_on_floor() and hero.camera.fov<44., "hilltop stand and elevated lens")
	key(KEY_R)
	await seconds(.15)
	key(KEY_H)
	check(not field.hud.visible,"H hides combat readout")
	key(KEY_H)
	key(KEY_V)
	await seconds(.3)
	check(studio.walk.get_script()==studio.VillageWalk and studio.walk.hero.camera.current,"V restores live village from the field")
	key(KEY_G)
	await seconds(.3)
	check(studio.in_field and studio.walk.hero.camera.current and studio.walk.target.hits==0,"G returns to a clean field")
	key(KEY_G)
	await seconds(.15)
	check(not studio.walk and studio.course.lens.current and encounter.clock==frozen,"court and suspended encounter intact")
	key(KEY_F1)
	await seconds(.25)
	check(encounter.clock>frozen and not encounter.studio_active and encounter.visible, "F1 resumes the encounter")
	check(not FileAccess.file_exists(path), "playing the field alone leaves profile untouched")
	if FileAccess.file_exists(path):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	for voice in root.find_children("*","AudioStreamPlayer",true,false):
		voice.stop()
	OS.delay_msec(170)
	quit(1 if failed else 0)
