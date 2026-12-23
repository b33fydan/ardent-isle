shader_type spatial;
render_mode unshaded, fog_disabled, cull_disabled, depth_test_disabled, depth_draw_never;
uniform sampler2D scene : hint_screen_texture, repeat_disable, filter_linear;
uniform sampler2D depth : hint_depth_texture, repeat_disable, filter_nearest;
uniform float strength;
uniform float focus_distance;

void vertex() {
	POSITION = vec4(VERTEX.xy,1.,1.);
}

float distance_at(vec2 uv, mat4 inv_proj) {
	float z = textureLod(depth,uv,0.).r;
	#if CURRENT_RENDERER == RENDERER_COMPATIBILITY
	z = 2.*z-1.;
	#endif
	vec4 view = inv_proj*vec4(uv*2.-1.,z,1.);
	return -view.z/view.w;
}

void fragment() {
	vec2 uv = SCREEN_UV;
	float meters = distance_at(uv,INV_PROJECTION_MATRIX);
	float range = smoothstep(focus_distance+1.4,focus_distance+14.,meters);
	float horizon = .21+.79*(1.-smoothstep(.03,.28,abs(uv.y-.49)));
	float pulse = sin(uv.y*226.+uv.x*16.+TIME*4.)+.51*sin(uv.y*450.-TIME*5.1+uv.x*57.);
	vec2 ripple = vec2(sin(uv.x*55.+TIME*2.9+uv.y*44.),pulse);
	vec2 bent = uv+range*horizon*strength*vec2(.0026,.006)*ripple;
	// Protect silhouettes where a refracted sample would catch the hero.
	float gate = smoothstep(focus_distance+.85,focus_distance+3.,distance_at(bent,INV_PROJECTION_MATRIX));
	ALBEDO = textureLod(scene,mix(uv,bent,gate),0.).rgb;
}
