extends Node
## Each foot uses a different synthesized contact. Keep the tail of the
## last contact audible while the toe of the next one brushes the grass.
const BANK := preload("res://studio/weather/footfalls.wav")
const VARIANTS := 6
const GRASS := 0
const WET := 1
const POWDER := 2
const WATER := 3
var voices: Array[AudioStreamPlayer] = []
var clips: Array[AudioStreamWAV] = []
var rain := 0.
var cover := 0.
var rustle := .72
var last_surface := -1
var last_clip := -1
var _slot := 0
var _rng := RandomNumberGenerator.new()
var _brush: AudioStreamPlayer
var _sweep := 0.
var _light_touch := false
var _last := [-1,-1,-1,-1]


static func loop(clip: AudioStreamWAV) -> AudioStreamPlayer:
	var voice := AudioStreamPlayer.new()
	var bed := clip.duplicate() as AudioStreamWAV
	bed.loop_mode = AudioStreamWAV.LOOP_FORWARD
	bed.loop_begin = 0
	bed.loop_end = roundi(bed.get_length()*bed.mix_rate)
	voice.stream = bed
	voice.volume_db = -70.
	return voice


func _ready() -> void:
	_rng.seed = 34987
	var samples := BANK.data
	assert(BANK.format == AudioStreamWAV.FORMAT_16_BITS and not BANK.stereo)
	for i in VARIANTS * 4:
		var clip := AudioStreamWAV.new()
		clip.format = BANK.format
		clip.mix_rate = BANK.mix_rate
		# A half-second of signed 16-bit mono takes mix_rate bytes.
		clip.data = samples.slice(i*BANK.mix_rate,(i+1)*BANK.mix_rate)
		clips.append(clip)
	for i in 6:
		var player := AudioStreamPlayer.new()
		voices.append(player)
		add_child(player)
	_brush = loop(preload("res://studio/weather/reeds.wav"))
	add_child(_brush)
	_brush.play()


func brush(dt: float, pace: float, grounded: bool, depth: float) -> void:
	var amount := clampf(pace/6.2,0.,1.35) if grounded and depth<=0 else 0.
	_sweep = lerpf(_sweep,amount,1.-exp(-dt*12.))
	_brush.volume_linear = .135*rustle*_sweep*(1.-.68*cover)
	_brush.pitch_scale = .8 + .31*_sweep


func plant(speed: float, depth: float, weight := 1.) -> void:
	var kind := GRASS
	if depth>0.:
		kind = WATER
	elif cover>.18:
		kind = POWDER
	elif rain>.16:
		kind = WET
	var index := _rng.randi_range(0,VARIANTS-1 if _last[kind]<0 else VARIANTS-2)
	if _last[kind]>=0 and index>=int(_last[kind]):
		index += 1
	_last[kind] = index
	last_surface = kind
	last_clip = VARIANTS*kind + index
	var voice := voices[_slot]
	_slot = (_slot+1)%voices.size()
	voice.stream = clips[last_clip]
	var energy := lerpf(.55,1.,clampf(speed/6.2,0.,1.))
	voice.pitch_scale = _rng.randf_range(.87,1.11)*lerpf(.89,1.05,energy)/pow(weight,.37)
	# The Griffin can plant 8.65 times per second. Keep a lighter brush on the
	# intervening contacts, without slowing the gait or moving its foot beats.
	var accent := .29 if _light_touch and weight==1. and speed>4. else 1.
	_light_touch = not _light_touch
	voice.volume_linear = minf(.59, (.049+.205*rustle)*energy*weight*accent*_rng.randf_range(.8,1.12))
	voice.play()
