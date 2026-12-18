// Always-warm paper: embers, burnt edges, mist and far cloud. Vertex alpha scales the heat.
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;

uniform float energy = 3.2;
uniform float shimmer = 0.16;
varying vec3 world_pos;

void vertex() {
	world_pos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}

void fragment() {
	vec3 tone = pow(COLOR.rgb, vec3(2.2));
	float flicker = 1.0 + shimmer * sin(TIME * 2.6 + world_pos.x * 0.9 + world_pos.y * 1.3 + world_pos.z * 0.7);
	ALBEDO = tone * energy * COLOR.a * flicker;
}
