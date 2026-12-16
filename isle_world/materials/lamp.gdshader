// Paper lantern skin. Pale card when dark, glowing when level rises.
shader_type spatial;
render_mode cull_disabled;

uniform float level = 0.0;
uniform vec3 tint : source_color = vec3(1.0, 0.72, 0.36);
uniform float energy = 3.4;
uniform sampler2D fibre : source_color, filter_linear, repeat_enable;
varying vec3 model_pos;

void vertex() {
	model_pos = VERTEX;
}

void fragment() {
	vec3 tone = pow(COLOR.rgb, vec3(2.2)) * texture(fibre, model_pos.xy * 1.2 + model_pos.zz * 0.7).rgb;
	float flicker = 0.94 + 0.06 * sin(TIME * 8.3 + model_pos.y * 4.0) * sin(TIME * 2.1 + 1.7);
	ALBEDO = tone * mix(1.0, 0.3, level);
	EMISSION = tint * tone * energy * level * flicker;
	ROUGHNESS = 0.9;
}
