// Radial distribution. The grid and Hab 01 have independent home runs.
// [] is a direct cable, null an empty reel. A released coupling keeps its route.
export const channels=b=>b.kind==='well'?[]:b.kind==='water'?['dc','pipe']:['dc']
export const connected=(b,k)=>b[k]!==null&&!b[k+'Open']
export const online=b=>connected(b,'dc')&&(b.kind!=='water'||connected(b,'pipe'))
export const running=(o,k)=>o.buildings.reduce((n,b)=>n+Number(b.kind===k&&online(b)),0)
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
 if(!s.o.buildings.includes(b)||!channels(b).includes(k))return false
 if(points!==null&&(!Array.isArray(points)||measure(b,k,points).error))return false
 wire(b)
 const was=online(b)
 if(!undo)b.previous={k,points:b[k],open:!!b[k+'Open']}
 else delete b.previous
 b[k]=points===null?null:points.map(p=>p.slice())
 b[k+'Open']=open
 if(b.kind==='battery'&&was!==online(b)){
  // Isolate the skid at the shared state of charge. Return exactly its
  // remaining energy on reconnection, even across a save or a sunrise.
  if(was){
   b.held=6*s.battery/s.cap
   s.battery=Math.max(0,s.battery-b.held);s.cap-=6
  }else{
   s.cap+=6;s.battery=Math.min(s.cap,s.battery+(b.held||0));delete b.held
  }
 }
 if(b.kind==='relay'&&!running(s.o,'relay'))s.o.noLink=true
 return true
}
export function undoLine(s,b){
 const u=b.previous
 return !!u&&setLine(s,b,u.k,u.points,u.open,true)
}
export function gaps(o){
 return o.buildings.flatMap((b,i)=>channels(b).filter(k=>!connected(b,k)).map(k=>({b,i,k})))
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
