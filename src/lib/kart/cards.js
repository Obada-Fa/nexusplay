/* eslint-disable @typescript-eslint/no-unused-expressions */
// A map as a small picture, for the vote: on the TV and on the phones, so it knows nothing of the race itself.
import { PLANS } from "./track.ts";
const LOOK={
 wool:{ground:'#d8c9a4',rope:'#c69a45',road:'#34444a',mark:'#f1e6cb',bits(g){g.fillStyle='#c7a489';g.fillRect(24,-90,120,180);g.fillStyle='#a3ac8f';g.fillRect(-12,-90,160,92);dots(g,[[-30,14,5],[-20,-20,5]],'#a4482f','#7d2a22');dots(g,[[30,10,5]],'#efe3c6','#4a3a33')}},
 desk:{ground:'#f6f3e8',rope:'#d9ab2f',road:'#5f646d',mark:'#ecd94b',bits(g){g.strokeStyle='#c3d5e2';g.lineWidth=.5;g.beginPath();for(let v=-160;v<160;v+=8){g.moveTo(v,-100);g.lineTo(v,100);g.moveTo(-160,v);g.lineTo(160,v)}g.stroke();g.strokeStyle='#c4412f';g.lineWidth=2.4;g.beginPath();g.arc(-44,18,7,0,7);g.stroke();g.fillStyle='#c9807a';g.fillRect(-2,2,8,10);g.fillStyle='#28527e';g.fillRect(6,2,11,10)}},
 milk:{ground:'#eceee6',rope:'#dcae66',road:'#6a4836',mark:'#f0e6d2',bits(g){for(const[x,y]of[[-24,24],[-12,20],[48,22],[-30,-26],[-20,-34],[30,-34],[-62,28]]){g.strokeStyle='#dca24a';g.lineWidth=3;g.beginPath();g.arc(x,y,3.4,0,7);g.stroke()}dots(g,[[-38,-18,6]],'#c23b3a','#7d2422')}},
};
const dots=(g,all,c,line)=>{for(const[x,y,r]of all){g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill();g.strokeStyle=line;g.lineWidth=1;g.stroke()}};
/** Fills w by h, from 0, 0. */
export function mapCard(g,id,w,h){
 const{ground,rope,road,mark,bits}=LOOK[id],P=PLANS[id].points,xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),k=Math.min(w/(x1-x0+26),h/(y1-y0+24));
 g.save();g.fillStyle=ground;g.fillRect(0,0,w,h);g.translate(w/2-(x0+x1)/2*k,h/2+(y0+y1)/2*k);g.scale(k,-k);bits(g);
 const line=new Path2D(),mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];line.moveTo(...mid(P.at(-1),P[0]));P.forEach((p,i)=>line.quadraticCurveTo(...p,...mid(p,P[(i+1)%P.length])));line.closePath();
 g.lineJoin='round';for(const[c,n]of[[rope,15],[road,11]]){g.strokeStyle=c;g.lineWidth=n;g.stroke(line)}g.strokeStyle=mark;g.lineWidth=1.1;g.setLineDash([4,5]);g.stroke(line);g.setLineDash([]);g.restore()}
