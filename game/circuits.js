// Radial distribution. The grid and Hab 01 have independent home runs.
// [] is a direct cable, null an empty reel. A released coupling keeps its route.
import {syncCable,powered,nodes,ports} from './flow.js'
export const channels=b=>b.busOnly||b.kind==='well'?[]:b.kind==='water'?['dc','pipe']:['dc']
export const connected=(b,k)=>b[k]!==null&&!b[k+'Open']
export const online=b=>(connected(b,'dc')||!!b.fed)&&(b.kind!=='water'||connected(b,'pipe'))
export const running=(o,k)=>o.buildings.reduce((n,b)=>n+Number(b.kind===k&&online(b)),0)
// The grid graph belongs to the colony. Stored energy belongs to the
// shift. Bind without putting a circular reference into the save.
const shifts=new WeakMap(),mounted=new WeakMap(),versions=new WeakMap()
export function bindCircuit(s){
 const o=s?.o
 if(!o)return
 shifts.set(o,s)
 if(o.flow&&(!versions.has(o)||versions.get(o)!==o.layout?.rev)){
  for(const b of o.buildings)mounted.set(b,o)
  versions.set(o,o.layout?.rev)
 }
}
function isolate(s,b,was){
 if(b.kind!=='battery'||was===online(b))return
 if(was){
  b.held=6*s.battery/s.cap
  s.battery=Math.max(0,s.battery-b.held);s.cap-=6
 }else{
  s.cap+=6;s.battery=Math.min(s.cap,s.battery+(b.held||0));delete b.held
 }
}
// A battery can have several paths to the bus. Cutting the last one
// isolates its share once. Reconnecting any one restores only that share.
export function refreshCircuit(o,changed,prior){
 const s=shifts.get(o)
 for(const b of o.buildings){
  if(o.moon||b.dc===undefined||!b.id)continue
  mounted.set(b,o)
  const was=b===changed?prior:online(b)
  if(arguments.length===1&&b.dc===null){
   // Layout undo restores recorded edges before rebuilding their sockets.
   const home=o.flow.links.find(e=>e.dc&&(e.from===b.id||e.to===b.id))
   if(home){
    b.dc=(home.to===b.id?home.points.slice().reverse():home.points).map(p=>p.slice())
    b.dcOpen=home.paused
   }
  }
  if(!connected(b,'dc')&&powered(o,b.id))b.fed=true
  else delete b.fed
  if(s&&s.o===o)isolate(s,b,was)
 }
 if(!running(o,'relay')&&o.buildings.some(b=>b.kind==='relay'))o.noLink=true
}
export const mast={kind:'solar',x:2,z:-12,yaw:-.27}
export function wire(b,auto=true){
 for(const k of channels(b))if(b[k]===undefined)b[k]=auto?[]:null
}
export function migrate(o){
 for(const b of o.buildings)wire(b)
}
// Offsets match the skid and array geometry. Both the terrain preview and
// EVA actions use the real receiver, even when the module has been rotated.
export function socket(b,k,out=false){
 const solar=b.kind==='solar',pipe=k==='pipe',a=b.yaw||0
 const u=pipe?0:solar?.232:out?.098:-.098
 const v=pipe?-1.228:solar?.983:b.kind==='battery'?1.079:b.kind==='relay'?.763:b.kind==='bench'?1.723:1.249
 const rise=pipe?.679:solar?out?.347:.233:.267
 return {x:b.x+u*Math.cos(a)+v*Math.sin(a),z:b.z-u*Math.sin(a)+v*Math.cos(a),rise}
}
export function path(b,k,points=b[k]||[]){
 const o=mounted.get(b)
 if(k==='dc'&&b.id&&o?.flow&&!o.moon){
  const pin=n=>ports(n).find(p=>p.mode==='power')
  const start=pin(b),end=pin(nodes(o).find(n=>n.id==='hub'))
  return [[start.x,start.z],...points,[end.x,end.z]]
 }
 const start=socket(b,k),end=k==='pipe'?{x:8.073,z:-.47}:socket(mast,k,true)
 return [[start.x,start.z],...points,[end.x,end.z]]
}
export function measure(b,k,points=b[k]||[]){
 const p=path(b,k,points),d=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
 const budget=Math.ceil(d(p[0],p.at(-1)))+(k==='pipe'?8:12)
 let length=0,error=''
 for(let i=1;i<p.length;i++){
  const span=d(p[i-1],p[i])
  length+=span
  if(p.length>2&&span<1.3)error='Keep stakes 1.3 m apart and clear of sockets.'
 }
 if(length>budget)error='Reel too short. Move the last stake closer or undo.'
 if(points.length>5||points.some(([x,z])=>!Number.isFinite(x+z)||Math.hypot(x,z)>45))error='Stay within the 45 m service area.'
 return {length,budget,error}
}
export function setLine(s,b,k,points,open=false,undo=false){
 if(s.o.moon||!s.o.buildings.includes(b)||!channels(b).includes(k))return false
 // The long-route tool permits more stakes. Already plotted paths must
 // remain releasable and repairable from the original service card.
 if(points!==null&&(!Array.isArray(points)||points.length>32||
   points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v)||Math.abs(v)>512))||
   points!==b[k]&&!undo&&measure(b,k,points).error))return false
 wire(b)
 const was=online(b)
 bindCircuit(s)
 if(!undo)b.previous={k,points:b[k],open:!!b[k+'Open']}
 else delete b.previous
 b[k]=points===null?null:points.map(p=>p.slice())
 b[k+'Open']=open
 if(k==='dc'&&s.o.flow&&b.id){
  syncCable(s.o,b)
  refreshCircuit(s.o,b,was)
 }else isolate(s,b,was)
 if(b.kind==='relay'&&!running(s.o,'relay'))s.o.noLink=true
 return true
}
export function undoLine(s,b){
 const u=b.previous
 return !!u&&setLine(s,b,u.k,u.points,u.open,true)
}
export function gaps(o){
 return o.buildings.flatMap((b,i)=>channels(b).filter(k=>!connected(b,k)&&!(k==='dc'&&b.fed)).map(k=>({b,i,k})))
}
export function reseat(s,b,k,x,z){
 const p=socket(b,k)
 if(connected(b,k)||!b[k]||!(Math.hypot(x-p.x,z-p.z)<=3.25))return false
 if(!setLine(s,b,k,b[k]))return false
 if(k==='pipe'&&!s.o.sealTest){
  s.o.sealTest=true;s.o.parts++
  return 'kit'
 }
 return true
}
