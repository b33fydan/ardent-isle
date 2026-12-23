shader_type spatial;
varying vec2 at;

void vertex() {
	at = VERTEX.xz;
}
float line(float v, float width) {
	return 1. - smoothstep(width,width+max(.0005,fwidth(v)),abs(v));
}
void fragment() {
	float r = length(at);
	float a = atan(at.x,at.y)/TAU;
	float stroke = line(r-1.65,.006) + .38*line(r-1.61,.002);
	float tick = abs(fract(a*96.+.5)-.5);
	float major = abs(fract(a*12.+.5)-.5);
	stroke += line(tick,.021)*step(1.54,r)*step(r,1.595)*.54;
	stroke += line(major,.006)*step(1.46,r)*step(r,1.595);
	float compass = abs(fract(a*4.+.5)-.5);
	stroke += 1.-smoothstep(.92,1.,compass*51.+abs(r-1.437)*8.);
	stroke += line(r-1.24,.002)*.19;
	vec3 slate = mix(vec3(.082,.129,.154),vec3(.013,.024,.05),smoothstep(.0,1.8,r));
	// A light survey grid makes the changing slope legible in the close view.
	vec2 grid = abs(fract(at * 4. + .5) - .5);
	float ruling = 1. - smoothstep(.003,.003 + max(.001,fwidth(grid.x)+fwidth(grid.y)),min(grid.x,grid.y));
	slate += vec3(.043,.068,.086)*ruling*(1.-smoothstep(1.18,1.26,r));
	if (UV.y > 0.) {
		slate = vec3(.011,.019,.038);
		stroke = line(UV.y-.037,.006);
	}
	float inlay = clamp(stroke,0.,1.);
	ALBEDO = mix(slate,vec3(.53,.305,.121),inlay);
	EMISSION = vec3(.37,.208,.078)*inlay;
	ROUGHNESS = .89;
}
