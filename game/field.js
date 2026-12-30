import {survey,distance} from './occupation.js'
import {running} from './circuits.js'
import {north} from './depot.js'
import {legs,transit,vehicle} from './fleet.js'
import {ridge} from './ridge.js'
import {trapDepth} from './relief.js'
// Map uses the same ground heights as the wheels. North is decreasing Z.
export const mapSpan=338
export const fieldSpan=o=>o.moon?2.14*o.moon.limit:mapSpan
export const fieldScale=(o,w,h)=>Math.min(w/(o.moon?fieldSpan(o):360),h/fieldSpan(o))
export function cartography(height){
 let surface,lastSite
 function terrain(moon,edge){
  const c=document.createElement('canvas');c.width=c.height=460
  const ctx=c.getContext('2d'),im=ctx.createImageData(460,460)
  for(let i=0;i<460;i++)for(let j=0;j<460;j++){
   const x=(i-230)*edge/230,z=(j-230)*edge/230,h=height(x,z),dx=height(x+1,z)-h,dz=height(x,z+1)-h
   const depth=moon?trapDepth(moon.site,x,z):0
   const m=Math.min(180,Math.max(22,72+h*(moon?.22:1.4)+114*(dx-.36*dz)))+(Math.floor(h/4)!==Math.floor((h+dx)/4)?17:0)
   im.data.set([m*.74-depth*13,m*.88+depth*9,m+depth*33,255],4*(i+j*460))
  }
  ctx.putImageData(im,0,0);return c
 }
 return (canvas,o,rover,goal,full=false,regional=false)=>{
  const edge=o.moon?.limit??230
  if(!surface||lastSite!==o.moon?.site){lastSite=o.moon?.site;surface=terrain(o.moon,edge)}
  let g=canvas.getContext('2d'),w=canvas.width,h=canvas.height
  const a=w/2,b=h/2,r=Math.min(w,h)/2-4
  let cx=full?0:rover.x,cz=full?10:rover.z
  let s=full?fieldScale(o,w,h):r/115
  const px=x=>a+(x-cx)*s,pz=z=>b+(z-cz)*s
  g.clearRect(0,0,w,h);g.save()
  if(!full){g.beginPath();g.arc(a,b,r,0,7);g.clip()}
  g.fillStyle='#0a111b';g.fillRect(0,0,w,h)
  g.globalAlpha=.82;g.drawImage(surface,px(-edge),pz(-edge),s*2*edge,s*2*edge);g.globalAlpha=1
  g.strokeStyle='#daeaff24';g.lineWidth=1
  const grid=o.moon&&full?250:50,d=o.moon?1250:250
  for(let i=-d;i<=d;i+=grid){g.beginPath();g.moveTo(px(i),0);g.lineTo(px(i),h);g.moveTo(0,pz(i));g.lineTo(w,pz(i));g.stroke()}
  if(o.moon){
   for(const road of o.civil?.roads||[]){
    g.strokeStyle='#95e8e4';g.lineWidth=full?2:3;g.beginPath()
    for(const p of road.track)g.lineTo(px(p.x),pz(p.z))
    g.stroke()
   }
   const mark=o.moon.target??-1
   goal=o.sites[mark]||{x:0,z:0,name:'Base camp'}
  }
  if(goal){
   g.strokeStyle='#ffbb59';g.setLineDash([7,7]);g.lineWidth=2;g.beginPath();g.moveTo(px(rover.x),pz(rover.z));g.lineTo(px(goal.x),pz(goal.z));g.stroke();g.setLineDash([])
  }
  for(const n of [0,1]){
   const v=vehicle(o,n)
   if(!(v.route>=0))continue
   const p=transit(v)
   g.fillStyle=g.strokeStyle=n?'#81dfff':'#68e9bf';g.lineWidth=2.5;g.beginPath()
   for(const t of legs(v))g.lineTo(px(t.x),pz(t.z))
   g.stroke();g.fillRect(px(p.x)-5,pz(p.z)-5,10,10)
  }
  for(let block of o.moon?[...o.buildings,...(o.layout?.items||[]).filter(b=>b.mobile)]:o.buildings){
   g.fillStyle='#dfebf8';g.fillRect(px(block.x)-3,pz(block.z)-3,7,7)
  }
  g.font='bold 20px SeleneLabel, Space, sans-serif';g.textAlign='center';g.fillStyle='#dce3ea'
  if(!full)g.fillText('N',a,30)
  const markers=o.moon?[{x:0,z:0,name:'Base camp',scanned:true},...o.sites]:
   [{x:0,z:0,name:'Hab 01',scanned:true},...o.sites,...ridge,north]
  for(let marker of markers){
   let x=px(marker.x),z=pz(marker.z),d=Math.hypot(x-a,z-b)
   if(!full&&d>r-19){
    if(marker!==goal&&!(marker.x===goal?.x&&marker.z===goal?.z||goal?.name==='Hab 01'&&marker.x===0))continue
    x=a+(x-a)/d*(r-19);z=b+(z-b)/d*(r-19)
   }
   g.fillStyle=ridge.includes(marker)?'#82daff':marker.x===0?'#b5e9ff':marker.scanned?'#6df3c4':'#ffb143'
   g.beginPath();g.arc(x,z,9,0,7);g.fill();g.strokeStyle='#0e171f';g.lineWidth=2;g.stroke()
   if(full&&(!regional||!o.sites.includes(marker))){
    g.textAlign=x>w*.64?'right':x<w*.3?'left':'center'
    const y=z>h*.7||marker===ridge[0]?z-21:z+32
    g.strokeStyle='#06101b';g.lineWidth=7;g.lineJoin='round';g.strokeText(marker.name,x,y);g.fillText(marker.name,x,y)
   }
  }
  g.save();g.translate(px(rover.x),pz(rover.z));g.rotate(-rover.yaw)
  g.fillStyle='#fff';g.lineWidth=3;g.strokeStyle='#07121e';g.beginPath()
  g.moveTo(16,0);g.lineTo(-10,10);g.lineTo(-5,0);g.lineTo(-10,-10);g.closePath();g.fill();g.stroke();g.restore()
  if(!full){g.strokeStyle='#ffffff9c';g.lineWidth=4;g.beginPath();g.arc(a,b,r,0,7);g.stroke()}
  else{g.fillStyle='white';g.textAlign='left';g.fillText('N ↑',21,34);g.fillRect(22,h-23,grid*s,3);g.fillText(grid+' m',22,h-34)}
  g.restore()
 }
}
// Three radar echoes. Tune to the return peaks and lock each one.
const echoes=[[23,71,40],[65,33,83],[46,76,16]]
const aligned=(i,level,value)=>Math.abs(echoes[i]?.[level]-value)<=4
// Recheck both the live signal and the vehicle at every press. Survey is
// the only operation that pays out kits, on the third valid lock.
export function lockReturn(o,scan,value,rover){
 const {i,level}=scan,f=o.sites[i]
 if(!f||f.scanned)return {reason:f?f.name+' • Already surveyed':'No beacon',close:true}
 if(!aligned(i,level,value))return {reason:'Centre the band on the tallest echo'}
 if(distance(f,rover)>12)return {reason:'Move within 12 m of the beacon',close:true}
 if(!running(o,'relay')||o.noLink)return {reason:'Restore the relay to lock the return'}
 if(++scan.level<3)return {done:false}
 return survey(o,i)?{done:true}:{reason:'Survey unavailable',close:true}
}
export function instrument(canvas,i,level,value){
 const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height
 c.clearRect(0,0,w,h);c.fillStyle='#0a1921';c.fillRect(0,0,w,h)
 c.strokeStyle='#9dddff22';c.lineWidth=1.4;c.beginPath()
 for(let x=0;x<w;x+=w/20){c.moveTo(x,0);c.lineTo(x,h)}
 for(let y=0;y<h;y+=h/6){c.moveTo(0,y);c.lineTo(w,y)}
 c.stroke()
 const peak=echoes[i][level]
 const x=w*value/100,match=aligned(i,level,value)
 c.strokeStyle='#81ddef';c.lineWidth=2.7;c.beginPath()
 for(let p=0;p<=w;p++){
  const t=p*100/w,q=peak-t
  const signal=.68*Math.exp(-q*q/21)+.22*Math.exp(-((t-(100-peak))**2)/36)
  c.lineTo(p,h*(.83-signal*(.94+.06*Math.cos(p))+.023*Math.sin(p*.71)+.02*Math.cos(p*.31+level)))
 }
 c.stroke();c.fillStyle=match?'#60eeac3c':'#f8ae413b';c.fillRect(x-w*.04,0,w*.08,h)
 c.fillStyle=match?'#62f1ba':'#ffb343';c.fillRect(x-2,0,4,h)
 return match
}
