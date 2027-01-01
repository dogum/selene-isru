// Chapters 6–7. Orders are issued against the same kit stores, trucks,
// thermal rack and flight manifest as free play. Reading a goal never books work.
import {channels,connected,running} from './circuits.js'
import {launchHold,clearance,approve} from './industry.js'
import {record,windowAt} from './occupation.js'
import {regionCommand} from './region.js'
import {thermalStatus} from './lunar-economy.js'
import {stock} from './districts.js'
import {design,schedule} from './civil.js'
import {planning,request,assign} from './supply.js'
import {available} from './depot.js'
import {availableStock} from './factory-cost.js'
import {frame,relay,unit,cellLine} from './mid-story.js'

const job=(id,target,label,why,hint,action,progress)=>({
 id,target,label,why,hint,...(typeof action==='string'?{cmd:action}:{run:action}),progress
})
const order=(fn,message)=>s=>fn(s)?message:'Conditions changed. Check the order again.'
const field=(index,cmd,message)=>s=>regionCommand(s.o,index,cmd,record)||message
const established=d=>d.status==='running'||d.status==='paused'||d.status==='depleted'
const worksite=d=>established(d)||d.status==='building'
const ticking=v=>v.mode==='auto'||v.mode==='manual'

// Production must really draw power in darkness. A self-powered outpost is
// just as valid as a home plant, including one built before the night run.
export function lateTick(s){
 const o=s.o,f=s.story?.flags
 if(!f||f.darkFactory||s.story.chapter!==6||o?.crew!==4||s.shade<.9)return
 if(o.fabricatorKW||o.refineryKW||o.packRate||o.printRate||
  o.region?.districts.some(d=>d.items.some(a=>a.kind==='plant'&&a.state==='active'&&a.kw>0)))f.darkFactory=true
}

function utilities(o){
 if(!o.buildings.some(b=>b.kind==='water'))return parts(o,2)||job('restoreWater','hab','Supply drinking water','Replace the crew’s water feed.','A clean hose would be nice.','add.water')
 if(!running(o,'relay'))return relay(o)
 for(const k of ['water','battery','solar']){
  if(running(o,k))continue
  const i=o.buildings.findIndex(b=>b.kind===k)
  if(i<0)continue
  const b=o.buildings[i],line=channels(b).find(a=>!connected(b,a))
  if(line)return job('repair'+i+line,'built'+i,'Reconnect '+(line==='pipe'?'hose':k+' power'),'The crew needs a working water and power loop.','Try the coupling on the skid.','site:join:'+i+':'+line)
 }
 if(o.hold&&o.route>=0&&o.raw<2.7&&o.region?.mode!=='plant')
  return job('resumeFreight','crawler0','Resume the crawler','The fuel cell needs a steady supply of ice.','The crawler is still on hold. Give it the road.','site:crawler:0:run')
 if(o.policy==='industry'&&o.interrupted&&o.shadow)return job('balance','hab','Protect the night shift','Let local batteries run the field. Keep the habitat on first call.','We like a warm floor more than an extra frame.','site:policy:balanced')
 const m=o.motors
 if(!m)return
 if(!m.loader||!m.charger)return job('restoreBay','UT-01',m.loader?'Restart chargers':'Restart loaders','No truck leaves the apron with this switch open.','Lights out on the arms. Try the breakers.','site:motor:utility:'+(m.loader?'charger':'loader'))
 for(const [k,id] of [['utility','UT-01'],['tanker','WT-01']]){
  const v=m.units[k]
  if(v.mode==='hold'&&(v.trip||v.goods||v.pod))return job('restart'+k,id,'Resume '+id,'Cargo is still assigned to this truck.','No use leaving it out there.','site:motor:'+k+':dispatch')
 }
}

function parts(o,n){
 if(o.parts>=n)return
 if(!o.printing)return job('startPrinter','bench','Print construction kits','We need '+n+' kits. The workshop can make them on site.','Use the printer. It gets the spare watts.','site:on:printing')
 return job('print'+n,'bench','Run the printer','Workshop · '+o.parts+' of '+n+' kits. Daylight powers the print head.','Keep the printer on. It picks up again at sunrise.','pace',(o.parts+o.print)/n)
}
// Use an existing site and its actual freight lane. A player who builds at
// another beacon never has to come back and repeat the same work here.
function fieldOrder(o,n){
 const districts=o.region?.districts||o.sites.map((p,index)=>({id:'field'+index,index,name:p.name,status:p.scanned?'surveyed':'unknown'}))
 const live=districts.filter(worksite)
 const d=live.find(a=>a.status!=='depleted'&&(a.status==='paused'||!o.region.lanes[a.id].auto||!a.maintenance))
 if(d){
  const lane=o.region.lanes[d.id]
  if(d.status==='paused')return job('restart'+d.id,d.id,'Restart '+d.name,'The district is on hold.','The plant can run off its own battery. Resume the shift.',field(d.index,'resume','Shift resumed'))
  if(!lane.auto)return job('haul'+d.id,d.id,'Route the tanker','WT-01 brings home 80 L per trip. UT-01 carries service kits out.','Give them a standing order. Nobody likes the empty drive home.',field(d.index,'auto','Automatic freight assigned'))
  return job('service'+d.id,d.id,'Assign filter service','A worker can change filters before the water line stalls.','The filters are good for 300 litres. A kit buys another 300.',field(d.index,'service','Automatic service assigned'))
 }
 if(live.filter(a=>a.status!=='depleted').length>=n||live.length===districts.length)return
 const site=districts.find(a=>a.status==='surveyed')||districts.find(a=>a.status==='surveying')||districts.find(a=>a.status==='unknown')
 if(!site)return
 const {index:i,id,name}=site
 if(site.status==='unknown')return job('scan'+id,id,'Survey '+name,'Find another ice seam for the water network.','Send the beacon’s survey unit. We can stay warm.',field(i,'survey','Survey started'))
 if(site.status==='surveying')return job('sample'+id,id,'Follow the survey','The probe is measuring the ice fraction at '+name+'.','A few metres of core should do it.','pace',site.items[0].progress)
 return parts(o,4)||job('build'+id,id,'Build at '+name,'Send four kits for a solar plant, drill, still and tank.','UT-01 carries the hardware. The field worker bolts it down.',field(i,'start',name+' · four skids ordered'))
}
function freight(o){
 const u=o.motors?.units.utility,p=o.region
 const pending=p.queue.find(j=>j.kind==='utility')
 if(pending&&o.parts<pending.amount&&!u?.trip)return parts(o,pending.amount)
 const building=p.districts.find(d=>d.status==='building')
 if(building){
  if(u?.trip&&u.trip.site===building.id)return job('skids'+building.id,'UT-01','Follow the kit truck','UT-01 is carrying four skids to '+building.name+'.','Watch the service rack by the beacon.','pace')
  return job('rig'+building.id,building.id,'Commission '+building.name,building.built+' of 4 skids online. The worker builds on delivery.','Four kits fit on one truck. The solar skid goes in first.','pace',building.built/4)
 }
}
function ridge(s,cam){
 const o=s.o,a=o.authority
 if(!a?.hub)return parts(o,2)||job('substation','hab','Give the grid a second feed','A substation banks 8 kWh from a separate generator.','Choose space for a substation and a generator. Two kits for the first part.','add.tower')
 if(!a.solar&&!a.fission)return parts(o,3)||(!availableStock(o,'frames')&&frame(s,cam))||job('ridgeSolar','powerhub','Keep power coming after dusk','Supply the substation with solar or a reactor.','Three kits and a frame buy ridge solar. A reactor works through the night.','add.farm')
 if(!a.home)return job('eastHome','powerhub','Connect the habitat','Close the feeder from the ridge to the valley.','Try the home breaker.','site:grid:switch:home')
 if(!(a.solarOn||a.fissionOn))return job('eastOn','powerhub','Start the generator','East Ridge has no live supply.','The substation is on. The generator isn’t.','site:grid:switch:'+(a.solar?'solar':'fission'))
}

function nightGoal(s,cam){
 const o=s.o,p=o.region,w=p?.watch,f=s.story.flags
 const restore=utilities(o)
 if(restore)return restore
 if(!o.refinery)return parts(o,2)||(!availableStock(o,'frames')&&frame(s,cam))||unit('refinery')
 if(s.cap<7)return parts(o,2)||job('transferReserve','hab','Store the landing reserve','A crew transfer needs 7 kWh on the home bus.','The panels carried us through night one. Now we need room to store that power.','add.battery')
 if(!o.annex)return parts(o,3)||job('annex','hab','Sleep four crew','An annex adds two bunks for three kits.','No more sleeping in shifts. Well, fewer shifts.','add.annex')
 if(!o.cell&&!availableStock(o,'drives'))return cellLine(s,cam)
 if(!o.cell)return (!availableStock(o,'frames')&&frame(s,cam))||job('stack','yard','Power the night shift','A fuel cell draws from Kite’s tanks. One frame and a servo.','It makes drinking water too. Neat trick.','add.cell')
 if(o.cell.mode==='off'||o.cell.mode==='backup'&&o.cell.history.length&&!o.cell.badge)return job('arm','stack','Arm night backup','Burn stored propellant only when the ridge blocks the sun.','Leave the fuel cell on night duty.','site:cell:night')
 if(!o.crack&&o.fuel<9)return job('topUp','yard','Refill the tanks','Make enough propellant to cover a full shadow.','Run the electrolyser while the lights are on.','site:on:crack')
 if(!o.printing&&o.parts<8)return parts(o,8)
 const project=cellLine(s,cam,true)
 if(project)return project
 const sky=windowAt(o.t)
 if(o.crew<4&&!o.rotation&&!clearance(s)&&sky.left>33)return job('rotation','annex','Land the second watch','Imani and Costa are ready. Two more people double the air and water load.','Get them down before dusk. We’ll keep the kettle on.',order(approve,'Second watch inbound'))
 const fieldWork=fieldOrder(o,1)
 if(fieldWork)return fieldWork
 if(o.crew<4){
  if(o.rotation)return job('arrival','annex','Follow the transfer','Second watch inbound · '+Math.ceil(o.rotation)+' s to docking.','Keep the grid steady until they’re aboard.','pace',1-o.rotation/32)
  const why=clearance(s)||'Too close to dusk for a safe approach'
  return job('clearance','annex','Prepare the landing',why+'. The crew needs 32 seconds of daylight.','Leave life support on first call. We’ll catch the next window.','pace')
 }
 if(o.cell.badge&&!o.cell.name)return job('dedication','hab','Name your colony','Four people and a full shadow. This place has earned a name.','Anything but Hab 01. Please.','nameColony')
 if(p?.received>=40&&!w?.active&&!w?.wins)return job('thermal','apron-0','Begin three shadows','Heat 40 L cassettes for the airlock, crew quarters and shelter.','Each dawn counts if the lining was warm and everyone kept breathing.',field(0,'begin','Night watch started'))
 if(w?.active&&w.mode!=='bank'&&(w.streak||w.attempts||w.mode==='holdHeat'||thermalStatus(p).ready>=w.target))return job('bankHeat','thermal-0','Bank spare heat','Fill spare cassettes in daylight. Each night needs one more than the last.','The water is already here. Give it somewhere to go.',field(0,'bank','Heat storage on automatic'))
 if(p?.mode!=='reserve'&&!w?.wins)return job('keepHeat','apron-0','Reserve water for heat','Keep the 80 L tanker loads intact. The crew can drink from the purifier.','One cup short and the last cassette won’t fill.',field(0,'reserve','Heat reserve protected'))
 // Two automatic field services can consume kits faster than a single
 // printer makes them. Reserve the power parts before the second seam.
 if(w?.active&&w.mode==='bank'&&(o.authority?.solar||o.authority?.fission)){
  const expand=fieldOrder(o,2)
  if(expand)return expand
 }
 const freightJob=freight(o)
 if(freightJob)return freightJob
 if(!p?.received){
  const tanker=o.motors.units.tanker,d=p.districts.find(a=>a.status==='running')||p.districts[0]
  if(tanker.trip)return job('returnWater','WT-01','Follow WT-01','Bring 80 L to the apron for the thermal lining.','The tanker loads at the field tank and unloads at home.','pace')
  return job('fieldWater',d.id,'Run the water plant',Math.floor(stock(d,'water'))+' of 80 L for the first trip. The tanker leaves automatically.','Look for ice moving through the still.','pace',Math.min(1,stock(d,'water')/80))
 }
 // The first full night tests the fuel cell. Then give the grid another
 // independent source for the two higher heat loads.
 if(w?.attempts){
  const source=ridge(s,cam)
  if(source)return source
 }
 if(w?.streak>=2&&o.authority?.hub&&!o.authority.yard&&o.refinery&&o.crack&&!o.refineryKW&&o.fuel<4.5)
  return job('eastRefinery','powerhub','Switch the refinery to East Ridge','Give the fuel plant its own feeder. Keep the valley grid free for shelter heat.','One less load on the bus when we lock the doors.','site:grid:switch:yard')
 if(w?.wins&&o.cell.name&&f.darkFactory)return null
 if(!w?.active){
  if(!f.darkFactory&&p.districts.every(d=>d.status!=='running'||d.issue==='full')&&p.mode!=='plant')
   return job('fieldFeed','apron-0','Feed the refinery','Clear the apron for a fresh night delivery.','No sense running the still into a full tank.',field(0,'plant','Bulk feed connected'))
  return job('darkRun',f.darkFactory?'stack':p.districts.find(a=>a.status==='running')?.id||'hab','Run the night shift',f.darkFactory?'Keep all four aboard and life support on through dawn.':'Run a plant on stored power in deep shadow.','The field still has its own battery. Let it work after dusk.','pace')
 }
 const status=thermalStatus(p),n=w.streak+1
 if(w.dark)return job('dawn'+n,'thermal-0','Run to dawn',w.counting?w.name+' · '+w.used+' / '+w.target+' cassettes fitted. '+Math.ceil(sky.left)+' s to dawn.':'Partial night. The first full test starts next dusk.',w.used<w.target?'We came up short. The rack keeps spare heat for another try.':'The lining is holding. Keep life support on first call.','pace',1-sky.left/sky.duration)
 if(status.short&&o.motors.units.tanker.trip)return job('water'+n,'WT-01','Bring heat home',status.short+' L short for the '+w.name.toLowerCase()+'. WT-01 en route.','Every full tank gives us two hot cassettes.','pace',status.ready/w.target)
 return job('heat'+n,'thermal-0',status.ready<w.target?'Charge the lining':'Run to dusk','Night '+n+' of 3 · '+status.ready+' / '+w.target+' hot cassettes. '+Math.ceil(sky.left)+' s to dusk.',status.short?'A full load covers two cassettes. Keep the tanker rolling.':'The rack cuts off at dusk. No reheating in the dark.','pace',Math.min(1,status.ready/w.target))
}

function road(s,cam,world){
 const h=world?.height||(()=>0)
 let error
 for(const via of [2,0,1]){
  const plan=design(s.o,h.base||h,{type:'road',via})
  if(schedule(s.o,plan))return 'GR-01 dispatched to North Depot'
  error=plan.error
 }
 return error||'Clear an order or check the kit store.'
}

function businessGoal(s){
 const o=s.o,p=o.supply,m=o.motors,u=m.units.utility,h=m.units.hauler,d=m.units.digger,c=o.civil
 const restore=utilities(o)
 if(restore)return restore
 if(!p?.delivered&&(!p||!planning(o).length))return job('ternOrder','tern','Call a Tern flight','Order two alloy ingots from Earth. The next cargo window is short.','Book now. We can lay the road while the ship is out.',order(s=>request(s.o,'feed','utility',450),'Tern booked · UT-01 will collect'))
 if(o.region?.mode!=='plant'&&o.region?.received>0&&o.region.feed<1.2)
  return job('bulkTrade','apron-0','Open the industrial feed','The shelter lining is in. Send surplus district water to fuel and trade.','Heat kept us alive. Now it pays the freight.',field(0,'plant','Bulk line open'))
 if(!c?.roads.length&&!c?.jobs.some(j=>j.type==='road')&&(c?.jobs.length||0)<4)
  return parts(o,2)||job('road','depot','Grade a haul road','Give freight a better route to North Depot for two kits.','Send the grader first. The loaded trucks will thank you.',road)
 if(c?.held&&c.jobs.length)return job('restartRoad','grader','Resume grading','An earthworks order is on hold.','Give GR-01 the go-ahead.','site:grader:resume')
 if(!m.tipped){
  if(m.soil<400&&!h.load&&!ticking(d))return job('excavate','EX-01','Dig at North','Fill the hopper with a bucket of soil for Earthworks.','One bucket is 400 litres. Aim for the hopper.','site:motor:digger:dispatch')
  if(!ticking(h))return job('truck','AH-01','Send the soil hauler','Move the load from North to our grading stockpile.','AH-01 can queue at the hopper until the bucket lands.','site:motor:hauler:dispatch')
 }
 const more=fieldOrder(o,Math.min(2,o.sites.length))
 if(more&&more.cmd!=='pace')return more
 const needsTrade=!(o.depot?.hauls||o.depot?.received>=2)
 if(needsTrade&&!u.goods&&!o.flight){
  // UT-01 may still be bringing kits out to the districts. Don't ask
  // players to wait for a free truck when they own a working spaceport.
  if(p.delivered&&available(o)>0&&!launchHold(o)&&o.depot?.stock.spares)
   return job('airTrade','port','Deliver ice to North','Trade a pallet by road or fly it aboard Kite.','UT-01 may still be servicing the fields. The pad is clear.','flight.spares')
  if(available(o)<1&&!o.order)return job('tradeIce','bench','Seal a trade pallet','Pack 1.2 kg of field ice for the North Depot crew.','We send the ice. They send back four construction kits.',s=>{s.o.order=true;s.o.sealOnce=true;return 'Cold press · one pallet'})
  if(available(o)>0&&!u.trip&&!u.pod&&!ticking(u)&&o.depot?.stock.spares)
   return job('exchange','UT-01','Trade ice for kits','Send a pallet to North Depot and bring back four kits.','UT-01 can carry the return load. Leave the tanks for Kite.','site:motor:utility:dispatch')
 }
 if(!p.delivered&&p.rack.length&&!u.pod){
  const a=p.rack[0]
  if(a.via!=='utility')return job('pickup','pod'+a.uid,'Collect Earth cargo','UT-01 can clear the rack and return the pod.','It’s at North. We still have to get it home.',order(s=>assign(s.o,a.uid,'utility'),'UT-01 assigned'))
 }
 if(more)return more
 if(p.flight?.approach&&!p.flight.unloaded)return job('touchdown','tern','Follow Tern','Manifest inbound at North Depot. Keep the pad clear.','There’s the dust. They’re on final.','pace')
 if(!m.tipped)return job('haulNorth','AH-01','Follow the soil hauler','AH-01 will tip the load at the Earthworks bay.','Look for the bucket emptying into the bin at North.','pace')
 if(!c?.roads.length)return job('roadWork','grader','Follow the grader','GR-01 is cutting and compacting the road to North.','The blade runs on daylight power.','pace')
 const pending=freight(o)
 if(pending)return pending
 if(!p.delivered)return job('earthCargo'+(u.pod?'Road':'Flight'),u.pod?'UT-01':'tern','Bring Earth cargo home',u.pod?'UT-01 has the order. Follow it back to the apron.':'Tern unloads at North. UT-01 picks up the cargo.','Don’t count a shipment until it’s on the ground here.','pace')
 if(needsTrade&&o.flight)return job('tradeFlight','port','Deliver ice to North','Kite is carrying a pallet to North Depot.','Watch the braking burn over the ridge.','pace')
 if(needsTrade&&u.trip)return job('tradeReturn','UT-01','Free the service truck','UT-01 is serving '+u.trip.name+'.','Wait for the truck to return or use Kite to carry a pallet.','pace')
 if(needsTrade||u.goods==='kits'||u.goods==='pallet')return job('iceTrade',available(o)||u.goods?'UT-01':'bench','Complete the exchange',u.goods==='kits'?'Return the kits from North Depot.':u.goods==='pallet'?'Deliver ice to North Depot.':available(o)?'UT-01 collects the pallet at the home bay.':'The press needs field ice and daylight. UT-01 carries the pallet.','A pallet out, four kits back.','pace')
 return null // Orbit is the next chapter, not a simulated launch.
}

export const lateChapters=[
 {no:6,title:'Night Watch',goal:nightGoal},
 {no:7,title:'Open for Business',goal:businessGoal}
]
