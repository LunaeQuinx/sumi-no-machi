/* 3D models of every building, as signed distance fields. KIND and LVL are compiled in, one program per sprite.
   Units: 1 = one tile. Origin = centre of the footprint on the ground. +y faces the viewer's left (sunlit), +x the right (shade). */
window.INK_MODELS = `#version 300 es
precision highp float;
uniform vec2 uOrg; uniform float uPx; uniform int uMode; uniform float uSeed;
out vec4 o;
float h1(vec2 p){ p=fract(p*vec2(123.34,456.21)+uSeed*.137); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ return .5*vn(p)+.27*vn(p*2.1+7.)+.15*vn(p*4.3+3.)+.08*vn(p*8.7); }
float box(vec3 p,vec3 b){ vec3 q=abs(p)-b; return length(max(q,0.))+min(max(q.x,max(q.y,q.z)),0.); }
float cyl(vec3 p,float r,float h){ vec2 d=vec2(length(p.xy)-r,abs(p.z)-h); return min(max(d.x,d.y),0.)+length(max(d,0.)); }
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 d=b-a; return length(p-a-d*clamp(dot(p-a,d)/dot(d,d),0.,1.))-r; }
float rep(float x,float s){ return x-s*floor(x/s+.5); }
float repn(float x,float s,float n){ return x-s*clamp(floor(x/s+.5),-n,n); }
vec2 R; void add(float d,float m){ if(d<R.x) R=vec2(d,m); }

/* ---- roofs. style 0 kawara tile, 1 thatch, 2 weighted boards, 3 cypress bark ---- */
float skin(float a,float s,int st){
  if(st==0){ vec2 q=vec2(a/.084,s/.105),id=floor(q); float r=h1(id); return .013*cos((fract(q.x)-.5)*6.2832)+.015*fract(q.y+(r-.5)*.10)+(r-.5)*.007; }
  if(st==1) return .030*fbm(vec2(a*26.,s*3.))+.016*fbm(vec2(a*7.,s*5.));
  if(st==2){ vec2 q=vec2(a/.10,s/.17),id=floor(q); return .014*fract(q.y)+.008*h1(id)-.010*smoothstep(.42,.5,abs(fract(q.x+.5*mod(id.y,2.))-.5)); }
  return .010*fract(s/.05)+.012*fbm(vec2(a*40.,s*6.));
}
float skinMat(int st){ return st==0?1.:st==1?17.:st==2?4.:9.; }
void ridge(vec3 q,float L,int st){
  if(abs(q.z)>.45||abs(q.y)>.45){ return; }
  if(st==0){ float g=box(q,vec3(L+.012,.036,.050))-.008; g+=.006*smoothstep(.3,.9,abs(sin(q.z*95.))); add(g*.8,1.);
    add((length(q.yz-vec2(0,.062))-.030-.004*cos(q.x*60.))*.9+step(L+.02,abs(q.x))*.1,1.);
    vec3 e=q; e.x=abs(e.x)-L-.02; add(box(e-vec3(0,0,.028),vec3(.022,.058,.078))-.012,1.); }
  else if(st==1){ add((length((q+vec3(0,0,.03))*vec3(0.,1.,1.))-.070+.02*fbm(q.xz*20.))*.7+step(L,abs(q.x))*.1,17.);
    for(float i=-1.;i<2.;i+=2.) add(cap(q,vec3(-L-.02,i*.055,.012),vec3(L+.02,i*.055,.012),.010),4.);
    vec3 k=q; k.x=repn(q.x,.15,floor(L/.15)); add(min(cap(k,vec3(0,-.09,-.03),vec3(0,.055,.095),.011),cap(k,vec3(0,.09,-.03),vec3(0,-.055,.095),.011)),3.); }
  else { add(box(q,vec3(L+.02,.045,.022))-.006,st==2?3.:3.); add(box(q-vec3(0,0,.035),vec3(L+.03,.020,.018)),3.); }
}
void gable(vec3 p,float L,float D,float ez,float rz,int st){
  float th=st==1?.105:st==3?.075:.05, bb=box(p-vec3(0,0,(ez+rz)*.5),vec3(L+.06,D+.05,(rz-ez)*.5+.22)); if(bb>.25){ add(bb+.05,1.); return; }
  float y=abs(p.y),t=clamp(y/D,0.,1.),ax=abs(p.x)/L,sagx=st==0?.022*(1.-ax*ax):0.;
  float zs=mix(ez,rz,pow(1.-t,st==1?.92:1.2))+(st==0?.035*pow(ax,6.):0.)-sagx;
  float d=(p.z-zs-skin(p.x,y*1.22,st))*.70; d=max(d,-(p.z-zs+th)*.7); d=max(d,max(abs(p.x)-L,y-D)+(st==1?.025*fbm(p.xz*18.):0.)); add(d,skinMat(st));
  float rf=max(max(abs(rep(p.x,.10))-.016,abs(p.z-zs+th+.030)-.022)*.75,max(max(abs(p.x)-L+.05,y-D+.035),-(p.z-zs+.25))); add(rf,3.);
  if(st!=1) add(max(max(abs(abs(p.x)-L+.025)-.014,abs(p.z-zs+th+.040)-.040)*.75,y-D+.02),3.);
  if(st==2){ vec2 c=vec2(repn(p.x,.24,floor((L-.1)/.24)),y-D*.42); vec2 c2=vec2(repn(p.x+.12,.24,floor((L-.1)/.24)),y-D*.82); float z=p.z-zs-.03;
    add((length(vec3(c,z*1.5))-.036)*.6,5.); add((length(vec3(c2,z*1.5))-.034)*.6,5.); }
  ridge(p-vec3(0,0,rz+(st==0?.052:.03)-sagx+(st==0?.035*pow(ax,6.):0.)),L,st);
}
/* four-sided roof over a rectangle; Lx >= Ly */
void hip(vec3 p,float Lx,float Ly,float ez,float rise,float lift,int st){
  float bb=box(p-vec3(0,0,ez+rise*.5),vec3(Lx+.04,Ly+.04,rise*.5+.2)); if(bb>.25){ add(bb+.05,1.); return; }
  float th=st==1?.105:st==3?.07:.045,k=Lx-Ly; vec2 a=abs(p.xy); float ex=max(a.x-k,0.),m=max(ex,a.y),mn=ex>a.y?a.y:a.x,t=clamp(m/Ly,0.,1.);
  float cr=pow(clamp(min(ex,a.y)/Ly,0.,1.),4.)*lift*smoothstep(.4,1.,t),zs=ez+rise*pow(1.-t,st==1?.90:1.35)+cr;
  float tx=skin(mn,m*1.12,st),hp=st==1?0.:.042*smoothstep(.055,.02,abs(ex-a.y))*step(.02,ex);
  float d=(p.z-zs-max(tx,hp))*.66; d=max(d,-(p.z-zs+th)*.7); d=max(d,m-Ly+(st==1?.03*fbm(vec2(mn,p.z)*16.):0.)); add(d,skinMat(st));
  float rr=max(max(abs(rep(mn,.085))-.014,abs(p.z-zs+th+.026)-.020)*.72,max(m-Ly+.035,-(p.z-zs+.24))); add(rr,3.);
  if(k>.04) ridge(p-vec3(0,0,ez+rise+(st==0?.045:.02)),k,st);
}
void irimoya(vec3 p,float Lx,float Ly,float ez,float rise,float lift,int st){
  hip(p,Lx,Ly,ez,rise*.62,lift,st); float gz=ez+rise*.34;
  add(box(p-vec3(0,0,gz+rise*.16),vec3(Lx-Ly*.62,Ly*.22,rise*.20)),2.);
  gable(p,Lx-Ly*.50,Ly*.56,gz,ez+rise*1.12,st);
}
/* a lean-to roof whose high edge is at y0 */
void pent(vec3 p,float L,float y0,float y1,float z0,float z1,int st){
  float bb=box(p-vec3(0,(y0+y1)*.5,(z0+z1)*.5),vec3(L,(y1-y0)*.5,(z0-z1)*.5+.1)); if(bb>.2){ add(bb+.05,1.); return; }
  float t=clamp((p.y-y0)/(y1-y0),0.,1.),z=mix(z0,z1,pow(t,.85)); float d=(p.z-z-skin(p.x,(p.y-y0)*1.15,st))*.72; d=max(d,-(p.z-z+.04)*.8); d=max(d,max(abs(p.x)-L,max(p.y-y1,y0-p.y))); add(d,skinMat(st));
  add(max(max(abs(rep(p.x,.10))-.015,abs(p.z-z+.066)-.018)*.85,max(abs(p.x)-L+.04,max(p.y-y1+.025,y0-p.y))),3.);
}

/* ---- walls and openings ---- */
void walls(vec3 p,vec3 c,vec3 h,float m,float s){
  vec3 q=p-c; float bb=box(q,h); if(bb>.2){ add(bb+.04,m); return; } add(bb,m);
  vec3 a=abs(q); add(box(vec3(a.xy-h.xy,q.z),vec3(.024,.024,h.z)),3.);
  float nx=floor((h.x-.04)/s),ny=floor((h.y-.04)/s);
  add(box(vec3(repn(q.x,s,nx),a.y-h.y,q.z),vec3(.015,.014,h.z)),3.); add(box(vec3(a.x-h.x,repn(q.y,s,ny),q.z),vec3(.014,.015,h.z)),3.);
  float zz=min(abs(q.z-h.z+.02),min(abs(q.z+h.z-.02),abs(q.z+h.z*.15)))-.013; vec2 r=a.xy-h.xy; add(max(zz,max(max(r.x,r.y)-.014,-max(r.x,r.y)-.02)),3.);
}
void shoji(vec3 p,float cx,float y,float cz,float hw,float hh){
  vec3 q=p-vec3(cx,y,cz); float bb=box(q,vec3(hw+.02,.03,hh+.02)); if(bb>.12){ add(bb+.02,8.); return; }
  add(box(q,vec3(hw,.012,hh)),8.); add(max(min(abs(rep(q.x,.075)),abs(rep(q.z,.085)))-.0055,box(q-vec3(0,.010,0),vec3(hw,.010,hh))),3.);
  add(max(box(q-vec3(0,.008,0),vec3(hw+.018,.020,hh+.018)),-box(q,vec3(hw-.004,.1,hh-.004))),3.);
}
void lattice(vec3 p,float cx,float y,float cz,float hw,float hh,float s){
  vec3 q=p-vec3(cx,y,cz); float bb=box(q,vec3(hw+.02,.035,hh+.02)); if(bb>.12){ add(bb+.02,4.); return; }
  add(box(q,vec3(hw,.008,hh)),12.); add(max(box(vec3(rep(q.x,s),q.y-.014,q.z),vec3(s*.22,.012,hh)),abs(q.x)-hw),4.);
  add(max(box(q-vec3(0,.012,0),vec3(hw+.018,.018,hh+.018)),-box(q,vec3(hw-.006,.1,hh-.006))),3.); add(box(q-vec3(0,.022,hh*.36),vec3(hw,.008,.009)),4.);
}
void door(vec3 p,float cx,float y,float z0,float hw,float h){ vec3 q=p-vec3(cx,y,z0+h*.5); add(box(q,vec3(hw,.012,h*.5)),12.); vec3 a=q; a.x=abs(a.x)-hw; add(box(a,vec3(.018,.028,h*.5)),3.); add(box(q-vec3(0,0,h*.5),vec3(hw+.03,.030,.018)),3.); }
void noren(vec3 p,float cx,float y,float zt,float hw,float hh,float m){
  vec3 q=p-vec3(cx,y,zt-hh); float bb=box(q,vec3(hw+.02,.03,hh+.02)); if(bb>.12){ add(bb+.02,m); return; }
  float g=smoothstep(.012,.004,abs(rep(q.x+hw/3.,hw*2./3.)))*step(q.z,hh*.45); add(max(box(q-vec3(0,.012*sin(q.x*44.+q.z*6.),0),vec3(hw,.006,hh)),g*.02)*.7,m); add(box(q-vec3(0,0,hh),vec3(hw+.025,.010,.010)),4.);
}
/* ---- small things ---- */
void chochin(vec3 p,vec3 c,float r,float m){ vec3 q=p-c; add((length(q*vec3(1.,1.,.68))-r+.003*sin(q.z*190.))*.75,m); add(cyl(q-vec3(0,0,r*1.42),r*.6,.008),3.); add(cyl(q+vec3(0,0,r*1.42),r*.6,.008),3.); }
void barrel(vec3 p,vec3 c,float r){ vec3 q=p-c-vec3(0,0,r*1.4); float rr=r+.012*(1.-pow(q.z/(r*1.4),2.)); add((cyl(q,rr,r*1.4)-.004)*.8,4.); add(cyl(vec3(q.xy,abs(q.z)-r*.7),rr+.005,.007)*.8,3.); }
void bench(vec3 p,vec3 c,float hw,float m){ vec3 q=p-c; add(box(q-vec3(0,0,.115),vec3(hw,.065,.012)),m); q.x=abs(q.x)-hw+.05; add(box(q-vec3(0,0,.055),vec3(.013,.05,.05)),3.); }
void rock(vec3 p,vec3 c,vec3 r){ vec3 q=(p-c)/r; add((length(q)-1.+.42*(fbm(p.xy*9.+p.z*7.+c.xy*5.)-.5))*min(r.x,min(r.y,r.z))*.6,5.); }
void bush(vec3 p,vec3 c,float r){ vec3 q=p-c; if(length(q)>r+.25){ add(length(q)-r-.08,16.); return; } add((length(q*vec3(1.,1.,1.25))-r-.05*(vn(q.xz*34.+q.y*26.)-.5)-.04*(vn(q.xy*15.+q.z*9.)-.5))*.55,16.); }
void plate(vec3 p,vec2 h,float m){ add(box(p-vec3(0,0,.005),vec3(h,.012))-.012+.03*(fbm(p.xy*7.)-.5)*smoothstep(.12,.0,min(h.x-abs(p.x),h.y-abs(p.y))),m); }
void parasol(vec3 p,vec3 c,float r,float zt){ vec3 q=p-c; add(cyl(q-vec3(0,0,zt*.5),.010,zt*.5),3.); float l=length(q.xy),z=zt-.30*l-.55*l*l; add(max((abs(q.z-z)-.006)*.7,l-r)+.004*step(.96,cos(atan(q.y,q.x)*16.)),13.); }
void steps(vec3 p,float cx,float y,float hw,float z,float n){ for(float i=0.;i<n;i++){ float d=.045*(n-i),q=z*(i+1.)/n*.5; add(box(p-vec3(cx,y+d-.02,q),vec3(hw,d,q)),5.); } }
void toro(vec3 p){
  float n=.010*(fbm(p.xy*14.+p.z*9.)-.5); add(box(p-vec3(0,0,.03),vec3(.19,.19,.03))-.01+n,5.); add(cyl(p-vec3(0,0,.09),.12,.03)-.012+n,5.);
  float r=.062+.020*pow(abs(p.z-.36)/.27,3.)+.008*exp(-pow((p.z-.36)*30.,2.)); add((cyl(p-vec3(0,0,.36),r,.27)+n)*.8,5.); add(cyl(p-vec3(0,0,.66),.15-.25*(.69-p.z),.035)*.75-.006+n,5.);
  float fb=box(p-vec3(0,0,.79),vec3(.095))-.006; vec2 f=abs(p.xy); if(f.y>f.x)f=f.yx; fb=max(fb,-box(vec3(f.x-.1,f.y,p.z-.79),vec3(.03,.05,.055))); add(fb+n,5.); add(box(p-vec3(0,0,.79),vec3(.075,.075,.07)),8.);
  float t=clamp(f.x/.23,0.,1.),zs=.90+.13*pow(1.-t,1.5)+.05*pow(f.y/.23,3.)*t; add(max((p.z-zs)*.75,max(-(p.z-zs+.045)*.8,f.x-.23))+n,5.); add((length((p-vec3(0,0,1.07))*vec3(1,1,.8))-.045)*.8+n,5.);
}
void toroAt(vec3 p,vec3 c,float s){ vec3 q=(p-c)/s; if(box(q-vec3(0,0,.55),vec3(.24,.24,.58))>.3){ add(box(p-c-vec3(0,0,.55*s),vec3(.24,.24,.58)*s)+.02,5.); return; } vec2 k=R; R=vec2(9.,0.); toro(q); R.x*=s; if(k.x<R.x) R=k; }
void flag(vec3 p,vec3 c,float h,float m){ vec3 q=p-c; add(cyl(q-vec3(0,0,h*.5),.009,h*.5),3.); add(box(q-vec3(.065,.012*sin(q.z*11.),h*.62),vec3(.055,.005,h*.30))*.8,m); }

#if KIND==0
void model(vec3 p){                                                  // hut: a thatched farmhouse
  plate(p,vec2(.44,.44),21.); float e=LVL>2?.20:0.;
  walls(p,vec3(0,0,.19+e*.5),vec3(.33,.29,.17+e*.5),LVL>1?2.:4.,.22); door(p,-.10,.295,.03,.075,.25); lattice(p,.15,.297,.21,.10,.075,.045); shoji(p.yxz,.02,.337,.22,.10,.065);
  if(LVL>2){ pent(p,.41,.27,.43,.40,.33,2); shoji(p,.0,.297,.47,.22,.055); }
  hip(p,.47,.41,.39+e,.46,.0,1);
  if(LVL>1){ add(box(p-vec3(0,0,.80+e),vec3(.12,.055,.06)),4.); gable(p,.20,.13,.83+e,.92+e,1); }
  barrel(p,vec3(.36,.36,.02),.042); if(LVL>1){ for(float i=0.;i<3.;i++) add(cap(p,vec3(.40,-.25,.05+.05*i),vec3(.40,.12-.02*i,.05+.05*i),.026),4.); } if(LVL>2) chochin(p,vec3(-.24,.38,.27),.036,13.);
}
#elif KIND==1
void model(vec3 p){                                                  // machiya: town house, uSeed picks one of two fronts
  float v=uSeed>1.5?1.:0., up=LVL==1?-.20:LVL==2?.0:.34; if(v>.5) up-=.06;
  add(box(p-vec3(0,.02,.03),vec3(.88,.84,.03))-.008,5.); add(box(p-vec3(0,0,.42),vec3(.80,.66,.38)),12.); add(box(p-vec3(0,-.03,.95+up*.5),vec3(.80,.58,.27+up*.5)),2.);
  add(box(p-vec3(.795,-.02,.36),vec3(.012,.655,.31)),4.); for(int i=0;i<3;i++) add(box(p-vec3(.812,-.02,.14+.22*float(i)),vec3(.008,.66,.012)),3.);
  vec3 q=p; q.x=abs(q.x); add(box(q-vec3(.80,.66,.40),vec3(.03,.03,.38)),3.); add(box(q-vec3(.80,.55,1.0+up*.5),vec3(.026,.026,.30+up*.5)),3.);
  add(box(p-vec3(.80,-.03,1.17+up),vec3(.02,.58,.022)),3.); add(box(p-vec3(.80,-.03,.80),vec3(.02,.60,.024)),3.); add(box(p-vec3(.802,-.03,1.05+up),vec3(.017,.022,.40)),3.); add(box(p-vec3(0,.56,.80),vec3(.80,.02,.03)),3.);
  float dx=v>.5?-.42:.22;
  if(v<.5){ lattice(p,-.39,.665,.37,.36,.25,.052); lattice(p,.615,.665,.37,.135,.25,.062); } else { lattice(p,.315,.665,.37,.435,.25,.047); lattice(p,-.705,.665,.37,.045,.25,.045); }
  door(p,dx,.665,.06,.215,.64); noren(p,dx,.735,.66,.20,.115,v>.5?13.:7.);
  if(LVL==2){ float hw=v>.5?.52:.26,cx=v>.5?0.:-.38; lattice(p,cx,.552,1.00+up*.6,hw,.075,.075); if(v<.5) lattice(p,.38,.552,1.00,hw,.075,.075); }
  if(LVL==3){ shoji(p,-.36,.552,1.18,.30,.13); shoji(p,.36,.552,1.18,.30,.13); add(box(p-vec3(0,.66,.965),vec3(.82,.10,.014)),3.); add(box(p-vec3(0,.75,1.10),vec3(.82,.010,.012)),3.); add(max(box(vec3(rep(p.x,.075),p.y-.75,p.z-1.03),vec3(.007,.007,.07)),abs(p.x)-.82),3.); shoji(p.yxz,-.03,.805,1.22,.26,.12); }
  pent(p,.90,.55,.90,.885,.765,0); add(box(p-vec3(0,.575,.905),vec3(.90,.026,.022))-.006,1.); gable(p-vec3(0,-.03,0),.93,.80,1.21+up,1.71+up,0);
  barrel(p,vec3(.60,.86,.05),.060); if(v<.5) bench(p,vec3(-.42,.85,.05),.22,4.); else { add((cyl(p-vec3(-.12,.87,.12),.05,.055)-.006)*.8,5.); bush(p,vec3(-.12,.87,.25),.085); }
  chochin(p,vec3(dx+.32,.80,.545),.052,8.); if(LVL==3) chochin(p,vec3(dx-.32,.80,.545),.052,8.);
}
#elif KIND==2
void model(vec3 p){                                                  // row house: many doors under one long roof
  plate(p,vec2(.94,.94),21.); float e=LVL==1?0.:LVL==2?.10:.44; vec3 c=p+vec3(0,.16,0);
  walls(c,vec3(0,0,.30+e*.5),vec3(.84,.50,.28+e*.5),LVL>2?2.:4.,.28);
  for(float i=-1.;i<2.;i++){ door(c,i*.55-.10,.505,.03,.085,.36); lattice(c,i*.55+.13,.507,.27,.10,.09,.042); noren(c,i*.55-.10,.545,.40,.08,.045,i<0.?7.:i<1.?14.:15.); }
  shoji(c.yxz,.0,.845,.34,.20,.09); if(LVL>2){ pent(c,.88,.48,.70,.60,.50,2); shoji(c,-.42,.507,.80,.26,.09); shoji(c,.42,.507,.80,.26,.09); }
  gable(c,.92,.70,.60+e,.98+e,LVL>2?0:2); if(LVL>1) for(float i=-1.;i<2.;i+=2.){ add(box(c-vec3(i*.4,0,1.0+e),vec3(.09,.05,.08)),4.); gable(c-vec3(i*.4,0,0),.14,.13,1.07+e,1.16+e,2); }
  // washing on the line
  vec3 w=p-vec3(-.25,.80,0); vec3 a=w; a.x=abs(a.x)-.52; add(cyl(a-vec3(0,0,.22),.013,.22),3.); add(cap(w,vec3(-.56,0,.42),vec3(.56,0,.42),.009),4.);
  float id=floor(w.x/.17+.5); vec3 k=vec3(repn(w.x,.17,2.),w.y-.008*sin(w.z*20.+id),w.z-.33+.02*mod(id,2.)); add(box(k,vec3(.062,.005,.088))*.8,mod(id,3.)==0.?2.:mod(id,3.)==1.?7.:2.);
  barrel(p,vec3(.56,.78,.02),.052); barrel(p,vec3(.70,.70,.02),.045);
}
#elif KIND==3
void model(vec3 p){                                                  // manor: a walled house with its own gate
  plate(p,vec2(1.44,1.44),23.); vec2 a=abs(p.xy); float gp=.30; float rw=max(a.x,a.y);
  float w=max(abs(rw-1.36)-.045,p.z-.42); w=max(w,-(max(abs(p.x)-gp,.9-p.y))); add(w,2.); float s=max(abs(rw-1.36)-.052,p.z-.13); s=max(s,-max(abs(p.x)-gp,.9-p.y)); add(s,4.);
  float zc=.50-abs(rw-1.36)*.62,al=a.x>a.y?p.y:p.x,cp=max((p.z-zc-.012*cos(al*75.))*.72,max(-(p.z-zc+.05)*.8,abs(rw-1.36)-.125)); cp=max(cp,-max(abs(p.x)-gp,.9-p.y)); add(cp,1.); add((length(vec2(rw-1.36,p.z-.52))-.026)*.9+step(0.,-max(abs(p.x)-gp,.9-p.y))*.1,1.);
  vec3 g=p-vec3(0,1.34,0); vec3 ga=g; ga.x=abs(ga.x)-.29; add(box(ga-vec3(0,0,.31),vec3(.034,.045,.31)),3.); add(box(g-vec3(0,0,.52),vec3(.36,.035,.03)),3.); add(box(ga+vec3(.13,.05,-.25),vec3(.13,.012,.23)),4.); gable(g,.44,.24,.64,.82,0); noren(p,0.,1.40,.55,.22,.05,7.);
  vec3 h=p-vec3(-.10,-.26,0); float up=LVL>2?.50:0.; add(box(h-vec3(0,0,.07),vec3(.98,.76,.05)),3.); add(box(h-vec3(0,0,.03),vec3(.90,.68,.03)),5.);
  walls(h,vec3(0,0,.36),vec3(.82,.60,.26),2.,.41); shoji(h,-.43,.605,.32,.33,.17); shoji(h,.43,.605,.32,.33,.17); shoji(h.yxz,0.,.825,.32,.40,.17); door(h,0.,.61,.11,.08,.40);
  if(LVL>2){ hip(h,1.12,.90,.64,.34,.10,0); walls(h,vec3(0,0,1.05),vec3(.56,.38,.16),2.,.28); shoji(h,0.,.385,1.05,.40,.085); shoji(h.yxz,0.,.565,1.05,.25,.085); irimoya(h,.84,.64,1.22,.50,.09,0); }
  else irimoya(h,1.12,.90,.64,.62,.11,0);
  if(LVL>1){ vec3 k=p-vec3(.92,.62,0); walls(k,vec3(0,0,.26),vec3(.26,.26,.22),2.,.26); shoji(k,0.,.265,.27,.16,.11); shoji(k.yxz,0.,.265,.27,.16,.11); hip(k,.40,.40,.49,.30,.07,0); toroAt(p,vec3(-.95,.92,.02),.52); }
  rock(p,vec3(-.62,1.02,.05),vec3(.13,.09,.11)); rock(p,vec3(-.44,1.10,.03),vec3(.07,.06,.06)); bush(p,vec3(.45,1.02,.08),.12); for(float i=0.;i<4.;i++) add(cyl(p-vec3(.03*sin(i*9.),1.12-.17*i,.02),.075,.014)-.006,5.);
}
#elif KIND==4
void model(vec3 p){                                                  // paddy
  vec2 a=abs(p.xy); float edge=.03*(fbm(p.xy*6.)-.5); add(max(max(a.x,a.y)-.94+edge,p.z-.012),18.);
  float bk=min(abs(max(a.x,a.y)-.91),min(abs(p.x+.04*sin(p.y*3.)),abs(p.y+.04*sin(p.x*3.+1.)))); add(max((length(vec2(bk,p.z))-.055-.03*(fbm(p.xy*13.)-.5))*.7,max(a.x,a.y)-.955),21.);
  float h=LVL==1?.12:LVL==2?.20:.26; if(p.z<h+.12){ vec2 g=LVL==1?vec2(.150,.128):vec2(.125,.108),id=floor(p.xy/g+.5); vec2 q=p.xy-g*id; float r=h1(id); q+=(vec2(r,h1(id+9.))-.5)*.030; float in1=step(.10,min(abs(g.x*id.x+.04*sin(g.y*id.y*3.)),abs(g.y*id.y+.04*sin(g.x*id.x*3.+1.))))*step(max(abs(g.x*id.x),abs(g.y*id.y)),.83);
    bool cut=LVL==3&&p.x>0.&&p.y>0.; if(in1>.5&&!cut){ float l=length(q),an=atan(q.y,q.x)+r*6.; float bend=LVL==3?.055:.035; float rr=.012+bend*pow(clamp(p.z/h,0.,1.),1.6)*(.65+.5*abs(sin(an*2.5))); add(max((abs(l-rr)-.007+.008*step(.2,sin(an*5.)))*.55,p.z-h*(.8+.3*r)),LVL==3?24.:22.); } else add(max(.045,max(max(a.x,a.y)-.90,p.z-h)),18.); }
  if(LVL==2){ vec3 q=p-vec3(-.45,.42,0); add(cyl(q-vec3(0,0,.26),.012,.26),3.); add(cap(q,vec3(-.17,0,.40),vec3(.17,0,.40),.011),3.); add(box(q-vec3(0,0,.35),vec3(.075,.025,.10))-.02,7.); add(box(q-vec3(0,0,.40),vec3(.15,.018,.030))-.01,7.); add(length(q-vec3(0,0,.54))-.042,2.); add(max((q.z-.63+.55*length(q.xy))*.8,-(q.z-.555)),17.); }
  if(LVL==3){ vec3 q=p-vec3(.45,.45,0); vec3 b=q; b.x=abs(b.x)-.32; add(min(cap(b,vec3(0,-.08,0),vec3(0,.02,.42),.011),cap(b,vec3(0,.08,0),vec3(0,-.02,.42),.011)),3.); add(cap(q,vec3(-.38,0,.37),vec3(.38,0,.37),.012),4.); vec3 k=vec3(repn(q.x,.075,4.),abs(q.y),q.z-.27); add((box(k-vec3(0,.035+.1*(.1-k.z)*.6,0),vec3(.024,.022,.105))-.010+.012*vn(q.xz*60.))*.6,24.); }
}
#elif KIND==5
void logs(vec3 p,vec3 c,float L,float r,float n){ vec3 q=p-c; if(box(q-vec3(0,0,r*n*.9),vec3(L,r*(n+1.),r*(n+1.)))>.25){ add(box(q-vec3(0,0,r*n*.9),vec3(L,r*(n+1.),r*(n+1.)))+.05,4.); return; }
  for(float k=0.;k<n;k++){ float m=n-k,y=q.y-r*(k-0.)+0.; float yo=repn(q.y-r*(m>0.?mod(m+1.,2.):0.),2.*r,floor((m-1.)*.5+.01)+0.); float z=q.z-r-k*r*1.74; float idr=h1(vec2(floor((q.y)/(2.*r)+.5*k),k)); float d=max(length(vec2(yo,z))-r*(.90+.12*idr)-.006*fbm(vec2(q.x*4.,atan(z,yo)*4.)),abs(q.x+.05*(idr-.5))-L); add(d*.8,abs(q.x+.05*(idr-.5))>L-.012?14.:4.); } }
void model(vec3 p){                                                  // timber yard
  plate(p,vec2(.94,.94),21.);
  logs(p,vec3(-.22,.36,.02),.58,.085,4.); if(LVL==1) logs(p,vec3(-.10,-.45,.02),.62,.095,4.);
  if(LVL>1){ vec3 c=p-vec3(0.,-.45,0); float w=LVL>2?.84:.70; walls(c,vec3(0,0,.38),vec3(w-.06,.34,.36),4.,.30); add(box(c-vec3(.12,.345,.30),vec3(.42,.02,.27)),12.); for(float i=0.;i<4.;i++) add(box(c-vec3(-.18+.16*i,.32,.30),vec3(.022,.02,.24)),14.); gable(c,w+.05,.50,.76,1.12,2); shoji(c.yxz,0.,w-.05,.42,.12,.08); }
  vec3 s=p-vec3(.62,.38,0); vec3 a=s; a.x=abs(a.x)-.13; add(min(cap(a,vec3(0,-.09,0),vec3(0,.05,.22),.012),cap(a,vec3(0,.09,0),vec3(0,-.05,.22),.012)),3.); add(cap(s,vec3(-.27,0,.235),vec3(.27,0,.235),.050),4.);
  if(LVL>2){ for(float i=0.;i<6.;i++) add(box(p-vec3(.55,.80,.035+.032*i),vec3(.28,.09-.004*i,.010)),14.); flag(p,vec3(.80,.0,0.),.85,13.); } for(float i=0.;i<5.;i++) rock(p,vec3(.25+.13*i,.62+.05*sin(i*5.),.0),vec3(.03,.03,.02));
}
#elif KIND==6
void model(vec3 p){                                                  // tea terraces
  float tz=LVL>2?.16*(1.-step(-.28,p.y))+.0:0.; plate(p,vec2(.94,.94),21.); if(LVL>2){ add(box(p-vec3(0,-.62,.08),vec3(.92,.32,.08))-.01+.02*smoothstep(.38,.5,abs(fract(p.x/.17+.5*floor(p.z/.08))-.5)),5.); }
  float s=.265,y=p.y-.06,id=clamp(floor(y/s+.5),-3.,3.),q=y-s*id; float x1=(LVL>1&&id<-1.)?.05:.84; if(LVL>1&&id<-1.) x1=.12; float bz=LVL>2&&id<-1.?.16:0.;
  float cx=(x1-.84)*.5,hx=(x1+.84)*.5-.10; vec3 k=vec3(max(abs(p.x-cx)-hx,0.),q,p.z-bz-.085); float r=.112; if(abs(id*s+.06)<.90) add((length(k*vec3(1.,1.,1.0))-r-.045*(vn(p.xy*30.+p.z*22.)-.5)-.05*(vn(p.xy*11.)-.5))*.55,16.);
  if(LVL>1){ vec3 h=p-vec3(.56,-.56,LVL>2?.16:.0); walls(h,vec3(0,0,.20),vec3(.23,.21,.18),2.,.2); door(h,0.,.215,.03,.06,.26); shoji(h.yxz,0.,.235,.22,.10,.06); hip(h,.37,.34,.40,.32,.0,1); }
  if(LVL>2) parasol(p,vec3(.70,.20,0.),.20,.52);
  barrel(p,vec3(.86,.55,.01),.050); vec3 b=p-vec3(.86,.78,.0); add((max(cyl(b-vec3(0,0,.05),.075,.05),-cyl(b-vec3(0,0,.08),.062,.05)))*.8,4.); add((length((b-vec3(0,0,.085))*vec3(1,1,2.))-.06+.02*vn(b.xy*60.))*.5,16.);
}
#elif KIND==7
void cloth(vec3 p,vec3 c,float hw,float h,float m){ vec3 q=p-c; vec3 a=q; a.x=abs(a.x)-hw; add(cyl(a-vec3(0,0,h*.5+.02),.016,h*.5+.02),3.); add(cap(q,vec3(-hw-.05,0,h),vec3(hw+.05,0,h),.012),4.); float s=.165,id=clamp(floor(q.x/s+.5),-floor((hw-.05)/s),floor((hw-.05)/s)); vec3 k=vec3(q.x-s*id,q.y-.016*sin(q.z*13.+id*2.)*(1.-q.z/h),q.z-h*.56); add(box(k,vec3(.066,.005,h*.43))*.7,mod(id+9.,3.)<1.?2.:m); }
void model(vec3 p){                                                  // weaver and dyer
  plate(p,vec2(.94,.94),21.); float e=LVL>2?.36:LVL>1?.10:0.; vec3 c=p+vec3(0,.32,0);
  walls(c,vec3(0,0,.32+e*.5),vec3(.78,.42,.30+e*.5),2.,.39); lattice(c,-.38,.427,.28,.24,.14,.045); door(c,.12,.425,.03,.12,.42); noren(c,.12,.47,.47,.115,.07,7.); lattice(c,.52,.427,.28,.14,.14,.045); shoji(c.yxz,0.,.785,.36,.20,.10); if(LVL>2){ shoji(c,-.35,.427,.78,.26,.08); shoji(c,.35,.427,.78,.26,.08); }
  gable(c,.90,.60,.64+e,1.08+e,LVL>2?0:1);
  cloth(p,vec3(-.30,.50,0.),.44,.58,7.); if(LVL>1) cloth(p,vec3(-.34,.80,0.),.42,.50,7.); if(LVL>2) cloth(p,vec3(.62,.45,0.),.22,.62,15.);
  for(float i=0.;i<2.;i++){ vec3 v=p-vec3(.44+.26*i,.76,0.); add(max(cyl(v-vec3(0,0,.085),.095,.085),-cyl(v-vec3(0,0,.13),.078,.06))*.8,4.); add(cyl(v-vec3(0,0,.10),.08,.02),i<.5?7.:15.); }
}
#elif KIND==8
void model(vec3 p){                                                  // noodle stall, then shop
  plate(p,vec2(.45,.45),21.); float e=LVL>2?.36:0.;
  if(LVL==1){ vec3 a=abs(p); add(box(vec3(a.x-.33,a.y-.25,p.z-.31),vec3(.018,.018,.31)),3.); add(box(p-vec3(0,.05,.15),vec3(.33,.22,.13)),4.); add(box(p-vec3(0,.12,.295),vec3(.37,.20,.014)),14.); add(box(p-vec3(0,-.25,.32),vec3(.33,.012,.30)),4.); for(float i=0.;i<3.;i++) add((length((p-vec3(-.2+.17*i,.22,.335))*vec3(1,1,1.6))-.045)*.6,i==1.?13.:5.); add((cyl(p-vec3(.18,-.02,.36),.075,.06)-.008)*.8,10.); noren(p,0.,.285,.62,.32,.065,13.); gable(p,.46,.40,.64,.86,2); }
  else { walls(p,vec3(0,-.03,.27+e*.5),vec3(.35,.31,.25+e*.5),2.,.23); door(p,-.08,.285,.03,.13,.38); lattice(p,.20,.287,.24,.09,.11,.04); noren(p,-.02,.335,.45,.30,.065,13.); shoji(p.yxz,-.03,.355,.30,.16,.10); if(LVL>2){ pent(p,.43,.27,.45,.56,.47,0); shoji(p,0.,.287,.72,.24,.07); shoji(p.yxz,-.03,.355,.72,.18,.07);} hip(p+vec3(0,.02,0),.47,.45,.55+e,.34,.07,0); }
  chochin(p,vec3(-.38,.40,LVL==1?.42:.36),.060,13.); if(LVL>1) chochin(p,vec3(.36,.40,.36),.060,13.); bench(p,vec3(.10,.42,.0),.15,4.);
}
#elif KIND==9
void model(vec3 p){                                                  // tea house: open sides, deep eaves
  plate(p,vec2(.94,.94),23.); vec3 c=p+vec3(.06,.12,0); float e=LVL>2?.48:0.;
  add(box(c-vec3(0,0,.12),vec3(.74,.64,.030)),4.); vec3 a=abs(c); add(max(max(abs(rep(c.x,.36))-.022,abs(rep(c.y,.31))-.022),max(max(a.x-.73,a.y-.63),abs(c.z-.05)-.05)),5.); walls(c,vec3(0,-.10,.40),vec3(.54,.40,.26),2.,.36);
  shoji(c,-.26,.305,.36,.21,.19); door(c,.17,.31,.15,.17,.40); shoji(c.yxz,-.10,.545,.36,.30,.19); vec3 b=vec3(a.x-.70,a.y-.60,c.z-.38); add(box(b,vec3(.020,.020,.25)),3.); add(box(vec3(c.x,a.y-.60,c.z-.63),vec3(.72,.018,.022)),3.); add(box(vec3(a.x-.70,c.y,c.z-.63),vec3(.018,.62,.022)),3.); noren(c,.17,.36,.60,.16,.06,16.);
  if(LVL==1) hip(c,.92,.82,.66,.52,.09,3); else if(LVL==2) irimoya(c,.94,.84,.66,.62,.10,3); else { hip(c,.94,.84,.66,.32,.09,3); walls(c,vec3(0,0,1.06),vec3(.42,.34,.16),2.,.28); shoji(c,0.,.345,1.06,.30,.09); shoji(c.yxz,0.,.425,1.06,.22,.09); hip(c,.66,.58,1.24,.44,.09,3); }
  parasol(p,vec3(.52,.74,0.),.25,.62); bench(p,vec3(.44,.84,.0),.20,13.); steps(p,.12,.62,.13,.10,2.); if(LVL>1) toroAt(p,vec3(-.76,.76,.0),.55); if(LVL>2) chochin(c,vec3(-.62,.62,.50),.05,8.);
}
#elif KIND==10
void model(vec3 p){                                                  // kimono shop: white storehouse walls, wide plum curtain
  add(box(p-vec3(0,0,.03),vec3(.88,.86,.03))-.008,5.); float e=LVL==1?0.:LVL==2?.40:.78; vec3 c=p+vec3(0,.08,0);
  add(box(c-vec3(0,0,.42+e*.5),vec3(.76,.62,.38+e*.5)),2.); vec3 a=c; a.x=abs(a.x); add(box(a-vec3(.76,.62,.42+e*.5),vec3(.028,.028,.38+e*.5)),3.);
  // crossed plaster battens low on the side wall
  vec2 d=vec2(c.y+c.z,c.y-c.z)*.7071; float nm=min(abs(rep(d.x,.11)),abs(rep(d.y,.11)))-.011; add(box(c-vec3(.765,0,.25),vec3(.008,.60,.18)),1.); add(max(nm,box(c-vec3(.775,0,.25),vec3(.012,.60,.18)))*.8,2.);
  door(c,0.,.625,.05,.50,.60); noren(c,0.,.70,.66,.50,.15,15.); lattice(c,-.64,.627,.36,.08,.22,.04); lattice(c,.64,.627,.36,.08,.22,.04); vec3 r=c-vec3(0,.60,.2); r.x=repn(r.x,.16,2.); add(box(r-vec3(0,.02,0),vec3(.035,.02,.12))-.008,14.);
  pent(c,.86,.60,.90,.84,.73,0); shoji(c.yxz,0.,.765,.72+e*.2,.16,.09);
  if(LVL>1){ lattice(c,-.38,.627,1.02,.24,.10,.05); lattice(c,.38,.627,1.02,.24,.10,.05); shoji(c.yxz,0.,.765,1.06,.26,.10); } if(LVL>2){ pent(c,.84,.60,.80,1.32,1.24,0); shoji(c,0.,.627,1.44,.50,.08); shoji(c.yxz,0.,.765,1.46,.26,.08); }
  if(LVL>1) irimoya(c,.90,.80,.86+e,.56,.10,0); else gable(c,.90,.78,.90,1.36,0); flag(p,vec3(.74,.84,.0),.92,15.); chochin(c,vec3(-.62,.86,.52),.055,8.); if(LVL>1) chochin(c,vec3(.52,.86,.52),.055,8.);
}
#elif KIND==11
void stall(vec3 p,vec3 c,float m,float g){ vec3 q=p-c; if(box(q-vec3(0,0,.35),vec3(.42,.36,.36))>.3){ add(box(q-vec3(0,0,.35),vec3(.42,.36,.36))+.05,4.); return; } vec3 a=abs(q); add(box(vec3(a.x-.33,a.y-.24,q.z-.28),vec3(.014,.014,.28)),3.); add(box(q-vec3(0,.10,.13),vec3(.33,.17,.12)),4.); add(box(q-vec3(0,.12,.26),vec3(.36,.20,.012)),14.);
  vec2 f=vec2(repn(q.x,.080,3.),repn(q.y-.12,.085,1.)); float id=h1(floor(q.xy/.08+.5)+g); add((length(vec3(f,(q.z-.295)))-.034-.006*id)*.8,g<1.?20.:g<2.?16.:g<3.?14.:5.);
  float z=.66-.36*max(q.y+.22,0.)-.10*max(-q.y-.22,0.)-.012*cos(q.x*19.); float st=mod(floor((q.x+.42)/.105),2.); add(max((abs(q.z-z)-.007)*.75,max(a.x-.42,a.y-.36)),st<.5?m:2.); float sc=.02*cos(q.x*60.); add(max(box(q-vec3(0,.36,.40+sc),vec3(.42,.005,.05)),0.)*.8,st<.5?m:2.); }
void model(vec3 p){                                                  // market square
  plate(p,vec2(1.44,1.44),21.); stall(p,vec3(.78,-.92,0),13.,0.); stall(p,vec3(-.85,.10,0),7.,1.); stall(p,vec3(.90,.55,0),14.,2.);
  if(LVL>1){ stall(p,vec3(-.30,1.00,0),13.,3.); } if(LVL==2) stall(p,vec3(-.20,-.95,0),14.,1.);
  if(LVL>2){ vec3 h=p-vec3(-.55,-.78,0); add(box(h-vec3(0,0,.05),vec3(.78,.54,.05)),5.); walls(h,vec3(0,0,.42),vec3(.66,.42,.33),2.,.33); door(h,0.,.425,.10,.22,.50); noren(h,0.,.48,.60,.24,.08,13.); shoji(h,-.46,.427,.40,.14,.14); shoji(h,.46,.427,.40,.14,.14); shoji(h.yxz,0.,.665,.42,.26,.13); hip(h,.88,.64,.77,.30,.09,0); walls(h,vec3(0,0,1.12),vec3(.24,.22,.12),3.,.16); hip(h,.42,.40,1.25,.30,.08,0); }
  flag(p,vec3(-1.30,.95,0),.95,13.); flag(p,vec3(.35,1.28,0),.90,7.); for(float i=0.;i<4.;i++){ vec3 c=vec3(.18+.22*mod(i,2.),.28+.20*floor(i*.5),0.); add(box(p-c-vec3(0,0,.07),vec3(.085,.07,.07)),4.); add((length((p-c-vec3(0,0,.14))*vec3(1,1,1.7))-.07+.03*vn(p.xy*50.))*.5,i<1.?20.:i<2.?16.:14.); } barrel(p,vec3(-1.0,-.45,.0),.07); barrel(p,vec3(1.20,-.30,.0),.07);
}
#elif KIND==12
void model(vec3 p){ float s=LVL==1?.72:LVL==2?1.:1.16,b=LVL>2?.10:0.; if(LVL>1) add(box(p-vec3(0,0,.02),vec3(.36,.36,.02))-.008,5.); if(LVL>2) add(box(p-vec3(0,0,.07),vec3(.28,.28,.05))-.008,5.); toroAt(p,vec3(0,0,b+(LVL>1?.02:0.)),s); if(LVL==1) rock(p,vec3(.20,.12,.0),vec3(.07,.06,.05)); bush(p,vec3(-.30,.27,.03),LVL>1?.085:.06); if(LVL>2) bush(p,vec3(.31,-.02,.03),.08); }
#elif KIND==13
void model(vec3 p){                                                  // well
  plate(p,vec2(.42,.42),5.); float an=atan(p.y,p.x),l=length(p.xy); float bl=.010*smoothstep(.40,.5,abs(fract(p.z/.085)-.5))+.010*smoothstep(.42,.5,abs(fract(an*2.2+.5*floor(p.z/.085))-.5)); add((max(abs(l-.215)-.045,abs(p.z-.13)-.13)+bl-.006)*.8,5.); add(max(l-.19,p.z-.12),18.);
  if(LVL==1){ add(cap(p,vec3(.34,-.30,0.),vec3(.34,-.30,.44),.018),3.); add(cap(p,vec3(.36,-.38,.36),vec3(-.02,.05,.78),.015),4.); add(cap(p,vec3(-.02,.05,.78),vec3(-.02,.05,.36),.005),3.); barrel(p,vec3(-.02,.05,.27),.045); }
  else { vec3 a=p; a.x=abs(a.x)-.30; add(box(a-vec3(0,0,.38),vec3(.022,.022,.38)),3.); add(cap(p,vec3(-.32,0,.62),vec3(.32,0,.62),.017),4.); add(cyl(p.yzx,.050,.022),3.*0.+4.); vec3 w=p-vec3(0,0,.60); add(max(abs(length(w.yz)-.055)-.012,abs(w.x)-.018),3.); add(cap(p,vec3(0,.05,.60),vec3(0,.05,.36),.005),3.); barrel(p,vec3(0,.05,.25),.045); gable(p,.44,.36,.74,.98,LVL>2?0:2); }
  barrel(p,vec3(.30,.34,.01),.045); if(LVL>2){ chochin(p,vec3(-.36,.30,.50),.045,8.); bush(p,vec3(-.32,.32,.03),.07); }
}
#elif KIND==14
void model(vec3 p){                                                  // pond
  float an=atan(p.y,p.x),l=length(p.xy*vec2(1.,1.12)),r=.74+.07*sin(an*3.+1.)+.05*sin(an*5.); plate(p*vec3(1.),vec2(.90,.90),25.); add(max(l-r,p.z-.030),18.);
  float n=17.,id=floor(an/6.2832*n+.5),a0=id*6.2832/n,rr=.80+.07*sin(a0*3.+1.)+.05*sin(a0*5.); vec2 c=vec2(cos(a0),sin(a0)/1.12)*rr; float h=h1(vec2(id,3.)); rock(p,vec3(c,.02),vec3(.060+.085*h,.055+.055*h,.035+.085*h*h));
  vec2 ls=vec2(-.32,-.28); for(float i=0.;i<5.;i++){ vec2 q=p.xy-ls-.13*vec2(cos(i*2.4),sin(i*2.4))*sqrt(i); add(max(length(q)-.055-.01*i*.5,abs(p.z-.036)-.004)+.03*step(.96,cos(atan(q.y,q.x)-i)),16.); }
  for(float i=0.;i<3.;i++){ vec3 q=p-vec3(.10+.20*i,-.30+.28*i,.030); float s=.03*sin(q.x*20.+i*2.); add((length(vec3(q.x,(q.y-s)*2.6,q.z*4.))-.085)*.32,i==1.?2.:13.); }
  if(LVL>1){ vec3 q=p-vec3(.0,.10,0.); q.xy=mat2(.8,-.6,.6,.8)*q.xy; float z=.33-.42*q.x*q.x,m=LVL>2?13.:4.; float in1=abs(q.x)-.86; add(max(max(abs(q.z-z)-.018,abs(q.y)-.145)*.75,in1),LVL>2?13.:4.); add(max(max(abs(rep(q.x,.055))-.004,abs(q.z-z-.02)-.006),max(abs(q.y)-.14,in1)),3.); float sy=abs(abs(q.y)-.14); add(max(max(sy-.012,abs(q.z-z-.17)-.012)*.8,in1),m); add(max(max(sy-.010,abs(q.z-z-.10)-.007)*.8,in1),m); add(max(max(sy-.014,abs(rep(q.x,.24))-.014),max(abs(q.z-z-.10)-.12,in1))*.8,m); }
  if(LVL>2) toroAt(p,vec3(-.72,.66,.0),.55); bush(p,vec3(.74,-.66,.03),.11);
}
#elif KIND==15
void model(vec3 p){                                                  // dry garden
  add(box(p-vec3(0,0,.015),vec3(.90,.90,.015)),23.); vec2 a=abs(p.xy); add(max(abs(max(a.x,a.y)-.915)-.028,p.z-.055)-.004,5.);
  rock(p,vec3(-.10,-.22,.10),vec3(.17,.13,.36)); rock(p,vec3(.16,-.16,.05),vec3(.13,.11,.15)); rock(p,vec3(-.32,-.05,.03),vec3(.11,.09,.09)); rock(p,vec3(.50,.45,.04),vec3(.15,.12,.12)); rock(p,vec3(.34,.56,.02),vec3(.07,.06,.05)); bush(p,vec3(-.46,-.30,.02),.10); bush(p,vec3(.66,.32,.02),.08);
  if(LVL>1){ vec2 q=p.xy; float dn=min(abs(p.x+.91),abs(p.y+.91)); float al=abs(p.x+.91)<abs(p.y+.91)?p.y:p.x; add(max(max(max(dn-.011,abs(rep(al,.058))-.018),max(a.x,a.y)-.925),p.z-.46-.01*h1(vec2(floor(al/.058+.5),1.)))*.8,4.); add(max(max(dn-.020,min(abs(p.z-.34),abs(p.z-.15))-.012),max(a.x,a.y)-.93),3.); toroAt(p,vec3(.60,-.60,.02),.62); }
  if(LVL>2){ vec3 b=p-vec3(-.55,.55,0.); add(max(cyl(b-vec3(0,0,.09),.115,.09)+.02*(fbm(p.xy*12.)-.5),-cyl(b-vec3(0,0,.16),.085,.04))*.8,5.); add(cyl(b-vec3(0,0,.12),.088,.02),18.); add(cap(b,vec3(-.22,-.10,.25),vec3(-.02,0,.20),.016),4.); add(cap(b,vec3(-.22,-.10,0.),vec3(-.22,-.10,.28),.018),4.); for(float i=0.;i<4.;i++) add(cyl(p-vec3(-.25+.20*i,.72-.02*i,.03),.075,.012)-.006,5.); }
}
#elif KIND==16
void gate(vec3 p,float s){ vec3 q=p/s; vec2 k=R; R=vec2(9.,0.); vec3 a=q; a.x=abs(a.x); float tl=.030*(1.-q.z/1.2); add((cyl(a-vec3(.52+.045*(1.-q.z/1.2),0,.58),.052,.58))*.9,13.); add((cyl(a-vec3(.565,0,.05),.085,.05)-.008),5.); add((cyl(a-vec3(.56,0,.14),.060,.05)),12.);
  float c=.10*pow(a.x/.84,2.6); add(box(vec3(a.x-.0,q.y,q.z-1.20-c),vec3(.84,.060,.042))*.85,13.); add(box(vec3(a.x,q.y,q.z-1.275-c),vec3(.90,.082,.030))*.8-.004,3.); add(box(q-vec3(0,0,.93),vec3(.68,.030,.042)),13.); add(box(q-vec3(0,0,1.06),vec3(.045,.032,.09)),3.); add(box(q-vec3(0,.035,1.06),vec3(.032,.006,.072)),14.);
  float rz=.84-.10*(1.-pow(min(a.x/.50,1.),2.)); add(max((length(vec2(q.y-.045,q.z-rz))-.026-.006*sin(q.x*70.+q.z*60.))*.8,a.x-.50),17.); vec3 z=vec3(repn(q.x,.24,1.),q.y-.055,q.z-rz+.09); add(box(z-vec3(.018*sign(sin(z.z*70.)),0,0),vec3(.022,.004,.065))*.8,2.); R.x*=s; if(k.x<R.x) R=k; }
void model(vec3 p){                                                  // torii: footprint 2 x 1
  if(LVL<3) gate(p,LVL==1?1.02:1.12); else { gate(p-vec3(0,-.34,0),1.10); gate(p-vec3(0,0,0),1.10); gate(p-vec3(0,.34,0),1.10); }
  if(LVL>1){ toroAt(p,vec3(-.84,.34,0.),.50); toroAt(p,vec3(.84,.34,0.),.50); } else rock(p,vec3(-.84,.28,.0),vec3(.08,.06,.05)); bush(p,vec3(.84,-.25,.02),.09);
}
#elif KIND==17
void model(vec3 p){                                                  // shrine
  plate(p,vec2(1.42,1.42),23.); vec3 c=p+vec3(0,.24,0); add(box(c-vec3(0,0,.12),vec3(1.06,.86,.12))-.006+.006*smoothstep(.40,.5,abs(fract(p.z/.08)-.5))+.006*smoothstep(.44,.5,abs(fract((p.x+p.y)/.22+.5*floor(p.z/.08))-.5)),5.); steps(p,0.,.66,.34,.24,4.);
  vec3 a=abs(c); add(box(c-vec3(0,0,.27),vec3(.92,.74,.03)),4.); walls(c,vec3(0,-.08,.56),vec3(.68,.48,.27),2.,.34); door(c,0.,.405,.30,.24,.48); shoji(c,-.46,.407,.54,.15,.18); shoji(c,.46,.407,.54,.15,.18); shoji(c.yxz,-.08,.685,.54,.32,.18);
  float px=repn(c.x,.44,2.),py=repn(c.y,.35,2.); add(max(length(vec2(px,a.y-.70))-.036,abs(c.z-.58)-.30),13.); add(max(length(vec2(a.x-.88,py))-.036,abs(c.z-.58)-.30),13.); add(box(vec3(c.x,a.y-.70,c.z-.84),vec3(.90,.030,.034)),13.); add(box(vec3(a.x-.88,c.y,c.z-.84),vec3(.030,.72,.034)),13.);
  float gp=step(abs(c.x),.36)*step(0.,c.y); if(gp<.5){ add(max(min(abs(c.z-.42),abs(c.z-.34))-.010,abs(max(a.x-.88,a.y-.70)+.0)-.010),13.); }
  // sacred rope and offering box
  float rz=.76-.09*(1.-pow(min(a.x/.42,1.),2.)); add(max((length(vec2(c.y-.74,c.z-rz))-.030-.007*sin(c.x*64.+c.z*50.))*.8,a.x-.42),17.); vec3 z=vec3(repn(c.x,.22,1.),c.y-.755,c.z-rz+.09); add(box(z-vec3(.018*sign(sin(z.z*70.)),0,0),vec3(.022,.004,.062))*.8,2.); add(box(c-vec3(0,.60,.36),vec3(.17,.075,.065)),4.);
  float e=0.; if(LVL>2){ hip(c,1.16,.98,.90,.34,.13,3); walls(c,vec3(0,0,1.30),vec3(.60,.42,.13),13.,.30); shoji(c,0.,.425,1.30,.42,.07); shoji(c.yxz,0.,.605,1.30,.28,.07); irimoya(c,.92,.76,1.44,.56,.12,3); e=1.44+.56*1.12; } else { irimoya(c,1.18,1.0,.90,.74,.13,LVL>1?0:3); e=.90+.74*1.12; }
  float gl=LVL>2?.54:.68; vec3 k=c-vec3(0,0,e+.05); k.x=abs(k.x)-gl+.05; add(min(cap(k,vec3(0,-.13,-.08),vec3(0,.11,.24),.020),cap(k,vec3(0,.13,-.08),vec3(0,-.11,.24),.020)),14.); vec3 kt=vec3(repn(c.x,.20,floor((gl-.2)/.20)),c.y,c.z-e-.105); add((length(vec2(kt.x,kt.z))-.034+step(.12,abs(kt.y))*.1),3.);
  toroAt(p,vec3(-.62,1.12,.0),.72); toroAt(p,vec3(.62,1.12,.0),.72); if(LVL>1){ bush(p,vec3(1.22,.95,.03),.13); bush(p,vec3(-1.22,.60,.03),.12); } if(LVL>2){ flag(p,vec3(-.98,1.20,0.),1.05,13.); flag(p,vec3(.95,1.20,0.),1.05,13.); }
}
#elif KIND==18
void model(vec3 p){                                                  // pagoda: three storeys, then five
  float NT=LVL>2?5.:3.,W=LVL==1?.92:1.,H=LVL==2?1.06:1.;
  add(box(p-vec3(0,0,.05),vec3(1.40,1.40,.05))-.01,5.); float e=.006*smoothstep(.35,.5,abs(fract(p.z/.09)-.5)); add(box(p-vec3(0,0,.17),vec3(1.10,1.10,.10))-.006+e,5.); add(box(p-vec3(0,0,.275),vec3(1.14,1.14,.018))-.004,5.); steps(p,0.,1.12,.27,.27,4.);
  vec2 f=abs(p.xy); if(f.y>f.x) f=f.yx; float topz=.0;
  for(float n=0.;n<NT;n++){
    float z0=.29+n*.83*H,D=(1.24-.095*n*(LVL>2?1.:1.35))*W,hb=D*.555,ez=z0+.60*H,z=p.z-z0; topz=ez; float bd=abs(p.z-z0-.48*H)-.64; if(bd>.35){ add(bd,3.); continue; }
    add(box(vec3(f,z-.26),vec3(hb,hb,.28)),2.); vec2 c1=f-vec2(hb,hb),c2=vec2(f.x-hb,f.y-hb*.36); add(max(min(length(c1),length(c2))-.036,abs(z-.25)-.27),6.);
    add(box(vec3(f.x-hb,f.y,z-.055),vec3(.026,hb,.022)),6.); add(box(vec3(f.x-hb,f.y,z-.46),vec3(.028,hb,.022)),6.); add(box(vec3(f.x-hb,f.y,z-.30),vec3(.018,hb,.012)),6.);
    add(box(vec3(f.x-hb-.006,f.y,z-.24),vec3(.012,hb*.30,.18))+.004*smoothstep(.4,.5,abs(fract(f.y/.06)-.5)),3.); add(max(box(vec3(f.x-hb-.004,rep(f.y,.034),z-.38),vec3(.014,.009,.055)),max(hb*.46-f.y,f.y-hb*.90)),4.);
    float k1=.5+.5*cos(f.y*6.2832/.17),bz=ez-p.z; add(max(box(vec3(f.x,f.y,bz-.105),vec3(hb+.05,hb+.05,.022)),-(k1*.05-.02))*.8,3.); add(box(vec3(f.x,f.y,bz-.055),vec3(hb+.12-.05*k1,hb+.12,.020))*.7,3.); add(box(vec3(f.x,f.y,bz-.012),vec3(hb+.21-.06*k1,hb+.21,.018))*.7,3.);
    float t=clamp(f.x/D,0.,1.),cr=pow(f.y/D,5.)*.17*smoothstep(.45,1.,t),rise=n>NT-1.5?.52:.30,zs=ez+rise*pow(1.-t,1.45)+cr;
    float rib=.020*pow(.5+.5*cos(f.y*6.2832/.092),1.6)+.010*fract(f.x/.085)+(h1(floor(vec2(f.y/.092+.5,f.x/.085))+n*13.)-.5)*.006,hp=.045*smoothstep(.055,.02,f.x-f.y);
    float d=(p.z-zs-max(rib,hp))*.66; d=max(d,-(p.z-zs+.042)*.7); d=max(d,f.x-D); add(d,1.); add(max(max(abs(rep(f.y,.075))-.013,abs(p.z-zs+.072)-.019)*.7,max(f.x-D+.03,hb-f.x)),3.); add(max(max(abs(rep(f.y,.075))-.012,abs(p.z-zs+.115)-.016)*.7,max(f.x-D+.17,hb-f.x)),3.);
    add(cyl(vec3(f.x-D+.02,f.y-D+.02,p.z-(ez+.07)),.018,.035),10.);
    if(n>0.){ add(box(vec3(f,z-.012),vec3(hb+.13,hb+.13,.014)),3.); float rl=max(f.x-hb-.125,-(f.x-hb-.105)); add(max(rl,min(abs(z-.09),abs(z-.135))-.008)*.9,6.); add(max(max(rl,abs(rep(f.y,.13))-.009),abs(z-.075)-.065)*.9,6.); }
  }
  vec3 s=(p-vec3(0,0,topz+.45))/(LVL>2?1.:.86); add(box(s-vec3(0,0,.02),vec3(.10,.10,.06))*.86,10.); add((length((s-vec3(0,0,.10))*vec3(1,1,1.3))-.085)*.7,10.); add(cyl(s-vec3(0,0,.62),.015,.60)*.86,10.);
  float rk=clamp(floor((s.z-.24)/.078+.5),0.,8.),rz=s.z-.24-rk*.078; add((length(vec2(length(s.xy)-(.088-.0055*rk),rz))-.0095)*.75,10.); add(box(vec3(s.x,s.y,rz),vec3(.08,.005,.005))*.8,10.); add((length(s-vec3(0,0,1.06))-.035)*.8,10.); add((length((s-vec3(0,0,1.20))*vec3(1,1,.7))-.032)*.7,10.);
  if(LVL>1){ toroAt(p,vec3(-.66,1.28,.10),.56); toroAt(p,vec3(.66,1.28,.10),.56); bush(p,vec3(1.27,.70,.12),.10); }
}
#elif KIND==20
void model(vec3 p){                                                  // bathhouse: a curtained porch, a boiler chimney, buckets and firewood
  plate(p,vec2(.94,.94),23.); float e=LVL==1?0.:LVL==2?.16:.46; vec3 c=p+vec3(0,.18,0);
  add(box(c-vec3(0,0,.05),vec3(.84,.68,.05))-.006,5.); walls(c,vec3(0,0,.40+e*.5),vec3(.78,.62,.32+e*.5),2.,.39); add(box(c-vec3(.788,0,.24),vec3(.010,.60,.15)),4.); add(box(c-vec3(0,.628,.24),vec3(.76,.010,.15)),4.);
  lattice(c,-.57,.645,.46,.13,.12,.045); lattice(c,.57,.645,.46,.13,.12,.045); shoji(c.yxz,.18,.795,.52,.22,.09); if(LVL>2){ pent(c,.84,.62,.84,.80,.70,0); shoji(c,-.40,.627,.96,.22,.09); shoji(c,.40,.627,.96,.22,.09); shoji(c.yxz,0.,.785,.96,.34,.09); }
  irimoya(c,.96,.82,.74+e,.62,.10,0);
  vec3 g=c-vec3(0,.86,0); vec3 a=g; a.x=abs(a.x)-.31; add(box(a-vec3(0,.10,.30),vec3(.030,.030,.28)),3.); add(box(g-vec3(0,.10,.58),vec3(.36,.028,.030)),3.); add(box(g-vec3(0,-.10,.66),vec3(.28,.16,.10)),2.); gable(vec3(g.y,g.x,g.z),.26,.44,.62,.92,0);
  door(c,0.,.635,.10,.24,.46); noren(g,0.,.14,.56,.28,.13,LVL>2?13.:7.);
  vec3 h=p-vec3(-.66,-.68,0); float H=LVL==1?1.72:LVL==2?1.95:2.35; add(max(length(h.xy)-.085+.018*h.z/H-.004*smoothstep(.3,.5,abs(fract(h.z/.09)-.5)),abs(h.z-H*.5)-H*.5)*.9,6.); add(cyl(h-vec3(0,0,H),.090,.028),3.); add(cyl(h-vec3(0,0,H+.01),.052,.030),12.);
  for(float i=0.;i<3.;i++) add(cap(p,vec3(.86,-.50,.06+.075*i),vec3(.86,.02-.05*i,.06+.075*i),.036),4.); for(float i=0.;i<3.;i++) barrel(p,vec3(-.78+.15*i,.74+.03*mod(i,2.),.01),.050); if(LVL>1){ barrel(p,vec3(-.70,.73,.15),.046); toroAt(p,vec3(.76,.76,0.),.52); }
  chochin(p,vec3(.44,.80,.46),.055,8.); if(LVL>1) chochin(p,vec3(-.44,.80,.46),.055,8.); if(LVL>2) flag(p,vec3(.60,.88,0.),.90,7.);
}
#elif KIND==21
void keg(vec3 p,vec3 c,float r){ vec3 q=p-c-vec3(0,0,r*1.15); if(length(q)>r*2.4){ add(length(q)-r*1.9,17.); return; } add((cyl(q,r,r*1.12)-.006+.006*vn(vec2(atan(q.y,q.x)*18.,q.z*30.)))*.8,17.); add(cyl(vec3(q.xy,abs(q.z)-r*.72),r+.008,.010)*.8,3.); add(cyl(q,r+.007,r*.34)*.8,13.); add(cyl(q-vec3(0,0,r*1.13),r*.80,.012),14.); }
void model(vec3 p){                                                  // sake brewery: a white storehouse, a brewing room with its chimney, vats and straw kegs
  plate(p,vec2(1.42,1.42),21.); float e=LVL==1?0.:LVL==2?.16:.44; vec3 k=p+vec3(.34,.50,0);
  add(box(k-vec3(0,0,.04),vec3(1.02,.66,.04))-.008,5.); add(box(k-vec3(0,0,.48+e*.5),vec3(.96,.60,.42+e*.5)),2.); vec3 a=k; a.x=abs(a.x); add(box(a-vec3(.96,.60,.48+e*.5),vec3(.030,.030,.42+e*.5)),3.);
  add(box(k-vec3(0,.606,.24),vec3(.94,.010,.17)),12.); add(max(box(vec3(rep(k.x,.12),k.y-.618,k.z-.24),vec3(.012,.008,.17)),abs(k.x)-.94),4.); add(box(k-vec3(0,.615,.42),vec3(.95,.018,.016)),4.);
  door(k,-.10,.61,.06,.24,.56); noren(k,-.10,.70,.68,.30,.13,7.); lattice(k,-.66,.612,.60,.16,.10,.05); lattice(k,.56,.612,.60,.20,.10,.05); if(LVL>2){ pent(k,1.02,.60,.84,.86,.76,0); lattice(k,-.42,.612,1.08,.26,.10,.055); lattice(k,.42,.612,1.08,.26,.10,.055); }
  gable(k,1.12,.80,.92+e,1.42+e,0); { vec3 b=k-vec3(-.10,.84,.86); add((length(b)-.115-.022*vn(vec2(atan(b.y,b.x)*22.,b.z*70.)))*.6,16.); add(cap(k,vec3(-.10,.84,.95),vec3(-.10,.78,1.02),.006),3.); }
  vec3 w=p-vec3(.94,.06,0); walls(w,vec3(0,0,.32),vec3(.37,.92,.28),4.,.31); shoji(w.yxz,-.40,.375,.40,.20,.10); shoji(w.yxz,.34,.375,.40,.24,.10); door(w,0.,.925,.04,.17,.42); gable(vec3(w.y,w.x,w.z),1.04,.52,.60,.95,0); add(box(w-vec3(0,-.30,1.02),vec3(.09,.20,.09)),4.); gable(vec3(w.y+.30,w.x,w.z),.26,.17,1.12,1.24,0);
  vec3 h=p-vec3(1.10,-1.18,0); float H=LVL==1?1.95:LVL==2?2.15:2.60; vec2 hq=abs(h.xy); add(max(max(hq.x,hq.y)-.115+.030*h.z/H-.005*smoothstep(.3,.5,abs(fract(h.z/.075)-.5)),abs(h.z-H*.5)-H*.5)*.85,6.); add(box(h-vec3(0,0,H),vec3(.105,.105,.030)),5.); add(box(h-vec3(0,0,H+.02),vec3(.055,.055,.030)),12.);
  for(float i=0.;i<(LVL>1?4.:2.);i++) barrel(p,vec3(-1.22+.33*i,.52+.04*mod(i,2.),.01),.125); // vats drying in the yard
  vec3 kg=vec3(-1.12,1.14,0.); for(float i=0.;i<3.;i++) keg(p,kg+vec3(.25*i,0,0),.105); if(LVL>1) for(float i=0.;i<2.;i++) keg(p,kg+vec3(.125+.25*i,0,.245),.105); if(LVL>2) keg(p,kg+vec3(.25,0,.49),.105);
  bench(p,vec3(.02,1.18,0.),.20,4.); if(LVL>1) flag(p,vec3(.30,.92,0.),1.05,13.); chochin(k,vec3(.24,.80,.58),.062,8.); if(LVL>2){ chochin(k,vec3(-.46,.80,.58),.062,8.); toroAt(p,vec3(.40,1.20,0.),.62); }
}
#elif KIND==22
void model(vec3 p){                                                  // theatre: painted boards over the doors, a drum turret, banners along the street
  plate(p,vec2(1.42,1.42),23.); float e=LVL==1?0.:LVL==2?.16:.50; vec3 c=p+vec3(0,.34,0); add(box(c-vec3(0,0,.06),vec3(1.20,.94,.06))-.008,5.);
  walls(c,vec3(0,0,.60+e*.5),vec3(1.12,.86,.50+e*.5),2.,.37); add(box(c-vec3(1.13,0,.30),vec3(.012,.84,.18)),4.); shoji(c.yxz,-.36,1.13,.72,.24,.12); shoji(c.yxz,.36,1.13,.72,.24,.12); if(LVL>2) shoji(c.yxz,0.,1.13,1.28,.44,.10);
  for(float i=-1.;i<2.;i++){ door(c,i*.62,.865,.10,.20,.46); noren(c,i*.62,.92,.60,.24,.09,i==0.?13.:15.); }
  pent(c,1.18,.86,1.16,.74,.62,0); float s=.310,id=clamp(floor(c.x/s+.5),-3.,3.); vec3 b=vec3(c.x-s*id,c.y-.90,c.z-.93-e*.35); float in1=max(abs(c.x)-1.08,0.); // painted boards, one for each player on stage
  add(box(b,vec3(.128,.014,.135+e*.15))+in1,3.); float m=mod(id+9.,4.); add(box(b-vec3(0,.012,0),vec3(.112,.008,.118+e*.15))+in1,m<1.?14.:m<2.?13.:m<3.?2.:7.); add(max(length((b.xz-vec2(0,-.015))*vec2(1.,.8))-.058,abs(b.y-.022)-.004)*.8+in1,m<1.?15.:m<2.?14.:m<3.?13.:2.);
  irimoya(c,1.32,1.04,1.10+e,.84,.12,0);
  { vec3 t=c-vec3(0,.70,1.50+e); add(box(t+vec3(0,0,.10),vec3(.32,.21,.12)),4.); add(box(t-vec3(0,0,.12),vec3(.29,.18,.15)),15.); add(max(abs(length(t.xz-vec2(0,.12))-.075)-.016,abs(t.y-.183)-.006)*.8,2.); add(max(abs(length(t.yz-vec2(0,.12))-.065)-.014,abs(t.x-.293)-.006)*.8,2.); add(box(vec3(abs(t.xy)-vec2(.30,.19),t.z-.12),vec3(.018,.018,.20)),3.); add(box(t-vec3(0,0,.29),vec3(.32,.21,.014)),3.); if(LVL>1) hip(t,.38,.27,.34,.20,.05,0); add(min(cap(t,vec3(-.26,.20,.0),vec3(-.36,.24,.62),.009),cap(t,vec3(.26,.20,.0),vec3(.36,.24,.62),.009)),3.); }
  flag(p,vec3(-1.30,1.24,0.),1.25,13.); flag(p,vec3(-.94,1.30,0.),1.15,14.); flag(p,vec3(.80,1.30,0.),1.15,7.); flag(p,vec3(1.16,1.24,0.),1.25,15.); if(LVL>1){ flag(p,vec3(-.58,1.34,0.),1.10,7.); flag(p,vec3(.46,1.34,0.),1.10,13.); }
  for(float i=0.;i<(LVL>1?6.:4.);i++){ float n=LVL>1?6.:4.; chochin(c,vec3((i-(n-1.)*.5)*(LVL>1?.40:.60),1.20,.50),.062,mod(i,2.)<1.?13.:8.); }
}
#elif KIND==23
void keep(vec3 p){                                                  // small castle: a white keep on a leaning stone base
  plate(p,vec2(1.42,1.42),23.); float bh=.44+.08*float(LVL),N=float(LVL)+(KIND==34?2.:1.),NS=KIND==34?.092:.115; vec2 a=abs(p.xy); float m=max(a.x,a.y),al=a.x>a.y?p.y:p.x; float zz=clamp(p.z/bh,0.,1.),row=floor(p.z/.105);
  float jt=.016*smoothstep(.38,.5,abs(fract(p.z/.105)-.5))+.016*smoothstep(.40,.5,abs(fract(al/.19+.5*mod(row,2.)+.18*sin(row*7.))-.5)); add(max((m-(1.02-.25*pow(zz,.62))+jt+.012*(fbm(vec2(al,p.z)*9.)-.5))*.80,p.z-bh),5.);
  steps(p,0.,.72,.20,bh,7.); add(box(p-vec3(0,0,bh),vec3(.76,.76,.020)),5.); float pz=bh,ez=bh;
  for(float i=0.;i<N;i++){ vec2 w=vec2(.70,.60)-NS*i; ez=bh+.46+.62*i; float hz=(ez-pz)*.5+.03; vec3 q=p-vec3(0,0,(ez+pz)*.5); float bb=max(abs(q.z)-1.05,max(a.x,a.y)-w.x-.35); if(bb>.2){ add(bb,2.); pz=ez; continue; }
    add(box(q,vec3(w,hz)),2.); add(box(p-vec3(0,0,ez-.305),vec3(w+.010,.014)),3.); float n=i>1.?1.:2.,sp=i>1.?.25:i>0.?.23:.27; float zw=ez-.215;
    add(box(vec3(repn(p.x,sp,n),a.y-w.y,p.z-zw),vec3(.070,.010,.056)),12.); add(max(box(vec3(rep(p.x,.035),a.y-w.y-.010,p.z-zw),vec3(.008,.008,.056)),abs(repn(p.x,sp,n))-.070),4.); add(box(vec3(a.x-w.x,repn(p.y,sp,n),p.z-zw),vec3(.010,.070,.056)),12.); add(max(box(vec3(a.x-w.x-.010,rep(p.y,.035),p.z-zw),vec3(.008,.008,.056)),abs(repn(p.y,sp,n))-.070),4.);
    if(i<N-.5&&i<N-1.) hip(p,w.x+.16,w.y+.16,ez,.24,.09,0); else irimoya(p,w.x+.19,w.y+.19,ez,.50,.11,0); pz=ez; }
  { float gz=bh+.52; vec3 g=p-vec3(0,.60,gz); add(max(box(g-vec3(0,.0,.13),vec3(.24,.10,.14)),(g.z-.24+.86*abs(g.x))*.75),2.); add(box(g-vec3(0,.105,.10),vec3(.035,.010,.045)),12.); gable(vec3(g.y+.06,g.x,g.z),.21,.33,-.01,.29,0); }      // a gable over the entrance
  door(p,0.,.606,bh,.13,.26); float tw=N-1.,tz=ez+.50*1.12+.150,gl=(.70-NS*tw+.19)-(.60-NS*tw+.19)*.50; { vec3 f=p-vec3(0,0,tz); f.x=abs(f.x)-gl+.045; add(cap(f,vec3(.01,0,-.02),vec3(.012,0,.080),.034)*.8,14.); add(cap(f,vec3(.012,0,.080),vec3(-.045,0,.150),.017)*.8,14.); }     // golden fish on the ridge
  toroAt(p,vec3(-.50,1.24,0.),.66); toroAt(p,vec3(.50,1.24,0.),.66); if(LVL>1){ for(float i=-1.;i<2.;i+=2.){ vec3 t=p-vec3(1.16*i,1.10,0.); add(box(t-vec3(0,0,.20),vec3(.17,.17,.20)),2.); add(box(t-vec3(0,0,.08),vec3(.18,.18,.08)),5.); add(box(vec3(abs(t.x)-.0,abs(t.y)-.172,t.z-.28),vec3(.05,.006,.035)),12.); add(box(vec3(abs(t.x)-.172,t.y,t.z-.28),vec3(.006,.05,.035)),12.); hip(t,.27,.27,.40,.20,.05,0); } }
  if(LVL>2){ flag(p,vec3(-.82,1.32,0.),1.05,13.); flag(p,vec3(.74,1.32,0.),1.05,13.); } rock(p,vec3(1.22,.30,0.),vec3(.12,.10,.09)); bush(p,vec3(1.20,-.10,.03),.13); bush(p,vec3(-1.20,.52,.03),.11);
}
void model(vec3 p){ keep(p); }
#elif KIND==24
void boat(vec3 p,vec3 c,float L){ vec3 q=p-c; if(box(q,vec3(L,.24,.26))>.2){ add(box(q,vec3(L,.24,.26))+.05,4.); return; } float t=clamp(abs(q.x)/L,0.,1.),w=.17*sqrt(max(1.-pow(t,2.6),0.)),zt=.13+.10*t*t; float d=max(abs(q.y)-w*(.62+.38*clamp(q.z/.13,0.,1.)),max(q.z-zt,-q.z)); d=max(d,-max(abs(q.y)-w+.030,.045-q.z)); add(max(d,abs(q.x)-L)*.6,4.); add(max(max(abs(rep(q.x,.26))-.022,abs(q.y)-w+.01),abs(q.z-.105)-.010)*.7,14.); }
void model(vec3 p){                                                  // fishing dock: a pool, a plank jetty, a rod left leaning
  vec3 o=p-vec3(.56,-.98,.20); add(max(box(o,vec3(.84,.48,.016)),.012-abs(rep(o.x,.115)))*.9,4.); add(box(o+vec3(0,0,.030),vec3(.82,.46,.012)),3.); add(max(length(vec2(repn(o.x,.54,1.),abs(o.y)-.44))-.030,abs(p.z-.09)-.11),3.);
  vec3 j=p-vec3(-.16,-.46,.20); add(max(box(j,vec3(.23,.92,.016)),.012-abs(rep(j.y,.115))+.0)*.9,4.); add(box(j+vec3(0,0,.030),vec3(.20,.90,.012)),3.); add(max(length(vec2(abs(j.x)-.215,repn(j.y,.44,2.)))-.030,abs(p.z-.15)-.17),3.);
  if(LVL>1){ vec3 e=p-vec3(-.16,.40,.20); add(max(box(e,vec3(.52,.20,.016)),.012-abs(rep(e.x,.115)))*.9,4.); add(box(e+vec3(0,0,.030),vec3(.50,.18,.012)),3.); add(max(length(vec2(abs(e.x)-.49,abs(e.y)-.17))-.030,abs(p.z-.17)-.20),3.); chochin(p,vec3(.33,.57,.50),.055,8.); add(cap(p,vec3(.33,.57,.2),vec3(.33,.57,.62),.012),3.); }
  vec3 s=p-vec3(.92,-.98,.20); walls(s,vec3(0,0,.27),vec3(.32,.28,.23),4.,.21); door(s,-.06,.285,.04,.08,.32); if(LVL<2) hip(s,.45,.41,.50,.38,.0,1); else irimoya(s,.46,.42,.50,.40,.05,3); 
  add(cap(p,vec3(-.02,.36,.24),vec3(.34,.98,.86),.010),14.); add(cap(p,vec3(.34,.98,.86),vec3(.34,1.0,.06),.0035),3.); add(length(p-vec3(.34,1.0,.05))-.030,13.);
  barrel(p,vec3(-.30,-1.12,.215),.055); barrel(p,vec3(.36,-.70,.215),.050); boat(p,vec3(.62,.10,.02),LVL>1?.42:.36); for(float i=0.;i<7.;i++) add(cap(p,vec3(-1.02+.045*i,-.62-.05*sin(i*2.),.0),vec3(-1.06+.06*i,-.60,.34+.07*sin(i*3.)),.009),16.);
}
#elif KIND==25
void model(vec3 p){                                                  // fish pond: a stone tank where small fish grow
  plate(p,vec2(.94,.94),21.); vec2 a=abs(p.xy); float m=max(a.x,a.y),al=a.x>a.y?p.y:p.x; float jt=.010*smoothstep(.40,.5,abs(fract(al/.21)-.5)); add((max(abs(m-.79)-.065,p.z-.13)+jt+.012*(fbm(p.xy*12.)-.5))*.8,5.); add(max(m-.74,p.z-.070),18.);
  float N=LVL==1?4.:LVL==2?6.:8.; for(float i=0.;i<N;i++){ float g=i*2.399; vec2 c=.17*sqrt(i+.6)*vec2(cos(g),sin(g))*1.15; vec3 q=p-vec3(c,.074); float s=sin(g*3.),k=cos(g*3.); q.xy=mat2(k,-s,s,k)*q.xy; float w=.022*sin(q.x*22.+i*2.); add((length(vec3(q.x,(q.y-w)*2.5,q.z*4.5))-.088)*.30,mod(i,3.)<1.?13.:mod(i,3.)<2.?12.:2.); add(max(abs(q.y-w)-.030*clamp((-q.x-.075)/.05,0.,1.),max(abs(q.x+.10)-.030,abs(q.z)-.008))*.6,mod(i,3.)<1.?13.:mod(i,3.)<2.?12.:2.); }
  add(cap(p,vec3(-.94,-.55,.24),vec3(-.52,-.55,.18),.030),14.); add(cap(p,vec3(-.80,-.55,.0),vec3(-.80,-.55,.24),.022),3.); add(cap(p,vec3(-.50,-.55,.17),vec3(-.47,-.55,.07),.014),2.);
  if(LVL>1){ vec3 b=p-vec3(0,.0,.155); add(max(box(b-vec3(.30,0,0),vec3(.085,.88,.014)),.010-abs(rep(b.y,.16)))*.9,4.); barrel(p,vec3(.30,.62,.17),.050); toroAt(p,vec3(.78,-.80,.10),.46); }
  if(LVL>2){ vec3 h=p-vec3(-.48,.46,0); vec3 q=h; q.xy=abs(q.xy)-.30; add(box(q-vec3(0,0,.36),vec3(.018,.018,.30)),3.); hip(h,.46,.44,.64,.32,.05,3); chochin(h,vec3(.30,.32,.50),.045,13.); }
  add(cap(p,vec3(.92,.30,.02),vec3(.70,.74,.52),.012),14.); { vec3 q=p-vec3(.68,.78,.56); add((abs(length(q*vec3(1.,1.,1.4))-.085)-.006)*.6,2.); } bush(p,vec3(.86,.90,.02),.07);
}
#elif KIND==26
void model(vec3 p){                                                  // sushi stall, then a proper house: a long counter under an indigo curtain
  plate(p,vec2(.94,.94),21.); float e=LVL==1?0.:LVL==2?.14:.46; vec3 c=p+vec3(0,.16,0);
  add(box(c-vec3(0,0,.04),vec3(.80,.66,.04))-.008,5.); walls(c,vec3(0,-.08,.40+e*.5),vec3(.74,.50,.32+e*.5),LVL>1?2.:4.,.37); shoji(c.yxz,-.10,.755,.42,.26,.12);
  door(c,-.50,.43,.08,.13,.46); lattice(c,.18,.432,.46,.42,.14,.05); add(box(c-vec3(.20,.60,.23),vec3(.50,.13,.15)),4.); add(box(c-vec3(.20,.62,.390),vec3(.54,.17,.016)),14.);
  for(float i=0.;i<5.;i++){ vec3 q=c-vec3(-.20+.20*i,.62,.425); add(box(q,vec3(.062,.030,.016))-.008,2.); add((length(q*vec3(1.,1.9,2.6)-vec3(0,0,.062))-.068)*.4,mod(i,2.)<1.?13.:14.); }
  noren(c,.14,.70,.80,.58,.10,7.); pent(c,.86,.42,.86,.98,.80,LVL>1?0:2);
  if(LVL==1) gable(c,.90,.74,.80,1.22,2); else if(LVL==2) irimoya(c,.92,.78,.90,.56,.09,0); else { lattice(c,-.36,.432,1.00,.24,.09,.05); lattice(c,.36,.432,1.00,.24,.09,.05); shoji(c.yxz,-.08,.755,1.00,.28,.09); irimoya(c,.92,.78,1.20,.56,.10,0); }
  { vec3 q=c-vec3(0,.86,1.00); float w=.010*sin(q.x*16.); add((length(vec3(q.x*.80,(q.y-w)*3.2,q.z*1.9))-.17)*.30,13.); add(max(abs(q.z)-.10*clamp((-q.x-.17)/.09,0.,1.),max(abs(q.x+.225)-.050,abs(q.y)-.018))*.6,13.); add(length(q-vec3(.13,.045,.02))-.018,2.); }   // the fish over the door
  bench(p,vec3(-.10,.84,0.),.20,4.); bench(p,vec3(.46,.84,0.),.20,4.); chochin(p,vec3(-.78,.66,.52),.060,13.); if(LVL>1) chochin(p,vec3(.84,.66,.52),.060,13.); barrel(p,vec3(-.82,.36,.01),.060); if(LVL>2) flag(p,vec3(-.90,.88,0.),1.10,7.);
}
#elif KIND==27
void model(vec3 p){                                                  // bamboo grove
  plate(p,vec2(.42,.42),25.); for(float i=0.;i<8.;i++){ float g=i*2.399; vec2 c=.120*sqrt(i+.3)*vec2(cos(g),sin(g)); float H=1.18+.52*h1(vec2(i,4.)); vec2 ln=vec2(.10*sin(i*1.7),.08*cos(i*2.3)); vec3 a=vec3(c,0.),b=vec3(c+ln,H); if(length(p.xy-c-ln*.5)>.55) continue; float nd=.005*smoothstep(.44,.5,abs(fract(p.z/.155+i*.3)-.5)); add((cap(p,a,b,.024)-nd)*.9,16.);
    for(float k=0.;k<3.;k++){ vec3 q=p-mix(a,b,.56+.21*k)-vec3(.07*cos(g+k*2.1),.07*sin(g+k*2.1),0.); add((length(q*vec3(1.,1.,1.35))-.155+.10*vn(q.xz*24.+q.y*17.+i)+.05*vn(q.xy*44.))*.5,16.); } }
  rock(p,vec3(.32,.28,.0),vec3(.09,.08,.07)); bush(p,vec3(-.30,.33,.02),.07);
}
#elif KIND==28
void model(vec3 p){                                                  // wisteria arch, baked 2 x 1; the road goes under the middle
  vec3 a=p; a.xy=abs(a.xy); add(box(a-vec3(.62,.26,.56),vec3(.030,.030,.56)),3.); add(box(a-vec3(.62,.26,.04),vec3(.055,.055,.04))-.006,5.); add(box(vec3(p.x,a.y-.26,p.z-1.12),vec3(.86,.026,.030)),3.); add(max(box(vec3(repn(p.x,.21,4.),p.y,p.z-1.17),vec3(.017,.44,.020)),0.),4.);
  if(p.z>.4&&max(a.x-.95,a.y-.5)<.2){ vec2 s=vec2(.115),id=floor(p.xy/s+.5),g=p.xy-s*id; if(max(abs(id.x)-7.,abs(id.y)-3.)<.5){ float L=.18+.34*h1(id+2.),z0=1.13,u=clamp((z0-p.z)/L,0.,1.); g+=.018*vec2(sin(p.z*9.+id.x),cos(p.z*8.+id.y)); add((max(length(g)-.052*(1.-u*.80)+.030*(vn(vec2(p.z*46.,id.x+id.y*3.)+g*40.)-.5),max(p.z-z0,z0-L-p.z)))*.55,15.); } }
  add((box(p-vec3(0,0,1.215),vec3(.84,.40,.035))-.045+.13*(vn(p.xy*17.)-.35)+.05*vn(p.xz*41.))*.45,16.); for(float i=-1.;i<2.;i+=2.) add(cap(p,vec3(.60*i,-.24,0.),vec3(.66*i,-.18,1.1),.030)+.010*sin(p.z*26.),4.); bush(p,vec3(.78,.32,.02),.08); bush(p,vec3(-.80,-.28,.02),.07);
}
#elif KIND==29
void model(vec3 p){                                                  // red arched bridge over a stream
  plate(p,vec2(.94,.94),25.); vec2 a=abs(p.xy); float sx=p.x+.09*sin(p.y*3.4); add(max(max(abs(sx)-.40,p.z-.032),a.y-.955),18.);
  for(float i=0.;i<10.;i++){ float y=-.86+.19*i,s=mod(i,2.)*2.-1.,h=h1(vec2(i,7.)); rock(p,vec3(s*(.46+.04*h)-.09*sin(y*3.4),y,.02),vec3(.065+.05*h,.06+.04*h,.05+.05*h)); }
  vec3 q=p-vec3(0,.04,0); float z=.42-.46*q.x*q.x,e=abs(q.x)-.86; add(max(max(abs(q.z-z)-.024,abs(q.y)-.23)*.72,e),4.); add(max(max(abs(q.z-z+.035)-.018,abs(abs(q.y)-.215)-.022)*.72,e),13.); float sy=abs(abs(q.y)-.215); add(max(max(sy-.018,abs(q.z-z-.25)-.018)*.75,e),13.); add(max(max(sy-.012,abs(q.z-z-.14)-.010)*.75,e),13.); add(max(max(sy-.022,abs(repn(q.x,.27,3.))-.022),max(abs(q.z-z-.14)-.16,e))*.75,13.); add(max(length(vec3(repn(q.x,.27,3.),sy,q.z-z-.325))-.030,e)*.8,14.);
  bush(p,vec3(-.76,-.70,.02),.12); bush(p,vec3(.80,.74,.02),.09); toroAt(p,vec3(.74,-.66,0.),.56);
}
#elif KIND==30
void model(vec3 p){                                                  // guardian fox on its stone
  plate(p,vec2(.38,.38),5.); add(box(p-vec3(0,0,.08),vec3(.25,.27,.07))-.010+.012*(fbm(p.xy*12.)-.5),5.); add(box(p-vec3(0,0,.22),vec3(.18,.21,.075))-.010+.010*(fbm(p.xz*12.)-.5),5.);
  vec3 q=p-vec3(0,-.02,.30); float d=(length((q-vec3(0,-.08,.13))*vec3(1.15,.95,1.))-.135); d=min(d,cap(q,vec3(0,-.04,.18),vec3(0,.055,.40),.082)); vec3 s=q; s.x=abs(s.x); d=min(d,cap(s,vec3(.050,.085,.33),vec3(.050,.115,.015),.027)); d=min(d,cap(s,vec3(.085,-.10,.05),vec3(.095,.04,.02),.042)); d=min(d,length((q-vec3(0,.085,.50))*vec3(1.,1.,1.08))-.082); d=min(d,cap(q,vec3(0,.12,.480),vec3(0,.235,.448),.026)); d=min(d,cap(s,vec3(.046,.070,.550),vec3(.062,.062,.600),.024)); add(d*.85,2.);
  add(min(cap(q,vec3(0,-.20,.04),vec3(0,-.27,.30),.062),cap(q,vec3(0,-.27,.30),vec3(0,-.20,.56),.050))+.010*sin(q.z*40.)*.4,2.); add(length(q-vec3(0,.262,.450))-.015,12.); add(length(s-vec3(.036,.158,.515))-.011,12.);
  add(max(abs(length((q-vec3(0,.055,.385)).xy*vec2(1.,1.))-.090)-.014,abs(q.z-.385)-.024),13.); add(box(q-vec3(0,.145,.33),vec3(.060,.010,.065))*.8,13.); bush(p,vec3(.33,.31,.02),.055);
}
#elif KIND==31
void carp(vec3 p,float z,float L,float r0,float m){ vec3 q=p-vec3(.05,0.,z); float bb=box(q-vec3(L*.5+.05,0.,-.05),vec3(L*.5+.12,.10,.18)); if(bb>.12){ add(bb+.03,m); return; }
  q.z+=.16*q.x*q.x; q.y-=.04*sin(q.x*8.+z*5.)*q.x; float u=clamp(q.x/L,0.,1.),r=r0*(1.-.50*u*u),l=length(q.yz); add(max(l-r,abs(q.x-L*.5)-L*.5)*.6,m); add(max(abs(q.z)-r*.8-.070*clamp((q.x-L+.02)/.12,0.,1.),max(abs(q.x-L-.045)-.065,abs(q.y)-.010))*.6,m);
  add(max(length(q.xz-vec2(.085,.022))-.030,abs(q.y)-r-.006)*.6,2.); add(max(length(q.xz-vec2(.085,.022))-.014,abs(q.y)-r-.012)*.6,12.); add(max(max(l-r-.004,.40-abs(fract(q.x/.085)-.5))*.5,max(.18-q.x,q.x-L+.02)),2.); }
void model(vec3 p){                                                  // carp streamers on a tall pole
  plate(p,vec2(.30,.30),21.); rock(p,vec3(.10,.09,.02),vec3(.09,.08,.07)); rock(p,vec3(-.10,.08,.02),vec3(.08,.07,.06)); rock(p,vec3(.0,-.11,.02),vec3(.09,.08,.06)); add(cyl(p-vec3(0,0,1.10),.020,1.10),14.); add(length(p-vec3(0,0,2.22))-.045,14.);
  carp(p,2.00,.58,.096,12.); carp(p,1.66,.50,.084,13.); carp(p,1.36,.42,.072,7.);
}
#elif KIND==32
void ship(vec3 p,vec3 c,float L){ vec3 q=p-c; if(box(q-vec3(0,0,.5),vec3(L,.34,.62))>.2){ add(box(q-vec3(0,0,.5),vec3(L,.34,.62))+.05,4.); return; } float t=clamp(abs(q.x)/L,0.,1.),w=.26*sqrt(max(1.-pow(t,2.8),0.)),zt=.22+.16*t*t; float d=max(abs(q.y)-w*(.60+.40*clamp(q.z/.2,0.,1.)),max(q.z-zt,-q.z)); d=max(d,-max(abs(q.y)-w+.035,.11-q.z)); add(max(d,abs(q.x)-L)*.6,4.); add(max(max(abs(q.y)-w-.012,abs(q.z-zt+.03)-.014),abs(q.x)-L)*.6,3.);
  add(cyl(q-vec3(.04,0,.62),.018,.52),3.); float b=.05*(1.-pow(abs(q.z-.74)/.32,2.)); vec3 s=q-vec3(.06+b,0,.74); add(max(box(s,vec3(.007,.27,.30)),0.)*.7,2.); add(max(box(s,vec3(.011,.27,.30)),abs(rep(s.y,.18))-.006)*.7,3.); add(cap(q,vec3(.05,-.29,1.05),vec3(.05,.29,1.05),.012),3.); add(max(length(s.yz)-.085,abs(s.x)-.013)*.7,13.); walls(q,vec3(-.30*L/.6,0,.27),vec3(.10,.11,.10),4.,.12); add(box(q-vec3(-.30*L/.6,0,.385),vec3(.13,.14,.012)),3.); }
void model(vec3 p){                                                  // harbour: a stone quay, sheds, a sailing boat
  add(box(p-vec3(0,-.95,.005),vec3(1.44,.52,.012))-.010,23.); float al=p.x; vec3 k=p-vec3(0,-.40,.10); add((box(k,vec3(1.44,.10,.12))-.006+.012*smoothstep(.42,.5,abs(fract(al/.24)-.5))+.012*(fbm(p.xz*10.)-.5))*.85,5.);
  vec3 j=p-vec3(-.86,.36,.20); add(max(box(j,vec3(.22,.80,.016)),.012-abs(rep(j.y,.12)))*.9,4.); add(box(j+vec3(0,0,.03),vec3(.19,.78,.012)),3.); add(max(length(vec2(abs(j.x)-.205,repn(j.y,.38,2.)))-.030,abs(p.z-.15)-.19),3.);
  ship(p,vec3(.34,.42,.02),.68); vec3 s=p-vec3(.52,-.96,0); walls(s,vec3(0,0,.36),vec3(.72,.34,.30),LVL>1?2.:4.,.36); door(s,-.30,.345,.05,.20,.46); lattice(s,.30,.347,.42,.24,.11,.05); gable(s,.84,.50,.64,1.02,LVL>1?0:2);
  if(LVL>1){ vec3 t=p-vec3(-.92,-.96,0); add(box(t-vec3(0,0,.42),vec3(.24,.24,.42)),2.); add(box(vec3(abs(t.xy)-.24,t.z-.42),vec3(.020,.020,.42)),3.); shoji(t,0.,.247,.62,.13,.10); shoji(t.yxz,0.,.247,.62,.13,.10); hip(t,.38,.37,.86,.34,.07,0); chochin(p,vec3(-.62,-.62,.50),.055,13.); vec3 b=p-vec3(.52,1.08,.02); if(box(b,vec3(.4,.2,.2))<.3){ float u=clamp(abs(b.x)/.36,0.,1.),w=.13*sqrt(max(1.-pow(u,2.4),0.)); float d=max(abs(b.y)-w,max(b.z-.10-.07*u*u,-b.z)); add(max(max(d,-max(abs(b.y)-w+.026,.04-b.z)),abs(b.x)-.36)*.6,4.); } }
  else { vec3 b=p-vec3(-.92,-.90,0); for(float i=0.;i<4.;i++) add(cap(b,vec3(-.30+.20*i,-.10,0.),vec3(-.30+.20*i,-.10,.52),.016),3.); add(cap(b,vec3(-.34,-.10,.50),vec3(.34,-.10,.50),.014),3.); vec2 g=vec2(rep(b.x,.055),rep(b.z,.055)); add(max(min(abs(g.x),abs(g.y))-.004,max(abs(b.x)-.30,max(abs(b.y+.085-.03*sin(b.x*7.))-.005,abs(b.z-.31)-.18)))*.6,17.); }
  barrel(p,vec3(-.24,-.68,.01),.065); barrel(p,vec3(-.08,-.70,.01),.065); add(box(p-vec3(1.24,-.52,.29),vec3(.12,.09,.07)),14.); add(box(p-vec3(1.20,-.53,.43),vec3(.10,.08,.06)),14.); flag(p,vec3(-1.30,-.50,0.),1.05,13.);
}
#elif KIND==33
void model(vec3 p){                                                  // festival square: a drum tower with lanterns strung to four poles
  plate(p,vec2(1.42,1.42),23.); add(box(p-vec3(0,0,.04),vec3(.62,.62,.04))-.008,5.); vec3 a=p; a.xy=abs(a.xy); add(box(a-vec3(.40,.40,.86),vec3(.032,.032,.80)),13.); add(box(p-vec3(0,0,.80),vec3(.50,.50,.028)),4.); add(max(box(vec3(p.xy,p.z-.66),vec3(.47,.47,.11)),-box(vec3(p.xy,p.z-.66),vec3(.455,.455,.2)))*.8,mod(floor((a.x>a.y?p.y:p.x)/.118+.5),2.)<.5?13.:2.);
  float rl=min(abs(p.z-1.06),abs(p.z-.95))-.013; add(max(rl,abs(max(a.x,a.y)-.46)-.014),13.); { vec3 d=p-vec3(0,.02,1.08); add(cyl(d.xzy,.17,.17)-.012,3.); add(cyl(vec3(d.xz,abs(d.y)-.182),.155,.012),2.); add(box(vec3(abs(d.x)-.13,d.y,d.z+.14),vec3(.022,.12,.10)),4.); } hip(p,.66,.66,1.62,.44,.10,0); add(length(p-vec3(0,0,2.14))-.050,14.);
  for(float i=0.;i<4.;i++){ vec2 s=vec2(i<2.?1.:-1.,mod(i,2.)<1.?1.:-1.); vec3 e=vec3(s*1.24,1.20),b=vec3(s*.56,1.60); add(cap(p,vec3(s*1.24,0.),e,.022),3.); for(float k=0.;k<4.;k++){ float u=(k+.35)/4.; vec3 c=mix(b,e,u); c.z-=.16*sin(u*3.14)+.07; if(length(p-c)<.30) chochin(p,c,.058,mod(k,2.)<1.?13.:8.); } if(abs(dot(p.xy,vec2(-s.y,s.x)))<.2){ float u=clamp((dot(p.xy,s)*.5-.56)/.68,0.,1.); vec3 c=mix(b,e,u); c.z-=.16*sin(u*3.14); add((length(p-c)-.007)*.7,3.); } }
  steps(p,0.,.62,.16,.08,2.); bench(p,vec3(-.82,.90,0.),.22,4.); bench(p,vec3(.84,.90,0.),.22,4.); flag(p,vec3(-.62,1.30,0.),1.00,7.); flag(p,vec3(.58,1.30,0.),1.00,13.); barrel(p,vec3(1.12,.20,.01),.07); barrel(p,vec3(1.16,.02,.01),.07);
}
#elif KIND==34
void keep(vec3 p){                                                  // small castle: a white keep on a leaning stone base
  plate(p,vec2(1.42,1.42),23.); float bh=.44+.08*float(LVL),N=float(LVL)+(KIND==34?2.:1.),NS=KIND==34?.092:.115; vec2 a=abs(p.xy); float m=max(a.x,a.y),al=a.x>a.y?p.y:p.x; float zz=clamp(p.z/bh,0.,1.),row=floor(p.z/.105);
  float jt=.016*smoothstep(.38,.5,abs(fract(p.z/.105)-.5))+.016*smoothstep(.40,.5,abs(fract(al/.19+.5*mod(row,2.)+.18*sin(row*7.))-.5)); add(max((m-(1.02-.25*pow(zz,.62))+jt+.012*(fbm(vec2(al,p.z)*9.)-.5))*.80,p.z-bh),5.);
  steps(p,0.,.72,.20,bh,7.); add(box(p-vec3(0,0,bh),vec3(.76,.76,.020)),5.); float pz=bh,ez=bh;
  for(float i=0.;i<N;i++){ vec2 w=vec2(.70,.60)-NS*i; ez=bh+.46+.62*i; float hz=(ez-pz)*.5+.03; vec3 q=p-vec3(0,0,(ez+pz)*.5); float bb=max(abs(q.z)-1.05,max(a.x,a.y)-w.x-.35); if(bb>.2){ add(bb,2.); pz=ez; continue; }
    add(box(q,vec3(w,hz)),2.); add(box(p-vec3(0,0,ez-.305),vec3(w+.010,.014)),3.); float n=i>1.?1.:2.,sp=i>1.?.25:i>0.?.23:.27; float zw=ez-.215;
    add(box(vec3(repn(p.x,sp,n),a.y-w.y,p.z-zw),vec3(.070,.010,.056)),12.); add(max(box(vec3(rep(p.x,.035),a.y-w.y-.010,p.z-zw),vec3(.008,.008,.056)),abs(repn(p.x,sp,n))-.070),4.); add(box(vec3(a.x-w.x,repn(p.y,sp,n),p.z-zw),vec3(.010,.070,.056)),12.); add(max(box(vec3(a.x-w.x-.010,rep(p.y,.035),p.z-zw),vec3(.008,.008,.056)),abs(repn(p.y,sp,n))-.070),4.);
    if(i<N-.5&&i<N-1.) hip(p,w.x+.16,w.y+.16,ez,.24,.09,0); else irimoya(p,w.x+.19,w.y+.19,ez,.50,.11,0); pz=ez; }
  { float gz=bh+.52; vec3 g=p-vec3(0,.60,gz); add(max(box(g-vec3(0,.0,.13),vec3(.24,.10,.14)),(g.z-.24+.86*abs(g.x))*.75),2.); add(box(g-vec3(0,.105,.10),vec3(.035,.010,.045)),12.); gable(vec3(g.y+.06,g.x,g.z),.21,.33,-.01,.29,0); }      // a gable over the entrance
  door(p,0.,.606,bh,.13,.26); float tw=N-1.,tz=ez+.50*1.12+.150,gl=(.70-NS*tw+.19)-(.60-NS*tw+.19)*.50; { vec3 f=p-vec3(0,0,tz); f.x=abs(f.x)-gl+.045; add(cap(f,vec3(.01,0,-.02),vec3(.012,0,.080),.034)*.8,14.); add(cap(f,vec3(.012,0,.080),vec3(-.045,0,.150),.017)*.8,14.); }     // golden fish on the ridge
  toroAt(p,vec3(-.50,1.24,0.),.66); toroAt(p,vec3(.50,1.24,0.),.66); if(LVL>1){ for(float i=-1.;i<2.;i+=2.){ vec3 t=p-vec3(1.16*i,1.10,0.); add(box(t-vec3(0,0,.20),vec3(.17,.17,.20)),2.); add(box(t-vec3(0,0,.08),vec3(.18,.18,.08)),5.); add(box(vec3(abs(t.x)-.0,abs(t.y)-.172,t.z-.28),vec3(.05,.006,.035)),12.); add(box(vec3(abs(t.x)-.172,t.y,t.z-.28),vec3(.006,.05,.035)),12.); hip(t,.27,.27,.40,.20,.05,0); } }
  if(LVL>2){ flag(p,vec3(-.82,1.32,0.),1.05,13.); flag(p,vec3(.74,1.32,0.),1.05,13.); } rock(p,vec3(1.22,.30,0.),vec3(.12,.10,.09)); bush(p,vec3(1.20,-.10,.03),.13); bush(p,vec3(-1.20,.52,.03),.11);
}
void model(vec3 p){                                                  // great castle: a taller keep inside a white wall
  add(box(p-vec3(0,0,.005),vec3(1.94,1.94,.012))-.012,23.); { vec3 q=(p+vec3(0,.10,0))/1.16; vec2 k=R; R=vec2(9.,0.); keep(q); R.x*=1.16; if(k.x<R.x) R=k; }
  vec2 a=abs(p.xy); float m=max(a.x,a.y),al=a.x>a.y?p.y:p.x; float gate=(p.y>0.&&a.y>a.x)?a.x-.30:1.; float w=max(abs(m-1.82)-.055,-gate-.0); if(gate<0.) w=max(w,-gate);
  if(gate>0.){ add((max(abs(m-1.82)-.085,p.z-.18)+.012*smoothstep(.40,.5,abs(fract(al/.20)-.5))+.010*(fbm(vec2(al,p.z)*9.)-.5))*.8,5.); add(max(abs(m-1.82)-.050,p.z-.46)*.95,2.); add((max(abs(m-1.82)-.125,abs(p.z-.50+.45*abs(m-1.82))-.028)-.008*cos(al*75.))*.7,1.); add(max(max(abs(m-1.875),abs(rep(al,.34))-.020)-.004,abs(p.z-.33)-.045)*.8,12.); }
  { vec3 g=p-vec3(0,1.82,0); vec3 b=g; b.x=abs(b.x); add(box(b-vec3(.30,0,.36),vec3(.045,.060,.36)),3.); add(box(g-vec3(0,0,.70),vec3(.42,.055,.045)),3.); add(box(b-vec3(.13,.0,.30),vec3(.125,.018,.28)),6.); gable(g,.50,.24,.78,1.00,0); }
  for(float i=0.;i<4.;i++){ vec2 s=vec2(i<2.?1.:-1.,mod(i,2.)<1.?1.:-1.); if(LVL<2&&i!=0.&&i!=2.) continue; vec3 t=p-vec3(s*1.74,0.); add(box(t-vec3(0,0,.12),vec3(.23,.23,.12))-.004,5.); add(box(t-vec3(0,0,.48),vec3(.20,.20,.28)),2.); vec2 f=abs(t.xy); add(box(vec3(f.x-.202,f.y,t.z-.56),vec3(.006,.07,.04)),12.); add(box(vec3(f.x,f.y-.202,t.z-.56),vec3(.07,.006,.04)),12.); hip(t,.32,.31,.74,.28,.06,0); if(LVL>2){ add(box(t-vec3(0,0,1.02),vec3(.13,.13,.12)),2.); hip(t,.24,.23,1.12,.24,.05,0); } }
  bush(p,vec3(1.40,.10,.02),.13); bush(p,vec3(-1.42,.62,.02),.12); bush(p,vec3(-1.40,-.30,.02),.10); chochin(p,vec3(-.42,1.94,.52),.062,13.); chochin(p,vec3(.42,1.94,.52),.062,13.); if(LVL>1){ flag(p,vec3(-.72,1.62,0.),1.15,13.); flag(p,vec3(.72,1.62,0.),1.15,13.); }
}
#elif KIND==35
void pot(vec3 p,vec3 c,float r,float m){ vec3 q=p-c-vec3(0,0,r); if(length(q)>r*2.6){ add(length(q)-r*2.,m); return; } float l=length(q.xy),w=r*(.98-.30*pow(abs(q.z+.1*r)/r,2.2)); add(max(l-w,abs(q.z)-r)*.7,m); add((length(vec2(l-r*.62,q.z-r))-r*.13)*.8,m); add(cyl(q-vec3(0,0,r*.98),r*.52,r*.06),12.); }
void model(vec3 p){                                                  // pottery: a climbing kiln, one clay chamber above the other, and the potter's house
  plate(p,vec2(.94,.94),21.); float N=LVL==1?3.:4.,X=-.44;
  for(float i=0.;i<N;i++){ float y=.44-.33*i,z0=.05+.095*i; vec3 c=p-vec3(X,y,z0); if(box(c,vec3(.42,.26,.45))>.2){ add(box(c,vec3(.42,.26,.45))+.04,21.); continue; }
    vec3 q=c/vec3(.33,.205,.32); float br=.030*smoothstep(.40,.5,abs(fract(c.z/.062)-.5)); float k0=length(q),k1=length(q/vec3(.33,.205,.32)); add(max(k0*(k0-1.)/max(k1,.001)+(br+.07*(fbm(vec2(p.x*9.+p.y*5.,p.z*11.))-.5))*.195,-p.z)*.85,21.);
    add(max(length((c-vec3(.300,0.,.065))*vec3(1.,1.,.75))-.062,-c.z),12.); add(box(c-vec3(.352,0.,.012),vec3(.020,.085,.016)),5.); }
  { vec3 m=p-vec3(X,.655,.05); add(max(length(m*vec3(1.,1.,.72))-.115,-m.z),12.); add(max(abs(length(m.xz*vec2(1.,.72))-.115)-.024,max(abs(m.y)-.035,-m.z))*.7,5.); add((length((m-vec3(0,.075,.035))*vec3(1.,1.,.8))-.055+.03*vn(p.xz*40.))*.6,20.); }
  { float y=.44-.33*N+.10,H=LVL==1?1.05:LVL==2?1.30:1.55; vec3 h=p-vec3(X,y,0); add(max(max(abs(h.x),abs(h.y))-.105+.028*h.z/H-.005*smoothstep(.3,.5,abs(fract(h.z/.075)-.5)),abs(h.z-H*.5)-H*.5)*.85,6.); add(box(h-vec3(0,0,H),vec3(.100,.100,.026)),5.); add(box(h-vec3(0,0,H+.02),vec3(.052,.052,.026)),12.); }
  vec3 k=p-vec3(.46,-.44,0); float e=LVL>2?.34:0.; walls(k,vec3(0,0,.29+e*.5),vec3(.36,.36,.27+e*.5),LVL>1?2.:4.,.24); door(k,-.12,.365,.03,.11,.40); noren(k,-.12,.405,.45,.105,.06,LVL>1?7.:14.); shoji(k,.17,.367,.32,.11,.10); shoji(k.yxz,0.,.367,.33,.20,.10); if(LVL>2){ pent(k,.44,.35,.52,.60,.51,0); shoji(k,0.,.367,.76,.24,.07); shoji(k.yxz,0.,.367,.76,.22,.07); }
  gable(k,.46,.50,.58+e,.90+e,LVL==1?2:LVL==2?1:0);
  { vec3 s=p-vec3(.44,.32,0); vec3 a=s; a.x=abs(a.x)-.34; add(box(a-vec3(0,0,.21),vec3(.016,.075,.21)),3.); float n=LVL>1?3.:2.; float iz=clamp(floor((s.z-.03)/.165),0.,n-1.),z=.06+.165*iz; add(box(s-vec3(0,0,z-.014),vec3(.36,.085,.010)),4.); float ix=clamp(floor(s.x/.13+.5),-2.,2.),r=.050+.012*h1(vec2(ix,iz)); pot(s,vec3(ix*.13,0.,z),r,mod(ix+iz*2.+9.,3.)<1.?7.:mod(ix+iz*2.+9.,3.)<2.?2.:14.); }
  pot(p,vec3(.24,.72,.01),.105,14.); pot(p,vec3(.50,.76,.01),.080,7.); if(LVL>1){ pot(p,vec3(.74,.70,.01),.125,4.); pot(p,vec3(.03,.80,.01),.060,2.); }
  for(float i=0.;i<3.;i++) for(float j=0.;j<3.-i;j++) add(cap(p,vec3(.80,-.02+.075*j+.037*i,.045+.065*i),vec3(.93,-.02+.075*j+.037*i,.045+.065*i),.034),4.);
  if(LVL>2){ flag(p,vec3(-.02,.62,0.),1.0,7.); chochin(k,vec3(.10,.50,.42),.050,8.); }
}
#elif KIND==36
void model(vec3 p){                                                  // watermill: it stands in the shallows, the wheel on the river side
  float e=LVL==1?0.:LVL==2?.10:.46; vec3 c=p-vec3(-.02,-.24,0); float al=abs(c.x)/.82>abs(c.y)/.62?c.y:c.x,row=floor(p.z/.10);
  add((box(c-vec3(0,0,.13),vec3(.80-.10*p.z,.60-.10*p.z,.13))-.010+.014*smoothstep(.38,.5,abs(fract(p.z/.10)-.5))+.014*smoothstep(.40,.5,abs(fract(al/.21+.5*mod(row,2.))-.5))+.012*(fbm(vec2(al,p.z)*9.)-.5))*.8,5.);
  walls(c,vec3(0,0,.54+e*.5),vec3(.68,.48,.27+e*.5),LVL>1?2.:4.,.30); add(box(c-vec3(0,.487,.36),vec3(.66,.010,.09)),4.); add(box(c-vec3(.687,0,.36),vec3(.010,.46,.09)),4.);
  shoji(c,.40,.487,.60,.17,.10); door(c.yxz,.10,.685,.27,.13,.42); noren(c.yxz,.10,.730,.70,.125,.06,LVL>1?7.:14.); if(LVL>2){ pent(c,.78,.47,.66,.82,.72,2); shoji(c,-.34,.487,1.02,.20,.09); shoji(c,.34,.487,1.02,.20,.09); shoji(c.yxz,0.,.687,1.02,.28,.09); }
  gable(c,.84,.66,.82+e,1.30+e,LVL==1?2:1);
  { vec3 w=p-vec3(-.32,.50,.40); float R0=LVL==1?.44:.50,l=length(w.xz),y=w.y; float bb=max(l-R0-.08,abs(y)-.16); if(bb>.15) add(bb+.03,4.); else {
      add(max(abs(l-R0+.05)-.026,abs(abs(y)-.085)-.013)*.85,4.); add(max(abs(l-R0+.12)-.012,abs(y)-.085)*.85,3.); float n=12.,an=atan(w.z,w.x)+WHEEL,a0=(floor(an/6.28318*n+.5))*6.28318/n-WHEEL; vec2 u=vec2(cos(a0),sin(a0)); vec2 q=vec2(dot(w.xz,u),dot(w.xz,vec2(-u.y,u.x)));
      add(box(vec3(q.x-R0+.035,q.y,y),vec3(.075,.009,.092))*.85,4.); float a1=(floor(an/6.28318*6.+.5))*6.28318/6.-WHEEL; vec2 v=vec2(cos(a1),sin(a1)); vec2 s=vec2(dot(w.xz,v),dot(w.xz,vec2(-v.y,v.x))); add(box(vec3(s.x-R0*.5,s.y,abs(y)-.085),vec3(R0*.46,.015,.011))*.85,3.); add(cyl(w.xzy,.060,.13),3.); add(cyl(w.xzy,.026,.20),5.); }
    vec3 b=p-vec3(-.32,.72,.20); b.x=abs(b.x)-.10; add(cap(b,vec3(.09,0.,-.22),vec3(-.07,0.,.20),.024),3.); }
  { float z=LVL==1?.93:1.00; vec3 f=p-vec3(.36,.52,z); add(max(max(abs(f.y)-.085,abs(f.z)-.045)*1.,-max(abs(f.y)-.062,-f.z-.028))+step(.56,abs(f.x))*.2,4.); add(box(f-vec3(0,0,-.002),vec3(.56,.060,.022)),18.); vec3 g=p-vec3(.36,.52,0); g.x=abs(g.x-.12)-.36; g.y=abs(g.y)-.075; add(cap(g,vec3(0.,.03,0.),vec3(0.,0.,z+.03),.020),3.); add(cap(g,vec3(0.,-.09,z-.06),vec3(0.,.03,z-.06),.014),3.); }
  for(float i=0.;i<(LVL>1?3.:2.);i++){ vec3 b=p-vec3(.745,-.62+.02*i,.34)-vec3(0.,.0+.16*mod(i,2.),i>1.5?.15:0.); add((length(b*vec3(1.,.95,.85))-.082+.012*vn(b.yz*50.))*.7,17.); }
  rock(p,vec3(.78,.40,.0),vec3(.13,.10,.10)); rock(p,vec3(-.86,.32,.0),vec3(.11,.10,.09)); rock(p,vec3(.10,.74,.0),vec3(.09,.07,.06)); if(LVL>2) chochin(p,vec3(.80,.12,.62),.055,8.);
}
#elif KIND==37
void model(vec3 p){                                                  // hot spring inn: two wings round a steaming pool of rocks
  plate(p,vec2(1.42,1.42),23.); float e=LVL==1?0.:LVL==2?.46:.50; vec3 h=p-vec3(-.12,-.74,0);
  add(box(h-vec3(0,0,.05),vec3(1.16,.60,.05))-.006,5.); walls(h,vec3(0,0,.42+e*.5),vec3(1.04,.50,.32+e*.5),2.,.35); door(h,.10,.505,.10,.20,.46); noren(h,.10,.56,.60,.22,.09,13.); shoji(h,-.62,.507,.40,.26,.17); shoji(h,.70,.507,.40,.24,.17); shoji(h.yxz,0.,1.045,.40,.32,.15);
  if(LVL>1){ pent(h,1.14,.49,.72,.80,.69,0); shoji(h,-.58,.507,1.00,.32,.11); shoji(h,.12,.507,1.00,.26,.11); shoji(h,.72,.507,1.00,.24,.11); shoji(h.yxz,0.,1.045,1.00,.32,.11); add(box(h-vec3(0,.60,.93),vec3(1.06,.012,.012)),13.); add(max(box(vec3(rep(h.x,.10),h.y-.60,h.z-.87),vec3(.008,.008,.07)),abs(h.x)-1.06),13.); }
  irimoya(h,1.26,.72,.76+e,.62,.10,0); if(LVL>2){ vec3 t=h-vec3(.10,0.,1.72); add(box(t,vec3(.34,.24,.20)),2.); shoji(t,0.,.245,.02,.24,.10); shoji(t.yxz,0.,.345,.02,.15,.10); hip(t,.52,.42,.20,.32,.09,0); }
  vec3 w=p-vec3(-.98,.44,0); add(box(w-vec3(0,0,.05),vec3(.38,.72,.05))-.006,5.); walls(w,vec3(0,0,.38),vec3(.30,.62,.28),LVL>1?2.:4.,.31); shoji(w.yxz,-.26,.305,.38,.22,.15); shoji(w.yxz,.30,.305,.38,.22,.15); shoji(w,0.,.625,.38,.18,.13); irimoya(vec3(w.y,w.x,w.z),.80,.50,.68,.46,.08,0);
  { vec2 q=p.xy-vec2(.42,.60); float an=atan(q.y,q.x),l=length(q*vec2(1.,1.18)),r=.60+.06*sin(an*3.+.6)+.04*sin(an*5.+2.); add(max(l-r,p.z-.075),18.); float n=15.,id=floor(an/6.2832*n+.5),a0=id*6.2832/n,rr=.66+.06*sin(a0*3.+.6)+.04*sin(a0*5.+2.); vec2 c=vec2(cos(a0),sin(a0)/1.18)*rr+vec2(.42,.60); float s=h1(vec2(id,5.)); rock(p,vec3(c,.03),vec3(.085+.075*s,.080+.050*s,.080+.12*s*s));
    rock(p,vec3(.86,.10,.06),vec3(.20,.16,.30)); rock(p,vec3(1.02,.26,.03),vec3(.13,.12,.16)); for(float i=0.;i<(LVL>1?3.:2.);i++){ vec3 b=p-vec3(i<.5?.22:i<1.5?.62:.40,i<.5?.52:i<1.5?.66:.86,.125); add(length(b*vec3(1.,1.,.88))-.052,14.); add(max(length(b*vec3(1.,1.,.88))-.056,-(b.z-.006)),i==1.?2.:12.); add(box(b-vec3(0,0,.062),vec3(.040,.030,.010))-.006,2.); } }
  { vec2 a=p.xy; float d=abs(p.x-1.34),al=p.y; if(abs(p.y-1.34)<d){ d=abs(p.y-1.34); al=p.x; } float in1=max(max(-a.x-(-.30),-a.y-(-(-.20))),max(a.x,a.y)-1.37); add(max(max(max(d-.012,abs(rep(al,.062))-.022),in1),p.z-.40-.02*h1(vec2(floor(al/.062+.5),2.)))*.8,14.); add(max(max(d-.024,min(abs(p.z-.31),abs(p.z-.13))-.014),in1),3.); }
  toroAt(p,vec3(-.34,.98,.0),.66); for(float i=0.;i<5.;i++) add(cyl(p-vec3(-.02+.03*sin(i*7.),.02+.21*i-.02*i,.02),.085,.016)-.006,5.); bush(p,vec3(1.18,-.12,.03),.13); chochin(h,vec3(-.22,.66,.52),.060,13.); chochin(h,vec3(.42,.66,.52),.060,13.); if(LVL>1){ flag(p,vec3(-.52,1.26,0.),1.05,13.); bush(p,vec3(-.56,1.16,.02),.10); } if(LVL>2) flag(p,vec3(-.22,1.30,0.),1.05,7.);
}
#elif KIND==38
void model(vec3 p){                                                  // lantern maker: paper lanterns drying on a rack before the shop
  plate(p,vec2(.94,.94),21.); float e=LVL==1?0.:LVL==2?.14:.48; vec3 c=p+vec3(.02,.26,0);
  add(box(c-vec3(0,0,.04),vec3(.82,.56,.04))-.006,5.); walls(c,vec3(0,0,.38+e*.5),vec3(.76,.50,.32+e*.5),2.,.38); door(c,-.02,.505,.08,.26,.50); noren(c,-.02,.56,.60,.28,.09,14.); lattice(c,-.53,.507,.38,.17,.16,.045); lattice(c,.52,.507,.38,.17,.16,.045); shoji(c.yxz,0.,.765,.40,.26,.14);
  if(LVL>2){ pent(c,.86,.49,.72,.76,.66,0); shoji(c,-.36,.507,.98,.26,.10); shoji(c,.36,.507,.98,.26,.10); shoji(c.yxz,0.,.765,.98,.28,.10); }
  if(LVL==1) gable(c,.88,.68,.72,1.14,2); else irimoya(c,.94,.70,.74+e,.56,.09,0);
  { vec3 r=p-vec3(-.04,.62,0); vec3 a=r; a.x=abs(a.x)-.74; add(cyl(a-vec3(0,0,.33),.020,.33),3.); add(cap(r,vec3(-.82,0,.64),vec3(.82,0,.64),.016),4.); if(LVL>1) add(cap(r,vec3(-.78,0,.34),vec3(.78,0,.34),.012),4.);
    float i=clamp(floor(r.x/.235+.5),-2.,2.),m=mod(i+6.,3.); vec3 q=vec3(r.x-.235*i,r.y,r.z); chochin(q,vec3(0.,0.,.49),.076,m<1.?13.:m<2.?8.:2.); if(LVL>1) chochin(q,vec3(0.,.012,.215),.066,m<1.?8.:m<2.?13.:14.); }
  if(LVL>2){ chochin(p,vec3(.80,.36,.42),.155,13.); add(box(p-vec3(.80,.18,.44),vec3(.018,.018,.44)),3.); add(cap(p,vec3(.80,.16,.80),vec3(.80,.40,.80),.018),3.); } bench(p,vec3(-.30,.84,0.),.20,4.); { vec3 q=p-vec3(.20,.84,.0); add(max(abs(length(q.xz-vec2(0,.085))-.075)-.007,abs(q.y)-.06)*.8,14.); } barrel(p,vec3(.52,.82,.01),.050);
}
#elif KIND==39
void model(vec3 p){                                                  // samurai house: black boards, a long gatehouse, a yard to train in
  plate(p,vec2(1.44,1.44),23.); vec2 a=abs(p.xy); float rw=max(a.x,a.y),al=a.x>a.y?p.y:p.x,gp=-max(abs(p.x)-.74,.9-p.y);
  add(max(max(abs(rw-1.36)-.050,p.z-.30)+.006*smoothstep(.36,.5,abs(fract(al/.09)-.5)),gp),3.); add(max(max(abs(rw-1.36)-.042,abs(p.z-.38)-.09),gp),2.);
  { float zc=.55-abs(rw-1.36)*.62; add(max(max((p.z-zc-.012*cos(al*75.))*.72,max(-(p.z-zc+.05)*.8,abs(rw-1.36)-.125)),gp),1.); }
  { vec3 g=p-vec3(0,1.22,0); walls(g,vec3(-.52,0,.32),vec3(.22,.17,.30),3.,.22); walls(g,vec3(.52,0,.32),vec3(.22,.17,.30),3.,.22); add(box(g-vec3(0,0,.60),vec3(.76,.17,.07)),3.); lattice(g,-.52,.177,.40,.12,.07,.035); lattice(g,.52,.177,.40,.12,.07,.035); vec3 b=g; b.x=abs(b.x); add(box(b-vec3(.155,-.04,.27),vec3(.135,.016,.26)),4.); add(box(vec3(b.x-.155,b.y+.02,rep(b.z,.17)),vec3(.135,.010,.012))+step(.5,b.z),3.); gable(g,.92,.32,.68,.98,0); }
  float e=LVL>2?.50:0.; vec3 h=p-vec3(-.22,-.42,0); add(box(h-vec3(0,0,.07),vec3(.98,.74,.05)),3.); walls(h,vec3(0,0,.40),vec3(.84,.60,.30),2.,.42); add(box(h-vec3(0,.61,.22),vec3(.82,.010,.10)),3.); shoji(h,-.42,.607,.42,.32,.15); shoji(h,.42,.607,.42,.32,.15); shoji(h.yxz,0.,.847,.40,.40,.16);
  if(LVL>2){ hip(h,1.12,.88,.72,.32,.10,0); walls(h,vec3(0,0,1.12),vec3(.58,.40,.18),2.,.29); lattice(h,0.,.407,1.12,.40,.09,.045); lattice(h.yxz,0.,.587,1.12,.26,.09,.045); irimoya(h,.88,.66,1.30,.52,.10,0); } else irimoya(h,1.12,.88,.72,.66,.12,0);
  if(LVL>1){ vec3 k=p-vec3(1.00,.12,0); walls(k,vec3(0,0,.30),vec3(.24,.56,.28),3.,.28); lattice(k.yxz,0.,.247,.34,.42,.12,.05); door(k,0.,.565,.04,.12,.40); gable(vec3(k.y,k.x,k.z),.68,.38,.58,.86,0); }
  { vec3 r=p-vec3(-.95,.62,0); vec3 b=r; b.x=abs(b.x)-.16; add(box(b-vec3(0,0,.17),vec3(.014,.030,.17)),3.); add(box(r-vec3(0,0,.30),vec3(.20,.012,.014)),4.); for(float i=0.;i<4.;i++) add(cap(r,vec3(-.12+.08*i,.05,.0),vec3(-.12+.08*i,-.01,.52),.010),i<2.?4.:14.); }
  { vec3 d=p-vec3(-.45,.72,0); add(cyl(d-vec3(0,0,.17),.022,.17),4.); add(cyl(d-vec3(0,0,.29),.060,.085)-.008,17.); add(cap(d,vec3(-.14,0,.33),vec3(.14,0,.33),.016),4.); }
  flag(p,vec3(-.98,1.52,0.),1.10,7.); flag(p,vec3(.98,1.52,0.),1.10,7.); if(LVL>2){ flag(p,vec3(-1.24,1.52,0.),1.20,13.); flag(p,vec3(1.24,1.52,0.),1.20,13.); } toroAt(p,vec3(.42,.66,.02),.56); rock(p,vec3(.70,.86,.02),vec3(.12,.10,.10));
}
#elif KIND==40
void model(vec3 p){                                                  // stone garden: raked sand, islands of rock, a wall on two sides
  add(box(p-vec3(0,0,.015),vec3(1.40,1.40,.015)),23.); vec2 a=abs(p.xy); add(max(abs(max(a.x,a.y)-1.41)-.030,p.z-.060)-.004,5.);
  { float w=min(abs(p.x+1.34),abs(p.y+1.34)),al=abs(p.x+1.34)<abs(p.y+1.34)?p.y:p.x,ed=max(a.x,a.y)-1.40; add(max(max(w-.040,ed),p.z-.42),21.); add(max(max(w-.048,ed),p.z-.10),5.); float zc=.52-w*.62; add(max(max((p.z-zc-.012*cos(al*75.))*.72,-(p.z-zc+.05)*.8),max(w-.13,ed)),1.); }
  rock(p,vec3(-.10,-.24,.12),vec3(.17,.13,.42)); rock(p,vec3(.12,-.14,.05),vec3(.14,.11,.18)); rock(p,vec3(-.28,-.08,.03),vec3(.12,.09,.10)); bush(p,vec3(-.02,.02,.0),.07);
  rock(p,vec3(.46,.46,.05),vec3(.17,.13,.16)); rock(p,vec3(.60,.56,.02),vec3(.09,.07,.07)); bush(p,vec3(.34,.56,.0),.06);
  rock(p,vec3(-.86,.62,.06),vec3(.13,.11,.24)); rock(p,vec3(-.72,.74,.02),vec3(.10,.08,.08)); rock(p,vec3(.88,-.72,.06),vec3(.15,.12,.20)); rock(p,vec3(1.02,-.58,.02),vec3(.08,.07,.07)); bush(p,vec3(-.98,.76,.0),.08);
  for(float i=0.;i<7.;i++) add(cyl(p-vec3(-1.12+.22*i,1.12+.05*sin(i*4.),.03),.085,.014)-.006,5.);
  if(LVL>1){ vec3 k=p-vec3(-.80,-.86,0); add(box(k-vec3(0,0,.12),vec3(.42,.36,.028)),4.); vec3 b=k; b.xy=abs(b.xy); add(box(b-vec3(.36,.30,.34),vec3(.022,.022,.34)),3.); shoji(k,.0,-.30,.36,.34,.19); hip(k,.58,.52,.66,.40,.09,3); toroAt(p,vec3(1.06,.96,.02),.62); toroAt(p,vec3(-.22,-1.06,.02),.62); }
}
#elif KIND==41
void model(vec3 p){                                                  // drum tower: it tells the town the hour
  plate(p,vec2(.94,.94),23.); vec2 f=abs(p.xy); float al=f.x>f.y?p.y:p.x,row=floor(p.z/.10); if(f.y>f.x) f=f.yx; float B=.30,T=LVL>1?1.62:1.18;
  add((max(f.x-(.74-.16*p.z),p.z-B)+.014*smoothstep(.38,.5,abs(fract(p.z/.10)-.5))+.014*smoothstep(.40,.5,abs(fract(al/.19+.5*mod(row,2.))-.5))+.012*(fbm(vec2(al,p.z)*9.)-.5))*.8,5.); steps(p,0.,.68,.15,B,4.);
  { float w=.54-.115*(p.z-B); add(max((f.x-w)*.95+.010*smoothstep(.30,.5,abs(fract((p.z-B)/.095)-.5)),abs(p.z-(B+T)*.5)-(T-B)*.5),3.); add(max(abs(f.x-w)-.022,max(abs(f.y-w*.98)-.026,abs(p.z-(B+T)*.5)-(T-B)*.5)),4.); door(p,0.,.548,B,.11,.34); if(LVL>1) lattice(p,0.,.455,1.16,.14,.07,.04); lattice(p.yxz,0.,LVL>1?.460:.49,LVL>1?1.10:.84,.14,.07,.04); }
  { float z=p.z-T; add(box(vec3(f.xy,z-.02),vec3(.58,.58,.026)),4.); float rl=abs(f.x-.55); add(max(rl-.013,min(abs(z-.24),abs(z-.14))-.013),13.); add(max(max(rl-.014,abs(rep(f.y,.183))-.014),abs(z-.13)-.12),13.); add(box(vec3(f.xy-.44,z-.42),vec3(.030,.030,.40)),13.); add(box(vec3(f.x-.44,f.y,z-.79),vec3(.028,.46,.030)),13.);
    vec3 d=p-vec3(0.,.04,T+.34); add((cyl(d.xzy,.225-.18*d.y*d.y,.20)-.010)*.9,4.); add(cyl(vec3(d.xz,abs(d.y)-.212),.200,.012),2.); add(max(abs(length(vec2(length(d.xz)-.206,abs(d.y)-.190))-.010),0.)-.004,3.); add(max(length(d.xz)-.055,abs(d.y-.226)-.003),13.); add(box(vec3(abs(d.x)-.15,d.y,d.z+.24),vec3(.022,.16,.07)),3.); }
  hip(p,.70,.70,T+.84,.44,.12,0); add(length(p-vec3(0,0,T+1.36))-.050,14.); toroAt(p,vec3(-.62,.80,.0),.50); if(LVL>1){ toroAt(p,vec3(.62,.80,.0),.50); flag(p,vec3(-.86,.50,0.),1.05,13.); flag(p,vec3(.86,.46,0.),1.05,13.); }
}
#elif KIND==42
void model(vec3 p){                                                  // moon bridge pond: with its reflection the bridge makes a full circle
  plate(p,vec2(1.42,1.42),25.); float an=atan(p.y,p.x),l=length(p.xy*vec2(1.,1.10)),r=1.16+.08*sin(an*3.+1.)+.06*sin(an*5.); add(max(l-r,p.z-.030),18.);
  float n=26.,id=floor(an/6.2832*n+.5),a0=id*6.2832/n,rr=1.22+.08*sin(a0*3.+1.)+.06*sin(a0*5.); vec2 c=vec2(cos(a0),sin(a0)/1.10)*rr; float h=h1(vec2(id,3.)); if(abs(c.y-.05)>.30) rock(p,vec3(c,.02),vec3(.065+.080*h,.060+.055*h,.040+.10*h*h));
  { vec3 q=p-vec3(0.,.05,0.); float R0=1.02,l2=length(vec2(q.x,q.z+.30)),e=max(-q.z,abs(q.x)-1.04),st=.012*smoothstep(.40,.5,abs(fract(atan(q.z+.30,q.x)*9.)-.5)); add(max(max(abs(l2-R0+.05)-.055+st,abs(q.y)-.25)*.9,e),5.); float sy=abs(abs(q.y)-.235); add(max(max(sy-.020,abs(l2-R0-.21)-.018)*.9,e),13.); add(max(max(sy-.012,abs(l2-R0-.10)-.010)*.9,e),13.); float ps=atan(q.z+.30,q.x),pk=(floor(ps/.262)+.5)*.262; vec2 u=vec2(cos(pk),sin(pk)); add(max(max(max(abs(dot(vec2(q.x,q.z+.30),vec2(-u.y,u.x)))-.020,sy-.022),abs(l2-R0-.11)-.13)*.9,e),13.); add(max(length(vec3(dot(vec2(q.x,q.z+.30),vec2(-u.y,u.x)),sy,l2-R0-.265))-.030,e),14.); }
  for(float i=0.;i<7.;i++){ vec2 q=p.xy-vec2(-.45+.14*mod(i*2.,5.),.78-.09*mod(i*3.,4.)); add(max(length(q)-.062-.008*mod(i,3.),abs(p.z-.036)-.004)+.03*step(.96,cos(atan(q.y,q.x)-i)),16.); if(mod(i,3.)<1.) add((length((p-vec3(p.xy-q,.060))*vec3(1.,1.,1.2))-.028)*.8,2.); }
  for(float i=0.;i<3.;i++){ vec3 q=p-vec3(.20+.22*i,.62-.10*i,.030); float s=.03*sin(q.x*20.+i*2.); add((length(vec3(q.x,(q.y-s)*2.6,q.z*4.))-.095)*.32,i==1.?2.:13.); }
  bush(p,vec3(.92,.88,.02),.11); bush(p,vec3(1.06,.78,.02),.08); bush(p,vec3(-1.0,.94,.02),.12);
  toroAt(p,vec3(-1.10,-.62,0.),.66); bush(p,vec3(1.16,-.74,.02),.13); if(LVL>1){ vec3 k=p-vec3(.72,-1.02,0); add(box(k-vec3(0,0,.09),vec3(.36,.30,.026)),4.); vec3 b=k; b.xy=abs(b.xy); add(box(b-vec3(.31,.25,.34),vec3(.020,.020,.32)),13.); add(box(vec3(b.x,b.y-.26,b.z-.24),vec3(.31,.012,.014)),13.); hip(k,.50,.44,.64,.36,.09,3); add(length(k-vec3(0,0,1.06))-.036,14.); toroAt(p,vec3(1.16,.32,0.),.62); }
}
#elif KIND==43
void model(vec3 p){                                                  // noble's villa: halls joined by covered walks, a garden lake in front
  plate(p,vec2(1.94,1.94),23.); float e=LVL>2?.52:0.; vec3 h=p-vec3(.16,-.98,0); vec3 a=abs(h);
  add(box(h-vec3(0,0,.13),vec3(1.24,.76,.030)),4.); add(max(max(abs(rep(h.x,.36))-.022,abs(rep(h.y,.34))-.022),max(max(a.x-1.22,a.y-.74),abs(h.z-.06)-.06)),5.); walls(h,vec3(0,-.04,.46),vec3(1.00,.52,.30),2.,.40); shoji(h,-.62,.487,.44,.30,.20); shoji(h,.0,.487,.44,.24,.20); shoji(h,.62,.487,.44,.30,.20); shoji(h.yxz,-.04,1.007,.44,.38,.20);
  add(box(vec3(rep(h.x,.48),a.y-.70,h.z-.46),vec3(.022,.022,.31))+max(a.x-1.22,0.),3.); add(box(vec3(a.x-1.18,repn(h.y,.46,1.),h.z-.46),vec3(.022,.022,.31)),3.); add(max(max(abs(max(a.x-1.20,a.y-.72))-.012,abs(h.z-.30)-.012),abs(h.x)<.22&&h.y>0.?1.:-1.),13.); steps(p,.16,-.24,.20,.15,3.);
  if(LVL>2){ hip(h,1.44,.98,.78,.34,.13,3); walls(h,vec3(0,0,1.18),vec3(.70,.40,.18),2.,.35); shoji(h,0.,.407,1.20,.54,.10); shoji(h.yxz,0.,.707,1.20,.28,.10); irimoya(h,1.02,.70,1.36,.58,.12,3); } else irimoya(h,1.44,.98,.78,.78,.14,3);
  if(LVL>1){ vec3 w=p-vec3(-1.40,.32,0); add(box(w-vec3(0,0,.12),vec3(.42,.62,.028)),4.); walls(w,vec3(0,0,.42),vec3(.32,.50,.28),2.,.33); shoji(w.yxz,0.,.327,.42,.38,.18); shoji(w,0.,.507,.42,.22,.18); irimoya(vec3(w.y,w.x,w.z),.78,.56,.70,.50,.10,3); vec3 k=p-vec3(-1.40,-.62,0); add(box(k-vec3(0,0,.12),vec3(.15,.40,.022)),4.); vec3 b=k; b.x=abs(b.x)-.14; add(box(vec3(b.x,rep(k.y,.26),k.z-.34),vec3(.014,.014,.22))+max(abs(k.y)-.40,0.),13.); gable(vec3(k.y,k.x,k.z),.44,.24,.58,.74,3); }
  { vec2 q=p.xy-vec2(.52,.92); float an=atan(q.y,q.x),l=length(q*vec2(1.,1.35)),r=.98+.10*sin(an*3.+.6)+.06*sin(an*5.+2.); add(max(l-r,p.z-.030),18.); float n=24.,id=floor(an/6.2832*n+.5),a0=id*6.2832/n,rr=1.04+.10*sin(a0*3.+.6)+.06*sin(a0*5.+2.); vec2 c=vec2(cos(a0),sin(a0)/1.35)*rr+vec2(.52,.92); float s=h1(vec2(id,5.)); rock(p,vec3(c,.02),vec3(.070+.075*s,.065+.050*s,.050+.10*s*s));
    vec3 k=p-vec3(.10,.95,0.); k.xy=mat2(.8,-.6,.6,.8)*k.xy; float z=.36-.42*k.x*k.x,ed=abs(k.x)-.84; add(max(max(abs(k.z-z)-.020,abs(k.y)-.15)*.75,ed),13.); float sy=abs(abs(k.y)-.14); add(max(max(sy-.013,abs(k.z-z-.19)-.014)*.8,ed),13.); add(max(max(sy-.014,abs(repn(k.x,.26,3.))-.014),max(abs(k.z-z-.10)-.11,ed))*.8,13.);
    vec3 b=p-vec3(1.02,1.02,.03); float t=clamp(abs(b.x)/.32,0.,1.),w=.11*sqrt(max(1.-t*t,0.)); add(max(max(abs(b.y)-w,max(b.z-.08-.10*t*t,-b.z)),abs(b.x)-.32)*.6,4.); add(cyl(b-vec3(0,0,.20),.010,.14),3.); add(box(b-vec3(0,0,.32),vec3(.10,.07,.010)),13.); }
  if(LVL>2){ vec3 k=p-vec3(1.52,.10,0); add(box(k-vec3(0,0,.13),vec3(.32,.32,.026)),4.); vec3 b=k; b.xy=abs(b.xy); add(box(b-vec3(.27,.27,.36),vec3(.020,.020,.34)),13.); hip(k,.46,.46,.68,.40,.10,3); add(length(k-vec3(0,0,1.13))-.040,14.); }
  toroAt(p,vec3(-.62,1.36,.0),.66); toroAt(p,vec3(-.52,.18,.0),.60); bush(p,vec3(-1.0,1.52,.02),.15); bush(p,vec3(-1.30,1.34,.02),.11); rock(p,vec3(-1.62,1.58,.0),vec3(.15,.12,.14)); for(float i=0.;i<6.;i++) add(cyl(p-vec3(.10-.10*i,.02+.0*i+.17*i*step(i,2.)+.34*step(2.5,i)+.10*max(i-2.,0.),.02),.080,.014)-.006,5.);
}
#elif KIND==44
void model(vec3 p){                                                  // stone lion-dog: a curled mane and an open mouth
  plate(p,vec2(.40,.40),5.); add(box(p-vec3(0,0,.09),vec3(.28,.30,.08))-.010+.012*(fbm(p.xy*12.)-.5),5.); add(box(p-vec3(0,0,.27),vec3(.21,.24,.10))-.010+.010*(fbm(p.xz*12.)-.5),5.); add(box(p-vec3(0,0,.38),vec3(.24,.27,.020))-.006,5.);
  vec3 q=p-vec3(0,-.02,.40),s=q; s.x=abs(s.x); float n=.014*(fbm(q.xz*16.+q.y*9.)-.5),cu=.014*sin(q.x*62.)*sin(q.y*58.+1.)*sin(q.z*60.);
  float d=length((q-vec3(0,-.09,.15))*vec3(1.05,.90,1.))-.150; d=min(d,cap(q,vec3(0,-.03,.18),vec3(0,.09,.34),.115)); d=min(d,cap(s,vec3(.080,.12,.32),vec3(.085,.155,.03),.040)); d=min(d,cap(s,vec3(.115,-.10,.06),vec3(.125,.05,.03),.052)); add(d*.8+n,5.);
  add((length((q-vec3(0,.075,.47))*vec3(1.,1.05,1.))-.158+cu)*.7,5.); add((box(q-vec3(0,.205,.475),vec3(.070,.060,.030))-.022)*.9+n,5.); add((box(q-vec3(0,.190,.385),vec3(.058,.050,.014))-.016)*.9,5.); add(box(q-vec3(0,.225,.425),vec3(.052,.035,.016)),13.); add(length(s-vec3(.050,.205,.545))-.024,12.); add(cap(s,vec3(.115,.08,.58),vec3(.150,.10,.64),.030),5.);
  add((length((q-vec3(0,-.235,.36))*vec3(1.1,1.5,.80))-.125+cu*1.3)*.6,5.); add((length((q-vec3(0,-.245,.52))*vec3(1.2,1.4,1.))-.070+cu)*.6,5.); bush(p,vec3(.35,.33,.02),.050); bush(p,vec3(-.35,.32,.02),.060);
}
#elif KIND==45
void model(vec3 p){                                                  // swordsmith: an open forge, an anvil, blades on a rack
  plate(p,vec2(.94,.94),21.); float e=LVL==1?0.:LVL==2?.12:.46; vec3 c=p+vec3(.04,.28,0); add(box(c-vec3(0,0,.03),vec3(.82,.56,.03)),5.);
  walls(c,vec3(-.42,0,.38+e*.5),vec3(.36,.50,.34+e*.5),LVL>1?2.:4.,.24); add(box(c-vec3(.36,-.46,.38+e*.5),vec3(.44,.04,.34+e*.5)),3.); add(box(c-vec3(.36,-.05,.06),vec3(.42,.40,.012)),12.); vec3 b=c; add(box(vec3(c.x-.76,abs(c.y)-.46,c.z-.38-e*.5),vec3(.032,.032,.36+e*.5)),3.); add(box(c-vec3(.36,.47,.68+e),vec3(.44,.030,.040)),3.); lattice(c,-.42,.507,.38,.20,.13,.045);
  { vec3 f=c-vec3(.40,-.22,0); add(box(f-vec3(0,0,.20),vec3(.24,.17,.16))-.010+.010*smoothstep(.36,.5,abs(fract(p.z/.08)-.5)),5.); add(box(f-vec3(0,.165,.22),vec3(.13,.030,.090)),12.); add((length((f-vec3(0,.185,.17))*vec3(.62,1.,1.))-.070+.035*vn(p.xz*36.))*.6,20.); add((length((f-vec3(0,.02,.37))*vec3(.62,.8,1.4))-.110+.03*vn(p.xy*36.))*.6,20.); }
  { float H=LVL==1?1.45:LVL==2?1.70:2.05; vec3 h=c-vec3(.40,-.34,0); add(max(max(abs(h.x),abs(h.y))-.115+.026*h.z/H-.005*smoothstep(.3,.5,abs(fract(h.z/.075)-.5)),abs(h.z-H*.5)-H*.5)*.85,6.); add(box(h-vec3(0,0,H),vec3(.108,.108,.028)),5.); add(box(h-vec3(0,0,H+.02),vec3(.055,.055,.028)),12.); }
  if(LVL>2){ pent(c,.86,.49,.70,.78,.68,0); shoji(c,-.30,.507,.98,.30,.09); shoji(c,.40,.507,.98,.26,.09); walls(c,vec3(0,0,.98),vec3(.78,.50,.14),2.,.31); shoji(c.yxz,0.,.787,.98,.30,.09); } gable(c,.92,.68,.74+e,1.16+e,LVL==1?2:0);
  { vec3 k=p-vec3(.30,.46,0); add(cyl(k-vec3(0,0,.09),.105,.09)-.006,4.); add(box(k-vec3(0,0,.215),vec3(.12,.055,.030))-.006,10.); add(box(k-vec3(.0,0,.185),vec3(.05,.040,.02)),10.); add(cap(k,vec3(-.10,.02,.255),vec3(.16,.02,.262),.013),20.); }
  { vec3 r=p-vec3(-.42,.66,0); vec3 a=r; a.x=abs(a.x)-.30; add(box(a-vec3(0,0,.21),vec3(.018,.040,.21)),3.); float n=LVL>1?3.:2.; float i=clamp(floor((r.z-.10)/.115+.5),0.,n-1.),z=.10+.115*i; vec3 s=r-vec3(0.,.035,z); s.z-=.10*s.x*s.x; add(box(s,vec3(.36,.010,.013)),i==1.?13.:12.); add(box(s-vec3(-.17,0,0),vec3(.012,.020,.026)),14.); add(box(s-vec3(-.27,0,0),vec3(.09,.013,.016)),2.); }
  barrel(p,vec3(.60,.62,.01),.080); add(cyl(p-vec3(.60,.62,.225),.062,.010),18.); for(float i=0.;i<3.;i++) add(cap(p,vec3(.84,.05,.045+.065*i),vec3(.84,.42-.04*i,.045+.065*i),.034),4.); if(LVL>1) flag(p,vec3(.86,.78,0.),1.0,13.); if(LVL>2) chochin(p,vec3(-.86,.32,.52),.058,13.);
}
#elif KIND==46
void model(vec3 p){                                                  // great cedar: older than the town, with a straw rope round it
  plate(p,vec2(.92,.92),25.); float an=atan(p.y,p.x),l=length(p.xy),z=max(p.z,0.); float rr=.17*(1.-.20*z)+.20*exp(-z*7.)*(.75+.25*cos(an*5.+1.)); if(z<3.2) add(max(l-rr+.020*vn(vec2(an*7.,z*2.2))+.012*vn(vec2(an*16.,z*5.)),p.z-3.2)*.6,9.);
  for(float i=0.;i<9.;i++){ float u=i/8.,hz=1.12+2.45*u,r=mix(.72,.15,pow(u,1.15)); float sw=i*2.4; vec3 q=p-vec3(.10*(1.-u)*cos(sw),.10*(1.-u)*sin(sw),hz); if(length(q*vec3(1.,1.,1.3))>r+.35){ add(length(q*vec3(1.,1.,1.3))*.77-r*.77-.06,16.); continue; } float lo=.13*sin(atan(q.y,q.x)*5.+i*1.7)+.05*sin(atan(q.y,q.x)*11.+i); float d=length(vec3(q.xy,q.z*1.75+.42*length(q.xy)))-r*(1.+lo*.55); add((d-.075*(vn(p.xy*17.+p.z*13.)-.5)-.055*(vn(p.xz*37.+p.y*29.)-.5))*.42,16.); }
  float rz=.62; vec3 k=vec3(l-.200,0.,p.z-rz-.016*sin(an*3.)); add((length(k.xz)-.036-.008*sin(an*26.+p.z*60.))*.8,17.); float a0=(floor(an/6.2832*7.)+.5)*6.2832/7.; vec2 u=vec2(cos(a0),sin(a0)); vec3 w=vec3(dot(p.xy,vec2(-u.y,u.x)),dot(p.xy,u)-.235,p.z-rz+.115); add(box(w-vec3(.018*sign(sin(w.z*70.)),0,0),vec3(.026,.005,.080))*.8,2.);
  { vec2 a=abs(p.xy); float d=abs(max(a.x,a.y)-.74),al=a.x>a.y?p.y:p.x; float gp=-max(abs(p.x)-.20,-p.y); add(max(max(d-.018,min(abs(p.z-.26),abs(p.z-.13))-.013),gp),13.); add(max(max(max(d-.022,abs(rep(al,.247))-.020),p.z-.31),gp),13.); }
  { vec3 s=p-vec3(0.,.52,0); add(box(s-vec3(0,0,.05),vec3(.13,.11,.05)),5.); add(box(s-vec3(0,0,.20),vec3(.085,.075,.10)),4.); door(s,0.,.078,.11,.045,.16); gable(vec3(s.y,s.x,s.z),.15,.15,.29,.42,3); } rock(p,vec3(-.52,.34,.0),vec3(.10,.08,.08)); bush(p,vec3(.50,.44,.0),.08);
}
#elif KIND==47
void model(vec3 p){                                                  // temple bell under its own roof
  plate(p,vec2(.94,.94),23.); float B=LVL>1?.34:.20; vec2 f=abs(p.xy); float al=f.x>f.y?p.y:p.x,row=floor(p.z/.10); add((box(p-vec3(0,0,B*.5),vec3(.76-.10*p.z,.76-.10*p.z,B*.5))-.008+.012*smoothstep(.38,.5,abs(fract(p.z/.10)-.5))+.012*smoothstep(.40,.5,abs(fract(al/.21+.5*mod(row,2.))-.5)))*.85,5.); steps(p,0.,.74,.18,B,LVL>1?4.:3.);
  vec3 q=p-vec3(0,0,B); vec3 a=vec3(abs(q.xy),q.z); float t=.56-.10*q.z; add(max(length(a.xy-vec2(t))-.052,abs(q.z-.48)-.50)*.9,LVL>1?13.:4.); add(cyl(a-vec3(.56,.56,.02),.085,.03),5.); add(box(vec3(a.x-.48,q.y,q.z-.88),vec3(.034,.62,.040)),3.); add(box(vec3(q.x,a.y-.48,q.z-.88),vec3(.62,.034,.040)),3.); add(box(vec3(a.x-.53,q.y,q.z-.60),vec3(.022,.52,.026)),3.); add(box(q-vec3(0,0,.90),vec3(.50,.050,.050)),3.);
  { vec3 b=q-vec3(0,0,.50); float l=length(b.xy),h=clamp((b.z+.27)/.54,0.,1.),w=.235-.045*h-.14*pow(h,7.)+.018*exp(-pow((b.z+.25)*30.,2.)); add(max(max(l-w,abs(b.z)-.27),-max(l-w+.035,b.z-.10))*.75,10.); add(max(abs(l-w-.004)-.006,min(abs(b.z+.12),abs(b.z-.08))-.010)*.8,10.); add(max(abs(length(b.xz-vec2(0,.31))-.045)-.016,abs(b.y)-.022)*.9,10.); add(max(length(vec2(b.x,b.z+.05))-.045,abs(b.y-w)-.012),14.); }
  { vec3 s=q-vec3(0.,.52,.42); add(cap(s,vec3(0,-.20,0),vec3(0,.30,.0),.045),4.); vec3 k=s; k.y=abs(k.y-.05)-.14; add(cap(k,vec3(0,0,.04),vec3(0,.0,.46),.006),17.); }
  irimoya(q,.92,.86,.98,.66,.13,LVL>1?0:3); toroAt(p,vec3(-.78,.80,.0),.52); if(LVL>1){ toroAt(p,vec3(.78,.80,.0),.52); vec3 r=q; float rl=abs(max(a.x,a.y)-.68),gp=-max(abs(p.x)-.22,-p.y); add(max(max(rl-.014,min(abs(q.z-.24),abs(q.z-.14))-.012),gp),13.); add(max(max(max(rl-.016,abs(rep(al,.227))-.016),abs(q.z-.14)-.14),gp),13.); } else bush(p,vec3(.82,.74,.02),.09);
}
#elif KIND==48
void model(vec3 p){                                                  // great temple: a hall wide enough for everybody
  plate(p,vec2(1.94,1.94),23.); vec3 c=p+vec3(0,.36,0); vec3 a=abs(c); float B=.26,al=a.x/1.56>a.y/1.24?c.y:c.x,row=floor(p.z/.10);
  add((box(c-vec3(0,0,B*.5),vec3(1.56,1.24,B*.5))-.008+.012*smoothstep(.38,.5,abs(fract(p.z/.10)-.5))+.012*smoothstep(.40,.5,abs(fract(al/.24+.5*mod(row,2.))-.5)))*.85,5.); add(box(c-vec3(0,0,B),vec3(1.60,1.28,.022)),5.); steps(p,0.,.90,.46,B,5.);
  walls(c,vec3(0,-.06,B+.36),vec3(1.10,.80,.34),2.,.44); door(c,0.,.747,B+.02,.34,.58); for(float i=-1.;i<2.;i+=2.){ lattice(c,i*.66,.747,B+.36,.24,.20,.05); } shoji(c.yxz,-.40,1.107,B+.36,.24,.19); shoji(c.yxz,.28,1.107,B+.36,.24,.19);
  float px=repn(c.x,.532,2.),py=repn(c.y,.53,2.); add(max(length(vec2(px,a.y-1.06))-.046,abs(c.z-B-.38)-.38),13.); add(max(length(vec2(a.x-1.33,py))-.046,abs(c.z-B-.38)-.38),13.); add(box(vec3(c.x,a.y-1.06,c.z-B-.72),vec3(1.36,.036,.042)),13.); add(box(vec3(a.x-1.33,c.y,c.z-B-.72),vec3(.036,1.09,.042)),13.); add(box(vec3(px,a.y-1.06,c.z-B-.64),vec3(.11,.030,.030)),14.);
  noren(c,0.,1.10,B+.70,.70,.09,15.); float ez=B+.80,top;
  if(LVL==1){ irimoya(c,1.74,1.42,ez,1.10,.18,0); top=ez+1.232; }
  else { hip(c,1.74,1.42,ez,.44,.18,0); walls(c,vec3(0,0,ez+.44),vec3(.98,.66,.20),2.,.33); lattice(c,0.,.667,ez+.47,.80,.09,.05); lattice(c.yxz,0.,.987,ez+.47,.50,.09,.05); vec3 r=c; float rl=max(a.x-1.08,a.y-.76); add(max(abs(rl)-.014,min(abs(c.z-ez-.42),abs(c.z-ez-.34))-.012),13.); irimoya(c,1.40,1.08,ez+.66,.98,.17,0); top=ez+.66+1.098; }
  { float gl=LVL==1?1.74-.71:1.40-.54; vec3 f=c-vec3(0,0,top+.06); f.x=abs(f.x)-gl+.05; add(cap(f,vec3(.02,0,-.05),vec3(.03,0,.09),.045)*.8,14.); add(cap(f,vec3(.03,0,.09),vec3(-.07,0,.19),.022)*.8,14.); vec3 k=c-vec3(0,0,top+.09); add((length(k*vec3(1.,1.,.8))-.075)*.8,14.); add(cap(k,vec3(0,0,.06),vec3(0,0,.20),.016),14.); }
  { vec3 b=p-vec3(0.,1.40,0); add(cyl(b-vec3(0,0,.05),.17,.05),5.); add((max(length(b.xy)-.16-.06*b.z,abs(b.z-.20)-.09)-.010)*.8,10.); add(cyl(b-vec3(0,0,.295),.125,.010),21.); vec3 k=b; k.xy=abs(k.xy); add(box(k-vec3(.13,.13,.42),vec3(.012,.012,.14)),10.); hip(b,.25,.25,.56,.17,.05,0); }
  toroAt(p,vec3(-.72,1.34,.0),.80); toroAt(p,vec3(.72,1.34,.0),.80);
  if(LVL>2) for(float i=-1.;i<2.;i+=2.){ vec3 t=p-vec3(1.56*i,1.42,0.); add(box(t-vec3(0,0,.09),vec3(.32,.32,.09))-.005,5.); walls(t,vec3(0,0,.40),vec3(.21,.21,.22),2.,.21); shoji(t,0.,.217,.42,.11,.10); shoji(t.yxz,0.,.217,.42,.11,.10); hip(t,.40,.39,.62,.20,.08,0); walls(t,vec3(0,0,.92),vec3(.16,.16,.12),13.,.16); hip(t,.34,.33,1.04,.34,.08,0); add(length(t-vec3(0,0,1.44))-.036,14.); }
  if(LVL>1){ flag(p,vec3(-1.12,1.20,0.),1.35,13.); flag(p,vec3(1.12,1.20,0.),1.35,13.); flag(p,vec3(-1.12,1.62,0.),1.25,14.); flag(p,vec3(1.12,1.62,0.),1.25,14.); } chochin(c,vec3(-.52,1.14,B+.50),.085,13.); chochin(c,vec3(.52,1.14,B+.50),.085,13.); bush(p,vec3(1.76,-.30,.02),.13); bush(p,vec3(-1.76,.50,.02),.14);
}
#else
void model(vec3 p){                                                  // scaffolding; LVL 1..4 = 1x1, 2x1, 2x2, 3x3
  vec2 h=LVL==1?vec2(.5):LVL==2?vec2(1.,.5):LVL==3?vec2(1.):vec2(1.5); float H=LVL==1?.75:LVL==2?1.0:LVL==3?1.12:1.45; plate(p,h-.06,21.); vec2 e=h-.10; vec2 a=abs(p.xy);
  float s=.40; vec2 n=max(floor(e/s+.01),1.); vec2 st=e/n; float bx=repn(p.x,st.x,n.x),by=repn(p.y,st.y,n.y); float wob=.008*sin(p.z*9.+p.x*3.);
  add(max(min(length(vec2(bx+wob,a.y-e.y)),length(vec2(a.x-e.x,by+wob)))-.017,p.z-H-.10*h1(floor(p.xy*3.)))*.9,14.);
  float zr=repn(p.z-H*.5,H*.45,1.); float r1=max(length(vec2(a.y-e.y-.02,zr))-.013,a.x-e.x-.08),r2=max(length(vec2(a.x-e.x-.02,zr+.02))-.013,a.y-e.y-.08); add(min(r1,r2)*.9,14.); vec2 dg=vec2(rep(p.x+p.z*.9,st.x*2.),a.y-e.y-.03); add(max(length(dg)*.75-.010,max(a.x-e.x,p.z-H*.95))*.9,14.);
  add(max(max(abs(p.z-H*.52)-.010,abs(max(a.x-e.x,a.y-e.y)+.06)-.055),0.-p.z),4.);
  vec2 f=e-.17; add(max(max(a.x-f.x,a.y-f.y),p.z-.10),5.); float fx=max(floor(f.x/.30),1.),fy=max(floor(f.y/.30),1.); vec2 fs=f/vec2(fx,fy); add(max(max(max(abs(repn(p.x,fs.x,fx))-.022,abs(repn(p.y,fs.y,fy))-.022),max(a.x-f.x,a.y-f.y)-.022),p.z-H*.78),3.); add(max(abs(p.z-H*.78)-.022,abs(max(a.x-f.x,a.y-f.y))-.022),3.); add(max(abs(p.z-H*.40)-.016,abs(max(a.x-f.x,a.y-f.y))-.016),3.); add(max(max(max(a.x-f.x,a.y-f.y)+.02,p.z-H*.38),-p.z),2.);
  for(float i=0.;i<4.;i++) add(box(p-vec3(h.x-.32,h.y-.07,.03+.028*i),vec3(.20,.045,.010)),14.);
}
#endif

vec2 map(vec3 p){
#ifdef FLIP
  p.xy=p.yx;   // the turned picture: front faces the other way, light and shadow stay true
#endif
#ifdef BACK
  p.xy=-p.xy;  // seen from behind
#endif
  R=vec2(9.,0.); model(p); return R; }
vec3 nrm(vec3 p){ vec3 n=vec3(0.); for(int i=min(uMode,0);i<4;i++){ vec3 e=.5773*(2.*vec3(float(((i+3)>>1)&1),float((i>>1)&1),float(i&1))-1.); n+=e*map(p+e*.0024).x; } return normalize(n); }
float shade(vec3 p,vec3 l){ float r=1.,t=.02; for(int i=0;i<42;i++){ float d=map(p+l*t).x; r=min(r,11.*d/t); if(r<.01||t>3.) break; t+=clamp(d*.8,.012,.16); } return clamp(r,0.,1.); }
float occ(vec3 p,vec3 n){ float a=0.,s=1.; for(int i=1;i<=6;i++){ float h=.028*float(i)*float(i)*.45+.012; a+=(h-map(p+n*h).x)*s; s*=.72; } return clamp(1.-2.3*a,0.,1.); }
void main(){
  vec2 px=(gl_FragCoord.xy+.5)*uPx+uOrg; vec3 rt=vec3(1,-1,0)/1.41421356,upv=vec3(-.35355339,-.35355339,.8660254),dir=normalize(vec3(-.61237244,-.61237244,-.5));
  vec3 ro=rt*px.x+upv*px.y-dir*9.; float t=0.,tg=-ro.z/dir.z; vec2 m=vec2(0); bool hit=false; for(int i=0;i<230;i++){ m=map(ro+dir*t); if(m.x<.0011){hit=true;break;} t+=m.x*.82; if(t>tg) break; }
  vec3 L=normalize(vec3(-.30,.78,.66));
  if(!hit||t>tg){ vec3 g=ro+dir*tg; float a=occ(g,vec3(0,0,1)),b=0.,k=.03; for(int i=0;i<40;i++){ float d=map(g+vec3(0,0,.004)+L*k).x; b=max(b,(1.-smoothstep(0.,.05+.10*k,d))*(1.-smoothstep(.25,1.25,k))); k+=.035; if(k>1.25) break; } float dk=b*.60+(1.-a)*.50; if(uMode==0) o=vec4(clamp(dk,0.,1.),0.,0.,1.); else o=vec4(.5,.5,1.,1.); return; }
  vec3 p=ro+dir*t; float id=m.y; vec3 n=nrm(p);
  if(uMode==1){ float z=clamp((t-4.)/10.,0.,.99999)*255.; o=vec4(n.x*.5+.5,n.y*.5+.5,floor(z)/255.,fract(z)); return; }
  float al=.6; vec2 u=abs(n.x)>.6?p.yz:abs(n.y)>.6?p.xz:p.xy;
  if(id<1.5){ vec2 c=floor(vec2((abs(n.x)>abs(n.y)?p.y:p.x)/.088,p.z/.062)); al=.36+.20*(h1(c+3.)-.5)+.16*(fbm(p.xy*2.6)-.5)+.16*smoothstep(.62,.8,fbm(p.xy*5.+9.)); }
  else if(id<2.5) al=.95-.24*smoothstep(.45,.85,fbm(vec2(u.x*7.,u.y*1.4)))-.12*fbm(u*18.)-.10*smoothstep(.55,.75,vn(u*3.+4.));
  else if(id<3.5) al=.27+.16*fbm(u.yx*vec2(5.,42.));
  else if(id<4.5){ al=.44+.18*(h1(vec2(floor(u.x/.075),2.))-.5)+.24*(fbm(vec2(u.x*46.,u.y*4.))-.5); if(abs(n.z)<.5) al-=.14*smoothstep(.46,.5,abs(fract(u.x/.075)-.5)); }
  else if(id<5.5) al=.74+.22*(fbm(u*9.)-.5)-.18*smoothstep(.55,.8,fbm(u*3.+2.)); else if(id<6.5) al=.40+.18*(fbm(vec2(u.x*30.,u.y*5.))-.5);
  else if(id<7.5) al=.36+.16*fbm(u*20.)+.42*step(.80,sin(u.x*95.)*sin(u.y*80.)); else if(id<8.5) al=.95; else if(id<9.5) al=.40+.30*(fbm(vec2(u.x*30.,u.y*8.))-.5)+.12*smoothstep(.55,.8,fbm(p.xy*4.)); else if(id<10.5) al=.34; else if(id<12.5) al=.13;
  else if(id<13.5) al=.50+.14*(fbm(u*14.)-.5); else if(id<14.5) al=.72+.18*(fbm(vec2(u.x*30.,u.y*5.))-.5); else if(id<15.5) al=.40+.14*fbm(u*18.)+.40*step(.86,sin(u.x*52.)*sin(u.y*46.+1.)); else if(id<16.5) al=.34+.34*(vn(u*60.)-.4)+.20*max(n.z,0.);
  else if(id<17.5) al=.60+.34*(fbm(vec2(u.x*40.,u.y*6.))-.5)-.12*smoothstep(.5,.8,fbm(p.xy*4.)); else if(id<18.5){ al=.62+.26*(fbm(vec2((p.x-p.y)*3.,(p.x+p.y)*22.))-.35); al+=.25*smoothstep(.68,.78,fbm(vec2((p.x-p.y)*2.+4.,(p.x+p.y)*15.))); }
  else if(id<20.5) al=.46; else if(id<21.5) al=.84+.20*(fbm(p.xy*8.)-.5)-.20*smoothstep(.58,.75,fbm(p.xy*24.)); else if(id<22.5) al=.86+.25*(vn(u*50.)-.5); else if(id<23.5){ float rk=min(length(p.xy-vec2(-.06,-.18))-.20,length(p.xy-vec2(.46,.48))-.12); al=.93-.08*fbm(p.xy*30.); if(KIND==15||KIND==40) al-=.30*smoothstep(.35,.9,sin((rk<.22?rk:p.x+.02*sin(p.y*4.))*105.)); else al-=.12*smoothstep(.62,.75,vn(p.xy*46.)); }
  else if(id<24.5) al=.92+.20*(vn(u*50.)-.5); else al=.62+.30*(fbm(p.xy*14.)-.5);
  float df=max(dot(n,L),0.),s=df>0.?shade(p+n*.006,L):0.,a=occ(p,n); if(id>17.5&&id<18.5){ df=.62; a=mix(1.,a,.8); }
  float lum=al*(.44*a+.20*a*max(n.z,0.)+.86*df*s+.16*a*max(n.y,0.)); lum*=mix(.80,1.,smoothstep(0.,.30,p.z+step(id,25.5)*step(17.5,id)));
  o=vec4(clamp(lum,0.,1.),id/32.,a,1.);
}`;
