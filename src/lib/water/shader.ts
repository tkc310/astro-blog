// 水面のフラグメントシェーダー（WebGL1。docs/specs/water-surface.md）。
// 波の重ね合わせから水面の傾きと曲がり具合を解析的に求め、水底に集まる光の網（コースティクス）を描く。
// 波紋の無い場所は紙の白（#fff）のままにする。波紋の式は ripple.ts と同じ。
import { DROP_COUNT, RING_SECONDS, SETTLE_SECONDS } from "./ripple";

const RING = RING_SECONDS.toFixed(1);
const SETTLE = SETTLE_SECONDS.toFixed(1);

export const VERTEX_SHADER = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

export const FRAGMENT_SHADER = `precision highp float;
uniform vec2 uRes;uniform float uTime;uniform float uTau;uniform vec4 uD[${DROP_COUNT}];
float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
void main(){
 vec2 uv=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y;vec2 p=vec2(uv.x*asp,uv.y);float t=uTime;
 // 水面の傾き g と曲がり具合(ヘッセ行列 hxx,hyy,hxy)を、波の重ね合わせから解析的に求める
 vec2 g=vec2(0.);float hxx=0.,hyy=0.,hxy=0.,hh=0.;
 // タップやスワイプで生まれる波紋。輪になって広がりながら弱まる
 // 輪が通り過ぎた場所から、水面の揺らめき(el)がゆっくり立ち上がり、時間とともに静まる
 float el=0.,rv=0.;
 for(int i=0;i<${DROP_COUNT};i++){
  float st=uD[i].w;float age=t-uD[i].z;
  if(st>0.&&age>0.&&age<${SETTLE}){
   vec2 dv=p-uD[i].xy;float r=max(length(dv),1e-4);vec2 d=dv/r;
   float R=.34*age+.01;
   el+=st*smoothstep(-.02,.42,R-r)*exp(-age*.42)*smoothstep(${SETTLE},6.5,age)/(1.+r*.9);
   float w=.035+.05*age,kk=95./(1.+age*1.1);
   float u=r-R,e=exp(-u*u/(w*w)),A=st*.013*exp(-age*.75)/(.25+R*2.2)*smoothstep(0.,.12,age);
   float sn=sin(kk*u),cs=cos(kk*u),m=-2.*u/(w*w);
   float f1=A*e*(kk*cs+m*sn);
   float f2=A*e*(-kk*kk*sn+m*kk*cs-2./(w*w)*sn+m*(kk*cs+m*sn));
   rv+=st*e*exp(-age*.55)*smoothstep(0.,.1,age)*step(age,${RING});
   hh+=A*e*sn;g+=f1*d;float tr=f1/r;
   hxx+=f2*d.x*d.x+tr*d.y*d.y;hyy+=f2*d.y*d.y+tr*d.x*d.x;hxy+=(f2-tr)*d.x*d.y;
  }}
 el=1.-exp(-el*1.6);
 float k=5.6,an=.6;
 for(int i=0;i<13;i++){
  vec2 d=vec2(cos(an),sin(an));float a=.03*el/pow(k,1.18);
  float ph=dot(p,d)*k+uTau*sqrt(k)+float(i)*1.7+.6*sin(dot(p,d.yx)*k*.31+uTau*.35+float(i));
  float s=sin(ph),c=cos(ph);
  hh+=a*s;g+=a*k*c*d;float q=-a*k*k*s;hxx+=q*d.x*d.x;hyy+=q*d.y*d.y;hxy+=q*d.x*d.y;
  k*=1.23;an+=2.399;}
 // 水底は白。屈折でずれた位置を見る。左上がわずかに深い
 float dp=clamp(dot(vec2(uv.x-1.,uv.y),vec2(-.6,.8))/1.35,0.,1.);
 float D=.2+.4*dp;
 vec2 bp=p+g*D*1.35;
 vec3 bed=vec3(.985,.99,.985);
 // 水面で曲げられた光が水底に集まってできる光の網(色ごとに少しずれる)
 vec3 Dc=D*vec3(.94,1.,1.07)*1.9;
 vec3 det=abs((1.+Dc*hxx)*(1.+Dc*hyy)-Dc*Dc*hxy*hxy);
 vec3 ca=min(1./max(det,vec3(.16)),vec3(5.));
 vec3 col=bed*(.9+.085*ca);
 // 水の色。澄んだ浅い水のごく淡い青緑
 col*=mix(vec3(.9,.965,.97),vec3(.74,.9,.93),dp);
 // 水面の反射ときらめき
 vec3 n=normalize(vec3(-g*2.4,1.));
 col=mix(col,vec3(.93,.97,1.),clamp((.02+.98*pow(1.-n.z,3.))*1.4,0.,.5));
 vec3 hv=normalize(vec3(-.09,.13,1.));float nh=max(dot(n,hv),0.);
 col+=pow(nh,1400.)*.9+pow(nh,160.)*.05;
 // 下へ向かって紙の白に溶ける
 col=mix(vec3(1.),min(col,vec3(1.)),smoothstep(.02,.6,uv.y));
 // 静かな場所は紙の白のまま。波紋と揺らめきのある場所だけに水の色が現れる
 float wv=1.-exp(-(el*2.4+rv*1.8));
 col=mix(vec3(1.),col,wv);
 col+=(hash(gl_FragCoord.xy)-.5)/255.*wv;
 gl_FragColor=vec4(col,1.);}`;
