// A map as a small picture, for the vote: on the TV and on the phones, so it knows nothing of the race itself.
import { PLANS } from "./track.ts";
const DARK='#212a2d',round=(g,x,y,r,c)=>{g.beginPath();g.arc(x,y,r,0,7);g.fillStyle=c;g.fill()},box=(g,x,y,w,h,c)=>{g.fillStyle=c;g.fillRect(x,y,w,h)};
/** Each: its ground, its road, and one thing that lies on it, in map units around 0, 0. `at`: where, how far turned, and the outline that its shadow has. */
const LOOK={
 wool:{ground:'#c7a489',rope:'#c69a45',road:'#34444a',mark:'#f1e6cb',at:[-65,-44,.5],form(g){g.arc(0,0,19,0,7)},
  floor(g){box(g,-12,-120,200,122,'#a3ac8f')},
  // A button
  thing(g){round(g,0,0,19,'#a4482f');round(g,0,0,13.6,'#8a3b28');for(const x of[-1,1])for(const y of[-1,1])round(g,x*4.4,y*4.4,2.4,DARK);g.strokeStyle='#f1e6cb';g.lineWidth=2;g.beginPath();g.moveTo(-4.4,-4.4);g.lineTo(4.4,4.4);g.moveTo(-4.4,4.4);g.lineTo(4.4,-4.4);g.stroke()}},
 desk:{ground:'#f6f3e8',rope:'#d9ab2f',road:'#5f646d',mark:'#ecd94b',at:[-5,7,.62],form(g){g.rect(-15,-9,30,18)},
  floor(g){g.strokeStyle='#c3d5e2';g.lineWidth=.5;g.beginPath();for(let v=-160;v<160;v+=8){g.moveTo(v,-100);g.lineTo(v,100);g.moveTo(-160,v);g.lineTo(160,v)}g.stroke()},
  // An eraser
  thing(g){box(g,-15,-9,30,18,'#d98d86');box(g,-4,-9,19,18,'#28527e');box(g,1,-4,9,8,'#f6f3e8')}},
 milk:{ground:'#eceee6',rope:'#dcae66',road:'#6a4836',mark:'#f0e6d2',at:[-25,-27,.2],form(g){g.arc(0,0,16,0,7)},
  floor(){},
  // Half an orange
  thing(g){round(g,0,0,16,'#e0862b');round(g,0,0,14.2,'#f8e7c2');g.fillStyle='#f0a03c';for(let i=0;i<8;i++){const a=i/8*Math.PI*2;g.beginPath();g.moveTo(2.2*Math.cos(a),2.2*Math.sin(a));g.arc(0,0,12.8,a-.31,a+.31);g.closePath();g.fill()}}},
};
/** Fills w by h, from 0, 0. */
export function mapCard(g,id,w,h){
 const{ground,rope,road,mark,at,form,floor,thing}=LOOK[id],P=PLANS[id].points,xs=P.map(p=>p[0]),ys=P.map(p=>p[1]),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys),k=Math.min(w/(x1-x0+26),h/(y1-y0+24));
 g.save();g.fillStyle=ground;g.fillRect(0,0,w,h);g.translate(w/2-(x0+x1)/2*k,h/2+(y0+y1)/2*k);g.scale(k,-k);floor(g);
 const[X,Y,turn]=at,lie=(x,y,f)=>{g.save();g.translate(x,y);g.rotate(turn);g.beginPath();f();g.restore()};lie(X+1.8,Y-2.4,()=>{form(g);g.fillStyle=DARK;g.fill()});lie(X,Y,()=>{thing(g);g.beginPath();form(g);g.strokeStyle=DARK;g.lineWidth=1.2;g.stroke()});
 const line=new Path2D(),mid=(a,b)=>[(a[0]+b[0])/2,(a[1]+b[1])/2];line.moveTo(...mid(P.at(-1),P[0]));P.forEach((p,i)=>line.quadraticCurveTo(...p,...mid(p,P[(i+1)%P.length])));line.closePath();
 g.lineJoin='round';for(const[c,n]of[[DARK,17],[rope,15],[road,11]]){g.strokeStyle=c;g.lineWidth=n;g.stroke(line)}g.strokeStyle=mark;g.lineWidth=1.1;g.setLineDash([4,5]);g.stroke(line);g.setLineDash([]);g.restore()}
