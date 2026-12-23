shader_type sky;
uniform vec3 zenith : source_color;
uniform vec3 horizon : source_color;
uniform vec3 haze : source_color;
uniform vec3 sun_tint : source_color;
uniform vec3 direction;
uniform float night;
uniform float storm;
uniform float fog_amount;
uniform float air;

float hash(vec2 p) {
	vec3 p3 = fract(p.xyx*vec3(.1031,.1030,.0973));
	p3 += dot(p3,p3.yzx+33.33);
	return fract((p3.x+p3.y)*p3.z);
}

// Linear interpolation over triangles gives the clouds cut edges.
float folded(vec2 p) {
	vec2 id = floor(p);
	vec2 f = fract(p);
	float a = hash(id);
	float b = hash(id+vec2(1.,0.));
	float c = hash(id+vec2(0.,1.));
	float d = hash(id+1.);
	return (f.x>f.y) ? a*(1.-f.x)+b*(f.x-f.y)+d*f.y : a*(1.-f.y)+c*(f.y-f.x)+d*f.x;
}

void sky(){
	vec3 ray = normalize(EYEDIR);
	float h = max(0.,ray.y);
	float cosine = max(0.,dot(ray,direction));
	float radius = length(ray-direction);
	vec3 tone = mix(horizon,zenith,pow(smoothstep(-.04,.8,h),.67));
	vec2 st = ray.xy/(abs(ray.z)+.6)*91.;
	float magnitude = hash(floor(st));
	float star = (1.-smoothstep(.01,.092,length(fract(st)-.5))) * step(.939,magnitude);
	tone += night * star * smoothstep(.04,.27,h) * (1.+.4*sin(TIME*1.6+magnitude*581.));
	float glow = .75*pow(cosine,16.)+.95*pow(cosine,118.);
	float disc = 1.-smoothstep(.047,.049,radius);
	disc *= 1.-night*.94*(1.-smoothstep(.041,.043,length(ray-normalize(direction+vec3(.022,.023,0.)))));
	tone += sun_tint * (glow*mix(1.,.34,night)+disc*3.2) * (1.-storm*.83);
	vec2 uv = ray.xz/(h+.1)*vec2(1.8,3.3);
	uv.x += TIME*(.019+.051*air);
	float shape = .67*folded(uv)+.23*folded(uv*2.5)+.1*folded(uv*6.);
	float form = smoothstep(.58-storm*.32,.61-storm*.32,shape);
	float crease = floor(shape*9.)/9.;
	vec3 cloud = mix(horizon,sun_tint,.22+.32*pow(cosine,6.))*(1.33-crease*.83);
	cloud *= 1.-storm*.46;
	tone = mix(tone,cloud,form*(.48+.5*storm)*smoothstep(.01,.17,h));
	COLOR = mix(tone,haze,fog_amount*.8*(1.-smoothstep(.0,.39,h)));
}
