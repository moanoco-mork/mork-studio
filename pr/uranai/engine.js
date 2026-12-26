/* ポンの占いのエンジン（西洋占星術・太陽星座）
   1. その日の正午（日本時間）の、太陽・月・水星・金星・火星・木星・土星の位置を計算する
   2. 星座ごとに、星との角度から 総合・恋愛・おでかけ の点を出す → 総合点で順位
   3. 月がその星座から数えて何番目の場所にいるか（12のハウス）で、その日のテーマを決める
   位置の計算は Paul Schlyter の公開の簡易式。誤差はおよそ数分角で、占いには十分 */
(function(g){
const R=Math.PI/180,sin=d=>Math.sin(d*R),cos=d=>Math.cos(d*R),n=x=>((x%360)+360)%360,at=(y,x)=>n(Math.atan2(y,x)/R);
const kep=(M,e)=>{let E=M+e/R*sin(M)*(1+e*cos(M));for(let i=0;i<8;i++)E-=(E-e/R*sin(E)-M)/(1-e*cos(E));return E};
const orb=(a,e,M)=>{const E=kep(n(M),e),x=a*(cos(E)-e),y=a*Math.sqrt(1-e*e)*sin(E);return{v:at(y,x),r:Math.hypot(x,y)}};
const pos=(N,i,w,o)=>{const u=o.v+w;return[o.r*(cos(N)*cos(u)-sin(N)*sin(u)*cos(i)),o.r*(sin(N)*cos(u)+cos(N)*sin(u)*cos(i)),o.r*sin(u)*sin(i)]};
const EL={
 mercury:d=>[48.3313+3.24587e-5*d,7.0047+5e-8*d,29.1241+1.01444e-5*d,.387098,.205635+5.59e-10*d,168.6562+4.0923344368*d],
 venus:d=>[76.6799+2.4659e-5*d,3.3946+2.75e-8*d,54.891+1.38374e-5*d,.72333,.006773-1.302e-9*d,48.0052+1.6021302244*d],
 mars:d=>[49.5574+2.11081e-5*d,1.8497-1.78e-8*d,286.5016+2.92961e-5*d,1.523688,.093405+2.516e-9*d,18.6021+.5240207766*d],
 jupiter:d=>[100.4542+2.76854e-5*d,1.303-1.557e-7*d,273.8777+1.64505e-5*d,5.20256,.048498+4.469e-9*d,19.895+.0830853001*d],
 saturn:d=>[113.6634+2.3898e-5*d,2.4886-1.081e-7*d,339.3939+2.97661e-5*d,9.55475,.055546-9.499e-9*d,316.967+.0334442282*d]};
function planets(ms){const d=ms/864e5-10956; /* 1999-12-31 0:00 UT からの日数 */
 const ws=282.9404+4.70935e-5*d,Ms=n(356.047+.9856002585*d),so=orb(1,.016709-1.151e-9*d,Ms),sl=n(so.v+ws),sx=so.r*cos(sl),sy=so.r*sin(sl),P={sun:sl};
 const N=125.1228-.0529538083*d,w=318.0634+.1643573223*d,Mm=n(115.3654+13.0649929509*d),m=pos(N,5.1454,w,orb(60.2666,.0549,Mm)),D=N+w+Mm-(ws+Ms),F=w+Mm;
 P.moon=n(at(m[1],m[0])-1.274*sin(Mm-2*D)+.658*sin(2*D)-.186*sin(Ms)-.059*sin(2*Mm-2*D)-.057*sin(Mm-2*D+Ms)+.053*sin(Mm+2*D)+.046*sin(2*D-Ms)+.041*sin(Mm-Ms)-.035*sin(D)-.031*sin(Mm+Ms)-.015*sin(2*F-2*D)+.011*sin(Mm-4*D));
 const Mj=n(19.895+.0830853001*d),Mt=n(316.967+.0334442282*d);
 for(const k in EL){const[a,i,w2,A,e,M]=EL[k](d),p=pos(a,i,w2,orb(A,e,M));let L=at(p[1],p[0]);const r=Math.hypot(p[0],p[1]);
  if(k=='jupiter')L+=-.332*sin(2*Mj-5*Mt-67.6)-.056*sin(2*Mj-2*Mt+21)+.042*sin(3*Mj-5*Mt+21)-.036*sin(Mj-2*Mt)+.022*cos(Mj-Mt)+.023*sin(2*Mj-3*Mt+52)-.016*sin(Mj-5*Mt-69);
  if(k=='saturn')L+=.812*sin(2*Mj-5*Mt-67.6)-.229*cos(2*Mj-4*Mt-2)+.119*sin(Mj-2*Mt-3)+.046*sin(2*Mj-6*Mt-69)+.014*sin(Mj-3*Mt+32);
  P[k]=at(r*sin(L)+sy,r*cos(L)+sx)}
 return P}
/* 角度の相性：0度と120度がいちばん良く、60度と180度がまあ良い、90度は休み時 */
const f=t=>.7*cos(6*t)+.3*cos(3*t);
const W={all:{sun:2,moon:3,mercury:1,venus:1,mars:1,jupiter:1.5,saturn:.8},love:{venus:3,moon:2,mars:1},trip:{moon:2,mercury:2,jupiter:1.5,sun:1}};
const H=864e5,raw=ms=>{const P=planets(ms);return{P,v:[...Array(12)].map((_,i)=>Object.keys(W).map(k=>{let a=0,b=0;for(const p in W[k]){a+=W[k][p]*f(P[p]-(i*30+15));b+=W[k][p]}return a/b}))}};
/* 点は「その星座の、前後2週間のふだん」と比べた上がり下がり。ゆっくり動く星のせいで、同じ星座がずっと上や下になるのを防ぐ */
function day(s){const t=Date.parse(s+'T03:00:00Z'),now=raw(t),A=[...Array(12)].map(()=>[0,0,0]);
 for(let j=-14;j<=14;j++){const r=raw(t+j*H).v;r.forEach((x,i)=>x.forEach((y,k)=>A[i][k]+=y/29))}
 const dn=Math.floor(t/H),ms=Math.floor(now.P.moon/30),v=(dn+Math.floor(dn/27))%3; /* 文は3通りを順番に */
 const tone=x=>x>.13?0:x>-.13?1:2; /* 0 追い風・1 ふつう・2 ゆっくり */
 const o=now.v.map((x,i)=>{const z=x.map((y,k)=>y-A[i][k]);return{sign:i,house:(ms-i+12)%12+1,all:z[0],tone:z.map(tone),v}});
 [...o].sort((x,y)=>y.all-x.all).forEach((x,r)=>x.rank=r+1);return{moon:ms,planets:now.P,signs:o}}
g.PonUranai={planets,day}})(typeof window=='undefined'?globalThis:window);
