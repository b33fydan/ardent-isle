// Folded cardstock: sRGB vertex colour, printed fibre, pressed relief and wind.
// Vertex alpha is the wind weight. Grain uses model position.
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
// Only the Studio's private materials set rain and snow.
uniform vec2 surface_weather = vec2(0.);
uniform bool meadow = false;
uniform sampler2D soil_mask : hint_default_black, filter_linear_mipmap, repeat_disable;
uniform float soil_span = 112.;
uniform bool has_tracks = false;
uniform vec4 track[12];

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
	if (meadow || surface_weather.x + surface_weather.y > 0.) {
		float exposed = smoothstep(.04,.74,(INV_VIEW_MATRIX * vec4(NORMAL,0.)).y);
		float coat = surface_weather.y * exposed;
		float wet = surface_weather.x * (1.-coat);
		float wet_roughness = .24;
		vec3 frost = vec3(.75,.845,.97);
		if (meadow) {
			// Damp turf scatters the sun. Enlarge the same paper grain to
			// break up the sheen in patches that stay anchored to the soil.
			float grain = texture(fibre, model_pos.xz * grain_scale / 16.).r;
			float detail = 1. - smoothstep(.8, 2.4, footprint / 16.);
			float soil = texture(soil_mask,model_pos.xz/soil_span+.5).r;
			float fleck = (grain-.81)*detail;
			float worn = smoothstep(.14,.66,soil+fleck*2.15);
			worn *= smoothstep(.0,.14,soil);
			vec3 earth = mix(vec3(.155,.064,.033),vec3(.425,.216,.091),clamp(.6+fleck*2.6,0.,1.));
			ALBEDO = mix(ALBEDO,earth,worn*.91);
			wet_roughness = mix(.60, mix(.50, .70, smoothstep(.68, .95, grain)), detail);
			float drift = sin(model_pos.x*1.45+model_pos.z*.77)*cos(model_pos.z*1.92+model_pos.x*.39);
			coat = smoothstep(.01,1.,coat+drift*coat*.19);
			frost *= .91+.13*drift;
			if (length(VERTEX)<24.) {
				if (has_tracks && (worn>0. || coat>0.)) {
					float press = 0.;
					for (int i=0; i<12; i++) {
						vec2 delta = model_pos.xz-track[i].xy;
						delta *= mix(vec2(1.45,.9),vec2(.84),track[i].w);
						float pad = 1.-smoothstep(.006,.042,dot(delta,delta));
						press = max(press,pad*track[i].z);
					}
					coat *= 1.-press*.69;
					ALBEDO *= 1.-worn*press*(.35+.19*wet);
				}
				if (wet>.01) {
					vec2 patch = model_pos.xz*2.15;
					float seed = fract(sin(dot(floor(patch),vec2(42.7,168.3)))*3405.);
					float age = fract(TIME*1.42+seed);
					float ring = abs(length(fract(patch)-.5)-age*.72);
					float glint = (1.-smoothstep(.0,.05,ring))*(1.-smoothstep(.03,.29,age));
					EMISSION = vec3(.42,.51,.64)*glint*wet*step(seed,wet);
				}
			}
		}
		ALBEDO = mix(ALBEDO * (1.-.36*wet),frost,coat);
		ROUGHNESS = mix(roughness,wet_roughness,wet*(.38+.62*exposed));
	}
}
