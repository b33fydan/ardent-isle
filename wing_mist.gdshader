shader_type fog;

uniform vec3 ray;

float band(float offset, float width) {
	float u = offset / width;
	return exp(-u * u);
}

void fog() {
	vec3 p = (UVW - .5) * SIZE;
	// Project each sample back to the wing plane along the lighting direction.
	// Only density is shaped here. The feathers shadow the light in Godot.
	vec2 hit = p.xz - p.y * ray.xz / ray.y;
	float x = hit.x;
	float z = hit.y;
	float streaks = 1.6*band(x+7.2, .23) + band(x+6.35, .16) + 1.75*band(x+4.1, .27)
		+ .8*band(x+2.8, .20) + .78*band(x-2.9, .24) + .46*band(x-3.65, .13)
		+ .74*band(x-5.65, .28) + .55*band(x-6.65, .16) + .41*band(x-8.9, .22);
	float veil = band(z+1.65, 1.25) + .26*band(z-1.35, 1.15);
	float haze = (.06 + .2*band(abs(x)-5., 2.4)) * band(z+1.2, 2.);
	float fade = 1. - smoothstep(.53, .99, length(p / (SIZE*.5)));
	fade *= smoothstep(-7., .15, p.y);
	DENSITY = .016 * fade * (haze + 3.8*veil*streaks);
	ALBEDO = vec3(1.);
}
