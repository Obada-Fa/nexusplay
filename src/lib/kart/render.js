/* eslint-disable @typescript-eslint/no-unused-expressions */
// The race, moving. Everything is sewn once and then reused, the ground in squares: drawing its thread anew for every
// picture took 21 ms on a fast graphics card, and sewing the karts 62 ms.
import { KART, KARTS, KEYBOARD, VIEW } from "./engine.ts";
import { course, MAP_NAMES, MAPS } from "./track.ts";
import { mapCard } from "./cards.js";
import { WORLDS } from "./worlds.js";
import { circle, fill, K, look, mix, place, plain, reseed, rnd, rr, seg, sew, sewable, st, stem, stitch, width, wool, write } from "./sew.js";
import { WOOL } from "./colours.ts";
import { ITEMS } from "./items.ts";
import { box, cosy, drawKart, drawWare, moth as mothParts, plate, trap, yarn } from "./wares.js";

const W=1920,H=1080,TILT=VIEW.tilt,RISE=VIEW.rise;
/** Everything that is sewn before the race. Call `work` until it says 1, then `paint` every frame. */
export function makeArt(calm=false){
reseed(7);
const FELT='#34444a',DARK='#212a2d',LINEN='#d8c9a4',SEAM='#f1e6cb',ALARM='#c5432e',CLOTH='#efe4c8';
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;return c};
/** Drawn here and now. A plain canvas is only really drawn when it is first seen, and that is a jolt in the middle of a race. */
const done=(w,h,f,o)=>{if(typeof OffscreenCanvas==='undefined'){const c=canvas(w,h);f(c.getContext('2d',o));return c}const c=new OffscreenCanvas(w,h);f(c.getContext('2d',o));return latest=c.transferToImageBitmap()};
/** Waits until the graphics card has drawn it too; otherwise its queue runs on into the race. */
let latest=null;const probe=canvas(1,1).getContext('2d',{willReadFrequently:true}),settle=()=>{if(latest){probe.drawImage(latest,0,0,1,1);probe.getImageData(0,0,1,1);latest=null}};
// ── The world as thread, in squares
const SQ=16,squares=new Map(),styles=[];let map=course('wool'),world=null,laid=null;const road=(s,o)=>map.road(s,o);
const style=(layer,c,w,cap='butt')=>{styles.push({layer,c,w,cap});return styles.length-1};
const thread=(st,x,y,X,Y)=>{const i=Math.floor((x+X)/2/SQ),j=Math.floor((y+Y)/2/SQ),k=i+','+j;let q=squares.get(k);if(!q)squares.set(k,q={x:(i+.5)*SQ,y:(j+.5)*SQ,p:[]});const p=q.p[st]||(q.p[st]=new Path2D());p.moveTo(x,y);p.lineTo(X,Y)};
const loop=(o,grow)=>{const p=new Path2D();for(let s=0;s<map.total;s+=.5){const q=road(s,o*(map.half(s)+grow));s?p.lineTo(q.x,q.y):p.moveTo(q.x,q.y)}p.closePath();return p};
const ring=grow=>{const p=new Path2D();p.addPath(loop(1,grow));p.addPath(loop(-1,grow));return p};let under=null,felt=null,order=[];
// Each square as a picture. FINE: pixels per unit, that of the far camera, for this is most of the memory; EDGE: they overlap, so no seam shows.
const FINE=(globalThis.navigator?.deviceMemory??8)<=4?32:40,EDGE=2,ground=new Map(),stroke=(g,near)=>{for(const[col,p,rule]of world.patches){g.fillStyle=col;g.fill(p,rule??'nonzero')}
 let layer=0;for(const i of order){const s=styles[i];if(s.layer>=3&&layer<3){g.fillStyle=world.edge;g.fill(under,'evenodd');g.fillStyle=world.road;g.fill(felt,'evenodd')}layer=s.layer;g.strokeStyle=s.c;g.lineWidth=s.w;g.lineCap=s.cap;for(const q of near)if(q.p[i])g.stroke(q.p[i])}};
const lying=[];
const tile=(i,j)=>{const key=i+','+j;let c=ground.get(key);if(c)return c;const n=SQ*FINE+2*EDGE,near=[];
 // A thread belongs to the square of its middle, so the neighbours reach in
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const q=squares.get((i+a)+','+(j+b));if(q)near.push(q)}
 c=done(n,n,g=>{g.setTransform(FINE,0,0,-FINE,EDGE-i*SQ*FINE,n-EDGE+j*SQ*FINE);stroke(g,near);lay(g,i,j)},{alpha:false});ground.set(key,c);return c};
/** The things that lie in this square, with a flat shadow. */
const lay=(g,i,j)=>{for(const{pic,x,y,h,r,shade=DARK,k=1/KS}of lying){if(Math.abs(x-(i+.5)*SQ)>SQ/2+r+1||Math.abs(y-(j+.5)*SQ)>SQ/2+r+1)continue;g.save();g.translate(x,y);g.rotate(-h);g.scale(k,-k);if(shade){g.shadowColor=shade;g.shadowOffsetX=FINE*.19;g.shadowOffsetY=FINE*.25}g.drawImage(pic,-pic.width/2,-pic.height/2);g.restore()}
 world.lay?.(g,i,j,SQ)};
/** The squares in the picture of camera c, and `more` units around it. */
const inView=(c,more=0)=>{const u=Math.cos(c.h),v=Math.sin(c.h),r=SQ/2*(Math.abs(u)+Math.abs(v))+more,side=W/2/c.k+r,ahead=VIEW.midY/c.k/TILT+r,back=(VIEW.floor-VIEW.midY)/c.k/TILT+r,far=Math.hypot(side,back),out=[];
 for(let i=Math.floor((c.x-far)/SQ);i<=(c.x+far)/SQ;i++)for(let j=Math.floor((c.y-far)/SQ);j<=(c.y+far)/SQ;j++){const a=(i+.5)*SQ-c.x,b=(j+.5)*SQ-c.y,f=a*v+b*u;if(Math.abs(a*u-b*v)<side&&f<ahead&&f>-back)out.push([i,j])}return out};
// ── Things sewn once
const jobs=[],KS=VIEW.near,TURNS=24,SIZE=290,AX=145,AY=155;
const upright=()=>{look(P=>[AX+P[0]*KS,AY-(P[1]*TILT+P[2]*RISE)*KS,KS],P=>P[1]*RISE-P[2]*TILT)};
const above=c=>{look(P=>[c+P[0]*KS,c-P[1]*KS,KS],P=>-P[2])};
/** Another map: the old ground is let go, for it is the biggest thing in memory, and the new one is put on the list. */
const lay2=id=>{if(laid===id)return;laid=id;for(const c of[...ground.values(),...own])c.close?.();
 own.length=0;ground.clear();lying.length=0;squares.clear();styles.length=0;tasks.length=0;world=null;all=0;map=course(id);const job=f=>tasks.push(f),keep=(...a)=>{const c=done(...a);own.push(c);return c};
 job(()=>{under=ring(.2);felt=ring(0)});
 job(()=>{reseed(7);world=WORLDS[id]({style,thread,done:keep,job,lying,upright,above,ring,road:map.road,half:map.half,total:map.total,plan:map.plan,map,KS,FINE,AX,AY,SIZE,TILT,RISE});
  // After everything the world itself wants: only then is it known what lies in each square
  job(()=>{order=styles.map((s,i)=>i).sort((a,b)=>styles[a].layer-styles[b].layer);
   const need=new Map();for(let s=0;s<map.total;s+=2){const p=road(s,0);for(const q of inView({x:p.x,y:p.y,h:p.h,k:VIEW.far},2))need.set(q.join(),q)}for(const q of need.values())job(()=>{tile(...q)});all=tasks.length+1})})},tasks=[],own=[];let all=0;
// Every kart in its own colour, and later the pairs that people choose
const kartPics=new Map(),bigPics=new Map(),pair=s=>s.kart+':'+s.paint,turned=(id,paint,t)=>()=>{upright();const k=id+':'+paint;if(!kartPics.has(k))kartPics.set(k,[]);kartPics.get(k)[t]=done(SIZE,SIZE,x=>sew(x,place(K[id]({...st,paint}),{x:0,y:0,h:t/TURNS*2*Math.PI,size:.95})))};
const asked=new Set(KARTS.map(id=>id+':'+id)),kartPic=(s,t)=>kartPics.get(pair(s))?.[t]??kartPics.get(s.kart+':'+s.kart)[t];
/** What trails behind a kart belongs in its picture too, so these two are a little smaller. */
const big=(id,paint)=>{const k=id+':'+paint;if(!bigPics.has(k))bigPics.set(k,done(360,300,x=>id==='toilet'||id==='shoe'?drawKart(x,id,paint,180,120,74):drawKart(x,id,paint,180,140,82)));return bigPics.get(k)};
let boxPic;const traps={},balls={},plates=[],cosies=[],moths=[],icons={};
// The two choices come first, for they are the first thing anybody sees. A part is sewn by its job, or when it cannot wait.
const parts={},makers={},part=n=>parts[n]??=makers[n](),plan=(n,w,h,f)=>{makers[n]=()=>done(w,h,g=>{reseed(5);f(g)});jobs.push(()=>{part(n)})},lies=(n,x,y)=>{if(parts[n])ctx.drawImage(parts[n],x,y)};
for(const id of MAPS)plan(id,580,454,g=>{g.fillStyle=DARK;g.beginPath();g.roundRect(9,12,570,440,26);g.fill();g.beginPath();g.roundRect(0,0,570,440,26);g.clip();mapCard(g,id,570,440)});
for(const[n,t]of[['again','PLAY AGAIN ON PHONE'],['enter','ENTER TO PLAY AGAIN']])plan(n,860,70,g=>write(g,t,(860-width(t,48))/2,10,48,wool.rust,7));plan('sewing',520,110,g=>write(g,'SEWING',10,16,72,wool.dark,10));plan('pick a map',860,110,g=>write(g,'PICK A MAP',10,16,72,wool.dark,10));for(const id of MAPS)plan('name '+id,600,80,g=>write(g,plain(MAP_NAMES[id]),10,10,54,wool.dark,8));
plan('patch',440,314,g=>{g.fillStyle=DARK;g.beginPath();g.roundRect(9,12,430,300,26);g.fill();stitch(g,rr(430,300,26).map(([a,b])=>[215+a,150+b]),FELT,1.57,5,26)});plan('pick a kart',860,110,g=>write(g,'PICK YOUR KART',10,16,72,wool.dark,10));
for(const id of KARTS){jobs.push(()=>{big(id,id)});for(let t=0;t<TURNS;t++)jobs.push(turned(id,id,t))}
const thing=(parts,h=0,size=1)=>{upright();return done(SIZE,SIZE,x=>sew(x,place(parts,{x:0,y:0,h,size})))};
jobs.push(()=>{boxPic=thing(box(),.12)},()=>{moths[0]=thing(mothParts(true));moths[1]=thing(mothParts(false))});
for(const id of KARTS)jobs.push(()=>{balls[id]=thing(yarn(WOOL[id]))});for(const id of[...KARTS,''])jobs.push(()=>{above(60);traps[id]=done(120,120,x=>sew(x,trap(WOOL[id])))});
for(let t=0;t<TURNS;t++)jobs.push(()=>{plates[t]=thing(plate(),t/TURNS*2*Math.PI)},()=>{cosies[t]=thing(cosy(),t/TURNS*2*Math.PI)});
for(const i of [...ITEMS,'box'])jobs.push(()=>{icons[i]=done(168,168,x=>drawWare(x,i,84,84,i==='iron'?40:i==='moth'?62:i==='yarn'?104:78))});
// ── The hem: everybody's name, the rounds they won and what they hold
const hem=canvas(W,H-VIEW.floor+10);let hemKey='',cells=[];
/** Who stands where in the hem: people first, then the computers. Up to four have room for a patch with what they hold, so a computer gives way when somebody joins in the middle of a race; after a match the card with the QR code stands on the right. */
const rowOf=S=>{const known=[...S.shown].sort((a,b)=>Number(a.cpu)-Number(b.cpu)),seats=known.slice(0,Math.max(4,known.filter(s=>!s.cpu).length)),n=Math.max(4,seats.length),over=S.phase==='over'&&(S.people.length<KART.most||S.people.some(p=>p.away)),wide=n===4,cell=(W-80-(over?290:0))/n,all=Math.min(wide?416:330,cell-44);return{seats,wide,over,cell,all,room:wide&&!over?all-112:all,x:i=>62+i*cell}};
const names=(g,name,x,y,room,c)=>{let t=plain(name);if(!sewable(t)){g.fillStyle=c;g.textBaseline='top';for(let size=56;;size-=4){g.font=`800 ${size}px system-ui, sans-serif`;if(size<=48||g.measureText(name).width<=room)break}let cut=[...name];while(cut.length>1&&g.measureText(cut.join('')).width>room)cut.pop();g.fillText(cut.join(''),x,y-4);return}
 // Never lower than can be read from the sofa: a little narrower, and then cut off
 const h=48,slim=.75;while(t.length>1&&width(t,h)*slim>room)t=t.slice(0,-1).trimEnd();g.save();g.translate(x,y);g.scale(Math.min(1,room/width(t,h)),1);write(g,t,0,0,h,c,7);g.restore()};
/** Sewn anew only where something changed: all eight names take a laptop longer than one picture may. Whoever is out keeps a short end of their ribbon. */
const drawHem=(S,row)=>{const{seats,wide,over,cell,all,room,x}=row,g=hem.getContext('2d'),key=seats.length+','+over;
 if(key!==hemKey){hemKey=key;cells=[];reseed(99);g.fillStyle=LINEN;g.fillRect(0,5,W,H);stem(g,[[-20,6],[W+20,6]],wool.dark,9,15)}
 seats.forEach((s,i)=>{const there=S.champion?S.champion===s:S.racers.some(r=>r.seat===s&&!r.out),own=[s.id,s.name,s.kart,s.paint,s.wins,there].join();if(cells[i]===own)return;cells[i]=own;reseed(99+i*7);
  const X=x(i),step=wide?50:36,q=wide?15:14,top=78,tall=wide?36:34,e=X+(there?all:Math.min(room,step*KART.wins+12));g.fillStyle=LINEN;g.fillRect(X-14,13,cell,H);names(g,s.cpu?s.kart:s.name,X,18,room,there&&!s.cpu?wool.dark:mix(LINEN,wool.dark,.8));
  g.fillStyle=DARK;g.fillRect(X-7,top-3,e-X+10,tall+6);stitch(g,[[X-4,top],[e,top],[e,top+tall],[X-4,top+tall]],WOOL[s.paint],0,4,20);
  // A won round is a button that is sewn on
  for(let j=0;j<KART.wins;j++){const cx=X+4+step/2+j*step,cy=top+tall/2;fill(g,circle(cx,cy,q+3),DARK);fill(g,circle(cx,cy,q),CLOTH);if(j>=s.wins)continue;g.lineCap='round';for(const a of[-q*.5,q*.5])seg(g,cx+a,cy-q*.5,cx-a,cy+q*.5,wide?8:7,wool.dark)}})};
/** What everybody holds. A box flies from the road to its place in the hem, and there it opens. */
const took=new Map(),holding=(S,row)=>{if(S.phase!=='go')return;row.seats.forEach((s,i)=>{const k=S.racers.find(r=>r.seat===s&&!r.out);if(!k?.item)return;
  const size=row.wide?96:52,X=row.x(i)+row.all-size/2+3,Y=VIEW.floor+(row.wide?61:86),box=took.get(s.id),shut=k.open>0,q=!calm&&shut&&box?(S.t-box.t)/.4:1;
  if(q<1){const u=q*q*(3-2*q),[x,y]=S.view(box.x,box.y,.5),n=84+(size-84)*u,low=y+64;ctx.drawImage(icons.box,x+(X-x)*u-n/2,low+(Y-low)*u-n/2,n,n);return}
  ctx.fillStyle=DARK;ctx.beginPath();ctx.roundRect(X-size/2,Y-size/2,size,size,size*.17);ctx.fill();ctx.fillStyle=CLOTH;ctx.beginPath();ctx.roundRect(X-size/2+4,Y-size/2+4,size-8,size-8,size*.13);ctx.fill();
  const n=size*(row.wide?.92:1);ctx.save();ctx.translate(X,Y);if(shut&&!calm)ctx.rotate(Math.sin(S.t*38)*.1);ctx.drawImage(icons[shut?'box':k.item],-n/2,-n/2,n,n);ctx.restore()})};
const labels=new Map(),label=t=>{if(!labels.has(t)){reseed(31);labels.set(t,done(250,112,x=>{x.fillStyle='#efe4c8';x.fillRect(0,0,250,112);x.lineCap='round';for(const[a,b]of[[8,30],[220,242]])for(const v of[10,102])seg(x,a,v,b,v,6,wool.teal);write(x,t,(250-width(t,48))/2,32,48,wool.dark,7)}))}return labels.get(t)};
/** A strip of cloth with a word on it, and maybe a small line below. Dark on red or purple wool cannot be read from the sofa, so the player's colour goes around the cloth. */
const signs=new Map(),sign=(t,paint,h=84,sub='',most=1400,foot=0)=>{const k=[t,paint,h,sub,most,foot].join();if(!signs.has(k)){if(signs.size>40)signs.clear();const known=sewable(plain(t)),pen=canvas(1,1).getContext('2d'),font=`800 ${h}px system-ui, sans-serif`;pen.font=font;
 const own=known?width(plain(t),h):pen.measureText(t).width,w=Math.min(most,Math.max(170,own+130,sub?width(sub,48)+110:0,foot?840:0))|0,tall=h+76+(sub?74:0)+foot;reseed(17);signs.set(k,done(w,tall,x=>{const ink=wool.dark,room=w-90;x.fillStyle=CLOTH;x.fillRect(0,0,w,tall);
 if(paint){x.fillStyle=DARK;x.fillRect(0,0,w,22);x.fillRect(0,tall-22,w,22);for(const y of[0,tall-19])stitch(x,[[0,y],[w,y],[w,y+19],[0,y+19]],WOOL[paint],0,4,22)}else for(const y of[10,tall-10])stem(x,[[14,y],[w-14,y]],mix(CLOTH,wool.dark,.55),5,11);
 if(known){x.save();x.translate((w-Math.min(own,room))/2,38);x.scale(Math.min(1,room/own),1);write(x,plain(t),0,0,h,ink,h*.13);x.restore()}else{x.fillStyle=ink;x.textAlign='center';x.textBaseline='middle';x.font=font;x.fillText(t,w/2,h/2+40,room)}
 if(sub)write(x,sub,(w-width(sub,48))/2,h+64,48,mix(CLOTH,ink,.85),7)}))}return signs.get(k)};
const show=(pic,x,y,k=1)=>ctx.drawImage(pic,x-pic.width*k/2,y-pic.height*k/2,pic.width*k,pic.height*k);
const HOLE=mix(LINEN,wool.dark,.2),blank=()=>{screen();ctx.fillStyle=LINEN;ctx.fillRect(0,0,W,H)},timer=left=>{ctx.lineCap='round';ctx.lineWidth=11;for(let i=0;i<14;i++){ctx.strokeStyle=i/14<left?wool.rust:HOLE;ctx.beginPath();ctx.moveTo(1140+i*24,100);ctx.lineTo(1150+i*24,100);ctx.stroke()}};
/** A name on its own. `spare`: how many may still be sewn in this picture; the others come in the next ones. */
let spare=0;const tags=new Map(),tag=(name,room,x,y)=>{const k=room+name;if(!tags.has(k)){if(spare--<=0)return;if(tags.size>40)tags.clear();reseed(23);tags.set(k,done(room+20,72,g=>names(g,name,6,10,room,wool.dark)))}ctx.drawImage(tags.get(k),x,y)};
/** Before the match: eight patches, and who took which kart. */
const jumps=new Map(),choice=S=>{blank();lies('pick a kart',64,46);ctx.drawImage(part(S.map.id),936,32,174,136);timer(1-S.clock/KART.pick);spare=2;
 KARTS.forEach((id,i)=>{const x=70+(i%4)*450,y=190+(i>>2)*430,p=S.people.find(q=>q.kart===id),paint=p?.paint??id,key=(p?.id??'')+id,known=bigPics.has(id+':'+paint)||spare-->0;ctx.drawImage(part('patch'),x,y);if(p&&!jumps.has(key))jumps.set(key,S.clock);const q=Math.min(1,(S.clock-(jumps.get(key)??-9))/.35),hop=p&&!calm&&q>0&&q<1?Math.sin(q*Math.PI)*26:0;if(!p||!known)ctx.globalAlpha=.42;if(known||bigPics.has(id+':'+id))show(big(id,known?paint:id),x+215,y+150-hop,1);ctx.globalAlpha=1;
  if(p){ctx.setLineDash([20,14]);ctx.strokeStyle=WOOL[paint];ctx.lineWidth=9;ctx.lineCap='round';ctx.beginPath();ctx.roundRect(x+13,y+13,404,274,18);ctx.stroke();ctx.setLineDash([]);tag(p.name,400,x+6,y+312);if(p.ready){fill(ctx,circle(x+376,y+54,37),WOOL[paint]);fill(ctx,circle(x+376,y+54,28),CLOTH);ctx.strokeStyle=wool.dark;ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(x+362,y+55);ctx.lineTo(x+373,y+67);ctx.lineTo(x+391,y+42);ctx.stroke()}}});
 for(const k of jumps.keys())if(!S.people.some(p=>p.id+p.kart===k))jumps.delete(k)};
/** First of all: three maps, and who wants which. A stitched edge is around the one that is ahead, or around each of them. */
const vote=S=>{blank();lies('pick a map',64,46);timer(1-S.clock/KART.vote);spare=3;const votes=MAPS.map(id=>S.people.filter(p=>p.vote===id&&!p.away)),most=Math.max(1,...votes.map(v=>v.length));
 MAPS.forEach((id,i)=>{const x=70+i*605,y=190,who=votes[i],two=who.length>4;ctx.drawImage(part(id),x,y);lies('name '+id,x-6,y+468);if(who.length===most){ctx.setLineDash([20,14]);ctx.strokeStyle=wool.dark;ctx.lineWidth=9;ctx.lineCap='round';ctx.beginPath();ctx.roundRect(x+13,y+13,544,414,18);ctx.stroke();ctx.setLineDash([])}
  who.forEach((p,j)=>{const X=x+(two?(j%2)*290:0),Y=y+560+(two?j>>1:j)*70;fill(ctx,circle(X+20,Y+34,20),DARK);fill(ctx,circle(X+20,Y+34,16),WOOL[p.paint]);tag(p.name,two?222:480,X+48,Y)})})};
/** The match is won: the kart once more, large, with an edge that is sewn around it. */
const crown=S=>{const s=S.winner,pic=sign(s.cpu?s.kart:s.name,s.paint,76,'WINS THE MATCH',960,70),w=366,all=w+24+pic.width,x=Math.min(960-all/2,1480-all),y=22,t=calm?9:S.clock,n=Math.min(38,Math.floor(t*38));
 ctx.drawImage(pic,x+w+24,12);if(S.canAgain){const n=S.seat(KEYBOARD)?'enter':'again';lies(n,x+w+24+pic.width/2-430,212)}ctx.save();ctx.translate(x,y);ctx.scale(.85,.85);ctx.drawImage(part('patch'),0,0);ctx.drawImage(big(s.kart,s.paint),35,0-(t>1&&t<1.35?Math.sin((t-1)/.35*Math.PI)*26:0));
 if(n){const dash=[];for(let i=0;i<n;i++)dash.push(20,i===n-1?9999:15.6);ctx.setLineDash(dash);ctx.lineCap='round';ctx.lineWidth=10;ctx.strokeStyle=WOOL[s.paint];ctx.beginPath();ctx.roundRect(13,13,404,274,18);ctx.stroke()}ctx.restore();};
/** On the grid a thread leads from everybody's name to their kart; at GO it is pulled in. With two rows it would run through the karts. */
const tether=(S,row)=>{if(!row.wide||!(S.phase==='ready'||S.phase==='go'&&S.clock<.3&&!calm))return;const from=S.phase==='go'?S.clock/.3:0;ctx.lineCap='round';
 row.seats.forEach((s,i)=>{const k=S.racers.find(r=>r.seat===s);if(!k||s.cpu)return;const[x,y]=S.view(k.x,k.y),X=row.x(i)+70,Y=VIEW.floor+4,top=y+58;for(const[w,c]of[[15,DARK],[9,WOOL[s.paint]]]){ctx.lineWidth=w;ctx.strokeStyle=c;ctx.beginPath();for(let j=0;j<=24;j++){const u=from+(1-from)*j/24,e=u*u*(3-2*u),p=[x+(X-x)*e,top+(Y-top)*u];j?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke()}})};
const onGround=()=>{const c=aim,u=Math.cos(c.h),v=Math.sin(c.h),a=u*c.k,b=-v*TILT*c.k,d=-u*TILT*c.k,e=-v*c.k;ctx.setTransform(a*Q,b*Q,e*Q,d*Q,(VIEW.midX-c.x*a-c.y*e)*Q,(VIEW.midY-c.x*b-c.y*d)*Q)},screen=()=>ctx.setTransform(Q,0,0,Q,0,0);
const flatPic=(pic,x,y,h,k=1/KS)=>{ctx.save();ctx.translate(x,y);ctx.rotate(-h);ctx.scale(k,-k);ctx.drawImage(pic,-pic.width/2,-pic.height/2);ctx.restore()};
const paint=(S,{code,hint,count=0})=>{if(S.phase==='map'){vote(S);if(code)ctx.drawImage(label(code),1630,40);return}if(S.phase==='pick'){choice(S);if(code)ctx.drawImage(label(code),1630,40);return}const c=S.cam,row=rowOf(S);aim=c;onGround();const e=EDGE/FINE;for(const[i,j]of inView(c)){ctx.save();ctx.translate(i*SQ-e,(j+1)*SQ+e);ctx.scale(1/FINE,-1/FINE);ctx.drawImage(tile(i,j),0,0);ctx.restore()}
 for(const f of world.flats)flatPic(f.pic,f.x,f.y,f.h,f.k);
 S.buttons.forEach((b,i)=>{if(world.tall){ctx.fillStyle=DARK;ctx.beginPath();ctx.arc(b.x-Math.sin(c.h)*.18,b.y-Math.cos(c.h)*.18,b.r,0,7);ctx.fill()}flatPic(world.slicks[i],b.x,b.y,b.h)});
 for(const q of S.arms.traps)flatPic(traps[q.paint??''],q.x,q.y,q.h);
 // Two left: whoever falls behind this line has lost
 if(S.duel){const s=S.leader.s-S.lead,m=map.half(s)-.3;ctx.lineCap='butt';for(const[col,w,n]of[[DARK,.62,.62],[ALARM,.36,.5]]){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();for(let i=0;i<7;i++){const o=-m+(i+.5)*2*m/7,a=road(s,o-n),b=road(s,o+n);ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y)}ctx.stroke()}}
 // Lint, where somebody is sliding or off the road
 for(const p of puffs){ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(.6+p.t*1.2),0,7);ctx.globalAlpha=p.t>.7?(1-p.t)/.3:1;ctx.fill()}ctx.globalAlpha=1;
 // The yarn a ball has lost on its way
 for(const b of S.arms.balls){ctx.strokeStyle=WOOL[b.paint];ctx.lineWidth=.16;ctx.lineCap='round';ctx.beginPath();for(let i=0;i<9;i++){const p=road(b.s-b.way*i*.5,b.o+(calm?0:Math.sin(i*1.3+b.s)*.12*i/4));i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)}ctx.stroke()}
 // Slung ahead: it leaves a running stitch, which stays where it was sewn
 ctx.strokeStyle=SEAM;ctx.lineWidth=.15;ctx.lineCap='round';ctx.beginPath();for(const k of S.racers)if(!k.out&&k.boost>0&&!k.air){const u=Math.sin(k.h),v=Math.cos(k.h),far=2.6+Math.min(1,k.boost*2)*3;for(let d=1.5+map.lap(k.s)%1.2;d<far;d+=1.2)for(const o of[-.42,.42]){ctx.moveTo(k.x-u*d+v*o,k.y-v*d-u*o);ctx.lineTo(k.x-u*(d+.55)+v*o,k.y-v*(d+.55)-u*o)}}ctx.stroke();
 // Shadows: flat, on the cloth
 ctx.fillStyle=DARK;for(const k of S.racers)if(!k.out&&!k.fell){ctx.save();ctx.translate(k.x+Math.sin(c.h+1.9)*.2,k.y+Math.cos(c.h+1.9)*.2);ctx.rotate(-k.h);ctx.beginPath();const z=1/(1+k.z*.25);ctx.ellipse(0,0,.78*z,1.08*z,0,0,7);ctx.fill();ctx.restore()}
 for(const b of S.arms.boxes)if(!b.gone){ctx.beginPath();ctx.ellipse(b.x+Math.sin(c.h+1.9)*.25,b.y+Math.cos(c.h+1.9)*.25,.8,.8,0,0,7);ctx.fill()}for(const b of S.arms.balls){ctx.beginPath();ctx.arc(b.x+Math.sin(c.h+1.9)*.25,b.y+Math.cos(c.h+1.9)*.25,.6,0,7);ctx.fill()}
 // A ring of yarn around everybody who plays, in their colour, with a dark one outside so it shows on every road. Close to dropping out it blinks
 for(const k of S.racers)if(!k.out&&!k.fell&&!k.seat.cpu){const near=(S.danger?.(k)??0)>.35,hot=near&&(calm||S.t*2.5%1<.5),warn=k.seat.paint==='trolley'||k.seat.paint==='duck'?CLOTH:ALARM;for(const[col,w,q]of[[DARK,near?.6:.42,1.24],[hot?warn:WOOL[k.seat.paint],hot?.36:.22,1.18]]){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.arc(k.x,k.y,q,0,7);ctx.stroke()}}
 for(const p of S.pins){const X=Math.cos(c.h)*1.3+Math.sin(c.h)*-.45,Y=-Math.sin(c.h)*1.3+Math.cos(c.h)*-.45;ctx.fillStyle=ctx.strokeStyle=DARK;ctx.lineCap='round';ctx.beginPath();
  if(!world.tall){ctx.arc(p.x+X*.25,p.y+Y*.25,.56,0,7);ctx.fill();continue}
  ctx.lineWidth=.14;ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+X,p.y+Y);ctx.stroke();ctx.beginPath();ctx.arc(p.x+X*1.25,p.y+Y*1.25,.42,0,7);ctx.fill()}
 {const q=S.spool;ctx.save();ctx.translate(q.x+Math.sin(c.h+1.9)*.35,q.y+Math.cos(c.h+1.9)*.35);ctx.rotate(-q.h);if(world.round){ctx.beginPath();ctx.arc(0,0,1.15,0,7);ctx.fill()}else ctx.fillRect(-1,-1.35,2,2.7);ctx.restore()}
 // Fallen in: rings on the milk, and a moment later the kart is fished out
 for(const k of S.racers)if(!k.out&&k.fell>0){const t=1-k.fell/KART.fell;ctx.lineWidth=.16;for(let i=0;i<3;i++){const q=calm?.3+i*.3:t*1.5-i*.28;if(q<=0||q>1.2)continue;ctx.strokeStyle=i%2?'#ffffff':'#b4bcb1';ctx.beginPath();ctx.arc(k.x,k.y,.7+q*2,0,7);ctx.stroke()}}
 screen();tether(S,row);const z=c.k/KS,stand=[];
 const pic=(im,x,y,o={})=>{ctx.save();ctx.translate(x,y);ctx.scale(z,z);if(o.turn)ctx.rotate(o.turn);if(o.skew)ctx.transform(1,0,o.skew,1,0,0);if(o.sx)ctx.scale(o.sx,o.sy);ctx.drawImage(im,-AX,-AY);ctx.restore()};
 for(const p of S.pins){const[x,y]=S.view(p.x,p.y);if(x>-80&&x<2000&&y>-40&&y<1100)stand.push([y,()=>pic(world.pin,x,y,{turn:calm?0:Math.sin(p.shake*26)*p.shake*.3})])}
 {const q=S.spool,[x,y]=S.view(q.x,q.y);if(x>-150&&x<2070&&y>-90&&y<1150)stand.push([y,()=>{ctx.save();world.mover(ctx,S,x,y,z);ctx.restore()}])}
 for(const b of S.arms.boxes){if(b.gone)continue;const[x,y]=S.view(b.x,b.y);if(x>-60&&x<1980&&y>-60&&y<1080)stand.push([y,()=>pic(boxPic,x,y)])}
 for(const b of S.arms.balls){const[x,y]=S.view(b.x,b.y);stand.push([y,()=>{ctx.save();ctx.translate(x,y-22*z);ctx.rotate(calm?0:b.t*9*b.way);ctx.scale(z,z);ctx.drawImage(balls[b.paint],-AX,-AY+22);ctx.restore()}])}
 for(const k of S.racers){if(k.out)continue;const[x,y]=S.view(k.x,k.y,k.z),step=2*Math.PI/TURNS,dizzy=calm?0:k.tangle>0?k.tangle*7.2:k.skid>0?k.skid*8.4:0,a=((k.h-c.h+dizzy)%(2*Math.PI)+2*Math.PI)%(2*Math.PI),t=Math.round(a/step);let sx=1,sy=1,dy=0;if(k.fell>0){const q=Math.max(0,(k.fell-KART.fell+.25)/.25);if(!q)continue;sy=q}
  if(S.phase==='ready'){if(!calm)dy=Math.sin(S.t*61+KARTS.indexOf(k.seat.kart)*2)*1.1;const q=Math.max(0,(S.clock-S.wait+.4)/.4);sy=1-.13*q;sx=1+.06*q}else if(S.phase==='go'&&S.clock<.35){const q=S.clock/.35;sy=1+.09*Math.sin(q*Math.PI);sx=2-sy}
  if(k.land>0){const q=k.land/.28;sy=1-.24*q;sx=1+.14*q}const b=S.t-(hits.get(k.seat.id)??-9);if(b<.35){const q=(1-b/.35)*Math.sin(b*28)*.1;sx+=q;sy-=q}
  if((S.phase==='won'||S.phase==='over')&&k.seat===S.winner&&!calm)dy=-Math.abs(Math.sin(Math.min(1,S.clock/.5)*Math.PI))*22;
  stand.push([S.view(k.x,k.y)[1]+(k.z>.2?70:0),()=>{const on=k.iron>0?27*z:0,front=Math.cos(a)<-.2,warm=()=>{if(k.cosy>0&&(k.cosy>1.5||calm||k.cosy%.3>.12))pic(cosies[t%TURNS],x,y+dy-on,{turn:a-t*step,sx,sy})};if(on)pic(plates[t%TURNS],x,y,{turn:a-t*step});if(k.flat>0){const q=Math.min(1,k.flat*4);sy*=1-.6*q;sx*=1+.25*q}if(k.boost>0&&!calm){sy*=1.06;sx*=.96}
  // The cosy hangs over the back, so it is behind the kart when that comes towards us
  if(front)warm();pic(kartPic(k.seat,t%TURNS),x,y+dy-on,{turn:a-t*step,skew:calm?0:Math.max(-.16,Math.min(.16,-k.slip*.03)),sx,sy});if(!front)warm();
  if(k.tangle>0){ctx.strokeStyle=SEAM;ctx.lineWidth=7*z;ctx.beginPath();for(let i=0;i<3;i++)ctx.ellipse(x,y-(18+i*16)*z,(58-i*8)*z,(20-i*2)*z,(i-1)*.25,0,7);ctx.stroke()}
  if(k.eaten>0)pic(moths[calm?1:S.t*7&1],x+56*z,y+2*z,{sx:1.1,sy:1.1,turn:.45})}])}
 stand.sort((a,b)=>a[0]-b[0]);for(const[,f]of stand)f();
 if(S.arms.moth){const m=S.arms.moth,[x,y]=S.view(m.x,m.y,1.5+(calm?0:Math.sin(m.t*8)*.4));pic(moths[calm?0:S.t*9&1],x,y,{sx:1.2,sy:1.2})}
 // Out: the kart comes undone, and its thread is pulled into the hem
 for(const k of S.racers)if(k.out){const t=(S.t-k.when)/1.1,i=row.seats.indexOf(k.seat);if(t>=1||i<0)continue;const X=row.x(i)+80,Y=VIEW.floor+100,[x,y]=k.last,at=u=>{const e=u*u*(3-2*u);return[x+(X-x)*e+Math.sin(u*17)*46*(1-u),y+(Y-y)*e-Math.sin(u*Math.PI)*90]},a=Math.max(0,t*1.5-.5),b=Math.min(1,t*1.5);ctx.strokeStyle=WOOL[k.seat.paint];ctx.lineWidth=11;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();for(let j=0;j<=26;j++){const p=at(a+(b-a)*j/26);j?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke()}
 drawHem(S,row);ctx.drawImage(hem,0,VIEW.floor-6);holding(S,row);
 // Where somebody is about to drop out the edge turns red: below, or at the side
 ctx.lineCap='round';for(const k of S.racers)if(!k.out&&!k.seat.cpu&&!k.fell&&(S.danger?.(k)??0)>.35){const[x,y]=S.view(k.x,k.y),side=y<VIEW.floor-KART.edge&&(x<KART.edge||x>W-KART.edge),X=x<W/2?10:W-10,m=Math.max(70,Math.min(W-70,x));for(const[w,col]of[[26,DARK],[16,ALARM]]){ctx.lineWidth=w;ctx.strokeStyle=col;ctx.beginPath();if(side){ctx.moveTo(X,y-60);ctx.lineTo(X,y+60)}else{ctx.moveTo(m-60,VIEW.floor-8);ctx.lineTo(m+60,VIEW.floor-8)}ctx.stroke()}}
 if(code)ctx.drawImage(label(code),1630,40);
 if(count)show(sign(String(count),null,120),960,190);else if(S.phase==='ready'){const left=S.wait-S.clock,n=Math.max(1,Math.ceil(left));if(S.round>1&&S.clock<.6)show(sign('ROUND '+S.round),960,170);else show(sign(String(n),null,120),960,190,calm?1:1+.25*Math.max(0,1-(n-left)*6))}else if(S.phase==='go'&&S.clock<.7)show(sign('GO',null,120),960,190);else if(S.phase==='won'&&S.winner){const pic=sign((S.winner.cpu?S.winner.kart:S.winner.name)+' WINS',S.winner.paint,84,why);show(pic,Math.min(960,1480-pic.width/2),158)}else if(S.phase==='over'&&S.winner)crown(S);
 if(hint){ctx.lineCap=ctx.lineJoin='round';for(const s of[-1,1]){const x=960+s*(S.phase==='waiting'?560:760),y=800;for(const[w,col]of[[34,wool.dark],[18,SEAM]]){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x-s*55,y);ctx.lineTo(x+s*55,y);ctx.moveTo(x+s*15,y-42);ctx.lineTo(x+s*57,y);ctx.lineTo(x+s*15,y+42);ctx.stroke()}}}};
/** Whoever wears another colour than their kart's own gets it sewn, a little in every picture. */
const ensure=seats=>{for(const s of seats){const k=pair(s);if(asked.has(k))continue;asked.add(k);for(let t=0;t<TURNS;t++)later.push([k,turned(s.kart,s.paint,t)])}};let later=[];
jobs.push(...['3','2','1','GO'].map(t=>()=>{sign(t,null,120)}));
let ctx=null,aim=null,Q=1,puffs=[],why='';const hits=new Map(),total=jobs.length;
return{
 use(context){ctx=context;Q=context.canvas.width/W},
 /** Sews for about `ms`, and says how far it is: 0 to 1. */
 work(ms){const until=performance.now()+ms;while(jobs.length&&performance.now()<until)jobs.shift()();while(!jobs.length&&tasks.length&&performance.now()<until)tasks.shift()();settle();return Math.min(1-jobs.length/total,!laid?1:!all?.6:.6+.4*(1-tasks.length/all))},
 /** The map that comes next, or null while nobody knows. */
 map(id){if(id)lay2(id)},
 /** During the choice and the race: at most `ms` a picture. True once everybody's kart is sewn. */
 ready(seats,ms){ensure(seats);const until=performance.now()+ms;while(later.length&&performance.now()<until)later.shift()[1]();return!later.length},
 /** A new match: what nobody in `seats` wears any more is let go. Every kart in its own colour stays. */
 tidy(seats){const worn=new Set([...KARTS.map(id=>id+':'+id),...seats.map(pair)]);later=later.filter(([k])=>worn.has(k));for(const k of asked)if(!worn.has(k))asked.delete(k);
  for(const[k,all]of kartPics)if(!worn.has(k)){for(const c of all)c?.close?.();kartPics.delete(k)}for(const[k,c]of bigPics)if(!worn.has(k)){c.close?.();bigPics.delete(k)}},
 /** One running stitch shows how far the sewing is. */
 waiting(f){screen();ctx.fillStyle=LINEN;ctx.fillRect(0,0,W,H);ctx.lineWidth=12;ctx.lineCap='round';lies('sewing',W/2-width('SEWING',72)/2-10,390);for(let i=0;i<24;i++){ctx.strokeStyle=i/24<f?wool.dark:HOLE;ctx.beginPath();ctx.moveTo(480+i*40,540);ctx.lineTo(502+i*40,540);ctx.stroke()}},
 fresh(){puffs=[];hits.clear();jumps.clear();took.clear();hemKey=why=''},
 /** What just happened, and lint where somebody slides or leaves the road. */
 live(S,events,dt){for(const e of events)if(e.kind==='box'){const k=S.racers.find(r=>r.seat.id===e.id);if(k)took.set(e.id,{t:S.t,x:k.x,y:k.y})}else if(e.kind==='round')why=S.alive.length<2?'LAST ONE LEFT':'TOO FAR AHEAD';else if(e.kind==='bump'){hits.set(e.id,S.t);hits.set(e.other,S.t)}else if(e.kind==='spool'||e.kind==='pin')hits.set(e.id,S.t);else if(e.kind==='rev'){const k=S.racers.find(r=>r.seat.id===e.id);if(k)for(const o of[-.6,0,.6])puffs.push({x:k.x-Math.sin(k.h)*1.6+Math.cos(k.h)*o,y:k.y-Math.cos(k.h)*1.6-Math.sin(k.h)*o,r:o?.42:.55,t:0,c:'#efe4c8'})}
  for(const p of puffs)p.t+=dt/.5;puffs=puffs.filter(p=>p.t<1);if(S.phase==='ready'||S.phase==='waiting'||S.phase==='map'||S.phase==='pick')return;
  // Steam from an iron, and a drift that is wound up
  for(const k of S.racers)if(!k.out&&!k.air){const more=(c,r,n)=>{if(Math.random()<n*dt*60)puffs.push({x:k.x-Math.sin(k.h)*1.3+(rnd()-.5)*1.2,y:k.y-Math.cos(k.h)*1.3+(rnd()-.5)*1.2,r:r+rnd()*.15,t:0,c})};if(k.iron>0)more('#f4f1e6',.3,.5);if(k.charge>=KART.drift[0])k.charge>=KART.drift[1]?more('#e2702c',.4,.34):more('#e3c65f',.26,.2)}
  for(const k of S.racers)if(!k.out&&!k.air&&(Math.abs(k.slip)>2.6||k.off)&&Math.random()<.22*dt*60)puffs.push({x:k.x-Math.sin(k.h)+(rnd()-.5)*.7,y:k.y-Math.cos(k.h)+(rnd()-.5)*.7,r:.13+rnd()*.12,t:0,c:k.off?'#efe4c8':'#6d7d80'})},
 paint};
}
