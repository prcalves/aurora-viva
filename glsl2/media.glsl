// Média larga da luz do céu por faixa horizontal: é ela que ilumina a neve.
vec4 ap_media(vec2 uv){
  vec3 s=vec3(0.);float w=0.;
  for(int j=0;j<6;j++)for(int i=0;i<9;i++){
    float dx=(float(i)-4.)*.075;
    vec2 p=vec2(uv.x+dx,.06+float(j)*.125);
    if(p.x<0.||p.x>1.)p.x=fract(-p.x);
    float k=exp(-dx*dx*9.);
    vec3 c=AP_TEX(ap_ceubx,p).rgb;s+=c*c*k;w+=k;
  }
  return vec4(sqrt(s/w),1.);
}
