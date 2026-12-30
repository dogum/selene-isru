import {obstructions,walk,point,fieldLimit} from './civil.js'
const amber='#ffba56',ice='#8de4fc',mint='#87efd1'
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
let cache=null
// Orthographic relit relief, all labels, footprints and contours in survey metres.
export function surveyChart(canvas,height,o,plan,mark){
 const c=o.civil,road=plan.type==='road',fixed=['shield','pad'].includes(plan.type)
 const ctx=canvas.getContext('2d'),W=canvas.width,H=canvas.height
 let span=road?302:plan.type==='level'?172:fixed?94:320
 let cx=road?58:fixed?plan.x:0,cz=road?-58:fixed?plan.z:0
 if(o.moon){
  if(road){
   const points=plan.track.concat({x:0,z:0},o.sites)
   const X=points.map(p=>p.x),Z=points.map(p=>p.z)
   const loX=Math.min(...X),hiX=Math.max(...X),loZ=Math.min(...Z),hiZ=Math.max(...Z)
   cx=(loX+hiX)/2;cz=(loZ+hiZ)/2
   span=Math.max(250,hiX-loX,(hiZ-loZ)*W/H)*1.24
  }else{cx=plan.x;cz=plan.z}
 }
 const step=span<180?10:span<540?25:100
 const sc=W/span,X=x=>W/2+(x-cx)*sc,Y=z=>H/2+(z-cz)*sc
 // On long lanes, keep the survey relief stable while the grader works.
 // The layer of edited one-metre cells below refreshes on every draw.
 const relief=o.moon&&road&&height.base?height.base:height
 const key=[cx,cz,span,relief===height?c.rev:'base',W,H].join('/')
 if(!cache||cache.key!==key||cache.c!==c){
  const pic=ctx.createImageData(W,H),data=pic.data,prev=new Float32Array(W)
  for(let j=0;j<H;j++){
   let left=0
   for(let i=0;i<W;i++){
    const x=cx+(i-W/2)/sc,z=cz+(j-H/2)/sc,h=relief(x,z)
    const u=i?(h-left)*sc:0,v=j?(h-prev[i])*sc:0
    let f=clamp(60+75*(u+v*.67)/Math.sqrt(1+u*u+v*v)+h*(o.moon?.24:1.3),19,143)
    if((i&&Math.floor(left/2)!==Math.floor(h/2))||(j&&Math.floor(prev[i]/2)!==Math.floor(h/2)))f+=20
    if(Math.max(Math.abs(x),Math.abs(z))>fieldLimit(o))f*=.46
    const p=(j*W+i)*4
    data[p]=f*.7;data[p+1]=f*.83+6;data[p+2]=f+9;data[p+3]=255
    prev[i]=left=h
   }
  }
  cache={key,c,pic}
 }
 ctx.putImageData(cache.pic,0,0)
 ctx.beginPath()
 for(let t=-(o.moon?1200:200);t<=(o.moon?1200:200);t+=step){
  ctx.moveTo(X(t),0);ctx.lineTo(X(t),H)
  ctx.moveTo(0,Y(t));ctx.lineTo(W,Y(t))
 }
 ctx.strokeStyle='#acd4ff30';ctx.lineWidth=1;ctx.stroke()
 function circle(p,r,color,line=false){
  ctx.beginPath();ctx.arc(X(p.x),Y(p.z),r,0,2*Math.PI)
  if(line){ctx.strokeStyle=color;ctx.lineWidth=2.3;ctx.stroke()}
  else {ctx.fillStyle=color;ctx.fill()}
 }
 function caption(x,z,t,color='#fff'){
  ctx.font='bold 20px SeleneLabel, Space, sans-serif'
  const w=ctx.measureText(t).width+16,px=clamp(X(x)+12,4,W-w-4),py=clamp(Y(z)-7,27,H-12)
  ctx.fillStyle='#040d1be5';ctx.fillRect(px,py-21,w,29)
  ctx.fillStyle=color;ctx.fillText(t,px+8,py)
 }
 function lines(points,color,lw){
  ctx.beginPath();points.forEach((p,i)=>ctx[i?'lineTo':'moveTo'](X(p.x),Y(p.z)))
  ctx.lineJoin='round';ctx.strokeStyle=color;ctx.lineWidth=lw;ctx.stroke()
 }
 for(const k of Object.keys(c.cells)){
  const a=c.cells[k],p=point(k)
  ctx.fillStyle=a[1]?'#9cbddb90':a[0]<0?'#27170780':'#efcfaf70'
  ctx.fillRect(X(p.x)-sc/2,Y(p.z)-sc/2,sc+.25,sc+.25)
 }
 for(const [x,z,r] of obstructions(o)){
  circle({x,z},r*sc,'#16222fb5');circle({x,z},r*sc,'#bcdefa59',true)
 }
 for(const site of o.buildings)circle(site,4,'#ffffff')
 for(const r of c.roads)lines(r.track,mint,3)
 for(const j of c.jobs)if(j.track)lines(j.track,ice,3);else circle(j,j.radius*sc,ice,true)
 for(const a of plan.cells||[]){
  ctx.fillStyle=a.delta<0?'#ffac3dbe':'#60cffee5'
  ctx.fillRect(X(a.X)-sc/2,Y(a.Z)-sc/2,sc+.2,sc+.2)
 }
 if(road){
  const path=plan.track
  const terminal=o.moon?o.sites[plan.via??0]:{x:135,z:-133}
  ctx.setLineDash([7,7]);lines([o.moon?{x:0,z:0}:{x:3,z:22},path[0]],'#f0f4fc90',2);lines([path.at(-1),terminal],'#f0f4fc90',2);ctx.setLineDash([])
  lines(path,plan.error&&!plan.job?'#ff8776':'#ffffff',2)
  for(const [i,p] of path.entries()){
   circle(p,10,'#081624');circle(p,9,amber,true);circle(p,3,i&&i<path.length-1?amber:'#fff')
  }
 }else{
  const p=plan
  circle(p,plan.radius*sc+3,plan.error&&!plan.job?'#ff927b':amber,true)
  circle(p,4,'#fff')
 }
 if(!fixed&&!o.moon){caption(0,0,'HAB 01');if(road)caption(135,-133,'NORTH DEPOT',mint)}
 if(road&&o.moon){
  const tip=o.sites[plan.via??0]
  caption(0,0,'BASE CAMP')
  caption(tip.x,tip.z,tip.name,mint)
 }
 if(c.pose){circle(c.pose,6,mint);if(!road&&!fixed&&Math.abs(Y(c.pose.z)-Y(plan.z))>30&&Math.abs(Y(c.pose.z)-H/2)<H/2)caption(c.pose.x,c.pose.z,'GR-01',mint)}
 ctx.fillStyle='#04101dd6';ctx.fillRect(12,12,128,41);ctx.fillStyle='#eef7ff';ctx.font='bold 21px SeleneLabel, Space, sans-serif';ctx.fillText('↑ N',26,40)
 ctx.fillText(step+' m',68,40)
 ctx.fillRect(21,57,step*sc,3)
 canvas.onclick=fixed?null:e=>{
  const r=canvas.getBoundingClientRect()
  const x=Math.round(cx+((e.clientX-r.left)/r.width-.5)*W/sc),z=Math.round(cz+((e.clientY-r.top)/r.height-.5)*H/sc)
  mark({x,z})
 }
}
// Display the designed profile above the same datum as the original survey.
export function profile(section){
 if(!section?.length)return ''
 const a=section.flat(),hi=Math.max(...a),lo=Math.min(...a),dy=42/Math.max(.35,hi-lo)
 const line=n=>section.map((p,i)=>(400*i/(section.length-1)).toFixed(1)+','+(51-(p[n]-lo)*dy).toFixed(1)).join(' ')
 return '<svg viewBox="0 0 400 60" role="img" aria-label="Original elevation in grey, graded elevation in blue"><path d="M0 53H400M0 31H400M0 9H400" stroke="#b3cbe128" stroke-dasharray="2 4"/><polyline fill="none" stroke="#96a3ad" stroke-width="1.4" points="'+line(0)+'"/><polyline fill="none" stroke="'+ice+'" stroke-width="2" points="'+line(1)+'"/></svg>'
}
