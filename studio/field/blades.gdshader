shader_type spatial;
render_mode cull_disabled;
varying float high;
uniform vec3 walker = vec3(0.);
uniform vec4 stroke;
uniform float breeze = 1.;
uniform float snow = 0.;
uniform float wet = 0.;
uniform vec4 track[12];
varying float crushed;
void vertex(){
	high = UV.y;
	vec3 p = (MODEL_MATRIX*vec4(VERTEX,1.)).xyz;
	float phase = p.x*.83+p.z*.45+TIME*2.6;
	float sway = .7*sin(phase)+.32*sin(phase*1.65+2.*sin(p.x+p.z*2.));
	sway += .26*smoothstep(.35,1.,sin(.33*p.x+.28*p.z-TIME*2.2));
	float wave = 1.-smoothstep(0.,.5,abs(length(p.xz-stroke.xz)-stroke.w));
	vec3 d = p-walker;
	float part = 1.-smoothstep(.05,.83,length(d.xz)+.33*abs(d.y));
	crushed = 0.;
	if (dot(d.xz,d.xz)<225. && high>.0) {
		for (int i=0;i<12;i++) {
			vec2 to_pad = p.xz-track[i].xy;
			crushed = max(crushed,track[i].z*(1.-smoothstep(.015,.18,dot(to_pad,to_pad))));
		}
	}
	vec3 bend = vec3(.29*sway,.0,.071*sin(phase*2.))*breeze*(1.-.48*wet) + vec3(d.x,0.,d.z)*part*2.;
	bend += (p-stroke.xyz)*wave*.48*step(0.,stroke.w);
	bend.y = -.48*max(part,crushed)-.4*wave*step(0.,stroke.w)-.21*snow-.07*wet;
	VERTEX += (transpose(mat3(MODEL_MATRIX))*bend)*high*high*.37;
}
void fragment(){
	vec3 blade = COLOR.rgb*(.62+.5*high)*(1.-wet*.24);
	ALBEDO = mix(blade,vec3(.73,.84,.98),smoothstep(.0,1.,snow*(.75+.65*high)))*(1.-.43*crushed);
	NORMAL = normalize(mat3(VIEW_MATRIX) * vec3(.18,1.,.10));
	BACKLIGHT = COLOR.rgb * .27 * (1.-snow);
	ROUGHNESS = .93-.47*wet;
}
