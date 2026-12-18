shader_type spatial;

uniform float emission_energy : hint_range(0., 16.) = 4.;
varying vec3 local_pos;

void vertex() {
	local_pos = VERTEX;
}

float speckle(vec2 p) {
	vec3 seed = fract(vec3(floor(p).xyx) * vec3(.1031, .1030, .0973));
	seed += dot(seed, seed.yzx + 33.33);
	return fract((seed.x + seed.y) * seed.z);
}

void fragment() {
	vec2 face = vec2(abs(local_pos.x) > abs(local_pos.z) ? local_pos.z : local_pos.x, local_pos.y);
	float fleck = speckle(face * 135.);
	float metal = 0.;
	float rough = .43;
	vec3 light = vec3(0.);
	vec3 tint;
	// UV.x is constant per face, keeping the post, trim and panes in one batch.
	if (UV.x > 2.5) {
		vec2 uv = (face + vec2(0., .021)) / .15;
		float halo = 1. - smoothstep(.15, 1.3, length(uv));
		float seam = 1. - .32 * pow(clamp(max(abs(uv.x), abs(uv.y)), 0., 1.), 8.);
		float shimmer = .98 + .017 * sin(TIME * 6.4) + .014 * sin(TIME * 11.8);
		tint = mix(vec3(.86, .22, .029), vec3(1., .81, .43), halo);
		light = tint * emission_energy * seam * shimmer * (.91 + .15 * fleck);
		tint *= .04;
	} else if (UV.x > 1.5) {
		float streak = speckle(face * vec2(165., 5.));
		float moss = smoothstep(.53, .90, speckle(face * 22.) + .35 * fleck - .2 * streak);
		tint = mix(vec3(.134, .059, .023), vec3(.072, .097, .024), moss) * (.48 + .5*streak + .22*fleck);
		rough = .24 + .32 * moss;
	} else {
		float trim = step(.5, UV.x);
		tint = mix(vec3(.071, .036, .023), vec3(.82, .42, .087), trim) * (.84 + .26*fleck);
		metal = .68;
		rough = .17 + .13 * fleck;
		// Warm bleed catches the edges even when the only lamp source is internal.
		light = tint * vec3(.19, .107, .039) * min(emission_energy, 4.) * .25;
	}
	ALBEDO = tint;
	METALLIC = metal;
	ROUGHNESS = rough;
	EMISSION = light;
}
