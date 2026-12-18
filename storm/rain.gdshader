shader_type spatial;
render_mode skip_vertex_transform, unshaded, cull_disabled, blend_add, depth_draw_never, fog_disabled;

uniform vec3 lamps[4];
uniform vec4 hand;
uniform bool splash = false;
uniform float intensity = 1.0;
uniform float brightness = 1.0;
uniform bool ridge = false;
uniform vec4 phoenix; // World centre and current downstroke strength.
uniform vec3 wing_l;
uniform vec3 wing_r;
uniform vec3 player;

varying vec3 radiance;
varying float feather;

vec3 noise3(float id) {
	vec3 p = fract(vec3(id) * vec3(.1031, .1030, .0973));
	p += dot(p, p.yzx + 33.33);
	return fract((p.xxy + p.yzz) * p.zyx);
}

// A raindrop is most conspicuous when it passes between your eye and a lamp.
float scatter(vec3 to_light, vec3 ray) {
	float d2 = dot(to_light, to_light);
	float phase = max(dot(to_light, ray) * inversesqrt(d2 + .05), 0.);
	float falloff = (1.0 - smoothstep(5., 44., d2)) / (.75 + d2);
	return falloff * (2.7 + 7.1 * phase * phase * phase * phase);
}

void vertex() {
	float id = float(INSTANCE_ID) + 1.;
	vec3 seed = noise3(id);
	vec3 shape = noise3(id + 197.34);
	vec3 p;
	vec3 delta;
	float fade;
	float half_width;
	if (splash) {
		// Five ballistic beads per impact. Each burst has its own angle and speed.
		vec3 hit = noise3(floor(float(INSTANCE_ID) / 5.) + .8);
		float clock = TIME * (.65 + .59 * hit.z) + hit.x;
		float age = fract(clock) / (.65 + .59 * hit.z);
		float angle = 6.283185 * seed.x + floor(clock) * 2.39;
		vec3 v = vec3(cos(angle), 0., sin(angle)) * (.21 + .50 * shape.z);
		v.y = .55 + seed.y * .74;
		p = MODEL_MATRIX[3].xyz + v * age - vec3(0., 4.905 * age * age, 0.);
		v.y -= 9.81 * age;
		delta = v * .015;
		fade = (1. - smoothstep(.12, .26, age)) * smoothstep(-.012, .002, p.y - MODEL_MATRIX[3].y);
		fade *= 1. - smoothstep(7., 14., length(p - CAMERA_POSITION_WORLD));
		fade *= 1. - smoothstep(intensity * .8 - .04, intensity * .8, hit.y);
		half_width = .004 + .004 * shape.x;
	} else {
		// A dense near field overlaps a sparser one. Each box wraps in world
		// space beyond its fade radius, so walking never drags the drops along.
		float span = INSTANCE_ID < 24800 ? 15. : 39.;
		float speed = 11.5 + 5.4 * shape.x;
		vec3 v = vec3(-.226 + .026 * shape.y, -1., .041) * speed;
		vec3 gust = vec3(.88 * sin(.96 * TIME), 0., .48 * sin(1.23 * TIME));
		vec3 wrap = seed * span + v * TIME + gust - CAMERA_POSITION_WORLD;
		vec3 offset = mod(wrap + .5 * span, span) - .5 * span;
		p = CAMERA_POSITION_WORLD + offset;
		v += vec3(.845 * cos(.96 * TIME), 0., .59 * cos(1.23 * TIME));
		if (ridge) {
			// A downstroke drives the falling water sideways over the ledge.
			vec2 path = player.xz - phoenix.xz;
			float thrust = phoenix.w * (1. - smoothstep(1., 10., distance(p, player)));
			vec2 flow = (path + .34*(p.xz - player.xz)) * inversesqrt(9. + dot(path,path));
			v.xz += flow * 8. * thrust;
			p.xz += flow * .39 * thrust;
		}
		delta = v * (.020 + .019 * shape.z);
		float d = length(offset);
		fade = smoothstep(.63, 1.41, d) * (1. - smoothstep(.32 * span, .493 * span, d));
		fade *= 1. - smoothstep(intensity * .76 - .04, intensity * .76, shape.y);
		half_width = .00265 + .0029 * shape.x;
		if (ridge) {
			// Keep large near-camera streaks off the player's silhouette.
			fade *= smoothstep(1., 3.3, d);
			fade *= mix(.17,1.,smoothstep(.55,1.85,distance(p,player+vec3(0.,1.3,0.))));
			delta *= .57;
			half_width *= .76;
		}
	}

	vec3 to_eye = CAMERA_POSITION_WORLD - p;
	vec3 eye = to_eye / max(length(to_eye), .001);
	// A true world-space trace, shortened by perspective when looking up.
	vec3 side = cross(eye, delta);
	side /= max(.00001, length(side));
	vec3 pos = (VIEW_MATRIX * vec4(p, 1.)).xyz;
	float pixel = max(.0001, -2. * pos.z / (abs(PROJECTION_MATRIX[1][1]) * VIEWPORT_SIZE.y));
	float width = max(half_width, 1.22 * pixel);
	feather = 1. - smoothstep(.8, 2.6, length(to_eye));
	width *= 1. + feather * 1.3;
	fade *= half_width / width;
	VERTEX = pos + mat3(VIEW_MATRIX) * (side * VERTEX.x * 2. * width + delta * VERTEX.y);
	float carried = hand.w * .88 * scatter(hand.xyz - p, -eye);
	float warm = ridge ? 0. : carried;
	for (int i = 0; i < 4; i++) {
		warm += scatter(lamps[i] - p, -eye);
	}
	vec3 lamp_color = mix(vec3(1., .60, .30), vec3(1., .91, .73), .54 * seed.x);
	vec3 skylight = vec3(.025, .033, .049);
	if (ridge) {
		// Broad, saturated reflections from the body and articulated primaries.
		vec3 body = phoenix.xyz - p;
		vec3 left = wing_l - p;
		vec3 right = wing_r - p;
		float glow = 9. / (9. + dot(body,body))
			+ 6. / (6. + dot(left,left)) + 6. / (6. + dot(right,right));
		skylight = vec3(.072,.114,.206) + glow * vec3(.93,.38,.108);
		float amber = 1. - smoothstep(0., 4., distance(player,p));
		skylight += vec3(.45,.23,.077) * amber;
		skylight += vec3(.035,.54,.78) * carried;
		if (splash) {
			skylight *= 4.3;
		}
	}
	radiance = brightness * fade * (skylight + warm * lamp_color) * (.30 + .74 * shape.x);
}

void fragment() {
	vec2 q = abs(2. * UV - 1.);
	float streak = 1. - smoothstep(.06, 1., q.x);
	streak *= 1. - smoothstep(.58 - feather * .49, 1., q.y);
	ALBEDO = radiance;
	ALPHA = streak;
}
