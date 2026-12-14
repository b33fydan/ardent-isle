extends RefCounted

# The pass always crosses the ledge lengthwise. After the pull-out the
# opposite horizon becomes the new front. No cut or teleport is needed.
enum Phase { HOVER, CIRCLE, LOCK, SWEEP, CLIMB }
const LAP := 6.6
const WARN := .9
const CONTACT := 1.05
const CROSSING := 1.87
const CLIMB := 1.62
const WIDTH := 1.95
const TOES := 1.85
const PERIOD := 2.06

var phase := Phase.HOVER
var time := 0.0
var side := 1.0
var origin := Vector3.ZERO
var lane := Vector3.ZERO
var pass_count := 0
var checked := false
var hits := 0
var evades := 0
var stroke := .58
var downbeat := false
var tucked := 0.0
var tail_lift := 0.0
var raised := 0.0
var bank := 0.0
var wide := 0.0
var turn := 0.0
var pan_side := 1.0
var orbit_speed := 0.0
var notice := 0.0
var queued := false
var near_pass := 0.0

func _next(state: Phase) -> void:
	phase = state
	time = 0

func advance(dt: float, bird: Node3D, hero: Vector3, free: bool) -> void:
	time += dt
	var before := stroke
	# Skip the beat while the bird folds its wings and coasts.
	stroke += dt / PERIOD * (1.0 + orbit_speed*.12)
	downbeat = floori(before) != floori(stroke) and tucked < .2 and raised < .2
	match phase:
		Phase.HOVER:
			if free and (queued or time >= 4.8):
				origin = bird.position
				queued = false
				_next(Phase.CIRCLE)
		Phase.CIRCLE:
			if time >= LAP:
				lane = Vector3(hero.x,0,hero.z)
				checked = false
				_next(Phase.LOCK)
		Phase.LOCK:
			if time >= WARN:
				# Start the next downstroke as the tucked wings reopen.
				stroke = ceilf(stroke)+.155
				_next(Phase.SWEEP)
		Phase.SWEEP:
			if time >= CROSSING:
				origin = bird.position
				_next(Phase.CLIMB)
		Phase.CLIMB:
			if time >= CLIMB:
				side = -side
				pass_count += 1
				_next(Phase.HOVER)

func pose(bird: Node3D, hero: Vector3, clock: float, flash: float, bow: float) -> void:
	var glide := (1.0-smoothstep(0,1.65,clock))*4.45
	var lift := -.39*cos(TAU*(stroke-.02)) + .1*sin(TAU*stroke*2)
	var facing := 0.0 if side>0 else PI
	var pitch := .048*sin(stroke*TAU)+.085*bow
	var yaw := facing
	bank = .085*sin(clock*.85)
	turn = 0
	orbit_speed = 0
	tucked = 0
	tail_lift = 0
	raised = 0
	notice = 0
	near_pass = 0
	wide = 0
	var here := Vector3(hero.x,0,hero.z)
	match phase:
		Phase.HOVER:
			bird.position = _perch(here,clock,side,lift,glide,bow,flash)
			yaw = _towards(bird.position,here)
		Phase.CIRCLE:
			var u := time/LAP
			# Ramp into constant angular velocity, then brake to face the hero.
			var ramp := .135
			var arc := (u-ramp*.5)/(1-ramp)
			if u < ramp:
				arc = u*u/(2*ramp*(1-ramp))
			elif u > 1-ramp:
				arc = 1-pow(1-u,2)/(2*ramp*(1-ramp))
			orbit_speed = smoothstep(0,ramp,u)*smoothstep(0,ramp,1-u)
			wide = smoothstep(0,.15,u)
			var start := atan2(side*origin.x,-side*origin.z)
			var angle := lerpf(start,-TAU,arc)
			var follow := smoothstep(.79,.98,u)
			var radius := lerpf(Vector2(origin.x,origin.z).length(),14.8,wide)
			var h := lerpf(origin.y,7.3+lift+.95*sin(arc*TAU*2),wide)
			h = lerpf(h,7.75,follow)
			bird.position = Vector3(side*sin(angle)*radius + here.x*follow,h,
					-side*cos(angle)*radius+here.z*follow)
			yaw = facing-angle-orbit_speed*(.99+.145*sin(arc*TAU*2))
			bank = bank*(1-wide) - orbit_speed*(.43+.17*cos(arc*TAU*2))
			pitch += -.11*cos(arc*TAU*2)*orbit_speed
			raised = smoothstep(.94,1,u)
		Phase.LOCK:
			wide = 1
			raised = 1
			notice = .04+.96*time/WARN
			bird.position = lane + Vector3(0,7.75+.52*sin(PI*notice),-side*(14.8+.65*sin(PI*notice)))
			pitch = .02+.19*notice
			bank = .02*cos(time*7)
		Phase.SWEEP:
			wide = 1
			var u := time/CONTACT
			# The talons lead the breast. Keep the pass moving through contact,
			# and bend the flight path up just after the feet clear the ledge.
			var along := -14.8+12.95*(u*u*(2.14-1.14*u))
			if u >= 1:
				along = -TOES+11.14*(time-CONTACT)+5.5*pow(time-CONTACT,2)
			var fall := smoothstep(.05,1.04,u)
			var climb := smoothstep(1.15,CROSSING+.4,time)
			bird.position = lane + Vector3(0,7.75-4.51*fall+4.2*climb,side*along)
			raised = 1.0-smoothstep(0,.4,time)
			tucked = smoothstep(0,.44,time)*(1.0-smoothstep(1.23,1.84,time))
			tail_lift = smoothstep(.24,.77,time)*(1.0-smoothstep(1.43,2.22,time))
			near_pass = smoothstep(.52,1.09,time)*(1-smoothstep(1.19,1.86,time))
			# Let the player commit before choosing the tracking side. Looking
			# across the lane too early hides a successful dodge behind a foot.
			if time < .84:
				pan_side = -1.0 if (hero.x-lane.x)*side < -.24 else 1.0
			turn = smoothstep(.84,2.22,time)
			notice = 1.0-smoothstep(1.2,1.66,time)
			pitch = .21+.17*sin(PI*fall)-.17*fall-.36*climb
			bank = -.075*sin(PI*u)
		Phase.CLIMB:
			var u := time/CLIMB
			tail_lift = 1.0-smoothstep(1.43,2.22,CROSSING+time)
			var settle := smoothstep(0,1,u)
			var dest := _perch(here,clock,-side,lift,0,bow,flash)
			var a := origin + Vector3(0,3.0,side*6.0)*u
			bird.position = a.lerp(dest,settle) + Vector3(-side*4.25,1.85,0)*sin(PI*u)
			turn = smoothstep(.84,2.22,CROSSING+time)
			wide = 1.0-settle
			yaw = lerp_angle(facing-PI*.01,facing-PI,settle)
			yaw = lerp_angle(yaw,_towards(dest,here),smoothstep(.55,1,u))
			bank = -.6*sin(PI*u)+bank*settle
			pitch = lerpf(-.27,pitch,settle)
	bird.rotation = Vector3(pitch,yaw,bank)

func _perch(here: Vector3, t: float, s: float, lift: float, glide: float, bow: float, flash: float) -> Vector3:
	return here*.44 + Vector3(s*(4.14+1.1*sin(t*.57)-bow*.62),
		5.15+lift+.14*sin(t*.84)+glide*.28+flash*.66-bow*.82,
		s*(-10.63-glide+.66*sin(t*.72)+bow*2.5-flash*1.3))

func _towards(at: Vector3, hero: Vector3) -> float:
	return atan2(hero.x-at.x,hero.z-at.z)

func crossing(bird_z: float, hero_z: float) -> bool:
	# The pass starts beyond the ledge. Resolve the first crossing even
	# when the hero also moves forward or a frame skips over the plane.
	if phase != Phase.SWEEP or checked:
		return false
	if (bird_z-hero_z)*side+TOES >= 0:
		checked = true
		return true
	return false
