shader_type canvas_item;
render_mode blend_mul, unshaded;

void fragment() {
	vec2 offset = UV-.5;
	float grain = fract(52.982 * fract(dot(FRAGCOORD.xy + fract(TIME)*120.,vec2(.06711,.00584))));
	float factor = 1.0 - .54 * smoothstep(.028,.54,dot(offset,offset));
	COLOR = vec4(vec3(factor*(.988+.024*grain)),1.);
}
