// Night over the isle: cool behind the village, ember-warm toward the mountain.
shader_type sky;

uniform vec3 zenith : source_color = vec3(0.004, 0.004, 0.035);
uniform vec3 high : source_color = vec3(0.062, 0.024, 0.19);
uniform vec3 cool_horizon : source_color = vec3(0.2, 0.15, 0.5);
uniform vec3 warm_horizon : source_color = vec3(0.62, 0.145, 0.145);
uniform vec3 dawn_horizon : source_color = vec3(1.0, 0.56, 0.3);
uniform float ember = 0.4;
uniform float dawn = 0.0;
uniform vec3 moon_at = vec3(0.03, 0.062, 0.998);
uniform float moon_size = 0.04;
uniform float moon_show = 1.0;
// A floor under the darkest sky for renderers that sink it to black.
uniform float lift = 0.0;

float hash(vec2 p) {
	return fract(sin(dot(p, vec2(41.17, 289.31))) * 6173.37);
}

void sky() {
	vec3 d = normalize(EYEDIR);
	float h = max(d.y, 0.0);
	float flat_len = max(length(d.xz), 0.0001);
	float uphill = smoothstep(-0.35, 1.0, -d.z / flat_len);
	vec3 night = mix(cool_horizon, warm_horizon, uphill * ember);
	vec3 horizon = mix(night, dawn_horizon, dawn * (0.35 + 0.65 * (1.0 - uphill)));
	vec3 c = mix(horizon, mix(high, high * 1.6 + dawn_horizon * 0.12, dawn), smoothstep(0.0, 0.26, h));
	c = mix(c, zenith, smoothstep(0.05, 0.52, h) * (1.0 - 0.35 * dawn));
	// The cloud sea below the horizon keeps a soft band of light.
	float below = clamp(-d.y, 0.0, 1.0);
	c = mix(c, horizon * 0.42, smoothstep(0.0, 0.3, below));
	// Stars on a folded grid.
	vec2 grid = vec2(atan(d.x, d.z) * 46.0, d.y * 78.0);
	vec2 cell = floor(grid);
	float seed = hash(cell);
	vec2 spot = vec2(0.2 + 0.6 * seed, 0.2 + 0.6 * hash(cell + 7.0));
	float star = 1.0 - smoothstep(0.0, 0.13, length(fract(grid) - spot));
	c += vec3(0.93, 0.82, 1.0) * star * step(0.955, seed) * smoothstep(0.1, 0.38, h) * 1.9 * (1.0 - 0.8 * dawn);
	// A paper moon behind the village.
	vec3 m = normalize(moon_at);
	float away = acos(clamp(dot(d, m), -1.0, 1.0));
	float disc = 1.0 - smoothstep(moon_size * 0.96, moon_size, away);
	float bite = 1.0 - smoothstep(moon_size * 0.9, moon_size * 0.95, length(vec2(dot(d - m, vec3(1.0, 0.0, 0.0)) - moon_size * 0.38, d.y - m.y - moon_size * 0.2)));
	vec3 moon = vec3(0.86, 0.84, 1.0) * (1.0 - 0.1 * bite);
	c = mix(c, moon * 1.15, disc * moon_show);
	c += vec3(0.5, 0.48, 0.9) * 0.22 * exp(-away * 9.0) * (1.0 - disc) * moon_show;
	COLOR = c + vec3(0.42, 0.3, 1.0) * lift * (1.0 + 2.0 * dawn);
}
