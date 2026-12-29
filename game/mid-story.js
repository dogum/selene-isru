// The workshop and supply chain are the record of progress. Only the real
// sim owns loads, work in progress and completed frames. Never pay twice.
import {camp,dispatch,distance,record} from './occupation.js'
import {running} from './circuits.js'
import {parked,available} from './depot.js'
import {tune,capacity} from './robots.js'
import {exclusion,fresh,next,stages,trained} from './quarry.js'
import {launchHold} from './industry.js'
import {flightThreshold} from './night.js'
import {links,powered} from './flow.js'
import {availableStock} from './factory-cost.js'
import {primary,byId} from './layout.js'
import {regionCommand} from './region.js'

function task(id,target,label,why,hint,action){
 return {id,target,label,why,hint,...(typeof action==='string'?{cmd:action}:{run:action})}
}
const local=(id,target,label,why,hint,cmd)=>task(id,target,label,why,hint,'site:'+cmd)
const pace=(id,target,label,why,hint,progress)=>({
 ...task(id,target,label,why,hint,'pace'),progress:Math.min(1,Math.max(0,progress))
})
const f=n=>n.toFixed(2)
const automatic=o=>o.route>=0||o.second?.route>=0||o.region?.received>0

function travel(o,r,i,why){
 const p=i<0?camp:o.sites[i],d=Math.round(distance(r,p))
 const tracking=r.autopilot&&distance(r.autopilot,p)<1
 const hint='Drive with WASD. Set a course for steering assist, or take over with the pedals.'
 return tracking?task('steer'+i,'rover','On course to '+p.name,d+' m remaining. Steering assist is on.','Steering assist will brake at the marker. Take over whenever you like.','manual.'+i):
  task('drive'+i,'rover','Drive to '+p.name,d+' m · '+why,hint,'go.'+i)
}

export function relay(o){
 if(running(o,'relay'))return null
 const i=o.buildings.findIndex(b=>b.kind==='relay')
 if(i>=0)return local('connect','built'+i,'Reconnect the relay','The field team has lost contact.','A little power goes a long way.','join:'+i+':dc')
 if(!o.parts)return kits(o)
 return task('relay','bench','Restore the relay','The field team needs a radio link.','We need one kit and a clear horizon.',
  'add.relay')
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
 // Count unloads, never dispatches. A legacy district shipment is
 // already a demonstrated freight service, even without a local bore.
 if(o.region?.received>0||o.trips>=2&&automatic(o))return null
 const signal=relay(o)
 if(signal)return signal
 if(automatic(o)){
  const n=o.route>=0&&!o.hold||!(o.second?.route>=0)?0:1
  const v=n?o.second:o,id='crawler'+n,site=o.sites[v.route]
  if(v.hold)return local('resumeHaul',id,'Release the crawler','Two deliveries prove the route works.','The brake’s on.','crawler:'+n+':run')
  if(v.wait?.startsWith('Store full')&&!o.order)return local('makeRoom','bench','Make room for field ice','The next trip needs 2.7 kg of space.','Pack the surplus into 1.2 kg pallets.','on:order')
  if(o.trips===1&&!o.order&&!available(o))return task('coldPress','bench','Pack the first delivery','Seal 1.2 kg for export while the crawler goes back.',
   'We’ve taught it the way. Now we get to use what it brings.',s=>{
    s.o.order=s.o.sealOnce=true
    return 'Cold press armed for one pallet'
   })
  const back=v.leg==='back',u=back?1-v.freight/2:v.freight/2
  return pace('run'+o.trips,id,'Prove the ice route',o.trips+' / 2 deliveries · '+(v.wait||(back?f(v.pending)+' kg on the way home':'Outbound to '+site.name)),
   'Each trip needs a radio link and space for 2.7 kg. Watch it turn around without you.',(o.trips+u)/2)
 }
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
  return task('delegate','rover','Dispatch Crawler 01','Hand off the run to '+p.name+'. Bring home two automatic loads.',
   'One trip was plenty. Let the crawler keep the tyre tracks warm.',
   s=>dispatch(s.o,i)?'Crawler 01 outbound to '+s.o.sites[i].name:'Check the survey link and cargo log.')
 }
 if(!parked(r,p,p.scanned?16:12))return travel(o,r,i,'Find richer ice for the factory.')
 if(!p.scanned)return task('survey',field,'Read the ice at '+p.name,'Use the Cruiser’s radar to lock three echoes.',
  'Centre the band on the tallest echo, then lock it. Three depths. Two kits.','scan.'+i)
 if(!p.well){
  if(o.parts<2)return kits(o)
  return task('bore',field,'Bring field ice to the surface',p.grade+'% ice · Set a bore within 16 m to fill the Cruiser.',
   'The drill brings its own panels. Keep the road back to camp clear.','bore.'+i)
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
// Stockpiled energy or a live feeder can carry a demand spike too.
// This is a suggestion only, never a quota in front of completed work.
function power(s,n){
 const o=s.o
 const target=24+n*9,peak=15+s.deploy*9+running(o,'solar')*9+(o.authority?.homeKW||0)
 if(peak>=target||s.cap>=17||o.shadow||o.parts<2)return
 const i=o.buildings.findIndex(b=>b.kind==='solar'&&(!b.dc||b.dcOpen))
 if(i>=0)return local('solarLine','built'+i,'Recover lost power','Restore its 9 kW before adding more panels.','Try the connection on the mast.','join:'+i+':dc')
 return task('array'+n,'west','Cover the '+(n===2?'mill':'fuel plant')+' load',Math.round(peak)+' kW in daylight · '+target+' kW for parallel jobs',
  'More solar, spare storage, or run one job at a time. The plant can take it slow.','add.solar')
}
export function frame(s,cam){
 const o=s.o,q=o.quarry
 // Only unpowered stores still need a transfer to the workshop.
 const shop=primary(o,'bench')
 if(shop&&!availableStock(o,'frames')&&s.story?.chapter>=5){
  const lane=links(o).find(l=>l.to===shop.id&&l.item==='frames'&&!l.paused)
  if(lane?.packets.length)return pace('frameIn','line'+lane.id,'Stock the workshop','Frame on its way to construction stock.','It’s ours when it reaches the shop.',.5)
  const press=o.layout.items.find(b=>b.kind==='press'&&b.storage.frames)
  if(press){
   if(lane?.from===press.id)return pace('takeFrame','line'+lane.id,'Stock the workshop',lane.why,'Check power and space at both ends.',0)
   return task('shipFrame','unit'+press.id,'Bring a frame to the workshop',
    'Use a belt, walk it over or send ORBIT.','Wire up the press or deliver into a connected store.','route.belt.'+press.id+'.'+shop.id)
  }
 }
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
 if(q?.job&&q.hold){const supply=power(s,2);if(supply)return supply}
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
// Count at the final receiver only, so one ingot passing through two
// segments never proves a repeat delivery. Split feeds can work together.
function feedLines(o){
 const targets=new Set(o.layout?.items.filter(b=>b.kind==='press'||b.kind==='bench'&&b.starter).map(b=>b.id))
 return links(o).filter(l=>l.mode==='belt'&&l.item==='metal'&&targets.has(l.to))
}
export function ingotsDelivered(o,lines=feedLines(o)){
 return lines.reduce((total,l)=>total+(!l.paused?l.delivered:0),0)
}
function madeHere(s,cam){
 const o=s.o,q=o.quarry,lines=feedLines(o),sent=ingotsDelivered(o,lines)
 const frames=o.built||0
 if(sent>=3&&frames>=3)return null
 const signal=relay(o)
 if(signal)return signal
 // The first handoff can be manual, by worker or already mechanised.
 // Start pressing as soon as the first ingot arrives.
 if(!o.machine&&(o.metal||o.casting))return frame(s,cam)
 const active=lines.filter(l=>!l.paused)
 if(!active.length){
  if(lines.length)return task('beltResume','line'+lines[0].id,'Resume the alloy belt','The drive is on hold.',
   'Open the marked belt to restart deliveries.','edit.'+lines[0].id+'.toggle')
  const smelter=primary(o,'smelter'),press=primary(o,'press')
  if(smelter&&press)return task('feedPress','unit'+smelter.id,'Feed the frame press',
   'Run metal from the smelter to your press.','You can lay the belt from either end.','route.belt.'+smelter.id+'.'+press.id)
  if(!(frames||o.casting||o.components))return frame(s,cam)
  const shop=primary(o,'bench')
  if(q&&shop)return task('beltRoute','mill','Lay an alloy belt','Run a belt from West mill to the workshop.',
   'Choose the workshop inlet. Let the belt carry the next three ingots.','route.belt.cut.'+shop.id)
  return frame(s,cam)
 }
 if(q&&active.some(l=>l.from==='cut')&&!o.ingots&&!active.some(l=>l.packets.length)){
  if(q.paused||!q.job&&!q.auto||q.recipe!=='smelt')return frame(s,cam)
  if(q.hold){const supply=power(s,2);if(supply)return supply}
 }
 const lane=active.find(l=>l.packets.length)||active[0]
 const dest=byId(o,lane.to),station=dest.starter?'bench':'unit'+dest.id
 const source=byId(o,lane.from),drill=primary(o,'drill')
 if(source?.kind==='smelter'&&drill&&sent<3&&!links(o).some(e=>e.to===source.id&&e.item==='soil'&&!e.paused))
  return task('feedSmelter','unit'+drill.id,'Supply the smelter','Connect the regolith drill to the smelter.',
   'The smelter needs a steady flow of lunar soil.','route.belt.'+drill.id+'.'+source.id)
 if(!powered(o,lane.to))return task('wirePress',station,'Power the press','The belt needs a live receiver.',
  'Connect the inlet to the habitat grid or to a powered neighbour.','route.power.hub.'+lane.to)
 // Use the first press cycle to set up the next line. Leave the inlet
 // clear until the workshop has its frames, so a cutter cannot starve it.
 if(sent&&dest.starter&&frames<3){
  if(!o.printing&&o.parts<16)return local('replenish','bench','Replace the build kits',
   'Keep the printer running while the press works. We need another production line.',
   'The print head takes spare watts in daylight.','on:printing')
  if(o.parts>=6&&!o.layout.items.some(b=>b.kind==='assembly'&&!b.off)){
   const order=cellLine(s,cam)
   if(order.id==='addsplit'||order.id==='setsplit')return order
  }
 }
 if(sent>=3)return pace('finishFrames',station,'Press three lunar frames',frames+' / 3 frames · '+(dest.starter?
  o.fabricatorKW?'Press working':o.shadow?'Night reserve':o.metal||o.casting?'Press starting':'Waiting for metal':dest.why||'Press starting'),
  'Three ingots in. The crew gets first call on power.',(3+frames)/6)
 const readout=Math.min(3,sent)+' / 3 ingots · '+Math.min(3,frames)+' / 3 frames'+(lane.why?' · '+lane.why:'')
 return pace('line'+Math.min(3,sent),'line'+lane.id,'Prove the frame line',readout,
  'Follow the ingots. If they stop, check the source and the drive.',(Math.min(3,sent)+Math.min(3,frames))/6)
}

export function unit(kind){
 const refinery=kind==='refinery'
 return task(kind,'bench',refinery?'Make rocket fuel':'Give Kite a launch site',
  'One lunar frame and two kits '+(refinery?'to split ice into propellant.':'to build a pad wherever the ground is clear.'),
  refinery?'B for a refinery. Hydrogen burns. Oxygen lets it burn.':'B for a pad. Short hop to North Depot. We’ll try orbit later.',
  'add.'+kind)
}
// Route the next missing input. A player feeding it by hand, from a
// different mine, or through a warehouse never has to adopt our layout.
const station=b=>b.starter?'bench':'unit'+b.id
function feed(o,source,dest,item){
 const lanes=links(o).filter(l=>l.item===item&&l.to===dest.id)
 if(lanes.some(l=>!l.paused))return
 if(lanes.length)return task('restoreFeed','line'+lanes[0].id,'Restart the feed','The belt is on hold.',
  'Unpause the line or use a different source.','edit.'+lanes[0].id+'.toggle')
 const blanks=item==='blanks',lab=dest.kind==='lab'
 return task('feed'+dest.id,station(source),lab?'Branch to the lab':blanks?'Feed the servo cell':'Supply the cutter',
  lab?'Two blanks buy a new process. Split the output from the cutter.':blanks?'Belt the blanks from cutter to winder. Two blanks make one servo.':'Run a belt to the cutter. Each ingot makes two blanks.',
  'Check the cargo before joining. R changes it to '+(blanks?'Blank.':'Ingot.'),'route.belt.'+source.id+'.'+dest.id)
}
function wire(o,b){
 if(!powered(o,b.id))return task('restorePower',station(b),'Reconnect the line','This machine has no live power cable.',
  'Power it from the habitat or a neighbour on the grid.','route.power.hub.'+b.id)
}
function setCell(b,recipe){
 const split=recipe==='split'
 return task('set'+recipe,station(b),split?'Cut blanks':'Wind servos',split?'Split each 20 kg ingot into two 10 kg blanks.':'The night shift needs a servo for the fuel cell.',
  split?'Leave the cutter running for the next cell.':'Leave the first cell cutting blanks.','recipe.'+b.id+'.'+recipe)
}
export function cellLine(s,cam,research=false){
 const o=s.o,units=o.layout?.items||[],cells=units.filter(b=>b.kind==='assembly')
 // Follow working chains before spare machines, regardless of build order.
 const belts=links(o).filter(l=>l.mode==='belt'&&!l.paused)
 const receiving=new Set(belts.map(l=>l.to))
 const choose=(list,score)=>list.reduce((best,b)=>!best||score(b)>score(best)?b:best,null)
 const running=b=>(!b.off&&powered(o,b.id)?4:0)+(receiving.has(b.id)?1:0)
 const lab=choose(units.filter(b=>b.kind==='lab'),b=>running(b)+(b.study?8:0))
 const servo=choose(cells.filter(b=>b.recipe==='drive'),running)
 const receiver=research?lab:servo
 const supplying=new Set(belts.filter(l=>l.to===receiver?.id&&l.item==='blanks').map(l=>l.from))
 const cutter=choose(cells.filter(b=>b.recipe==='split'),b=>running(b)+(supplying.has(b.id)?2:0))
 const shop=units.find(b=>b.kind==='bench'&&b.starter)
 if(research){
  if(Object.values(o.factory?.research||{}).some(Boolean))return
  if(!lab)return availableStock(o,'kits')<1?kits(o):task('addLab','bench','Open a research lab',
   'Give the lab its own space near the cutter. Its first project takes two blanks.',
   'We can use the slag or recover iron with hydrogen. Your call.','add.lab')
  const outage=wire(o,lab)
  if(outage)return outage
  if(!lab.study)return task('chooseStudy',station(lab),'Study waste recovery',
   'Two blanks unlock glass and ceramics. Or choose the hydrogen loop for iron.',
   'The lab can take blanks by belt. Pick a project before delivery.','study.'+lab.id+'.salvage')
 }
 // Set the first cell to work before asking for the next. A paused
 // machine of the right kind takes precedence over ordering a new one.
 if(cutter?.off&&!(receiver?.storage?.blanks>=2))return setCell(cutter,'split')
 // A different study can be selected at the lab. Its own card names
 // the products to deliver. Never change the player's choice for them.
 if(research&&!['salvage','alloy'].includes(lab.study))
  return pace('project',station(lab),'Supply the lab',lab.why||'Deliver the listed goods to the lab.',
   'Check the selected project on the lab card.',0)
 const stocked=receiver?.storage?.blanks>=2
 const missing=!cutter&&!stocked?'split':!receiver?'drive':''
 if(missing){
  const spare=cells.find(b=>b!==cutter&&b!==servo&&(b.off||!b.recipe))
  if(spare)return setCell(spare,missing)
  if(availableStock(o,'kits')<2)return kits(o)
  return task('add'+missing,'bench',missing==='split'?'Make a cutter':'Make a servo winder',
   missing==='split'?'Place an assembly cell near a source of ingots. We need blanks.':'Place a second assembly cell by the cutter. It will turn blanks into servos.',
   'The cells can run different recipes side by side.','add.assembly')
 }
 for(const b of [receiver,!stocked&&cutter]){
  if(!b)continue
  const outage=wire(o,b)
  if(outage)return outage
  if(b.off&&b.kind==='assembly')return setCell(b,b.recipe)
 }
 if(!stocked&&cutter){
  const source=units.find(b=>b.kind==='smelter'&&links(o).some(l=>l.from===b.id&&l.item==='metal'&&!l.paused))||shop
  if(source&&!cutter.storage?.metal){
   const metal=feed(o,source,cutter,'metal')
   if(metal)return metal
  }
  const branch=feed(o,cutter,receiver,'blanks')
  if(branch)return branch
  const q=o.quarry
  if(source===shop&&!o.metal&&!cutter.storage?.metal&&!cutter.storage?.blanks&&!o.ingots&&!links(o).some(l=>l.item==='metal'&&l.packets.length)){
   if(!q||q.paused||!q.auto||q.recipe!=='smelt'||!q.bank&&!q.job&&!q.atMill&&!q.bed)return frame(s,cam)
   if(!feedLines(o).some(l=>!l.paused))return task('beltRoute','mill','Restock the workshop','Belt metal from West mill to the workshop.',
    'Choose the workshop inlet, then check the cutter.','route.belt.cut.'+shop.id)
  }
 }
 const supply=power(s,3)
 if(supply)return supply
 return pace(research?'studyFeed':'windServo',station(receiver),research?'Supply the lab':'Finish a servo',
  (receiver.storage?.blanks||0)+' / 2 blanks · '+(receiver.why||'Follow the belt from the cutter.'),
  'Check the cutter and the ingot supply if the belt is empty.',(receiver.storage?.blanks||0)/2)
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
  if(!availableStock(o,'frames'))return frame(s,cam)
  if(availableStock(o,'kits')<2)return kits(o)
  return unit(!o.refinery?'refinery':'pad')
 }
 // Put the fuel run to work. A second line builds the actuator for the
 // night shift. Early launches stay valid, Night Watch checks actual stock.
 if(!o.factory?.made?.drives&&!availableStock(o,'drives'))return cellLine(s,cam)
 const hold=launchHold(o),stock=o.depot?.stock||{},cargo=['spares','feed','stores'].find(k=>stock[k])
 if(!hold&&available(o)&&cargo)return task('ignite','port','Launch Kite','Trade one pallet at North Depot for '+({spares:'four kits',feed:'two ingots',stores:'two reserve packs'})[cargo]+'.',
  'We built this from the ground up. Quite literally.','flight.'+cargo)
 if(o.refinery&&!o.refineryKW&&o.raw&&o.fuel<flightThreshold(o)){const supply=power(s,3);if(supply)return supply}
 const goal=flightThreshold(o)
 // Offer the lab during the long fill, but never delay an available launch.
 // Night Watch will check the paid project, including an early discovery.
 if(o.fuel<goal){
  const project=cellLine(s,cam,true)
  if(project&&(!['pace','add.solar'].includes(project.cmd)||project.id==='studyFeed'))return project
 }
 return pace('fuel','yard','Track the fuel run',f(o.fuel)+' / '+goal+' kg · '+(!o.raw?'Incoming field ice':o.shadow?'Grid on night reserve':!available(o)?'Packing cargo':'Refining propellant'),
  'The crawler fills the tank between runs. Follow it from above.',(o.fuel+Math.min(1.2,available(o)?1.2:o.crate))/(goal+1.2))
}

export const midChapters=[
 {no:3,title:'The Long Haul',goal:haul},
 {no:4,title:'Made Here',goal:madeHere},
 {no:5,title:'Kite',goal:kite}
]
