// Passo 2 (resolução cheia): estrelas, relevo, água, névoa, meteoros e neve.
vec3 ap_ambiente(float x){vec3 a=AP_TEX(ap_medio,vec2(x,.5)).rgb;a*=a*AP_ESC;
  float l=dot(a,vec3(.25,.60,.15));a=mix(a,vec3(l)*vec3(.88,1.,1.10),.38*(1.-ap_luz.z));return a/(1.+l*2.6*(1.-ap_luz.z));}
vec4 ap_relevo(vec2 p,vec3 amb,vec3 ceu){
  float v=(p.y-(YA-.44444))/.44444;
  if(v<.002)return vec4(0.);
  v=min(v,.9985);
  vec3 a=AP_TEX(ap_terra,vec2(p.x,v*.5)).rgb;
  vec3 b=AP_TEX(ap_terra,vec2(p.x,v*.5+.5)).rgb;
  a.rg*=a.rg;b.g*=b.g;
  vec3 c=a.g*(amb*1.25+vec3(.0045,.0065,.0115));
  c+=a.r*vec3(.150,.185,.260)*ap_luz.y*(1.-.75*ap_ar.x);
  c+=(b.g*vec3(1.05,.40,.17)*(1.-b.b*.6)+a.g*vec3(.050,.066,.125))*ap_luz.z;
  c+=(a.r*.5+a.g)*vec3(.50,.58,.85)*ap_raio.x*.16;
  float hz=1.-pow(1.-min(b.r,.98),.38+1.5*ap_ar.y);
  c=mix(c,ceu*.80+amb*.12,hz*.50);
  return vec4(c,a.b);
}
vec3 ap_mundo(vec2 p,vec3 amb,float cint){
  vec4 cb=cint>.5?ap_ceuSuave(p):ap_ceuBx(p);
  vec3 c=cb.rgb;
  vec4 m=ap_relevo(p,amb,mix(amb,ap_ceuBx(vec2(p.x,min(p.y,.56))).rgb,.10+.75*ap_luz.z));
  if(m.a<.995)c+=ap_estrelas(p,cb.a,cint);
  return mix(c,m.rgb,m.a);
}
vec3 ap_cena(vec2 uv){
  vec3 c;
  vec3 amb=ap_ambiente(uv.x);
  if(uv.y<YA){
    c=ap_mundo(uv,amb,1.);
    float terra=uv.y>YA-.4444?AP_TEX(ap_terra,vec2(uv.x,(uv.y-(YA-.44444))/.44444*.5)).b:0.;
    float tr=ap_ceuBx(uv).a;
    c+=vec3(.85,.95,1.)*ap_meteoro(uv)*(1.-terra)*tr;
    c+=vec3(.72,.80,1.)*ap_corisco(uv)*(1.-terra);
  }else{
    float s=uv.y-YA;
    float dist=1./(s+.0035);
    vec2 q=vec2((uv.x-.5)*1.7778*dist,dist);
    float per=smoothstep(.0,.05,s);
    vec2 v1=vec2(ap_t*.010,ap_t*.013)*ap_ar.w;
    vec3 n1=ap_n(q*vec2(.030,.075)+v1);
    vec3 n2=ap_n(q*vec2(.085,.21)+vec2(-v1.x*1.6,v1.y*1.9)+n1.xy*.06);
    vec3 n3=ap_n(q*vec2(.012,.020)-v1*.25);
    float calma=smoothstep(.38,.66,n3.r);                 // manchas lisas e manchas com vento
    vec2 n=(n1.rg-.5)*.9+(n2.gr-.5)*.7+(n2.bb-.5)*.22*per;
    float amp=mix(.085,.018,calma)*(.10+s*2.2);
    vec2 r=vec2(uv.x+n.x*amp*.35,YA-s*.93-.001+n.y*amp);
    r.y=min(r.y,YA-.0015);
    float bl=.0015+amp*.13;
    vec3 a=ap_mundo(r,amb,0.);
    a+=ap_mundo(r-vec2(0.,bl),amb,0.);
    a+=ap_mundo(vec2(r.x+bl*.2,min(r.y+bl,YA-.0015)),amb,0.);
    a/=3.;
    a+=vec3(.85,.95,1.)*ap_meteoro(r)*.35+vec3(.72,.80,1.)*ap_corisco(r)*.45;
    float cosv=s*.72/sqrt(1.+s*s*.52);
    float fr=.06+.94*pow(1.-clamp(cosv*1.55+n.y*.25*per,0.,1.),4.2);
    c=a*fr+(vec3(.0012,.0030,.0052)+amb*vec3(.016,.030,.034))*(1.-fr);
  }
  // névoa rente ao lago
  float yy=uv.y-YA;
  float fx=ap_n(vec2(uv.x*.42-ap_t*.0011*ap_ar.w,yy*1.3+ap_t*.0005)).r*.65+ap_n(vec2(uv.x*1.1+ap_t*.0016*ap_ar.w,yy*3.6)).g*.35;
  float al=yy<0.?.020+.085*fx:.012+.020*fx;
  float nv=exp(-abs(yy)/al)*smoothstep(.22,.72,fx)*ap_ar.y;
  vec3 cn=amb*.85+vec3(.007,.010,.016)+vec3(.040,.050,.070)*ap_luz.y+vec3(.20,.13,.14)*ap_luz.z+vec3(.20,.23,.32)*ap_raio.x*.22;
  c=mix(c,cn,clamp(nv,0.,.88));
  if(ap_ar.z>.001)c+=ap_flocos(uv)*ap_ar.z*(amb*2.2+vec3(.055,.065,.085)*(1.+ap_luz.y)+vec3(.28,.30,.40)*ap_raio.x+vec3(.25,.17,.15)*ap_luz.z);
  // revelação fotográfica
  vec2 vg=uv-.5;c*=1.-.42*dot(vg,vg)*1.3;
  c*=2.15;
  c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14);
  c=pow(clamp(c,0.,1.),vec3(1./2.2));
  float g=ap_h(uv*ap_px+fract(ap_t)*61.)+ap_h(uv*ap_px+17.+fract(ap_t)*37.)-1.;
  return c+g*(1.4/255.);
}
