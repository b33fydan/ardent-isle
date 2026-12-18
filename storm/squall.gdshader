shader_type sky;
render_mode use_half_res_pass;

float hash(vec2 p) {
	vec3 a = fract(p.xyx*vec3(.1031,.103,.0973));
	a += dot(a, a.yzx+19.91);
	return fract((a.x+a.y)*a.z);
}

float noise(vec2 p) {
	vec2 i = floor(p), u = fract(p);
	u = u*u*(3.-2.*u);
	return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+1.),u.x),u.y);
}
void sky() {
	if (AT_HALF_RES_PASS || AT_CUBEMAP_PASS) {
		vec2 uv = EYEDIR.xz/(max(EYEDIR.y, .0)+.125)*1.9;
		float density = .52*noise(uv)+.26*noise(2.3*uv)+.13*noise(5.2*uv)+.07*noise(10.5*uv)+.02*noise(24.*uv);
		float light = max(dot(EYEDIR,normalize(vec3(-.41,.43,-1.))),0.);
		vec3 air = mix(vec3(.044,.068,.103),vec3(.002,.006,.021),smoothstep(.02,.8,EYEDIR.y));
		air += vec3(.082,.136,.22)*pow(light,12.) + vec3(.82,.91,1.)*pow(light,320.);
		COLOR = air * mix(1.1,.084,smoothstep(.24,.73,density));
	} else {
		COLOR = HALF_RES_COLOR.rgb;
	}
}
