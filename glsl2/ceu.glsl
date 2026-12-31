// Passo 1 (baixa resolução): aurora volumétrica, nuvens, crepúsculo e relâmpago.
uniform float ap_t;
uniform float ap_q;     // quadro, para variar o pontilhado
uniform vec4 ap_luz;    // aurora, lua, amanhecer, via láctea
uniform vec4 ap_ar;     // nuvens, névoa, neve, vento
uniform vec4 ap_raio;   // clarão, x, semente, altura das cortinas
uniform vec3 ap_cor1;
uniform vec3 ap_cor2;
uniform vec3 ap_cor3;

float ap_q2(float v){return v*v;}
float ap_cortina(vec2 q,float t,out float raio){
  vec3 a=ap_n(q*.021+vec2(t*.00060,-t*.00035));
  vec3 b=ap_n(q*.057+vec2(-t*.0011,t*.0007)+a.xy*.35);
  vec2 w=q+vec2((a.g-.5)*4.,(a.r-.5)*11.+(b.r-.5)*4.2+(b.b-.5)*.20);
  float f=w.y*.34+.13;
  float k=floor(f);float v=fract(f)-.5;
  float larg=.020+.17*b.g*b.g*b.g;
  float s=v/larg;
  float d=s>0.?exp(-s*.55):exp(-s*s*2.6);       // borda nítida de um lado, difusa do outro
  float ativo=smoothstep(.27,.55,ap_n(vec2(w.x*.013+k*.37+t*.0011,k*.219+t*.0006)).r);
  float along=w.x+v*3.;
  float r1=ap_n(vec2(along*.11+t*.0026,k*.31+t*.0016)).b;
  float r2=ap_n(vec2(along*.55-t*.0041,k*.17+.4+t*.0023)).b;
  raio=smoothstep(.24,.84,r1*.52+r2*.52);
  return d*ativo;
}
vec4 ap_ceu(vec2 uv,vec2 px){
  float y=(YA-uv.y*YA);                         // 0 no horizonte
  vec3 d=normalize(vec3((uv.x-.5)*1.28,max(y,.0005)*.72+.012,1.));
  float jit=fract(ap_h(px)+ap_q*.61803);
  vec3 da=normalize(vec3((uv.x-.5)*1.75,max(y,.0005)*1.02+.012,1.));
  vec3 au=vec3(0.);
  if(ap_luz.x>.001&&y>.05){
    float topo=ap_raio.w;
    const int N=26;
    for(int i=0;i<N;i++){
      float u=(float(i)+jit)/float(N);
      float h=u*u*.75+u*.25;                    // mais amostras na borda inferior
      float dh=(1.5*u+.25)/float(N);
      float alt=1.+h*topo;
      vec2 q=da.xz/da.y*alt*1.05;
      float raio;float c=ap_cortina(q+vec2(0.,3.),ap_t,raio);
      float esc=.10+.34*raio*raio;
      float perfil=smoothstep(0.,.035,h)*(exp(-h/esc)+.10*exp(-h*2.2));
      float e=c*perfil*(.30+1.15*raio);
      vec3 cor=mix(ap_cor1,ap_cor2,smoothstep(.10,.42,h));
      cor=mix(cor,ap_cor3,smoothstep(.38,.85,h));
      cor+=ap_cor3*vec3(1.5,.7,1.)*exp(-h*42.)*raio*.55;
      au+=cor*e*dh*topo;
    }
    float ext=exp(-.040/(da.y+.004))*smoothstep(.05,.10,y);
    float ob=1./(.36+da.y);                       // caminho mais longo perto do horizonte
    au*=ext*ob*3.4;
    // brilho difuso do oval
    float g=ap_n(vec2(uv.x*.16+ap_t*.0008,y*.22-ap_t*.0005)).r;
    au+=ap_cor1*.014*exp(-ap_q2((y-.20)/.20))*(.4+1.2*g);
    au*=ap_luz.x;
  }
  // céu de fundo
  vec3 ceu=mix(vec3(.0050,.0085,.0170),vec3(.0016,.0030,.0082),smoothstep(0.,.65,y));
  ceu+=vec3(.012,.020,.036)*ap_luz.y*(.45+exp(-y*4.));
  if(ap_luz.z>.001){
    float sx=uv.x-.93;
    float g=exp(-(sx*sx*3.2+y*y*34.));
    vec3 am=mix(vec3(.92,.34,.10),vec3(.50,.23,.31),smoothstep(0.,.16,y));
    am=mix(am,vec3(.17,.23,.43),smoothstep(.10,.36,y));
    am=mix(am,vec3(.055,.105,.26),smoothstep(.30,.70,y));
    am*=.30+.42*exp(-sx*sx*2.2);
    am+=vec3(1.5,.62,.20)*g*.55;
    ceu=mix(ceu,am,ap_luz.z);
  }
  // nuvens em duas camadas
  float tr=1.;vec3 nu=vec3(0.);
  if(ap_ar.x>.001){
    for(int k=0;k<2;k++){
      float fk=float(k);
      vec2 q=d.xz/(d.y+.075)*(k==0?.19:.115)+vec2(ap_t*(.0016-.0006*fk)*ap_ar.w,ap_t*.0004+fk*.37);
      vec3 b=ap_n(q*.55);
      vec3 m=ap_n(q*1.7+b.xy*.25);
      vec3 f=ap_n(q*5.3+m.xy*.12);
      float n=b.r*.56+m.g*.30+f.r*.14;
      float n2=ap_n(q*.55+vec2(-.018,.022)).r*.56+ap_n(q*1.7+b.xy*.25+vec2(-.03,.04)).g*.30+f.r*.14;
      float lim=mix(.72,.30,ap_ar.x)+.05*fk;
      float c=smoothstep(lim,lim+.26,n);
      float borda=clamp((n-n2)*5.+.5,0.,1.);
      float espes=smoothstep(lim,lim+.42,n);
      vec3 cn=vec3(.010,.014,.023)*(1.-.5*espes)+vec3(.060,.080,.118)*ap_luz.y*(.25+borda)*(1.-.55*espes);
      cn+=ap_cor1*.018*ap_luz.x*(1.-espes*.6);
      float pert=exp(-ap_q2((uv.x-.93)*1.3)-y*3.4);
      cn=mix(cn,mix(vec3(.10,.105,.17),vec3(.95,.36,.17)*(.25+borda),clamp(pert*1.25,0.,1.))*(1.-.45*espes),ap_luz.z);
      float rl=exp(-ap_q2((uv.x-ap_raio.y)*(3.2-fk))-ap_q2((y-.30)*2.6));
      cn+=vec3(.30,.35,.52)*ap_raio.x*rl*(.25+1.6*borda*borda)*(1.1-.5*espes);
      nu+=tr*c*cn;tr*=1.-c*.96;
    }
  }
  vec3 r=(ceu+au)*tr+nu;
  return vec4(r,tr);
}

