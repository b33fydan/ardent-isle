// Soft additive wash around lit windows and lamps. Custom x > 0.5 faces the camera.
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;

uniform float strength = 0.55;

void vertex() {
	if (INSTANCE_CUSTOM.x > 0.5) {
		float size = length(MODEL_MATRIX[0].xyz);
		MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * size, INV_VIEW_MATRIX[1] * size, INV_VIEW_MATRIX[2] * size, MODEL_MATRIX[3]);
		MODELVIEW_NORMAL_MATRIX = mat3(MODELVIEW_MATRIX);
	}
}

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float fall = clamp(1.0 - length(p), 0.0, 1.0);
	ALBEDO = COLOR.rgb * COLOR.a * strength * fall * fall;
}
