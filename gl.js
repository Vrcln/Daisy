/* WebGL 2 renderer. Everything on screen is lettering: petals/leaves/sepals/stem are meshes whose
   fragments sample the phrase atlas row-by-row; stroke-sampled glints ride the same geometry. */
(function () {
  const S = window.Scene, FW = S.FW, FH = S.FH, NINST = S.NINST, MESH_N = S.MESH_N, MAXROWS = S.MAXROWS, STRIDE = S.STRIDE;
  const HEAD = '#version 300 es\nprecision highp float;\nprecision highp int;\nprecision highp sampler2D;\n';

  // ---------------------------------------------------------------- shared surface code (mirror of scene.js)
  const SURF = `
uniform sampler2D uParams;
const float PI=3.14159265359;
vec4 prm(int k,int i){return texelFetch(uParams,ivec2(k,i),0);}
vec3 stemC(float v){float w=1.0-v;return vec3(0.6*w*w*(1.0+0.3*sin(3.0*v)),mix(-3.9,0.09,v),0.22*sin(2.4*v)*w);}
float scalV(float u,float v,vec4 c){
  float sk=0.5+0.5*cos(u*(5.0+floor(c.y*3.0))*2.2+c.y*6.2831853);
  return v*(1.0-c.z*sk*smoothstep(0.55,1.0,v));}
float profG(int kind,float vl,vec4 c,vec4 d){
  if(kind==5||kind==6) return 1.0;
  vec2 sh=kind==0?vec2(0.85,0.40):(kind==1?vec2(0.62,1.1):vec2(0.45,0.9));
  float p=pow(max(sin(PI*pow(max(vl,1e-4),sh.x)),0.0),sh.y);
  p*=1.0+0.025*sin(vl*13.0+c.y*20.0)+0.015*sin(vl*29.0+c.y*7.0);
  p*=1.0-d.w*fract(vl*18.0+c.y);
  return p;}
float latF(int inst,float u,float v){
  vec4 c=prm(2,inst),d=prm(3,inst);int kind=int(d.y+0.5);
  if(kind==3) return u+0.5;
  if(kind==5||kind==6) return 0.5+0.5*u;
  return 0.5+0.5*u*profG(kind,v,c,d);}
vec3 surfPos(int inst,float u,float v){
  vec4 a=prm(0,inst),b=prm(1,inst),c=prm(2,inst),d=prm(3,inst),e=prm(4,inst);
  int kind=int(d.y+0.5);
  if(kind==3){float ang=u*PI;float rad=b.x/(2.0*PI)*mix(1.12,0.82,v);
    return stemC(v)+rad*vec3(sin(ang),0.0,cos(ang));}
  if(kind==5) return vec3(u*0.5*b.x,a.z,(0.5-v)*a.w)+e.xyz;
  if(kind==6){float rr=a.w*(1.0-1.0*v),rn=rr/a.w,an=u*PI;return vec3(rr*cos(an),a.z+b.x*(1.0-rn*rn),-rr*sin(an))+e.xyz;}
  if(kind==4){float rr=min(u*u+v*v,1.0);return vec3(u*a.w,a.z+b.x*(1.0-rr),v*a.w)+e.xyz;}
  float L=a.w,W=b.x;
  float vl=scalV(u,v,c);
  float prof=profG(kind,vl,c,d);
  float phi0=c.w,A=b.y,pw=d.x,roll=b.w;
  vec2 ax=vec2(0.0);
  const int NS=14;
  float dv=vl/float(NS);
  for(int i=0;i<NS;i++){
    float s=(float(i)+0.5)*dv;
    float ph=phi0+(A-phi0)*pow(s,pw)+roll*pow(smoothstep(0.65,1.0,s),2.0);
    ax+=vec2(sin(ph),cos(ph))*(dv*L);}
  float pT=phi0+(A-phi0)*pow(vl,pw)+roll*pow(smoothstep(0.65,1.0,vl),2.0);
  vec2 nt=vec2(-cos(pT),sin(pT));
  float lat=u*0.5*W*prof;
  float off=(kind==1)?b.z*abs(lat)*(1.0-0.4*vl):b.z*lat*lat/W*(1.2-0.7*vl);
  vec3 lp=vec3(a.y+ax.x+nt.x*off,a.z+ax.y+nt.y*off,lat);
  float cs=cos(a.x),sn=sin(a.x);
  return vec3(lp.x*cs+lp.z*sn,lp.y,-lp.x*sn+lp.z*cs)+e.xyz;}
vec3 surfNormal(int inst,float u,float v){
  float vc=clamp(v,0.012,0.988);
  vec3 pu=surfPos(inst,clamp(u+0.02,-1.0,1.0),vc)-surfPos(inst,clamp(u-0.02,-1.0,1.0),vc);
  vec3 pv=surfPos(inst,u,vc+0.008)-surfPos(inst,u,vc-0.008);
  vec3 cr=cross(pu,pv);return cr/max(length(cr),1e-9);}
float h11(float x){return fract(sin(x*127.1)*43758.5453);}
vec3 h31(float x){return fract(sin(vec3(x*127.1,x*311.7,x*74.7))*43758.5453);}
`;

  // ---------------------------------------------------------------- mesh
  const VS_MESH = HEAD + SURF + `
layout(location=0) in vec2 aUV;
uniform mat4 uVP;uniform vec3 uEye;uniform float uPx;
out vec3 vPos;out vec3 vN;out vec4 vT;flat out int vInst;
void main(){
  int inst=gl_InstanceID;
  vec4 d=prm(3,inst),a=prm(0,inst);
  int kind=int(d.y+0.5);
  float u=aUV.x,v=aUV.y;
  vec3 p=surfPos(inst,u,v);
  vec3 n=surfNormal(inst,u,v);
  float CHw=(kind==3?4.0:a.w)/max(d.z,1.0);
  float rowPx=CHw*uPx/length(uEye-p);
  vPos=p;vN=n;vInst=inst;
  vT=vec4(latF(inst,u,v),v,u,rowPx);
  gl_Position=uVP*vec4(p,1.0);
}`;
  const FS_MESH = HEAD + SURF + `
uniform sampler2D uAtlas;uniform sampler2D uLayout;
uniform vec3 uEye;uniform float uReveal;uniform ivec3 uSpecial;uniform int uIdMode;
in vec3 vPos;in vec3 vN;in vec4 vT;flat in int vInst;
out vec4 o;
void main(){
  if(uIdMode==0&&uReveal<0.02) discard;
  int inst=vInst;
  vec4 d=prm(3,inst);
  int kind=int(d.y+0.5);float rows=d.z;
  vec3 N=normalize(vN),V=normalize(uEye-vPos);
  bool front=dot(N,V)>0.0;
  if(!front) N=-N;
  float NV=clamp(dot(N,V),0.0,1.0);
  float ty=vT.y*rows;float kf=floor(ty);
  int kk=clamp(int(kf),0,int(rows)-1);
  float fy=ty-kf;
  float txc=front?vT.x:(kind==3?-vT.x:1.0-vT.x);   // mirror only when seen from behind, so text always reads correctly
  vec4 pa=prm(0,inst);
  float Kr=1.0;
  if(kind==6){float rk=pa.w*(1.0-1.0*((float(kk)+0.5)/rows));Kr=max(1.0,floor(6.2831853*rk/(4.0*(pa.w*1.0/rows))+0.5));}
  float fx=(kind==3)?fract(txc):(kind==6?fract(txc*Kr):clamp(txc,0.0,1.0));
  int ph=int(texelFetch(uLayout,ivec2(kk,inst),0).r*255.0+0.5);
  float col=float(ph%8),row=float(ph/8);
  vec2 uv=vec2((col+fx)/8.0,(row+1.0-fy)/18.0);
  vec2 gx=vec2(dFdx(txc)*Kr/8.0,-dFdx(ty)/18.0),gy=vec2(dFdy(txc)*Kr/8.0,-dFdy(ty)/18.0);
  float ink=textureGrad(uAtlas,uv,gx,gy).r;
  if(uIdMode==1){
    if(!front||ink<0.25) o=vec4(0.0,0.0,0.0,1.0);
    else o=vec4(float(ph+1)/255.0,float(kind+1)/8.0,float(inst+1)/255.0,1.0);
    return;}
  float halo=textureGrad(uAtlas,uv,gx*7.0,gy*7.0).r;
  float v=vT.y;
  float edge=(kind==3||kind==5||kind==6)?1.0:smoothstep(1.0,0.93,abs(vT.z));
  if(kind==5&&ink+halo<0.035) discard;
  float botFade=(kind==3)?smoothstep(0.0,0.10,v):1.0;
  float focus=smoothstep(3.0,15.0,vT.w);
  vec3 Ld=normalize(vec3(-0.45,0.8,0.5));
  float dif=0.35+0.65*max(dot(N,Ld),0.0);
  float fres=pow(1.0-NV,2.4);
  float rh=h11(float(kk)*1.7+float(inst)*9.13);
  vec3 tc,fillC;
  if(kind==0){
    vec3 vio=vec3(0.58,0.34,1.0),soft=vec3(0.76,0.58,1.0),rim=vec3(0.88,0.76,1.0);
    tc=mix(vio,soft,smoothstep(0.1,0.85,v));
    tc=mix(tc,rim,smoothstep(0.82,1.0,v)*0.7);
    if(rh>0.55) tc=mix(tc,soft,0.5);
    if(ph==uSpecial.x) tc=vec3(1.0,0.90,0.68);                       // English: warm ivory
    if(inst==21){ if(ph==uSpecial.y) tc=vec3(1.0,0.55,0.80); if(ph==uSpecial.z) tc=vec3(1.0); } // neighbours: pink, white
    fillC=mix(vec3(0.045,0.012,0.12),vec3(0.20,0.09,0.42),smoothstep(0.0,0.7,v));
    fillC=mix(fillC,vec3(0.34,0.24,0.55),smoothstep(0.85,1.0,v)*0.6);
  }else if(kind==6){
    tc=mix(vec3(0.95,0.55,0.12),vec3(1.0,0.78,0.34),rh);
    fillC=mix(vec3(0.030,0.014,0.004),vec3(0.13,0.06,0.012),smoothstep(0.0,1.0,v));
  }else if(kind==5){
    tc=mix(vec3(1.0,0.66,0.16),vec3(1.0,0.86,0.45),clamp(ink,0.0,1.0));
    fillC=vec3(0.0);
  }else{
    vec3 em=vec3(0.04,0.86,0.38),mint=vec3(0.26,1.0,0.55);
    tc=mix(em,mint,0.25+0.6*rh);
    fillC=mix(vec3(0.01,0.07,0.04),vec3(0.05,0.30,0.18),smoothstep(0.0,0.8,v));
  }
  float shade=(kind==0)?mix(0.45,1.0,smoothstep(0.0,0.35,v)):1.0;
  float gain=(0.5+0.7*dif+0.5*fres)*shade;
  float wide=1.0-focus;
  float dim=(kind==6)?0.7:1.0;
  vec3 letters=tc*(ink*(1.6-0.4*smoothstep(8.0,40.0,vT.w))+halo*0.5*(1.0-0.65*smoothstep(6.0,30.0,vT.w)))*gain*(focus+wide*3.2)*edge*botFade*dim;
  vec3 c=fillC*(0.35+0.9*dif)*0.55;
  c+=tc*0.16*dif*(1.0-focus)*botFade;
  float lip=(kind==0)?smoothstep(0.84,0.99,v)*(0.3+0.7*fres):0.0;
  c+=vec3(0.80,0.66,1.0)*lip*0.55;
  c+=((kind==0)?vec3(0.62,0.44,1.0):((kind==5||kind==6)?vec3(0.9,0.55,0.1):vec3(0.15,0.9,0.45)))*fres*0.28;
  c+=letters;
  c*=uReveal*botFade;
  float mx=max(max(c.r,c.g),max(c.b,1e-4));c=c*(1.0-exp(-mx*1.5))/mx;   // hue-preserving: bright violet stays violet, bright green stays green
  o=vec4(c,1.0);
}`;

  // ---------------------------------------------------------------- stroke-sampled glints
  const VS_PTS = HEAD + SURF + `
layout(location=0) in vec4 aA;layout(location=1) in vec4 aB;
uniform mat4 uVP;uniform vec3 uEye;uniform float uPx,uTime;
out vec4 vC;
void main(){
  int inst=int(aA.x+0.5);
  vec4 d=prm(3,inst),a=prm(0,inst);
  int kind=int(d.y+0.5);float rows=max(d.z,1.0);
  float u,v,vis=1.0;
  if(kind==4){u=aA.z*2.0-1.0;v=aA.w*2.0-1.0;}
  else{
    v=(aA.y+1.0-aA.w)/rows;
    if(kind==3){float tx=aA.z;u=tx-0.5;if(aB.x>0.5)u+=(tx<0.5?1.0:-1.0);}
    else if(kind==6){float rk=a.w*(1.0-1.0*((aA.y+0.5)/rows));float K=max(1.0,floor(6.2831853*rk/(4.0*(a.w*1.0/rows))+0.5));float j=floor(aB.x*K);u=((j+aA.z)/K)*2.0-1.0;}
    else{vec4 c=prm(2,inst);float pr=profG(kind,v,c,d);u=(2.0*aA.z-1.0)/max(pr,1e-3);if(abs(u)>0.97)vis=0.0;}
  }
  vec3 p=surfPos(inst,u,v);
  vec3 n=(kind==4)?vec3(0.0,1.0,0.0):surfNormal(inst,u,v);
  float e=clamp((uTime+1.0-aB.z*0.9)/0.6,0.0,1.0);e=1.0-pow(1.0-e,3.0);
  vec3 sc=h31(aB.x*91.7+3.1)*2.0-1.0;
  vec3 st=normalize(sc+vec3(1e-4))*(0.5+1.5*h11(aB.x*13.3))+vec3(0.0,0.55,0.0);
  float sw=(1.0-e)*3.2;float cs=cos(sw),sn=sin(sw);
  st=vec3(st.x*cs+st.z*sn,st.y+0.45,-st.x*sn+st.z*cs);
  float side=dot(n,uEye-p)>=0.0?1.0:-1.0;
  float CH=(kind==3?4.0:a.w)/rows;if(kind==4)CH=0.075;
  vec3 pe=p+n*side*(0.0025+CH*0.05);
  vec3 pos=mix(st,pe,e);
  vec4 clip=uVP*vec4(pos,1.0);
  gl_Position=clip;
  float pxu=uPx/clip.w;
  float ws=CH*0.17*(0.75+0.6*aB.w);
  float sz=max(ws*pxu,1.4);
  float rowPx=CH*pxu;
  float nearF=1.0-0.93*smoothstep(8.0,30.0,rowPx);
  float farB=1.0+1.6*(1.0-smoothstep(2.0,12.0,rowPx));   // glints soften away as the letters come into focus
  gl_PointSize=clamp(sz*2.4*(0.45+0.55*e)*(1.0+0.5*(1.0-smoothstep(2.0,12.0,rowPx))),2.0,72.0);
  vec3 pink=vec3(0.55,0.32,1.0),blush=vec3(0.72,0.54,1.0),white=vec3(0.84,0.72,1.0),mint=vec3(0.22,1.0,0.52),peach=vec3(1.0,0.78,0.52);
  vec3 col;
  if(kind==0) col=aB.y<0.5?mix(pink,blush,aB.y*2.0):mix(blush,white,(aB.y-0.5)*2.0);
  else if(kind==4) col=mix(vec3(1.0,0.66,0.30),vec3(1.0,0.86,0.55),aB.y);
  else if(kind==5) col=mix(vec3(1.0,0.62,0.12),vec3(1.0,0.88,0.50),aB.y);
  else if(kind==6) col=mix(vec3(0.95,0.5,0.1),vec3(1.0,0.75,0.3),aB.y);
  else col=mix(vec3(0.05,0.85,0.38),mint,aB.y);
  float tw=0.7+0.3*sin(uTime*(1.5+3.0*aB.x)+aB.x*60.0);
  float al=vis*tw*nearF*farB*(0.22+0.78*e)*smoothstep(0.05,0.3,clip.w);
  if(kind==3) al*=smoothstep(0.0,0.1,v);
  vC=vec4(col,al*0.9);
}`;
  const FS_PTS = HEAD + `
in vec4 vC;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float r2=dot(q,q);if(r2>1.0)discard;
  float g=exp(-r2*3.2),core=exp(-r2*14.0);
  o=vec4(vC.rgb*(g*0.55+core*0.9)*vC.a,0.0);}`;

  // ---------------------------------------------------------------- fairy lights
  const VS_LIGHT = HEAD + `
layout(location=0) in float aI;
uniform mat4 uVP;uniform float uTime,uPx,uAmp;
out vec4 vC;
float h11(float x){return fract(sin(x*127.1)*43758.5453);}
void main(){
  float s=aI;
  float ang=s*6.2831853*3.4+uTime*1.7;
  float y=mix(-0.55,1.45,s)+0.06*sin(uTime*2.0+s*30.0);
  float R=0.55+0.18*sin(s*9.0+uTime*0.8)+0.25*sin(s*3.14159);
  vec3 p=vec3(R*cos(ang),y,R*sin(ang));
  vec4 cl=uVP*vec4(p,1.0);gl_Position=cl;
  gl_PointSize=clamp(uPx*0.026/cl.w*(0.8+0.5*h11(s*57.0))+3.0,3.0,40.0);
  vec3 peach=vec3(1.0,0.72,0.48),blush=vec3(1.0,0.76,0.84);
  vec3 col=mix(peach,blush,step(0.5,fract(s*60.0)));
  float tw=0.65+0.35*sin(uTime*3.0+s*200.0);
  vC=vec4(col,uAmp*tw*smoothstep(0.0,0.08,s)*smoothstep(1.0,0.9,s));
}`;
  const FS_LIGHT = HEAD + `
in vec4 vC;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float r2=dot(q,q);if(r2>1.0)discard;
  o=vec4(vC.rgb*(exp(-r2*3.0)*0.5+exp(-r2*20.0)*1.1)*vC.a,0.0);}`;

  // ---------------------------------------------------------------- sky + stars
  const VS_BG = HEAD + `
out vec2 vUV;
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.0-1.0,0.0,1.0);vUV=p*2.0-1.0;}`;
  const FS_BG = HEAD + `
in vec2 vUV;out vec4 o;
uniform vec3 uR,uU,uF;uniform float uTan,uAsp,uTime;
float hash(vec3 p){p=fract(p*0.3183099+0.1);p*=17.0;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.0-2.0*f);
  return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=0.5,s=0.0;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=0.5;}return s;}
void main(){
  vec3 rd=normalize(uF+uR*vUV.x*uTan*uAsp+uU*vUV.y*uTan);
  vec3 c=mix(vec3(0.018,0.006,0.030),vec3(0.060,0.020,0.090),smoothstep(-0.6,0.8,rd.y));
  float f=fbm(rd*2.4+vec3(uTime*0.010,0.0,uTime*0.006));
  c+=vec3(0.16,0.05,0.20)*pow(smoothstep(0.45,0.95,f),1.5)*0.55;
  c+=vec3(0.28,0.07,0.22)*smoothstep(0.62,1.0,fbm(rd*5.0+7.0))*0.10;
  c*=1.0-0.28*dot(vUV,vUV)*0.5;
  o=vec4(c,1.0);}`;
  const VS_STAR = HEAD + `
layout(location=0) in vec4 aS;
uniform mat4 uVP;uniform vec3 uEye;uniform float uTime;
out float vA;out float vG;
void main(){
  vec3 d=aS.xyz;float r=aS.w;
  float ca=cos(uTime*0.006),sa=sin(uTime*0.006);
  d=vec3(d.x*ca+d.z*sa,d.y,-d.x*sa+d.z*ca);
  gl_Position=uVP*vec4(uEye+d*60.0,1.0);
  float glint=step(0.962,r);
  float tw=0.6+0.4*sin(uTime*(0.8+r*3.0)+r*80.0);
  float pulse=pow(max(0.0,sin(uTime*0.8+r*61.0)),14.0);
  gl_PointSize=glint>0.5?6.0+26.0*pulse*(0.5+r):1.5+2.0*pow(r,3.0)*tw;
  vA=glint>0.5?pulse:(0.25+0.75*r*r)*tw;vG=glint;}`;
  const FS_STAR = HEAD + `
in float vA;in float vG;out vec4 o;
void main(){vec2 q=gl_PointCoord*2.0-1.0;float a;
  if(vG>0.5){float r=length(q);float cr=max(0.0,1.0-abs(q.x)*abs(q.y)*10.0)*max(0.0,1.0-r);a=cr*cr+exp(-r*r*10.0)*0.5;}
  else a=exp(-dot(q,q)*3.5);
  o=vec4(vec3(0.88,0.82,1.0)*a*vA,0.0);}`;

  // ---------------------------------------------------------------- helpers
  function mulberry(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  class Renderer {
    constructor(canvas, atlas, scene) {
      const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' });
      if (!gl) throw new Error('WebGL 2 unavailable');
      this.gl = gl; this.scene = scene; this.canvas = canvas;
      this.px = FH / (2 * Math.tan(S.FOV / 2));
      this.pr = {
        mesh: this.prog(VS_MESH, FS_MESH), pts: this.prog(VS_PTS, FS_PTS), light: this.prog(VS_LIGHT, FS_LIGHT),
        bg: this.prog(VS_BG, FS_BG), star: this.prog(VS_STAR, FS_STAR) };
      this.uc = new Map();
      this.initTextures(atlas); this.initGeometry(atlas);
      this.params = new Float32Array(NINST * STRIDE);   // packed rows, uploaded as 5 RGBA32F texels per instance
      this.ptex = new Float32Array(NINST * 20);
    }
    prog(vs, fs) {
      const gl = this.gl, mk = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh);
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error((t === gl.VERTEX_SHADER ? 'VS' : 'FS') + ': ' + gl.getShaderInfoLog(sh)); return sh; };
      const p = gl.createProgram(); gl.attachShader(p, mk(gl.VERTEX_SHADER, vs)); gl.attachShader(p, mk(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
      return p;
    }
    U(p, n) { const k = n + (p.__id || (p.__id = Math.random())); let l = this.uc.get(k); if (l === undefined) { l = this.gl.getUniformLocation(p, n); this.uc.set(k, l); } return l; }
    initTextures(atlas) {
      const gl = this.gl;
      this.tAtlas = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tAtlas);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const an = gl.getExtension('EXT_texture_filter_anisotropic');
      if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(16, gl.getParameter(an.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
      this.tParams = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tParams);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, 5, NINST, 0, gl.RGBA, gl.FLOAT, new Float32Array(5 * NINST * 4));
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      this.tLayout = gl.createTexture(); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tLayout);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, MAXROWS, NINST, 0, gl.RED, gl.UNSIGNED_BYTE, this.scene.layout);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    initGeometry(atlas) {
      const gl = this.gl, sc = this.scene;
      // surface grid shared by every blade/stem instance
      const GU = 48, GV = 64, verts = new Float32Array((GU + 1) * (GV + 1) * 2), idx = new Uint16Array(GU * GV * 6);
      let q = 0; for (let j = 0; j <= GV; j++) for (let i = 0; i <= GU; i++) { verts[q++] = i / GU * 2 - 1; verts[q++] = j / GV; }
      q = 0; for (let j = 0; j < GV; j++) for (let i = 0; i < GU; i++) { const a = j * (GU + 1) + i, b = a + 1, c = a + GU + 1, d = c + 1; idx.set([a, b, c, b, d, c], q); q += 6; }
      this.meshVAO = gl.createVertexArray(); gl.bindVertexArray(this.meshVAO);
      const vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
      this.meshCount = idx.length;

      // glints sampled from the real letter strokes, one set per (surface, row)
      const rnd = mulberry(20240214), pts = [];
      for (let inst = 0; inst < MESH_N; inst++) {
        const I = sc.I[inst];
        for (let k = 0; k < I.rows; k++) {
          const ph = sc.layout[inst * MAXROWS + k], st = atlas.strokes[ph], nS = st.length / 2;
          const n = Math.min(nS, inst === 40 ? 110 : Math.max(90, Math.min(230, Math.round(I.W * 520)))), off = Math.floor(rnd() * nS);
          for (let j = 0; j < n; j++) { const s = (off + Math.floor(j * nS / n)) % nS;
            pts.push(inst, k, (st[s * 2] + rnd()) / 512, (st[s * 2 + 1] + rnd()) / 128, rnd(), rnd(), rnd(), rnd()); }
        }
      }
      this.nPts = pts.length / 8;
      this.ptsVAO = gl.createVertexArray(); gl.bindVertexArray(this.ptsVAO);
      const pb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, pb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pts), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
      gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);

      const NL = 340, li = new Float32Array(NL); for (let i = 0; i < NL; i++) li[i] = i / (NL - 1);
      this.lightVAO = gl.createVertexArray(); gl.bindVertexArray(this.lightVAO);
      const lb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, lb); gl.bufferData(gl.ARRAY_BUFFER, li, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0); this.nLights = NL;

      const NS = 2400, st = new Float32Array(NS * 4), r2 = mulberry(99);
      for (let i = 0; i < NS; i++) { const z = r2() * 2 - 1, a = r2() * 6.2831853, rr = Math.sqrt(1 - z * z); st.set([rr * Math.cos(a), z, rr * Math.sin(a), r2()], i * 4); }
      this.starVAO = gl.createVertexArray(); gl.bindVertexArray(this.starVAO);
      const sb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, sb); gl.bufferData(gl.ARRAY_BUFFER, st, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0); this.nStars = NS;
      this.emptyVAO = gl.createVertexArray();
      gl.bindVertexArray(null);
    }
    upload(t) {
      const gl = this.gl;
      this.scene.pack(t, this.params);
      // 20 floats per instance == 5 RGBA texels, exactly the layout the shaders read
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tParams);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 5, NINST, gl.RGBA, gl.FLOAT, this.params);
    }
    bindTex() { const gl = this.gl;
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.tAtlas);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tParams);
      gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, this.tLayout); }
    meshPass(p, VP, ps, reveal, idMode) {
      const gl = this.gl, sp = this.scene.ID;
      gl.useProgram(p); gl.bindVertexArray(this.meshVAO);
      gl.uniformMatrix4fv(this.U(p, 'uVP'), false, VP); gl.uniform3fv(this.U(p, 'uEye'), ps.eye); gl.uniform1f(this.U(p, 'uPx'), this.px);
      gl.uniform1f(this.U(p, 'uReveal'), reveal); gl.uniform3i(this.U(p, 'uSpecial'), sp.english, sp.french, sp.bengali); gl.uniform1i(this.U(p, 'uIdMode'), idMode);
      gl.uniform1i(this.U(p, 'uAtlas'), 0); gl.uniform1i(this.U(p, 'uParams'), 1); gl.uniform1i(this.U(p, 'uLayout'), 2);
      gl.drawElementsInstanced(gl.TRIANGLES, this.meshCount, gl.UNSIGNED_SHORT, 0, MESH_N);
    }
    render(t, ps) {
      const gl = this.gl, V = S.V, VP = this.scene.viewProj(ps);
      this.upload(t); this.bindTex();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, FW, FH);
      gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      // sky
      const F = V.norm(V.sub(ps.target, ps.eye)), R = V.norm(V.cross(F, ps.up)), Up = V.cross(R, F);
      gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
      let p = this.pr.bg; gl.useProgram(p); gl.bindVertexArray(this.emptyVAO);
      gl.uniform3fv(this.U(p, 'uR'), R); gl.uniform3fv(this.U(p, 'uU'), Up); gl.uniform3fv(this.U(p, 'uF'), F);
      gl.uniform1f(this.U(p, 'uTan'), Math.tan(S.FOV / 2)); gl.uniform1f(this.U(p, 'uAsp'), S.ASPECT); gl.uniform1f(this.U(p, 'uTime'), t);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
      p = this.pr.star; gl.useProgram(p); gl.bindVertexArray(this.starVAO);
      gl.uniformMatrix4fv(this.U(p, 'uVP'), false, VP); gl.uniform3fv(this.U(p, 'uEye'), ps.eye); gl.uniform1f(this.U(p, 'uTime'), t);
      gl.drawArrays(gl.POINTS, 0, this.nStars);
      // flower surfaces (opaque, depth-writing: occlusion between petals)
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true);
      this.meshPass(this.pr.mesh, VP, ps, S.sm((t + 0.2) / 0.5), 0);
      // glints + fairy lights, depth-tested against the petals but not depth-writing
      gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
      p = this.pr.pts; gl.useProgram(p); gl.bindVertexArray(this.ptsVAO);
      gl.uniformMatrix4fv(this.U(p, 'uVP'), false, VP); gl.uniform3fv(this.U(p, 'uEye'), ps.eye); gl.uniform1f(this.U(p, 'uPx'), this.px);
      gl.uniform1f(this.U(p, 'uTime'), t); gl.uniform1i(this.U(p, 'uParams'), 1);
      gl.drawArrays(gl.POINTS, 0, this.nPts);
      const amp = S.sm((t - 0.2) / 0.7) * (1 - S.sm((t - 3.4) / 1.6));
      if (amp > 0.001) { p = this.pr.light; gl.useProgram(p); gl.bindVertexArray(this.lightVAO);
        gl.uniformMatrix4fv(this.U(p, 'uVP'), false, VP); gl.uniform1f(this.U(p, 'uTime'), t); gl.uniform1f(this.U(p, 'uPx'), this.px); gl.uniform1f(this.U(p, 'uAmp'), amp);
        gl.drawArrays(gl.POINTS, 0, this.nLights); }
      gl.depthMask(true); gl.disable(gl.BLEND); gl.bindVertexArray(null);
    }
    /* Non-antialiased ID pass: each pixel that lands on a letter stroke of a front-facing surface stores that phrase's index+1. */
    renderIds(t, ps) {
      const gl = this.gl, VP = this.scene.viewProj(ps);
      if (!this.idFbo) {
        this.idFbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.idFbo);
        const tx = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tx);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, FW, FH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tx, 0);
        const rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, FW, FH);
        gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
        this.idBuf = new Uint8Array(FW * FH * 4);
      }
      this.upload(t); this.bindTex();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.idFbo); gl.viewport(0, 0, FW, FH);
      gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clearColor(0, 0, 0, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      this.meshPass(this.pr.mesh, VP, ps, 1, 1);
      gl.readPixels(0, 0, FW, FH, gl.RGBA, gl.UNSIGNED_BYTE, this.idBuf);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.bindVertexArray(null);
      return this.idBuf;
    }
  }
  window.Renderer = Renderer;
})();
