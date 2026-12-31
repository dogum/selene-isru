// A mixed conveyor has a single set of pitches. Each product still keeps
// its own receipts, port filter, line controls, tracer and paid motor time.
// Derive membership from geometry so editing one destination splits it off.
export function conveyorGroups(lines){
 const groups=new Map(),members=new Map()
 for(const e of lines){
  if(e.mode!=='belt'||!e.grounded||!e.deck)continue
  const key=JSON.stringify([e.from,e.to,e.tier,e.deck])
  if(!groups.has(key))groups.set(key,[])
  groups.get(key).push(e)
 }
 for(const [key,group] of groups){
  if(group.length===1){groups.delete(key);continue}
  for(const e of group)members.set(e,group)
 }
 return {groups,members}
}
export function advanceLane(group,count,step){
 // Sort by position before moving. A blocked leading parcel holds all
 // following parcels, regardless of the item requested by the receiver.
 const queue=[]
 for(const e of group)for(const p of e.packets)queue.push({p,e})
 if(!queue.length)return
 queue.sort((a,b)=>b.p.u-a.p.u)
 let limit=1
 for(const {p,e} of queue){
  p.u=Math.min(limit,p.u+step*e.rate)
  limit=Math.max(0,p.u-1/count)
 }
}
export function entryClear(group,count){
 if(!group)return true
 for(const e of group)if(e.packets.length&&e.packets.at(-1).u<1/count-1e-9)return false
 return true
}
