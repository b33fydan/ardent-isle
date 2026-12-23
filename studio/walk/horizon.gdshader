shader_type sky;

// A soft paper diorama at blue hour. The ridges stay outside the lit stage.
float hash(float n) {
	return fract(sin(n * 121.3) * 1534.23);
}
float ridge(float x) {
	float i = floor(x);
	return mix(hash(i), hash(i+1.), fract(x));
}
void sky() {
	vec2 p = SCREEN_UV;
	float glow = exp(-4.6 * length((p-vec2(.38,.57))*vec2(.97,1.7)));
	vec3 sky = mix(vec3(.008,.018,.052),vec3(.06,.255,.36),smoothstep(.04,.60,p.y));
	sky += vec3(1.62,.66,.25) * glow;
	float x = p.x*10.;
	for(int i=0; i<4; i++) {
		float j = float(i);
		float r = x*(.76+.12*j) + j*17.11;
		float h = .55+.082*j - .17*ridge(r)-.046*ridge(r*4.)-.013*ridge(r*13.);
		float light = smoothstep(-.08,.10,ridge(r-.08)-ridge(r+.08));
		vec3 rock = mix(vec3(.043,.099,.16),vec3(.007,.013,.034),j*.31);
		rock += (glow*vec3(.68,.28,.13)+.032*light)*(1.-j*.31);
		sky = mix(sky,rock,smoothstep(h-.002,h+.002,p.y));
	}
	float stars = hash(dot(floor(p*vec2(74.,48.)),vec2(17.,83.)));
	vec2 star = fract(p*vec2(74.,48.))-.15-.7*vec2(hash(stars+1.),hash(stars));
	sky += vec3(.48,.72,.93)*smoothstep(.956,1.,stars)*(1.-smoothstep(.013,.085,length(star)))*(1.-smoothstep(.2,.42,p.y));
	COLOR = sky*(1.-.68*smoothstep(.36,.72,distance(p,vec2(.5,.47))));
}
