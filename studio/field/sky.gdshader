shader_type sky;
uniform vec3 sunward = vec3(0.48,0.28,-0.83);
void sky(){
	vec3 view = normalize(EYEDIR);
	float h = max(view.y,0.);
	float sun = max(0.,dot(view,normalize(sunward)));
	vec3 horizon = mix(vec3(.77,.92,1.04), vec3(1.35,.93,.56),pow(sun,6.));
	vec3 blue = mix(vec3(.155,.56,.82), vec3(.044,.205,.48),smoothstep(.13,.86,h));
	vec3 tone = mix(horizon,blue,smoothstep(.0,.38,h));
	COLOR = tone + vec3(1.,.78,.45)*(.55*pow(sun,46.)+.72*pow(sun,480.)+3.*smoothstep(.99895,.99905,sun));
}
