extends Node3D
signal cut_air(strike: int)
signal swept(strike: int, old_hilt: Vector3, old_tip: Vector3, hilt: Vector3, tip: Vector3)
## Chain input belongs to the Studio field. No global time scale or changes
## to the ranged Quill, the journey rig or the suspended phoenix encounter.
const Duelist := preload("res://studio/field/duelist.gd")
const Sentry := preload("res://studio/field/sentry.gd")
const SWISH := [null,preload("res://isle_world/audio/quill_swing1.wav"),
		preload("res://isle_world/audio/quill_swing2.wav"),preload("res://isle_world/audio/quill_swing3.wav")]
# Anticipation, cutting time, recovery, contact pause (seconds).
const CUT := [Vector4.ZERO,Vector4(.119,.19,.154,.045),Vector4(.103,.194,.163,.052),Vector4(.18,.228,.32,.088)]
const TITLES := ["Crystal Quill","Crosscut","Backhand","Rising slice"]
const GRACE := .39
var hero: Duelist
var target: Sentry
var wind: ShaderMaterial
var stage := 0
var elapsed := 0.
var held := false
var buffered := 0
var contact := false
var landed := 0
var recent := 0
var grace := 0.
var stop := 0.
var _trail := preload("res://studio/field/ribbon.gd").new()
var _sound := AudioStreamPlayer.new()
var _last_hilt := Vector3.ZERO
var _last_tip := Vector3.ZERO
var _gust := Vector4(0.,0.,0.,-1.)
var _link := {}


func _ready() -> void:
	# The explorer has applied its interpolated stride by now.
	process_priority = 2
	add_child(_trail)
	_sound.volume_db = -3.
	add_child(_sound)


func reset() -> void:
	stage = 0
	hero.striking = false
	held = false
	buffered = 0
	grace = 0.
	stop = 0.
	contact = false
	landed = 0
	recent = 0
	_link.clear()
	_gust.w = -1.
	_sound.stop()
	_trail.reset()


func attack(pressed: bool) -> void:
	held = pressed and not hero.frozen and hero.dodge <= 0.
	if not held:
		return
	if stage == 0:
		_begin(recent+1 if grace>0. and recent<3 else 1)
	else:
		buffered = mini(buffered+1,3-stage)


func _begin(index: int) -> void:
	_link.clear()
	# A buffered swing takes its windup directly from the previous cut.
	# Save only the upper body so running feet stay on the live stride.
	if stage>0:
		for key in ["Chest","Head","ArmL","ArmR","WristR","WingL","WingR","FanL","FanR","CrystalQuill"]:
			_link[key] = hero.griffin._bones[key].quaternion
	stage = index
	hero.brace()
	if stage == 1:
		landed = 0
	elapsed = 0.
	grace = 0.
	contact = false
	_sound.stream = SWISH[index]
	_sound.play()


func guide_strike() -> void:
	# Only assist the opening turn in a forward cone. No snapping to a
	# target behind the camera, and no magnetism once the blade is moving.
	if stage == 0 or elapsed>CUT[stage].x:
		return
	hero.guide_strike(CUT[stage].y+.08)


func _pose(t: float, weight: float) -> void:
	var rig := hero.griffin
	var bones := rig._bones
	var rest := rig.quill.global_basis.orthonormalized().get_rotation_quaternion()
	var windup := weight
	if not _link.is_empty():
		weight = 1.
	var up := stage == 3
	var direction := -1. if stage==2 else 1.
	var sweep := (t*2.-1.)*direction
	var azimuth := .18+(.36 if up else 1.64)*sweep
	var elevation := lerpf(-.57,1.64,t) if up else (lerpf(.48,-.42,t) if stage==1 else lerpf(-.21,.36,t))
	var twist := (.39 if up else .66)*sweep
	var dip := lerpf(.46,-.28,t) if up else .18*sin(PI*t)
	bones.Chest.rotation.y += twist*weight
	bones.Chest.rotation.x += dip*weight
	bones.Head.rotation.y -= .77*twist*weight
	bones.Head.rotation.x -= dip*.61*weight
	bones.ArmL.rotation.x += .74*sweep*weight
	bones.ArmL.rotation.z += .35*weight
	bones.WingL.rotation.z += weight*(.19+.26*sweep)
	bones.WingR.rotation.z -= weight*(.19-.26*sweep)
	bones.FanL.rotation.z += .49*weight
	bones.FanR.rotation.z -= .49*weight
	var arm: Node3D = bones.ArmR
	var reach := lerpf(-.59,-1.92,t) if up else -1.11-elevation*.52
	var pose := Basis.from_euler(Vector3(reach,.26*sweep+.17,-.08))
	arm.quaternion = arm.quaternion.slerp(pose.get_rotation_quaternion(),weight)
	bones.WristR.rotation.x = lerpf(bones.WristR.rotation.x,-.53,weight)
	# The palm follows the shoulder and elbow. Orient the cutting edge in
	# the hero's frame so the tip stays on its arc through the torso turn.
	var blade := Basis(Vector3.UP,azimuth)*Basis(Vector3.RIGHT,PI*.5-elevation)
	blade *= Basis(Vector3.UP,1.36 if up else -.27*direction)
	var hand := rig.quill.get_parent() as Node3D
	var frame := rig.global_basis.orthonormalized()
	var goal := (frame*blade).get_rotation_quaternion()
	# Recover through a high guard rather than sweeping through the floor.
	if sweep>.24 and not up:
		var guard := (frame*Basis(Vector3.RIGHT,.92)).get_rotation_quaternion()
		goal = rest.slerp(guard,weight*2.) if weight<.5 else guard.slerp(goal,weight*2.-1.)
	else:
		goal = rest.slerp(goal,weight)
	rig.quill.quaternion = hand.global_basis.orthonormalized().get_rotation_quaternion().inverse()*goal
	for key in _link:
		bones[key].quaternion = _link[key].slerp(bones[key].quaternion,windup)
	if windup>=1.:
		_link.clear()
	rig._glass.set_shader_parameter("pulse",weight)
	rig.glow.light_energy += weight*(2.7 if up else 1.6)


func _sweep(hilt: Vector3, tip: Vector3) -> void:
	if contact:
		return
	var center := target.bale.global_position
	if (center-hero.drawn_at).dot(hero.body.global_basis.z)<=0.:
		return
	var steps := maxi(1,ceili(_last_tip.distance_to(tip)/.09))
	for i in range(1,steps+1):
		var t := float(i)/steps
		var h := _last_hilt.lerp(hilt,t)
		var end := _last_tip.lerp(tip,t)
		var pair := Geometry3D.get_closest_points_between_segments(h.lerp(end,.06),end,
				center+Vector3.UP*.12,center+Vector3.UP*1.36)
		if pair[0].distance_squared_to(pair[1]) > .53*.53:
			continue
		contact = true
		landed |= 1<<(stage-1)
		stop = CUT[stage].w
		target.strike(stage,pair[0],(tip-_last_tip).normalized())
		hero.shake = .089 if stage==3 else .048
		break


func _process(dt: float) -> void:
	dt = minf(dt,.06)
	wind.set_shader_parameter("walker",hero.drawn_at)
	if _gust.w>=0.:
		_gust.w += dt*7.6
		if _gust.w>3.:
			_gust.w = -1.
	wind.set_shader_parameter("stroke",_gust)
	var tick := maxf(0.,dt-stop)
	stop = maxf(0.,stop-dt)
	_trail.draw_wake(tick)
	if stage == 0:
		grace = maxf(0.,grace-dt)
		return
	var timing: Vector4 = CUT[stage]
	var before := elapsed
	elapsed += tick
	var progress := (elapsed-timing.x)/timing.y
	var alpha := smoothstep(0.,timing.x,elapsed)*(1.-smoothstep(1.,1.+timing.z/timing.y,progress))
	var t := smoothstep(0.,1.,progress)
	_pose(t,alpha)
	if stage<3 and (buffered>0 or held) and elapsed>=timing.x+timing.y+.052:
		buffered = maxi(0,buffered-1)
		_begin(stage+1)
		return
	var hilt := hero.griffin.quill.global_position
	var tip := hero.griffin.tip()
	if before<timing.x and elapsed>=timing.x:
		_gust = Vector4(hero.drawn_at.x,hero.drawn_at.y,hero.drawn_at.z,0.)
		cut_air.emit(stage)
	if elapsed>=timing.x and before<timing.x+timing.y:
		_sweep(hilt,tip)
		if tick>0.:
			swept.emit(stage,_last_hilt,_last_tip,hilt,tip)
			_trail.sample_blade(hilt,tip)
	_last_hilt = hilt
	_last_tip = tip
	if elapsed < timing.x+timing.y+timing.z:
		return
	recent = stage
	stage = 0
	hero.striking = false
	held = false
	grace = GRACE if recent<3 else .72
