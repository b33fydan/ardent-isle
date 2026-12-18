extends RefCounted
## Per-encounter Quill supply, armor and vitality. The host owns win/loss rules.
const CAPACITY := 6
const RESERVE := 24
const REFILL := 1.2

var ammo := CAPACITY
var reserve := RESERVE
var recharge := 0.
var armor := 100
var health := 100
var hurt := 0.

func refill() -> void:
	if recharge == 0. and ammo < CAPACITY:
		recharge = REFILL

func fire() -> bool:
	if ammo <= 0 or recharge > 0:
		return false
	ammo -= 1
	if ammo == 0:
		refill()
	return true

func take_hit(amount := 35) -> void:
	hurt = .45
	var absorbed := mini(armor, amount)
	armor -= absorbed
	health = maxi(0, health - (amount - absorbed))

func advance_status(dt: float) -> void:
	hurt = move_toward(hurt, 0., dt)
	if recharge > 0.:
		recharge = move_toward(recharge, 0., dt)
		if recharge == 0.:
			# Supply a fresh reserve after a full set.
			if reserve == 0:
				reserve = RESERVE
			var loaded := mini(CAPACITY - ammo, reserve)
			ammo += loaded
			reserve -= loaded
