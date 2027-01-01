// A visitor can arrive in any order. IDs are commissioned once, and a
// rebuilt neighbour can take over a lesson when its original host is gone.
import {catalogue,allBuildings,byId} from './layout.js'
import {links,powered} from './flow.js'
import {itemName,recipes} from './recipes.js'
import {rider} from './tracer.js'
import {localHold} from './industry.js'
import {planWindow} from './supply.js'
import {assay,siteRecipe} from './ore.js'
export const posts=[
 ['home','Homes','home','Air & water','Two warm bunks, fresh air and water. The greenhouse just west of home feeds both watches.'],
 ['electrolysis','Waterworks','plant','Ice → air','Ice goes in. Oxygen feeds the bunks. Hydrogen goes to the iron furnace.'],
 ['tower','High grid','tower','Sun → power','The long cable keeps Frost Hollow working. Open it and check the mine.'],
 ['cut','Frost Hollow','miner','Ice → ridge','The landing map guessed. Take a reading and drill a core yourself.'],
 ['mre','Foundry','smelter','Soil → alloy','Hot soil gives up oxygen and alloy. Watch a load become metal, oxygen and slag.'],
 ['engine','Machine shop','assembly','Parts → engines','Stop the engine cell. Look at what piles up on its incoming lines.'],
 ['trade','Exchange','exchange','Ice → ingots','Turn off the local exchange. Each sale trades 1.2 kg of ice for two ingots.'],
 ['earth','Earth landing','port','Tern imports','Book a pod of controls. It shares a mass limit and a landing slot with other freight.'],
 ['kite','Cargo apron','pad','Kite shuttle','Send ice to the trading post. Kite brings two ingots back to this pad.'],
 ['pad','Spaceport','pad','Stages → orbit','Take the flight deck. Watch from the cab or open the designer between flights.'],
 ['warehouse','Motor pool','warehouse','Road freight','Take a seat in a live vehicle. C changes cameras. Hand the route back when you leave.']
].map(([key,title,kind,job,lesson])=>({key,title,kind,job,lesson}))
export const post=k=>posts.find(p=>p.key===k)
export function host(o,k){
 const p=post(k)
 if(!p||!o.visit)return
 return byId(o,o.visit.ids[k])||allBuildings(o).find(b=>b.kind===p.kind&&
  !(p.kind==='pad'&&b.id===o.visit.ids[k==='pad'?'kite':'pad']))
}
export function nearest(o,x,z){
 let best,dist=Infinity
 for(const p of posts){
  const b=host(o,p.key)
  if(!b)continue
  const r=Math.hypot(b.x-x,b.z-z)
  if(r<dist){dist=r;best=p}
 }
 return best
}
const link=(o,a,b,item)=>links(o).find(e=>e.from===o.visit.ids[a]&&e.to===o.visit.ids[b]&&e.mode!=='power'&&(!item||e.item===item))
const fix=(o,p)=>p.key==='tower'?links(o).find(e=>e.id===o.visit.feeder):p.key==='electrolysis'?link(o,'electrolysis','pipe'):null
const task=(title,text,id,label,alt='map',altName='Outposts')=>({title,text,id,label,alt,altName})
export function traceTask(o){
 const info=rider(o)
 if(!info)return
 const {t,line,node}=info
 const heading=t.hops.slice(-4).map(itemName).join(' → ')
 const lineState=line&&(line.paused?'Isolated':t.parcel?'On board · '+Math.round(t.parcel.u*100)+'%':'Waiting for next load · '+(line.why||'Check inlet'))
 const target=line&&byId(o,line.to)
 const progress=lineState&&[lineState,target&&'→ '+catalogue[target.kind].name].filter(Boolean).join(' ')
 const status=t.done||progress||[node.why, t.ahead>.0001?+t.ahead.toFixed(3)+' ahead':'Next batch'].filter(Boolean).join(' · ')
 if(!line&&node?.kind==='pad')return task(heading,(node.ship?.note||'Delivered to pad')+' · '+node.id,'ship.'+node.id,'Flight deck','rideEnd','Step off')
 return task(heading,(line?line.id+' / ':node?catalogue[node.kind]?.name+' / ':'')+status,'rideEnd','Step off',line?'edit.'+line.id+'.toggle':'map',line?line.paused?'Reconnect':'Pause line':'Outposts')
}
export function showMe(o,k){
 if(!o.visit||!post(k))return
 o.visit.lesson={key:k,flights:o.flights||0,returns:o.space?.landings||0,
  hauls:o.motors?.units?.hauler?.cycles||0,unloads:o.moon.returns||0,
  start:o.supply?.next||1,step:0}
}
export function lessonTask(o,cam){
 const v=o.visit,a=v.lesson,p=post(a?.key),[x,z]=cam.framing||cam.getPosition()
 if(!p){
  const spot=nearest(o,x,z)
  if(!spot)return task('Free exploration','Rebuild the neighbourhood or restore the original shift.','renew','Restore colony')
  const hint=cam.mode==='overview'?'Select a place, machine or line to inspect it. Use Pick nearby where routes overlap.':
   spot.key==='home'?'Step outside. Take a machine or follow a load. M jumps to any outpost.':'Ask the crew for a turn, or take over any machine.'
  return task(spot.title+'   /   '+spot.job,hint,'teach.'+spot.key,'Show me')
 }
 const k=p.key,b=host(o,k),e=fix(o,p)
 const issue=()=>task(p.title,'The original equipment is gone. Keep building or restore this visit.','map','Outposts','renew','Restore colony')
 if(!b)return issue()
 const play=(text,cmd,label)=>task(p.title+'   /   '+p.job,text,cmd,label,'leaveJob','Leave job')
 const done=text=>task(p.title+'   /   Back on shift',text,'map','Outposts','teach.'+k,'Try again')
 const toggle=l=>'edit.'+l.id+'.toggle'
 const q=(item)=>+(b.storage[item]||0).toFixed(2)
 const survey=()=>task(p.title,'The route has changed. Find both ends on the map or restore this visit.','map','Outposts','renew','Restore colony')
 const inspect=(text,unit=b)=>play(text,'locate.unit'+unit.id,'Inspect')
 // A new ride hands the objective to the load camera. Offer a real
 // dispatch or repair first. Don't mark a receipt merely for clicking.
 const ride=(line,reason,label)=>{
  if(!line)return survey()
  if(line.paused)return play('The line is isolated. Reconnect it to release the load.',toggle(line),'Reconnect')
  const src=byId(o,line.from)
  if(!line.packets.length&&src?.off)return play('Start the supplier before following a load.','powerunit.'+src.id,'Restart')
  return play(reason,'ride.'+line.id,label)
 }
 switch(k){
  case 'home':{
   const cmd='local.'+b.id+'.pack'
   if(b.off)return play('Suits sealed. The stores moved to the crew packs. Reopen both hoses together.',cmd,'Reopen cabin')
   if(!a.step)return play('Two bunks use 70 g of oxygen a minute. Pack the cabin to isolate it for maintenance.',cmd,'Pack supplies')
   const hose=link(o,'water','home')
   if(!hose)return survey()
   if(hose.paused){a.test=true;return play('The crew needs 195 mL a minute. The tank is ready but the water hose is shut.',toggle(hose),'Latch water')}
   if(!a.test)return play('Cabin back online. Isolate just the water hose and watch the reserve. Air stays on.',toggle(hose),'Close water')
   return done(q('water')+' L aboard. If the level falls with the valve open, check ice and power at the water station.')
  }
  case 'trade':{
   const cmd='local.'+b.id+'.trade'
   if(b.off)return play(q('ice')+' kg banked. The belt still delivers, but the counter holds ice until you reopen.',cmd,'Resume sales')
   if(!a.step)return play(p.lesson,cmd,'Hold belt sales')
   const sell=q('ice')>=1.2
   return ride(sell?link(o,'trade','warehouse'):link(o,'warehouse','trade'),
    sell?'Two ingots per sale. Make room in the warehouse if the counter backs up.':q('ice')+' / 1.2 kg at the counter. Trace the next lot from the cold store.','Follow '+(sell?'ingots':'ice'))
  }
  case 'engine':{
   const cmd='powerunit.'+b.id
   if(b.off)return play(q('drives')+'/2 servos, '+q('wire')+'/3 wire, '+q('ceramic')+'/2 ceramics, '+q('seals')+'/2 seals. Restart the cell.',cmd,'Restart cell')
   if(!a.step)return play(p.lesson,cmd,'Stop cell')
   const missing=Object.entries(recipes.engine.inputs).find(([item,n])=>q(item)<n)?.[0]
   const line=missing?links(o).find(l=>l.to===b.id&&l.item===missing):link(o,'engine','stage')
   return ride(line,missing?'The next engine needs '+itemName(missing).toLowerCase()+'. Trace that inlet to spot the shortfall.':'With all four inputs, an engine takes 22 seconds at full power. Follow it to the stage cell.','Follow '+itemName(missing||'engine'))
  }
  case 'electrolysis':case 'tower':{
   if(!e)return issue()
   const grid=k==='tower',mine=host(o,'cut')
   if(e.paused)return play(grid?(mine&&powered(o,mine.id)?'Another feeder still powers the cutter.':'The cutter lost power. Field solar cannot help in permanent shadow.')+' Restore the trunk.':
     q('oxygen')+' kg O₂ here. The outlet is shut. The crew can breathe stored oxygen until you reconnect.',toggle(e),'Reconnect '+e.id)
   if(!a.step)return play(grid?p.lesson:'45 g ice gives 40 g oxygen and 5 g hydrogen. Close the oxygen outlet to test the reserve.',toggle(e),'Isolate')
   if(grid)return ride(links(o).find(l=>l.id===v.trunk),'Power travels east, ice travels west. Follow a load back along the valley.','Ride the belt')
   return ride(e,'The pipe feeds the habitat. If both ends stall, check the hydrogen line to the furnace too.','Ride the pipe')
  }
  case 'mre':{
   const l=link(o,'dig','mre')
   if(!l)return issue()
   const batch=siteRecipe(o,recipes.mre,b.soilGrade)
   if(l.paused)return play(q('soil')+' kg in the furnace. Below '+batch.inputs.soil.toFixed(1)+' kg it cannot pour another ingot.',toggle(l),'Reconnect')
   const vent=byId(o,v.ids.oxygenBank),bank=byId(o,v.ids.tailings)
   if(vent?.overflow?.vent!==undefined&&bank?.overflow?.stack!==undefined){
    if(a.view==='oxygenBank')return play('The pipe keeps 24 kg. Excess O₂ escapes in pulses after the downstream tank fills. Vented '+(vent.released?.oxygen||0).toFixed(1)+' kg.','outletView.tailings','Visit slag store')
    if(a.view==='tailings')return play('The warehouse keeps 240 kg of slag. The stacker has banked '+((bank.released?.slag||0)/1000).toFixed(2)+' t as fill.','outletView.mre','Back to furnace')
    if(!a.view&&!a.step)return play('Each ingot frees '+batch.outputs.oxygen.toFixed(1)+' kg of O₂. Visit the relief pipe and the slag store before testing the ore supply.','outletView.oxygenBank','Visit O₂ vent')
   }
   if(!a.step)return play('Stop the drill belt. The furnace can keep working through its buffer.',toggle(l),'Isolate ore')
   return ride(l,'One pour makes an ingot, '+batch.outputs.oxygen.toFixed(1)+' kg oxygen and slag. All three need room.','Ride the ore')
  }
  case 'cut':{
   const r=cam.rover,g=o.sites[0]
   if(o.moon.returns>a.unloads)return done('Ice delivered. The crawlers make this same trip while you build. Check the cold store.')
   if(o.cargo){
    if(cam.mode!=='drive')return play(o.cargo+' kg in the hold. Get back in the rover to unload.','ride','Take wheel')
    if(Math.hypot(r.x,r.z)<=16||o.layout.items.some(t=>['rack','warehouse'].includes(t.kind)&&Math.hypot(t.x-r.x,t.z-r.z)<14))
     return play('Brake with Space. Store the core here or cache it at camp.','sample.deposit','Unload ice')
    const ice=assay(o,g.x,g.z,'miner')
    return play((ice.drilled?ice.grade+'% ice · ':'')+o.cargo+' kg aboard. Climb out of the dark. F for lamps, C for the cab.','go.-1','Drive home')
   }
   if(cam.mode!=='drive'||Math.hypot(r.x-g.x,r.z-g.z)>16)
    return play('Drive to the bore. WASD takes the wheel. F turns on the lamps.','go.0','Drive to beacon')
   const grade=assay(o,r.x,r.z,'miner')
   return play(grade.surveyed?'Survey '+grade.low+'–'+grade.high+'% ice. Brake with Space and cut a sample.':p.lesson,grade.surveyed?'sample.core':'sample.scan',grade.surveyed?'Drill core':'Survey')
  }
  case 'earth':{
   const s=o.supply,book='local.'+b.id+'.electronics'
   const mine=t=>t.uid>=a.start&&t.id==='electronics'&&!t.rule&&t.port===b.id
   const pod=s?.queue.find(mine)
   if(!s||!a.step){
    if(!pod&&s?.queue.length>=6)return play('The manifest is full. Watch Tern clear the next window, then book controls.','arrival.watch','Watch Tern')
    return play('Order four controls, 4 kg total. Local production covers us between flights.',book,'Order controls')
   }
   if(pod){
    const w=planWindow(o)
    if(o.noLink)return inspect('Restore relay power so Earth can acknowledge this order.',byId(o,v.ids.relay)||b)
    return play((w.delay[pod.uid]||w.kg+'/'+w.limit+' kg booked')+' · next window in '+Math.ceil(s.gate-o.t)+' s.','arrival.watch','Track Tern')
   }
   if(s.flight&&!s.flight.unloaded&&s.flight.items.some(mine))
    return play(s.flight.down?'Touchdown. Watch the cargo doors open.':'Controls inbound. '+Math.ceil(s.flight.arrival-o.t)+' s to touchdown.','arrival.watch','Watch landing')
   if(s.rack.some(mine))return inspect('Pod held. Clear the controls rack or connect an outlet.')
   if(v.avenues){
    const robot=o.bots.find(t=>t.job==='electronics'||t.parcel?.item==='electronics')
    return robot?play('Controls landed. '+robot.name+' carries them to storage, one at a time.','locate.'+robot.name,'Find '+robot.name):
      inspect('The controls have landed. Assign a worker to collect them or pick up a case here.')
   }
   return ride(link(o,'earth','warehouse','electronics'),'Follow controls from the landing site to reserve storage. A full store stalls unloading.','Follow controls')
  }
  case 'kite':{
   if(o.flights>a.flights)return done('The hopper is back. Check the pad outlet for ingots before the next run.')
   if(o.flight)return play(o.flight.hold|| (o.flight.metal?'Two ingots aboard. Track the braking burn.':'At the exchange, 1.2 kg ice buys two ingots.'),'kiteCam','Follow Kite')
   const why=localHold(o,b)
   return why?inspect(why+' · '+q('ice')+' kg ice and '+q('propellant')+' kg fuel here. Check the feeds.'):
    play('Spend 9 kg fuel to trade 1.2 kg of ice. Watch the return burn.','courier.'+b.id,'Send Kite')
  }
  case 'pad':{
   const ship=b.ship,f=ship?.flight
   if(o.space?.landings>a.returns)return done('Contact. Recoverable hardware comes back, burned propellant does not. Compare the next stack.')
   const text=f?.phase==='failed'?f.why+' Recover the wreck before stacking again.':
    f?.phase==='descent'?'Watch vertical speed as the legs approach the pad. Burning too soon spends the landing reserve.':
    f?'Check horizontal speed and remaining propellant. Orbit needs speed across the surface.':
    ship?.order?ship.note+'. Check the tank feed or dispatch a tender.':p.lesson
   return play(text,'ship.'+b.id,f?'Flight deck':'Design a ship')
  }
  case 'warehouse':{
   const h=o.motors?.units?.hauler
   if(!h)return issue()
   if(h.cycles>a.hauls)return done('The soil bank received a load. If the hauler runs dry, check the excavator at the borrow pit.')
   return play('Ride AH-01 to the hopper. R takes the wheel, C changes view. Press R again to return control.','motors.watch.hauler','Ride hauler')
  }
 }
}

export function postGrid(o){
 const active=o.visit.lesson?.key
 const lanes=[[links(o).find(l=>l.id===o.visit.trunk),'Ice'],[link(o,'dig','mre'),'Soil'],[link(o,'mre','frame'),'Ingot'],[link(o,'stage','pad')||link(o,'stage','dispatch'),'Stage']]
 const rides=lanes.filter(([l])=>l).map(([l,title])=>'<button data-do="ride.'+l.id+'" title="'+(l.packets.length?'Ride a live load':'Board the next load')+'">'+title+'</button>').join('')
 return '<div class="outpost-heading"><strong>Meridian · '+(o.visit.avenues?'3.1':o.visit.ids.garden?'3.0':o.visit.ids.westDrill?'2.9.1':'2.9')+'</strong><button data-do="renew">Restore colony</button></div>'+(rides?'<div class="ride-strip"><strong>Ride</strong>'+rides+'</div>':'')+'<div class="outposts">'+posts.map((p,i)=>{
  const b=host(o,p.key)
  return '<button data-do="jumpPost.'+p.key+'" '+(!b?'disabled':'')+' aria-pressed="'+(p.key===active)+'"><small>'+String(i+1).padStart(2,'0')+' &nbsp; '+(b?p.job:'Dismantled')+'</small><b>'+p.title+'</b></button>'
 }).join('')+'</div>'
}
