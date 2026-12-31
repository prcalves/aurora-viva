#define YA 0.70
float ap_h(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec3 ap_n(vec2 p){return AP_TEX(ap_ruido,p).rgb;}
