/* eslint-disable @typescript-eslint/no-unused-expressions */
// The race, moving. Everything is sewn once and then reused, the ground in squares: drawing its thread anew for every
// picture took 21 ms on a fast graphics card, and sewing the karts 62 ms.
import { KART, KARTS, VIEW } from "./engine.ts";
import { course, MAP_NAMES, MAPS } from "./track.ts";
import { mapCard } from "./cards.js";
import { WORLDS } from "./worlds.js";
import { circle, fill, K, look, mix, place, plain, reseed, rnd, rr, seg, sew, sewable, st, stem, stitch, width, wool, write } from "./sew.js";
import { WOOL } from "./colours.ts";
import { ITEMS } from "./items.ts";
import { box, drawKart, drawWare, jacket, moth as mothParts, plate, trap, yarn } from "./wares.js";

const W=1920,H=1080,TILT=VIEW.tilt,RISE=VIEW.rise;
/** Everything that is sewn before the race. Call `work` until it says 1, then `paint` every frame. */
export function makeArt(calm=false){
reseed(7);
const FELT='#34444a',DARK='#212a2d',LINEN='#d8c9a4',SEAM='#f1e6cb';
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
// Each square as a picture. FINE: pixels per unit, between the near and the far camera; EDGE: they overlap, so no seam shows.
const FINE=48,EDGE=2,ground=new Map(),stroke=(g,near)=>{for(const[col,p,rule]of world.patches){g.fillStyle=col;g.fill(p,rule??'nonzero')}
 let layer=0;for(const i of order){const s=styles[i];if(s.layer>=3&&layer<3){g.fillStyle=world.edge;g.fill(under,'evenodd');g.fillStyle=world.road;g.fill(felt,'evenodd')}layer=s.layer;g.strokeStyle=s.c;g.lineWidth=s.w;g.lineCap=s.cap;for(const q of near)if(q.p[i])g.stroke(q.p[i])}};
const lying=[];
const tile=(i,j)=>{const key=i+','+j;let c=ground.get(key);if(c)return c;const n=SQ*FINE+2*EDGE,near=[];
 // A thread belongs to the square of its middle, so the neighbours reach in
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){const q=squares.get((i+a)+','+(j+b));if(q)near.push(q)}
 c=done(n,n,g=>{g.setTransform(FINE,0,0,-FINE,EDGE-i*SQ*FINE,n-EDGE+j*SQ*FINE);stroke(g,near);lay(g,i,j)},{alpha:false});ground.set(key,c);return c};
/** The things that lie in this square, with a flat shadow. */
const lay=(g,i,j)=>{for(const{pic,x,y,h,r,shade=DARK}of lying){if(Math.abs(x-(i+.5)*SQ)>SQ/2+r+1||Math.abs(y-(j+.5)*SQ)>SQ/2+r+1)continue;g.save();g.translate(x,y);g.rotate(-h);g.scale(1/KS,-1/KS);if(shade){g.shadowColor=shade;g.shadowOffsetX=9;g.shadowOffsetY=12}g.drawImage(pic,-pic.width/2,-pic.height/2);g.restore()}
 world.lay?.(g,i,j,SQ)};
/** The squares in the picture of camera c, and `more` units around it. */
const inView=(c,more=0)=>{const u=Math.cos(c.h),v=Math.sin(c.h),r=SQ/2*(Math.abs(u)+Math.abs(v))+more,side=W/2/c.k+r,ahead=VIEW.midY/c.k/TILT+r,back=(VIEW.floor-VIEW.midY)/c.k/TILT+r,far=Math.hypot(side,back),out=[];
 for(let i=Math.floor((c.x-far)/SQ);i<=(c.x+far)/SQ;i++)for(let j=Math.floor((c.y-far)/SQ);j<=(c.y+far)/SQ;j++){const a=(i+.5)*SQ-c.x,b=(j+.5)*SQ-c.y,f=a*v+b*u;if(Math.abs(a*u-b*v)<side&&f<ahead&&f>-back)out.push([i,j])}return out};
// ── Things sewn once
const jobs=[],KS=VIEW.near,TURNS=24,SIZE=290,AX=145,AY=155;
const upright=()=>{look(P=>[AX+P[0]*KS,AY-(P[1]*TILT+P[2]*RISE)*KS,KS],P=>P[1]*RISE-P[2]*TILT)};
const above=c=>{look(P=>[c+P[0]*KS,c-P[1]*KS,KS],P=>-P[2])};
/** Another map: the old ground is let go, for it is the biggest thing in memory, and the new one is put on the list. */
const lay2=id=>{if(laid===id)return;laid=id;for(const c of[...ground.values(),...lying.map(l=>l.pic),...(world?[...world.slicks,world.pin,...world.flats.map(f=>f.pic)]:[])])c?.close?.();
 ground.clear();lying.length=0;squares.clear();styles.length=0;tasks.length=0;world=null;map=course(id);const job=f=>tasks.push(f);
 job(()=>{under=ring(.2);felt=ring(0);reseed(7);world=WORLDS[id]({style,thread,done,job,lying,upright,above,ring,road:map.road,half:map.half,total:map.total,plan:map.plan,map,KS,AX,AY,SIZE,TILT,RISE});order=styles.map((s,i)=>i).sort((a,b)=>styles[a].layer-styles[b].layer);
  const need=new Map();for(let s=0;s<map.total;s+=2){const p=road(s,0);for(const q of inView({x:p.x,y:p.y,h:p.h,k:VIEW.far},2))need.set(q.join(),q)}for(const q of need.values())job(()=>{tile(...q)});all=tasks.length+1});all=400},tasks=[];let all=1;
// Every kart in its own colour, and later the pairs that people choose
const kartPics=new Map(),bigPics=new Map(),pair=s=>s.kart+':'+s.paint,turned=(id,paint,t)=>()=>{upright();const k=id+':'+paint;if(!kartPics.has(k))kartPics.set(k,[]);kartPics.get(k)[t]=done(SIZE,SIZE,x=>sew(x,place(K[id]({...st,paint}),{x:0,y:0,h:t/TURNS*2*Math.PI,size:.95})))};
const asked=new Set(KARTS.map(id=>id+':'+id)),kartPic=(s,t)=>kartPics.get(pair(s))?.[t]??kartPics.get(s.kart+':'+s.kart)[t];
const big=(id,paint)=>{const k=id+':'+paint;if(!bigPics.has(k))bigPics.set(k,done(360,300,x=>drawKart(x,id,paint,174,152,94)));return bigPics.get(k)};
let boxPic,trapPic,jacketPic;const balls={},plates=[],icons={};let moths=[];
for(const id of KARTS){jobs.push(()=>{big(id,id)});for(let t=0;t<TURNS;t++)jobs.push(turned(id,id,t))}
const thing=(parts,h=0,size=1)=>{upright();return done(SIZE,SIZE,x=>sew(x,place(parts,{x:0,y:0,h,size})))};
jobs.push(()=>{boxPic=thing(box(),.12);jacketPic=thing(jacket());moths=[thing(mothParts(true)),thing(mothParts(false))];above(60);trapPic=done(120,120,x=>sew(x,trap()))});
for(const id of KARTS)jobs.push(()=>{balls[id]=thing(yarn(WOOL[id]))});for(let t=0;t<TURNS;t++)jobs.push(()=>{plates[t]=thing(plate(),t/TURNS*2*Math.PI)});
for(const i of [...ITEMS,'box'])jobs.push(()=>{icons[i]=done(76,76,x=>drawWare(x,i,38,38,i==='iron'?20:i==='moth'?30:i==='yarn'?46:34))});
// ── The hem: everybody's name, and the rounds they won
const hem=canvas(W,H-VIEW.floor+10),cellOf=(n,over)=>(W-80-(over?290:0))/Math.max(4,n);let hemKey='',cells=[];
const names=(g,name,x,y,room,c)=>{let t=plain(name);if(!sewable(t)){g.fillStyle=c;g.textBaseline='top';for(let size=56;;size-=4){g.font=`800 ${size}px system-ui, sans-serif`;if(size<=48||g.measureText(name).width<=room)break}let cut=[...name];while(cut.length>1&&g.measureText(cut.join('')).width>room)cut.pop();g.fillText(cut.join(''),x,y-4);return}
 // Smaller, then narrower, and only then cut off
 let h=42;while(h>37&&width(t,h)>room)h--;while(t.length>1&&width(t,h)*.7>room)t=t.slice(0,-1).trimEnd();g.save();g.translate(x,y+(42-h)/2);g.scale(Math.min(1,room/width(t,h)),1);write(g,t,0,0,h,c,6.5);g.restore()};
/** Sewn anew only where something changed: all eight names take a laptop longer than one picture may. */
const drawHem=S=>{const seats=S.shown,over=S.phase==='over'&&S.people.length<KART.most,g=hem.getContext('2d'),cell=cellOf(seats.length,over),key=seats.length+','+over; // the card with the QR code stands on the right after a match
 if(key!==hemKey){hemKey=key;cells=[];reseed(99);g.fillStyle=LINEN;g.fillRect(0,5,W,H);stem(g,[[-20,6],[W+20,6]],wool.dark,9,15)}
 seats.forEach((s,i)=>{const there=S.champion?S.champion===s:S.racers.some(r=>r.seat===s&&!r.out),held=S.phase==='go'?S.racers.find(r=>r.seat===s&&!r.out):null,item=held?.item?held.open>0?'box':held.item:'',own=[s.id,s.name,s.kart,s.paint,s.wins,there,item].join();if(cells[i]===own)return;cells[i]=own;reseed(99+i*7);
  const X=62+i*cell,room=Math.min(330,cell-44),e=X+room,y=82,soft=mix(LINEN,wool.dark,.45),c=WOOL[s.paint];g.fillStyle=LINEN;g.fillRect(X-16,18,cell,H);names(g,s.cpu?s.kart:s.name,X,26,room,there&&!s.cpu?wool.dark:there?mix(LINEN,wool.dark,.75):soft);stitch(g,[[X-4,y],[e,y],[e,y+24],[X-4,y+24]],there?c:mix(c,LINEN,.55),0,4,20);
  for(let j=0;j<KART.wins;j++){const cx=X+22+j*36,cy=y+12;if(j>=s.wins){fill(g,circle(cx,cy,4),there?wool.dark:soft);continue}for(const a of[-9,9]){g.lineCap='round';seg(g,cx+a,cy-8,cx-a,cy+8,5.5,wool.dark)}}
  if(item){fill(g,circle(e-26,y-2,33),wool.dark);fill(g,circle(e-26,y-2,29),'#efe4c8');g.drawImage(icons[item],e-60,y-36,68,68)}})};
const labels=new Map(),label=t=>{if(!labels.has(t)){reseed(31);labels.set(t,done(250,112,x=>{x.fillStyle='#efe4c8';x.fillRect(0,0,250,112);x.lineCap='round';for(const[a,b]of[[8,30],[220,242]])for(const v of[10,102])seg(x,a,v,b,v,6,wool.teal);write(x,t,(250-width(t,48))/2,32,48,wool.dark,7)}))}return labels.get(t)};
/** A strip of cloth with a word on it. */
const signs=new Map(),sign=(t,paint,h=84)=>{const k=t+paint+h;if(!signs.has(k)){if(signs.size>40)signs.clear();const known=sewable(plain(t)),w=Math.min(1500,Math.max(170,(known?width(plain(t),h)+130:t.length*h*.62+130)))|0;reseed(17);signs.set(k,done(w,h+76,x=>{const c=paint?WOOL[paint]:'#efe4c8',ink=wool.dark;x.fillStyle=c;x.fillRect(0,0,w,h+76);for(const y of[10,h+66])stem(x,[[14,y],[w-14,y]],mix(c,wool.dark,.55),5,11);
 if(known){const room=w-90,own=width(plain(t),h);x.save();x.translate((w-Math.min(own,room))/2,38);x.scale(Math.min(1,room/own),1);write(x,plain(t),0,0,h,ink,h*.13);x.restore()}else{x.fillStyle=ink;x.textAlign='center';x.textBaseline='middle';x.font=`800 ${h}px system-ui, sans-serif`;x.fillText(t,w/2,h/2+40,w-90)}}))}return signs.get(k)};
const show=(pic,x,y,k=1)=>ctx.drawImage(pic,x-pic.width*k/2,y-pic.height*k/2,pic.width*k,pic.height*k);
/** Before the match: eight patches, and who took which kart. */
let back=null;const jumps=new Map(),choice=S=>{screen();if(!back)back=done(W,H,g=>{reseed(5);g.fillStyle=LINEN;g.fillRect(0,0,W,H);for(let i=0;i<8;i++){const x=70+(i%4)*450,y=190+(i>>2)*430;g.fillStyle=DARK;g.beginPath();g.roundRect(x+9,y+12,430,300,26);g.fill();stitch(g,rr(430,300,26).map(([a,b])=>[x+215+a,y+150+b]),FELT,1.57,5,26)}write(g,'PICK YOUR KART',74,62,72,wool.dark,10)});
 ctx.drawImage(back,0,0);const left=Math.max(0,1-S.clock/KART.pick);ctx.lineCap='round';ctx.strokeStyle=wool.rust;ctx.lineWidth=11;for(let i=0;i<16;i++)if(i/16<left){ctx.beginPath();ctx.moveTo(940+i*32,100);ctx.lineTo(958+i*32,100);ctx.stroke()}
 KARTS.forEach((id,i)=>{const x=70+(i%4)*450,y=190+(i>>2)*430,p=S.people.find(q=>q.kart===id),paint=p?.paint??id,key=(p?.id??'')+id;if(p&&!jumps.has(key))jumps.set(key,S.clock);const q=Math.min(1,(S.clock-(jumps.get(key)??-9))/.35),hop=p&&!calm&&q>0&&q<1?Math.sin(q*Math.PI)*26:0;if(!p)ctx.globalAlpha=.42;show(big(id,paint),x+215,y+150-hop,1);ctx.globalAlpha=1;
  if(p){ctx.setLineDash([20,14]);ctx.strokeStyle=WOOL[paint];ctx.lineWidth=9;ctx.lineCap='round';ctx.beginPath();ctx.roundRect(x+13,y+13,404,274,18);ctx.stroke();ctx.setLineDash([]);const c=chosen(p);ctx.drawImage(c,x+10,y+304);if(p.ready){fill(ctx,circle(x+384,y+46,34),WOOL[paint]);ctx.strokeStyle=wool.dark;ctx.lineWidth=9;ctx.beginPath();ctx.moveTo(x+368,y+47);ctx.lineTo(x+380,y+60);ctx.lineTo(x+402,y+32);ctx.stroke()}}});
 for(const k of jumps.keys())if(!S.people.some(p=>p.id+p.kart===k))jumps.delete(k)};
/** First of all: three maps, and who wants which. */
let cards=null;const vote=S=>{screen();if(!cards)cards=done(W,H,g=>{reseed(5);g.fillStyle=LINEN;g.fillRect(0,0,W,H);MAPS.forEach((id,i)=>{const x=70+i*605;g.fillStyle=DARK;g.beginPath();g.roundRect(x+9,y0+12,570,440,26);g.fill();g.save();g.beginPath();g.roundRect(x,y0,570,440,26);g.clip();g.translate(x,y0);mapCard(g,id,570,440);g.restore();write(g,plain(MAP_NAMES[id]),x+4,y0+478,54,wool.dark,8)});write(g,'PICK A MAP',74,62,72,wool.dark,10)});
 ctx.drawImage(cards,0,0);const left=Math.max(0,1-S.clock/KART.vote);ctx.lineCap='round';ctx.strokeStyle=wool.rust;ctx.lineWidth=11;for(let i=0;i<16;i++)if(i/16<left){ctx.beginPath();ctx.moveTo(940+i*32,100);ctx.lineTo(958+i*32,100);ctx.stroke()}
 MAPS.forEach((id,i)=>{const x=70+i*605,who=S.people.filter(p=>p.vote===id);if(who.length){ctx.setLineDash([20,14]);ctx.strokeStyle=wool.dark;ctx.lineWidth=9;ctx.beginPath();ctx.roundRect(x+13,y0+13,544,414,18);ctx.stroke();ctx.setLineDash([])}who.forEach((p,j)=>{const X=x+(j%2)*285,Y=y0+566+(j>>1)*66;fill(ctx,circle(X+20,Y+26,17),WOOL[p.paint]);ctx.save();ctx.beginPath();ctx.rect(X+46,Y-4,232,70);ctx.clip();ctx.drawImage(chosen(p),X+46,Y);ctx.restore()})})},y0=190;
const tags=new Map(),chosen=p=>{const k=p.name;if(!tags.has(k)){if(tags.size>30)tags.clear();reseed(23);tags.set(k,done(410,62,g=>names(g,p.name,6,8,390,wool.dark)))}return tags.get(k)};
const onGround=()=>{const c=aim,u=Math.cos(c.h),v=Math.sin(c.h),a=u*c.k,b=-v*TILT*c.k,d=-u*TILT*c.k,e=-v*c.k;ctx.setTransform(a*Q,b*Q,e*Q,d*Q,(VIEW.midX-c.x*a-c.y*e)*Q,(VIEW.midY-c.x*b-c.y*d)*Q)},screen=()=>ctx.setTransform(Q,0,0,Q,0,0);
const flatPic=(pic,x,y,h,k=1/KS)=>{ctx.save();ctx.translate(x,y);ctx.rotate(-h);ctx.scale(k,-k);ctx.drawImage(pic,-pic.width/2,-pic.height/2);ctx.restore()};
const paint=(S,{code,hint})=>{if(S.phase==='map'){vote(S);if(code)ctx.drawImage(label(code),1630,40);return}if(S.phase==='pick'){choice(S);if(code)ctx.drawImage(label(code),1630,40);return}const c=S.cam;aim=c;onGround();const e=EDGE/FINE;for(const[i,j]of inView(c)){ctx.save();ctx.translate(i*SQ-e,(j+1)*SQ+e);ctx.scale(1/FINE,-1/FINE);ctx.drawImage(tile(i,j),0,0);ctx.restore()}
 for(const f of world.flats)flatPic(f.pic,f.x,f.y,f.h,f.k);
 S.buttons.forEach((b,i)=>{if(world.tall){ctx.fillStyle=DARK;ctx.beginPath();ctx.arc(b.x-Math.sin(c.h)*.18,b.y-Math.cos(c.h)*.18,b.r,0,7);ctx.fill()}flatPic(world.slicks[i],b.x,b.y,b.h)});
 for(const q of S.arms.traps)flatPic(trapPic,q.x,q.y,q.h);
 // Lint, where somebody is sliding or off the road
 for(const p of puffs){ctx.fillStyle=p.c;ctx.beginPath();ctx.arc(p.x,p.y,p.r*(.6+p.t*1.2),0,7);ctx.globalAlpha=p.t>.7?(1-p.t)/.3:1;ctx.fill()}ctx.globalAlpha=1;
 // The yarn a ball has lost on its way
 for(const b of S.arms.balls){ctx.strokeStyle=WOOL[b.paint];ctx.lineWidth=.16;ctx.lineCap='round';ctx.beginPath();for(let i=0;i<9;i++){const p=road(b.s-b.way*i*.5,b.o+(calm?0:Math.sin(i*1.3+b.s)*.12*i/4));i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y)}ctx.stroke()}
 // Slung ahead: threads behind the wheels
 for(const k of S.racers)if(!k.out&&k.boost>0&&!k.air){ctx.lineCap='round';ctx.lineWidth=.13;const u=Math.sin(k.h),v=Math.cos(k.h);[-.5,0,.5].forEach((o,i)=>{ctx.strokeStyle=i%2?SEAM:'#c98a4b';const n=1.3+Math.min(1,k.boost*2)*(i%2?2.4:1.6);ctx.beginPath();ctx.moveTo(k.x-u*1.2+v*o,k.y-v*1.2-u*o);ctx.lineTo(k.x-u*n+v*o,k.y-v*n-u*o);ctx.stroke()})}
 // Shadows: flat, on the cloth
 ctx.fillStyle=DARK;for(const k of S.racers)if(!k.out&&!k.fell){ctx.save();ctx.translate(k.x+Math.sin(c.h+1.9)*.2,k.y+Math.cos(c.h+1.9)*.2);ctx.rotate(-k.h);ctx.beginPath();const z=1/(1+k.z*.25);ctx.ellipse(0,0,.78*z,1.08*z,0,0,7);ctx.fill();ctx.restore()}
 for(const b of S.arms.boxes)if(!b.gone){ctx.beginPath();ctx.ellipse(b.x+Math.sin(c.h+1.9)*.25,b.y+Math.cos(c.h+1.9)*.25,.8,.8,0,0,7);ctx.fill()}for(const b of S.arms.balls){ctx.beginPath();ctx.arc(b.x+Math.sin(c.h+1.9)*.25,b.y+Math.cos(c.h+1.9)*.25,.6,0,7);ctx.fill()}
 // A ring of yarn around everybody who plays, in their colour
 for(const k of S.racers)if(!k.out&&!k.fell&&!k.seat.cpu){ctx.strokeStyle=WOOL[k.seat.paint];ctx.lineWidth=.13;ctx.beginPath();ctx.ellipse(k.x,k.y,1.16,1.16,0,0,7);ctx.stroke()}
 for(const p of S.pins){ctx.strokeStyle=DARK;ctx.lineCap='round';ctx.lineWidth=.14;const X=Math.cos(c.h)*1.3+Math.sin(c.h)*-.45,Y=-Math.sin(c.h)*1.3+Math.cos(c.h)*-.45;ctx.beginPath();ctx.moveTo(p.x,p.y);ctx.lineTo(p.x+X,p.y+Y);ctx.stroke();ctx.beginPath();ctx.arc(p.x+X*1.25,p.y+Y*1.25,.42,0,7);ctx.fill()}
 {const q=S.spool;ctx.save();ctx.translate(q.x+Math.sin(c.h+1.9)*.35,q.y+Math.cos(c.h+1.9)*.35);ctx.rotate(-q.h);if(world.round){ctx.beginPath();ctx.arc(0,0,1.15,0,7);ctx.fill()}else ctx.fillRect(-1,-1.35,2,2.7);ctx.restore()}
 // Fallen in: rings on the milk, and a moment later the kart is fished out
 for(const k of S.racers)if(!k.out&&k.fell>0){const t=1-k.fell/KART.fell;ctx.lineWidth=.16;for(let i=0;i<3;i++){const q=calm?.3+i*.3:t*1.5-i*.28;if(q<=0||q>1.2)continue;ctx.strokeStyle=i%2?'#ffffff':'#b4bcb1';ctx.beginPath();ctx.arc(k.x,k.y,.7+q*2,0,7);ctx.stroke()}}
 screen();const z=c.k/KS,stand=[];
 const pic=(im,x,y,o={})=>{ctx.save();ctx.translate(x,y);ctx.scale(z,z);if(o.turn)ctx.rotate(o.turn);if(o.skew)ctx.transform(1,0,o.skew,1,0,0);if(o.sx)ctx.scale(o.sx,o.sy);ctx.drawImage(im,-AX,-AY);ctx.restore()};
 for(const p of S.pins){const[x,y]=S.view(p.x,p.y);if(x>-80&&x<2000&&y>-40&&y<1100)stand.push([y,()=>pic(world.pin,x,y,{turn:calm?0:Math.sin(p.shake*26)*p.shake*.3})])}
 {const q=S.spool,[x,y]=S.view(q.x,q.y);if(x>-150&&x<2070&&y>-90&&y<1150)stand.push([y,()=>{ctx.save();world.mover(ctx,S,x,y,z);ctx.restore()}])}
 for(const b of S.arms.boxes){if(b.gone)continue;const[x,y]=S.view(b.x,b.y);if(x>-60&&x<1980&&y>-60&&y<1080)stand.push([y,()=>pic(boxPic,x,y)])}
 for(const b of S.arms.balls){const[x,y]=S.view(b.x,b.y);stand.push([y,()=>{ctx.save();ctx.translate(x,y-22*z);ctx.rotate(calm?0:b.t*9*b.way);ctx.scale(z,z);ctx.drawImage(balls[b.paint],-AX,-AY+22);ctx.restore()}])}
 for(const k of S.racers){if(k.out)continue;const[x,y]=S.view(k.x,k.y,k.z),step=2*Math.PI/TURNS,dizzy=calm?0:k.tangle>0?k.tangle*7.2:k.skid>0?k.skid*8.4:0,a=((k.h-c.h+dizzy)%(2*Math.PI)+2*Math.PI)%(2*Math.PI),t=Math.round(a/step);let sx=1,sy=1,dy=0;if(k.fell>0){const q=Math.max(0,(k.fell-KART.fell+.25)/.25);if(!q)continue;sy=q}
  if(S.phase==='ready'){if(!calm)dy=Math.sin(S.t*61+KARTS.indexOf(k.seat.kart)*2)*1.1;const q=Math.max(0,(S.clock-S.wait+.4)/.4);sy=1-.13*q;sx=1+.06*q}else if(S.phase==='go'&&S.clock<.35){const q=S.clock/.35;sy=1+.09*Math.sin(q*Math.PI);sx=2-sy}
  if(k.land>0){const q=k.land/.28;sy=1-.24*q;sx=1+.14*q}const b=S.t-(hits.get(k.seat.id)??-9);if(b<.35){const q=(1-b/.35)*Math.sin(b*28)*.1;sx+=q;sy-=q}
  if((S.phase==='won'||S.phase==='over')&&k.seat===S.winner&&!calm)dy=-Math.abs(Math.sin(Math.min(1,S.clock/.5)*Math.PI))*22;
  stand.push([S.view(k.x,k.y)[1]+(k.z>.2?70:0),()=>{const on=k.iron>0?18*z:0;if(on)pic(plates[t%TURNS],x,y,{turn:a-t*step});if(k.flat>0){const q=Math.min(1,k.flat*4);sy*=1-.6*q;sx*=1+.25*q}if(k.boost>0&&!calm){sy*=1.06;sx*=.96}
  pic(kartPic(k.seat,t%TURNS),x,y+dy-on,{turn:a-t*step,skew:calm?0:Math.max(-.16,Math.min(.16,-k.slip*.03)),sx,sy});if(k.cosy>0&&(k.cosy>1.5||calm||k.cosy%.3>.12))pic(jacketPic,x,y+dy);
  if(k.tangle>0){ctx.strokeStyle=SEAM;ctx.lineWidth=7*z;ctx.beginPath();for(let i=0;i<3;i++)ctx.ellipse(x,y-(18+i*16)*z,(58-i*8)*z,(20-i*2)*z,(i-1)*.25,0,7);ctx.stroke()}
  if(k.eaten>0)pic(moths[calm?0:S.t*9&1],x+(calm?0:Math.sin(S.t*7)*9*z),y-52*z)}])}
 stand.sort((a,b)=>a[0]-b[0]);for(const[,f]of stand)f();
 if(S.arms.moth){const m=S.arms.moth,[x,y]=S.view(m.x,m.y,1.5+(calm?0:Math.sin(m.t*8)*.4));pic(moths[calm?0:S.t*9&1],x,y,{sx:1.2,sy:1.2})}
 // Out: the kart comes undone, and its thread is pulled into the hem
 for(const k of S.racers)if(k.out){const t=(S.t-k.when)/1.1;if(t>=1)continue;const i=Math.max(0,S.shown.indexOf(k.seat)),X=62+i*cellOf(S.shown.length)+80,Y=VIEW.floor+100,[x,y]=k.last,at=u=>{const e=u*u*(3-2*u);return[x+(X-x)*e+Math.sin(u*17)*46*(1-u),y+(Y-y)*e-Math.sin(u*Math.PI)*90]},a=Math.max(0,t*1.5-.5),b=Math.min(1,t*1.5);ctx.strokeStyle=WOOL[k.seat.paint];ctx.lineWidth=11;ctx.lineCap=ctx.lineJoin='round';ctx.beginPath();for(let j=0;j<=26;j++){const p=at(a+(b-a)*j/26);j?ctx.lineTo(...p):ctx.moveTo(...p)}ctx.stroke()}
 drawHem(S);ctx.drawImage(hem,0,VIEW.floor-6);if(code)ctx.drawImage(label(code),1630,40);
 if(S.phase==='ready'){const n=Math.ceil(S.wait-S.clock);if(S.round===1){const q=S.clock%1;show(sign(String(Math.max(1,n)),null,120),960,190,calm?1:1+.25*Math.max(0,1-q*6))}else show(sign('ROUND '+S.round),960,170)}else if(S.phase==='go'&&S.clock<.7&&S.round===1)show(sign('GO',null,120),960,190);else if((S.phase==='won'||S.phase==='over')&&S.winner)show(sign((S.winner.cpu?S.winner.kart:S.winner.name)+(S.phase==='over'?' wins the match':' wins'),S.winner.paint),S.phase==='over'?860:920,170);
 if(hint){ctx.lineCap=ctx.lineJoin='round';for(const s of[-1,1]){const x=960+s*760,y=800;for(const[w,col]of[[34,wool.dark],[18,SEAM]]){ctx.strokeStyle=col;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(x-s*55,y);ctx.lineTo(x+s*55,y);ctx.moveTo(x+s*15,y-42);ctx.lineTo(x+s*57,y);ctx.lineTo(x+s*15,y+42);ctx.stroke()}}}};
/** Whoever wears another colour than their kart's own gets it sewn, a little in every picture. */
const ensure=seats=>{for(const s of seats){const k=pair(s);if(asked.has(k))continue;asked.add(k);for(let t=0;t<TURNS;t++)later.push(turned(s.kart,s.paint,t))}},later=[];
let ctx=null,aim=null,Q=1,puffs=[];const hits=new Map(),total=jobs.length;
return{
 use(context){ctx=context;Q=context.canvas.width/W},
 /** Sews for about `ms`, and says how far it is: 0 to 1. */
 work(ms){const until=performance.now()+ms;while(jobs.length&&performance.now()<until)jobs.shift()();while(!jobs.length&&tasks.length&&performance.now()<until)tasks.shift()();settle();return Math.min(1-jobs.length/total,laid?.6+.4*(1-tasks.length/all):1)},
 /** The map that comes next, or null while nobody knows. */
 map(id){if(id)lay2(id)},
 /** During the choice and the race: at most `ms` a picture. */
 ready(seats,ms){ensure(seats);const until=performance.now()+ms;while(later.length&&performance.now()<until)later.shift()()},
 /** One running stitch shows how far the sewing is. */
 waiting(f){screen();ctx.fillStyle=LINEN;ctx.fillRect(0,0,W,H);ctx.strokeStyle=wool.dark;ctx.lineWidth=12;ctx.lineCap='round';for(let i=0;i<24;i++)if(i/24<f){ctx.beginPath();ctx.moveTo(480+i*40,540);ctx.lineTo(502+i*40,540);ctx.stroke()}},
 fresh(){puffs=[];hits.clear();jumps.clear();hemKey=''},
 /** What just happened, and lint where somebody slides or leaves the road. */
 live(S,events,dt){for(const e of events)if(e.kind==='bump'){hits.set(e.id,S.t);hits.set(e.other,S.t)}else if(e.kind==='spool'||e.kind==='pin')hits.set(e.id,S.t);
  for(const p of puffs)p.t+=dt/.5;puffs=puffs.filter(p=>p.t<1);if(S.phase==='ready'||S.phase==='waiting'||S.phase==='map'||S.phase==='pick')return;
  // Steam from an iron, and a drift that is wound up
  for(const k of S.racers)if(!k.out&&!k.air){const more=(c,r,n)=>{if(Math.random()<n*dt*60)puffs.push({x:k.x-Math.sin(k.h)*1.3+(rnd()-.5)*1.2,y:k.y-Math.cos(k.h)*1.3+(rnd()-.5)*1.2,r:r+rnd()*.15,t:0,c})};if(k.iron>0)more('#f4f1e6',.3,.5);if(k.charge>=KART.drift[0])more(k.charge>=KART.drift[1]?'#c5432e':'#e3c65f',.17,.6)}
  for(const k of S.racers)if(!k.out&&!k.air&&(Math.abs(k.slip)>2.6||k.off)&&Math.random()<.22*dt*60)puffs.push({x:k.x-Math.sin(k.h)+(rnd()-.5)*.7,y:k.y-Math.cos(k.h)+(rnd()-.5)*.7,r:.13+rnd()*.12,t:0,c:k.off?'#efe4c8':'#6d7d80'})},
 paint};
}
