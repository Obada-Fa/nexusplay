// The worlds, one for each map: what the ground looks like, what lies on it, and what stands in the way. `render.js` does the rest.
import { KART } from "./engine.ts";
import { WIDE } from "./track.ts";
import { SHEEP, TAPE, THINGS } from "./things.js";
import { adv, at, ball, circle, ell, fill, flat, hull, LETTERS, line, loft, mix, place, reseed, rnd, rr, seg, sew, solid, width, wool, write } from "./sew.js";

/**
 * Each world is given `kit`, the tools for its map: `style` and `thread` for everything that is made of strokes, `job` for what takes
 * a moment, `lying` for pictures on the ground. It gives back its colours, its obstacles, and `lay` for more on the ground.
 */
const DARK='#212a2d',SEAM='#f1e6cb',BIG=260;
const box=c=>{const p=new Path2D();p.rect(-BIG,-BIG,2*BIG,2*BIG);return[c,p]};
/** Arrows before the bends, and the chequered start. */
const arrows=({style,thread,road,plan},c,w=.3)=>{const ch=style(4,c,w,'round');for(const[s0,d]of plan.bends)for(let i=-1;i<2;i++)for(const e of[-1,1]){const n=5;for(let j=0;j<n;j++){const f=t=>road(s0+e*1.7*(1-t),d*(i*2.3-.8+1.6*t)),a=f(j/n),b=f((j+.62)/n);thread(ch,a.x,a.y,b.x,b.y)}}};
const chequers=({style,thread,road,plan},c1,c2)=>{const gi=[style(4,c1,.6),style(4,c2,.6)],w=2*WIDE/14;for(let i=0;i<14;i++)for(let j=0;j<3;j++){const o=-WIDE+(i+.5)*w,a=road(plan.start+j*.6-.3,o-w/2),b=road(plan.start+j*.6-.3,o+w/2);thread(gi[(i+j)%2],a.x,a.y,b.x,b.y)}};

// ── The sewing table
function sewing(kit){
const{style,thread,done,job,lying,upright,above,road,half,total:L,plan,KS,AX,AY,SIZE}=kit,VERGE=plan.verge;
const FELT='#34444a',LINEN='#d8c9a4',CLOTH={linen:LINEN,knit:'#c7a489',cord:'#a3ac8f',felt:'#9aa9ae'};
const patches=[['linen',[[-BIG,BIG],[24,BIG],[24,60],[27,3.5],[-12,1.5],[-BIG,-8]]],['knit',[[24,BIG],[BIG,BIG],[BIG,16],[27,3.5],[24,60]]],['cord',[[-12,1.5],[27,3.5],[BIG,16],[BIG,-BIG],[-9,-BIG],[-9,-70]]],['felt',[[-BIG,-8],[-12,1.5],[-9,-70],[-9,-BIG],[-BIG,-BIG]]]].map(([k,q])=>{const p=new Path2D();q.forEach((v,i)=>i?p.lineTo(...v):p.moveTo(...v));p.closePath();return[CLOTH[k],p]});
const kind=(x,y)=>{const mid=x<27?1.5+(x+12)*2/39:3.5+(x-27)*.0537,left=x<-12?1.5+(x+12)*.0383:mid;if(y>left)return x<24+(60-y)*3/56.5?'linen':'knit';return x>-12+(1.5-y)*3/71.5?'cord':'felt'};
job(()=>{reseed(7);const tone=(k,d)=>mix(CLOTH[k],d>0?'#fff6e0':'#4a3a2a',Math.abs(d)),li=[style(0,tone('linen',-.12),.09),style(0,tone('linen',.22),.09)],co=style(0,tone('cord',-.13),.2),kn=style(0,tone('knit',-.075),.3,'round'),wo={W:style(1,SHEEP.W,.62,'round'),D:style(1,SHEEP.D,.62,'round')},fe=[style(0,tone('felt',-.12),.08),style(0,tone('felt',.2),.08)];
 for(let x=-111;x<111;x+=1.5)for(let y=-74;y<64;y+=6)if(rnd()<.28&&kind(x,y)==='linen'&&kind(x,y+5)==='linen')thread(li[rnd()<.5?0:1],x,y,x,y+3+rnd()*2);
 for(let y=-74;y<64;y+=1.5)for(let x=-111;x<111;x+=6)if(rnd()<.28&&kind(x,y)==='linen'&&kind(x+5,y)==='linen')thread(li[rnd()<.5?0:1],x,y,x+3+rnd()*2,y);
 for(let y=-80;y<8;y+=1.3)for(let x=-14;x<104;x+=2)if(kind(x,y)==='cord'&&kind(x+2,y)==='cord')thread(co,x,y,x+2.02,y);
 for(let x=20,i=0;x<104;x+=2.1,i++)for(let y=1,j=0;y<68;y+=1.5,j++)if(kind(x,y)==='knit'&&kind(x+2,y)==='knit'){const w=wo[SHEEP.rows[SHEEP.rows.length-1-(j-Math.round((SHEEP.y-1)/1.5))]?.[i-Math.round((SHEEP.x-20)/2.1)]]??kn;thread(w,x+.3,y+1.08,x+.93,y+.12);thread(w,x+1.8,y+1.08,x+1.17,y+.12)}
 for(let i=0;i<3600;i++){const x=-112+rnd()*104,y=-80+rnd()*82,a=rnd()*3.1;if(kind(x,y)==='felt')thread(fe[rnd()<.5?0:1],x,y,x+.7*Math.cos(a),y+.7*Math.sin(a))}
 const se=style(1,SEAM,.2,'round'),dash=(a,b)=>{const L=Math.hypot(b[0]-a[0],b[1]-a[1]);for(let t=0;t<L;t+=2.1)thread(se,...[t,t+1.25].flatMap(u=>[a[0]+(b[0]-a[0])*u/L,a[1]+(b[1]-a[1])*u/L]))};
 dash([24,60],[27,3.5]);dash([-100,-1.9],[-12,1.5]);dash([-12,1.5],[27,3.5]);dash([27,3.5],[100,7.4]);dash([-12,1.5],[-9,-70])});
job(()=>{reseed(11);const f=[-.07,-.03,.05,.09].map(d=>style(3,mix(FELT,d<0?'#1b1410':'#c9d6d2',Math.abs(d)),.115)),e=[0,.1,.16].map((d,i)=>style(4,mix(wool.teal,i%2?'#1b1410':'#fff6e0',d),.15,'round'));
 for(let u=-.96;u<.97;u+=.048){let s=rnd()*2;while(s<L-1){const n=1.2+rnd()*1.1,a=road(s,u*half(s)),b=road(s+n*.93,u*half(s+n));thread(f[rnd()*4|0],a.x,a.y,b.x,b.y);s+=n}}
 for(const o of[-1,1])for(let s=0;s<L;s+=.27){const a=road(s-.03,o*half(s)-.045),b=road(s+.3,o*half(s)+.045);thread(e[rnd()*3|0],a.x,a.y,b.x,b.y)}
 // The rope: two cords, twisted
 const ro=[style(5,DARK,.85,'round'),style(6,wool.ochre,.36,'round'),style(6,mix(wool.ochre,'#fff6e0',.45),.36,'round')],side=(s,o)=>road(s,Math.sign(o)*(half(s)+VERGE)+o);
 for(const o of[-1,1])for(let s=0,i=0;s<L;s+=.34,i++){const a=side(s-.22,o*.02),b=side(s+.4,o*.42),c=side(s,o*.34),d=side(s+.5,o*.34);if(i%2)thread(ro[0],c.x,c.y,d.x,d.y);thread(ro[1+(i>>1)%2],a.x,a.y,b.x,b.y)}
 arrows(kit,mix(FELT,'#fff6e0',.5));
 const t=style(4,'#cfc6ad',.5);for(const o of[-1,1])for(let s=plan.zip[0];s<=plan.zip[1];s+=.95){const h=half(s)*o,a=road(s,h-.45*o),b=road(s,h+.4*o);thread(t,a.x,a.y,b.x,b.y)}
 chequers(kit,'#7d8a86',SEAM)});
const button=(c,r)=>[loft(ell(r,r),0,ell(r,r),.16,c,mix(c,'#2b2430',.4)),flat(at(ell(r*.74,r*.74),.165),mix(c,'#2b2430',.16),.1),...[[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,y])=>flat(at(ell(r*.1,r*.1,x*r*.24,y*r*.24,14),.17),DARK,.3)),line([[-r*.24,-r*.24,.2],[r*.24,r*.24,.2]],r*.11,SEAM,.5),line([[r*.24,-r*.24,.2],[-r*.24,r*.24,.2]],r*.11,SEAM,.5)];
const cyl=(x0,x1,r,c)=>solid([x0,x1].flatMap(x=>Array.from({length:22},(_,i)=>[x,r*Math.cos(i/22*6.2832),1.05+r*Math.sin(i/22*6.2832)])),c),reel=[cyl(-1.35,-1.05,1.05,'#b08a58'),cyl(-1.05,1.05,.86,'#5f8d86'),...[-.7,-.35,0,.35,.7].map(x=>line(Array.from({length:9},(_,i)=>[x,.87*Math.cos(i/8*3.14),1.05+.87*Math.sin(i/8*3.14)]),.06,'#3f6661',.5)),cyl(1.05,1.35,1.05,'#c79d66')];
for(const[what,big,where]of THINGS)job(()=>{const n=Math.ceil(big*KS*1.1);above(n/2);lying.push({...where,r:big/2,pic:done(n,n,x=>sew(x,what()))})});
const out={patches,edge:mix(FELT,'#1b1410',.25),road:FELT,slicks:[],flats:[],tall:true};const reels=[];
plan.slicks.forEach(([,,r],i)=>job(()=>{above(100);out.slicks[i]=done(200,200,x=>sew(x,button(i===1?'#8a6248':'#cdbf9f',r)))}));
job(()=>{upright();out.pin=done(SIZE,SIZE,x=>sew(x,[line([[0,0,0],[.04,0,1.0]],.14,'#c9ccc4'),ball(.05,0,1.35,KART.ball,'#efe6d0',.3)]))});for(let t=0;t<12;t++)job(()=>{upright();reels[t]=done(SIZE,SIZE,x=>sew(x,place(reel,{x:0,y:0,h:t/12*Math.PI})))});
job(()=>{above(170);const tag=done(340,340,x=>sew(x,[solid([...at(rr(1.5,2,.4),0),...at(rr(1.3,1.8,.4),.3)],'#a79c80'),flat(at(rr(.7,1.1,.25),.31),'#cfc6ad',.2),line([[0,.9,.3],[0,2.2,.1]],.42,'#a79c80',.1),line([[0,2.1,.1],[0,2.6,.1]],.8,'#cfc6ad',.2)]));
 const mothPic=done(340,340,x=>{const P=(a,b)=>[120+a*42,190-b*42],hole=Array.from({length:40},(_,i)=>{const t=i/40*6.2832,r=1.5*(1+.13*Math.sin(t*3+1)+.09*Math.sin(t*7));return P(r*Math.cos(t),r*.85*Math.sin(t))});fill(x,hole,'#4a3a33');x.lineCap='round';for(let i=1;i<40;i+=4){const a=hole[i],c=P(0,0);seg(x,...a,a[0]+(c[0]-a[0])*.24,a[1]+(c[1]-a[1])*.22,4,'#b9c3c4')}for(const s of[-1,1])fill(x,[[0,.5],[.3*s,.62],[.95*s,-.55],[.7*s,-.85],[.1*s,-.6]].map(([a,b])=>P(a+2.35,b+.2)),s<0?'#8d7a63':'#a08c72');fill(x,[[-.16,.55],[.16,.55],[.13,-.5],[-.13,-.5]].map(([a,b])=>P(a+2.35,b+.2)),'#6d5b49');fill(x,circle(...P(2.35,.85),9),'#6d5b49');for(const s of[-1,1])seg(x,...P(2.35+.08*s,.95),...P(2.35+.42*s,1.45),3,'#6d5b49')});const m=(plan.zip[0]+plan.zip[1])/2,p=road(m,-half(m)-VERGE-2.6);out.flats=[{pic:tag,x:p.x,y:p.y,h:p.h-Math.PI/2},{pic:mothPic,x:-60,y:-16,h:-.5,k:1/30}]});
/** A tape measure: a strip along the road, a line for every unit and a number for every third. */
out.lay=(g,i,j,SQ)=>{
 if(j*SQ+SQ>20&&i*SQ<60&&i*SQ+SQ>-45){const{from,to,far,wide}=TAPE,p=(s,o)=>{const q=road(s,-(half(s)+VERGE+far+o));return[q.x,q.y,q.h]},strip=(a,b,o,w,c)=>{g.fillStyle=c;g.beginPath();for(let s=a;s<=b+.01;s+=(b-a)/40)g.lineTo(...p(s,o).slice(0,2));for(let s=b;s>=a-.01;s-=(b-a)/40)g.lineTo(...p(s,o+w).slice(0,2));g.closePath();g.fill()};
  g.save();g.translate(.16,-.22);strip(from,to,0,wide,DARK);g.restore();strip(from,to,0,wide,'#e3c65f');strip(from,from+.7,0,wide,'#b9c3c4');strip(to-.7,to,0,wide,'#b9c3c4');g.strokeStyle=DARK;g.lineCap='butt';
  for(let s=from+1.5,n=1;s<to-1;s+=1.5,n++){const a=p(s,0),b=p(s,n%2?.4:.62);g.lineWidth=.09;g.beginPath();g.moveTo(a[0],a[1]);g.lineTo(b[0],b[1]);g.stroke();if(n%2)continue;const t=String(n/2),c=p(s,1.24),k=.017;g.save();g.translate(c[0],c[1]);g.rotate(-(c[2]-Math.PI/2));g.scale(k,-k);reseed(50+n);write(g,t,-width(t,44)/2,-22,44,DARK,8);g.restore()}}};
out.mover=(g,S,x,y,z)=>{let a=(S.spool.h-S.cam.h)%Math.PI;if(a<0)a+=Math.PI;const t=Math.round(a/Math.PI*12);g.translate(x,y);g.scale(z,z);g.rotate(a-t/12*Math.PI);g.drawImage(reels[t%12],-AX,-AY)};
return out}

// ── For the drawn worlds: shapes in kart units, y up the map
const tau=Math.PI*2,poly=(g,q,c,line,w=.12)=>{g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath();if(c){g.fillStyle=c;g.fill()}if(line){g.strokeStyle=line;g.lineWidth=w;g.lineJoin='round';g.stroke()}};
const rect=(x,y,w,h)=>[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],blob=(r,n,k,turn=0)=>Array.from({length:60},(_,i)=>{const t=i/60*tau,q=r*(1+k*Math.sin(t*n+turn)+k*.7*Math.sin(t*(n+2)+turn*2));return[q*Math.cos(t),q*Math.sin(t)]});
/** A line by hand: never quite straight, and drawn twice. */
const scrawl=(g,q,c,w=.16,wob=.12,twice=true)=>{g.strokeStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin='round';for(let k=0;k<(twice?2:1);k++){g.beginPath();q.forEach((p,i)=>{if(!i){g.moveTo(p[0]+(rnd()-.5)*wob,p[1]+(rnd()-.5)*wob);return}const a=q[i-1];g.quadraticCurveTo((a[0]+p[0])/2+(rnd()-.5)*wob*2,(a[1]+p[1])/2+(rnd()-.5)*wob*2,p[0]+(rnd()-.5)*wob,p[1]+(rnd()-.5)*wob)});g.stroke()}};
/** Coloured in with a crayon, and as children do: not everywhere, and a little over the edge. */
const crayon=(g,q,c,ang=.9,gap=.34)=>{const xs=q.map(p=>p[0]),ys=q.map(p=>p[1]),cx=(Math.min(...xs)+Math.max(...xs))/2,cy=(Math.min(...ys)+Math.max(...ys))/2,R=Math.hypot(Math.max(...xs)-cx,Math.max(...ys)-cy)+.5;g.save();g.beginPath();q.forEach((p,i)=>i?g.lineTo(...p):g.moveTo(...p));g.closePath();g.fillStyle=mix(c,'#f6f3e8',.62);g.fill();g.clip();g.translate(cx,cy);g.rotate(ang);g.strokeStyle=c;g.lineCap='round';for(let y=-R;y<R;y+=gap){g.lineWidth=gap*(.55+rnd()*.35);g.beginPath();g.moveTo(-R,y+rnd()*.12);g.lineTo(R,y+rnd()*.12);g.stroke()}g.restore();scrawl(g,[...q,q[0]],mix(c,'#1b1410',.35))};
/** Handwriting: the letters of the race, but with a pen. */
const hand=(g,t,x,y,h,c,w)=>{for(const ch of t){for(const s of LETTERS[ch]??[]){const q=[];for(let i=0;i<s.length;i+=2)q.push([x+s[i]*h*.78,y+h*(1-s[i+1])]);scrawl(g,q,c,w,h*.03,false)}x+=(LETTERS[ch]?adv(ch):.8)*h*.78}};
const put=({done,lying,job,FINE:KS},x,y,r,h,f,shade=null)=>job(()=>{const n=Math.ceil(r*2*KS);lying.push({x,y,h,r,shade,k:1/KS,pic:done(n,n,g=>{reseed(Math.abs(Math.round(x*31+y*17))+3);g.translate(n/2,n/2);g.scale(KS,-KS);f(g)})})});
/** Standing things, seen by the camera of the race: a drum between two heights, z up. */
const drum=(g,kit,z0,r0,z1,r1,c,top=c)=>{const{KS,TILT,RISE}=kit,e=(z,r)=>Array.from({length:30},(_,i)=>[r*KS*Math.cos(i/30*tau),-z*RISE*KS+r*KS*TILT*Math.sin(i/30*tau)]);poly(g,hull([...e(z0,r0),...e(z1,r1)]),c,DARK,3);poly(g,e(z1,r1),top,DARK,3)};
/** Something long that lies along the rope, piece after piece: `f` gets the distance within the piece. */
const rail=({road,half,plan,total,open},long,f)=>{const n=Math.floor(total/long),l=total/n;for(const side of[-1,1])for(let i=0;i<n;i++)f((s,o=0)=>{const q=i*l+s;return road(q,side*(half(q)+plan.verge+o))},l,i*2+(side>0?1:0),(a,b)=>open&&(open(i*l+a)||open(i*l+b)))};

// ── Homework: a page of an exercise book, and what lies on it
function homework(kit){
const{style,thread,done,job,road,half,total:L,plan,KS,AX,AY,SIZE}=kit,PAPER='#f6f3e8',LEAD='#5f646d',RED='#c4412f',INK='#2f4b7c';
const grid=style(0,'#c3d5e2',.09),margin=style(1,'#d98d80',.18);
for(let x=-120;x<=116;x+=2.2)for(let y=-84;y<70;y+=8)thread(grid,x,y,x,y+8);for(let y=-84;y<=70;y+=2.2)for(let x=-120;x<116;x+=8)thread(grid,x,y,x+8,y);for(let y=-84;y<70;y+=8)thread(margin,-96,y,-96,y+8);
// The road is shaded with a pencil, all in one direction, and nobody pressed evenly
{const p=[[-.09,.2],[-.05,.16],[.05,.14],[.09,.12]].map(([d,w])=>style(3,mix(LEAD,d<0?'#1b1f28':'#f6f3e8',Math.abs(d)),w,'round')),e=[style(4,'#3b4048',.17,'round'),style(4,'#3b4048',.11,'round')];
 for(let s=0;s<L;s+=.17){const a=-1+rnd()*.12,b=a+.45+rnd()*.5,k=p[rnd()*4|0];for(const[u,v]of[[a,b],[b+.03,.99]]){if(v-u<.05)continue;const A=road(s-u*1.6,u*half(s)),B=road(s-v*1.6,v*half(s));thread(k,A.x,A.y,B.x,B.y)}}
 for(const o of[-1,1])for(let s=0;s<L;s+=1.1){const j=()=>(rnd()-.5)*.22,a=road(s-.1,o*half(s)+j()),b=road(s+1.25,o*half(s+1.25)+j()),c=road(s+.3,o*half(s)+j()),d=road(s+1.5,o*half(s+1.5)+j());thread(e[0],a.x,a.y,b.x,b.y);thread(e[1],c.x,c.y,d.x,d.y)}}
arrows(kit,mix(RED,'#f6f3e8',.15),.34);chequers(kit,'#f6f3e8','#3b4048');
// Highlighter: over these you are slung ahead
{const y=style(4,'#ecd94b',.62,'round');for(const[s,o]of plan.fast)for(let i=-1;i<2;i++)for(const e of[-1,1]){const a=road(s+i*1.05-.55,o+e*1.15),b=road(s+i*1.05+.35,o);thread(y,a.x,a.y,b.x,b.y)}}
// Two rulers where it gets narrow
{const b=style(4,'#e2c566',1.05),m=style(5,'#3b4048',.08),d=style(4,'#8d7432',.12);for(const o of[-1,1])for(let s=plan.zip[0],i=0;s<plan.zip[1];s+=.8,i++){const k=(q,u)=>road(q,o*(half(q)+u)),a=k(s,.6),c=k(s+.86,.6),e=k(s,.1),f=k(s,i%5?.45:.8),x=k(s,1.12),y=k(s+.86,1.12);thread(b,a.x,a.y,c.x,c.y);thread(d,x.x,x.y,y.x,y.y);thread(m,e.x,e.y,f.x,f.y)}}
// The eraser has been going to and fro here for a while
{const w=[style(4,mix(LEAD,PAPER,.42),.5,'round'),style(4,mix(LEAD,PAPER,.6),.34,'round')];for(let i=0;i<16;i++){const s=plan.spool+(rnd()-.5)*2.4,a=-WIDE+.8+rnd()*3,b=a+3+rnd()*3.5,A=road(s,a),B=road(s+(rnd()-.5),Math.min(WIDE-.5,b));thread(w[i%2],A.x,A.y,B.x,B.y)}}
// Coloured pencils, end to end, are the rope of this map
{const wood=style(6,'#e8cfa4',.62,'butt'),tin=style(6,'#b9c3c4',.78,'butt'),rub=style(6,'#d99a94',.72,'round'),dark=style(5,DARK,.98,'round'),cs=['#c4412f','#2f6fa8','#d9ab2f','#4b8f57','#7a5a9c','#cc7a35','#3f8f8a'].map(c=>[style(6,c,.76),style(7,mix(c,'#f6f3e8',.38),.2),style(6,c,.26,'round')]);
 rail(kit,11,(at,l,i)=>{const[c,li,tip]=cs[(i*3+(i>>2))%7],go=(st,a,b,o=0)=>{for(let s=a;s<b-.01;s+=1.1){const A=at(s,o),B=at(Math.min(b,s+1.14),o);thread(st,A.x,A.y,B.x,B.y)}};go(dark,.35,l-.9);go(rub,.5,1);go(tin,1,1.7);go(c,1.7,l-2.2);go(li,1.8,l-2.3,.16);go(wood,l-2.2,l-1.2);go(tip,l-1.2,l-.55)})}
// ── What is on the page
put(kit,-44,18.5,9.5,.06,g=>{crayon(g,rect(-5,-6,8,6.4),'#d9ab2f');crayon(g,[[-6,.4],[4,.4],[-1,5.2]],'#c4412f',.2);crayon(g,rect(-1.2,-6,2.2,3.6),'#7b5638',1.4);crayon(g,rect(-4.1,-3.6,1.9,1.9),'#6fa3c9',.4);crayon(g,rect(6.1,-6,.9,3),'#7b5638',1.5);crayon(g,blob(2.1,5,.06).map(([x,y])=>[x+6.5,y-1.5]),'#4b8f57',.5);crayon(g,ell(1.6,1.6,6.4,6),'#e8b92f',2);for(let i=0;i<9;i++){const a=i/9*tau;scrawl(g,[[6.4+2*Math.cos(a),6+2*Math.sin(a)],[6.4+2.8*Math.cos(a),6+2.8*Math.sin(a)]],'#e8b92f',.24)}scrawl(g,[[-9,-6.1],[8.8,-6]],'#4b8f57',.4,.3)});
put(kit,3,9.5,9,-.05,g=>{const w=.26;hand(g,'7',-7,2.4,3.4,INK,w);scrawl(g,[[-3.6,4.1],[-1.8,4.1]],INK,w);scrawl(g,[[-2.7,5],[-2.7,3.2]],INK,w);hand(g,'5',-1,2.4,3.4,INK,w);for(const y of[3.6,4.6])scrawl(g,[[2.2,y],[4,y]],INK,w);hand(g,'13',4.8,2.4,3.4,INK,w);scrawl(g,ell(2.9,2.6,6.1,4,20),RED,.24,.3);hand(g,'9',-7,-4.6,3.4,INK,w);scrawl(g,[[-3.6,-2.9],[-1.8,-2.9]],INK,w);hand(g,'4',-1,-4.6,3.4,INK,w);for(const y of[-3.4,-2.4])scrawl(g,[[2.2,y],[4,y]],INK,w);hand(g,'5',4.8,-4.6,3.4,INK,w);scrawl(g,[[-8.6,-3],[-8,-4.2],[-6.8,-.6]].map(([x,y])=>[x+15.8,y+.3]),RED,.3)});
put(kit,56,12,8,0,g=>{const c='#3b4048';crayon(g,ell(3.4,2.6,.6,-2.4),'#cc7a35',.4);crayon(g,ell(2.3,2,-2.2,1.4),'#cc7a35',1.2);for(const s of[-1,1])crayon(g,[[-2.2+s*2,2],[-2.2+s*1.7,4.4],[-2.2+s*.5,3.2]],'#cc7a35',.9);for(const s of[-1,1]){scrawl(g,[[-2.2+s*.7,1.9],[-2.2+s*.7,1.6]],c,.32);for(const d of[-.4,.3])scrawl(g,[[-2.2+s*1,.8],[-2.2+s*3.3,.8+d]],c,.1)}scrawl(g,[[-2.5,.7],[-2.2,.4],[-1.9,.7]],c,.16);scrawl(g,[[3.8,-3],[5.6,-2],[5.4,.6],[6.5,1.2]],'#cc7a35',.6);for(const x of[-1.4,-.2,1.6,2.8])scrawl(g,[[x,-4.4],[x,-6]],'#cc7a35',.6)});
put(kit,-4,-28,8,.12,g=>{for(const v of[-1.8,1.8]){scrawl(g,[[v,-5.4],[v,5.4]],INK,.24,.2);scrawl(g,[[-5.4,v],[5.4,v]],INK,.24,.2)}const x=(a,b)=>{scrawl(g,[[a-1.1,b-1.1],[a+1.1,b+1.1]],RED,.3);scrawl(g,[[a-1.1,b+1.1],[a+1.1,b-1.1]],RED,.3)},o=(a,b)=>scrawl(g,ell(1.2,1.2,a,b,16).concat([[a+1.2,b]]),INK,.3);x(0,0);x(-3.6,3.6);o(3.6,-3.6);o(3.6,3.6);x(3.6,0);o(-3.6,0);x(-3.6,-3.6);scrawl(g,[[-3.6,-5.6],[-3.6,5.6]],'#d98d80',.2)});
put(kit,-30,52,8,.05,g=>{hand(g,'B-',-3.4,-2.6,5,RED,.5);scrawl(g,ell(5.6,4.6,.2,0,22).concat([[5.6,.8]]),RED,.34,.5)});
put(kit,-68.5,-11,10,.35,g=>{const b='#2f4b7c';poly(g,rect(-.95,-7,1.9,9.4),b,DARK,.14);poly(g,rect(-.95,2.4,1.9,.5),'#d9ab2f',DARK,.1);poly(g,[[-.8,2.9],[.8,2.9],[.62,5],[-.62,5]],mix(b,DARK,.35),DARK,.12);poly(g,[[-.62,5],[.62,5],[.5,6.3],[0,8.2],[-.5,6.3]],'#d4d9d6',DARK,.12);scrawl(g,[[0,6],[0,8]],DARK,.08,.02,false);poly(g,rect(-.55,-6.6,.32,8.6),mix(b,PAPER,.4))},DARK);
put(kit,42,-20,6,.5,g=>{poly(g,[[-2,-1.9],[2,-1.9],[1.5,1.9],[-1.5,1.9]],'#b9c3c4',DARK,.14);poly(g,rect(-.5,-1.9,1,2.6),'#5b6468',DARK,.1);poly(g,[[-1.1,-1],[1.3,-.3],[1.1,1],[-1.3,.3]],'#e0e5e2',DARK,.1);poly(g,ell(.28,.28,0,.05,14),'#5b6468');for(const[x,y,a]of[[3.4,1.4,.3],[3.9,-1.2,2],[-3.6,-1.8,4]]){g.save();g.translate(x,y);g.rotate(a);poly(g,Array.from({length:14},(_,i)=>{const t=i/13*3.8;return[1.15*Math.cos(t),1.15*Math.sin(t)]}).concat(Array.from({length:14},(_,i)=>{const t=(13-i)/13*3.8;return[.5*Math.cos(t),.5*Math.sin(t)]})),'#e8cfa4','#c4412f',.13);g.restore()}},DARK);
put(kit,-36.5,-25,4.4,-.12,g=>{poly(g,rect(-3,-3,6,6),'#ecd94b');poly(g,rect(-3,2.1,6,.9),'#d6c23a');const c='#3b4048';scrawl(g,Array.from({length:22},(_,i)=>{const t=i/21*11,r=.2+t*.12;return[r*Math.cos(t)-.3,r*Math.sin(t)-.2]}),c,.16,.06);scrawl(g,[[-1.8,-1.4],[1.9,-1.5],[2.2,-.2],[2,.5]],c,.18);scrawl(g,[[2.2,-.2],[2.5,.6]],c,.14)},DARK);
for(const[x,y,h]of[[30,6.5,.7],[44,-45.5,1.9]])put(kit,x,y,3.4,h,g=>{g.lineCap=g.lineJoin='round';for(const[c,w]of[[DARK,.42],['#aeb9bb',.24]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(-.5,-1.4);g.lineTo(-.5,1.4);g.arc(0,1.4,.5,Math.PI,0,true);g.lineTo(.5,-1.8);g.arc(-.15,-1.8,.65,0,Math.PI,true);g.lineTo(-.8,1.6);g.arc(.05,1.6,.85,Math.PI,0,true);g.lineTo(.9,-1.2);g.stroke()}});
const out={patches:[box(PAPER)],edge:'#3b4048',road:LEAD,slicks:[],flats:[],tall:false};
plan.slicks.forEach(([,,r],i)=>job(()=>{out.slicks[i]=done(240,240,g=>{g.translate(120,120);g.scale(KS,-KS);poly(g,blob(r*.92,3+i,.09,i),INK);for(const[a,d,s]of[[.6+i,1.3,.17],[2.4+i,1.22,.12],[4.4+i,1.32,.2]])poly(g,ell(s,s,r*d*Math.cos(a),r*d*Math.sin(a),16),INK);poly(g,blob(r*.45,3,.14,i+1).map(([x,y])=>[x-r*.2,y+r*.2]),mix(INK,PAPER,.14))})}));
// A drawing pin: its head is what throws you
job(()=>{out.pin=done(SIZE,SIZE,g=>{g.translate(AX,AY);seg(g,0,0,0,-.5*KS,6,'#8b979a');drum(g,kit,.45,.5,.62,.5,RED,mix(RED,DARK,.12));drum(g,kit,.62,.26,1.25,.32,RED);drum(g,kit,1.25,.54,1.42,.54,RED,mix(RED,PAPER,.2))})});
out.mover=(g,S)=>{const q=S.spool,u=Math.cos(q.h),v=Math.sin(q.h),P=(a,b,z)=>S.view(q.x+a*u+b*v,q.y-a*v+b*u,z),face=(a0,a1,c,t)=>{const b=[[a0,-.95],[a1,-.95],[a1,.95],[a0,.95]];poly(g,hull([0,1.15].flatMap(z=>b.map(([a,d])=>P(a,d,z)))),c,DARK,3);poly(g,b.map(([a,d])=>P(a,d,1.15)),t,DARK,3)};face(-1.4,1.4,'#c9807a','#e0a49c');face(-.35,1.42,'#28527e','#3a6c9e');const m=[P(.1,-.3,1.16),P(1,-.3,1.16),P(1,.3,1.16),P(.1,.3,1.16)];poly(g,m,PAPER)};
return out}

// ── Breakfast: chocolate biscuits on milk
function breakfast(kit){
const{style,thread,done,job,road,half,total:L,plan,map,ring,KS,AX,AY,SIZE}=kit,MILK='#eceee6',SHADE='#c5cbc0',CHOC='#6a4836',way=Array.from({length:Math.ceil(L/3)},(_,i)=>road(i*3,0)),near=(x,y)=>way.reduce((d,p)=>Math.min(d,Math.hypot(p.x-x,p.y-y)),1e9);
// Flat ripples round everything that swims
{const a=style(0,'#d9ddd4',.16,'round'),b=style(0,'#ffffff',.2,'round');for(let i=0;i<620;i++){const x=-116+rnd()*232,y=-80+rnd()*148,r=.8+rnd()*2.4,t0=rnd()*6;for(let k=0;k<4;k++){const f=t0+k*.24;thread(i%3?a:b,x+r*Math.cos(f),y+r*.6*Math.sin(f),x+r*Math.cos(f+.24),y+r*.6*Math.sin(f+.24))}}}
{const s=style(3,mix(CHOC,'#e8cfa4',.13),4.72),gap=style(4,'#3f2a20',.3),lip=style(4,mix(CHOC,'#e8cfa4',.24),.13),seam=style(4,'#3f2a20',.6,'round'),hole=style(4,'#4b3226',.46,'round'),edge=[CHOC,mix(CHOC,'#e8cfa4',.13)].map(c=>style(3,c,1.05,'round')),n=Math.round(L/4.8/2)*2,l=L/n;
 for(let i=0;i<n;i++){const s0=i*l,m=s0+l/2,A=road(m,-half(m)),B=road(m,half(m));if(i%2)thread(s,A.x,A.y,B.x,B.y);for(const[st,d]of[[gap,0],[lip,.22]]){const a=road(s0+d,-half(s0)-.4),b=road(s0+d,half(s0)+.4);thread(st,a.x,a.y,b.x,b.y)}
  for(const o of[-1,1])for(let j=0;j<5;j++){const q=s0+(j+.5)*l/5,p=road(q,o*(half(q)-.02));thread(edge[i%2],p.x,p.y,p.x+.001,p.y)}

  // Up against the wafers no milk shows through
  for(const o of[-1,1])for(let j=0;j<5;j++){const a=s0+j*l/5,b=a+l/5;if(map.open(a)||map.open(b))continue;const p=road(a,o*(half(a)+.36)),q=road(b,o*(half(b)+.36));thread(seam,p.x,p.y,q.x,q.y)}
  for(const u of[-.62,-.21,.21,.62])for(const d of[-.24,.24]){const p=road(m+d*l,u*half(m));thread(hole,p.x,p.y,p.x+.001,p.y)}}}
arrows(kit,'#f0e6d2',.34);chequers(kit,'#f0e6d2','#3f2a20');
// Butter where it gets narrow
{const b=style(4,'#edcf6a',1.15),t=style(5,'#f6e29a',.5),d=style(4,'#b8973d',.14);for(const o of[-1,1])for(let s=plan.zip[0];s<plan.zip[1];s+=.8){const k=u=>{const a=road(s,o*(half(s)+u)),c=road(s+.86,o*(half(s+.86)+u));return[a.x,a.y,c.x,c.y]};thread(b,...k(.45));thread(t,...k(.3));thread(d,...k(1.03))}}
// No wafers here: the edge is bitten, crumbs float beside it, and a rust and dark dash says that one can fall in
{const dark=style(5,DARK,.56),rust=style(6,'#c5432e',.4),crumb=[style(7,'#b98a58',1.7,'round'),style(7,'#b98a58',1.2,'round')],gap=[MILK,SHADE].map(c=>[style(8,c,1.7,'round'),style(8,c,1.2,'round')]),bit=[style(8,CHOC,.4,'round'),style(8,'#b98a58',.24,'round')],dot=(st,p)=>thread(st,p.x,p.y,p.x+.001,p.y);
 for(const[a,b]of plan.falls)for(const o of[-1,1]){const k=(s,u)=>road(s,o*(half(s)+u));for(let s=a;s<b;s+=.5){const A=k(s,-.95),B=k(s+.52,-.95);thread(dark,A.x,A.y,B.x,B.y)}for(let s=a+.4;s<b-1;s+=2.4){const A=k(s,-.95),B=k(s+.6,-.95),C=k(s+1.2,-.95);thread(rust,A.x,A.y,B.x,B.y);thread(rust,B.x,B.y,C.x,C.y)}
  // Where the shadow of the road lies, a bite shows shadow
  for(let s=a+1.2;s<b-1;s+=3+rnd()*2.6){const i=rnd()<.6?0:1,h=road(s,0).h,q=o*(Math.cos(h)*.4+Math.sin(h)*.62),c=gap[q>0?1:0][i];if(q>-.1&&q<.35)continue;for(const d of i?[0]:[-.5,.55]){dot(crumb[i],k(s+d,.32+i*.14));dot(c,k(s+d,.58+i*.14))}if(rnd()<.4)dot(bit[rnd()*2|0],k(s+rnd()*2,1.6+rnd()*1.8))}}}
// Wafer rolls keep you out of the milk everywhere else
{const dark=style(5,'#7d5a2c',.98,'round'),body=style(6,'#dcae66',.76,'round'),turn=style(7,'#8a5a34',.17,'round');rail({...kit,open:map.open},7.5,(at,l,i,gone)=>{for(let s=.3;s<l-.5;s+=1){const e=Math.min(l-.3,s+1.04);if(gone(s,e))continue;const a=at(s),b=at(e);thread(dark,a.x,a.y,b.x,b.y);thread(body,a.x,a.y,b.x,b.y);const c=at(s+.2,-.3),d=at(s+.6,.3);thread(turn,c.x,c.y,d.x,d.y)}})}
// ── What swims in it
const hoop=(g,x,y,r,c)=>{g.lineCap='round';for(const[k,w]of[[mix(c,DARK,.45),r*.95],[c,r*.7]]){g.strokeStyle=k;g.lineWidth=w;g.beginPath();g.arc(x,y,r,0,tau);g.stroke()}},berry=g=>{poly(g,[[0,-3.6],[2.2,-1.6],[2.9,.8],[2.2,2.4],[0,2.7],[-2.2,2.4],[-2.9,.8],[-2.2,-1.6]].flatMap((p,i,q)=>{const n=q[(i+1)%8];return[p,[(p[0]+n[0])*.525,(p[1]+n[1])*.525]]}),'#c23b3a','#7d2422',.18);for(const[x,y]of[[-1.5,1],[0,.9],[1.5,1],[-.9,-.5],[.8,-.5],[0,-1.9]])poly(g,ell(.13,.24,x,y,10),'#f0d79a');poly(g,Array.from({length:10},(_,i)=>{const t=i/10*tau+.3,r=i%2?.7:2.1;return[r*Math.cos(t),2.6+r*.6*Math.sin(t)]}),'#5f8a4a','#3d5c33',.14)};
for(let i=0,n=0;i<1500&&n<110;i++){const x=-100+rnd()*200,y=-72+rnd()*132;if(near(x,y)<9.2||[[-30,66,14],[34,60,12],[90,-14,16],[-28,-28,14],[-20,26,13],[48,20,8],[32,-34,6],[-62,28,6],[-66,-4,7]].some(([a,b,r])=>Math.hypot(a-x,b-y)<r))continue;n++;const c=['#dca24a','#c98a3c','#e0b469'][n%3];put(kit,x,y,1.7,0,g=>hoop(g,0,0,.85,c),SHADE)}
// Letter cereal has only one thing to say
put(kit,-20,26,11.5,.08,g=>{for(const[c,w]of[['#8a5a2e',1.5],['#dca24a',1.05]]){let x=-9.6;for(const ch of'HELP'){for(const s of LETTERS[ch]){g.strokeStyle=c;g.lineWidth=w;g.lineCap=g.lineJoin='round';g.beginPath();for(let i=0;i<s.length;i+=2)g[i?'lineTo':'moveTo'](x+s[i]*4.4,2.6+(ch.charCodeAt(0)%3-1)*.5-s[i+1]*5.2);g.stroke()}x+=5.2}}},SHADE);
put(kit,-28,-28,14,.9,g=>{g.lineCap='round';for(const[c,w]of[['#7c878a',1.7],['#c3cccd',1.35]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.moveTo(0,1);g.lineTo(0,-12);g.stroke()}poly(g,ell(3.4,4.8,0,5.6),'#c3cccd','#7c878a',.18);poly(g,ell(2.6,3.9,0,5.5),'#a9b4b6');poly(g,ell(2.3,3,0,5),MILK);hoop(g,.3,5.4,.8,'#dca24a')},SHADE);
for(const[x,y,h]of[[32,-34,.6],[-62,28,2.6]])put(kit,x,y,4.6,h,berry,SHADE);
for(const[x,y]of[[45.5,21.5],[51,18.6],[-66,-4]])put(kit,x,y,3.4,x,g=>{poly(g,ell(2.6,2.6),'#efdf9c','#c9a94e',.3);for(let i=0;i<3;i++){const a=i*tau/3;poly(g,ell(.2,.42,.8*Math.cos(a),.8*Math.sin(a),12),'#a98a45')}},SHADE);
// The rest of the table's breakfast: a mug beside the start, somebody's toast, and the corner of a napkin
put(kit,-30,66,12.5,2.5,g=>{g.lineCap='round';for(const[c,w]of[[DARK,2.5],['#3a6c9e',2]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();g.arc(8.6,0,2.6,-1.75,1.75);g.stroke()}poly(g,ell(8.4,8.4),'#3a6c9e',DARK,.25);poly(g,ell(7.3,7.3),'#f6f3ea','#28527e',.16);poly(g,ell(6.6,6.6),'#7a5138','#4b2f22',.3);g.strokeStyle='#96694a';g.lineWidth=.5;for(const[r,a,b]of[[4.7,.4,2.3],[4.7,3.3,4.4],[2.6,1.2,3.4]]){g.beginPath();g.arc(0,0,r,a,b);g.stroke()}},SHADE);
put(kit,34,60,10.5,.35,g=>{const f=q=>[[-6,-7],[6,-7],[6,2.2],[7.4,4],[6.6,6.6],[3.6,7.6],[0,7],[-3.6,7.6],[-6.6,6.6],[-7.4,4],[-6,2.2]].map(([x,y])=>[x*q,y*q]);poly(g,f(1),'#9a6233',null);poly(g,f(1),null,'#9a6233',1);poly(g,f(.88),'#e3bd7c',null);poly(g,f(.88),null,'#e3bd7c',.8);poly(g,blob(4.1,3,.12,1).map(([x,y])=>[x-.4,y*1.1]),'#a52f4c','#7d2422',.24);poly(g,ell(.9,.34,-1.6,1.8,14),'#d98a97');g.globalCompositeOperation='destination-out';for(const[x,y,r]of[[7.2,-5.6,2.3],[7.5,-2.2,1.9]])poly(g,ell(r,r,x,y,24),MILK)},SHADE);
put(kit,90,-14,16,.5,g=>{const S=10.6,w='#f6f3ea',b='#4f7f7a';poly(g,rect(-S,-S,2*S,2*S),w,'#a9b4ac',.2);g.fillStyle=mix(b,w,.45);for(const v of[-8.4,-6.2,5.2,7.4]){g.fillRect(v,-S,1.1,2*S);g.fillRect(-S,v,2*S,1.1)}g.fillStyle=b;for(const u of[-8.4,-6.2,5.2,7.4])for(const v of[-8.4,-6.2,5.2,7.4])g.fillRect(u,v,1.1,1.1);g.strokeStyle='#d5d6cb';g.lineWidth=.22;g.beginPath();g.moveTo(-S,0);g.lineTo(S,0);g.moveTo(0,-S);g.lineTo(0,S);g.stroke()},SHADE);
const shade=(()=>{const p=new Path2D(),r=ring(.75);p.addPath(r,new DOMMatrix([1,0,0,1,.4,-.62]));return p})();
const out={patches:[box(MILK),[SHADE,shade,'evenodd']],edge:'#3f2a20',road:CHOC,slicks:[],flats:[],tall:false,round:true};
plan.slicks.forEach(([,,r],i)=>job(()=>{out.slicks[i]=done(240,240,g=>{const c='#a52f4c';g.translate(120,120);g.scale(KS,-KS);poly(g,blob(r*.95,4,.07,i),mix(c,DARK,.35));poly(g,blob(r*.86,4,.07,i),c);reseed(9+i);for(let k=0;k<9;k++){const a=rnd()*tau,d=rnd()*r*.65;poly(g,ell(.07,.11,d*Math.cos(a),d*Math.sin(a),8),'#6b1a30')}poly(g,ell(r*.2,r*.1,-r*.35,r*.4,14),'#e59aa4')})}));
// A boiled egg in its cup
job(()=>{out.pin=done(SIZE,SIZE,g=>{g.translate(AX,AY);drum(g,kit,0,.4,.14,.34,'#f6f3ea');drum(g,kit,.14,.2,.7,.58,'#f6f3ea','#d8dad2');drum(g,kit,.42,.42,.55,.5,'#3a6c9e');const e=Array.from({length:36},(_,i)=>{const t=i/36*tau,y=Math.sin(t);return[.5*KS*Math.cos(t)*(1+.1*y),-1.02*KS*(kit.RISE)+.62*KS*y]});poly(g,e,'#ecc79c',DARK,3);poly(g,ell(.09*KS,.15*KS,-.18*KS,-1.0*KS,14),'#f8e6cc')})});
// Half an orange, on its edge: it rolls across the road, and its cut side looks along it
out.mover=(g,S,x,y,z)=>{const q=S.spool,R=1.25,h=q.h-S.cam.h,u=Math.cos(h),v=Math.sin(h),way=u<0?1:-1,turn=q.o/R,P=(a,b,c)=>[x+(a*u+b*v)*KS*z,y-((b*u-a*v)*kit.TILT+(c+R)*kit.RISE)*KS*z],disc=(r,b,n=36)=>Array.from({length:n},(_,i)=>P(r*Math.cos(i/n*tau),b*way,r*Math.sin(i/n*tau)));
 poly(g,hull([0,.35,.7,.95].flatMap(t=>disc(R*Math.sqrt(1-t*t),.35-t*R*.9,24))),'#c9701f',DARK,3*z);poly(g,disc(R,.35),'#e8892b');poly(g,disc(R*.9,.36),'#f8e7c2');
 for(let i=0;i<8;i++){const m=turn+(i+.5)/8*tau;poly(g,[[.16,0],[.8,-.3],[.86,-.15],[.88,0],[.86,.15],[.8,.3]].map(([r,d])=>P(R*r*Math.cos(m+d),.37*way,R*r*Math.sin(m+d))),'#f0a03c')}};
return out}

export const WORLDS={wool:sewing,desk:homework,milk:breakfast};
