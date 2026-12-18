// Window panes and lamp hearts drawn from one MultiMesh.
// Instance colour = tint, colour alpha = level. Custom x = shape, y = flicker seed.
shader_type spatial;
render_mode unshaded, cull_back, shadows_disabled;

uniform float energy = 3.0;
uniform vec3 glass : source_color = vec3(0.045, 0.05, 0.12);
varying float shape;
varying float seed;

void vertex() {
	shape = INSTANCE_CUSTOM.x;
	seed = INSTANCE_CUSTOM.y;
}

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float bars = 0.0;
	if (shape < 2.5) {
		if (shape > 0.5 && shape < 1.5) {
			if (length(p) > 1.0) {
				discard;
			}
		} else if (shape > 1.5 && p.y < -0.25 && length(vec2(p.x, (p.y + 0.25) / 0.75)) > 1.0) {
			discard;
		}
		bars = max(step(abs(p.x), 0.065), step(abs(p.y), 0.065));
	}
	float level = COLOR.a;
	float flicker = 0.93 + 0.07 * sin(TIME * (4.0 + seed * 5.0) + seed * 40.0);
	vec3 lit = COLOR.rgb * energy * flicker * (1.0 - 0.3 * dot(p, p) * step(shape, 2.5));
	vec3 tone = mix(glass, lit, level);
	ALBEDO = mix(tone, tone * 0.1 + vec3(0.004, 0.003, 0.01), bars);
}
