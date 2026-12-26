/* 九星気学「今日のラッキー方位」
   日の九星：冬至にいちばん近い甲子の日から一白・二黒…と進み（陽遁）、夏至にいちばん近い甲子の日から九紫・八白…と戻る（陰遁）
   ラッキー方位：自分の星と相性のよい星（相生・比和）がいる方角。五黄殺・暗剣殺・本命殺・本命的殺・日破の方角は外す
   ※ 次に「九星の閏」が来る 2031年の前まで（2030年いっぱい）で使う。流派で決め方がちがう所がある */
(function(g){
const NAME=['','一白水星','二黒土星','三碧木星','四緑木星','五黄土星','六白金星','七赤金星','八白土星','九紫火星'];
const EL=[0,4,2,0,0,2,3,3,2,1]; /* 木0 火1 土2 金3 水4 */
const DIR=['北','北東','東','南東','南','南西','西','北西'],HOME=[1,8,3,4,9,2,7,6]; /* 後天定位 */
const BR=[0,1,1,2,3,3,4,5,5,6,7,7]; /* 子〜亥の方角 */
const H=864e5,dn=s=>Math.floor(Date.parse(s+'T00:00:00Z')/H),kan=n=>((n+17)%60+60)%60; /* 0=甲子 */
const near=(y,md)=>{const t=dn(y+'-'+md),k=kan(t);return k<=30?t-k:t+60-k};
function star(s){const n=dn(s),y=+s.slice(0,4),L=[[near(y-1,'12-22'),1],[near(y,'06-21'),-1],[near(y,'12-22'),1]].filter(x=>x[0]<=n).pop();
 const k=(n-L[0])%9;return L[1]>0?k+1:9-k}
function honmei(y,before){y-=before?1:0;return(11-y%9-1)%9+1}
function day(s){const c=star(s),pal=HOME.map(h=>(c+h-5+17)%9+1),ha=(BR[kan(dn(s))%12]+4)%8,go=pal.indexOf(5);
 const res={};for(let b=1;b<=9;b++){const me=pal.indexOf(b),bad=new Set([ha]);if(go>=0){bad.add(go);bad.add((go+4)%8)}if(me>=0){bad.add(me);bad.add((me+4)%8)}
  const pt=x=>{if(x==5||x==b)return 0;const d=(EL[b]-EL[x]+5)%5;return d==1?3:d==0?2:d==4?1:0}; /* 自分を助ける星3・同じ仲間2・自分が助ける星1 */
  const ok=pal.map((x,i)=>({dir:i,star:x,p:bad.has(i)?0:pt(x)})).filter(x=>x.p).sort((a,b)=>b.p-a.p);res[b]={best:ok[0]||null,all:ok}}
 return{star:c,pal,res}}
g.PonKyusei={NAME,DIR,star,honmei,day}})(typeof window=='undefined'?globalThis:window);
