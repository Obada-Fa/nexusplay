/* eslint-disable @typescript-eslint/no-unused-expressions */
// The wool map, moving. Everything is sewn once and then reused, the ground in squares: drawing its thread anew for every
// picture took 21 ms on a fast graphics card, and sewing the karts 62 ms.
import { KART, KARTS, VIEW } from "./engine.ts";
import { BUTTONS, half, PLACES, road, TRACK, VERGE, WIDE } from "./track.ts";
import { BENDS, SHEEP, TAPE, THINGS } from "./things.js";
import { at, ball, circle, ell, fill, flat, K, line, loft, look, mix, place, plain, reseed, rnd, rr, seg, sew, sewable, solid, st, stem, stitch, width, wool, write } from "./sew.js";
import { WOOL } from "./colours.ts";

const W=1920,H=1080,TILT=VIEW.tilt,RISE=VIEW.rise;
/** Everything that is sewn before the race. Call `work` until it says 1, then `paint` every frame. */
export function makeArt(calm=false){
reseed(7);
const FELT='#34444a',DARK='#212a2d',LINEN='#d8c9a4',SEAM='#f1e6cb',CLOTH={linen:LINEN,knit:'#c7a489',cord:'#a3ac8f',felt:'#9aa9ae'};
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
/** Drawn here and now. A plain canvas is only really drawn when it is first seen, and that is a jolt in the middle of a race. */
const done=(w,h,f,o)=>{if(typeof OffscreenCanvas==='undefined'){const c=canvas(w,h);f(c.getContext('2d',o));return c}const c=new OffscreenCanvas(w,h);f(c.getContext('2d',o));return latest=c.transferToImageBitmap()};
/** Waits until the graphics card has drawn it too; otherwise its queue runs on into the race. */
let latest=null;const probe=canvas(1,1).getContext('2d',{willReadFrequently:true}),settle=()=>{if(latest){probe.drawImage(latest,0,0,1,1);probe.getImageData(0,0,1,1);latest=null}};
// ── The world as thread, in squares
const SQ=16,squares=new Map(),styles=[];
const style=(layer,c,w,cap='butt')=>{styles.push({layer,c,w,cap});return styles.length-1};
const thread=(st,x,y,X,Y)=>{const i=Math.floor((x+X)/2/SQ),j=Math.floor((y+Y)/2/SQ),k=i+','+j;let q=squares.get(k);if(!q)squares.set(k,q={x:(i+.5)*SQ,y:(j+.5)*SQ,p:[]});const p=q.p[st]||(q.p[st]=new Path2D());p.moveTo(x,y);p.lineTo(X,Y)};
const BIG=260;
const patches=[['linen',[[-BIG,BIG],[24,BIG],[24,60],[27,3.5],[-12,1.5],[-BIG,-8]]],['knit',[[24,BIG],[BIG,BIG],[BIG,16],[27,3.5],[24,60]]],['cord',[[-12,1.5],[27,3.5],[BIG,16],[BIG,-BIG],[-9,-BIG],[-9,-70]]],['felt',[[-BIG,-8],[-12,1.5],[-9,-70],[-9,-BIG],[-BIG,-BIG]]]].map(([k,q])=>{const p=new Path2D();q.forEach((v,i)=>i?p.lineTo(...v):p.moveTo(...v));p.closePath();return[CLOTH[k],p]});
const kind=(x,y)=>{const mid=x<27?1.5+(x+12)*2/39:3.5+(x-27)*.0537,left=x<-12?1.5+(x+12)*.0383:mid;if(y>left)return x<24+(60-y)*3/56.5?'linen':'knit';return x>-12+(1.5-y)*3/71.5?'cord':'felt'};
{const tone=(k,d)=>mix(CLOTH[k],d>0?'#fff6e0':'#4a3a2a',Math.abs(d)),li=[style(0,tone('linen',-.12),.09),style(0,tone('linen',.22),.09)],co=style(0,tone('cord',-.13),.2),kn=style(0,tone('knit',-.075),.3,'round'),wo={W:style(1,SHEEP.W,.62,'round'),D:style(1,SHEEP.D,.62,'round')},fe=[style(0,tone('felt',-.12),.08),style(0,tone('felt',.2),.08)];
 for(let x=-111;x<111;x+=1.5)for(let y=-74;y<64;y+=6)if(rnd()<.28&&kind(x,y)==='linen'&&kind(x,y+5)==='linen')thread(li[rnd()<.5?0:1],x,y,x,y+3+rnd()*2);
 for(let y=-74;y<64;y+=1.5)for(let x=-111;x<111;x+=6)if(rnd()<.28&&kind(x,y)==='linen'&&kind(x+5,y)==='linen')thread(li[rnd()<.5?0:1],x,y,x+3+rnd()*2,y);
 for(let y=-80;y<8;y+=1.3)for(let x=-14;x<104;x+=2)if(kind(x,y)==='cord'&&kind(x+2,y)==='cord')thread(co,x,y,x+2.02,y);
 for(let x=20,i=0;x<104;x+=2.1,i++)for(let y=1,j=0;y<68;y+=1.5,j++)if(kind(x,y)==='knit'&&kind(x+2,y)==='knit'){const w=wo[SHEEP.rows[SHEEP.rows.length-1-(j-Math.round((SHEEP.y-1)/1.5))]?.[i-Math.round((SHEEP.x-20)/2.1)]]??kn;thread(w,x+.3,y+1.08,x+.93,y+.12);thread(w,x+1.8,y+1.08,x+1.17,y+.12)}
 for(let i=0;i<3600;i++){const x=-112+rnd()*104,y=-80+rnd()*82,a=rnd()*3.1;if(kind(x,y)==='felt')thread(fe[rnd()<.5?0:1],x,y,x+.7*Math.cos(a),y+.7*Math.sin(a))}
 const se=style(1,SEAM,.2,'round'),dash=(a,b)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let t=0;t<L;t+=2.1)thread(se,...[t,t+1.25].flatMap(u=>[a[0]+(b[0]-a[0])*u/L,a[1]+(b[1]-a[1])*u/L]))};
 dash([24,60],[27,3.5]);dash([-100,-1.9],[-12,1.5]);dash([-12,1.5],[27,3.5]);dash([27,3.5],[100,7.4]);dash([-12,1.5],[-9,-70])}
const L=TRACK.total,loop=(o,grow)=>{const p=new Path2D();for(let s=0;s<L;s+=.5){const q=road(s,o*(half(s)+grow));s?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y)}p.closePath();return p};
const ring=grow=>{const p=new Path2D();p.addPath(loop(1,grow));p.addPath(loop(-1,grow));return p},under=ring(.2),felt=ring(0);
{const f=[-.07,-.03,.05,.09].map(d=>style(3,mix(FELT,d<0?'#1b1410':'#c9d6d2',Math.abs(d)),.115)),e=[0,.1,.16].map((d,i)=>style(4,mix(wool.teal,i%2?'#1b1410':'#fff6e0',d),.15,'round'));
 for(let u=-.96;u<.97;u+=.048){let s=rnd()*2;while(s<L-1){const n=1.2+rnd()*1.1,a=road(s,u*half(s)),b=road(s+n*.93,u*half(s+n));thread(f[rnd()*4|0],a.x,a.y,b.x,b.y);s+=n}}
 for(const o of[-1,1])for(let s=0;s<L;s+=.27){const a=road(s-.03,o*half(s)-.045),b=road(s+.3,o*half(s)+.045);thread(e[rnd()*3|0],a.x,a.y,b.x,b.y)}
 // The rope: two cords, twisted
 const ro=[style(5,DARK,.85,'round'),style(6,wool.ochre,.36,'round'),style(6,mix(wool.ochre,'#fff6e0',.45),.36,'round')],side=(s,o)=>road(s,Math.sign(o)*(half(s)+VERGE)+o);
 for(const o of[-1,1])for(let s=0,i=0;s<L;s+=.34,i++){const a=side(s-.22,o*.02),b=side(s+.4,o*.42),c=side(s,o*.34),d=side(s+.5,o*.34);if(i%2)thread(ro[0],c.x,c.y,d.x,d.y);thread(ro[1+(i>>1)%2],a.x,a.y,b.x,b.y)}
 const ch=style(4,mix(FELT,'#fff6e0',.5),.3,'round');for(const[s0,d]of BENDS)for(let i=-1;i<2;i++)for(const e of[-1,1]){const n=5;for(let j=0;j<n;j++){const f=t=>road(s0+e*1.7*(1-t),d*(i*2.3-.8+1.6*t)),a=f(j/n),b=f((j+.62)/n);thread(ch,a.x,a.y,b.x,b.y)}}
 const t=style(4,'#cfc6ad',.5);for(const o of[-1,1])for(let s=PLACES.zip[0];s<=PLACES.zip[1];s+=.95){const h=half(s)*o,a=road(s,h-.45*o),b=road(s,h+.4*o);thread(t,a.x,a.y,b.x,b.y)}
 const gi=[style(4,'#7d8a86',1.2),style(4,SEAM,1.2)],w=2*WIDE/14;for(let i=0;i<14;i++)for(let j=0;j<3;j++){const o=-WIDE+(i+.5)*w,a=road(PLACES.start+j*.6-.3,o-w/2),b=road(PLACES.start+j*.6-.3,o+w/2);styles[gi[0]].w=styles[gi[1]].w=.6;thread(gi[(i+j)%2],a.x,a.y,b.x,b.y)}}
const order=styles.map((s,i)=>i).sort((a,b)=>styles[a].layer-styles[b].layer);
// Each square as a picture. FINE: pixels per unit, between the near and the far camera; EDGE: they overlap, so no seam shows.
const FINE=48,EDGE=2,ground=new Map(),stroke=(g,near)=>{for(const[col,p]of patches){g.fillStyle=col;g.fill(p)}
 let layer=0;for(const i of order){const s=styles[i];if(s.layer>=3&&layer<3){g.fillStyle=mix(FELT,'#1b1410',.25);g.fill(under,'evenodd');g.fillStyle=FELT;g.fill(felt,'evenodd')}layer=s.layer;g.strokeStyle=s.c;g.lineWidth=s.w;g.lineCap=s.cap;for(const q of near)if(q.p[i])g.stroke(q.p[i])}};
const lying=[];
const tile=(i,j)=>{const key=i+','+j;let c=ground.get(key);if(c)return c;const n=SQ*FINE+2*EDGE,near=[];
 // A thread belongs to the square of its middle, so the neighbours reach in
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const q=squares.get((i+a)+','+(j+b));if(q)near.push(q)}
 c=done(n,n,g=>{g.setTransform(FINE,0,0,-FINE,EDGE-i*SQ*FINE,n-EDGE+j*SQ*FINE);stroke(g,near);lay(g,i,j)},{alpha:false});ground.set(key,c);return c};
/** The things that lie in this square, with a flat shadow. */
const lay=(g,i,j)=>{for(const{pic,x,y,h,r}of lying){if(Math.abs(x-(i+.5)*SQ)>SQ/2+r+1||Math.abs(y-(j+.5)*SQ)>SQ/2+r+1)continue;g.save();g.translate(x,y);g.rotate(-h);g.scale(1/KS,-1/KS);g.shadowColor=DARK;g.shadowOffsetX=9;g.shadowOffsetY=12;g.drawImage(pic,-pic.width/2,-pic.height/2);g.restore()}
 // The tape: a strip along the road, a line for every unit and a number for every third
 if(j*SQ+SQ>20&&i*SQ<60&&i*SQ+SQ>-45){const{from,to,far,wide}=TAPE,p=(s,o)=>{const q=road(s,-(half(s)+VERGE+far+o));return[q.x,q.y,q.h]},strip=(a,b,o,w,c)=>{g.fillStyle=c;g.beginPath();for(let s=a;s<=b+.01;s+=(b-a)/40)g.lineTo(...p(s,o).slice(0,2));for(let s=b;s>=a-.01;s-=(b-a)/40)g.lineTo(...p(s,o+w).slice(0,2));g.closePath();g.fill()};
  g.save();g.translate(.16,-.22);strip(from,to,0,wide,DARK);g.restore();strip(from,to,0,wide,'#e3c65f');strip(from,from+.7,0,wide,'#b9c3c4');strip(to-.7,to,0,wide,'#b9c3c4');g.strokeStyle=DARK;g.lineCap='butt';
  for(let s=from+1.5,n=1;s<to-1;s+=1.5,n++){const a=p(s,0),b=p(s,n%2?.4:.62);g.lineWidth=.09;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();if(n%2)continue;const t=String(n/2),c=p(s,1.24),k=.017;g.save();g.translate(c[0],c[1]);g.rotate(-(c[2]-Math.PI/2));g.scale(k,-k);reseed(50+n);write(g,t,-width(t,44)/2,-22,44,DARK,8);g.restore()}}};
/** The squares in the picture of camera c, and `more` units around it. */
const inView=(c,more=0)=>{const u=Math.cos(c.h),v=Math.sin(c.h),r=SQ/2*(Math.abs(u)+Math.abs(v))+more,side=W/2/c.k+r,ahead=VIEW.midY/c.k/TILT+r,back=(VIEW.floor-VIEW.midY)/c.k/TILT+r,far=Math.hypot(side,back),out=[];
 for(let i=Math.floor((c.x-far)/SQ);i<=(c.x+far)/SQ;i++)for(let j=Math.floor((c.y-far)/SQ);j<=(c.y+far)/SQ;j++){const a=(i+.5)*SQ-c.x,b=(j+.5)*SQ-c.y,f=a*v+b*u;if(Math.abs(a*u-b*v)<side&&f<ahead&&f>-back)out.push([i,j])}return out};
// ── Things sewn once
const jobs=[],KS=VIEW.near,TURNS=24,SIZE=290,AX=145,AY=155;
const upright=()=>{look(P=>[AX+P[0]*KS,AY-(P[1]*TILT+P[2]*RISE)*KS,KS],P=>P[1]*RISE-P[2]*TILT)};
const above=c=>{look(P=>[c+P[0]*KS,c-P[1]*KS,KS],P=>-P[2])};
const button=(c,r)=>[loft(ell(r,r),0,ell(r,r),.16,c,mix(c,'#2b2430',.4)),flat(at(ell(r*.74,r*.74),.165),mix(c,'#2b2430',.16),.1),...[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>flat(at(ell(r*.1,r*.1,x*r*.24,y*r*.24,14),.17),DARK,.3)),line([[-r*.24,-r*.24,.2],[r*.24,r*.24,.2]],r*.11,SEAM,.5),line([[r*.24,-r*.24,.2],[-r*.24,r*.24,.2]],r*.11,SEAM,.5)];
const cyl=(x0,x1,r,c)=>solid([x0,x1].flatMap(x=>Array.from({length:22},(_,i)=>[x,r*Math.cos(i/22*6.2832),1.05+r*Math.sin(i/22*6.2832)])),c),reel=[cyl(-1.35,-1.05,1.05,'#b08a58'),cyl(-1.05,1.05,.86,'#5f8d86'),...[-.7,-.35,0,.35,.7].map(x=>line(Array.from({length:9},(_,i)=>[x,.87*Math.cos(i/8*3.14),1.05+.87*Math.sin(i/8*3.14)]),.06,'#3f6661',.5)),cyl(1.05,1.35,1.05,'#c79d66')];
for(const[what,big,where]of THINGS)jobs.push(()=>{const n=Math.ceil(big*KS*1.1);above(n/2);lying.push({...where,r:big/2,pic:done(n,n,x=>sew(x,what()))})});
const need=new Map();for(let s=0;s<L;s+=2){const p=road(s,0);for(const q of inView({x:p.x,y:p.y,h:p.h,k:VIEW.far},2))need.set(q.join(),q)}
const kartPics=Object.fromEntries(KARTS.map(id=>[id,[]]));let buttons,pinPic,reelPics=[],tag,mothPic;
for(let t=0;t<TURNS;t++)for(const id of KARTS)jobs.push(()=>{upright();kartPics[id][t]=done(SIZE,SIZE,x=>sew(x,place(K[id](st),{x:0,y:0,h:t/TURNS*2*Math.PI,size:.95})))});
jobs.push(()=>{above(100);buttons=BUTTONS.map(([,,r],i)=>done(200,200,x=>sew(x,button(i===1?'#8a6248':'#cdbf9f',r))))});
jobs.push(()=>{upright();pinPic=done(SIZE,SIZE,x=>sew(x,[line([[0,0,0],[.04,0,1.0]],.14,'#c9ccc4'),ball(.05,0,1.35,KART.ball,'#efe6d0',.3)]));for(let t=0;t<12;t++)reelPics[t]=done(SIZE,SIZE,x=>sew(x,place(reel,{x:0,y:0,h:t/12*Math.PI})))});
jobs.push(()=>{above(170);tag=done(340,340,x=>sew(x,[solid([...at(rr(1.5,2,.4),0),...at(rr(1.3,1.8,.4),.3)],'#a79c80'),flat(at(rr(.7,1.1,.25),.31),'#cfc6ad',.2),line([[0,.9,.3],[0,2.2,.1]],.42,'#a79c80',.1),line([[0,2.1,.1],[0,2.6,.1]],.8,'#cfc6ad',.2)]));
 mothPic=done(340,340,x=>{const P=(a,b)=>[120+a*42,190-b*42],hole=Array.from({length:40},(_,i)=>{const t=i/40*6.2832,r=1.5*(1+.13*Math.sin(t*3+1)+.09*Math.sin(t*7));return P(r*Math.cos(t),r*.85*Math.sin(t))});fill(x,hole,'#4a3a33');x.lineCap='round';for(let i=1;i<40;i+=4){const a=hole[i],c=P(0,0);seg(x,...a,a[0]+(c[0]-a[0])*.24,a[1]+(c[1]-a[1])*.22,4,'#b9c3c4')}for(const s of[-1,1])fill(x,[[0,.5],[.3*s,.62],[.95*s,-.55],[.7*s,-.85],[.1*s,-.6]].map(([a,b])=>P(a+2.35,b+.2)),s<0?'#8d7a63':'#a08c72');fill(x,[[-.16,.55],[.16,.55],[.13,-.5],[-.13,-.5]].map(([a,b])=>P(a+2.35,b+.2)),'#6d5b49');fill(x,circle(...P(2.35,.85),9),'#6d5b49');for(const s of[-1,1])seg(x,...P(2.35+.08*s,.95),...P(2.35+.42*s,1.45),3,'#6d5b49')})});
for(const q of need.values())jobs.push(()=>{tile(...q)});
// ── The hem: everybody's name, and the rounds they won
const hem=canvas(W,H-VIEW.floor+10),cellOf=(n,over)=>(W-80-(over?290:0))/Math.max(4,n);let hemKey='',cells=[];
const names=(g,name,x,y,room,c)=>{let t=plain(name);if(!sewable(t)){g.fillStyle=c;g.textBaseline='top';for(let size=56;;size-=4){g.font=`800 ${size}px system-ui, sans-serif`;if(size<=48||g.measureText(name).width<=room)break}let cut=[...name];while(cut.length>1&&g.measureText(cut.join('')).width>room)cut.pop();g.fillText(cut.join(''),x,y-4);return}
 // Smaller, then narrower, and only then cut off
 let h=42;while(h>37&&width(t,h)>room)h--;while(t.length>1&&width(t,h)*.7>room)t=t.slice(0,-1).trimEnd();g.save();g.translate(x,y+(42-h)/2);g.scale(Math.min(1,room/width(t,h)),1);write(g,t,0,0,h,c,6.5);g.restore()};
/** Sewn anew only where something changed: all eight names take a laptop longer than one picture may. */
const drawHem=S=>{const seats=S.shown,over=S.phase==='over'&&S.people.length<KART.most,g=hem.getContext('2d'),cell=cellOf(seats.length,over),key=seats.length+','+over; // the card with the QR code stands on the right after a match
 if(key!==hemKey){hemKey=key;cells=[];reseed(99);g.fillStyle=LINEN;g.fillRect(0,5,W,H);stem(g,[[-20,6],[W+20,6]],wool.dark,9,15)}
 seats.forEach((s,i)=>{const there=S.champion?S.champion===s:S.racers.some(r=>r.seat===s&&!r.out),own=[s.id,s.name,s.kart,s.wins,there].join();if(cells[i]===own)return;cells[i]=own;reseed(99+i*7);
  const X=62+i*cell,room=Math.min(330,cell-44),e=X+room,y=82,soft=mix(LINEN,wool.dark,.45),c=WOOL[s.kart];g.fillStyle=LINEN;g.fillRect(X-16,18,cell,H);names(g,s.cpu?s.kart:s.name,X,26,room,there&&!s.cpu?wool.dark:there?mix(LINEN,wool.dark,.75):soft);stitch(g,[[X-4,y],[e,y],[e,y+24],[X-4,y+24]],there?c:mix(c,LINEN,.55),0,4,20);
  for(let j=0;j<KART.wins;j++){const cx=X+22+j*36,cy=y+12;if(j>=s.wins){fill(g,circle(cx,cy,4),there?wool.dark:soft);continue}for(const a of[-9,9]){g.lineCap='round';seg(g,cx+a,cy-8,cx-a,cy+8,5.5,wool.dark)}}})};
const labels=new Map(),label=t=>{if(!labels.has(t)){reseed(31);labels.set(t,done(250,112,x=>{x.fillStyle='#efe4c8';x.fillRect(0,0,250,112);x.lineCap='round';for(const[a,b]of[[8,30],[220,242]])for(const v of[10,102])seg(x,a,v,b,v,6,wool.teal);write(x,t,(250-width(t,48))/2,32,48,wool.dark,7)}))}return labels.get(t)};
const world=()=>{const c=aim,u=Math.cos(c.h),v=Math.sin(c.h),a=u*c.k,b=-v*TILT*c.k,d=-u*TILT*c.k,e=-v*c.k;ctx.setTransform(a*Q,b*Q,e*Q,d*Q,(VIEW.midX-c.x*a-c.y*e)*Q,(VIEW.midY-c.x*b-c.y*d)*Q)},screen=()=>ctx.setTransform(Q,0,0,Q,0,0);
const flatPic=(pic,x,y,h,k=1/KS)=>{ctx.save();ctx.translate(x,y);ctx.rotate(-h);ctx.scale(k,-k);ctx.drawImage(pic,-pic.width/2,-pic.height/2);ctx.restore()};
const moth={x:-60,y:-16},slider=(()=>{const m=(PLACES.zip[0]+PLACES.zip[1])/2,p=road(m,-half(m)-VERGE-2.6);return{...p,h:p.h-Math.PI/2}})();
const paint=(S,{code,hint})=>{const c=S.cam;aim=c;world();const e=EDGE/FINE;for(const[i,j]of inView(c)){ctx.save();ctx.translate(i*SQ-e,(j+1)*SQ+e);ctx.scale(1/FINE,-1/FINE);ctx.drawImage(tile(i,j),0,0);ctx.restore()}
 flatPic(tag,slider.x,slider.y,slider.h);flatPic(mothPic,moth.x,moth.y,-.5,1/30);
 S.buttons.forEach((b,i)=>{ctx.fillStyle=DARK;ctx.beginPath();ctx.arc(b.x-Math.sin(c.h)*.18,b.y-Math.cos(c.h)*.18,b.r,0,7);ctx.fill();flatPic(buttons[i],b.x,b.y,b.h)});
 // Lint, where somebody is sliding or off the road
 for(const p of puffs){ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(.6+p.t*1.2),0,7);ctx.globalAlpha=p.t>.7?(1-p.t)/.3:1;ctx.fill()}ctx.globalAlpha=1;
 // Shadows: flat, on the cloth
 ctx.fillStyle=DARK;for(const k of S.racers)if(!k.out){ctx.save();ctx.translate(k.x+Math.sin(c.h+1.9)*.2,k.y+Math.cos(c.h+1.9)*.2);ctx.rotate(-k.h);ctx.beginPath();const z=1/(1+k.z*.25);ctx.ellipse(0,0,.78*z,1.08*z,0,0,7);ctx.fill();ctx.restore()}
 for(const p of S.pins){ctx.strokeStyle=DARK;ctx.lineCap='round';ctx.lineWidth=.14;const X=Math.cos(c.h)*1.3+Math.sin(c.h)*-.45,Y=-Math.sin(c.h)*1.3+Math.cos(c.h)*-.45;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+X,p.y+Y);ctx.stroke();ctx.beginPath();ctx.arc(p.x+X*1.25,p.y+Y*1.25,.42,0,7);ctx.fill()}
 {const q=S.spool;ctx.save();ctx.translate(q.x+Math.sin(c.h+1.9)*.35,q.y+Math.cos(c.h+1.9)*.35);ctx.rotate(-q.h);ctx.fillRect(-1,-1.35,2,2.7);ctx.restore()}
 screen();const z=c.k/KS,stand=[];
 const pic=(im,x,y,o={})=>{ctx.save();ctx.translate(x,y);ctx.scale(z,z);if(o.turn)ctx.rotate(o.turn);if(o.skew)ctx.transform(1,0,o.skew,1,0,0);if(o.sx)ctx.scale(o.sx,o.sy);ctx.drawImage(im,-AX,-AY);ctx.restore()};
 for(const p of S.pins){const[x,y]=S.view(p.x,p.y);if(x>-80&&x<2000&&y>-40&&y<1100)stand.push([y,()=>pic(pinPic,x,y,{turn:calm?0:Math.sin(p.shake*26)*p.shake*.3})])}
 {const q=S.spool,[x,y]=S.view(q.x,q.y);if(x>-150&&x<2070&&y>-90&&y<1150){let a=(q.h-c.h)%Math.PI;if(a<0)a+=Math.PI;const t=Math.round(a/Math.PI*12);stand.push([y,()=>pic(reelPics[t%12],x,y,{turn:a-t/12*Math.PI})])}}
 for(const k of S.racers){if(k.out)continue;const[x,y]=S.view(k.x,k.y,k.z),step=2*Math.PI/TURNS,a=((k.h-c.h)%(2*Math.PI)+2*Math.PI)%(2*Math.PI),t=Math.round(a/step);let sx=1,sy=1,dy=0;
  if(S.phase==='ready'){if(!calm)dy=Math.sin(S.t*61+KARTS.indexOf(k.seat.kart)*2)*1.1;const q=Math.max(0,(S.clock-S.wait+.4)/.4);sy=1-.13*q;sx=1+.06*q}else if(S.phase==='go'&&S.clock<.35){const q=S.clock/.35;sy=1+.09*Math.sin(q*Math.PI);sx=2-sy}
  if(k.land>0){const q=k.land/.28;sy=1-.24*q;sx=1+.14*q}const b=S.t-(hits.get(k.seat.id)??-9);if(b<.35){const q=(1-b/.35)*Math.sin(b*28)*.1;sx+=q;sy-=q}
  if((S.phase==='won'||S.phase==='over')&&k.seat===S.winner&&!calm)dy=-Math.abs(Math.sin(Math.min(1,S.clock/.5)*Math.PI))*22;
  stand.push([S.view(k.x,k.y)[1]+(k.z>.2?70:0),()=>pic(kartPics[k.seat.kart][t%TURNS],x,y+dy,{turn:a-t*step,skew:calm?0:Math.max(-.16,Math.min(.16,-k.slip*.03)),sx,sy})])}
 stand.sort((a,b)=>a[0]-b[0]);for(const[,f]of stand)f();
 // Out: the kart comes undone, and its thread is pulled into the hem
 for(const k of S.racers)if(k.out){const t=(S.t-k.when)/1.1;if(t>=1)continue;const i=Math.max(0,S.shown.indexOf(k.seat)),X=62+i*cellOf(S.shown.length)+80,Y=VIEW.floor+100,[x,y]=k.last,at=u=>{const e=u*u*(3-2*u);return[x+(X-x)*e+Math.sin(u*17)*46*(1-u),y+(Y-y)*e-Math.sin(u*Math.PI)*90]},a=Math.max(0,t*1.5-.5),b=Math.min(1,t*1.5);ctx.strokeStyle=WOOL[k.seat.kart];ctx.lineWidth=11;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();for(let j=0;j<=26;j++){const p=at(a+(b-a)*j/26);j?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke()}
 drawHem(S);ctx.drawImage(hem,0,VIEW.floor-6);if(code)ctx.drawImage(label(code),1630,40);
 if(hint){ctx.lineCap=ctx.lineJoin='round';for(const s of[-1,1]){const x=960+s*760,y=800;for(const[w,col]of[[34,wool.dark],[18,SEAM]]){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x-s*55,y);ctx.lineTo(x+s*55,y);ctx.moveTo(x+s*15,y-42);ctx.lineTo(x+s*57,y);ctx.lineTo(x+s*15,y+42);ctx.stroke()}}}};
let ctx=null,aim=null,Q=1,puffs=[];const hits=new Map(),total=jobs.length;
return{
 use(context){ctx=context;Q=context.canvas.width/W},
 /** Sews for about `ms`, and says how far it is: 0 to 1. */
 work(ms){const until=performance.now()+ms;while(jobs.length&&performance.now()<until)jobs.shift()();settle();return 1-jobs.length/total},
 /** One running stitch shows how far the sewing is. */
 waiting(f){screen();ctx.fillStyle=LINEN;ctx.fillRect(0,0,W,H);ctx.strokeStyle=wool.dark;ctx.lineWidth=12;ctx.lineCap='round';for(let i=0;i<24;i++)if(i/24<f){ctx.beginPath();ctx.moveTo(480+i*40,540);ctx.lineTo(502+i*40,540);ctx.stroke()}},
 fresh(){puffs=[];hits.clear();hemKey=''},
 /** What just happened, and lint where somebody slides or leaves the road. */
 live(S,events,dt){for(const e of events)if(e.kind==='bump'){hits.set(e.id,S.t);hits.set(e.other,S.t)}else if(e.kind==='spool'||e.kind==='pin')hits.set(e.id,S.t);
  for(const p of puffs)p.t+=dt/.5;puffs=puffs.filter(p=>p.t<1);if(S.phase==='ready'||S.phase==='waiting')return;for(const k of S.racers)if(!k.out&&!k.air&&(Math.abs(k.slip)>2.6||k.off)&&Math.random()<.22*dt*60)puffs.push({x:k.x-Math.sin(k.h)+(rnd()-.5)*.7,y:k.y-Math.cos(k.h)+(rnd()-.5)*.7,r:.13+rnd()*.12,t:0,c:k.off?'#efe4c8':'#6d7d80'})},
 paint};
}
