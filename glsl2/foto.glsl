// Passo 2 para imagens do usuário: a luz entra só no fundo, atrás das pessoas.
uniform vec4 ap_foto;    // recorte x, recorte y, tem recorte de pessoas, luz (0 espera o recorte)
uniform vec4 ap_efeitos; // aurora, chamas, estrelas, brasas
uniform vec4 ap_extras;  // neve, ondulação, posição da chama, meteoros
float ap_pessoa(vec2 p){return AP_TEX(ap_mascara,p).r;}
float ap_fagulhas(vec2 p){
  float s=0.;
  for(int i=0;i<3;i++){
    float f=float(i);float e=9.+f*5.;
    vec2 q=p*vec2(1.7778,1.)*e;
    q.y+=ap_t*(.16+f*.07);q.x+=sin(ap_t*.23+f*2.1+p.y*5.)*.35-ap_t*.05;
    vec2 c=floor(q);vec2 r=fract(q)-.5;
    float h=ap_h(c+f*31.3);
    vec2 o=vec2(h-.5,fract(h*41.3)-.5)*.6;
    float d=length(r-o);
    float pisca=.55+.45*sin(ap_t*(.8+h*1.7)+h*40.);
    s+=(smoothstep(.035,.004,d)+.10*exp(-d*22.))*step(.62,fract(h*17.7))*pisca;
  }
  return s;
}
vec3 ap_cenaFoto(vec2 uv){
  vec2 rec=(uv-.5)*ap_foto.xy+.5;
  float pes=ap_pessoa(rec);
  // o fundo ondula de leve, e para antes de encostar nas pessoas
  float perto=pes;
  for(int i=0;i<8;i++){float a=float(i)*.7854;vec2 o=vec2(cos(a)*.5625,sin(a));
    perto=max(perto,max(ap_pessoa(rec+o*.030),ap_pessoa(rec+o*.060)*.6));}
  float livre=(1.-perto)*ap_foto.z*ap_extras.y;
  vec3 n=ap_n(vec2(rec.x*.55-ap_t*.012,rec.y*.35+ap_t*.004));
  float onda=sin(rec.x*8.5-ap_t*.42)*.0055+(n.r-.5)*.018;
  vec3 c=AP_TEX(ap_imagem,rec+vec2(0.,onda*livre)).rgb;
  float lum=dot(c,vec3(.35,.5,.15));
  // sem recorte pronto, a luz ocupa apenas as áreas escuras
  float fundo=mix(smoothstep(.34,.04,lum)*.85,1.-pes,ap_foto.z)*ap_foto.w;
  // pulso de luz correndo pelas linhas
  float brilho=smoothstep(.10,.55,lum)*fundo*ap_foto.z;
  float pulso=ap_n(vec2(rec.x*.34-ap_extras.z*.030,.37+ap_extras.z*.003)).r;
  c*=max(0.,1.+brilho*(smoothstep(.38,.68,pulso)*.75-.18)*ap_efeitos.y);

  vec2 p=vec2(uv.x,uv.y*.61);
  vec4 cb=ap_ceuSuave(p);
  float pe=smoothstep(1.02,.62,uv.y);
  vec3 l=max(cb.rgb-vec3(.0016,.0030,.0082),0.)*pe*1.15*ap_efeitos.x;
  l+=ap_estrelas(p,cb.a,1.)*smoothstep(.16,.03,lum)*pe*ap_efeitos.z;
  l+=vec3(.85,.95,1.)*ap_meteoro(p)*cb.a*ap_extras.w;
  if(ap_efeitos.w>.001)l+=vec3(1.,.42,.10)*ap_fagulhas(uv)*.55*ap_efeitos.w;
  if(ap_extras.x>.001)l+=ap_flocos(uv)*ap_extras.x*vec3(.10,.115,.14);
  l*=2.15;
  l=(l*(2.51*l+.03))/(l*(2.43*l+.59)+.14);
  l=pow(clamp(l,0.,1.),vec3(1./2.2))*fundo;
  c=1.-(1.-min(c,1.))*(1.-l);
  float g=ap_h(uv*ap_px+fract(ap_t)*61.)+ap_h(uv*ap_px+17.+fract(ap_t)*37.)-1.;
  return c+g*(1.2/255.)*fundo;
}
