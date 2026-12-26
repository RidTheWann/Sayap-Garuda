'use strict';
/* Semua shader. Potongan bersama ada di atas, program dirakit di render.js. */

const S_PREC = `
precision highp float; precision highp int; precision highp sampler2D;
precision highp sampler2DArray; precision highp sampler3D; precision highp sampler2DShadow;
#define PI 3.14159265
`;

const S_FRAME = S_PREC + `
layout(std140) uniform Frame{
  vec4 uEye;    // kamera relatif (0,y,0), w = waktu
  vec4 uOrg;    // asal dunia mod 1024
  vec4 uSun;    // arah matahari, w = kekuatan bayangan
  vec4 uSunC;   // warna matahari, w = translusensi daun
  vec4 uAmbU;   // cahaya langit
  vec4 uAmbD;   // pantulan dari bawah
  vec4 uZen;    // langit atas, w = kelengkungan
  vec4 uMid;
  vec4 uHor;    // cakrawala
  vec4 uGlow;   // pendar sekitar matahari, w = ketajaman
  vec4 uFog;    // x padat, y tinggi, z kabut tipis, w jarak pudar
  vec4 uWDeep;  // laut dalam, w = ombak
  vec4 uWShal;  // laut dangkal, w = bioluminesensi
  vec4 uMap;    // peta dangkal: x0,z0,1/lebar,1/panjang
  vec4 uRes;
  vec4 uMisc;   // x kaustik, y bayangan awan, z malam, w kilat
  vec4 uCR; vec4 uCU; vec4 uCF;
  mat4 uS0; mat4 uS1;
};
layout(std140) uniform View{ mat4 uVP; vec4 uV; };

vec2 skyUV(vec3 d){
  vec2 s=vec2(d.x,max(d.y,0.))/max(1.-d.z,.12);
  return vec2(s.x/2.6+.5,sqrt(clamp(s.y/1.3,0.,1.)));
}
vec3 skyDir(vec2 u){
  vec2 s=vec2((u.x-.5)*2.6,u.y*u.y*1.3); float r=dot(s,s);
  return vec3(2.*s,r-1.)/(1.+r);
}
vec3 skyBase(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uHor.rgb,uMid.rgb,1.-exp(-h*uMid.w));
  c=mix(c,uZen.rgb,1.-exp(-h*uZen.w));
  float m=max(dot(d,uSun.xyz),0.);
  return c+uGlow.rgb*(pow(m,uGlow.w)*.5+pow(m,uGlow.w*7.)*.9);
}
/* kabut tinggi eksponensial analitik + pudar jarak jauh supaya tidak ada objek yang muncul mendadak */
vec4 fogAt(vec3 p){
  vec3 v=p-uEye.xyz; float d=length(v); vec3 r=v/max(d,1e-3);
  float k=clamp(v.y/uFog.y,-6.,30.);
  float I=abs(k)>1e-3?(1.-exp(-k))/k:1.-.5*k;
  float t=uFog.x*d*exp(-max(uEye.y,0.)/uFog.y)*I+uFog.z*d;
  float f=1.-exp(-t);
  f=max(f,smoothstep(uFog.w*.62,uFog.w,d));
  vec3 q=normalize(vec3(r.x,max(r.y,0.)*.7+.015,r.z));
  return vec4(skyBase(q)*f,1.-f);
}
`;

const S_SHADOW = `
uniform highp sampler2DShadow uShadow;
float shTap(vec3 q){ return texture(uShadow,q); }
float shPcf(vec3 q,vec2 r){
#if SH>1
  return .25*(shTap(q+vec3(-r.x,-r.y*.4,0.))+shTap(q+vec3(r.x*.4,-r.y,0.))+shTap(q+vec3(r.x,r.y*.4,0.))+shTap(q+vec3(-r.x*.4,r.y,0.)));
#else
  return shTap(q);
#endif
}
float shadowAt(vec3 p,vec3 n){
#if SH==0
  return 1.;
#else
  vec3 q=(uS0*vec4(p+n*.09,1.)).xyz;
  vec2 a=abs(q.xy-vec2(.25,.5));
  vec2 px=vec2(.5,1.)/float(textureSize(uShadow,0).y);
  float s;
  if(a.x<.24&&a.y<.48&&q.z<1.) s=shPcf(q,px*1.1);
  else{
    q=(uS1*vec4(p+n*1.1,1.)).xyz; a=abs(q.xy-vec2(.75,.5));
    float e=max(a.x*2.,a.y);
    if(e>.49||q.z>=1.) return 1.;
    s=mix(shPcf(q,px*.8),1.,smoothstep(.40,.49,e));
  }
  return mix(1.,s,uSun.w);
#endif
}
`;

/* ================= pembuatan tekstur di GPU ================= */
const S_NOISE = S_PREC + `
uvec3 pcg(uvec3 v){ v=v*1664525u+1013904223u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; v^=v>>16u; v.x+=v.y*v.z; v.y+=v.z*v.x; v.z+=v.x*v.y; return v; }
vec3 h3(ivec3 i){ return vec3(pcg(uvec3(i+ivec3(4096)))>>8u)/16777215.; }
int im(int a,int n){ int r=a%n; return r<0?r+n:r; }
float gn(vec2 p,ivec2 n,int s){
  ivec2 i=ivec2(floor(p)); vec2 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); float v[4];
  for(int k=0;k<4;k++){ ivec2 o=ivec2(k&1,k>>1); vec2 g=h3(ivec3(im(i.x+o.x,n.x),im(i.y+o.y,n.y),s)).xy*2.-1.; v[k]=dot(g,f-vec2(o)); }
  return mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y)*1.25;
}
float fb(vec2 u,int n,int oc,int s){ float a=.5,r=0.; for(int k=0;k<oc;k++){ r+=a*gn(u*float(n),ivec2(n),s+k); n*=2; a*=.5; } return r; }
vec3 wo(vec2 p,ivec2 n,int s){ /* F1,F2,id */
  ivec2 i=ivec2(floor(p)); vec2 f=fract(p); float a=9.,b=9.,id=0.;
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ ivec2 o=ivec2(x,y); vec3 h=h3(ivec3(im(i.x+x,n.x),im(i.y+y,n.y),s)); float d=length(vec2(o)+h.xy-f); if(d<a){b=a;a=d;id=h.z;}else if(d<b)b=d; }
  return vec3(a,b,id);
}
float gn3(vec3 p,int n,int s){
  ivec3 i=ivec3(floor(p)); vec3 f=fract(p),u=f*f*f*(f*(f*6.-15.)+10.); float v[8];
  for(int k=0;k<8;k++){ ivec3 o=ivec3(k&1,(k>>1)&1,k>>2); vec3 g=h3(ivec3(im(i.x+o.x,n),im(i.y+o.y,n),im(i.z+o.z,n)+s*64))*2.-1.; v[k]=dot(g,f-vec3(o)); }
  return mix(mix(mix(v[0],v[1],u.x),mix(v[2],v[3],u.x),u.y),mix(mix(v[4],v[5],u.x),mix(v[6],v[7],u.x),u.y),u.z);
}
float wo3(vec3 p,int n,int s){
  ivec3 i=ivec3(floor(p)); vec3 f=fract(p); float a=9.;
  for(int z=-1;z<=1;z++)for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 h=h3(ivec3(im(i.x+x,n),im(i.y+y,n),im(i.z+z,n)+s*64)); vec3 d=vec3(x,y,z)+h-f; a=min(a,dot(d,d)); }
  return sqrt(a);
}
`;
const S_FSQ = `out vec2 vUv; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2); vUv=p; gl_Position=vec4(p*2.-1.,1.,1.); }`;

const FS_NOISE = S_NOISE + `in vec2 vUv; out vec4 o; void main(){
  float a=fb(vUv,4,6,1)*.9+.5, b=1.-wo(vUv*12.,ivec2(12),7).x, c=fb(vUv,7,5,31)*.9+.5, d=fb(vUv,24,3,77)*.9+.5;
  o=vec4(a,b*.6+(1.-wo(vUv*27.,ivec2(27),9).x)*.4,c,d); }`;

/* uTap selalu 5. Sengaja uniform, bukan konstanta: kalau H() ditulis lima kali (atau loop-nya bisa dibentangkan), driver Mali
   butuh >120 ribu blok memori untuk shader ini, melewati batas Android (65530), dan proses GPU browser mati. */
const FS_MAT = S_NOISE + `in vec2 vUv; uniform int uLayer,uTap; out vec4 o;
float mask;
float rock(vec2 u){
  vec2 w=u+.03*vec2(fb(u,3,3,3),fb(u,3,3,5));
  float a=1.-abs(gn(w*vec2(18.,4.),ivec2(18,4),11)); a*=a;
  float b=1.-abs(gn(w*vec2(41.,9.),ivec2(41,9),12)); b*=b;
  float bed=smoothstep(-.12,.16,gn(w*vec2(3.,11.),ivec2(3,11),13));
  vec3 k=wo(w*vec2(5.,4.),ivec2(5,4),14); float cr=smoothstep(.0,.10,k.y-k.x);
  float pit=smoothstep(.08,.42,wo(w*21.,ivec2(21),15).x);
  mask=clamp(gn(w*vec2(26.,2.),ivec2(26,2),16)*.9+.5+fb(u,5,3,18)*.5,0.,1.);
  return .30*a+.13*b+.16*bed+.18*cr+.12*pit+.22*fb(u,9,5,17);
}
float brick(vec2 u){
  vec2 g=u*vec2(6.,16.); float r=floor(g.y); g.x+=mod(r,2.)*.5; vec2 c=floor(g),f=fract(g);
  vec3 h=h3(ivec3(int(mod(c.x,6.)),int(r),5));
  vec2 e=min(f,1.-f)*vec2(1./6.,1./16.)*16.; float m=smoothstep(.02,.13,min(e.x,e.y)+fb(u,24,2,3)*.05);
  mask=h.x*.75+fb(u,12,3,8)*.4+.1; return m*(.55+.18*h.y)+.16*fb(u,20,4,6);
}
float carve(vec2 u){
  vec2 g=u*3.,c=floor(g),f=fract(g)*2.-1.; if(mod(c.x+c.y,2.)>.5) f.x=-f.x;
  float r=length(f),a=atan(f.y,f.x); float sw=sin(r*13.-a*2.)*.5+.5; float pet=cos(a*8.)*.5+.5;
  float h=mix(smoothstep(.25,.6,sw),smoothstep(.2,.7,pet),smoothstep(.62,.7,r)); h*=smoothstep(.98,.9,max(abs(f.x),abs(f.y)));
  h=max(h,smoothstep(.2,.14,r)); mask=fb(u,10,4,21)*.8+.5; return h*.62+.2*fb(u,16,4,22);
}
float scales(vec2 u){
  float n=8.; vec2 g=u*vec2(n,n*2.); float best=0.; mask=0.;
  for(int k=1;k>=0;k--){ float row=floor(g.y)+float(k); float ox=mod(row,2.)*.5; float cx=floor(g.x+ox); vec2 f=vec2(g.x+ox-cx-.5,(g.y-row));
    float d=length(vec2(f.x*1.02,(f.y-0.02)*.56)); if(d<.56){ float rim=smoothstep(.56,.47,d); float ridge=smoothstep(.09,.0,abs(f.x))*.2; best=.25+rim*.35+(.56-d)*.75+ridge-.2*float(k); mask=h3(ivec3(int(mod(cx,n)),int(mod(row,n*2.)),4)).x; } }
  return best+.05*fb(u,24,3,9);
}
float canopy(vec2 u){
  vec2 w=u+.02*vec2(fb(u,6,3,41),fb(u,6,3,45)); vec3 a=wo(w*9.,ivec2(9),42); float b=1.-wo(w*21.,ivec2(21),43).x, c=1.-wo(w*47.,ivec2(47),44).x;
  mask=a.z*.6+b*.4; return sqrt(max(1.-a.x*a.x,0.))*.42+b*.34+c*.3; }
float metal(vec2 u){ vec2 g=abs(fract(u*4.)-.5); float ln=smoothstep(.0,.03,min(abs(g.x-.45),abs(g.y-.45))); mask=fb(u,6,5,51)*.9+.5; return ln*.4+.1*gn(u*vec2(4.,180.),ivec2(4,180),52)+.1*fb(u,14,4,53); }
float H(vec2 u){ return uLayer==0?rock(u):uLayer==1?brick(u):uLayer==2?carve(u):uLayer==3?scales(u):uLayer==4?canopy(u):metal(u); }
void main(){
  float e=1./512.; float t[5]; for(int i=0;i<uTap;i++) t[i]=H(vUv+(i==0?vec2(e,0.):i==1?vec2(-e,0.):i==2?vec2(0.,e):i==3?vec2(0.,-e):vec2(0.))); /* titik tengah terakhir: mask ikut nilainya */
  float a=t[0],b=t[1],c=t[2],d=t[3],h=t[4];
  float k=uLayer==0?9.:uLayer==4?11.:8.; vec2 n=vec2(b-a,d-c)*k; n/=sqrt(1.+dot(n,n));
  o=vec4(n*.5+.5,clamp(h,0.,1.),clamp(mask,0.,1.)); }`;

const FS_WATER_TEX = S_NOISE + `in vec2 vUv; out vec4 o; void main(){
  vec2 s=vec2(0.); float h=0.,tot=0.;
  for(int i=0;i<34;i++){ vec3 r=h3(ivec3(i,3,9)); float kl=2.+r.x*r.x*20.; float an=(r.y-.5)*2.6+.6; ivec2 k=ivec2(round(vec2(cos(an),sin(an))*kl)); if(k==ivec2(0))k=ivec2(1);
    float a=1./pow(length(vec2(k)),1.12); float ph=6.2831853*(dot(vec2(k),vUv)+r.z); float e=exp(sin(ph)-1.); h+=a*e; tot+=a; s+=a*e*cos(ph)*vec2(k); }
  vec2 w=vUv+.035*vec2(fb(vUv,4,3,61),fb(vUv,4,3,65)); vec3 c=wo(w*7.,ivec2(7),62); float ca=pow(clamp(1.-(c.y-c.x)*1.5,0.,1.),5.);
  o=vec4(clamp(-s*.16+.5,0.,1.),h/tot,clamp(ca+fb(vUv,20,3,66)*.12,0.,1.)); }`;

const FS_VOL = S_NOISE + `in vec2 vUv; uniform float uZ; out vec4 o; void main(){
  vec3 p=vec3(vUv,uZ); float a=0.,am=.55; int n=3; for(int k=0;k<4;k++){ a+=am*gn3(p*float(n),n,k+1); n*=2; am*=.5; }
  a=clamp(a*1.35+.5,0.,1.);
  float w=(1.-wo3(p*4.,4,11))*.62+(1.-wo3(p*9.,9,12))*.38;
  float d=(1.-wo3(p*7.,7,21))*.55+(1.-wo3(p*15.,15,22))*.45;
  o=vec4(clamp((a-(w-1.)*.55)/(1.55-w*.55)*.62+w*.42,0.,1.),clamp(d,0.,1.),a,1.); }`;

/* ================= langit: panorama dengan awan volumetrik, dicicil beberapa baris per frame ================= */
const FS_SKYBAKE = S_FRAME + `
in vec2 vUv; uniform sampler3D uVol; uniform sampler2D uNoise; uniform vec4 uCl; /* tutupan, waktu, padat, cirrus */ uniform vec4 uMt; uniform int uSteps; out vec4 o;
float hg(float m,float g){ float k=1.+g*g-2.*g*m; return (1.-g*g)/(4.*PI*k*sqrt(k)); }
const float RE=70000.,H0=1150.,H1=2500.;
float hf(vec3 p){ return clamp((length(vec3(p.x,p.y+RE,p.z))-RE-H0)/(H1-H0),0.,1.); }
float dens(vec3 p,bool fine){
  float h=hf(p); vec2 w=p.xz/15500.+uCl.y*vec2(.0011,.0006);
  float cv=textureLod(uNoise,w,0.).r*.72+textureLod(uNoise,w*3.1+.37,0.).b*.28;
  cv=smoothstep(.72-uCl.x*.5,.98-uCl.x*.42,cv);
  if(cv<.01) return 0.;
  float pr=smoothstep(0.,.16,h)*smoothstep(1.,.25,h*(1.30-.42*cv));
  vec3 q=p/4300.+vec3(uCl.y*.0016,0.,uCl.y*.0007);
  float s=textureLod(uVol,q,0.).r*pr;
  float d=s*smoothstep(0.,.42,cv)-(1.-cv*.86);
  d=max(d,0.)*2.2;
  if(fine&&d>0.) { float e=textureLod(uVol,p/1250.+vec3(0.,-uCl.y*.004,0.),0.).g*.62+textureLod(uVol,p/520.,0.).g*.38; d=max(0.,d-e*.52*(1.-d*.8)*mix(1.25,.7,h)); }
  return d*uCl.z;
}
float ridge(float a,float s){ return .5+.5*sin(a*3.+s)*.55+.32*sin(a*7.3+s*2.1)+.18*sin(a*17.+s*3.7)+.10*sin(a*41.+s)+.05*sin(a*93.+s*5.); }
void main(){
  vec3 d=skyDir(vUv); float mu=dot(d,uSun.xyz); vec3 c=skyBase(d); float T=1.;
  /* awan sirus tipis di atas */
  if(d.y>.01){ vec2 q=d.xz/(d.y+.12); float ci=textureLod(uNoise,q*vec2(.10,.035)+uCl.y*.0004,0.).r*.7+textureLod(uNoise,q*vec2(.33,.09)+.3,0.).b*.4;
    ci=smoothstep(.52,.95,ci)*uCl.w*smoothstep(.02,.22,d.y); c=mix(c,uSunC.rgb*(.34+.9*pow(max(mu,0.),6.))+uAmbU.rgb*.8,ci*.62); T*=1.-ci*.5; }
  /* awan kumulus: raymarch dengan cahaya matahari */
  float b=RE*d.y; float t0=-b+sqrt(b*b+2.*RE*H0+H0*H0),t1=-b+sqrt(b*b+2.*RE*H1+H1*H1); t1=min(t1,t0+9000.);
  /* langkah kasar mencari awan, lalu langkah halus di dalamnya: tepi rapi tanpa butir jitter */
  vec3 L=vec3(0.); float tr=1.,dc=(t1-t0)/13.,df=dc*.25; float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
  float ph=mix(hg(mu,.72),hg(mu,-.18),.42)*3.4; float tt=0.,ws=0.,t=t0+df*j*.6; int miss=9;
  for(int i=0;i<uSteps;i++){
    if(t>t1) break; vec3 p=d*t; bool fin=miss<5; float dn=dens(p,fin);
    if(!fin){ if(dn>0.){ miss=0; t-=dc*.75; if(t<t0) t=t0+df*j*.6; } else t+=dc; continue; }
    if(dn>.004){
      miss=0; float od=0.,st=70.; vec3 q=p; for(int k=0;k<4;k++){ q+=uSun.xyz*st; od+=dens(q,false)*st; st*=1.7; }
      float be=exp(-od*.0135)*.92+exp(-od*.0030)*.24; float pw=1.-exp(-dn*df*.05-od*.012);
      float h=hf(p); vec3 li=uSunC.rgb*be*mix(1.,pw,.55)*(ph+.32)+mix(uAmbD.rgb*.36+uHor.rgb*.13+uAmbU.rgb*.12,uAmbU.rgb*1.18,h*h*.6+h*.4)*.80;
      float a=1.-exp(-dn*df*.0125); L+=tr*a*li; tt+=t*a*tr; ws+=a*tr; tr*=1.-a; if(tr<.02) break;
    } else miss++;
    t+=df;
  }
  if(ws>.001){ float far=1.-exp(-(tt/ws)/26000.); vec3 cc=mix(L/max(1.-tr,1e-3),skyBase(normalize(vec3(d.x,max(d.y,.02),d.z))),clamp(far,0.,.93)); c=c*tr+cc*(1.-tr); T*=tr; }
  /* siluet gunung berapi dan perbukitan di kejauhan */
  float az=atan(d.x,-d.z); float el=d.y;
  for(int i=0;i<3;i++){
    float s=float(i); float hgt=mix(uMt.x*.55,uMt.x*.2,s*.5)*(.45+.55*ridge(az*(1.+s*.6),s*9.+2.));
    if(i==0){ float v1=max(0.,1.-abs(az-uMt.y)/.42),v2=max(0.,1.-abs(az-uMt.z)/.26); hgt=max(hgt,uMt.x*1.75*pow(v1,1.75)*(1.-.06*sin(az*90.)*(1.-v1))+uMt.x*.25*v1); hgt=max(hgt,uMt.x*1.05*pow(v2,1.6)+uMt.x*.2*v2); if(abs(az-uMt.y)<.022) hgt=min(hgt,uMt.x*1.75*.905); }
    float m=smoothstep(-.0012,.0012,hgt-el); float hz=mix(.60,.36,s*.5); vec3 base=skyBase(normalize(vec3(d.x,.02,d.z)));
    float sh=textureLod(uNoise,vec2(az*2.2+s*.37,el*9.-abs(az)*.6),0.).r; vec3 mc=mix(uAmbU.rgb*vec3(.13,.17,.18)*(.6+.8*sh)+uSunC.rgb*.016*sh,base,hz+(1.-hz)*exp(-el*38.)*.75);
    c=mix(c,mc,m); T*=1.-m;
  }
  o=vec4(min(c,vec3(60.)),T);
}`;

const VS_SKY = S_FRAME + `out vec3 vD; void main(){ vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2)*2.-1.; vD=uCF.xyz+uCR.xyz*p.x+uCU.xyz*p.y; gl_Position=vec4(p,1.,1.); }`;
const FS_SKY = S_FRAME + `in vec3 vD; uniform sampler2D uSky,uSky2,uNoise; uniform vec3 uMix; out vec4 o;
void main(){
  vec3 d=normalize(vD); vec2 u=skyUV(d); vec4 s=texture(uSky,u); if(uMix.x>0.) s=mix(s,texture(uSky2,u),uMix.x);
  if(d.y<0.) s.rgb=mix(s.rgb,skyBase(vec3(d.x,.015,d.z)),clamp(-d.y*30.,0.,1.));
  float q=length(d-uSun.xyz); vec3 c=s.rgb;
  if(uMisc.z>.5){
    float m=smoothstep(.040,.0385,q); vec2 k=vec2(dot(d,uCR.xyz),d.y)*9.; float cr=texture(uNoise,k*.35+.2).r*.55+texture(uNoise,k*.9).b*.45; c=mix(c,vec3(1.75,1.85,2.0)*(.30+.95*cr),m*s.a);
    vec3 g=d*150.; vec3 id=floor(g); vec3 f=fract(g)-.5; float h=fract(sin(dot(id,vec3(12.9898,78.233,37.719)))*43758.5453);
    float st=step(.972,h)*smoothstep(.22,.0,length(f-(fract(h*vec3(97.,57.,31.))-.5)*.5)); st*=.6+.4*sin(uEye.w*2.+h*400.); c+=vec3(.8,.9,1.1)*st*3.2*s.a*s.a*smoothstep(.02,.25,d.y);
  } else c+=uSunC.rgb*(smoothstep(.030,.024,q)*26.+exp(-q*34.)*1.4)*s.a*s.a;
  o=vec4(c,1.);
}`;

/* ================= air ================= */
const VS_WATER = S_FRAME + `layout(location=0) in vec2 aP; out vec3 vR; void main(){ vR=vec3(aP.x,0.,aP.y); gl_Position=uVP*vec4(vR,1.); }`;
const FS_WATER = S_FRAME + S_SHADOW + `
in vec3 vR; uniform sampler2D uWat,uSky,uSky2,uRefl,uShal,uNoise; uniform vec3 uMix; out vec4 o;
void main(){
  vec3 toE=uEye.xyz-vR; float d=length(toE); vec3 V=toE/d; vec2 w=vR.xz+uOrg.xy; float t=uEye.w;
  float nf=1./(1.+d*.0045);
  vec4 a=texture(uWat,w/128.+vec2(t*.0060,t*.0105)), b=texture(uWat,w.yx/32.+vec2(-t*.021,t*.013)), c=texture(uWat,(w+w.yx*vec2(.5,-.5))/8.+vec2(t*.055,-t*.04));
  vec2 g=((a.xy-.5)*1.05+(b.yx-.5)*.75+(c.xy-.5)*.55*nf)*uWDeep.w;
  float far=smoothstep(60.,900.,d); g*=mix(1.,.34,far);
  vec3 N=normalize(vec3(g.x,1.,g.y));
  /* pada sudut tipis, normal yang menghadap menjauh dibengkokkan kembali ke arah mata */
  float nv=dot(N,V); if(nv<.04){ N=normalize(N+V*(.04-nv)); nv=.04; }
  float F=.02+.98*pow(1.-nv,5.); F=mix(F,min(F,.62),far*.6);
  /* pantulan: langit + pantulan planar pulau */
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.004; R=normalize(R); vec2 su=skyUV(R); float lod=2.+far*2.5;
  vec3 sk=textureLod(uSky,su,lod).rgb; if(uMix.x>0.) sk=mix(sk,textureLod(uSky2,su,lod).rgb,uMix.x);
#ifdef REFL
  vec2 ru=gl_FragCoord.xy*uRes.zw; vec2 off=g*vec2(.075,.16)*mix(1.,.5,far); off.y=-abs(off.y); vec4 pr=texture(uRefl,clamp(ru+vec2(off.x,off.y),vec2(.002),vec2(.998))); sk=mix(sk,pr.rgb/max(pr.a,.001),pr.a);
#endif
  /* warna badan air */
  vec2 mu=(vR.xz-uMap.xy)*uMap.zw; vec2 me=min(mu,1.-mu); float mk=smoothstep(0.,.06,min(me.x,me.y)); vec4 sm=texture(uShal,mu+g*.004)*mk;
  float nz=texture(uNoise,w/256.).r; float shl=clamp(sm.r*1.12-.08+(nz-.5)*.34*sm.r,0.,1.);
  float sh=shadowAt(vR,vec3(0.,1.,0.)); float cs=mix(1.,smoothstep(.36,.60,texture(uNoise,w/1024.+t*.0008).b),uMisc.y); float lit=max(uSun.y,.05)*sh*cs;
  vec3 body=mix(uWDeep.rgb,uWShal.rgb*.55,smoothstep(.0,.55,shl)); body=mix(body,uWShal.rgb,smoothstep(.38,.95,shl));
  float ca=min(texture(uWat,w/16.+t*vec2(.02,.013)).a,texture(uWat,w.yx/13.47368-t*vec2(.017,.023)).a);
  vec3 E=uSunC.rgb*(.22+.9*lit)+uAmbU.rgb*.75; body*=E; body+=uWShal.rgb*uSunC.rgb*ca*shl*lit*2.6*uMisc.x;
  /* cahaya menembus puncak ombak */
  float cr=clamp((a.z*.6+b.z*.5)-.30,0.,1.); body+=uWShal.rgb*uSunC.rgb*cr*pow(max(dot(-V.xz,normalize(uSun.xz+1e-4)),0.),2.)*.42*sh*(1.-far*.7);
  vec3 col=mix(body,sk,F);
  /* kilau matahari */
  vec3 H=normalize(uSun.xyz+V); float al=mix(.0065,.028,far); float nh=max(dot(N,H),0.); float D=al/(PI*pow(nh*nh*(al-1.)+1.,2.)); float fh=.02+.98*pow(1.-max(dot(V,H),0.),5.);
  col+=uSunC.rgb*min(D*fh*.36,26.)*sh*cs*smoothstep(-.02,.06,uSun.y);
  /* buih di tepi karang dan jejak */
  float ft=texture(uWat,w/11.01075+t*vec2(.03,-.02)).a*.55+texture(uNoise,w/8.98246-t*vec2(.02,.03)).g*.75;
  float band=.5+.5*sin((1.-sm.r)*52.+t*1.5-nz*11.); float ring=smoothstep(.90,1.,sm.r)*.40+smoothstep(.62,.96,sm.r)*smoothstep(.70,1.,band)*.46;
  float foam=smoothstep(.74,1.10,ft+ring+sm.g*.95)*clamp(ring*2.2+sm.g*1.6,0.,1.);
  float wc=smoothstep(.70,.92,a.z*.55+b.z*.55)*smoothstep(.50,.78,nz)*.34*uWDeep.w*(1.-smoothstep(60.,260.,d)); foam=max(foam,wc*smoothstep(.45,.95,ft));
  col=mix(col,(uSunC.rgb*(.16+.62*lit)+uAmbU.rgb*.85)*.86,clamp(foam,0.,1.)*.82);
  col+=vec3(.03,.75,1.)*uWShal.w*(clamp(foam,0.,1.)*1.1+sm.g*ft*1.4+pow(shl,3.)*ca*.5);
  vec4 fg=fogAt(vR); o=vec4(col*fg.a+fg.rgb,1.);
}`;

/* peta dangkal + buih: titik-titik lembut digambar dari atas setiap frame */
const VS_SPLAT = S_FRAME + `layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; out vec2 q; flat out vec4 b; out vec2 w;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; b=iB; vec2 p=iA.xy+c*iA.z; w=p+uOrg.xy; gl_Position=vec4(((p-uMap.xy)*uMap.zw)*2.-1.,0.,1.); }`;
const FS_SPLAT = S_FRAME + `in vec2 q; flat in vec4 b; in vec2 w; uniform sampler2D uNoise; out vec4 o;
void main(){ float r=length(q); if(r>1.) discard; float n=texture(uNoise,w/128.).r-.5;
  if(b.x<.5){ float k=b.y*(1.+n*.5); float s=r<k?1.:1.-smoothstep(k,1.,r+n*.35); o=vec4(s*b.z,0.,0.,1.); }
  else if(b.x<1.5){ o=vec4(0.,(1.-r*r)*(1.-r*r)*b.z,0.,1.); }
  else { float e=abs(r-b.y); o=vec4(0.,smoothstep(.16,0.,e)*b.z,0.,1.); } }`;

/* ================= batu karst ================= */
const S_INST = `
layout(location=4) in vec4 iA; layout(location=5) in vec4 iB; layout(location=6) in vec4 iC; layout(location=7) in vec4 iP;
vec3 xf(vec3 p){ return vec3(dot(iA.xyz,p)+iA.w,dot(iB.xyz,p)+iB.w,dot(iC.xyz,p)+iC.w); }
vec3 xn(vec3 n){ return normalize(vec3(dot(iA.xyz,n),dot(iB.xyz,n),dot(iC.xyz,n))); }
`;
/* pada pass pantulan, bagian di bawah air ditarik ke permukaan sehingga tidak perlu clip plane */
const S_POS = `
vec4 proj(vec3 r){
#ifdef PREFL
  r.y=max(r.y,0.);
#endif
  return uVP*vec4(r,1.); }
`;
const VS_ROCK = S_FRAME + S_INST + S_POS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aM;
out vec3 vR; out vec3 vN; out vec2 vUv; out vec4 vM; out vec4 vF;
void main(){ vec3 r=xf(aPos); vR=r; vN=xn(aNrm.xyz); vUv=aUv; vM=vec4(aM.xy,iP.xy); vF=fogAt(r); gl_Position=proj(r); }`;
const FS_ROCK = S_FRAME + S_SHADOW + `
in vec3 vR; in vec3 vN; in vec2 vUv; in vec4 vM; in vec4 vF; uniform sampler2DArray uMat; uniform sampler2D uNoise,uWat; out vec4 o;
void main(){
  vec3 N=normalize(vN); vec3 toE=uEye.xyz-vR; float d=length(toE); vec3 V=toE/d; vec2 w=vR.xz+uOrg.xy;
  vec4 nz=texture(uNoise,vUv*.17+vM.z);
#ifdef PREFL
  float cav=texture(uMat,vec3(vUv,0.)).z; float veg=smoothstep(.38,.62,vM.y+(nz.r-.5)*.8); vec3 n=N; vec4 r1=vec4(.5,.5,cav,nz.b); float lf=.6;
#else
  vec4 r1=texture(uMat,vec3(vUv,0.)); vec4 r2=texture(uMat,vec3(vUv*3.7+.31,0.)); float nr=1./(1.+d*.012);
  float cav=r1.z*.68+r2.z*.32; float veg=smoothstep(.40,.60,vM.y+(nz.r-.5)*.85+(cav-.5)*.42);
  vec4 cn=texture(uMat,vec3(w/16.,4.)); float lf=cn.z;
  vec2 q=(r1.xy-.5)*2.3+(r2.xy-.5)*1.5*nr; vec3 T=normalize(vec3(N.z,0.,-N.x)+vec3(1e-4,0.,0.)); vec3 B=cross(N,T);
  vec3 n=normalize(N+T*q.x+B*q.y); vec3 nv=normalize(N*vec3(.8,1.,.8)+vec3(cn.x-.5,0.,cn.y-.5)*2.6*(.35+.65*nr)); n=normalize(mix(n,nv,veg));
#endif
  float y=vR.y;
  vec3 al=mix(vec3(.17,.155,.135),vec3(.60,.555,.475),smoothstep(.18,.78,cav)); al*=.86+.30*nz.b;
  al=mix(al,vec3(.125,.125,.125),smoothstep(.52,.86,r1.a)*.62*smoothstep(2.,12.,y)); al=mix(al,vec3(.52,.31,.16),smoothstep(.56,.80,nz.g)*.42);
  float wl=smoothstep(2.9+nz.r*1.6,1.1,y); al=mix(al,vec3(.055,.062,.040),wl*.90); al=mix(al,vec3(.62,.60,.52),smoothstep(.8,.0,abs(y-3.9-nz.r*1.4))*.30);
  vec3 gr=mix(vec3(.014,.036,.010),vec3(.070,.118,.024),lf*.75+nz.b*.35-.12); gr=mix(gr,vec3(.125,.125,.034),smoothstep(.60,.85,nz.g)*.35); al=mix(al,gr,veg);
  float ao=vM.x*mix(.48,1.,cav)*mix(1.,.55+.5*lf,veg);
  float nl=dot(n,uSun.xyz); float sh=0.;
#ifdef PREFL
  sh=.8;
#else
  if(nl>-.35) sh=shadowAt(vR,N);
#endif
  sh*=mix(1.,smoothstep(.36,.60,texture(uNoise,w/1024.+uEye.w*.0008).b),uMisc.y);
  vec3 am=mix(uAmbD.rgb,uAmbU.rgb,n.y*.5+.5);
  vec3 c=al*(uSunC.rgb*max(nl,0.)*sh+am*ao);
  c+=gr*veg*uSunC.rgb*uSunC.w*sh*pow(max(dot(-V,uSun.xyz),0.),3.)*(.25+lf*.7);
  /* cahaya kaustik dari air menari di dinding bawah */
#ifndef PREFL
  float kf=exp(-max(y-1.,0.)*.105)*uMisc.x*(1.-veg); if(kf>.02){ vec2 k=vec2(vUv.x*.62,vUv.y*.95); float ca=min(texture(uWat,k+uEye.w*vec2(.017,.021)).a,texture(uWat,k*1.27-uEye.w*vec2(.019,.012)).a); c+=al*uSunC.rgb*(smoothstep(.02,.75,ca)*.62+.05)*kf*(.30+.70*max(N.x*uSun.x+N.z*uSun.z,0.)+.35*max(-N.y,0.))*vec3(.80,1.,.90); }
  vec3 H=normalize(uSun.xyz+V); c+=uSunC.rgb*pow(max(dot(n,H),0.),mix(26.,90.,wl))*sh*max(nl,0.)*mix(.05,.55,wl)*(1.-veg);
#endif
  float rim=pow(1.-max(dot(N,V),0.),4.); c+=skyBase(vec3(-V.x,.1,-V.z))*rim*.10*ao;
  o=vec4(c*vF.a+vF.rgb,1.);
}`;

/* daun: kartu alpha dengan normal membulat dan cahaya tembus */
const VS_LEAF = S_FRAME + S_INST + S_POS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec2 aUv; layout(location=3) in vec4 aM;
out vec3 vR; out vec3 vN; out vec2 vUv; out vec4 vM; out vec4 vF;
void main(){ vec3 r=xf(aPos); float s=aM.z; float ph=uEye.w*1.7+(r.x+uOrg.x)*.0920388+(r.z+uOrg.y)*.1104466; r+=vec3(sin(ph),sin(ph*1.7)*.35,cos(ph*.8))*s*.32; vR=r; vN=xn(aNrm.xyz); vUv=aUv; vM=vec4(aM.xyw,iP.x); vF=fogAt(r); gl_Position=proj(r); }`;
const FS_LEAF = S_FRAME + S_SHADOW + `
in vec3 vR; in vec3 vN; in vec2 vUv; in vec4 vM; in vec4 vF; uniform sampler2D uLeaf; out vec4 o;
void main(){
  vec4 t=texture(uLeaf,vUv); vec2 dx=dFdx(vUv)*512.,dy=dFdy(vUv)*512.; float mip=max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy)))); float a=t.a*(1.+mip*.28);
#ifdef A2C
  a=clamp((a-.45)/max(fwidth(a),1e-3)+.5,0.,1.); if(a<.02) discard;
#else
  if(a<.45) discard; a=1.;
#endif
  float br=t.r/max(t.a,.12); vec3 N=normalize(vN); vec3 V=normalize(uEye.xyz-vR);
  vec3 al=mix(vec3(.016,.040,.010),vec3(.082,.135,.026),br*vM.y+vM.x*.22); al=mix(al,al.grb*vec3(1.25,.72,.8),smoothstep(.82,1.,vM.x)*.45); al=mix(al,vec3(.30,.25,.13),vM.z);
  float nl=dot(N,uSun.xyz); float sh=shadowAt(vR,N); vec3 am=mix(uAmbD.rgb,uAmbU.rgb,N.y*.5+.5);
  vec3 c=al*(uSunC.rgb*(max(nl,0.)*.85+max(nl*.5+.5,0.)*.15)*sh+am*(.62+.62*br));
  c+=al*vec3(1.15,1.22,.45)*uSunC.rgb*uSunC.w*sh*(pow(max(dot(-V,uSun.xyz),0.),4.)*1.15+.10)*(1.-vM.z)*(.4+.6*br);
  o=vec4(c*vF.a+vF.rgb,a);
}`;

/* ================= benda padat PBR: gerbang, topeng, permata, kepala naga, Garuda ================= */
const VS_SOLID = S_FRAME + S_INST + S_POS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=2) in vec4 aCol; layout(location=3) in vec4 aE;
out vec3 vR; out vec3 vN; out vec3 vO; out vec3 vON; out vec4 vC; out vec4 vE; flat out vec4 vP;
#ifndef DEPTHONLY
out vec4 vF;
#endif
#ifdef BIRD
uniform vec4 uWing; /* kepak, lentur, lipat, puntir */ uniform vec4 uTail;
vec2 rot(vec2 v,float a){ float c=cos(a),s=sin(a); return vec2(c*v.x-s*v.y,s*v.x+c*v.y); }
#endif
void main(){
  vec3 p=aPos,n=aNrm.xyz;
#ifdef BIRD
  float s=aNrm.w; if(abs(s)>.01&&abs(s)<=1.){ float k=sign(s),a=abs(s); vec3 h=vec3(.42*k,.16,-.5); vec3 q=p-h; q.x*=k; vec3 m=vec3(n.x*k,n.yz);
    float fo=-uWing.z*(.35+.85*a); q.xz=rot(q.xz,-fo); m.xz=rot(m.xz,-fo);
    float th=uWing.x*(.55+.45*a)+uWing.y*a*a; q.xy=rot(q.xy,th); m.xy=rot(m.xy,th); q.y+=sin(uEye.w*17.+a*9.+q.z*2.)*.012*a;
    q.x*=k; m.x*=k; p=q+h; n=m; }
  if(aE.w>.95){ vec3 h=vec3(0.,.14,1.7); vec3 q=p-h; q.yz=rot(q.yz,uTail.x); q.xy=rot(q.xy,uTail.y); q.x*=1.-.45*uWing.z; p=q+h; n.yz=rot(n.yz,uTail.x); }
#else
  if(aNrm.w<-.5){ float a=iP.w; vec3 h=vec3(0.,-.35,.5); vec3 q=p-h; float c=cos(a),s=sin(a); q.yz=vec2(c*q.y-s*q.z,s*q.y+c*q.z); n.yz=vec2(c*n.y-s*n.z,s*n.y+c*n.z); p=q+h; }
#endif
  vec3 r=xf(p); vR=r; vN=xn(n); vO=aPos*length(iA.xyz); vON=aNrm.xyz; vC=vec4(aCol.rgb*aCol.rgb,aCol.a); vE=aE; vP=iP;
#ifndef DEPTHONLY
  vF=fogAt(r);
#endif
  gl_Position=proj(r);
}`;
const FS_SOLID = S_FRAME + S_SHADOW + `
in vec3 vR; in vec3 vN; in vec3 vO; in vec3 vON; in vec4 vC; in vec4 vE; flat in vec4 vP; in vec4 vF;
uniform sampler2DArray uMat; uniform sampler2D uSky,uNoise; uniform vec4 uGlowC; uniform vec3 uNg[3]; out vec4 o;
vec3 env(vec3 r,float ro){ vec3 q=r; q.y=abs(q.y)*.92+.04; vec3 s=textureLod(uSky,skyUV(normalize(q)),1.+ro*6.5).rgb; if(r.y<0.) s=mix(s,uWDeep.rgb*uSunC.rgb+uAmbD.rgb*.6+s*.12,clamp(-r.y*3.+.25,0.,1.)); if(r.z>0.) s=mix(s,mix(uAmbD.rgb,uAmbU.rgb,r.y*.5+.5)*1.15,clamp(r.z*1.3,0.,1.)); return s; }
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(uEye.xyz-vR);
#ifdef TWOSIDE
  if(!gl_FrontFacing) N=-N;
#endif
  vec3 al=vC.rgb; float me=vC.a,ro=vE.x,em=vE.y,ao=vE.z;
#if !defined(PREFL) && !defined(BIRD)
  int ly=int(vE.w*8.+.5);
  if(ly>0&&ly<7){ vec3 an=abs(vON); vec2 u=an.x>an.y&&an.x>an.z?vO.zy:an.z>an.y?vO.xy:vO.xz; float sc=ly==1?.21:ly==2?.30:ly==3?.45:.28; vec4 t=texture(uMat,vec3(u*sc,float(ly==4?5:ly==5?0:ly)));
    vec2 q=(t.xy-.5)*1.9; vec3 T=normalize(cross(abs(N.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.),N)),B=cross(N,T); N=normalize(N+T*q.x+B*q.y);
    if(ly==3) al=mix(uNg[0],uNg[1],clamp(dot(al,vec3(.6)),0.,1.)); al*=mix(.42,1.25,smoothstep(.1,.75,t.z))*(.72+.52*t.a); ro=clamp(ro+(t.a-.5)*.25,.08,1.); ao*=mix(.5,1.,t.z);
    float mo=texture(uNoise,vO.xz*.045+vO.y*.03+vP.x).r; if(ly<3) al=mix(al,vec3(.045,.075,.022),smoothstep(.50,.72,mo+vON.y*.22)*.65*(1.-me)); float we=smoothstep(4.,.6,vR.y); if(ly<3) al*=1.-we*.6; }
#endif
#ifdef BIRD
  { vec2 u=vO.xz*.55; vec4 t=texture(uMat,vec3(u,5.)); vec2 q=(t.xy-.5)*.55; N=normalize(N+vec3(q.x,0.,q.y)); ro=clamp(ro+(t.a-.5)*.22,.10,1.); al*=.85+.3*t.a; }
#endif
  float nv=max(dot(N,V),.001),nl=max(dot(N,uSun.xyz),0.); vec3 H=normalize(V+uSun.xyz); float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
#ifdef PREFL
  float sh=.85;
#else
  float sh=nl>0.?shadowAt(vR,N):0.;
#endif
  vec3 f0=mix(vec3(.04),al,me); float a2=ro*ro; a2*=a2; float D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); float k=ro*.5+.1; float G=.25/((nv*(1.-k)+k)*(nl*(1.-k)+k)); vec3 F=f0+(1.-f0)*pow(1.-vh,5.);
  vec3 am=mix(uAmbD.rgb,uAmbU.rgb,N.y*.5+.5);
  vec3 c=al*(1.-me)*(uSunC.rgb*nl*sh+am*ao);
  c+=min(D*G,40.)*F*nl*sh*uSunC.rgb;
  vec4 r4=ro*vec4(-1.,-.0275,-.572,.022)+vec4(1.,.0425,1.04,-.04); float a4=min(r4.x*r4.x,exp2(-9.28*nv))*r4.x+r4.y; vec2 ab=vec2(-1.04,1.04)*a4+r4.zw;
  c+=env(reflect(-V,N),ro)*(f0*ab.x+ab.y)*ao;
  c+=vP.y*(al*4.+vec3(1.1,.8,.5))*uMisc.w; /* kilat saat terkena tembakan */
  vec3 gl=uGlowC.rgb; c+=(em>.6?gl:vC.rgb*3.2)*smoothstep(.02,1.,em)*uGlowC.w*(1.+vP.z)*uMisc.w;
  o=vec4(c*vF.a+vF.rgb,1.);
}`;

/* ================= tubuh naga: satu tabung, tulang belakang dibaca dari tekstur ================= */
const VS_NAGA = S_FRAME + S_POS + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=7) in vec4 iP; /* baris, kilat, jumlah sendi, palet */
uniform sampler2D uSpine; out vec3 vR; out vec3 vN; out vec3 vT; out vec4 vQ; flat out vec4 vP;
#ifndef DEPTHONLY
out vec4 vF;
#endif
vec4 J(int i,int r){ return texelFetch(uSpine,ivec2(clamp(i,0,int(iP.z)-1),int(iP.x)*2+r),0); }
vec4 cr(vec4 a,vec4 b,vec4 c,vec4 d,float t){ return .5*((2.*b)+(c-a)*t+(2.*a-5.*b+4.*c-d)*t*t+(3.*b-a-3.*c+d)*t*t*t); }
vec4 dcr(vec4 a,vec4 b,vec4 c,vec4 d,float t){ return .5*((c-a)+2.*(2.*a-5.*b+4.*c-d)*t+3.*(3.*b-a-3.*c+d)*t*t); }
void main(){
  float f=aPos.x*(iP.z-1.); int i=int(floor(f)); float t=f-float(i); vec4 a=J(i-1,0),b=J(i,0),c=J(i+1,0),d=J(i+2,0);
  vec4 q=cr(a,b,c,d,t); vec3 T=normalize(dcr(a,b,c,d,t).xyz+1e-5); vec3 U=normalize(mix(J(i,1).xyz,J(i+1,1).xyz,t)); vec3 S=normalize(cross(T,U)); U=cross(S,T);
  float r=max(q.w,0.); float an=aPos.y; vec3 e=S*sin(an)+U*cos(an); vec3 p=q.xyz+e*r*(1.+.10*cos(an*2.))+U*aPos.z*r*(.75+.35*sin(aPos.x*160.));
  vR=p; vN=aPos.z>0.||aNrm.w>.5?S*aNrm.x+T*.15:e; vT=T; vQ=vec4(aPos.x*iP.z*.42,an/6.2831853,aNrm.w,aPos.z); vP=iP;
#ifndef DEPTHONLY
  vF=fogAt(p);
#endif
  gl_Position=proj(p);
}`;
const FS_NAGA = S_FRAME + S_SHADOW + `
in vec3 vR; in vec3 vN; in vec3 vT; in vec4 vQ; flat in vec4 vP; in vec4 vF; uniform sampler2DArray uMat; uniform sampler2D uSky; uniform vec3 uNg[3]; out vec4 o;
void main(){
  vec3 N=normalize(vN),V=normalize(uEye.xyz-vR); if(vQ.z>.5&&!gl_FrontFacing) N=-N; vec3 T=normalize(vT),B=normalize(cross(N,T)); float th=abs(fract(vQ.y+.5)-.5)*2.; /* 0 punggung, 1 perut */
  vec4 t=texture(uMat,vec3(vQ.y*5.,vQ.x*.9,3.)); float be=smoothstep(.70,.80,th)*(1.-vQ.z); float bp=smoothstep(.0,.22,abs(fract(vQ.x*2.6)-.5)); vec2 q=(t.xy-.5)*2.2*(1.-be);
  N=normalize(N+B*q.x+T*(q.y+be*(bp-.7)*.35)); vec3 al=mix(uNg[0],uNg[1],smoothstep(.30,.85,t.z)*(.45+.55*t.a)*(1.-th*.6)); al=mix(al,uNg[2]*.55*(.5+.5*bp),be); al=mix(al,uNg[2]*vec3(.9,.35,.2)*(.35+.65*fract(vQ.x*3.)),vQ.z);
  float me=mix(.55,.05,max(be,vQ.z)),ro=mix(.34,.62,be); float cav=mix(mix(.35,1.,t.z),1.,max(be,vQ.z));
  float nv=max(dot(N,V),.001),nl=max(dot(N,uSun.xyz),0.); vec3 H=normalize(V+uSun.xyz); float nh=max(dot(N,H),0.); float sh=nl>0.?shadowAt(vR,N):0.;
  float a2=ro*ro; a2*=a2; float D=a2/(PI*pow(nh*nh*(a2-1.)+1.,2.)); vec3 f0=mix(vec3(.05),al,me); vec3 F=f0+(1.-f0)*pow(1.-nv,5.);
  vec3 am=mix(uAmbD.rgb,uAmbU.rgb,N.y*.5+.5); vec3 c=al*(1.-me*.7)*(uSunC.rgb*nl*sh+am*cav); c+=min(D*.3,20.)*f0*nl*sh*uSunC.rgb;
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.03; c+=textureLod(uSky,skyUV(normalize(R)),1.+ro*6.).rgb*F*cav*.85; c+=uSunC.rgb*al*vQ.z*max(dot(-N,uSun.xyz),0.)*.8;
  c+=uNg[1]*uMisc.z*smoothstep(.55,.95,t.a)*(.6+.4*sin(vQ.x*1.6-uEye.w*4.))*2.2*(1.-be)*(1.-vQ.z);
  c+=vP.y*(al*5.+vec3(.55,.36,.2))*(.35+.65*t.z)*uMisc.w; float wt=smoothstep(3.,.0,vR.y); c*=1.-.35*wt; o=vec4(c*vF.a+vF.rgb,1.);
}`;
const FS_DEPTH = S_PREC + `void main(){}`;

/* ================= efek transparan ================= */
const VS_GLOW = S_FRAME + `
layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec2 q; flat out vec4 b; flat out vec4 e; out float f;
void main(){ vec2 c=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=c; b=iB; e=iC; float r=iC.x; vec2 k=vec2(c.x*cos(r)-c.y*sin(r),c.x*sin(r)+c.y*cos(r)); vec3 p=iA.xyz; vec3 R=normalize(uCR.xyz),U=normalize(uCU.xyz);
#ifdef PREFL
  U=-U; if(p.y<0.) p.y=0.;
#endif
  p+=(R*k.x+U*k.y)*iA.w; f=fogAt(iA.xyz).a; gl_Position=uVP*vec4(p,1.); }`;
const FS_GLOW = S_FRAME + `in vec2 q; flat in vec4 b; flat in vec4 e; in float f; uniform sampler2D uNoise; out vec4 o;
void main(){ float r=length(q); if(r>1.) discard; vec3 c=b.rgb; float a=0.; vec3 x=vec3(0.); float k=b.w;
  if(k<.5){ a=exp(-r*r*5.)-.0067; }
  else if(k<1.5){ float co=smoothstep(.40,.26,r); a=exp(-r*r*7.)*.9+smoothstep(.10,.0,abs(r-.42))*1.3; x=vec3(2.6)*co; }
  else if(k<2.5){ float w=.10+.16*(1.-e.y); a=smoothstep(w,0.,abs(r-.82))*(1.-e.y); a+=(1.-e.y)*.12*r*r; }
  else if(k<3.5){ vec2 z=abs(q); a=exp(-r*r*16.)*1.2+max(0.,.016/(z.x*z.y*9.+.012)-.16)*pow(1.-r,2.)*1.2; }
  else if(k<4.5){ float n=texture(uNoise,q*.35+uEye.w*.12).g; a=pow(r,5.)*.9*smoothstep(1.,.93,r)+.10*n*r+smoothstep(.62,.75,n)*.35*r; }
  else { float an=atan(q.y,q.x); float sg=step(.35,abs(fract(an/6.2831853*4.+.125+uEye.w*.12)-.5)); a=smoothstep(.055,.02,abs(r-.86))*sg*1.4; }
  o=vec4((c*a+x)*f*uMisc.w,0.); }`;

const VS_BOLT = S_FRAME + `
layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; out vec2 q; flat out vec4 c; flat out float k; out vec4 f; out float ln;
void main(){ vec2 v=vec2(gl_VertexID&1,gl_VertexID>>1); vec3 a=iA.xyz,b=iB.xyz,m=mix(a,b,v.y); vec3 ax=normalize(b-a+1e-5); vec3 s=normalize(cross(ax,m-uEye.xyz)+1e-6); m+=s*(v.x*2.-1.)*iA.w; q=vec2(v.x*2.-1.,v.y); c=iC; k=iB.w; f=fogAt(m); ln=length(b-a); gl_Position=uVP*vec4(m,1.); }`;
const FS_BOLT = S_FRAME + `in vec2 q; flat in vec4 c; flat in float k; in vec4 f; in float ln; uniform sampler2D uNoise; out vec4 o;
void main(){ float x=abs(q.x);
  if(k<.5){ float t=1.-x; float l=smoothstep(0.,.25,q.y)*smoothstep(1.,.72,q.y); o=vec4((c.rgb*t*t*1.6+vec3(1.6)*smoothstep(.45,.0,x))*l*c.a*f.a*uMisc.w,0.); }
  else if(k<1.5){ /* sinar laser */ float n=texture(uNoise,vec2(q.x*.12+uEye.w*.9,q.y*ln*.012-uEye.w*2.6)).r; float t=1.-x; float co=smoothstep(.34+.16*n,.10,x); o=vec4((c.rgb*(t*t*1.3+.7*n*t)+vec3(4.2)*co)*c.a*f.a*uMisc.w,0.); }
  else if(k<2.5){ /* tirai gerbang */ vec2 u=vec2(q.x*.35,q.y*1.1); float n=texture(uNoise,u*vec2(1.4,.45)-vec2(0.,uEye.w*.22)).r*texture(uNoise,u*vec2(2.6,.8)+vec2(.3,-uEye.w*.35)).b*2.; float e=pow(x,3.)*.55+pow(1.-q.y,3.)*.5; float a=(n*n*1.1+e*.8+smoothstep(.03,.0,abs(fract(q.y*7.-uEye.w*.7)-.5))*.10)*smoothstep(1.,.80,q.y); o=vec4(c.rgb*a*c.a*f.a*uMisc.w,0.); }
  else if(k<3.5){ /* garis peringatan */ o=vec4(c.rgb*(1.-x)*c.a*(.6+.4*sin(q.y*ln*.5-uEye.w*30.))*uMisc.w,0.); }
  else { /* air terjun */ float n=texture(uNoise,vec2(q.x*.22+k*.37,q.y*ln*.011+uEye.w*.40)).r*.55+texture(uNoise,vec2(q.x*.6+k,q.y*ln*.03+uEye.w*.75)).a*.45; float st=texture(uNoise,vec2(q.x*.9+k*3.,q.y*ln*.006+uEye.w*.30)).b; float a=smoothstep(1.,.30,x+(n-.5)*.9)*smoothstep(.36,.66,n*.6+st*.55)*smoothstep(0.,.05,q.y); vec3 w=(uSunC.rgb*.42+uAmbU.rgb*.9)*(.7+.5*n); a*=c.a; o=vec4((w*f.a+f.rgb)*a,a); }
}`;

/* partikel tanpa simulasi CPU: posisi dihitung dari waktu lahir di vertex shader */
const VS_PART = S_FRAME + `
layout(location=0) in vec4 iA; layout(location=1) in vec4 iB; layout(location=2) in vec4 iC; layout(location=3) in vec4 iD; uniform vec4 uPO; out vec2 q; flat out vec4 c; flat out float k; out float ag; out vec4 f; flat out float sd;
void main(){ float t=uPO.w-iA.w; float L=iB.w; if(t<0.||t>=L||L<=0.){ gl_Position=vec4(2.,2.,2.,1.); q=vec2(0.); c=vec4(0.); k=0.; ag=1.; f=vec4(0.); sd=0.; return; }
  float a=t/L; float dr=iC.z; float g=iC.w; float m=dr>.01?(1.-exp(-dr*t))/dr:t; vec3 v=iB.xyz; vec3 p=iA.xyz+uPO.xyz+v*m; p.y-=.5*g*t*t; vec3 vt=v*exp(-dr*t)-vec3(0.,g*t,0.);
  float z=mix(iC.x,iC.y,1.-(1.-a)*(1.-a)); vec2 e=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.; q=e; vec3 R=normalize(uCR.xyz),U=normalize(uCU.xyz); k=floor(iD.w); sd=fract(iD.w);
  if(k<.5){ vec3 ax=normalize(vt+1e-4); vec3 s=normalize(cross(ax,p-uEye.xyz)+1e-6); p+=s*e.x*z+ax*e.y*(z+length(vt)*.022); }
  else { float r=sd*6.28+t*(sd-.5)*2.; p+=(R*(e.x*cos(r)-e.y*sin(r))+U*(e.x*sin(r)+e.y*cos(r)))*z; }
  if(k>.5&&k<2.5) p.y=max(p.y,.15); ag=a; c=vec4(iD.rgb,1.); f=fogAt(p); gl_Position=uVP*vec4(p,1.); }`;
const FS_PART = S_FRAME + `in vec2 q; flat in vec4 c; flat in float k; in float ag; in vec4 f; flat in float sd; uniform sampler2D uNoise; out vec4 o;
void main(){ float r=length(q);
  if(k<.5){ float a=pow(max(1.-abs(q.x),0.),2.)*max(1.-q.y*q.y,0.)*(1.-ag*ag); o=vec4(c.rgb*a*f.a*uMisc.w,0.); return; }
  if(r>1.) discard;
  if(k<1.5){ float n=texture(uNoise,q*.24+sd*7.).r*.6+texture(uNoise,q*.6+sd*3.).b*.4; float a=smoothstep(1.,.15,r+(.5-n)*1.1)*smoothstep(0.,.10,ag)*(1.-ag)*(1.-ag*.5); vec3 l=c.rgb*(uSunC.rgb*(.35+.35*q.y+.3*n)+uAmbU.rgb*.8); a*=.62; o=vec4((l*f.a+f.rgb)*a,a); }
  else if(k<2.5){ float n=texture(uNoise,q*.45+sd*5.).g; float a=smoothstep(1.,.1,r+(.55-n)*1.5)*(1.-ag)*.52; vec3 l=(uSunC.rgb*.36+uAmbU.rgb*.8)*c.rgb; o=vec4((l*f.a+f.rgb)*a,a); }
  else if(k<3.5){ float a=(exp(-r*r*6.)-.0025)*(1.-ag); o=vec4(c.rgb*a*f.a*2.*uMisc.w,0.); }
  else { float n=texture(uNoise,q*.3+sd*7.+ag*.2).r; float h=max(1.-r-ag*.55+(n-.5)*1.1,0.); vec3 fi=c.rgb*h*3.2+vec3(3.,2.4,1.6)*pow(h,3.)*(1.-ag); float a=clamp(h*1.6,0.,1.)*(1.-ag)*.55*smoothstep(.1,.6,ag); o=vec4(fi*(1.-ag)*f.a*uMisc.w,a); }
}`;

const VS_TRAIL = S_FRAME + `layout(location=0) in vec4 aP; layout(location=1) in vec4 aC; out vec4 c; out float s; void main(){ s=aP.w; c=aC; c.a*=smoothstep(7.,17.,length(aP.xyz-uEye.xyz)); gl_Position=uVP*vec4(aP.xyz,1.); }`;
const FS_TRAIL = S_FRAME + `in vec4 c; in float s; out vec4 o; void main(){ float x=1.-abs(s); o=vec4(c.rgb*c.a*x*x*(1.+x)*uMisc.w,0.); }`;

/* ================= post-processing ================= */
const FS_DOWN = S_PREC + `in vec2 vUv; uniform sampler2D uSrc; uniform vec4 uT; /* texel, batas uv */ uniform vec2 uS; uniform vec2 uTh; out vec4 o;
vec3 s(vec2 u){ return min(texture(uSrc,min(u,uT.zw)).rgb,vec3(64.)); }
void main(){ vec2 u=vUv*uS; vec2 h=uT.xy; vec3 a=s(u); vec3 b=s(u-h),c=s(u+h),d=s(u+vec2(h.x,-h.y)),e=s(u-vec2(h.x,-h.y));
#ifdef FIRST
  vec3 W=vec3(.2126,.7152,.0722); float wa=1./(1.+dot(a,W)),wb=1./(1.+dot(b,W)),wc=1./(1.+dot(c,W)),wd=1./(1.+dot(d,W)),we=1./(1.+dot(e,W)); vec3 r=(a*4.*wa+b*wb+c*wc+d*wd+e*we)/(4.*wa+wb+wc+wd+we);
  float l=max(r.r,max(r.g,r.b)); float k=clamp(l-uTh.x+uTh.y,0.,2.*uTh.y); k=k*k/(4.*uTh.y+1e-4); r*=max(k,l-uTh.x)/max(l,1e-4); o=vec4(r,1.);
#else
  o=vec4((a*4.+b+c+d+e)*.125,1.);
#endif
}`;
const FS_UP = S_PREC + `in vec2 vUv; uniform sampler2D uSrc; uniform vec4 uT; uniform vec2 uS; uniform float uK; out vec4 o; vec3 s(vec2 u){ return texture(uSrc,min(u,uT.zw)).rgb; }
void main(){ vec2 u=vUv*uS,h=uT.xy; vec3 r=s(u+vec2(-h.x*2.,0.))+s(u+vec2(0.,h.y*2.))+s(u+vec2(h.x*2.,0.))+s(u+vec2(0.,-h.y*2.)); r+=2.*(s(u+vec2(-h.x,h.y))+s(u+h)+s(u+vec2(h.x,-h.y))+s(u-h)); o=vec4(r/12.*uK,1.); }`;
const FS_RAYS = S_PREC + `in vec2 vUv; uniform sampler2D uSrc; uniform vec2 uC; uniform vec4 uR; /* panjang, luruh, skala uv */ uniform vec2 uMax; out vec4 o;
void main(){ vec2 d=(uC-vUv)*uR.x/8.; vec2 u=vUv; vec3 c=vec3(0.); float w=1.,t=0.; for(int i=0;i<8;i++){ vec2 q=clamp(u,vec2(0.),vec2(1.)); c+=min(texture(uSrc,min(q*uR.zw,uMax)).rgb,vec3(9.))*w; t+=w; w*=uR.y; u+=d; } o=vec4(c/t,1.); }`;
const FS_COMP = S_PREC + `in vec2 vUv; uniform sampler2D uSrc,uBloom,uRays; uniform vec4 uT; uniform vec4 uS; /* skala hdr, skala bloom */ uniform vec4 uG; /* eksposur, bloom, rays, waktu */ uniform vec4 uH; /* vinyet, aberasi, blur radial, kontras */ uniform vec3 uTintL,uTintH; uniform vec4 uFl; uniform vec4 uBm; uniform vec2 uCen; out vec4 o;
vec3 rd(vec2 u){ return texture(uSrc,min(u*uS.xy,uT.zw)).rgb; }
vec3 aces(vec3 c){ c=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*c; vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.4329510)+.238081; c=a/b; return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.); }
float lu(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
void main(){ vec2 u=vUv; vec2 px=uT.xy/uS.xy; vec3 c;
#ifdef FXAA
  vec3 m=rd(u); vec3 a=rd(u+vec2(-px.x,-px.y)*.75),b=rd(u+vec2(px.x,-px.y)*.75),e=rd(u+vec2(-px.x,px.y)*.75),f=rd(u+vec2(px.x,px.y)*.75);
  #define TM(x) lu((x)/(1.+(x)))
  float lm=TM(m),la=TM(a),lb=TM(b),le=TM(e),lf=TM(f); float mn=min(lm,min(min(la,lb),min(le,lf))),mx=max(lm,max(max(la,lb),max(le,lf)));
  if(mx-mn>max(.035,mx*.10)){ vec2 d=vec2(-((la+lb)-(le+lf)),((la+le)-(lb+lf))); float rd1=max((la+lb+le+lf)*.03,.008); float r=1./(min(abs(d.x),abs(d.y))+rd1); d=clamp(d*r,-6.,6.)*px; vec3 A=.5*(rd(u-d*.1667)+rd(u+d*.1667)); vec3 B=A*.5+.25*(rd(u-d*.5)+rd(u+d*.5)); float lB=TM(B); c=lB<mn||lB>mx?A:B; }
  else { vec3 av=(a+b+e+f)*.25; c=max(m+(m-av)*uBm.w,vec3(0.)); c=clamp(c,min(m,min(min(a,b),min(e,f))),max(m,max(max(a,b),max(e,f)))); }
#else
  c=rd(u); if(uBm.w>.01){ vec3 a=rd(u+vec2(px.x,0.)),b=rd(u-vec2(px.x,0.)),e=rd(u+vec2(0.,px.y)),f=rd(u-vec2(0.,px.y)); vec3 s=max(c+(c-(a+b+e+f)*.25)*uBm.w,vec3(0.)); c=clamp(s,min(c,min(min(a,b),min(e,f))),max(c,max(max(a,b),max(e,f)))); }
#endif
  vec2 q=u-uCen; float r2=dot(u-.5,u-.5);
  if(uH.z>.001){ vec3 s=c; vec2 d=q*uH.z; for(int i=1;i<6;i++) s+=rd(u-d*float(i)*.2); c=mix(c,s/6.,smoothstep(.01,.16,dot(q,q))); }
  if(uH.y>.0005){ vec2 d=(u-.5)*uH.y; c.r=rd(u-d).r; c.b=rd(u+d).b; }
  vec3 bl=texture(uBloom,min(u*uS.zw,uBm.xy)).rgb; c+=bl*uG.y; c+=texture(uRays,u).rgb*uG.z;
  c*=uG.x; c*=1.-uH.x*smoothstep(.10,.75,r2*1.6); { float fa=uFl.a*(.22+1.5*smoothstep(.04,.42,r2)); fa=min(fa,.9); c=c*(1.-fa)+uFl.rgb*fa*1.6; }
  c=aces(c*1.55); float l=lu(c); c=mix(c,smoothstep(0.,1.,c),uH.w); c*=mix(uTintL,uTintH,smoothstep(.0,.75,l)); c=mix(vec3(lu(c)),c,uBm.z);
  c=pow(clamp(c,0.,1.),vec3(1./2.2)); float g=fract(52.9829189*fract(dot(gl_FragCoord.xy+fract(uG.w)*61.,vec2(.06711056,.00583715)))); c+=(g-.5)*.018; o=vec4(c,1.); }`;
