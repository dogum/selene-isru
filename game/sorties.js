// Optional EVA contracts. Target proximity is measured in the horizontal plane.
// The station keeps consuming resources during each trip.
export const trips=[
 {name:'Lander salvage',from:[30,-16.5,'Argo lift'],to:[2.4,2.9,'Plant socket'],item:'spare cell',reward:'Add 3 kWh of storage',note:'The lander has a charged service cell we can put on the grid.'},
 {name:'Polar alignment',from:[-8.9,20.7,'Workshop'],to:[-11,-9.9,'West mast'],item:'tracking head',reward:'Recover 1.5 kW during shadow',note:'Route a remote ridge feed through the west mast before the next crossing.'},
 {name:'The first sample',from:[-12.5,3.8,'Harvester'],to:[10.1,5.1,'Hab 01 hatch'],item:'core sample',reward:'Release 2 research kits',note:'Park needs a sealed sample to calibrate the crew lab.'}
]
export function progress(o){
 if(!o.eva)o.eva={done:[],id:-1,carry:false}
 return o.eva
}
export function destination(o){
 const e=progress(o),t=trips[e.id]
 return t&&(e.carry?t.to:t.from)
}
export function takeTrip(o,i){
 if(!o.crew||!trips[i]||progress(o).done.includes(i)||o.eva.id!==-1)return false
 o.eva.id=i;return true
}
export function deliver(s,x,z){
 const o=s.o,e=progress(o),target=destination(o)
 if(!target||Math.hypot(x-target[0],z-target[1])>3.6)return false
 if(!e.carry){e.carry=true;return 'picked'}
 if(e.id===0){s.cap+=3;s.battery+=3}
 if(e.id===1)o.ridgeFeed=true
 if(e.id===2)o.parts+=2
 e.done.push(e.id);e.carry=false;e.id=-1
 return 'done'
}
export function heading(camera,x,z){
 const a=Math.atan2(x-camera.position.x,z-camera.position.z)
 const v=camera.matrixWorld.elements
 let yaw=Math.atan2(-v[8],-v[10])-a
 return ['Ahead','Ahead right','Right','Behind right','Behind','Behind left','Left','Ahead left'][(Math.round(yaw*4/Math.PI)+8)%8]
}
