// The workshop and supply chain are the record of progress. Only the real
// sim owns loads, work in progress and completed frames. Never pay twice.
import {camp,construct,dispatch,distance,record,survey} from './occupation.js'
import {constructionHold} from './live-orders.js'
import {running} from './circuits.js'
import {parked,available} from './depot.js'
import {tune,capacity} from './robots.js'
import {exclusion,fresh,next,stages,trained} from './quarry.js'
import {buildUnit,launchHold,port,yard} from './industry.js'
import {flightThreshold} from './night.js'
import {regionCommand} from './region.js'

function task(id,target,label,why,hint,action){
 return {id,target,label,why,hint,...(typeof action==='string'?{cmd:action}:{run:action})}
}
const local=(id,target,label,why,hint,cmd)=>task(id,target,label,why,hint,'site:'+cmd)
const pace=(id,target,label,why,hint,progress)=>({
 ...task(id,target,label,why,hint,'pace'),progress:Math.min(1,Math.max(0,progress))
})
const f=n=>n.toFixed(2)
const hasFrame=o=>o.components||o.built||o.pad||o.refinery
const delivered=o=>o.region?.received>0||o.trips>0||o.manual>0
const automatic=o=>o.route>=0||o.second?.route>=0||o.region?.received>0

function travel(o,r,i,why){
 const p=i<0?camp:o.sites[i],d=Math.round(distance(r,p))
 const tracking=r.autopilot&&distance(r.autopilot,p)<1
 const hint='Drive with WASD. Set a course for steering assist, or take over with the pedals.'
 return tracking?task('steer'+i,'rover','On course to '+p.name,d+' m remaining. Steering assist is on.','Steering assist will brake at the marker. Take over whenever you like.','manual.'+i):
  task('drive'+i,'rover','Drive to '+p.name,d+' m · '+why,hint,'go.'+i)
}

// Offer the nearest safe foundation on the far lip, clear of the return lane.
// Re-evaluate against all moving bodies at the moment of installation.
function install(s,cam,world,kind,x,z,a){
 for(let d=8;d<=15;d+=2)for(let n=0;n<24;n++){
  const dir=a+n*Math.PI/12
  const X=Math.round(x+d*Math.cos(dir)),Z=Math.round(z+d*Math.sin(dir))
  if(!constructionHold(s.o,kind,X,Z,cam,world.height)&&construct(s,kind,X,Z,0,cam.rover,world.height))return true
 }
 return false
}
export function relay(o){
 if(running(o,'relay'))return null
 const i=o.buildings.findIndex(b=>b.kind==='relay')
 if(i>=0)return local('connect','built'+i,'Reconnect the relay','The field team has lost contact.','A little power goes a long way.','join:'+i+':dc')
 if(!o.parts)return kits(o)
 return task('relay','bench','Restore the relay','The field team needs a radio link.','We need one kit and a clear horizon.',
  (s,cam,w)=>install(s,cam,w,'relay',-14,10,Math.PI)?'Relay online':'Clear space for a mast near the workshop.')
}
function kitDuty(o){
 const b=o.bots?.find(a=>!a.job&&!a.ticket)||o.bots?.[1]
 if(b&&o.kitsLeft>0&&!o.bots.some(a=>a.job==='kits'||a.ticket==='kits'))
  return local('unpack',b.name,'Unload Argo','Send '+b.name+' for the lander’s spare kits.','They left the tools in the boot. Naturally.','worker:'+b.id+':kits')
}
function kits(o){
 return kitDuty(o)||(!o.printing?local('print','bench','Print build kits','The workshop can replace our last kit.','The printer needs daylight and a little power.','on:printing'):
  pace('printing','bench','Track the printer','Printing another kit for construction.','It will pick up where it left off at dawn.',o.print))
}

function haul(s,cam){
 const o=s.o,r=cam.rover
 if(delivered(o)&&automatic(o))return null
 const signal=relay(o)
 if(signal)return signal
 if(o.cargo){
  if(!parked(r,camp,19))return travel(o,r,-1,'Bring the sample to the loading apron.')
  return task('deposit','rover','Unload ice','Deliver '+f(o.cargo)+' kg and teach the crawler this route.','Cargo goes in the store beside Hab 01.','drop')
 }
 // A pilot can choose a different beacon. Keep a manually selected course
 // stable in transit, then take the site under their wheels.
 const at=o.sites.findIndex(p=>distance(r,p)<16)
 const nav=r.autopilot?o.sites.findIndex(p=>distance(r.autopilot,p)<1):-1
 const known=o.sites.findIndex(p=>p.well),scanned=o.sites.findIndex(p=>p.scanned)
 const home=o.sites[o.lastSource]?.well?o.lastSource:known
 const i=o.manual&&home>=0?home:nav>=0?nav:at>=0?at:known>=0?known:scanned>=0?scanned:1
 const p=o.sites[i],field='field'+i
 if(o.manual&&p.well){
  return task('delegate','rover','Dispatch Crawler 01','Hand off the run to '+p.name+' and keep ice coming.',
   'One trip was plenty. Let the crawler keep the tyre tracks warm.',
   s=>dispatch(s.o,i)?'Crawler 01 outbound to '+s.o.sites[i].name:'Check the survey link and cargo log.')
 }
 if(!parked(r,p,16))return travel(o,r,i,'Find richer ice for the factory.')
 if(!p.scanned)return task('survey',field,'Sample '+p.name,'Use the rover’s ground radar to find ice under the dust.',
  'Park beside the beacon. We brought two drill kits for this.',
  (s,cam)=>parked(cam.rover,s.o.sites[i],16)&&survey(s.o,i)?s.o.sites[i].grade+'% ice · Two field kits recovered':'Park next to the beacon and check the relay.')
 if(!p.well){
  if(o.parts<2)return kits(o)
  return task('bore',field,'Sink the bore',p.grade+'% ice · Spend two kits to drill beside the beacon.',
   'The drill brings its own panels. Even out here.',
   (s,cam,w)=>{
    const b=s.o.sites[i]
    if(!parked(cam.rover,b,16)||b.well||!b.scanned)return 'Park beside a surveyed field first.'
    return install(s,cam,w,'well',b.x,b.z,Math.atan2(b.z-camp.z,b.x-camp.x))?'Bore online · Local power':'Clear the beacon and check the kit count.'
   })
 }
 if(p.stock<.45){
  if(!o.printing&&o.parts<8)return kits(o)
  return kitDuty(o)||pace('core','built'+o.buildings.findIndex(b=>b.kind==='well'&&b.site===i),'Track extraction',f(p.stock)+' / 0.45 kg · Fill the rover’s first canister.',
   'Take the first sample home. The crawler can collect the rest.',p.stock/.45)
 }
 return task('load','rover','Load ice','Collect '+f(Math.min(2.7,p.stock))+' kg for the first haul.','Leave room for the driver.','pickup.'+i)
}

const strokes={
 dig:['cut','Dig 80 kg','Two buckets fill the tipper.','The first scoop is the easy one.'],
 haul:['tipper','Haul to the mill','Carry the full 160 kg bed to the furnace.','The mill is just down the grade.'],
 tip:['tipper','Tip into the bin','Feed the separator with local soil.','A full load goes in. Two ingots come out.'],
 smelt:['mill','Smelt the soil','Separate 40 kg of alloy from 120 kg of tailings.','A bit less dirt to carry home.'],
 back:['tipper','Return the tipper','Close the route so the machines can repeat it.','Even an empty truck needs directions.']
}
// A furnace and a fuel plant can pull another 26 kW between them. Add the
// missing production on the west rim, where sunlight lasts into shadow.
function power(o,n){
 if(running(o,'solar')>=n)return null
 const i=o.buildings.findIndex(b=>b.kind==='solar'&&(!b.dc||b.dcOpen))
 if(i>=0)return local('solarLine','built'+i,'Reconnect the array','Restore its 9 kW before adding more panels.','Try the connection on the mast.','join:'+i+':dc')
 if(o.parts<2)return kits(o)
 return task('array'+n,'west','Raise another solar wing',n===2?'Two kits add 9 kW for the furnace.':'Keep fuel production off the night battery. Two kits.',
  'The west rim catches the last few minutes of sunlight.',(s,cam,w)=>{
   if(running(s.o,'solar')>=n)return 'Grid already expanded.'
   for(let x=-37;x<=37;x++)for(let z=-37;z<=16;z++){
    if(!constructionHold(s.o,'solar',x,z,cam,w.height)&&construct(s,'solar',x,z,0,cam.rover,w.height))
     return 'Solar wing online · +9 kW in daylight'
   }
   return 'Find a clear footing and two kits.'
  })
}
export function frame(s,cam){
 const o=s.o,q=o.quarry
 if(!o.machine&&(o.metal||o.casting))return local('press','bench','Press a lunar frame','Shape each 20 kg ingot into a structural frame.',
  'The first two frames will hold a refinery and a launch pad.','on:machine')
 if(o.casting||o.metal)return pace('forming','bench','Track the frame press','Forming a 20 kg frame from lunar alloy.',
  'Press load is 8 kW. Life support gets first call.',1-o.casting)
 if(!q&&!o.ingots){
  if(exclusion.some(([x,z,r])=>Math.hypot(cam.rover.x-x,cam.rover.z-z)<r+4))
   return travel(o,cam.rover,-1,'Clear the West cut work area.')
  return task('openCut','bench','Open West cut','The workshop needs lunar metal. Start at the soil bank.',
   'There’s 1,280 kg on that face. Enough for a few mistakes.',(s,cam)=>{
    if(s.o.quarry||!running(s.o,'relay')||s.o.noLink||exclusion.some(([x,z,r])=>Math.hypot(cam.rover.x-x,cam.rover.z-z)<r+4))return 'Check the relay and clear West cut.'
    s.o.quarry=fresh()
    record(s.o,'West cut open','Load the tipper and choose a product at the mill.')
    return 'Excavator ready at West cut'
   })
 }
 if(q?.paused&&q.job)return local('resume','cut','Resume West cut','The line is on operator hold.','Open the valve and the cycle will carry on.','mill:resume')
 if(q&&q.recipe!=='smelt'&&(q.job||q.bed||q.bin||trained(q)))
  return local('recipe','mill','Set the mill to alloy','Extract two metal ingots per load.','We can make insulation later. Today we need alloy.','recipe:smelt')
 if(q&&trained(q)&&q.bank&&!q.auto)return local('repeat','cut','Repeat the cut','Let the machines repeat the trip you taught them.','Same scoop, same delivery. As often as we have soil.','mill:repeat')
 if(q&&!q.job&&next(q)&&!q.auto&&!q.cycle){
  const job=next(q),[where,label,why,hint]=strokes[job]
  return local(job,where,job==='dig'&&q.bed?'Fill the tipper':label,why,hint,'stroke:'+job)
 }
 const worker=o.bots?.find(b=>b.job==='metal'||b.ticket==='metal')
 if((o.ingots||q?.job==='smelt')&&!worker&&!o.line?.load&&o.bots?.length){
  const courier=o.bots.find(b=>!b.job&&!b.ticket&&b.dust<1)||o.bots[0]
  return local('alloyOrder',courier.name,'Send for alloy','Order '+courier.name+' to carry ingots to the workshop.',
   'One ingot per trip. The joints are under warranty.','worker:'+courier.id+':metal')
 }
 if(worker&&worker.dust>=1&&worker.mode==='dock'&&!worker.service){
  if(!o.parts)return kits(o)
  return local('service',worker.name,'Service '+worker.name,'Replace the worker’s dusty seals.','That grit gets everywhere.','service:'+worker.id)
 }
 if(q?.job&&running(o,'solar')<2)return power(o,2)
 if(!o.printing&&o.parts<8)return kits(o)
 if(o.line?.load&&o.line.rolling)return pace('belt','alloyBelt','Track the ingot','Follow the alloy to the workshop.','Keep the belt moving.',o.line.load.u)
 if(worker&&(o.ingots||worker.ticket==='metal'))return pace('alloy',worker.name,'Track the ingot',
  worker.name+' · '+(worker.mode==='dock'&&worker.wh<capacity&&!worker.service?
   Math.floor(100*worker.wh/capacity)+'% · '+(worker.kw?'Charging for alloy pickup':o.shadow?'Charger waiting for dawn':worker.status):
   worker.carry?'20 kg aboard · '+worker.status:worker.status+' · Mill to press'),
  'If the worker stops at the rack it’s charging. Hauling resumes automatically.',worker.carry ? .75 : .25)
 if(q?.job){
  const [target]=strokes[q.job]||['mill']
  return pace('work'+q.job,target,'Track '+(target==='tipper'?'the tipper':target==='mill'?'the mill':'the excavator'),
   (q.hold||stages[q.job][0])+' · '+Math.floor(100*q.u)+'%',o.shadow?'We run the lights first and the factory at dawn.':strokes[q.job]?.[3]||'The next batch will make alloy.',q.u)
 }
 if(q&&!q.bank&&!q.atMill&&!q.bed){
  if(o.parts<3)return kits(o)
  return local('recut','cut','Expose a new face','Spend three kits for another 1,280 kg of soil.','There’s more where that came from.','recut')
 }
 return pace('supply','bench','Track the next load','Follow the next ingot to the workshop.','Check the crew and power if the mill stalls.',0)
}
function madeHere(s,cam){
 if(hasFrame(s.o))return null
 return relay(s.o)||frame(s,cam)
}

function unit(o,cam,kind){
 const refinery=kind==='refinery',dest=refinery?yard:port,name=refinery?'refinery':'Kite pad'
 if(distance(cam.rover,dest)<10)return travel(o,cam.rover,-1,'Clear the '+name+' foundation.')
 return task(kind,'bench','Build the '+name,'Fit one lunar frame and two kits '+(refinery?'to split ice into rocket fuel.':'for the first cargo flight.'),
  refinery?'The hydrogen burns. The oxygen lets it burn.':'Short hop to North Depot. We’ll try orbit later.',
  (s,cam)=>{
   if(distance(cam.rover,dest)<10)return 'Move the rover clear of the foundation.'
   if(['suit','overview'].includes(cam.mode)){
    const [x,z]=cam.getPosition()
    if(Math.hypot(x-dest.x,z-dest.z)<4)return 'Step clear of the foundation.'
   }
   if(!buildUnit(s.o,kind))return 'Check the frame and build kits.'
   record(s.o,refinery?'Refinery':'Kite pad','Construction complete.')
   return refinery?'Refinery installed':'Pad ready for Kite'
  })
}
function kite(s,cam){
 const o=s.o
 if(o.spent>=9||o.flights||o.flight)return null
 const signal=relay(o)
 if(signal)return signal
 if(o.region?.received>o.region?.drained&&o.region.mode!=='plant'&&o.raw<10.2)
  return task('fieldFeed','hab','Feed the factory','Route water from the districts into the ice store.','The water got here. We can skip the drilling.',
   s=>regionCommand(s.o,0,'plant',record)||'District water routed to industry')
 if(o.route>=0&&o.hold)return local('resumeHaul','crawler0','Restart Crawler 01','Kite needs fresh field ice.','The crawler is on hold.','crawler:0:run')
 if(!automatic(o)&&o.manual&&o.sites.some(p=>p.well))return haul(s,cam)
 if(!o.refinery&&running(o,'solar')<3)return power(o,3)
 if(o.refinery&&!o.crack)return local('electrolysis','yard','Start electrolysis','Split 9 kg of water into 1 kg hydrogen and 8 kg oxygen.',
  'We’ll need both. There’s a shortage of air up here.','on:crack')
 if(o.refinery&&o.pad&&!available(o)&&(!o.order||!o.sealOnce))return task('seal','bench','Pack one export pallet','Seal 1.2 kg of ice for North Depot. Keep the rest for fuel.',
  'They take ice. We get four kits on the return flight.',
  s=>{
   if(available(s.o))return 'Pallet already on the rack.'
   s.o.order=s.o.sealOnce=true
   return 'Cold press armed for one pallet'
  })
 if(available(o)&&o.order&&!o.single)return local('stopPack','bench','Reserve ice for fuel','One export pallet is ready. Stop the cold press.','Enough cargo. Now we need propellant.','off:order')
 // While carrying the second frame's feedstock, arrange dust protection for
 // the worker who actually runs this route. At the rack this consumes a kit.
 const courier=o.bots?.find(b=>b.job==='metal'&&b.done>0)
 if(o.refinery&&!o.pad&&courier&&!courier.autoService&&courier.dust>.2&&!o.components)
  return task('dust',courier.name,'Set automatic service','Replace worn seals at the rack. Keep two kits in reserve.',
   'The next frame comes by robot. Dust is hard on the knees.',s=>tune(s.o,courier.id,'autoService',true)?'Rack service enabled':'Check the worker at the rack.')
 if(o.refinery&&!o.pad&&courier?.threshold===100&&courier.mode==='dock'&&courier.wh<2000&&!o.components&&!o.metal&&!o.casting)
  return task('quickCharge',courier.name,'Dispatch at 80%','Shorten the recharge stop for the next ingot. The pad needs a second frame.',
   'It still checks the return range before leaving.',s=>tune(s.o,courier.id,'threshold',80)?'Depart when 80% charged':'Check the worker at the rack.')
 if(!o.refinery||!o.pad){
  if(!o.components)return frame(s,cam)
  if(o.parts<2)return kits(o)
  return unit(o,cam,!o.refinery?'refinery':'pad')
 }
 const hold=launchHold(o),stock=o.depot?.stock||{},cargo=['spares','feed','stores'].find(k=>stock[k])
 if(!hold&&available(o)&&cargo)return task('ignite','port','Launch Kite','Trade one pallet at North Depot for '+({spares:'four kits',feed:'two ingots',stores:'two reserve packs'})[cargo]+'.',
  'We built this from the ground up. Quite literally.','flight.'+cargo)
 const goal=flightThreshold(o)
 return pace('fuel','yard','Track the fuel run',f(o.fuel)+' / '+goal+' kg · '+(!o.raw?'Incoming field ice':o.shadow?'Grid on night reserve':!available(o)?'Packing cargo':'Refining propellant'),
  'The crawler fills the tank between runs. Follow it from above.',(o.fuel+Math.min(1.2,available(o)?1.2:o.crate))/(goal+1.2))
}

export const midChapters=[
 {no:3,title:'The Long Haul',goal:haul},
 {no:4,title:'Made Here',goal:madeHere},
 {no:5,title:'Kite',goal:kite}
]
