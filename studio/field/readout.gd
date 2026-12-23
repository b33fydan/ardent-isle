extends "res://floating_hud.gd"
## Use the existing floating card's anchor, parallax, glass and fade.
## Each mark tracks one blade contact, with no health or ammo to deplete.
var desk_open := false
var preview_card := false
const Explorer := preload("res://isle_world/preview/explorer.gd")
const Chain := preload("res://studio/field/combo.gd")
var hero: Explorer
var combo: Chain


func bind_field(player, action) -> void:
	hero = player
	combo = action
	setup_display(Quill.new(),hero.camera)
	process_priority = 3


func _process(dt: float) -> void:
	if not is_visible_in_tree():
		return
	track_card(dt,hero.setup,hero.drawn_at+Vector3.UP,hero.aim_zoom,hero.view.bank,
			hero.pace>.1 or combo.stage>0 or combo.grace>0.,preview_card)


func _draw() -> void:
	var s := hero.setup
	var dummy := combo.target
	var pos := dummy.bale.global_position + Vector3.UP*2.02
	if s.plates and dummy.fade<.2 and not camera.is_position_behind(pos) and camera.global_position.distance_to(pos)<25.:
		var label := project(pos)-Vector2(72,33)
		_pane(Rect2(label,Vector2(144,30)),.74)
		_text(label+Vector2(10,22),"∞",21,AMBER,true)
		_text(label+Vector2(36,20),"Straw sentry",15,PAPER,true)
	if s.radar and not desk_open:
		var radar := Vector2(89,88)
		draw_rings(radar)
		var toward := (dummy.position-hero.drawn_at).rotated(Vector3.UP,-hero.drawn_steer)
		var dot := radar+Vector2(toward.x,toward.z).limit_length(10.)*5.2
		draw_circle(dot,5.,INK)
		draw_circle(dot,3.6,AMBER)
	var a := card_alpha
	var stage := combo.stage if combo.stage>0 else (combo.recent if combo.grace>0. else 0)
	draw_set_transform(card,_roll,Vector2.ONE*s.card_scale)
	_pane(Rect2(0,0,WIDTH,HEIGHT),s.card_glass*a)
	_quill(Vector2(14,12),Color(TEAL,a))
	_text(Vector2(42,24),combo.TITLES[stage].to_upper(),16,Color(PAPER,a),true)
	for i in 3:
		var tint := Color(PAPER,.28*a)
		if stage>0:
			if combo.landed & (1<<i):
				tint = Color(AMBER if i==2 else TEAL,a)
			elif i+1==combo.stage:
				tint = Color(PAPER,a)
		draw_rect(Rect2(13+64*i,36,59,7),tint)
	_text(Vector2(13,70),"%02d HIT%s" % [dummy.hits,"" if dummy.hits==1 else "S"],18,Color(PAPER,a),true)
	_ability(Vector2(127,54),false,1.-hero.cooldown/maxf(.01,s.recovery+s.dodge_time),"Dodge",a)
	draw_set_transform(Vector2.ZERO,0,Vector2.ONE)
