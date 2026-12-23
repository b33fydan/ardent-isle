shader_type spatial;
render_mode unshaded, skip_vertex_transform, cull_disabled, depth_draw_never, fog_disabled;
uniform bool snow;
uniform float air;
uniform float drift;
uniform vec3 tint : source_color;
varying float opacity;
varying float angle;

vec3 seed3(float n) {
	vec3 p = fract(vec3(n)*vec3(.1031,.1030,.0973));
	p += dot(p,p.yzx+33.33);
	return fract((p.xxy+p.yzz)*p.zyx);
}

void vertex() {
	float n = float(INSTANCE_ID);
	vec3 seed = seed3(n+31.);
	vec3 variation = seed3(n+83.7);
	float span = variation.z > .56 ? 17. : 39.;
	float age = TIME+seed.x*49.;
	float speed = snow ? .67+variation.y*.85 : 11.+variation.y*7.;
	vec3 velocity = vec3(air*(snow?1.96:5.),-speed,.22);
	vec3 shift = vec3(drift*(snow?1.96:5.),-TIME*speed,TIME*.22);
	if (snow) {
		shift.xz += vec2(.44*sin(age*1.97),.4*cos(age*1.44));
		shift.y += .165*sin(age*1.54);
	}
	vec3 relative = mod((seed+.5)*span+shift-CAMERA_POSITION_WORLD,span)-.5*span;
	float dist = length(relative);
	opacity = smoothstep(1.45,3.6,dist)*(1.-smoothstep(.32*span,.49*span,dist));
	angle = age*(1.+variation.x*3.);
	vec3 pos = mat3(VIEW_MATRIX)*relative;
	float pixel = max(.0001,-2.*pos.z/(PROJECTION_MATRIX[1][1]*VIEWPORT_SIZE.y));
	if (snow) {
		float size = .012+.058*variation.x*variation.x;
		pos.xy += VERTEX.xy*max(size,pixel*1.8);
		opacity *= .67+.27*variation.y;
	} else {
		vec3 v = mat3(VIEW_MATRIX)*velocity;
		vec2 side = normalize(vec2(-v.y,v.x)+vec2(.001));
		float width = .004+.009*variation.x;
		pos.xy += side*VERTEX.x*max(width,pixel*1.49);
		pos += v*VERTEX.y*(.009+.009*variation.z);
		opacity *= .46*min(1.,width/(pixel*1.49));
	}
	VERTEX = pos;
}

void fragment() {
	vec2 q = UV*2.-1.;
	float a;
	if (snow) {
		float c = cos(angle), s = sin(angle);
		q = mat2(vec2(c,s),vec2(-s,c))*q;
		a = 1.-smoothstep(.62,1.,abs(q.x)+abs(q.y)*(.8+.4*sin(angle*1.2)));
	} else {
		a = (1.-abs(q.x))*(1.-q.y*q.y);
	}
	ALBEDO = tint;
	ALPHA = a*opacity;
}
