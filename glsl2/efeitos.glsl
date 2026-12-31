// Partes comuns às duas imagens finais: céu ampliado, estrelas, meteoro, raio e neve.
uniform float ap_t;
uniform vec4 ap_luz;
uniform vec4 ap_ar;
uniform vec4 ap_raio;
uniform vec4 ap_met;     // x, y, progresso, inclinação
uniform vec2 ap_px;      // tamanho da imagem
uniform vec2 ap_bx;      // tamanho do passo de baixa resolução
uniform vec3 ap_cor1;

vec4 ap_ceuBx(vec2 p){vec4 c=AP_TEX(ap_ceubx,vec2(p.x,clamp(p.y/YA,.002,.998)));return vec4(c.rgb*c.rgb*AP_ESC,c.a);}
vec3 ap_estrelas(vec2 p,float tr,float cint){
  vec3 s=AP_TEX(ap_ceuhd,vec2(p.x,p.y/YA)).rgb;
  float y=YA-p.y;
  float at=smoothstep(.0,.22,y)*tr;
  vec2 cel=floor(p*vec2(420.,236.));
  float c=ap_n(cel*.0137+ap_t*vec2(.031,.023)).b;
  float I=s.r*s.r*mix(1.,.35+1.5*c,cint);
  vec3 cor=mix(vec3(1.,.70,.46),vec3(.60,.76,1.),s.g);cor=mix(vec3(1.),cor,.75);
  vec3 r=cor*I*(1.15-ap_luz.z*1.15)*(1.-.45*ap_luz.y);
  float v=s.b*s.b;
  r+=mix(vec3(.050,.062,.100),vec3(.130,.112,.105),smoothstep(.15,1.,v))*v*ap_luz.w*(1.-ap_luz.z);
  return r*at;
}
vec4 ap_ceuSuave(vec2 p){           // desfaz o pontilhado do passo de baixa resolução
  vec2 e=vec2(1.,YA)/ap_bx;
  return .25*(ap_ceuBx(p+e*vec2(-1.,-1.))+ap_ceuBx(p+e*vec2(1.,-1.))+ap_ceuBx(p+e*vec2(-1.,1.))+ap_ceuBx(p+e));
}
float ap_meteoro(vec2 p){
  if(ap_met.z<=0.||ap_met.z>=1.)return 0.;
  vec2 dir=normalize(vec2(cos(ap_met.w),sin(ap_met.w)));
  vec2 q=(p-ap_met.xy)*vec2(1.7778,1.)-dir*ap_met.z*.62;
  float l=dot(q,dir),h=abs(dot(q,vec2(-dir.y,dir.x)));
  float cauda=l<0.?exp(l*13.):exp(-l*900.);
  float w=.00055+.0005*exp(l*30.);
  float env=smoothstep(0.,.12,ap_met.z)*smoothstep(1.,.55,ap_met.z);
  return cauda*(exp(-h*h/(w*w))+.10*exp(-h/.004)*exp(l*24.*step(l,0.)))*env*1.7;
}
float ap_corisco(vec2 p){
  if(ap_raio.x<.05)return 0.;
  float y=p.y;if(y<.12)return 0.;
  float s=ap_raio.z;
  float x=ap_raio.y+(ap_n(vec2(s,y*.45)).r-.5)*.24+(ap_n(vec2(s+.3,y*.9)).b-.5)*.050+(ap_n(vec2(s+.7,y*2.6)).b-.5)*.016;
  float d=abs(p.x-x)*1.78;
  float r=exp(-d*d/1.1e-6)*2.6+.16*exp(-d*95.)+.03*exp(-d*14.);
  float y0=.26+.10*fract(s*7.3);
  if(y>y0){float x2=x+(y-y0)*(.30+.4*fract(s*3.1))*(fract(s*11.)>.5?1.:-1.)+(ap_n(vec2(s+.5,y*1.1)).b-.5)*.05*smoothstep(y0,y0+.05,y);
    float e=abs(p.x-x2)*1.78;r+=smoothstep(y0+.20,y0,y)*(exp(-e*e/9e-7)*1.2+.05*exp(-e*110.));}
  return r*smoothstep(.12,.17,y)*smoothstep(.10,.6,ap_raio.x);
}
float ap_flocos(vec2 p){
  float s=0.;
  for(int i=0;i<4;i++){
    float f=float(i);float e=34.-f*7.5;
    vec2 q=p*vec2(1.7778,1.)*e;
    q.y-=ap_t*(2.0+f*.55);q.x-=ap_t*ap_ar.w*(.35+.12*f)+sin(ap_t*.35+f*2.+p.y*4.)*.5;
    vec2 c=floor(q);vec2 r=fract(q)-.5;
    float h=ap_h(c+f*19.7);
    vec2 o=vec2(h-.5,fract(h*37.7)-.5)*.66;
    float raio=(.020+.030*fract(h*91.3))*(1.+f*.12);
    s+=smoothstep(raio,raio*.25,length(r-o))*step(.18,fract(h*13.3))*(.30+.16*f);
  }
  return s;
}
