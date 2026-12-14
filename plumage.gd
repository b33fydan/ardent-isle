extends RefCounted

const Flight := preload("res://flight.gd")

# A slower wave runs out from the shoulder to the quills on each downstroke.
var feathers := {}
var clothes := {}
var stride := 0.0

func _init(bird: Node3D, hero: Node3D) -> void:
	for part in bird.find_children("*", "Node3D", true, false):
		feathers[part.name] = part
	for part in hero.find_children("*", "Node3D", true, false):
		clothes[part.name] = part

# The wing rises slowly, pauses with the outer fan bent, then pushes down
# sharply. Delaying the wave at each joint keeps the tip moving under load.
func _stroke(cycle: float) -> float:
	var u := fposmod(cycle,1.0)
	return 1.0-2.0*smoothstep(.0,.30,u)+2.0*smoothstep(.37,.92,u)

func fly(t: float, flight: Flight, flare: float, bow: float) -> void:
	var beat := TAU*flight.stroke
	var bank := flight.bank
	var fold := flight.tucked
	var raise := flight.raised
	for i in 2:
		var tag := "L" if i == 0 else "R"
		var s := -1.0 if i == 0 else 1.0
		var wave := flight.stroke + .012*s
		var arm := _stroke(wave)
		var fan := _stroke(wave-.068)
		var angle := .396*arm - .09 + .16*flare - .15*bow
		var reach := .145*fan-.055+.34*bow
		angle = lerpf(lerpf(angle,.46,raise),.205,fold)
		feathers["Arm"+tag].rotation.z = s*angle
		feathers["Arm"+tag].rotation.y = s*lerpf(reach,.71,fold)
		feathers["Fan"+tag].rotation.z = s*lerpf(lerpf(.276*fan-.055,.24,raise),-.142,fold)
		feathers["Fan"+tag].rotation.x = lerpf(.21*sin(beat-.72),-.2,fold)
		feathers["Fan"+tag].rotation.y = s*.45*fold
		feathers["Foot"+tag].position.x = s*(.82-.61*fold)
		feathers["Foot"+tag].rotation.x = .15*sin(beat-.82) - .2*flare + .35*bow - .18*fold
		feathers["Foot"+tag].rotation.z = s*(.09+.07*sin(t*2+s)-.44*fold)
		for j in 16:
			var quill: Node3D = feathers["Quill"+tag+str(j)]
			var tip := _stroke(wave-.088-j*.004)
			quill.rotation.z = s*(.096*tip*(1-fold)+.018*sin(t*5+j*.9))
			quill.rotation.x = .076*sin(t*3.1+j*.34)+.09*(fan-tip)
	for i in 13:
		var phase := t*1.82+i*.16
		feathers["Train"+str(i)].rotation.x = -.16+.19*sin(phase)-.12*bow+.85*flight.tail_lift+.22*flight.orbit_speed
		feathers["Train"+str(i)].rotation.y = .19*cos(phase)+.14*bank
		feathers["Tail"+str(i)].rotation.x = .23*sin(phase-1.15)
		feathers["Tail"+str(i)].rotation.z = .22*sin(phase-1.9)
	for i in 11:
		feathers["Crest"+str(i)].rotation.z = .06*sin(t*3.37+i*.73)-bank*.52
		feathers["Crest"+str(i)].rotation.x = -.09+.11*cos(beat-.35+i*.18)
	feathers.Head.rotation = Vector3(.19 + .057*cos(beat)+.22*bow-.18*flare-.14*fold, -.07+.085*sin(t*1.3)+.35*flight.orbit_speed, -bank*.84-.06)
	feathers.Jaw.rotation.x = -.19 + .14*sin(beat+.33) + .32*flare

func run(t: float, delta: float, speed: float, height: float, cast: float, gust: float, lean: float, hurt: float) -> void:
	stride += speed * delta * 13.0
	var bounce := absf(sin(stride)) * speed * .08
	clothes.Coat.position.y = .55 + bounce + .008*sin(t*3) - .078*gust - .15*absf(lean)
	clothes.Coat.rotation = Vector3(.04*speed - cast*.07 - .073*gust + .35*hurt, .05*cos(stride)*speed, .052*speed*sin(stride) + .48*lean + .20*hurt)
	clothes.Head.rotation.x = -.257 + .028*sin(t*2.5) - .07*height + .08*gust
	clothes.Head.rotation.y = -.09+.04*sin(t*1.41)
	clothes.Horn.rotation.x = -.115*cast+.014*cos(t*3)
	for i in 2:
		var tag := "L" if i == 0 else "R"
		var phase := stride + i*PI
		clothes["Boot"+tag].rotation.x = speed*.61*sin(phase)+height*(.52-.95*i)
		clothes["Boot"+tag].position.y = .6 + .085*maxf(0,cos(phase))*speed
		clothes["Sleeve"+tag].rotation.x = -.176*speed*sin(phase) - .41*height - .12*cast
	for k in 2:
		for i in 7:
			var silk: Node3D = clothes["Silk%d_%d" % [k,i]]
			var phase := t*5.6-i*.99+k*.75
			silk.rotation.z = (.19 + .12*gust)*sin(phase) + (.09+.37*gust if i == 0 else -.016-.07*gust)
			silk.rotation.x = .121*sin(phase-.47)
			silk.rotation.y = .08*cos(phase*.82) - .085*speed + .041*gust
