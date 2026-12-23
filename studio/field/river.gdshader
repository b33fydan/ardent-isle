shader_type spatial;
render_mode cull_disabled;
varying vec3 p;
uniform vec3 walker;
uniform float rain = 0.;
float noise(vec2 q){return fract(sin(dot(floor(q),vec2(77.27,153.63)))*1315.51);}
void vertex(){
	p = (MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	VERTEX.y += .019*sin(p.x*1.7+p.z*2.+TIME*2.2)+.014*sin(4.*p.x+2.*TIME);
}
void fragment(){
	vec2 q = vec2(UV.x+TIME*1.26,UV.y);
	float ripple = sin(q.y*11. + q.x*.8 + 2.4*sin(q.x*1.4+q.y*2.));
	float glitter = noise(q*vec2(.82,9.));
	float fine = noise((q-vec2(.57*TIME,0.))*vec2(1.95,16.));
	float foam = smoothstep(.83,.98,abs(UV.y) + .041*ripple + .05*glitter);
	float facet = .06*floor(3.*sin(q.y*3.5+2.*sin(q.x*.54)))+.13*glitter;
	vec3 tint = mix(vec3(.009,.255,.385),vec3(.088,.795,.736),clamp(.18+.72*abs(UV.y)+facet,0.,1.));
	float light = step(.956,glitter)*step(.28,ripple)+step(.981,fine)*step(.03,ripple);
	float radius = length(p.xz-walker.xz);
	float rings = fract(radius*1.82-TIME*1.46+.034*ripple);
	float wake = (1.-smoothstep(.0,1.66,radius)) * (1.-smoothstep(.0,.17,walker.y-p.y));
	foam += wake * (1.-smoothstep(.02,.17,rings))*1.7;
	if (rain > 0.) {
		vec2 cell = p.xz*2.85;
		float age = fract(TIME*2.2+noise(cell));
		float cycle = abs(length(fract(cell)-.5)-.4*age);
		foam += (1.-smoothstep(.006,.043,cycle))*(1.-age)*rain;
	}
	ALBEDO = tint;
	ROUGHNESS = .28;
	EMISSION = .18*tint+vec3(.83,1.,1.)*(foam*.79+light*(.91+.57*glitter));
}
