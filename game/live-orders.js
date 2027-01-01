// Do not reserve stock or a seat just because a player is looking at it.
// Commands such as "Stop", "Take controls" and "Cancel last" depend on
// what the button meant when painted. Capture only those discrete facts,
// never a ticking counter, position, or whole copy of the colony.
import {distance,plans,placeCheck,readyToLand} from './occupation.js'
import {running} from './circuits.js'
import {transit,vehicle} from './fleet.js'
import {clearance,launchHold} from './industry.js'
import {available,manifests,roadHold} from './depot.js'
import {exclusion} from './quarry.js'
import {schedule} from './supply.js'
import {orders} from './robots.js'

function meaning(o,str,selected,board){
 const [name,arg,port]=str.split('.')
 if(name==='motors'&&port&&(arg==='enter'||arg==='watch'))selected=port
 const road=o.depot?.road,b=o.buildings[+arg],m=o.motors,v=m?.units[selected]
 switch(name){
  case 'arrival':{
   const p=o.supply
   if(arg==='add'){
    // A request can miss packing even while today's flight is still open.
    // Use the actual mass, bay and preparation rules from the manifest.
    const gate=p?.active?schedule(o,[...p.queue,{uid:-1,id:port,ready:null}]).get(-1):0
    return [gate,p?.sequence,!!o.noLink,board?.via,board?.due,board?.due==='shadow'&&Math.floor((o.t-191)/360)]
   }
   if(arg==='send')return [p?.rack.find(a=>a.uid===+port)?.via]
   break
  }
  case 'motors':
   if(arg==='loader'||arg==='charger')return [m?.[arg]]
   if(arg==='group')return [Object.values(m?.units||{}).some(u=>u.savedMode)]
   if(arg==='pallet')return [available(o)>0,o.sealOnce]
   if(['enter','auto','watch','charge','pause','tow','repeat'].includes(arg)){
    if(selected==='kite')return [selected,o.flight]
    if(selected==='grader')return [selected,o.civil?.jobs[0]]
    if(v)return [selected,v.trip,v.pod,v.repeat,v.recharge,v.mode==='hold',v.mode==='idle']
   }
   break
  case 'civil':
   if(arg==='cancel')return [o.civil.jobs.at(-1),!!o.civil.jobs.at(-1)?.elapsed]
   if(arg==='pause')return [o.civil.jobs[0],o.civil.held]
   if(arg==='route')return [o.civil.roads[+port]]
   if(['solar','water','battery'].includes(arg))return [o.civil.cert[+port]]
   break
  case 'toggle':return [o[arg]]
  case 'order':case 'repeatFlight':return [o[name]]
  case 'print':return [o.printing]
  case 'rule':return [vehicle(o,+arg)[port]]
  case 'power':if(arg==='switch')return [o.authority?.[port==='home'||port==='yard'?port:port+'On']];break
  case 'cell':if(arg==='refine')return [o.crack];break
  case 'line':if(['run','repeat','roll'].includes(arg))return [o.line?.[arg==='roll'?'rolling':arg]];break
  case 'repeat':return [o.quarry?.auto]
  case 'flight':return [o.flight]
  case 'tow':case 'cancelRoad':case 'go':case 'manual':case 'exchange':
  case 'roverstop':case 'roverauto':case 'ride':return [road,road?.leg,road?.robot,o.field]
  case 'send':return [o.bots?.[+arg]?.job]
  case 'seals':return [o.bots?.[+arg]?.services,!!o.bots?.[+arg]?.service]
  case 'careMode':return [o.bots?.[+arg]?.autoService]
  case 'remove':case 'undo':return [b,b?.previous]
  case 'walkline':case 'lay':case 'join':case 'cut':return [b,b?.[port],b?.[port+'Open']]
 }
 return []
}

function hold({s,cam,selected},str){
 const o=s.o,[name,arg,port]=str.split('.')
 if(name==='land'&&!readyToLand(s))return 'Restore battery, purifier and 5.5 kWh before landing'
 if(name==='send'&&!orders(o,+arg).some(a=>a.id===port&&!a.disabled))return 'This worker order is no longer available'
 if(name==='seals'&&o.bots?.[+arg]?.mode!=='dock')return 'Wait until the worker returns to the rack'
 if(name==='approve')return clearance(s)
 if(name==='reserve'&&!o.emergency)return 'No emergency packs left'
 if(name==='road'||name==='flight'){
  const why=name==='road'?roadHold(o,cam.rover):launchHold(o)
  if(why)return why
  if(available(o)<1)return 'Seal another ice pallet'
  if(!o.depot?.stock[arg])return (manifests[arg]?.[0]||'Exchange')+' rack empty'
 }
 if(name==='motors'&&arg==='tow'){
  const v=o.motors?.units[selected]
  if(!v||Math.abs(v.speed)>.4)return 'Stop before recovery'
  if(o.parts<1)return 'Need a kit for recovery'
 }
 if(name==='seals'&&o.parts<1)return 'Need a kit for service'
 if(name==='bore'&&o.sites[arg]?.well)return 'Bore already installed'
 if(name==='unit'||name==='cell'&&['skid','install'].includes(arg)){
  const kits=arg==='annex'?3:arg==='pad'&&o.civil?.pad?0:2
  if(o.parts<kits)return 'Need '+kits+' construction kits'
  if(arg!=='annex'&&!o.components)return 'Need a frame'
 }
 if(name==='add'&&o.parts<plans[arg]?.cost)return 'Need more kits'
 if(name==='recut'&&o.parts<3)return 'Need 3 kits for a new bench'
 if(name==='product'||name==='repeat'){
  const q=o.quarry
  if(q&&!q.bank&&!q.atMill&&!q.job&&!q.bed)return 'Open a fresh quarry bench'
 }
 if(name==='product'||name==='watch'){
  if(!o.quarry&&(!running(o,'relay')||o.noLink))return 'Reconnect the relay to open West cut'
  if(!o.quarry&&exclusion.some(([x,z,r])=>Math.hypot(cam.rover.x-x,cam.rover.z-z)<r+4))return 'Move rover clear of West cut'
  if(arg==='blanket'&&o.quarry?.layers>=3)return 'Thermal skirt complete'
 }
 return ''
}
export function orderGuards(context,notify){
 const buttons=new WeakMap()
 function rememberOrders(panel){
  const {s,selected,board}=context()
  if(!s?.o)return
  for(const b of panel.querySelectorAll('[data-do]')){
   const id=b.dataset.do
   buttons.set(b,{o:s.o,id,values:meaning(s.o,id,selected,board)})
  }
 }
 function checkOrder(b){
  const ctx=context(),o=ctx.s?.o,id=b.dataset.do,before=buttons.get(b)
  if(before){
   if(before.o!==o||before.id!==id)return false
   const values=meaning(o,id,ctx.selected,ctx.board)
   if(before.values.some((v,i)=>v!==values[i])||values.length!==before.values.length){
    notify('Order changed • Check the updated controls')
    return false
   }
  }
  const reason=o&&hold(ctx,id)
  if(reason){notify(reason);return false}
  return true
 }
 return {checkOrder,rememberOrders}
}

// Validate the actual footprint on every install. A vehicle may have arrived,
// a district may have claimed the ground or an automatic job spent the kits.
export function constructionHold(o,k,x,z,cam,height){
 const why=placeCheck(o,k,x,z,cam.rover,height)
 if(why)return why
 const r=plans[k].r
 const near=(p,size)=>p&&distance({x,z},p)<r+size
 if(['suit','overview'].includes(cam.mode)){
  const [u,v]=cam.getPosition()
  if(near({x:u,z:v},.6))return 'Move clear of the foundation'
 }
 for(const unit of Object.values(o.motors?.units||{}))if(near(unit,3.5))return 'Wait for the vehicle to clear'
 if(near(o.civil?.pose,3))return 'Grader in the way'
 if(o.bots?.some(b=>near(b,.6)))return 'Wait for the worker to clear'
 for(const n of [0,1]){
  const v=vehicle(o,n)
  if(o.sites[v.route]&&near(transit(v),2.6))return 'Wait for the crawler to clear'
 }
 return ''
}
