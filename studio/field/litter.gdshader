shader_type spatial;
render_mode cull_disabled;
uniform bool leaf = false;
uniform float rain = 0.;
uniform float snow = 0.;
uniform float air = .33;

void vertex() {
	// Only the raised tips tremble. The base stays attached to the ground.
	if (leaf) {
		float phase = dot(MODEL_MATRIX[3].xz,vec2(1.62,.83)) + TIME * 2.86;
		VERTEX.y += smoothstep(.18,.55,-VERTEX.z)*sin(phase)*air*.064*(1.-.72*rain);
	}
}

void fragment() {
	vec3 tint = COLOR.rgb * (1.-.24*rain);
	float coat = snow * smoothstep(.24,.94,(INV_VIEW_MATRIX * vec4(NORMAL,0.)).y);
	ALBEDO = mix(tint,vec3(.74,.83,.95),coat);
	ROUGHNESS = .91 - .26*rain;
	if (leaf) {
		BACKLIGHT = tint*.42*(1.-coat);
	}
}
