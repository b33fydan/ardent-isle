shader_type spatial;

uniform float wetness : hint_range(0.0,1.0) = 1.;
varying vec3 pos;
varying vec3 face;

float hash(vec2 p) {
	vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973));
	q += dot(q, q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}

float noise(vec2 uv) {
	vec2 p = floor(uv), f = fract(uv);
	f = f*f*(3.-2.*f);
	return mix(mix(hash(p),hash(p+vec2(1,0)),f.x),mix(hash(p+vec2(0,1)),hash(p+vec2(1,1)),f.x),f.y);
}

void vertex() {
	pos = VERTEX;
	face = NORMAL;
}

// Offset, overlapping cells keep an entire impact within one cell. The two
// concentric fronts perturb the reflection, including on sub-pixel puddles.
vec2 ring(vec2 st, float time) {
	vec2 tile = floor(st);
	float seed = hash(tile);
	vec2 delta = fract(st) - (.32+.36*vec2(hash(tile+47.), hash(tile-15.)));
	float age = fract(seed+time);
	float r = length(delta);
	float f = (r - age*.31)*86.;
	float wave = sin(f)*exp(-f*f*.052);
	return delta/max(r,.005)*wave*(1.-age)*(1.-smoothstep(.009,.042,fwidth(r)));
}

void fragment() {
	bool top = face.y > .5;
	vec2 uv = top ? pos.xz : vec2(dot(pos.xz,abs(face.zx)),pos.y);
	float cell = top ? pos.y : dot(pos,face);
	vec2 grid = uv*16.;
	vec2 pixel = floor(grid)+cell*83.;
	float rand = hash(pixel);
	float block = hash(floor(uv)+cell);
	float m = noise(pixel*.063);
	float clusters = noise(pixel*.245);
	float fine = hash(pixel*1.039+27.);
	float grain = .55*clusters + .32*rand + .13*fine;
	float dist = length(VERTEX);
	float coverage = 1.-smoothstep(10.,34.,dist);
	grain = mix(.5,grain,coverage);
	vec3 base;
	vec2 slope = vec2(0.);
	float puddle = 0.;
	if (top) {
		float path = 1.42*sin(pos.z*.31+1.)-.56*cos(pos.z*.52);
		float verge = smoothstep(.56,2.00,abs(pos.x-path)+.83*(m-.58)+.5*(clusters-.5));
		vec3 moss = mix(vec3(.029,.055,.014),vec3(.235,.251,.071),clamp(.66*m+.52*grain,0.,1.));
		vec3 gravel = mix(vec3(.046,.037,.025),vec3(.283,.241,.172),smoothstep(.14,.89,grain));
		base = mix(gravel,moss,verge);
		// Unbroken sheets of water in low spots. The path is continuously damp
		// but only the puddles have a smooth surface that reflects whole lights.
		float low = .68*noise(uv*.86+1.)+.27*noise(uv*2.42)+.05*rand;
		puddle = smoothstep(.414,.596,low+.085-.183*verge);
		if (wetness > .01 && dist < 24.) {
			float t = TIME*1.43;
			vec2 impact = ring(uv*1.68,t)+ring(uv*2.28+5.23,t*1.21)+ring(uv*1.46-9.17,t*.84);
			slope = impact*(.148+.102*puddle)*coverage;
			slope += (vec2(noise(uv*7.+vec2(t*.7,0)),noise(uv*9.-t*.57))-.5)*.021;
		}
	} else {
		float soil = smoothstep(.32,.75,noise(pixel*.025+21.) + .14*(grain-.5));
		vec3 clay = mix(vec3(.081,.028,.012),vec3(.323,.129,.048),grain);
		vec3 slate = mix(vec3(.053,.055,.057),vec3(.249,.194,.144),grain);
		base = mix(clay,slate,soil);
		// Uneven sod overhang and seams in the exposed rock.
		float cap = step(.86+.102*hash(vec2(pixel.x,cell)),fract(uv.y));
		base = mix(base,vec3(.121,.157,.044)*(.42+grain),cap);
	}
	vec2 facets = vec2(fine,hash(pixel+3.45))-.5;
	vec2 seam = fract(grid);
	vec2 bevel = sign(seam-.5)*smoothstep(.396,.5,abs(seam-.5));
	float pool = puddle*wetness;
	slope = wetness*slope + coverage*(facets*.217+bevel*.067)*(1.-.813*pool);
	vec3 tangent = top ? vec3(1,0,0) : vec3(abs(face.z),0.,abs(face.x));
	vec3 bitangent = top ? vec3(0,0,1) : vec3(0,1,0);
	NORMAL = normalize(mat3(VIEW_MATRIX)*(face+tangent*slope.x+bitangent*slope.y));
	ALBEDO = base*(.75+.52*block)*(.49+grain)*mix(1.,.58,wetness)*(1.-.4*pool);
	ROUGHNESS = mix(.89, mix((top?.32:.48)+.15*rand,.134+.041*clusters,puddle),wetness);
	SPECULAR = mix(.26,.46,wetness);
}
