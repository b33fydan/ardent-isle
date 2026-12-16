// Drifting ember chips. Instance colour carries the heat; alpha fades them out.
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled;

uniform float energy = 2.1;

void fragment() {
	ALBEDO = COLOR.rgb * energy * COLOR.a;
}
