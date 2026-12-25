/* Genbei the lamp keeper, as a signed distance field in metres. x right, y up, z to the viewer.
   POSE is compiled in: 0 greeting, 1 pointing, 2 smiling. */
window.GENBEI = `#version 300 es
precision highp float;
uniform vec2 uOrg; uniform float uPx; uniform int uMode;
out vec4 o;
#if POSE==2
#define TILT .105
#else
#define TILT .045
#endif
const vec3 LAMP=vec3(.455,1.475,.27);
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*vn(p)+.27*vn(p*2.1+7.)+.15*vn(p*4.3+3.)+.08*vn(p*8.7); }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float smax(float a,float b,float k){ return -smin(-a,-b,k); }
float ell(vec3 p,vec3 r){ float k0=length(p/r),k1=length(p/(r*r)); return k0*(k0-1.)/k1; }
float cap(vec3 p,vec3 a,vec3 b,float r1,float r2){ vec3 d=b-a; float h=clamp(dot(p-a,d)/dot(d,d),0.,1.); return length(p-a-d*h)-mix(r1,r2,h); }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
mat2 rot(float a){ float c=cos(a),s=sin(a); return mat2(c,-s,s,c); }
vec2 R; void add(float d,float m){ if(d<R.x) R=vec2(d,m); }
float ridge(float x){ x=1.-abs(2.*x-1.); return x*x; }
/* cloth folds: long ridges that wander along the drape */
float folds(float across,float along,float f){ float w=fbm(vec2(across*f*.5,along*3.))*1.6; return ridge(vn(vec2(across*f+w,along*1.4)))*.62+ridge(vn(vec2(across*f*2.1+w*1.7+4.,along*2.6)))*.30; }

vec3 toBody(vec3 p){ p.xz=rot(-.20)*p.xz; return p; }
vec3 toHead(vec3 p){ vec3 h=(p-vec3(0.,1.480,.125))/1.17; h.xz=rot(-.06)*h.xz; h.yz=rot(.10)*h.yz; h.xy=rot(TILT)*h.xy; return h; }

void head(vec3 p){
  vec3 h=toHead(p); float bb=length(h-vec3(0,-.09,.03))-.34; if(bb>.08){ add(bb,2.); return; }
  vec3 a=vec3(abs(h.x),h.yz);
  float d=ell(h-vec3(0,.030,-.012),vec3(.078,.106,.094)); d=smin(d,ell(h-vec3(0,-.040,.020),vec3(.060,.080,.068)),.045);
  d=smin(d,length(a-vec3(.043,-.0135,.0655))-.0265,.026);                                            // cheekbones
  d=smin(d,cap(a,vec3(.0,.041,.078),vec3(.046,.032,.062),.010,.010),.022);                       // brow
  d=smax(d,-(ell(a-vec3(.031,.013,.094),vec3(.019,.013,.020))),.018);                            // sockets
  d=smin(d,cap(h,vec3(0,.026,.080),vec3(0,-.020,.106),.0075,.0105),.014); d=smin(d,ell(h-vec3(0,-.0255,.106),vec3(.0150,.0125,.0135)),.010); d=smin(d,length(a-vec3(.0125,-.028,.096))-.0088,.008);
  d=smax(d,-cap(a,vec3(.017,-.028,.108),vec3(.037,-.058,.090),.0022,.0030),.010);               // smile fold
  d+=.0011*sin(h.y*330.+sin(h.x*50.)*1.5)*smoothstep(.040,.055,h.y)*smoothstep(.085,.06,h.y)*smoothstep(.06,.03,a.x);
  vec3 e=a-vec3(.0305,.0105,.0715); float ball=length(e)-.0140; float lid=length(e-vec3(0,0,.0002))-.0160; float arc=e.y-.0012+e.x*e.x*30.; 
#if POSE==2
  d=smin(d,lid,.0035); d=smin(d,length(a-vec3(.042,-.0085,.0690))-.0255,.018); add(d,1.);
#else
  lid=max(lid,-(abs(arc)-.0022)); d=smin(d,lid,.0035);
  d=max(d,-(length(e)-.0150+step(.0022,abs(arc))*9.));
  add(d,1.); add(ball,11.);
#endif
  // hood: a cloth shell with a rolled rim
  float n=folds(atan(h.x,h.z)*.35,h.y*1.6-h.z*2.2,11.);
  float out1=ell(h-vec3(0,.030,-.020),vec3(.106,.114,.124)); out1=smin(out1,cap(h,vec3(0,.08,-.09),vec3(.03,.03,-.16),.06,.045),.08); out1=smin(out1,cap(h,vec3(0,-.05,-.02),vec3(0,-.17,-.03),.098,.120),.07);
  float open=ell(h-vec3(0,-.022,.125),vec3(.087,.110,.122)); float cloth=out1-.012*n;
  float shell=max(max(cloth,-(out1+.014)),-open); add(shell*.8,2.);
  add((length(vec2(max(open,-.02),out1+.004))-.0115-.004*n)*.8,2.);
  add((length(vec2(open+.013,out1+.016))-.0080)*.8,5.);                                          // white under-cloth
  add(max(abs(out1+.020)-.004,-open),12.);
  // beard and moustache volumes; the hairs themselves are brushed on later
  vec3 b=h; b.z*=1.25; float bd=cap(b,vec3(0,-.078,.074),vec3(.004,-.190,.108),.050,.040); bd=smin(bd,cap(b,vec3(.004,-.19,.108),vec3(.012,-.335,.112),.038,.007),.05);
  bd=smin(bd,cap(a*vec3(1,1,1.25),vec3(.060,-.004,.046),vec3(.040,-.088,.070),.012,.026),.03);
  bd+=.0050*sin(atan(h.x,.09)*34.+sin(h.y*30.)*1.4)*smoothstep(-.05,-.12,h.y);
  bd=smax(bd,-ell(h-vec3(0,-.0665,.118),vec3(.013,.0042,.016)),.006); add(bd*.75,7.);
  float mu=cap(a,vec3(.003,-.0435,.106),vec3(.034,-.066,.092),.0085,.0090); mu=smin(mu,cap(a,vec3(.034,-.063,.092),vec3(.071,-.077,.062),.0085,.0030),.012); add(mu*.85,7.);
  float br=cap(a,vec3(.012,.0415,.090),vec3(.034,.0430,.084),.0045,.0062); br=smin(br,cap(a,vec3(.034,.043,.084),vec3(.060,.0200,.064),.0060,.0030),.008); add(br,7.);
}

void body(vec3 p){
  // torso under a loose padded coat
  vec3 q=p; q.z*=1.30; float w=q.x/(.17+.10*(1.25-p.y));
  float t=cap(q,vec3(0,1.17,-.02),vec3(0,.30,.02),.165,.255); t=smin(t,cap(q,vec3(-.135,1.225,-.02),vec3(.135,1.225,-.02),.082,.082),.10); t*=.77;
  float gap=.030+.105*clamp((1.30-p.y),0.,.42)+.030*smoothstep(.80,.40,p.y)+.006*sin(p.y*17.), xx=p.x+.012, front=step(0.,p.z);
  float fo=folds(p.x+.05*sin(p.y*5.),p.y,16.)*smoothstep(1.32,.80,p.y);
  float inner=t+.016-.006*folds(p.x*1.4+p.y*.2,p.y*.8,20.);
  float vl=xx+(p.y-1.05)*.36; // crossed kimono neck
  add(inner,p.y<.955&&p.y>.865?6.:abs(vl)<.016&&p.y>.955?14.:5.); if(p.y<.965&&p.y>.855) add(t+.006-.002*sin(p.y*260.),6.);
  float coat=t-.016-.034*fo; float edge=gap-abs(xx); coat=mix(coat,smax(coat,edge,.012),front); add(coat*.72,3.);
  float bnd=max(abs(abs(xx)-gap-.017)-.017,t-.0245-.010*fo); bnd=max(bnd,-(t+.01)); if(xx<0.) bnd=max(bnd,1.060-p.y); add(mix(9.,max(bnd,p.y-1.34),front)*.72,4.);
  // cowl of the hood lying on the shoulders
  vec3 c=p-vec3(0,1.29,.015); float an=atan(c.x,c.z+.02); float fl=folds(an*.42,p.y*.7+.3*an,13.); vec3 cq=c; cq.z*=1.18;
  float cw=cap(cq,vec3(0,.055,.0),vec3(0,-.040,.0),.112,.178); cw=smax(cw,-(c.y+.078+.020*sin(an*3.+.6)+.012*fl),.018); add((cw-.020*fl)*.72,2.);
}

/* a sleeve: arm inside, wide mouth, and the bag of cloth that hangs from the forearm */
float sleeve(vec3 p,vec3 s,vec3 e,vec3 w,float drop,float sd){
  float a=cap(p,s,e,.074,.074); a=smin(a,cap(p,e,w,.074,.066),.06);
  vec3 d=w-e; float L=length(d.xz),h=clamp(dot(p.xz-e.xz,d.xz)/dot(d.xz,d.xz),-.15,1.); vec2 c=e.xz+d.xz*h; float top=mix(e.y,w.y,clamp(h,0.,1.)); float th=.040+.020*smoothstep(0.,-drop,p.y-top);
  float bag=smax((length(p.xz-c)-th),max(p.y-top,mix(e.y,w.y,.5)-drop-.022*sin(clamp(h,0.,1.)*3.14)+.012*sin(h*11.)-p.y),.050); bag=smin(a,bag,.05);
  float al=dot(p.xz-e.xz,normalize(d.xz)); float hang=smoothstep(.02,-.14,p.y-top); float a1=al+(p.y-e.y)*.40+.012*sin(p.y*19.+sd); float s1=.5+.5*sin(a1*36.+2.1*sin(a1*17.+sd)+.9*sin(p.y*9.+a1*6.)),s2=.5+.5*sin(a1*83.+2.5*sin(a1*23.-p.y*7.)); return bag-mix(.007,.021,hang)*s1*s1*(.55+.45*sin(a1*11.+sd*2.))-mix(.002,.006,hang)*s2*s2;
}
void arms(vec3 p){
#if POSE==1
  // near arm crosses the coat, one finger showing the way
  vec3 e1=vec3(-.290,.985,.120),w1=vec3(-.070,1.012,.285); float l=sleeve(p,vec3(-.165,1.215,-.02),e1,w1,.250,1.); vec3 a1=normalize(w1-e1); float c1=dot(p-w1,a1); l=smax(l,c1-.006,.010);
  l=smax(l,-cap(p,w1-a1*.05,w1+a1*.05,.050,.054),.012); add(l*.66,3.); add(max(cap(p,e1,w1,.050,.050),c1+.030)*.9,12.); add(cap(p,mix(e1,w1,.6),w1+a1*.055,.029,.0225),1.);
  vec3 q=p-vec3(.012,1.024,.338); if(length(q)>.20) add(length(q)-.13,1.); else {
    float d=ell(q,vec3(.040,.0290,.0185)); d=smin(d,cap(q,vec3(-.055,-.006,-.022),vec3(-.018,-.002,-.004),.0215,.021),.018);
    float f=min(cap(q,vec3(.026,.0165,.004),vec3(.064,.0225,.010),.0100,.0092),cap(q,vec3(.064,.0225,.010),vec3(.106,.0265,.012),.0092,.0078));
    for(int i=0;i<3;i++){ float k=float(i),y=.0005-.0155*k; f=min(f,min(cap(q,vec3(.026,y,.005),vec3(.0530-.004*k,y-.003,.004),.0098,.0094),cap(q,vec3(.0530-.004*k,y-.003,.004),vec3(.045-.004*k,y-.004,-.018),.0094,.0085))); }
    d=smin(d,f,.006); d=smin(d,min(cap(q,vec3(-.012,.020,.008),vec3(.022,.0300,.014),.0112,.0104),cap(q,vec3(.022,.0300,.014),vec3(.047,.0350,.010),.0104,.0086)),.007); add(d,1.); }
#else
  // near arm: hand drawn inside the coat, the way old men keep warm
  float l=sleeve(p,vec3(-.165,1.215,-.02),vec3(-.262,.985,.045),vec3(-.085,.968,.205),.255,1.); add(l*.66,3.);
#endif
  // far arm lifts the lantern pole
  vec3 E=vec3(.268,1.000,.105),W=vec3(.262,1.085,.262); float r=sleeve(p,vec3(.165,1.215,-.02),E,W,.285,-1.); vec3 ax=normalize(W-E); float cut=dot(p-W,ax); r=smax(r,cut-.006,.010);
  float hole=cap(p,W-ax*.05,W+ax*.05,.052,.055); r=smax(r,-hole,.012); add(r*.66,3.); add(max(cap(p,E,W,.050,.050),cut+.030)*.9,12.);
  add(cap(p,mix(E,W,.5),W+ax*.050,.030,.0235),1.);
}
void hand(vec3 p){
  vec3 c=vec3(.276,1.158,.318); vec3 q=p-c; if(length(q)>.16){ add(length(q)-.10,1.); return; }
  q.xz=rot(.35)*q.xz; float d=ell(q-vec3(-.004,-.006,-.030),vec3(.030,.043,.019)); d=smin(d,cap(q,vec3(-.004,-.03,-.035),vec3(-.010,-.075,-.055),.024,.022),.02);
  float f=9.; for(int i=0;i<4;i++){ float k=float(i),y=.0285-.0185*k; vec3 a=vec3(.029,y+.002,-.022),b=vec3(.0245,y,.012),e=vec3(-.002,y-.002,.0215),g=vec3(-.0185,y-.003,.0085); float r=.0098-.0006*abs(k-1.);
    float s=min(cap(q,a,b,r+.0008,r),min(cap(q,b,e,r,r-.0004),cap(q,e,g,r-.0004,r-.0015))); f=min(f,s); }
  d=smin(d,f,.006); float th=cap(q,vec3(-.022,.012,-.022),vec3(-.0225,.030,.004),.0118,.0108); th=min(th,cap(q,vec3(-.0225,.030,.004),vec3(-.004,.040,.0195),.0105,.0088)); d=smin(d,th,.007); add(d,1.);
}
void lamp(vec3 p){                                                     // p is in the picture frame, not turned with the body
  vec3 q=p-LAMP; float y=q.y/.120; float r=.092*pow(max(1.-pow(abs(y),3.2)*.62,0.),.55); float d=max(length(q.xz)-r-.0028*abs(sin(q.y*150.)),abs(q.y)-.112); add(d*.7,9.);
  vec3 c=q; c.y=abs(c.y)-.116; add(max(abs(length(c.xz)-.046)-.008,abs(c.y)-.012),10.); add(cap(q,vec3(-.046,.125,0),vec3(0,.185,0),.0028,.0028),10.); add(cap(q,vec3(.046,.125,0),vec3(0,.185,0),.0028,.0028),10.); add(cap(q,vec3(0,.185,0),vec3(0,.262,0),.0022,.0022),10.);
  add(cap(q,vec3(0,-.13,0),vec3(.004,-.215,0),.0085,.0030)-.002*sin(q.x*900.),13.);
}
void pole(vec3 p){
  float n=.0022*fbm(vec2(p.y*22.,p.x*60.)); vec3 a=vec3(.276,.20,.355),b=vec3(.276,1.68,.300); float d=cap(p,a,b,.0140,.0110); vec3 c1=vec3(.283,1.765,.300),c2=vec3(.330,1.812,.290),c3=vec3(.392,1.790,.275),c4=vec3(.425,1.742,.262);
  d=smin(d,cap(p,b,c1,.0110,.0102),.01); d=smin(d,cap(p,c1,c2,.0102,.0094),.012); d=smin(d,cap(p,c2,c3,.0094,.0084),.012); d=smin(d,cap(p,c3,c4,.0084,.0066),.012); add(d-n,8.);
}
vec2 map(vec3 p){ R=vec2(9.,0.); vec3 b=toBody(p); head(b); R.x*=1.17; body(b); arms(b); hand(b); pole(b); lamp(p); return R; }
vec3 nrm(vec3 p,float e){ vec2 k=vec2(1,-1); return normalize(k.xyy*map(p+k.xyy*e).x+k.yyx*map(p+k.yyx*e).x+k.yxy*map(p+k.yxy*e).x+k.xxx*map(p+k.xxx*e).x); }
float shade(vec3 p,vec3 d,float far,float k){ float s=1.,t=.012; for(int i=0;i<46;i++){ vec2 m=map(p+d*t); if(m.y>8.5&&m.y<10.5) m.x=max(m.x,.02); s=min(s,k*m.x/t); t+=clamp(m.x,.006,.05); if(s<.01||t>far) break; } return clamp(s,0.,1.); }
void main(){
  vec2 u=uOrg+gl_FragCoord.xy*uPx; vec3 ro=vec3(u,1.); float t=0.; vec2 m; bool hit=false;
  for(int i=0;i<230;i++){ m=map(ro-vec3(0,0,t)); if(m.x<.0006){ hit=true; break; } t+=m.x*.80; if(t>2.) break; }
  if(!hit){ o=vec4(0); return; }
  vec3 p=ro-vec3(0,0,t); float id=m.y; vec3 n=nrm(p,id==1.||id==11.?.0008:.0016);
  if(uMode==1){ float z=clamp(t/2.,0.,1.)*255.; o=vec4(n.xy*.5+.5,floor(z)/255.,fract(z)); return; }
  float ao=0.,s=1.; for(int i=1;i<6;i++){ float h=.014*float(i)*float(i)*.55+.006; ao+=(h-map(p+n*h).x)*s; s*=.72; } ao=clamp(1.-ao*6.5,0.,1.);
  vec3 key=normalize(vec3(-.55,.62,.62)); float df=clamp(dot(n,key)*.72+.28,0.,1.); float sh=shade(p+n*.004,key,.7,9.); float sky=.5+.5*n.y;
  vec3 L=LAMP+vec3(0,0,.03)-p; float ld=length(L); L/=ld; float lw=clamp(dot(n,L)*.76+.24,0.,1.)*shade(p+n*.004,L,ld-.10,12.)/(1.+ld*ld*3.6);
  float cool=(df*mix(.30,1.,sh)*.66+sky*.26)*mix(.35,1.,ao); if(id==9.){ cool=1.; lw=1.; }
  o=vec4(cool,clamp(lw*1.25,0.,1.),id/16.,ao);
}`;
