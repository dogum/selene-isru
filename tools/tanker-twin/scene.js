// Orthographic software renderer. Positions are scene units, independent of the engineering model.
const canvas=$('world'), ctx=canvas.getContext('2d'), ground=document.createElement('canvas');
let yaw=-.27, pitch=.53, zoom=1, focus=false, dirty=true, W,H,sc,ox,oy, painter;
const pi=Math.PI, cos=Math.cos,sin=Math.sin;
const sat=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const noise=(x,z)=>{let f=sin(x*43.551+z*75.6)*7717;return f-Math.floor(f)};
function project(x,y,z){
  let d=sin(yaw)*x+cos(yaw)*z;
  return [ox+sc*(cos(yaw)*x-sin(yaw)*z),oy+sc*(sin(pitch)*d-y*cos(pitch)),cos(pitch)*d+y*sin(pitch)];
}
function face(pts,fill,edge=fill,stroke=.55){
  painter.beginPath();
  pts.forEach(([x,y],i)=>i?painter.lineTo(x,y):painter.moveTo(x,y));
  painter.closePath();painter.fillStyle=fill;painter.fill();
  if(stroke){painter.strokeStyle=edge;painter.lineWidth=stroke;painter.stroke()}
}
function line(pts,col,w){
  painter.beginPath();pts.forEach(([x,y],i)=>i?painter.lineTo(x,y):painter.moveTo(x,y));
  painter.strokeStyle=col;painter.lineWidth=w;painter.stroke();
}
function tint(rgb,k){return 'rgb('+rgb.map(v=>sat(Math.round(v*k),0,255)).join(',')+')'}
function pathZ(x){return 5*sin(x*.135)+1.5*sin(x*.26)}
function roadY(x){
  let a=db.routes[k], f=sat(x/76+.5)*a.length, i=Math.floor(f);
  return (heights[i]+(a[i]?.[1]||0)*(f-i))*heightFactor;
}
function point(f){let x=76*(f-.5);return [x,roadY(x),pathZ(x)]}
function rockY(x,z){
  let edge=sat((Math.abs(z-pathZ(x))-1.8)/9), h=0;
  for(let [a,b,r] of pits){
    let u=((x-a)**2+(z-b)**2)/(r*r);
    if(u<2) h+=r*(.108*Math.exp(-((u-1)**2)*15)-.32*Math.max(0,1-u));
  }
  return roadY(x)+edge*(h+1.35*sin(x*.24+z*.18)+1.4*sin(z*.33)+
    .68*sin(x*.79-z*.24)+.46*cos(z*1.04)+.5*noise(x,z)+Math.max(0,-z-17)*.24);
}
let pits=Array.from({length:46},(_,i)=>[106*noise(i,1)-53,78*noise(i,2)-39,2+noise(i,3)**3*8]);
pits.push([-19,-14,8],[17,17,10],[0,23,5]);
function landscape(){
  ground.width=canvas.width;ground.height=canvas.height;
  painter=ground.getContext('2d');painter.scale(dpr,dpr);
  painter.fillStyle='#151925';painter.fillRect(0,0,W,H);
  let tiles=[],step=focus?1.3:1.85, size=focus?25:95;
  let [cx,,cz]=focus?point(units[unit].f):[0,0,0];
  let prev;
  for(let j=-Math.ceil(size/step);j<=Math.ceil(size/step);j++){
    let row=[];
    for(let i=-Math.ceil(size/step);i<=Math.ceil(size/step);i++){
      let x=(i+Math.floor(cx/step))*step,z=(j+Math.floor(cz/step))*step;
      let h=rockY(x,z),p=project(x,h,z),v=[...p,h,x,z];
      if(prev&&row.length){
        let a=prev[row.length-1],b=prev[row.length],c=row.at(-1);
        for(let tri of [[a,b,c],[c,b,v]]){
          if(tri.every(q=>q[0]<-4)||tri.every(q=>q[0]>W+4)||tri.every(q=>q[1]<-4)||tri.every(q=>q[1]>H+4))continue;
          let dx,dz;
          if(tri[0]===a){dx=(b[3]-a[3])/step;dz=(c[3]-a[3])/step}
          else{dx=(v[3]-c[3])/step;dz=(v[3]-b[3])/step}
          let sun=sat(.48+.023*x-.006*z-.14*sin(z*.21)-.14*cos(x*.2));
          let l=sat(.81-.56*dx+.31*dz+.15*noise(x,z),.32,1.48);
          let col=[52+sun*105,60+sun*97,78+sun*80];
          tiles.push([tri,tint(col,l),tri.reduce((a,p)=>a+p[2],0)]);
        }
      }
      row.push(v);
    }
    prev=row;
  }
  tiles.sort((a,b)=>a[2]-b[2]).forEach(([t,c])=>face(t,c));
  for(let i=0;i<4200;i++){
    let x=116*noise(i,6)-58,z=84*noise(i,7)-42;
    if(Math.abs(z-pathZ(x))<3)continue;
    let y=rockY(x,z),r=.035+.42*noise(i,8)**6;
    let [u,v]=project(x,y,z);
    if(u<0||u>W||v<0||v>H)continue;
    painter.fillStyle='#11182b75';painter.beginPath();painter.ellipse(u-r*sc,v,1.8*r*sc,.46*r*sc,-.21,0,2*pi);painter.fill();
    face([[u-r*sc,v],[u,v-r*sc],[u+r*sc,v],[u,v+.25*r*sc]],x<0?'#798399':'#c6c5c1','#0000',0);
  }
  let road=Array.from({length:191},(_,i)=>project(...point(i/190)));
  painter.lineJoin='round';painter.lineCap='round';
  for(let [col,w] of [['#27283390',2.8],['#878992',2.3],['#666977',1.92],['#414652',1.5]])
    line(road,col,sc*w);
  painter.setLineDash([sc*.52,sc*.55]);line(road,'#ffce7f',sc*.13);painter.setLineDash([]);
  for(let i=2;i<39;i+=2){
    let [x,y,z]=point(i/40),a=project(x,y,z-1.4),b=project(x,y+.53,z-1.4);
    line([a,b],'#1b202a',.13*sc);line([b,project(x,y+.74,z-1.4)],'#ffd484',.14*sc)
  }
  facilities(0);facilities(1);
  let gradient=painter.createLinearGradient(0,0,0,H);
  gradient.addColorStop(0,'#060b16ad');gradient.addColorStop(.3,'#10132300');gradient.addColorStop(.76,'#10132300');gradient.addColorStop(1,'#0a0f1eab');
  painter.fillStyle=gradient;painter.fillRect(0,0,W,H);
  dirty=false;
}
// Build truck and outpost faces in local coordinates. Depth order follows the camera.
function model(origin,heading,tilt,scale){
  let faces=[];
  function pt(x,y,z){
    let a=x*cos(tilt)-y*sin(tilt);
    return project(origin[0]+scale*(a*cos(heading)-z*sin(heading)),
      origin[1]+scale*(x*sin(tilt)+y*cos(tilt)),origin[2]+scale*(a*sin(heading)+z*cos(heading)));
  }
  function polygon(arr,col,shade){
    let p=arr.map(q=>pt(...q));
    faces.push([p,tint(col,shade),p.reduce((s,v)=>s+v[2],0)/p.length]);
  }
  function box(x,y,z,w,h,d,col){
    let a=Array.from({length:8},(_,i)=>[x+w*((i&1)-.5),y+h*(((i>>1)&1)-.5),z+d*((i>>2)-.5)]);
    [[0,1,3,2],[4,5,7,6],[0,2,6,4],[1,3,7,5],[2,3,7,6],[0,1,5,4]].forEach((ids,i)=>
      polygon(ids.map(j=>a[j]),col,[.62,.75,.49,.9,1.1,.35][i]));
  }
  function orb(x,y,z,r,col){
    let step=pi/10;
    function vertex(i,j){let a=i*step-pi/2,b=j*step;return [x+r*cos(a)*cos(b),y+r*sin(a),z+r*cos(a)*sin(b)]}
    for(let i=0;i<10;i++)for(let j=0;j<20;j++){
      let a=(i+.5)*step-pi/2,b=(j+.5)*step;
      let l=.64+.36*sin(a)+.24*cos(a)*cos(b)-.12*cos(a)*sin(b);
      polygon([vertex(i,j),vertex(i+1,j),vertex(i+1,j+1),vertex(i,j+1)],i===4?gold:col,Math.max(.32,l));
    }
  }
  function wheel(x,y,z,r,spin){
    for(let i=0;i<16;i++){
      function v(j,o,rad=1){return [x+rad*r*cos(j*pi/8+spin),y+rad*r*sin(j*pi/8+spin),z+o]}
      let edge=Math.sign(z)*.21;
      polygon([v(i,edge),v(i+1,edge),v(i+1,-edge),v(i,-edge)],steel,i%2?.53:.28);
      for(let [rad,inner,c,off] of [[1,.65,black,1],[.65,.32,steel,1.02],[.32,0,gold,1.04]]){
        let d=edge*off;
        polygon([v(i,d,rad),v(i+1,d,rad),v(i+1,d,inner),v(i,d,inner)],c,.85);
      }
    }
  }
  function render(){faces.sort((a,b)=>a[2]-b[2]);for(let [p,c] of faces)face(p,c,c,.36)}
  return {pt,box,orb,wheel,render}
}
const white=[219,226,231],steel=[119,138,156],gold=[251,169,61],black=[38,44,54],blue=[47,81,125];
function facilities(f){
  let [x,y,z]=point(f), g=model([x,y,z-3.8],.12,0,1.13);
  let {box,orb}=g;
  box(0,.1,0,8,.3,4,steel);
  for(let i=-1;i<=1;i++){
    box(i*2.2,1.35,0,2,2.3,2.9,white);
    box(i*2.2,2.55,0,1.7,.17,2.5,steel);
    box(i*2.2,1.7,1.48,1.45,.47,.14,blue);
    box(i*2.2,.68,1.5,1.95,.18,.1,gold);
  }
  box(-3.5,2.5,0,.23,5,.23,gold);box(-3.5,5,0,1,.36,.3,white);
  if(f){
    for(let i=0;i<3;i++){
      let a=model([x-6-i*2.65,y,z-4],.1,0,1);
      a.box(0,1,0,.17,2,.2,steel);
      for(let j=-1;j<=1;j++)for(let l=0;l<4;l++)
        a.box(j*.77,1.7+l*.43,-l*.5,.73,.16,.64,blue);
      a.render();
    }
    orb(2,3.1,0,1,white);
  }else{
    for(let i of [-1,1])box(4.8+i*.78,2,0,.27,4,.3,gold);
    box(4.8,4,0,2.18,.4,.6,white);box(4.8,1.8,0,.64,3.1,.74,steel);
  }
  g.render();
}
function truck(u,i){
  let [x,y,z]=point(u.f), park=!u.moving;
  if(park){x+=(u.f?1:-1)*((i%3)-1)*4.25;z+=2.1+Math.floor(i/3)*2.85}
  let heading=park?0:Math.atan((pathZ(x+.1)-pathZ(x-.1))/.2);
  let tilt=park?0:Math.atan((roadY(x+.1)-roadY(x-.1))/.2*cos(heading));
  if(u.phase==='Down'){heading+=pi;tilt*=-1}
  let g=model([x,y,z],heading,tilt,park?.93:1.22),{box,orb,wheel,pt}=g;
  let p=pt(0,0,0);
  painter.beginPath();painter.fillStyle='#0c1221a6';
  painter.ellipse(p[0]-sc*.42,p[1],sc*2.66,sc*.83,-.15,0,2*pi);painter.fill();
  for(let j=0;j<8;j++){
    box((j-3.5)*.5,.86,0,.505,.55,1.68,steel);
    box((j-3.5)*.5,1.15,0,.505,.15,1.88,gold);
  }
  box(1.5,1.51,0,.92,.72,1.68,white);box(1.74,1.87,0,.5,.38,1.32,blue);
  box(-1.56,1.5,0,.69,.72,1.81,white);
  for(let j of [-1,1]){
    box(-.15,1.37,j*.82,2.05,.35,.16,black);
    for(let a of [-1.46,0,1.46]){
      box(a,1.23,j*1.08,1.18,.12,.48,white);
      box(a,1.25,j*1.32,.17,.11,.04,gold);
    }
    for(let a=0;a<4;a++)box(-1.83+a*.16,1.56,j*.92,.07,.44,.055,black);
    box(1.47,1.59,j*.86,.58,.28,.055,blue);
    box(-.15,1.53,j*.94,1.72,.08,.09,gold);
    for(let a of [-1.46,0,1.46])wheel(a,.55,j*1.05,.55,-u.f*220);
    box(2.02,1.54,j*.56,.09,.2,.35,[190,252,255]);
    box(-1.65,2.25,j*.64,.08,1.72,.08,steel);
    box(-1.65,3.12,j*.64,.18,.18,.18,gold);
  }
  orb(-.14,2.14,0,1.14,white);
  box(-.14,3.28,0,.61,.13,.56,steel);
  box(-.14,3.39,0,.28,.09,.26,gold);
  box(1.5,2.25,0,.11,.65,.11,steel);
  box(1.5,2.58,0,.37,.27,.74,white);
  for(let j of [-1,1])box(1.7,2.58,.18*j,.06,.18,.18,black);
  g.render();
  return pt(0,3.6,0)
}
function tag(p,t,active=false,below=false){
  painter.font='bold 11px monospace';let w=painter.measureText(t).width+16;
  let x=sat(p[0]-w/2,6,W-w-6),y=p[1]+(below?12:-28);
  if(p[0]<0||p[0]>W||y<0||y>H-20)return;
  painter.fillStyle=active?'#ffca79':'#101927ed';painter.beginPath();painter.roundRect(x,y,w,21,4);painter.fill();
  painter.fillStyle=active?'#1a1b20':'#e4ebf1';painter.fillText(t,x+8,y+14);
}
let dpr,units=[];
function resize(){
  W=canvas.clientWidth;H=canvas.clientHeight;dpr=Math.min(2,devicePixelRatio||1);
  canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);dirty=true;
}
function render(){
  units=traces.map(state);
  sc=(focus?Math.min(W/17,H/9):Math.min(W/101,H/43))*zoom;
  ox=W/2;oy=H*.61;
  if(focus){
    let u=units[unit],[x,y,z]=point(u.f);
    if(!u.moving){x+=(u.f?1:-1)*((unit%3)-1)*4.25;z+=2.1+Math.floor(unit/3)*2.85}
    let q=project(x,y+1.3,z);
    ox+=W/2-q[0];oy+=H/2-q[1];dirty=true;
  }
  if(dirty)landscape();
  painter=ctx;ctx.drawImage(ground,0,0,W,H);
  let labels=units.map((u,i)=>truck(u,i));
  if(!focus)for(let f of [0,1]){
    let [x,y,z]=point(f);let label=project(x,y+5,z-4);if(f)label[0]-=W*.11;tag(label,f?'02  RIDGE':'01  MINE');
  }
  labels.forEach((p,i)=>{if(i!==unit&&units[i].moving)tag(p,'T0'+(i+1))});
  tag(labels[unit],'T0'+(unit+1)+'  '+units[unit].phase.toUpperCase(),true);
}
let drag;
canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag=[e.clientX,e.clientY,yaw,pitch]};
canvas.onpointermove=e=>{if(drag){yaw=drag[2]+(e.clientX-drag[0])*.008;pitch=sat(drag[3]+(e.clientY-drag[1])*.005,.25,1.23);dirty=true;draw()}};
canvas.onpointerup=canvas.onpointercancel=()=>drag=null;
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=sat(zoom*Math.exp(-e.deltaY*.001),.72,2.6);dirty=true;draw()},{passive:false});
new ResizeObserver(()=>{resize();if(traces)draw()}).observe(canvas);
