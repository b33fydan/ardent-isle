shader_type spatial;
render_mode cull_disabled, world_vertex_coords;

uniform float wetness : hint_range(0.0, 1.0) = 1.0;

// The two per-vertex weights encode flexibility and exposure above the roots.
varying vec3 paper;
varying float exposure;

void vertex() {
	paper = VERTEX;
	exposure = UV.y;
	float gust = sin(dot(VERTEX.xz, vec2(0.77, 0.53)) - TIME * 2.7);
	float flutter = sin(dot(VERTEX.xz, vec2(2.1, -2.3)) - TIME * 5.3);
	float pressure = (0.49 + 0.35 * gust + 0.16 * flutter) * mix(0.46, 1.0, wetness);
	VERTEX.xz += vec2(0.083, 0.037) * UV.x * pressure;
	VERTEX.y -= 0.014 * UV.x * pressure * pressure;
}

void fragment() {
	// Broad, subtle square flecks of pigment stay attached to the paper.
	vec3 tile = floor(paper * 18.0);
	float grain = fract(dot(tile, vec3(0.317, 0.631, 0.829)));
	float fade = 1.0 - smoothstep(8.0, 21.0, -VERTEX.z);
	ALBEDO = COLOR.rgb * mix(0.42, 1.08, exposure) * (1.0 + (grain - 0.5) * 0.2 * fade) * mix(1.36, 1.0, wetness);
	ROUGHNESS = mix(0.86, mix(0.69, 0.37, exposure), wetness);
	SPECULAR = mix(0.26, 0.4, wetness);
}
