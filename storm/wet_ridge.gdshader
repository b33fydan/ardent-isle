shader_type spatial;
render_mode cull_disabled;

uniform sampler2D paper : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2D fibre : hint_normal, filter_linear_mipmap_anisotropic, repeat_enable;
uniform float relief = .57;
uniform float gloss : hint_range(0.,1.) = .285;
uniform float ripple_depth : hint_range(0.,.5) = .16;
uniform vec3 lane = vec3(0.);
uniform vec4 wave = vec4(0.);
varying vec3 stone;
varying float up;

float hash(vec2 p) {
	vec3 q = fract(p.xyx*vec3(.1031,.1030,.0973));
	q += dot(q, q.yzx+33.33);
	return fract((q.x+q.y)*q.z);
}

float noise(vec2 p) {
	vec2 i = floor(p), f = fract(p);
	f = f*f*(3.-2.*f);
	return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}

void vertex() {
	stone = (MODEL_MATRIX * vec4(VERTEX,1.)).xyz;
	up = (MODEL_NORMAL_MATRIX * NORMAL).y;
}

// Stagger the impact centres to keep the expanding wavefronts inside their
// cells. Fade the shallow rings at grazing angles where they alias.
vec2 ring(vec2 st, float time) {
	vec2 tile = floor(st);
	vec2 delta = fract(st) - (.32+.36*vec2(hash(tile+47.),hash(tile-15.)));
	float age = fract(hash(tile)+time);
	float r = length(delta);
	float f = (r - age*.31)*82.;
	float pulse = sin(f)*exp(-f*f*.052);
	return delta/max(r,.005)*pulse*(1.-age)*(1.-smoothstep(.016,.061,fwidth(r)));
}

void fragment() {
	vec3 stock = texture(paper,UV).rgb;
	vec3 grain = texture(fibre,UV).rgb;
	// Only pool on the flat hexagonal slabs. The upright folds and loose,
	// copper-coloured paper scraps should keep their own texture and edge.
	float level = smoothstep(.85,.998,up) * (1.-smoothstep(.02,.09,abs(stone.y)));
	float slate = 1.-smoothstep(.08,.18,COLOR.r);
	vec2 p = stone.xz;
	float low = .62*noise(p*.97)+.29*noise(p*2.53+7.)+.09*noise(p*14.);
	float pool = smoothstep(.31,.61,low)*level*slate;
	float t = TIME*1.53;
	vec2 hit = ring(p*1.6,t)+ring(p*2.32+5.23,t*1.21)+ring(p*1.32-9.17,t*.87);
	vec2 wind = vec2(noise(p*7.+vec2(t,0.)),noise(p*8.-t*.65))-.5;
	vec2 tilt = (hit*ripple_depth+wind*.04)*level*slate;
	// A fast leading crest and softer concentric troughs travel with the
	// flying leaves. Only the normal moves, so the slate silhouettes stay put.
	vec2 radial = p - wave.xy;
	float radius = length(radial);
	float front = radius-wave.z+.12+.056*(low-.5);
	float surge = sin(28.*front)*exp(-10.*front*front);
	tilt += level*slate*radial/max(radius,.001)*(.21*wave.w*surge);
	NORMAL = normalize(NORMAL+mat3(VIEW_MATRIX)*vec3(tilt.x,0.,tilt.y));
	NORMAL_MAP = grain;
	NORMAL_MAP_DEPTH = relief*(1.-.85*pool);
	ALBEDO = COLOR.rgb * stock * (.92-.32*level-.14*pool);
	// Keep the dodge arrows readable even when a bright light travels over them.
	float warning = lane.z * (1.-smoothstep(lane.y,lane.y+.65,abs(p.x-lane.x))) * level * slate;
	ROUGHNESS = mix(.68,mix(.42,.19,pool),level*slate) + .19 * warning;
	SPECULAR = mix(.34,gloss,level*slate) * (1.-.78*warning);
}
