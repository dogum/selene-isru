// Expedition thermal pack. The drive bus stays independent for a safe return.
export const ridge=[
 {name:'Faraday Array',x:-142,z:-89,r:2.2},
 {name:'Sun Gate',x:-82,z:-55,r:1.4}
]
export const capacity=320
export const modes=[
 {title:'Surface log',cost:65,reward:'Recover 3 workshop kits'},
 {title:'Deep archive',cost:200,reward:'Raise all bore yields by 25%'}
]
export const range=(r,p)=>Math.hypot(r.x-p.x,r.z-p.z)
export const near=(r,i)=>range(r,ridge[i])<13&&Math.abs(r.speed)<.25
export const terminal={x:-140.2,z:-87.4}
export function startField(o,r,base){
 if(!o.crew||o.field||o.cargo||o.depot?.road||o.hauling||range(r,base)>20||Math.abs(r.speed)>.25||o.eva?.id>=0)return false
 o.field={wh:capacity,km:r.km,payload:null,swaps:0,done:false}
 return true
}
export function drain(o,r,height){
 const f=o.field
 if(!f||f.done||f.payload!==null)return
 const y=height(r.x,r.z)
 // 3.31 kJ of stabilization and refrigeration per metre of traverse.
 const cost=Math.max(0,r.km-f.km)*920+.75*Math.max(0,y-(f.y??y))
 f.wh=Math.max(0,f.wh-cost)
 f.km=r.km;f.y=y
}
export function swap(o,r){
 const f=o.field
 if(!f||f.payload!==null||!near(r,1)||f.wh>=capacity)return false
 f.wh=capacity;f.swaps++
 return true
}
export function aimAt(r){
 // Azimuth clockwise from north, elevation to the east relay head.
 const dx=2-r.x,dz=-12-r.z
 return [Math.round((Math.atan2(dx,-dz)*180/Math.PI+360)%360),Math.round(Math.atan2(r.rise,Math.hypot(dx,dz))*180/Math.PI*10)/10]
}
export function strength(target,az,el){
 const da=((az-target[0]+540)%360)-180
 return Math.round(100*Math.exp(-((da/13)**2+((el-target[1])/2.2)**2)))
}
export function capture(o,r,pos,signal,id){
 const f=o.field,m=modes[id]
 if(!f||!m||f.payload!==null||f.wh<m.cost||!near(r,0)||!(signal>=90)||!(range(pos,terminal)<=3.8))return false
 f.wh-=m.cost;f.payload=id;return true
}
export function fileReport(o,r,base){
 const f=o.field
 if(!f||f.done||f.payload===null||range(r,base)>19||Math.abs(r.speed)>.25)return false
 f.done=true
 if(f.payload===0)o.parts+=3
 else o.deepCore=true
 return true
}
export const yieldRate=(o,f)=>.0032*f.grade*(o.deepCore?1.25:1)
