// Folded cardstock: sRGB vertex colour, printed fibre, pressed relief and wind.
// Vertex alpha is the wind weight. Grain is mapped from the model position, so
// meshes carry no UVs or tangents.
shader_type spatial;
render_mode cull_disabled;

uniform sampler2D fibre : source_color, filter_linear, repeat_enable;
uniform sampler2D relief : hint_normal, filter_linear, repeat_enable;
uniform float grain_scale = 0.66;
uniform float relief_strength = 0.57;
uniform float roughness = 0.94;
uniform float grain_near = 14.0;
uniform float grain_far = 46.0;
uniform vec3 wind_axis = vec3(0.86, 0.0, 0.5);
uniform float breeze = 1.0;
uniform float gust = 0.0;

varying vec3 model_pos;
varying vec3 model_nrm;

void vertex() {
	model_pos = VERTEX;
	model_nrm = NORMAL;
	float weight = COLOR.a;
	if (weight > 0.001) {
		vec3 at = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
		float phase = at.x * 0.37 + at.z * 0.29;
		float sway = 0.55 * sin(TIME * 1.3 + phase) + 0.3 * sin(TIME * 2.9 + phase * 1.7) + 0.15 * sin(TIME * 5.3 + phase * 3.1);
		float lean = sway * 0.11 * breeze + gust * (0.55 + 0.25 * sin(TIME * 11.0 + phase * 2.0));
		VERTEX += wind_axis * lean * weight;
		VERTEX.y -= abs(lean) * weight * 0.35;
	}
}

void fragment() {
	vec3 n = abs(model_nrm);
	vec2 uv;
	vec3 tangent;
	vec3 bitangent;
	if (n.x >= n.y && n.x >= n.z) {
		uv = model_pos.zy;
		tangent = vec3(0.0, 0.0, 1.0);
		bitangent = vec3(0.0, 1.0, 0.0);
	} else if (n.y >= n.z) {
		uv = model_pos.xz;
		tangent = vec3(1.0, 0.0, 0.0);
		bitangent = vec3(0.0, 0.0, 1.0);
	} else {
		uv = model_pos.xy;
		tangent = vec3(1.0, 0.0, 0.0);
		bitangent = vec3(0.0, 1.0, 0.0);
	}
	uv *= grain_scale;
	// Fade the print with distance, and wherever a texel shrinks below a pixel:
	// the shared texture has no mipmaps, and unfiltered relief sparkles at
	// glancing angles under a strong rim light.
	vec2 texel = uv * vec2(textureSize(relief, 0));
	float footprint = max(length(dFdx(texel)), length(dFdy(texel)));
	float near = (1.0 - smoothstep(grain_near, grain_far, length(VERTEX))) * (1.0 - smoothstep(0.8, 2.4, footprint));
	vec3 tone = pow(COLOR.rgb, vec3(2.2));
	ALBEDO = tone * mix(vec3(0.72), texture(fibre, uv).rgb, near);
	ROUGHNESS = roughness;
	vec3 bump = texture(relief, uv).rgb * 2.0 - 1.0;
	vec3 folded = normalize(model_nrm + (tangent * bump.x + bitangent * bump.y) * relief_strength * near);
	vec3 view_normal = normalize((VIEW_MATRIX * (MODEL_MATRIX * vec4(folded, 0.0))).xyz);
	NORMAL = FRONT_FACING ? view_normal : -view_normal;
}
