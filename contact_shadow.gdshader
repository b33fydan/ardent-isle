shader_type spatial;
render_mode unshaded, fog_disabled, depth_draw_never;

// Overlay only the slate. World-space distances keep the contact the same
// size through a camera orbit, even on the overlapping facets of the ridge.
uniform vec3 center;
uniform vec3 bases[2];
uniform vec3 tips[8];
varying vec3 stone;

void vertex() {
	stone = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec2 offset = stone.xz - center.xz;
	float r2 = dot(offset, offset);
	if (r2 > 1.45 || stone.y < -0.06 || stone.y > 0.02) {
		discard;
	}
	float soft = 0.28 * (1.0 - smoothstep(0.0, 1.15, r2));
	float contact = 0.0;
	for (int i = 0; i < 8; i++) {
		// A soft capsule follows each toe and heel from the ankle to its tip.
		vec2 a = bases[i / 4].xz;
		vec2 axis = tips[i].xz - a;
		vec2 p = stone.xz - a;
		float t = clamp(dot(p, axis) / max(dot(axis, axis), 0.0001), 0.0, 1.0);
		vec2 d = p - axis * t;
		float lift = smoothstep(0.05, 0.26, tips[i].y - stone.y);
		float radius = mix(0.16, 0.24, lift);
		float shade = (1.0 - lift) * (1.0 - smoothstep(0.0, radius * radius, dot(d, d)));
		contact = max(contact, shade);
	}
	ALBEDO = vec3(0.0);
	ALPHA = (soft + 0.44 * contact) * (1.0 - smoothstep(0.0, 0.65, center.y));
}
