extends RefCounted

# Timed first-person camera study. Each mark is seconds, position, yaw, pitch,
# vertical FOV and whether the travelling lamp is lit. Angles in degrees.
const LENGTH := 41.2
const MARKS := [
	[0., Vector3(.52,1.6,10.4), 5., -11., 63., false],
	[1.5, Vector3(.73,1.48,9.47), 8., -12., 64., false],
	[3., Vector3(.45,1.35,7.34), 18., -17., 65., false],
	[4.6, Vector3(.52,1.45,5.25), 48., -43., 63., false],
	[5.5, Vector3(.84,1.58,4.18), 74., -43., 64., false],
	[6.2, Vector3(1.,1.7,3.42), 46., 2., 65., false],
	[6.9, Vector3(1.07,1.86,3.), 23., 59., 66., true],
	[8.65, Vector3(.65,2.68,2.25), 6., 84., 70., true],
	[9.6, Vector3(.48,3.1,1.64), -4., 59., 68., true],
	[11.3, Vector3(.02,3.49,1.), 3., -6., 63., true],
	[12.7, Vector3(-.48,3.9,.12), 14., -11., 62., false],
	[13.95, Vector3(-.54,4.18,-.86), -3., 3., 61., false],
	[14.8, Vector3(-.41,4.21,-1.4), 0., 4., 59., false],
	[15.45, Vector3(-.33,4.23,-1.82), 1., 4., 17., false],
	[16.3, Vector3(-.30,4.18,-2.14), 1., 3., 18., false],
	[17.5, Vector3(-.4,4.38,-3.38), 4., -9., 58., false],
	[18.6, Vector3(-.9,4.,-4.13), 7., -10., 61., true],
	[20., Vector3(-1.15,2.8,-5.25), 12., -14., 62., true],
	[22.2, Vector3(-1.25,1.61,-7.32), 17., -14., 60., true],
	[23.5, Vector3(-.9,1.49,-8.03), 24., -24., 61., true],
	[24.4, Vector3(-.46,1.54,-8.4), 27., -36., 64., false],
	[25.6, Vector3(-.51,1.57,-9.34), 51., -18., 60., false],
	[26.8, Vector3(-.84,1.84,-10.4), 4., 19., 62., false],
	[27.8, Vector3(-.46,2.3,-11.), -7., 5., 63., false],
	[28.75, Vector3(.32,2.81,-11.24), -43., -36., 62., false],
	[30.4, Vector3(.6,3.21,-9.78), 6., 10., 65., false],
	[31.55, Vector3(.02,6.24,-6.63), 2., -14., 65., false],
	[32.7, Vector3(-.73,9.65,-2.1), 2., -28., 65., false],
	[33.42, Vector3(-.81,10.04,-1.), 4., 12., 67., false],
	[34.45, Vector3(-.75,10.76,-.78), 21., 78., 67., false],
	[35.65, Vector3(-.58,11.5,-.6), 13., 73., 68., true],
	[36.8, Vector3(-.2,11.3,.25), 26., 39., 66., true],
	[37.85, Vector3(.5,10.,2.95), 15., -19., 65., true],
	[39.48, Vector3(1.04,1.54,7.37), 14., -28., 66., true],
	[40.3, Vector3(1.,1.23,7.6), 14., -18., 65., true],
	[41.2, Vector3(1.,1.45,7.88), 15., -12., 63., true],
]

static func sample(camera: Camera3D, time: float) -> bool:
	var k := 0
	while k < MARKS.size()-2 and time >= MARKS[k+1][0]:
		k += 1
	var a: Array = MARKS[maxi(0,k-1)]
	var b: Array = MARKS[k]
	var c: Array = MARKS[k+1]
	var d: Array = MARKS[mini(k+2,MARKS.size()-1)]
	var u := clampf(inverse_lerp(b[0], c[0], time), 0., 1.)
	var p: Vector3 = b[1]
	camera.position = p.cubic_interpolate(c[1], a[1], d[1], u)
	var yaw := cubic_interpolate(b[2],c[2],a[2],d[2],u)
	var pitch := cubic_interpolate(b[3],c[3],a[3],d[3],u)
	camera.rotation_degrees = Vector3(clampf(pitch,-86.,86.),yaw,.42*sin(time*1.65))
	camera.fov = lerpf(b[4], c[4], smoothstep(0.,1.,u))
	return b[5]
