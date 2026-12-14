shader_type sky;
float noise(vec2 v) {
	return fract(sin(dot(v, vec2(31.71, 119.87))) * 7132.23);
}
void sky() {
	float h = max(EYEDIR.y, 0.0);
	vec3 horizon = mix(vec3(.62,.145,.145), vec3(.075,.019,.19), smoothstep(.0,.24,h));
	vec3 c = mix(horizon, vec3(.005,.003,.037), smoothstep(.04,.47,h));
	vec2 grid = EYEDIR.xy / max(.2,abs(EYEDIR.z)) * 62.;
	vec2 cell = floor(grid);
	float seed = noise(cell);
	float star = 1.0 - smoothstep(.0,.12,length(fract(grid)-vec2(.2+.6*seed,.2+.6*noise(cell+5.))));
	c += vec3(.93,.8,1.) * star * step(.96,seed) * smoothstep(.12,.4,h) * 2.;
	COLOR = c;
}
