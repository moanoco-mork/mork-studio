/* ポンの本格占いのエンジン（生年月日から。engine.js と kyusei.js のあとに読む）
   西洋占星術：生まれた時の7つの星の位置（出生図）と、今の星との角度
   九星気学：本命星（生まれた年）・月命星（生まれた月）と、年・月・日の盤で自分の星が入る場所
   計算は全部この画面の中でする。生年月日はどこにも送らない */
(function(g){
const R=Math.PI/180,H=864e5,n=x=>((x%360)+360)%360,m9=x=>((x-1)%9+9)%9+1,PL=['sun','moon','mercury','venus','mars','jupiter','saturn'];
const planets=g.PonUranai.planets;
/* 日本の時刻 → 世界時。1948〜51年の夏時間も、ブラウザの時差の表で直す */
const fmt=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Tokyo',dateStyle:'short',timeStyle:'medium'});
function tokyo(s,h=12,mi=0){const want=Date.parse(`${s}T${String(h).padStart(2,'0')}:${String(mi).padStart(2,'0')}:00Z`);let t=want-9*36e5;return t-(Date.parse(fmt.format(t).replace(' ','T')+'Z')-want)}
/* 上昇宮：生まれた時に東の地平線にあった場所。時間と場所が分かる時だけ */
function asc(ms,lat,lon){const d=ms/H-10957.5,e=(23.4393-3.563e-7*d)*R,ra=n(280.46062+360.98564737*d+lon)*R;return n(Math.atan2(Math.cos(ra),-(Math.sin(ra)*Math.cos(e)+Math.tan(lat*R)*Math.sin(e)))/R)}
/* 九星の年と月は、立春（太陽が315度）など太陽の位置で切りかわる */
function kyu(ms){const L=planets(ms).sun,D=new Date(ms+9*36e5);let y=D.getUTCFullYear();if(D.getUTCMonth()<2&&L>=270&&L<315)y--;
 const c=m9(11-y%9),s=[5,8,2][c%3],m=Math.floor(n(L-315)/30);return{y,year:c,month:m9(s-m)}}
const palace=(b,c)=>m9(b-c+5); /* 中心が c の盤で、星 b が入る場所。1坎 2坤 3震 4巽 5中宮 6乾 7兌 8艮 9離 */
function natal(o){const t=o.time!=null,ms=tokyo(o.date,t?o.time:12,t?o.min||0:0),P=planets(ms),A=planets(tokyo(o.date,0)),B=planets(tokyo(o.date,23,59)),sg=x=>Math.floor(x/30),k=kyu(ms),k0=kyu(tokyo(o.date,0)),k1=kyu(tokyo(o.date,23,59));
 const sign={},unsure={};for(const p of PL){sign[p]=sg(P[p]);if(!t&&sg(A[p])!=sg(B[p]))unsure[p]=[sg(A[p]),sg(B[p])]}
 const el=[0,0,0,0];for(const p of PL)el[sign[p]%4]+=p=='sun'||p=='moon'?2:1; /* 火・地・風・水 */
 return{ms,P,sign,unsure,el,asc:t&&o.lat?asc(ms,o.lat,o.lon):null,honmei:k.year,getsumei:k.month,kyuUnsure:!t&&(k0.year!=k1.year||k0.month!=k1.month)}}
/* 今の星が、生まれた時の星と作る角度。ずれが小さいほど強い */
const ASP=[[0,.8],[60,.6],[90,-.7],[120,1],[180,-.5]],ORB={sun:5,moon:8,mercury:4,venus:4,mars:4,jupiter:3,saturn:3},TW={sun:1,moon:1,mercury:.9,venus:1.1,mars:1,jupiter:1.3,saturn:1};
const CAT=[{sun:1,moon:1,mercury:.4,venus:.4,mars:.4,jupiter:.4},{venus:1.2,moon:.8,mars:.7},{sun:.8,mercury:1,mars:.7,saturn:.6},{venus:.8,jupiter:1,mercury:.5,saturn:.5},{moon:.8,mercury:.8,jupiter:.8,sun:.4}]; /* 総合・恋愛・仕事・お金・おでかけ */
function hits(N,T){const r=[];for(const t of PL)for(const p of PL){let s=Math.abs(n(T[t]-N.P[p]));if(s>180)s=360-s;for(const[a,v]of ASP){const o=Math.abs(s-a);if(o<ORB[t]){let q=v;if(a==0&&(t=='mars'||t=='saturn'))q=-.4;r.push({t,p,a,x:q*(1-o/ORB[t])*TW[t]})}}}return r}
const sum=(h,c)=>h.reduce((s,x)=>s+x.x*(CAT[c][x.p]||0),0);
/* 点は「その人の前後30日」の中での高さ。5段階 */
function today(N,s){const t=Date.parse(s+'T03:00:00Z'),h=hits(N,planets(t)),all=[];for(let j=-30;j<=30;j++)all.push(hits(N,planets(t+j*H)));
 const dn=Math.floor(t/H);return CAT.map((_,c)=>{const v=sum(h,c),b=all.map(x=>sum(x,c)),q=b.filter(x=>x<v).length/60,lv=q>=.85?5:q>=.6?4:q>=.3?3:q>=.1?2:1,tone=lv>3?0:lv>2?1:2;
  const L=h.filter(x=>CAT[c][x.p]).map(x=>({...x,w:x.x*CAT[c][x.p]})).sort((a,b)=>Math.abs(b.w)-Math.abs(a.w)),lead=L.find(x=>tone==1||(tone==0)==(x.w>0))||L[0]||null;return{v,lv,tone,lead,dn}})}
/* その年：九星の年の盤と、木星がいる場所（太陽星座から数えて何番目か） */
function year(N,y){const c=m9(11-y%9),jup=[];let pv=null;for(let d=0;d<365;d++){const t=Date.UTC(y,0,1,3)+d*H,s=Math.floor(planets(t).jupiter/30);if(s!==pv){jup.push({from:new Date(t).toISOString().slice(5,10),sign:s,house:(s-N.sign.sun+12)%12+1});pv=s}}
 return{palace:palace(N.honmei,c),center:c,jup,months:[...Array(12)].map((_,i)=>palace(N.honmei,kyu(Date.UTC(y,i,15,3)).month))}}
/* 相性：二人の星どうしの角度。話のしやすさ・ときめき・安心・力を合わせる の4つ。九星は五行の関係 */
const PAIR=[[['mercury','mercury',1.2],['mercury','sun',1],['mercury','moon',1]],[['venus','mars',1.4],['venus','venus',1],['venus','sun',1]],[['moon','moon',1.3],['moon','sun',1.2],['moon','venus',.8]],[['sun','sun',1],['mars','sun',1],['saturn','sun',.8],['jupiter','sun',1]]],GO=[0,4,2,0,0,2,3,3,2,1];
/* 角度は続きの数で見る：0・60・120度が高く、90度が低い。180度は「引き合う」ので、ときめきだけ高くする */
const har=(d,c)=>{const v=.7*Math.cos(6*d*R)+.3*Math.cos(3*d*R);return c==1&&d>165?.7:v};
function pair(A,B){const dist=(p,q)=>{const x=Math.abs(n(A.P[p]-B.P[q]));return x>180?360-x:x};
 const c=PAIR.map((L,c)=>{let s=0,w=0;for(const[p,q,k]of L)for(const[a,b]of p==q?[[p,q]]:[[p,q],[q,p]]){s+=k*har(dist(a,b),c);w+=k}const v=s/w;return{v,lv:v>.32?5:v>.1?4:v>-.12?3:2}});
 const e=(GO[B.honmei]-GO[A.honmei]+5)%5;return{c,kyu:[0,1,3,4,2][e]}} /* 0同じ 1自分が助ける 2相手が助ける 3自分が引っぱる 4相手が引っぱる */
g.PonHonkaku={pair,PL,tokyo,asc,kyu,palace,natal,today,year,hits}})(typeof window=='undefined'?globalThis:window);
