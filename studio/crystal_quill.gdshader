shader_type spatial;
render_mode cull_disabled, unshaded, depth_prepass_alpha;

// Baked vane coordinates let the crystal edge follow every individual barb.
uniform float pulse : hint_range(0.0, 1.0) = 0.0;

void fragment() {
	float rim = smoothstep(.66, 1., COLOR.r);
	float gleam = pow(max(0., cos(7. * COLOR.b - TIME * 2.4)), 24.);
	vec3 deep = vec3(.008, .105, .72);
	vec3 lagoon = vec3(.012, .88, 1.08);
	vec3 ice = vec3(.56, 1.84, 1.56);
	vec3 crystal = mix(deep, lagoon, smoothstep(.02, .85, COLOR.r + COLOR.b * .42));
	crystal = mix(crystal, ice, rim);
	ALBEDO = crystal * (.35 + .72 * COLOR.g) * (1. + pulse + .35 * gleam);
	ALPHA = .92 - .26 * rim + .07 * gleam;
}
