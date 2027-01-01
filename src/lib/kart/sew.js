// How everything in PackDrift is sewn: flat shapes from simple solid parts, filled with laid stitches.
// Drawing only, for a browser. Parts are convex; the outline of each is the hull of its projected points.
import { bodyOf, WOOL } from "./colours.ts";
let depth=()=>0, proj=P=>[P[0],P[1],1];
/** Which way the needle looks: a point in kart units to [x, y, pixels per unit], and how far away it is. */
export const look=(project,far)=>{proj=project;depth=far};
const hull=q=>{const p=[...q].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),h=[];const x=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
 for(const r of [p,[...p].reverse()]){const s=h.length;for(const c of r){while(h.length>=s+2&&x(h[h.length-2],h[h.length-1],c)<=0)h.pop();h.push(c)}h.pop()}return h};
const parsed=new Map(),rgb=h=>{let v=parsed.get(h);if(!v){if(parsed.size>999)parsed.clear();parsed.set(h,v=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)))}return v};
const mix=(a,b,t)=>{const A=rgb(a),B=rgb(b);let n=1;for(let i=0;i<3;i++)n=n<<8|Math.round(A[i]+(B[i]-A[i])*t);return'#'+n.toString(16).slice(1)};
// Outlines on the ground plane [x,y]
let SEG=8;
const rr=(w,l,r,cx=0,cy=0)=>{const o=[],a=w/2-r,b=l/2-r;for(const [sx,sy,s] of [[1,1,0],[-1,1,1],[-1,-1,2],[1,-1,3]])for(let i=0;i<=SEG;i++){const t=(s+i/SEG)*Math.PI/2;o.push([cx+sx*a+r*Math.cos(t),cy+sy*b+r*Math.sin(t)])}return o};
const ell=(rx,ry,cx=0,cy=0,n=40)=>Array.from({length:n},(_,i)=>{const t=i/n*2*Math.PI;return[cx+rx*Math.cos(t),cy+ry*Math.sin(t)]});
const at=(o,z)=>o.map(p=>[p[0],p[1],typeof z==='function'?z(p[0],p[1]):z]);
// Parts
const loft=(o0,z0,o1,z1,top,side,b=0)=>({t:'loft',a:at(o0,z0),b:at(o1,z1),top,side,bias:b});
const flat=(pts,c,b=0)=>({t:'poly',pts,c,bias:b});           // a face lying on something
const solid=(pts,c,b=0)=>({t:'hull',pts,c,bias:b});
const ball=(x,y,z,r,c,b=0)=>({t:'ball',p:[x,y,z],r,c,bias:b});
const line=(pts,w,c,b=0,cap='round')=>({t:'line',pts,w,c,bias:b,cap});
const wheel=(x,y,r,w,c,hub,turn=0)=>{const s=Math.sign(x)||1,cc=Math.cos(turn),ss=Math.sin(turn),ring=(dx,q)=>Array.from({length:22},(_,i)=>{const t=i/22*2*Math.PI,a=dx,b=q*Math.cos(t);return[x+a*cc+b*ss,y-a*ss+b*cc,r+q*Math.sin(t)]});
 return{t:'wheel',pts:[...ring(-w/2,r),...ring(w/2,r)],in:ring(-w/2,r*.45),out:ring(w/2,r*.45),c,hub,bias:.35,ground:1,s}};
// Place a kart's parts in the world: lean, then heading, then position.
function place(parts,k){const c=Math.cos(k.h),s=Math.sin(k.h),L=k.lean||0,z=k.size||1;
 const f=ground=>P=>{let[x,y,h]=P;if(!ground){const a=x*Math.cos(L)+(h-.3)*Math.sin(L),b=-x*Math.sin(L)+(h-.3)*Math.cos(L)+.3;x=a;h=b}x*=z;y*=z;h*=z;return[k.x+x*c+y*s,k.y-x*s+y*c,h]};
 return parts.map(p=>{const g=f(p.ground),q={...p};for(const n of['a','b','pts','in','out'])if(p[n])q[n]=p[n].map(g);if(p.p)q.p=g(p.p);if(p.r&&p.t==='ball')q.r=p.r*z;if(p.w&&p.t==='line')q.w=p.w*z;
  const all=q.b?[...q.a,...q.b]:q.pts||[q.p],m=[0,1,2].map(i=>all.reduce((t,v)=>t+v[i],0)/all.length);q.d=depth(m)-(p.bias||0);return q}).sort((a,b)=>b.d-a.d)}
function path(g,q){g.beginPath();q.forEach((p,i)=>i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1]));g.closePath()}
function fill(g,pts,c){path(g,pts);g.fillStyle=c;g.fill()}
// The parts of a kart as plain 2D shapes, far to near, for a world to paint in its own material.
const circle=(x,y,r,n=30)=>Array.from({length:n},(_,i)=>[x+r*Math.cos(i/n*6.2832),y+r*Math.sin(i/n*6.2832)]);
function shapes(parts){const o=[];
 for(const p of parts){
  if(p.t==='loft'){o.push({k:'side',q:hull([...p.a,...p.b].map(proj)),c:p.side||p.top});if(p.top)o.push({k:'top',q:p.b.map(proj),c:p.top})}
  else if(p.t==='poly')o.push({k:p.kind||'face',q:p.clip?cut(p.pts.map(proj),p.in.map(proj)):p.pts.map(proj),c:p.c});
  else if(p.t==='hull')o.push({k:'side',q:hull(p.pts.map(proj)),c:p.c});
  else if(p.t==='ball'){const[x,y,s]=proj(p.p);o.push({k:'ball',q:circle(x,y,p.r*s),c:p.c})}
  else if(p.t==='line'){const q=p.pts.map(proj);o.push({k:'line',q,w:p.w*q[0][2],c:p.c,cap:p.cap})}
  else if(p.t==='wheel'){o.push({k:'wheel',q:hull(p.pts.map(proj)),c:p.c});const m=r=>depth([0,1,2].map(i=>r.reduce((t,v)=>t+v[i],0)/r.length));if(p.hub&&Math.abs(m(p.in)-m(p.out))>.015)o.push({k:'hub',q:(m(p.in)<m(p.out)?p.in:p.out).map(proj),c:p.hub})}}
 return o}
let seed=7;
/** Always the same thread after the same number, so the cloth does not change between games. */
export const reseed=n=>{seed=n};
export const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};
const bbox=q=>q.reduce((b,p)=>[Math.min(b[0],p[0]),Math.min(b[1],p[1]),Math.max(b[2],p[0]),Math.max(b[3],p[1])],[1e9,1e9,-1e9,-1e9]);

// What of polygon a lies inside the convex polygon b
function cut(a,b){const area=b.reduce((t,p,i)=>{const n=b[(i+1)%b.length];return t+p[0]*n[1]-n[0]*p[1]},0),sg=Math.sign(area);let o=a;for(let i=0;i<b.length;i++){const p=b[i],n=b[(i+1)%b.length],side=v=>sg*((n[0]-p[0])*(v[1]-p[1])-(n[1]-p[1])*(v[0]-p[0])),q=[];for(let j=0;j<o.length;j++){const u=o[j],v=o[(j+1)%o.length],a1=side(u),a2=side(v);if(a1>=0)q.push(u);if((a1>=0)!==(a2>=0)){const t=a1/(a1-a2);q.push([u[0]+(v[0]-u[0])*t,u[1]+(v[1]-u[1])*t])}}o=q;if(!o.length)break}return o}
const steering=(y,z,sleeve,ring,reach=.5)=>[line([[-.27,y,z-.1],[-.2,y+reach,z-.16]],.13,sleeve,.05),line([[.27,y,z-.1],[.2,y+reach,z-.16]],.13,sleeve,.05),line(ell(.23,.07,0,y+reach+.03,18).map((p,i)=>[p[0],p[1],z-.12+.16*Math.sin(i/18*6.283)]),.06,ring,-.05)];
// Eight objects. One joke each, in the colour such a thing has. st.paint: whose colour the player wears, on the driver, on a part or, where such things come in any colour, on all of it. st: the look (people, wheels, tones).
function wheels(st,w,f,b,r=.24,odd=0){const t=.2;return[wheel(-w,f,r,t,st.tyre,st.hub,odd||st.steer),wheel(w,f,r,t,st.tyre,st.hub,st.steer),wheel(-w,b,r,t,st.tyre,st.hub),wheel(w,b,r,t,st.tyre,st.hub)]}
// y: seat, z: height of the shoulders
function driver(st,id,y,z,o={}){return st.person(id,y,z,o)}
const shiftX=(p,d)=>{const q={...p};for(const n of['a','b','pts','in','out'])if(p[n])q[n]=p[n].map(v=>[v[0]+d,v[1],v[2]]);if(p.p)q.p=[p.p[0]+d,p.p[1],p.p[2]];return q};
const K={
 bath(st){const paint=st.paint??'bath',own=WOOL[paint],c=bodyOf('bath',paint),d=st.dark(c),rim=rr(1.42,2.4,.66),inn=rr(1.14,2.1,.54);
  // The water arrives at the outside of the bend a moment after the tub does.
  const w=(x,y)=>.66-x*.30;return[...wheels(st,.62,.72,-.72),loft(rr(.86,1.7,.4),.2,rim,.9,own,d),flat(at(inn,.9),st.deep(c),.02),{...flat(at(rr(1.12,2.08,.53),w),st.water,.45),clip:1,in:at(inn,.9)},
   line([[0,1.12,.9],[0,1.12,1.22],[0,.86,1.22]],.1,st.metal,.5),...driver(st,'bath',-.3,1.04,{bare:1}).map(p=>({...p,bias:p.bias+.5}))]},
 // Always already turning. Unripe at both ends.
 banana(st){const paint=st.paint??'banana',own=WOOL[paint],c=bodyOf('banana',paint),d=mix(c,st.dark(c),.62),gr=st.unripe,R=1.12,A=1.36;
  const rib=(a0,a1,r,z,dx=0)=>{const L=[],Q=[];for(let i=0;i<=26;i++){const t=a0+(a1-a0)*i/26,w=r*Math.pow(Math.max(.02,1-Math.pow(Math.abs(t)/(A*1.06),3.2)),.6),x=R*(1-Math.cos(t))-.14+dx,y=R*Math.sin(t)*1.12;const n=[-Math.cos(t),Math.sin(t)],up=z+.3*Math.pow(Math.abs(t)/A,2);L.push([x+n[0]*w,y+n[1]*w,up]);Q.push([x-n[0]*w,y-n[1]*w,up])}return[...L,...Q.reverse()]};
  const f=(p,col,kind,b)=>({...flat(p,col,b),kind}),tip=(s)=>{const t=s*A;return[R*(1-Math.cos(t))-.14,R*Math.sin(t)*1.12,.98]};
  return[...wheels(st,.5,.55,-.55),f(rib(-A,A,.38,.4),d,'side',-.2),f(rib(-A,A,.42,.58),d,'side',-.1),f(rib(-A,A,.31,.76,-.06),c,'top',.1),f(rib(A*.72,A,.31,.765,-.06),gr,'tip',.2),f(rib(-A,-A*.72,.31,.765,-.06),gr,'tip',.2),
   line([[tip(1)[0]-.05,tip(1)[1]-.05,1.08],[tip(1)[0]+.2,tip(1)[1]+.06,1.2]],.15,mix(gr,'#2b2a18',.35),.3),flat(at(ell(.27,.36,-.17,-.12),.8),st.deep(c),.3),...(paint==='banana'?[]:[flat(at(ell(.2,.15,.02,.74,18),.79),own,.4)]),...driver(st,'banana',-.12,1.0).map(p=>shiftX(p,-.16))]},
 shoe(st){const paint=st.paint??'shoe',own=WOOL[paint],c=bodyOf('shoe',paint),d=st.dark(c);
  const foot=(g,s=1)=>{const o=[];const P=[[0,1.28],[.34,1.2],[.56,.92],[.58,.5],[.46,.05],[.42,-.5],[.42,-.86],[.28,-1.12],[0,-1.18]];const m=[...P,...P.slice(1,-1).reverse().map(p=>[-p[0]*.92,p[1]])];const n=m.length;
   for(let i=0;i<n;i++)for(let j=0;j<6;j++){const t=j/6,a=m[(i+n-1)%n],b=m[i],e=m[(i+1)%n],f=m[(i+2)%n],q=k=>.5*(2*b[k]+(e[k]-a[k])*t+(2*a[k]-5*b[k]+4*e[k]-f[k])*t*t+(3*b[k]-a[k]-3*e[k]+f[k])*t*t*t);o.push([q(0)*s+Math.sign(q(0))*g,q(1)*s+g*Math.sign(q(1))*.6])}return o};
  return[...wheels(st,.5,.62,-.7),loft(foot(.07),.18,foot(.07),.36,st.pale,st.paleD),
   loft(foot(0),.36,foot(-.1,.94).map(p=>[p[0],Math.min(p[1],.98)]),.62,c,d,.05),
   loft(rr(.92,1.35,.34,0,-.42),.5,rr(.82,1.12,.36,0,-.46),1.06,c,d,.2),flat(at(rr(.62,.9,.29,0,-.48),1.06),st.deep(c),.3),
   ...[0,1,2].map(i=>line([[-.24,.3+i*.2,.9-i*.13],[.24,.3+i*.2,.9-i*.13]],.075,st.pale,.6)),
   line([[.24,.3,.9],[.6,.1,.62],[.72,-.5,.08],[.66,-1.1,.02],[.86,-1.6,.02],[.74,-2.05,.02]],.07,st.pale,.1),...driver(st,'shoe',-.46,1.12)]},
 duck(st){const paint=st.paint??'duck',own=WOOL[paint],c=bodyOf('duck',paint),d=st.dark(c);return[...wheels(st,.62,.5,-.55),loft(ell(.5,.8),.2,ell(.78,1.08),.62,null,d),loft(ell(.78,1.08),.6,ell(.62,.84,0,.02),.92,c,mix(c,d,.35),.02),
   solid([[-.3,-.86,.62],[.3,-.86,.62],[-.2,-.7,.9],[.2,-.7,.9],[-.06,-1.42,1.14],[.06,-1.42,1.14]],c,.3),
   flat(at(ell(.36,.42,0,-.2),.92),st.deep(c),.1),
   solid([...at(ell(.24,.1,0,1.36),1.24),...at(ell(.2,.1,0,1.0),1.24)],st.beak,-.2),ball(0,.78,1.34,.46,c,.1),...driver(st,'duck',-.24,1.0)]},
 toaster(st){const paint=st.paint??'toaster',own=WOOL[paint],c=bodyOf('toaster',paint),d=st.dark(c);const slice=(y,z)=>{const o=[];for(const[x,h]of[[-.36,0],[-.36,.3],[-.44,.42],[-.4,.58],[-.24,.64],[0,.6],[.24,.64],[.4,.58],[.44,.42],[.36,.3],[.36,0]])o.push([x,y,z+h]);return o};
  return[...wheels(st,.62,.46,-.46),loft(rr(1.3,1.5,.3),.22,rr(1.27,1.46,.3),.48,null,d,-.02),loft(rr(1.27,1.46,.3),.48,rr(1.245,1.43,.3),.74,null,own,-.01),loft(rr(1.245,1.43,.3),.74,rr(1.22,1.4,.3),1.02,c,d),flat(at(rr(.98,.22,.08,0,.36),1.02),st.deep(c),.1),flat(at(rr(.98,.4,.12,0,-.3),1.02),st.deep(c),.1),
   {...solid(slice(.42,1.0),st.crust,.12)},{...flat(slice(.35,1.0).map(p=>[p[0]*.8,p[1],1+(p[2]-1)*.86]),st.toast,.3)},
   ...driver(st,'toaster',-.3,1.16)]},
 trolley(st){const paint=st.paint??'trolley',own=WOOL[paint],c=bodyOf('trolley',paint),d=st.dark(c),b=rr(.86,1.5,.1,0,.05),t=rr(1.3,2.0,.12);const B=at(b,.48),T=at(t,1.06),n=t.length,wires=[];
  // Bars on the back and the two sides, two rings
  const P=(u,z)=>{const f=(z-.48)/.58,i=u%n;return[b[i][0]+(t[i][0]-b[i][0])*f,b[i][1]+(t[i][1]-b[i][1])*f,z]};
  const side=(x0,y0,x1,y1,X0,Y0,X1,Y1,m,bias)=>{for(let i=0;i<=m;i++){const f=i/m;wires.push(line([[x0+(x1-x0)*f,y0+(y1-y0)*f,.48],[X0+(X1-X0)*f,Y0+(Y1-Y0)*f,1.06]],.055,c,bias))}wires.push(line([[(x0+X0)/2,(y0+Y0)/2,.77],[(x1+X1)/2,(y1+Y1)/2,.77]],.055,c,bias))};
  side(-.41,-.68,.41,-.68,-.62,-.98,.62,-.98,4,.95);side(-.41,-.68,-.41,.78,-.62,-.98,-.62,.98,4,.5);side(.41,-.68,.41,.78,.62,-.98,.62,.98,4,.5);side(-.41,.78,.41,.78,-.62,.98,.62,.98,3,.5);
  return[...wheels(st,.46,.66,-.56,.19,1.15),line([[-.42,-.56,.2],[-.42,.7,.36],[-.42,.7,.48]],.07,c,.2),line([[.42,-.56,.2],[.42,.7,.36],[.42,.7,.48]],.07,c,.2),
   loft(b,.48,t,1.06,st.deep(c),d),{t:'line',pts:[...T,T[0]],w:.12,c:own,bias:.75,cap:'round'},...wires,
   line([[-.6,-.98,1.06],[-.6,-1.22,1.3]],.09,c,1),line([[.6,-.98,1.06],[.6,-1.22,1.3]],.09,c,1),line([[-.68,-1.22,1.3],[.68,-1.22,1.3]],.17,own,1.2),...driver(st,'trolley',-.05,1.12)]},
 toilet(st){const paint=st.paint??'toilet',own=WOOL[paint],c=bodyOf('toilet',paint),d=mix(c,'#2b2430',.24);const tail=[];for(let i=0;i<=13;i++)tail.push([.78+.1*Math.sin(i*.75),-.55-i*.12,.02]);
  return[...wheels(st,.5,.5,-.5),loft(rr(.6,1.2,.28,0,.1),.2,ell(.6,.78,0,.36),.72,null,d),loft(ell(.62,.8,0,.36),.72,ell(.62,.8,0,.36),.82,own,st.dark(own),.05),flat(at(ell(.4,.54,0,.4),.82),st.deep(c),.1),
   loft(rr(1.12,.4,.1,0,-.62),.5,rr(1.16,.42,.1,0,-.62),1.3,c,d,.5),loft(rr(1.28,.52,.1,0,-.62),1.3,rr(1.28,.52,.1,0,-.62),1.42,own,st.dark(own),.7),loft(ell(.1,.1,0,-.62,16),1.42,ell(.1,.1,0,-.62,16),1.48,st.metal,st.metal,.8),
   {...line([[.78,-.42,.62],...tail],.24,st.pale,-.5,'butt'),noshadow:1},{...solid([[.62,-.62,.62],[.62,-.22,.62],[.62,-.42,.82],[.62,-.42,.42],[.92,-.62,.62],[.92,-.22,.62],[.92,-.42,.82],[.92,-.42,.42],[.62,-.56,.76],[.92,-.56,.76],[.62,-.28,.76],[.92,-.28,.76],[.62,-.56,.48],[.92,-.56,.48]],st.pale,.8)},
   ...driver(st,'toilet',-.06,1.16)]},
 snail(st){const paint=st.paint??'snail',own=WOOL[paint],c=bodyOf('snail',paint),d=st.dark(c),l=st.lite(c),body=st.slug;const sp=[];for(let i=0;i<=64;i++){const t=i/64,a=-2.2+t*2*Math.PI*1.55,r=.42+t*.42;sp.push([r*Math.cos(a),-.2+r*Math.sin(a),1.12-t*t*.34])}
  const foot=[];for(const[x,y]of[[0,1.5],[.2,1.44],[.3,1.2],[.36,.7],[.42,0],[.34,-.8],[.16,-1.35],[0,-1.62]])foot.push([x,y]);const f=[...foot,...foot.slice(1,-1).reverse().map(p=>[-p[0],p[1]])];
  return[...wheels(st,.56,.62,-.62),loft(f,.2,f.map(p=>[p[0]*.86,p[1]*.96]),.44,body,st.slugD),line([[-.12,1.3,.44],[-.24,1.5,1.02]],.085,body,.1),line([[.12,1.3,.44],[.24,1.5,1.02]],.085,body,.1),ball(-.24,1.5,1.04,.085,body,.1),ball(.24,1.5,1.04,.085,body,.1),
   loft(ell(.84,.84,0,-.2),.4,ell(.92,.92,0,-.2),.7,null,d,.1),loft(ell(.92,.92,0,-.2),.7,ell(.62,.62,0,-.2),1.12,c,c,.2),line(sp,.085,st.deep(c),.45),flat(at(ell(.34,.34,0,-.2),1.13),st.deep(c),.5),...driver(st,'snail',-.2,1.2)]}
};
// Thread tools: laid stitches, stem stitch, letters, and the eight karts' people.
const wool={rust:'#a4482f',teal:'#4f7f7a',ochre:'#c69a45',dark:'#2f3a3c'};
 // One thread: slightly uneven, never two the same
 const jit=(c,a=.1)=>rnd()<.5?mix(c,'#1b1410',rnd()*a):mix(c,'#fff6e0',rnd()*a);
 const seg=(gg,x,y,X,Y,w,c)=>{gg.beginPath();gg.moveTo(x,y);gg.lineTo(X,Y);gg.lineWidth=w;gg.strokeStyle=c;gg.stroke()};
 const stitch=(gg,q,c,ang,sp=4,len=24)=>{gg.save();path(gg,q);gg.clip();const[x0,y0,x1,y1]=bbox(q);gg.fillStyle=mix(c,'#1b1410',.3);gg.fillRect(x0-1,y0-1,x1-x0+2,y1-y0+2);const cx=(x0+x1)/2,cy=(y0+y1)/2,R=Math.hypot(x1-x0,y1-y0)/2+len;gg.translate(cx,cy);gg.rotate(ang);gg.lineCap='round';
  // Only the threads that touch the shape: the rest would be clipped away, and that was most of the work
  const C=Math.cos(ang),S=Math.sin(ang),p=q.map(([x,y])=>[(x-cx)*C+(y-cy)*S,(y-cy)*C-(x-cx)*S]);
  for(let y=-R,r=0;y<R;y+=sp,r++){const a=y-sp,b=y+sp;let lo=1e9,hi=-1e9;for(let i=0;i<p.length;i++){const[x0,y0]=p[i],[x1,y1]=p[(i+1)%p.length];if((y0<a&&y1<a)||(y0>b&&y1>b))continue;const at=v=>y1===y0?x0:x0+(x1-x0)*(v-y0)/(y1-y0),u=at(Math.max(a,Math.min(b,y0))),v=y1===y0?x1:at(Math.max(a,Math.min(b,y1)));lo=Math.min(lo,u,v);hi=Math.max(hi,u,v)}
   if(hi<lo)continue;const from=-R-(r%2)*len/2;for(let x=from+Math.max(0,Math.floor((lo-from-3)/len))*len;x<hi+3;x+=len)seg(gg,x+1.5,y+rnd()*.7,x+len-1.5,y+rnd()*.7,sp*.82,jit(c))}
  gg.restore()};
 const stem=(gg,q,c,w=5,step=11,close=false)=>{const p=close?[...q,q[0]]:q;gg.lineCap='round';let carry=0;for(let i=1;i<p.length;i++){const[a,b]=[p[i-1],p[i]],L=Math.hypot(b[0]-a[0],b[1]-a[1]);if(!L)continue;const u=[(b[0]-a[0])/L,(b[1]-a[1])/L];let t=carry;for(;t<L;t+=step){const x=a[0]+u[0]*t,y=a[1]+u[1]*t,n=w*.22;seg(gg,x-u[0]*step*.5-u[1]*n,y-u[1]*step*.5+u[0]*n,x+u[0]*step*.62+u[1]*n,y+u[1]*step*.62-u[0]*n,w*.8,jit(c,.14))}carry=t-L}};
 // Letters from one thread, as wide as they are because somebody drew them by hand
 const F={'-':[[.05,.55,.6,.55]],'.':[[.15,.9,.15,1]],"'":[[.15,0,.1,.3]],0:[[.42,0,.1,.12,0,.5,.1,.88,.42,1,.72,.88,.82,.5,.72,.12,.42,0]],1:[[.05,.22,.35,0,.35,1]],3:[[.04,.08,.35,0,.7,.1,.68,.38,.3,.47,.76,.6,.76,.88,.4,1,0,.9]],5:[[.75,0,.1,0,.06,.44,.5,.4,.8,.62,.72,.9,.4,1,0,.9]],6:[[.7,.04,.3,.16,.04,.55,.08,.88,.4,1,.74,.88,.76,.62,.45,.48,.08,.62]],7:[[0,0,.82,0,.32,1]],8:[[.4,.46,.1,.3,.14,.06,.4,0,.68,.06,.7,.3,.4,.46,.04,.66,.08,.92,.4,1,.74,.92,.78,.66,.4,.46]],9:[[.74,.4,.4,.52,.08,.4,.06,.12,.38,0,.72,.1,.76,.45,.55,.85,.2,1]],F:[[.75,0,0,0,0,1],[0,.48,.6,.48]],G:[[.92,.16,.65,0,.32,.02,.06,.24,0,.55,.1,.85,.4,1,.75,.95,.9,.78,.9,.55,.55,.55]],K:[[0,0,0,1],[.8,0,.05,.55],[.25,.42,.85,1]],Q:[[.5,0,.15,.12,0,.5,.15,.88,.5,1,.85,.88,1,.5,.85,.12,.5,0],[.6,.72,1,1.05]],V:[[0,0,.45,1,.9,0]],W:[[0,0,.25,1,.6,.3,.92,1,1.2,0]],X:[[0,0,.85,1],[.85,0,0,1]],Y:[[0,0,.42,.5,.84,0],[.42,.5,.42,1]],Z:[[0,0,.8,0,0,1,.82,1]],A:[[0,1,.5,0,1,1],[.2,.62,.8,.62],[.3,0,.7,0]],B:[[0,0,0,1,.6,1,.85,.88,.85,.62,.6,.5,0,.5],[0,0,.55,0,.75,.12,.75,.38,.55,.5]],C:[[.95,.18,.7,0,.35,0,.08,.22,0,.5,.08,.78,.35,1,.7,1,.95,.82]],D:[[0,0,0,1,.5,1,.85,.78,.95,.5,.85,.22,.5,0,0,0]],E:[[.75,0,0,0,0,1,.75,1],[0,.5,.6,.5]],H:[[0,0,0,1],[.85,0,.85,1],[0,.5,.85,.5]],I:[[.15,0,.15,1]],J:[[.5,0,.5,.8,.3,1,0,.92]],L:[[0,0,0,1,.7,1]],M:[[0,1,.12,0,.55,.75,.98,0,1.1,1]],N:[[0,1,0,0,.85,1,.85,0]],O:[[.5,0,.15,.12,0,.5,.15,.88,.5,1,.85,.88,1,.5,.85,.12,.5,0]],P:[[0,1,0,0,.55,0,.78,.14,.78,.42,.55,.56,0,.56]],R:[[0,1,0,0,.55,0,.78,.14,.78,.4,.55,.52,0,.52],[.4,.52,.85,1]],S:[[.75,.14,.55,0,.2,0,.02,.16,.06,.38,.65,.58,.78,.8,.6,1,.2,1,0,.84]],T:[[0,0,.9,0],[.45,0,.45,1]],U:[[0,0,0,.75,.2,1,.65,1,.85,.75,.85,0]],2:[[.02,.2,.2,0,.6,0,.78,.2,.74,.42,0,1,.82,1]],4:[[.62,1,.62,0,0,.7,.88,.7]]};
 const adv=c=>c===' '?.62:Math.max(...F[c].flatMap(s=>s.filter((_,i)=>i%2===0)))+(c==='I'?.42:.3);
 const width=(t,h)=>[...t].reduce((a,c)=>a+adv(c)*h*.78,0)-h*.2;
 const write=(g,t,x,y,h,c,w=7)=>{for(const ch of t){if(F[ch])for(const s of F[ch]){const q=[];for(let i=0;i<s.length;i+=2)q.push([x+s[i]*h*.78,y+s[i+1]*h]);stem(g,q,c,w,9)}x+=adv(ch)*h*.78}return x};
 function sew(gg,parts){let n=0;for(const s of shapes(parts)){if(s.k==='line'){gg.lineCap='butt';if(s.w<13)stem(gg,s.q,s.c,Math.max(4.5,s.w),9);else{{for(let i=1;i<s.q.length;i++)stitch(gg,hull([...circle(s.q[i-1][0],s.q[i-1][1],s.w/2,10),...circle(s.q[i][0],s.q[i][1],s.w/2,10)]),s.c,Math.atan2(s.q[i][1]-s.q[i-1][1],s.q[i][0]-s.q[i-1][0]))}}continue}
   const[x0,y0,x1,y1]=bbox(s.q),big=x1-x0>26;stitch(gg,s.q,s.c,s.k==='side'?1.45:s.k==='top'||s.k==='tip'?.12:s.k==='wheel'?1.57:-.35,s.k==='ball'?3.4:4,s.k==='ball'?14:22);
   if(big&&(s.k==='top'||s.k==='side'))stem(gg,s.q,mix(s.c,'#1d1a22',.42),3.6,9,true)}}
 const hair={bath:'#a4482f',banana:'#8d9a8e',shoe:'#2f3a3c',duck:'#4f7f7a',toaster:'#2f3a3c',trolley:'#a4482f',toilet:'#8a5a2e',snail:'#c69a45'},sk='#e6c9a4';
 const st={dark:c=>mix(c,'#2b2430',.38),lite:c=>mix(c,'#fff6e0',.25),deep:c=>mix(c,'#1d1a22',.68),pale:'#efe3c6',paleD:'#b7a581',tyre:'#8a6a42',tyreLine:'#8a6a42',hub:null,steer:.3,metal:'#c69a45',water:'#7fa8a4',shade:'#e4d3a0',shadeTop:'#f4e8c4',beak:'#f0dba0',unripe:'#93a545',toast:'#d3a562',crust:'#8a5a2e',slug:'#cdb98c',slugD:'#8f7d56',
  person(id,y,z,o){const h=hair[id],paint=this.paint??id,tun=o.bare?sk:id==='toaster'||id==='toilet'?WOOL[paint]:id==='banana'||id==='trolley'?paint===id?wool.teal:WOOL[paint]:['trolley','duck','toilet'].includes(paint)&&paint!==id?wool.teal:wool.rust,head=z+.44;
   return[loft(ell(.29,.18,0,y),z-.55,ell(.36,.2,0,y),z,null,mix(tun,'#2b2430',.25),.3),loft(ell(.36,.2,0,y),z,ell(.15,.12,0,y),z+.16,tun,tun,.35),...steering(y,z,tun,'#8a6a42').map(q=>({...q,bias:q.bias+.3})),ball(-.27,y+.03,head,.08,sk,.5),ball(.27,y+.03,head,.08,sk,.5),ball(0,y,head,.29,sk,.55),{...solid([...at(ell(.285,.2,0,y+.1),head+.1),...at(ell(.25,.17,0,y+.08),head+.24),...at(ell(.12,.1,0,y+.05),head+.33)],h,.9)}]}};

/** Can this be sewn? Accents are left off; other scripts keep their own letters. */
export const plain=t=>t.normalize('NFD').replace(/\p{M}/gu,'').toUpperCase();
export const sewable=t=>[...t].every(c=>c===' '||F[c]);
export {F as LETTERS,adv,hull,mix,rr,ell,at,loft,flat,solid,ball,line,place,path,fill,circle,wool,seg,stitch,stem,width,write,sew,st,K};
