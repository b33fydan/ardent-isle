// A paper-cut shadow laid on the route floor. It multiplies what is under it,
// so it needs no shadow map and looks the same in every renderer.
shader_type spatial;
render_mode unshaded, blend_mul, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled, world_vertex_coords;

uniform vec3 tint : source_color = vec3(0.13, 0.1, 0.32);
uniform float strength = 0.6;

varying vec3 at;

void vertex() {
	// Follow the route profile: flat to z=-120, the ramp, then the summit.
	float ground = VERTEX.z >= -120.0 ? 0.0 : (VERTEX.z >= -180.0 ? (-VERTEX.z - 120.0) / 5.0 : 12.0);
	VERTEX.y = ground + 0.09;
	at = VERTEX;
}

void fragment() {
	// Nothing to fall on beside the bridge and the ramp.
	float half_width = at.z > -70.0 ? 100.0 : mix(5.36, 10.0, clamp((at.z + 78.0) / 8.0, 0.0, 1.0));
	if (at.z < -114.0) {
		half_width = 6.2;
	}
	if (abs(at.x) > half_width) {
		discard;
	}
	ALBEDO = mix(vec3(1.0), tint, strength);
}
