import {crewCards} from './crew-day.js'
import {owns} from './vehicle-access.js'
import {campCards} from './camp-ui.js'
// The same physical record drives picking, labels, alarms and cards. Queries
// read only: migration and commissioning belong to the shift, never the HUD.
import {geologyCards} from './geology.js'
import {factoryCards} from './factory.js'
import {serviceCards} from './winter.js'
import {diagnose,removedLines} from './faults.js'
import {availableStock} from './factory-cost.js'
import {heldFreight,attached,ports,nodes,links,powered,pathOf,slots} from './flow.js'
import {carryActions} from './carry.js'
import {channels,connected,online,measure,path,socket,setLine,reseat,running} from './circuits.js'
import {readyToLand,landingReserve,rescue,record,plans,camp} from './occupation.js'
import {annexSite} from './annex.js'
import {stackSite} from './stack.js'
import {ridge,near} from './ridge.js'
import {catalogue,available as unlocked} from './layout.js'
import {communityCard} from './community.js'
import {localHold,padOf,flightPose,launchHold,clearance,port,yard} from './industry.js'
import {available,receiver,parked,north} from './depot.js'
import {stock} from './districts.js'
import {capacityKg,vehicle,transit,direct} from './fleet.js'
import {motorOrder,loadText,targetName,types,serviceBays} from './motor-line.js'
import {assign,service,capacity} from './robots.js'
import {next,stages,order,location,trained} from './quarry.js'
import {configure} from './night.js'
import {powerSites,authorityAction} from './authority.js'
import {transferPath} from './layout-site.js'
import {works,reason,lineAction,cutBelt} from './works.js'
import {addRidgeActions} from './visit-ui.js'
import {trips,markSortie} from './sorties.js'
import {goods,modes} from './supply.js'
import {sendPod,transferHold} from './supply-transfer.js'

const f=(v,n=1)=>Number(v||0).toFixed(n)
const pct=x=>Math.round(x*100)+'%'
const at=(x,z)=>({x,z})
const action=(label,cmd)=>({label,cmd})
const act=(label,key)=>action(label,'site:'+key)
const first=(label,key)=>action(label,'first:'+key)
const focus=(label,key)=>action(label,'focus:'+key)
const enter=id=>action('Take controls','motors.enter.'+id)
const watch=id=>action('Follow','motors.watch.'+id)
const supply=action('Resupply','arrival')
const needIce=focus('Find ice','miner')
const press=act('Start cold press','on:order')
const off=act('Stop cold press','off:order')
const run='running',hold='waiting',idle='idle',broken='broken',power='power',full='full'
const nearBoots=(cam,p,r)=>cam?.mode==='suit'&&Math.hypot(cam.getPosition()[0]-p.x,cam.getPosition()[1]-p.z)<=r
const motor=(label,k,cmd='dispatch')=>act(label,'motor:'+k+':'+cmd)
const tool=(label,k)=>act(label,'line:'+k)
const grid=(label,k)=>act(label,'grid:'+k)
const crewJob=(label,i,j)=>act(label,'worker:'+i+':'+j)
const feed=act('Feed 45 g of ice','feed')
const feedSource=s=>s.o?.crew&&s.buffer+s.cargo.length<6&&(s.bin>0?'hopper':s.o.raw>=.045?'field store':'')
const worker=o=>o.bots?.find(b=>!b.job&&!b.ticket&&!b.carry&&!b.service&&b.mode==='dock'&&b.dust<1)
const footprint={solar:[9.4,2.7,6],water:[4,2.9,2.6],battery:[3.4,2.6,2.1],relay:[3,2.2,5.7],well:[5.7,3.4,4.9]}
const rotated=([w,d,h],yaw=0)=>{
 const c=Math.abs(Math.cos(yaw)),s=Math.abs(Math.sin(yaw))
 return [w*c+d*s,w*s+d*c,h]
}
const fieldNames={solar:'Solar',rack:'Kit rack',drill:'Ice drill',plant:'Purifier',tank:'Water tank',survey:'Surveyor',cassette:'Heat bank'}
const fieldSizes={solar:[7.2,2.6,5],rack:[2.7,2,2],drill:[3.8,3,5],plant:[5,3.9,4.4],tank:[4,3,4.6],survey:[1.1,.9,2],cassette:[4,3,3]}
const icons={solar:'sun',rack:'ice',drill:'grade',plant:'drop',tank:'drop',survey:'dispatch',cassette:'bolt',battery:'battery',water:'drop',relay:'drone',well:'ice'}
const fixedLines=[
 ['west','West feed',[[-11,-12],[-11.1,-8],[-12,-6],[-11.6,-4],[-11.5,-1]]],
 ['east','East feed',[[2,-12],[2.1,-9],[.8,-7],[1,-5],[.44,-1.1]]],
 ['west','Array tie',[[-11,-12],[-8,-10],[-5,-9],[-2,-9.3],[2,-12]]],
 ['hab','Habitat feed',[[1,-1],[5,-4],[8,-4],[12,-1]]]
]
function gate(o,s){
 return !o?.crew?'':o.policy!=='industry'&&o.shadow?'Waiting for sunlight':
  o.policy==='shelter'&&s.battery<=s.cap*.85?'Shelter reserve':s.battery<=s.cap*.25?'Waiting for grid power':''
}

import {assayText as soilReading,assay as sampleAt} from './geology.js'
export function stations(s,cam,world){
 const o=s.o,list=[],r=cam?.rover||at(6.7,12.9),crew=o?.crew,alive=!s.lost&&!s.won
 const add=(id,name,icon,p,size,state,status,reason,details,actions,alert=false,extra={})=>{
  if(!p||!Number.isFinite(p.x+p.z))return
  const [w,d,h]=size
  list.push({id,name,icon,x:p.x,z:p.z,w,d,h,state,status,reason,details,
   actions:actions.filter(Boolean),alert:!!alert,...extra})
 }
 const reserve=o?.emergency&&act('Use emergency pack','rescue')
 const low=s.battery<.025*s.cap,flat=s.battery<.01
 const bank=f(s.battery,2)+' / '+f(s.cap)+' kWh · '+f(s.gen-s.draw)+' kW net'
 const isolate=o?.buildings.findIndex(b=>b.kind==='battery'&&!online(b)&&b.held>.001)??-1
 const reconnect=isolate>=0&&act('Reconnect charged skid','join:'+isolate+':dc')
 const shed=crew&&o.policy!=='shelter'&&act('Protect reserves','policy:shelter')
 const boost=crew&&o.policy!=='industry'&&act('Run industry','policy:industry')
 const powerFix=low?(reconnect||reserve||shed):boost
 const needsArray=alive&&s.builtP&&!s.kit
 const solar=needsArray&&first('Deploy solar wings','solar')
 const cell=needsArray&&first('Connect battery','cell')
 const belt=alive&&s.started&&!s.builtB&&first('Build conveyor','belt')
 const pipe=alive&&s.builtB&&!s.builtP&&first('Lay oxygen pipe','pipe')
 const start=alive&&!s.started&&first('Start harvester','start')
 const fast=alive&&s.kit&&s.mode!=='rush'&&first('Sprint','rush')
 const eco=alive&&s.kit&&s.mode!=='save'&&first('Eco','save')
 const hooked=crew&&o.buildings.findIndex(b=>b.kind==='water'&&!online(b))
 const link=o?.buildings.findIndex(b=>b.kind==='relay'&&!online(b))??-1
 const relay=link>=0?act('Connect relay','join:'+link+':dc'):o&&!running(o,'relay')?action('Place relay','add.relay'):null
 const restoreWater=crew&&hooked>=0&&focus('Find water station','built'+hooked)
 const activeAir=o?crew&&o.airCall:alive&&s.started
 const airBlocked=activeAir&&crew&&((o.policy==='shelter'||o.policy==='balanced'&&o.shadow)&&(o.shadow||s.battery<=.64*s.cap)&&s.oxygen>=.46)
 const starved=activeAir&&!airBlocked&&!s.buffer&&!s.tank&&!s.split
 const stocked=feedSource(s)
 const waiting=activeAir&&s.tank>=.159&&!s.builtP
 const initial=focus('Find harvester','miner')
 const print=o?.printing?act('Stop printer','off:printing'):act('Print kits','on:printing')
 const air=s=>f(s.oxygen*1000,0)+' / '+f(s.target*1000,0)+' g O₂'
 const guide=s.started?focus('Find O₂ plant','plant'):initial
 const charge=crew&&low
 const blocked=s.bin>=5
 const out=flat&&(s.throttle<.999||s.gen<=s.draw)
 const runningMine=s.dig>0
 add('miner','Harvester','cut',at(-12.7,0),[9,4.2,4.5],
  !s.started?idle:blocked?full:runningMine?run:out?power:idle,
  !s.started?'Ready to dig':blocked?belt?'Needs belt':'Hopper full':runningMine?'Mining ice':out?'No power':'Standby',
  !s.started?'Cut water ice into loads for the oxygen plant.':blocked?belt?'Connect the belt to move ice to the O₂ plant.':'The plant has enough ice. Mining restarts when a load leaves.':runningMine?'Cutting ice for life support.':out?'The habitat takes priority until storage recharges.':'Mining resumes when air or water is needed.',
  s.bin+' / 5 loads · '+s.made+' mined · 45 g each',
  [start||belt||pipe||solar||out&&powerFix,crew&&enter('miner'),fast,guide].filter(a=>a!==initial),!!belt&&blocked)
 const iceStatus=starved?(s.cargo.length?'Ice in transit':'Needs ice'):'Standby'
 const o2State=waiting?full:s.split||s.flow?run:airBlocked||activeAir&&out?power:starved?hold:idle
 const o2Status=waiting?'Tank full':s.split?'Making oxygen':s.flow?'Sending oxygen':airBlocked?'Grid hold':activeAir&&out?'Low power':iceStatus
 const o2Why=waiting?'The outlet needs a pipe to the habitat.':s.split?'Splitting water into oxygen and hydrogen.':s.flow?'Filling the habitat reserve.':airBlocked?'Grid policy is saving charge.':activeAir&&out?'Life support has priority.':starved?
  !s.builtB?'Connect the ice conveyor.':stocked?'The inlet is empty. Feed a load from the '+stocked+'.':s.cargo.length?'Waiting for the next load on the belt.':'Waiting for the harvester to fill the belt.':crew?'Restarts below 770 g in the habitat.':'Start mining to supply this plant.'
 const readyFeed=starved&&stocked&&feed
 const docking=alive&&s.eva===1&&nearBoots(cam,at(2.33,2.46),2.4)&&first('Connect spare cell','dock')
 add('plant','O₂ plant','o2',at(0,0),[5.9,4.7,6.4],o2State,o2Status,o2Why,
  s.buffer+' loads waiting · '+f(s.tank*1000,0)+' g in outlet · '+air(s),
  [docking,belt||pipe||solar||readyFeed||((airBlocked||out)&&powerFix),cell,fast,needIce],waiting||starved&&crew&&!s.cargo.length)
 if(s.builtB)add('belt','Ice conveyor','belt',at(-5.85,0),[5.7,1.7,1.48],s.belt?run:s.buffer>=6?full:starved?hold:idle,
  s.belt?'Moving ice':s.buffer>=6?'Inlet full':starved?'Needs ice':'Standby',
  s.belt?'Taking mined ice to the oxygen plant.':blocked?'Waiting for space at the plant.':'Starts when the plant calls for ice.',
  s.cargo.length+' loads on belt · '+s.feed+' sent',[pipe||readyFeed||fast,needIce,guide])
 if(s.builtP)add('pipe','O₂ pipe','pipe',at(5.5,0),[5,.88,1.1],s.flow?run:starved?hold:idle,
  s.flow?'Flowing':starved?'Needs oxygen':'Standby',s.flow?'Delivering oxygen to the habitat.':starved?'Waiting for the plant to split water.':'Valve opens when oxygen is available.',air(s),
  [solar||readyFeed,guide,focus('Check habitat','hab')])
 const baseStatus=crew?o.refuge?'Sheltering':charge?flat?'Flat battery':'Low battery':!s.oxygen?'No air':!o.water?'No water':'Life support':o?'Preparing landing':s.flow?'Receiving O₂':'Awaiting crew'
 const land=o&&!crew&&readyToLand(s)&&action('Clear landing','land')
 const build=o&&!crew&&((s.story?s.cap<landingReserve(s):!running(o,'battery'))?action('Place battery','add.battery'):!running(o,'water')?action('Place purifier','add.water'):null)
 add('hab','Habitat','home',at(12,0),[8.4,6.3,5.8],o?.refuge?broken:charge?power:crew&&(!s.oxygen||!o.water)?hold:crew||s.flow?run:idle,
  baseStatus,crew?o.refuge?'Restore air, water and power to bring the crew back.':charge?'Use a reserve pack or connect a charged skid.':!s.oxygen?'Oxygen reserve exhausted.':!o.water?'Reconnect a water station.':crew+' people aboard. Air and water come from local ice.':o?'The crew needs a purifier and '+f(s.story?landingReserve(s):5.5,1)+' kWh stored.':'Fill the oxygen reserve for the first landing.',
  air(s)+' · '+bank+(o?' · '+f(o.water,2)+' L water':''),
  [start||belt||pipe||solar||land||build,cell,crew&&(charge||o.refuge||!o.water||!s.oxygen)&&(reconnect||reserve),restoreWater,crew&&(boost||shed),guide],charge||o?.refuge||crew&&(!s.oxygen||!o.water))
 const roverName=r.vehicle==='clv'?'CLV-1':'Lunar Cruiser'
 const pickCell=alive&&s.kit&&!s.eva&&nearBoots(cam,at(2.42,12.8),2.4)&&first('Pick up cell','pickup')
 const load=crew&&o.sites.findIndex(a=>a.stock>=.45&&Math.hypot(a.x-r.x,a.z-r.z)<=17)
 const deliverAlloy=crew&&o.hauling&&Math.hypot(r.x+9,r.z-18)<17&&action('Unload alloy','deliverMetal')
 const takeAlloy=crew&&o.ingots&&!o.hauling&&!o.cargo&&!o.depot?.road&&Math.hypot(r.x+55,r.z+3)<12&&action('Load ingot','ingot')
 const driving=Math.abs(r.speed)>.05||r.autopilot
 const road=o?.depot?.road,loaded=road?.leg==='back'
 const swap=road&&!road.robot&&parked(r,loaded?camp:north,loaded?20:13)&&action(loaded?'Deliver cargo':'Collect cargo','exchange')
 const release=road?.robot&&action('Take over','roverstop')
 const cargo=swap||release||deliverAlloy||takeAlloy||(crew&&!road&&(o.cargo&&Math.hypot(r.x-3,r.z-22)<=19?action('Unload ice','drop'):!o.hauling&&!o.cargo&&load>=0&&action('Load ice','pickup.'+load)))
 const roadWhy=road?.robotHold||(!road?'':loaded?'Return the load to Hab 01.':'Collect the waiting load at North Depot.')
 add('rover',roverName,'drive',r,rotated(r.vehicle==='clv'?[4.6,2.9,2.9]:[7.6,5.2,5],r.yaw),
  road?.robotHold?hold:driving?run:idle,road?.robotHold||(driving?'Driving':'Parked'),roadWhy||(crew?r.autopilot?'Following an automatic course.':'Take the wheel or switch the work lamps.':'Available when the crew lands.'),
  f(r.km,2)+' km travelled · '+f(o?.cargo,2)+' kg ice',
  crew?[cargo,action('Drive','drive'),road&&!road.robot&&action(loaded?'Drive home':'Drive to North',loaded?'go.-1':'go.5'),action(r.lamps?'Lights off':'Lights on','lights'),action('Auto freight','roverdesk')]:[pickCell,guide],road?.robotHold)
 add('crew','Surface operator','helmet',at(-4.8,10.6),[1,.9,2.1],idle,'On station',crew?'Assign work at the landing site.':'Start with the harvester and trace the ice to the habitat.',bank,[crew&&action('Surface jobs','jobs'),guide])
 if(alive&&s.kit&&!s.eva)add('spare','Spare cell','battery',at(2.42,12.8),[.9,.7,.85],idle,'Charged','Approach on foot to pick up the spare cell.','3 kWh stored',[pickCell,focus('Find socket','socket')])
 add('socket','Plant socket','battery',at(2.33,2.45),[1,.78,1.42],s.eva===2?run:idle,s.eva===2?'Connected':'Service port',s.eva===1?'Bring the spare cell here on foot.':'The service bus joins the base battery.',bank,[docking,alive&&!s.eva&&s.kit&&focus('Find cell','spare'),guide])
 for(const [id,x] of [['west',-11],['east',2]])if(id==='west'||s.solar){
  add(id,id==='west'?'West solar':'East solar','sun',at(x,-12),[9,3,6],s.shade>.5?hold:run,s.shade>.5?'In shadow':'Generating','Panels track the sun. Stored power covers the ridge shadow.',f(s.gen)+' kW total supply · '+bank,[solar||eco||boost,cell||shed,focus('Find habitat','hab')])
 }
 for(const [id,name,points] of fixedLines){
  const [x,z]=points[Math.floor(points.length/2)]
  if(!o?.flow)add('bus'+name,name,'lines',at(x,z),[.5,.5,.24],run,'Connected','Permanent power trunk for the starter base.',bank,[focus('Inspect source',id==='east'&&!s.solar?'west':id),eco||shed||boost],false,{path:points})
 }
 if(!o)return list
 const controls=(b,i,k)=>{
  const live=connected(b,k),water=k==='pipe',tool=water?'hose':'cable'
  const local=!live&&b[k]&&nearBoots(cam,socket(b,k),3.25)
  return act((live?water?'Release ':'Isolate ':local?'Reseat ':'Reconnect ')+tool,(live?'cut:':'join:')+i+':'+k)
 }
 const latch=(b,i)=>channels(b).filter(k=>!connected(b,k)).map(k=>controls(b,i,k))
 const fix=worker(o)
 for(const [i,b] of o.buildings.entries()){
  const id='built'+i,k=b.kind,t=plans[k]
  if(!t)continue
  // On the survey sites the skid's own controller and inventory are
  // authoritative. No habitat thermostat, shared bank or fixed sockets.
  if(o.moon&&k!=='well'){
   const watts=f(b.kw||0,2)+' kW'
   const message={
    solar:b.kw?'Tracks sunlight at this location.':'No sunlight here. Wire the load to a lit array or another source.',
    battery:'This battery charges and discharges only through its own cables.',
    water:'Belt ice in. Pipe drinking water out.',
    relay:'A powered relay enables remote work and crawler dispatch.'
   }
   const details=k==='solar'?watts+' / 9 kW rated':k==='battery'?f(b.charge||0,2)+' / 6 kWh · '+watts:
    k==='water'?f(b.storage.water||0,3)+' L · '+f(b.storage.ice||0,3)+' kg ice · '+watts:
    watts+' · '+o.sites.filter(v=>v.scanned).length+' / '+o.sites.length+' fields surveyed'
   add(id,t.name,icons[k],b,rotated(footprint[k],b.yaw),b.state||idle,b.why||'Commissioning',message[k],details,
    k==='relay'?[action('Survey map','map')]:[],b.why==='No power'||b.why==='Flat battery')
   continue
  }
  const gaps=latch(b,i),dead=gaps.length>0
  const enabled=channels(b).filter(v=>connected(b,v)).map(v=>controls(b,i,v))
  const linked=focus('Find habitat','hab')
  let name=t.name,state=run,status='Online',why=t.hint,details='',orders=[],critical=false
  if(k==='water'){
   const hungry=o.waterCall&&!s.buffer&&!o.filterRate
   state=o.filterRate?run:!o.waterCall?idle:hungry?hold:power
   status=o.filterRate?'Purifying':!o.waterCall?'Standby':hungry?'Needs ice':'Grid hold'
   why=o.filterRate?'Filtering ice for drinking water.':!o.waterCall?'Restarts below 2.96 L in the habitat.':
    hungry?'Oxygen gets first use of the ice belt.':'Crew reserves or grid policy are limiting the pumps.'
   details=f(o.water,2)+' / '+f(o.waterCap)+' L · '+o.filtered+' filtered loads'
   orders=[hungry&&stocked&&feed,controls(b,i,'pipe'),controls(b,i,'dc'),hungry?needIce:powerFix]
   critical=hungry&&!s.cargo.length
  }else if(k==='battery'){
   name='Battery'
   const held=dead?b.held||0:6*s.battery/s.cap
   state=held<.02?power:held>=5.999?full:s.gen>s.draw?run:idle
   status=held<.02?'Flat battery':state===full?'Full':state===run?'Charging':s.draw>s.gen?'Discharging':'Standby'
   why=low?'Restore stored energy or reduce demand before the next shadow.':'Linked skids share the same state of charge.'
   details=f(held,2)+' / 6 kWh · Grid '+bank
   critical=low&&i===o.buildings.findIndex(b=>b.kind==='battery'&&online(b))
   orders=[low&&powerFix,low&&reserve!==powerFix&&reserve,...enabled,shed||boost]
  }else if(k==='relay'){
   state=o.noLink?power:run;status=o.noLink?'No power':'Connected'
   why=o.noLink?'The relay needs power before remote work resumes.':'Links workers and trucks to surveyed fields.'
   details='.5 kW · '+o.sites.filter(f=>f.scanned).length+' / 3 fields surveyed'
   orders=[o.noLink&&powerFix,crew&&action('Survey map','map'),...enabled,crew&&focus('Kepler Flats','field0')]
  }else if(k==='solar'){
   state=s.shade>.5?hold:run;status=s.shade>.5?'In shadow':'Generating'
   why='A western array stays in sunlight longer.'
   details='9 kW rated · '+bank
   orders=[...enabled,shed||boost,linked]
  }else if(k==='well'){
   const field=o.sites[b.site]
   if(!field)continue
   state=field.stock>=5.999?full:run
   status=state===full?'Storage full':'Drilling'
   why=state===full?'Collect ice to restart the independent bore.':'Collect ice in the rover or train a crawler.'
   details=field.name+' · '+f(field.stock,2)+' / 6 kg ice'
   orders=[!road&&!o.hauling&&!o.cargo&&Math.hypot(r.x-field.x,r.z-field.z)<=17&&field.stock>=.45&&action('Load rover','pickup.'+b.site),
    crew&&action('Drive to bore','go.'+b.site),crew&&(o.manual||o.free)&&act('Send crawler','haul:'+b.site),
    focus('Survey site','field'+b.site)]
  }
  if(dead){
   const pipeMissing=connected(b,'dc')
   state=pipeMissing?broken:power
   status=pipeMissing?'Hose open':'No power'
   why=pipeMissing?'The return hose is disconnected. The habitat cannot receive this water.':'The power cable is disconnected. Reconnect the skid to the grid.'
   orders=[...gaps,crew&&fix&&channels(b).some(key=>!connected(b,key)&&b[key])&&crewJob('Send '+fix.name,fix.id,'patrol')]
  }
  add(id,name,icons[k],b,rotated(footprint[k],b.yaw),state,status,why,details,orders,dead||critical)
  for(const line of channels(b)){
   if(o.flow&&line==='dc'&&b.dc)continue
   const wet=line==='pipe',missing=!connected(b,line),p=socket(b,line)
   const points=b[line]?path(b,line):null
   add(id+line,wet?'Water hose':'Power cable','lines',p,[.6,.6,Math.max(.54,p.rise+.22)],missing?broken:run,
    missing?b[line]?'Disconnected':'No line':'Connected',
    missing?'Reconnect the '+(wet?'water return to Hab 01.':'power lead to the mast.'):(wet?'Carries drinking water to Hab 01.':'Connects the '+name.toLowerCase()+' to the solar mast.'),
    name+' · '+(points?f(measure(b,line).length)+' m':'Empty reel'),
    [controls(b,i,line),focus('Inspect '+name,id),action('Route by hand','lay.'+i+'.'+line)],false,
    {path:points||[],parent:id})
  }
 }
 if(!crew)return instanceCards(s,list,cam)
 const waitingForMetal=o.machine&&!o.metal&&!o.casting&&o.components<6
 const noOre=o.order&&o.raw<.00001
 const iceLine=o.sites.findIndex(f=>f.well)
 const getOre=iceLine>=0&&(o.free||o.manual)?act('Send crawler','haul:'+iceLine):relay||focus('Locate bore','field0')
 const frame=o.machine?act('Stop frame press','off:machine'):act('Start frame press','on:machine')
 const q=o.quarry
 const carrier=o.bots?.find(b=>b.ticket==='metal'||b.job==='metal')
 const route=cutBelt(o)
 const attached=o.flow?route&&!route.paused:o.line?.belt&&o.line.rolling
 const cargoInFlight=o.flow?route?.packets.length:o.line?.load
 const sending=cargoInFlight||carrier?.carry&&carrier.ticket==='metal'||(attached||carrier)&&(o.ingots||q?.job==='smelt'||q?.cycle&&q.recipe==='smelt')
 const supplyMetal=sending?(attached||cargoInFlight?focus('Find belt',route?'line'+route.id:'alloyBelt'):focus('Find '+carrier.name,carrier.name)):
  relay&&!running(o,'relay')?relay:!q?action('Open West cut','watch'):
  !q.job&&!next(q)&&!o.ingots?focus('Extend West cut','bank'):act('Supply alloy','alloy')
 const inProgress=waitingForMetal&&sending
 const work=o.fabricatorKW||o.printRate||o.packRate
 const blockedShop=(o.printing&&o.parts<20||o.machine&&o.components<6||o.order)&&!work&&!waitingForMetal&&!noOre&&gate(o,s)
 add('bench','Workshop','build',at(-9,18),[7.2,4.5,3.4],
  waitingForMetal||noOre?hold:blockedShop?power:work?run:idle,
  inProgress&&noOre?'Needs field ice':inProgress?'Alloy on order':waitingForMetal?'Needs ingot':noOre?'Needs field ice':blockedShop?'Grid hold':o.fabricatorKW?'Pressing frame':o.packRate?'Packing ice':o.printRate?'Printing kits':'Standby',
  inProgress&&noOre?'Alloy is on its way. The cold press needs field ice. Send a crawler to a bore.':
  inProgress?(attached||o.line?.load?'The conveyor':carrier.name)+' will bring the next ingot from West cut.':
   waitingForMetal?'The frame press needs a 20 kg ingot. Order alloy from West cut.':
   noOre?'The cold press needs field ice. Dispatch a crawler to a working bore.':blockedShop||'Make frames from alloy or freeze field ice into trade pallets.',
  (o.metal||0)+' ingots · '+(o.components||0)+' frames · '+f(o.raw,2)+' kg ice · '+o.parts+' kits',
  [deliverAlloy,inProgress&&noOre&&getOre,waitingForMetal&&!deliverAlloy&&supplyMetal,!inProgress&&noOre&&getOre,blockedShop&&powerFix,frame,o.order?off:press,o.parts<20&&print],waitingForMetal&&!sending||noOre)
 const argo=at(30,-23)
 const unload=fix&&o.kitsLeft>0&&crewJob('Unload kits',fix.id,'kits')
 add('argo','Argo 02','supply',argo,[10,10,9.2],o.refuge?broken:idle,o.refuge?'Refuge':'Landed',
  o.refuge?'Crew taking shelter. Restore power and air.':'Send a worker to recover landed kits.',
  (o.kitsLeft??8)+' kits · '+o.emergency+' emergency packs',[o.refuge&&reserve,unload,action('Surface jobs','jobs'),focus('Habitat','hab')])
 const jobs=[0,1,2].filter(i=>!o.eva?.done.includes(i)&&!o.bots?.some(b=>b.job==='eva'+i||b.ticket==='eva'+i))
 function member(name,x,z,n){
  const j=jobs[n%jobs.length]
  const job=j!=null&&!(o.eva?.id>=0)&&!o.depot?.road&&action(trips[j].name,'sortie.'+j)
  add('person'+n,name,'helmet',at(x,z),[.95,.95,2.1],o.refuge?hold:idle,o.refuge?'Sheltering':'On watch',
   o.refuge?'Restore life support.':'Choose a field job or assign a worker.',crew+' aboard · '+f(o.stability,0)+'% integrity',
   [o.refuge&&reserve,job,action('Assign worker','desk'),focus('Check habitat','hab')])
 }
 member('Reyes',28.907,-15.738,0);member('Park',31.093,-15.738,1)
 if(o.annex){
  const p=annexSite(o),why=clearance(s)
  add('annex','Annex 02','home',p,[11.8,5.9,5],crew===4?run:idle,crew===4?'Occupied':o.rotation?'Inbound':'Standing by',
   crew===4?'Second watch on station.':why||'Life support is ready for two more people.',
   f(o.water,2)+' L · '+air(s),[action(cam?.inAnnex?'Leave annex':'Enter annex','room'),!why&&action('Admit 2 crew','approve'),restoreWater,focus('Habitat','hab')])
  if(crew===4&&!o.refuge&&cam?.inAnnex){member('Imani',p.x-3.31,p.z-1,2);member('Costa',p.x+3.31,p.z-1,3)}
 }
 for(const b of o.bots||[]){
  const scheduled=o.moon&&b.autoService&&(b.mode!=='dock'||o.parts>2||b.dust>=1&&availableStock(o,'kits')>=1)
  const fault=b.dust>=1&&!b.service&&!scheduled,starved=b.status==='Waiting for ingots',wait=/Waiting|Route|obstruct|charge|power/i.test(b.status)
  const id='orbit'+(b.id+1)
  add(b.name,b.name,'dispatch',b,[1.05,1.05,2.05],fault?broken:b.rolling||b.kw?run:wait?hold:idle,
   fault?'Service due':b.status||'Ready',fault?'Clean the joints at the berth. Service consumes one kit.':
    b.carry?'Delivering '+b.carry+' before changing jobs.':starved?sending?'Waiting for the next ingot from West cut.':'No ingots at the mill. Order an alloy batch.':
    b.wh<capacity*.6?'The berth charges when the grid has surplus power.':b.job?'Working the assigned ticket.':'Ready for an autonomous shift.',
   pct(b.wh/capacity)+' pack · '+pct(b.dust||0)+' dust · '+b.done+' deliveries',
   [fault&&b.mode==='dock'&&act('Service · 1 kit','service:'+b.id),starved&&(sending?focus('Check mill','mill'):supplyMetal),b.job?crewJob('Recall',b.id,'recall'):crewJob('Auto shift',b.id,'auto'),
    b.job!=='patrol'&&crewJob('Line patrol',b.id,'patrol'),enter(id),watch(id)],fault||/obstructed/.test(b.status))
 }
 for(const [n,x] of [[0,o.camp?.rack?.[0]??8],[1,(o.camp?.rack?.[0]??8)+2.8]]){
  if(n&&!(o.bots?.length>2))continue
  const group=o.bots?.slice(2*n,2*n+2)||[],kw=group.reduce((v,b)=>v+b.kw,0)
  add('dock'+n,'ORBIT berth','battery',at(x,o.camp?.rack?.[1]??18.5),[2.9,1.65,1.5],kw?run:idle,kw?'Charging':'Standby','Charges workers when power is available.',f(kw)+' kW · '+group.length+' workers',
   [powerFix,...group.map(b=>focus(b.name,b.name)),action('Dispatch','desk')])
 }
 const m=o.motors
 for(const [k,v] of Object.entries(m?.units||{})){
  if(!owns(o,k))continue
  const [id,name]=types[k],busy=v.mode==='auto'||v.mode==='park'
  const fault=v.recharge&&!m.charger,empty=v.charge<.003,charging=v.recharge&&/^Charging/.test(v.hold)
  const why=fault?'The charger is isolated. Restore it to refill this pack.':empty?'The traction pack is empty. Request a charge.':
   v.hold||((busy?'Heading for ':'Next stop · ')+targetName(v))
  // Opposing drivers may stop while the local planner works out a pass.
  // Keep both positions on the cards. Escalate a sustained standoff once,
  // at the first vehicle to stop. Fixed obstacles keep the shorter timer.
  const other=o.moon&&busy&&v.jammed>0&&Object.values(m.units).find(w=>w!==v&&
   (w.mode==='auto'||w.mode==='park')&&v.hold?.startsWith('Blocked · '+types[w.kind][0]+' at ')&&
   w.hold?.startsWith('Blocked · '+id+' at '))
  const blocked=other?v.jammed>=60&&(v.jammed>other.jammed||v.jammed===other.jammed&&id<types[other.kind][0]):
   v.jammed>15&&/blocked/i.test(v.hold)
  const alert=fault||empty&&!charging||(o.moon?
   blocked||/loading arms|charger offline/i.test(v.hold):
   /blocked|offline|grid|empty bin|pallet/i.test(v.hold))
  const dispatch=busy?motor('Hold',k,'hold'):motor(v.mode==='hold'?'Resume':'Dispatch',k)
  const repair=fault?motor('Restore charger',k,'charger'):empty&&!v.recharge?motor('Recharge',k,'charge'):
   /offline/i.test(v.hold)?relay||powerFix:/grid/i.test(v.hold)?powerFix:/empty bin/i.test(v.hold)?motor('Start excavator','digger'):
   /hopper full/i.test(v.hold)?motor('Send hauler','hauler'):/pallet/i.test(v.hold)?press:/loading arms/i.test(v.hold)?motor('Restart loaders',k,'loader'):null
  add(id,id+' · '+name,'fleet',v,rotated(k==='digger'?[5,3.6,4.4]:k==='hauler'?[8.3,3.5,3.8]:[6,3.2,3.6],v.yaw),
   fault?broken:charging?run:empty?power:v.hold?hold:busy||v.mode==='manual'?run:idle,
   charging?'Charging':empty?'Flat battery':v.hold||({idle:'Parked',auto:v.service?'Transferring':'Driving',park:'Parking',manual:'Manual',hold:'On hold'}[v.mode]),
   why,pct(v.charge/v.size)+' pack · '+loadText(v)+' · '+f(Math.abs(v.speed)*3.6)+' km/h',
   [repair,dispatch,watch(k),enter(k),!v.recharge&&v.charge<v.size-.01&&motor('Recharge',k,'charge')],alert)
 }
 for(const n of [0,1]){
  if(!owns(o,n?'crawler2':'crawler'))continue
  const v=vehicle(o,n),id=n?'crawler2':'crawler'
  if(v.route<0||!o.sites[v.route])continue
  const p=transit(v),block=v.wait||''
  add('crawler'+n,'Crawler 0'+(n+1),'fleet',p,[4.2,4.2,2.8],block?hold:run,block||'Hauling',
   block||'Running between '+o.sites[v.route].name+(o.moon?' and the freight berth.':' and Hab 01.'),
   f(v.pending,2)+' kg aboard · '+(v.loads||0)+' delivered',
   [block.includes('Store full')&&!o.order&&press,block.includes('offline')&&(relay||powerFix),act(v.hold?'Resume':'Hold','crawler:'+n+':'+(v.hold?'run':'hold')),watch(id),enter(id)],
   o.moon?/blocked/i.test(block):/offline|Store full/.test(block))
 }
 if(q){
  const step=q.job||next(q),stall=q.paused||q.hold,empty=!step
  const manual=act(({dig:'Cut one bucket',haul:'Haul to mill',tip:'Tip into bin',mill:'Form footings',smelt:'Separate alloy',blanket:'Pack insulation',back:'Return empty'})[step]||'Work','stroke:'+step)
  const cycle=act('Run one batch','batch')
  const cutState=stall?hold:q.job?run:idle
  const label=stall?q.hold||'On hold':q.job?stages[q.job][0]:empty?'Bank empty':'Ready'
  const main=q.paused?act('Resume','mill:resume'):o.noLink?(relay||powerFix):stall?powerFix:q.job?act('Hold','mill:hold'):empty?act('Extend · 3 kits','recut'):manual
  const auto=trained(q)&&act(q.auto?'Stop repeat':'Repeat','mill:'+(q.auto?'once':'repeat'))
  const details=q.bank+' kg in bank · '+q.bed+' kg aboard · '+f(q.kw)+' kW'
  const tip=q.hold||(!step?'Expose a fresh bench for three kits.':q.job?'Processing the current batch at West cut.':'Load two buckets, tip into the mill and return empty.')
  add('cut','West cut','grade',at(-59,-20),[4.4,4,4],cutState,label,tip,details,[main,auto||!q.job&&!empty&&cycle,enter('excavator'),watch('excavator')],!!q.hold&&!q.paused)
  add('tipper','Tipper','cut',location(q),[3.4,5.1,3.3],cutState,label,tip,details,[main,enter('tipper'),watch('tipper'),auto])
  add('bank','Regolith bank','grade',at(-59,-24),[5,4,3],q.bank?run:idle,q.bank?'Exposed':'Exhausted','Each bucket transfers 80 kg to the tipper.',details,[main,!q.job&&!empty&&cycle,focus('Mill','mill')])
  add('mill','West mill','build',at(-55,-3),[4,4,4],cutState,label,tip,q.bin+' kg in bin · '+(o.ingots||0)+' ingots ready',
   [takeAlloy,main,o.ingots&&fix&&crewJob('Haul ingots',fix.id,'metal'),q.recipe!=='smelt'&&act('Choose alloy','recipe:smelt'),q.recipe!=='mill'&&act('Form footings','recipe:mill'),q.recipe!=='blanket'&&q.layers<3&&act('Pack insulation','recipe:blanket'),auto])
 }
 const c=o.civil
 if(c?.pose&&owns(o,'grader'))add('grader','GR-01','grade',c.pose,rotated([7,4,3.8],c.pose.yaw),c.hold?hold:c.jobs.length?run:idle,c.hold||c.pose.action||'Ready',
  c.hold||'Survey and grade foundations or move loose soil.',f(c.charge)+' kWh · '+f(c.stock/1000)+' m³ banked',
  [enter('grader'),c.jobs.length&&act(c.held?'Resume grading':'Hold grader','grader:'+(c.held?'run':'hold')),action('Survey','civil'),watch('grader')])
 if(m){
  const bays=serviceBays(o),dispatch=motor('Send WT-01','tanker')
  const dig=motor('Start excavator','digger')
  const transport=motor('Send AH-01','hauler')
  add('pit','Borrow pit','grade',bays.pit,[7,6,.65],m.soil>=8000?full:idle,m.soil>=8000?'Hopper full':'Ready to dig','Load the hopper with EX-01. AH-01 carries soil to the base.',f(m.dug/1000)+' m³ extracted',[m.soil>=8000?transport:dig,enter('digger'),watch('digger')])
  add('hopper','Soil hopper','grade',bays.bin,[4,4,2.3],m.soil>=8000?full:m.soil<400?hold:idle,m.soil>=8000?'Full':m.soil<400?'Needs soil':'Ready to load','Send AH-01 when 400 L are ready.',m.soil+' / 8000 L',[m.soil<400?dig:transport,focus('Borrow pit','pit')])
  if(o.moon){
   for(const [key,p,title] of [['store',bays.store,'Cold store bay'],['exchange',bays.north,'Exchange bay']]){
    if(!p)continue
    add(key+'Bay',title,'trade',p,[6,4,2],m.loader?idle:broken,m.loader?'Ready':'Loaders off',
     'UT-01 trades 1.2 kg ice for two ingots. ORBIT can carry them to a press.',(m.traded||0)+' ingots returned',
     [m.loader?motor('Send UT-01','utility'):motor('Start loaders','utility','loader'),enter('utility'),watch('utility')])
   }
  }
  for(const [k,p] of [['north',o.moon?bays.ballast:bays.north],['home',bays.home]]){
   if(!p)continue
   const home=k==='home'
   add(k+'Pump',o.moon?p.name:home?'Hab 01 bay':'North bay','drop',p,[6,4,3],!m.loader?broken:idle,!m.loader?'Loaders off':home?'Receiving':'Loading',
    home?'Water from the reservoir stores heat for the long night.':'The tanker can haul 400 L per trip.',
    m.water+' L left at '+(o.moon?'exchange':'North')+' · '+m.ballast+' L at home',
    [!m.loader&&motor('Start loaders','tanker','loader'),dispatch,watch('tanker')],!m.loader&&!home)
  }
 }
 add('depot','North Depot','trade',receiver,[12,12,5.3],o.flight?run:idle,o.flight?'Transfer':'Standby',
  'Exchange a sealed pallet here or collect cargo shipped from Earth.',
  available(o)+' pallets · '+(o.depot?.received||0)+' received',
  [m&&m.water&&motor('Dispatch WT-01','tanker'),action('Drive there','go.5'),supply])
 const fship=o.supply?.flight,rack=o.supply?.rack||[]
 for(const [n,a] of rack.entries()){
  // Identical slot spacing to the visible cargo apron. Track the pod by
  // manifest id so that emptying the first slot cannot reroute its neighbour.
  const g=goods[a.id],pos=at(155+(n%3-1)*1.24,-124+(n<3?9.371:7.758))
  const why=a.via==='hold'?'':transferHold(o,r,a.uid,a.via)
  const orders=[...new Set([a.via,'utility','rover','kite'])]
   .filter(k=>k!=='hold'&&!transferHold(o,r,a.uid,k))
   .map(k=>act('Send '+modes[k],'pod:'+a.uid+':'+k))
  add('pod'+a.uid,g.name,'supply',pos,[1.1,1.47,1.87],why?hold:idle,why||'On the rack',
   why?'Choose another carrier or clear the hold.':'Send a carrier to bring this pod home.',
   g.n+' '+g.unit+' · '+g.kg+' kg · '+modes[a.via],[...orders,supply],!!why)
 }
 add('tern','Tern pad','supply',at(155,-124),[13,13,9],fship?run:idle,fship?fship.unloaded?'Departing':'Inbound':'Ready',
  'Cargo lands here before the final haul to base.',(o.supply?.rack.length||0)+' pods waiting',
  [rack.length&&focus('Inspect pod','pod'+rack[0].uid),fship&&action('Watch Tern','arrival.watch'),supply,focus('Find depot','depot')])
 for(const [i,p] of ridge.entries()){
  const close=near(r,i)
  add(p.name,p.name,'sun',p,[p.r*2,p.r*2,5],o.field&&!o.field.done?run:idle,o.field?.done?'Surveyed':o.field?'On survey':'Unvisited',
   i?'Swap the expedition instrument pack here.':'Align the instrument to recover research data.',
   o.field?f(o.field.wh,0)+' Wh available':'320 Wh expedition pack',
   [o.field&&!o.field.done&&close&&(i?action('Swap pack','swap'):action('Recorder','dish')),
    action('Drive there','go.'+(3+i)),action('Expedition','expedition')])
 }
 const a=o.authority
 if(a?.hub){
  const connect=(id,label)=>grid((a[id]?'Isolate ':'Connect ')+label,'switch:'+id)
  const home=connect('home','Hab feed'),skid=o.refinery&&connect('yard','refinery')
  const details=f(a.bank)+' / 8 kWh · '+f(a.lossKW,2)+' kW line loss'
  add('powerhub',powerSites.hub.name,'bolt',powerSites.hub,[8,4,4],a.homeKW||a.yardKW?run:idle,a.homeKW||a.yardKW?'Supplying power':'Standby',
   'Route ridge power between the habitat, battery and refinery.',details,[home,skid,grid('Charge first','order:bank'),grid('Habitat first','order:home')])
  for(const k of ['home','yard','solar','fission']){
   const generator=k==='solar'||k==='fission',p=generator?powerSites[k]:k==='home'?at(12,0):yard
   if(generator&&!a[k])continue
   const on=a[generator?k+'On':k],kw=a[k+'KW']
   const toggle=generator?grid(on?'Switch off':'Start generator','switch:'+k):k==='home'?home:skid
   const why=on?'Connected to the East substation.':'The breaker is open. Close it to supply the grid.'
   const output=f(kw)+' kW · '+details
   const hub=focus('Find hub','powerhub')
   if(generator)add('power'+k,p.name,'bolt',p,k==='solar'?[7,17,6.8]:[11,7,7],on?run:idle,on?'Generating':'Off',why,output,[toggle,hub])
   const from=powerSites.hub
   // Long feeders are buried in the road. Pick the exposed ends only.
   const length=Math.hypot(p.x-from.x,p.z-from.z)
   const point=d=>[from.x+(p.x-from.x)*d/length,from.z+(p.z-from.z)*d/length]
   for(const [start,end,suffix] of generator?[[0,length,'']]:[[0,11,''],[length-9,length,'-end']]){
    add('feeder'+k+suffix,(p.name||(k==='home'?'Habitat':'Refinery'))+' feeder','lines',at(...point((start+end)/2)),[.45,.45,.24],
     on?run:idle,on?'Connected':'Isolated',why,output,[toggle,hub],false,{path:[point(start),point(end)],rise:.049})
   }
  }
 }
 if(o.cell){
  const b=o.cell,empty=o.fuel<=0
  add('stack','Fuel cell','bolt',stackSite,[4,3.4,3],b.kw?run:b.mode==='off'?idle:empty?hold:idle,
   b.kw?'Supplying power':b.mode==='off'?'Off':empty?'Needs fuel':'Standby',
   empty?'Refine field ice to produce hydrogen and oxygen.':'Backup starts at 35% battery and stops at 55%.',
   f(b.kw)+' kW · '+f(o.fuel)+' kg fuel',
   [empty&&!o.crack&&act('Start refining','on:crack'),b.mode!=='backup'&&act('Backup mode','cell:backup'),b.mode!=='night'&&act('Night mode','cell:night'),b.mode!=='off'&&act('Switch off','cell:off')])
 }
 if(o.refinery){
  const why=!o.crack?'Off':o.fuel>=17.999?'Full':!o.raw?'Needs field ice':o.cell?.kw?'Fuel cell active':o.refineryKW?'Refining':'Grid hold'
  add('yard','Refinery','trade',yard,[7,6,6],!o.crack?idle:!o.raw?hold:o.fuel>=17.999?full:o.refineryKW?run:hold,
   why,'Split field ice into propellant. The fuel cell and Kite use the same tanks.',
   f(o.raw,2)+' kg ice · '+f(o.fuel,2)+' / 18 kg fuel · '+f(o.refineryKW)+' kW',
   [o.crack?act('Stop refining','off:crack'):act('Start refining','on:crack'),!o.raw&&getOre,why==='Grid hold'&&powerFix,o.cell&&focus('Fuel cell','stack'),o.pad&&focus('Kite pad','port')],o.crack&&!o.raw)
 }
 if(o.pad){
  const why=launchHold(o)||(!available(o)?'Seal a pallet':o.depot&&!o.depot.stock.feed?'No alloy at North':'')
  const fly=action('Launch for alloy','flight.feed')
  const status=o.flight?'Kite in flight':why||'Ready'
  add('port','Kite pad','supply',port,[11,11,o.flight?1.5:6.6],o.flight?run:why?hold:idle,status,
   'Trade one sealed pallet and 9 kg of propellant for two alloy ingots.',f(o.fuel)+' kg · '+available(o)+' pallets',
   [o.flight?watch('kite'):!why?fly:!o.refinery?action('Install refinery','unit.refinery'):!available(o)?press:!o.crack&&act('Start refining','on:crack'),
    (!why||o.flight)&&enter('kite'),o.refinery&&focus('Refinery','yard'),action('Spaceport','desk.port')])
  if(o.flight){
   const p=flightPose(o.flight.t,world?.height||(()=>0),o.flight.trim,padOf(o))
   add('kite','Kite','supply',p,[4,4,5.5],run,o.flight.t<28?'Outbound':o.flight.t<40?(o.moon?'At exchange':'At North'):'Returning','Take the controls to trim the flight.',f(p.y)+' m elevation',[watch('kite'),enter('kite')],false,{y:p.y})
  }
 }
 const line=o.line
 if(line?.store){
  const details=f(o.raw,2)+' / '+f(capacityKg(o))+' kg ice · '+f(line.water,2)+' L'
  const info='Field ice supplies the cold press and refinery.'
  add('works',o.flow?'Warehouse':'South works','build',works,[3.5,4,4.1],o.raw>=capacityKg(o)?full:idle,o.raw>=capacityKg(o)?'Full':'Storage',info,details,
   [o.order?off:press,getOre,line.cell&&focus('Assembly cell','assembly'),action('Economy','economy')])
  if(line.tank&&!o.flow)add('waterMain','Water main','pipe',at(-10.39,47),[3.6,3.7,4],line.pump||line.supply?run:idle,
   line.mode==='off'?'Off':line.supply?'Feeding Hab':line.pump?'Melting ice':'Standby',
   'Uses spare ice for drinking water when the purifier is connected.',details,[tool('Auto feed','water:auto'),tool('Fill only','water:fill'),tool('Off','water:off'),restoreWater])
  if(line.cell&&!o.flow){
   const why=reason(o)
   add('assembly','Assembly cell','build',at(-17.6,47),[4,4,4.1],line.motor?run:!line.run?idle:hold,why,
    'Cut ingots into blanks, then assemble drives or fasteners.',line.blanks+' blanks · '+line.drives+' drives · '+f(line.motor)+' kW',
    [why.includes('ingot')&&supplyMetal,tool(line.run?'Stop cell':'Start cell','run'),tool(line.product==='drive'?'Make kits':'Make drives','product:'+(line.product==='drive'?'kits':'drive')),tool(line.repeat?'One batch':'Repeat','repeat')],line.run&&!line.motor&&why.includes('ingot')&&!sending)
  }
  if(line.belt&&!o.flow)add('alloyBelt','Alloy conveyor','belt',at(...transferPath(o)[1]),[1.5,1.5,9],line.beltKW?run:!line.rolling?idle:hold,
   line.beltKW?'Moving alloy':!line.rolling?'Stopped':line.load?'Grid hold':'Waiting for alloy',
   'Carries ingots from the mill to the workshop rack.',line.moved+' ingots moved · '+f(line.beltKW)+' kW',
   [tool(line.rolling?'Stop belt':'Start belt','roll'),!sending&&!o.ingots&&supplyMetal,q&&focus('West mill','mill')],false,{path:transferPath(o),rise:8.66})
 }
 const region=o.region
 const field=(i,label,key)=>action(label,'field.'+i+'.'+key)
 const kitComing=d=>m?.units.utility?.trip?.site===d.id||o.moon&&region.queue.some(j=>j.site===d.id&&j.kind==='utility'&&
  (o.parts>=j.amount||availableStock(o,'kits')>=j.amount))
 function equipment(d,a,orders,isHub){
  const k=a.kind
  if(a.state==='planned'||!fieldNames[k])return
  const down=a.state==='fault'&&!(o.moon&&(d.ticket===a.id||d.maintenance&&kitComing(d))),work=a.state==='active'||!!a.kw,assembling=a.state==='building'
  const filled=Object.keys(a.capacity).some(key=>a.storage[key]&&a.storage[key]>=a.capacity[key]-1e-6)
  const storage=Object.entries(a.storage).map(([k,n])=>f(n)+' '+({ice:'kg ice',water:'L',charge:'kWh',kits:'kits',blocks:'blocks',jacket:'L'}[k]||k))
  const state=down?broken:work||assembling?run:filled?full:!isHub&&d.issue?hold:idle
  const desc=down?'Filter spent':assembling?'Building':work?k==='solar'?'Generating':'Running':filled?'Full':d.alert||'Standby'
  const purpose=down?'Send a kit and assign a filter change.':d.alert||({rack:'Holds kits for construction and service.',drill:'Converts the deposit into feedstock.',
    plant:'Purifies ice to fill the field tank.',tank:isHub?'Feeds the colony or holds water for heating.':'WT-01 collects water here.',
    solar:'Local storage keeps this field running in shadow.',survey:'Surveys this deposit and assembles its equipment.',cassette:'Stores heat for the next shadow.'}[k])
  add(a.id,fieldNames[k],icons[k],a,rotated(fieldSizes[k],a.yaw),state,desc,purpose,[d.name,...storage,f(a.kw)+' kW'].join(' · '),orders,false,
   o.moon&&!isHub&&k==='solar'?{instance:a.id}:{})
  const target={cassette:'tank',tank:'plant',drill:'plant',plant:'solar',rack:'tank'}[k]
  if(!target)return
  let b
  for(const p of d.items)if(p.state!=='planned'&&p.kind===target&&(!b||Math.hypot(p.x-a.x,p.z-a.z)<Math.hypot(b.x-a.x,b.z-a.z)))b=p
  if(b)add(a.id+'-line',k==='plant'?'Power lead':'Transfer line','lines',at((a.x+b.x)/2,(a.z+b.z)/2),[.5,.5,.35],state,desc,
   fieldNames[k]+' to '+fieldNames[b.kind]+'.',d.name,[focus(fieldNames[k],a.id),focus(fieldNames[b.kind],b.id)],false,
   {path:[[a.x,a.z],[b.x,b.z]],parent:a.id})
 }
 if(o.moon||o.buildings.some(b=>b.kind==='relay'))for(const [i,p] of o.sites.entries()){
  const d=region?.districts[i],started=d&&['building','running','paused','depleted'].includes(d.status)
  const id='field'+i,orders=[],lowKit=d?.issue==='kits'
  const inbound=d&&kitComing(d)
  const collecting=d&&m?.units.tanker?.trip?.site===d.id
  const trouble=!!d?.issue&&!(d.issue==='kits'&&inbound||d.issue==='full'&&(o.moon||collecting)||d.issue==='service'&&(d.ticket||o.moon&&d.maintenance))
  if(o.moon&&!started){
   const kind=o.moon.site==='apollo-17'?'drill':'miner'
   const q=sampleAt(o,p.x,p.z,kind),distance=Math.hypot(r.x-p.x,r.z-p.z)
   const fieldJob=action(q.surveyed?'Drill core':'Survey here','sample.core')
   add(id,p.name,'nav',p,[3.2,3.2,4],idle,q.drilled?'Cored':q.surveyed?'Surveyed':'Unsurveyed',
    soilReading(o,p.x,p.z,kind),Math.round(distance)+' m from Cruiser',
    [distance<16&&cam.mode==='drive'&&fieldJob,action('Drive to beacon','go.'+i),action('Mark site','locateSite.'+i),
     q.drilled&&action(kind==='miner'?'Place harvester':'Place drill','add.'+kind),kind==='miner'&&q.drilled&&field(i,'Build district','start')])
   if(d)for(const a of d.items)equipment(d,a,orders,false)
   continue
  }
  if(o.noLink)orders.push(relay||powerFix)
  if(!p.scanned&&d?.status!=='surveying')orders.push(field(i,'Dispatch surveyor','survey'))
  if(p.scanned&&!started)orders.push(field(i,'Build district','start'))
  if(started){
   const buildKit=field(i,'Send kits','kits')
   const send=field(i,'Send tanker','water')
   if(lowKit)orders.push(inbound?focus('Find UT-01','UT-01'):buildKit)
   if(d.health<=20&&!d.ticket&&!lowKit)orders.push(field(i,'Replace filter','repair'))
   if(d.status==='paused')orders.push(field(i,'Resume','resume'))
   if(stock(d,'water')||d.status==='running')orders.push(collecting?focus('Find WT-01','WT-01'):send)
   if(d.status==='running')orders.push(field(i,'Pause plant','pause'))
   orders.push(field(i,region.lanes[id]?.auto?'Manual freight':'Auto freight','auto'))
   orders.push(field(i,d.maintenance?'Manual service':'Auto service','service'))
  }
  if(p.scanned&&!p.well)orders.push(action('Install ice bore','bore.'+i))
  orders.push(action('Drive to beacon','go.'+i))
  const status=lowKit&&inbound?'Kits in transit':d?.issue==='full'&&collecting?'Tanker inbound':d?.alert||(d?.status==='surveying'?'Surveying':started?d.status:p.scanned?'Surveyed':'Ready to survey')
  const note=p.scanned?f(p.grade)+'% ice by mass'+(started?' · '+f(stock(d,'water'))+' L · '+f(d.charge)+' kWh':''):'Dispatch a surveyor to measure ice content.'
  add(id,p.name,'nav',started?d:p,[3.2,3.2,4.1],d?.issue==='power'?power:trouble?hold:started?run:idle,status,
   lowKit&&inbound||d?.issue==='full'&&collecting?'Freight is already assigned. Follow the vehicle to check progress.':d?.alert||'Use field ice for production or build a self-powered water district.',note,orders,trouble)
  if(started)add('deposit'+i,p.name+' deposit','ice',p,[3.4,3,.98],d.deposit?idle:hold,d.deposit?'Surveyed':'Depleted',
   'The drill draws down this deposit each time it runs.',f(d.deposit,0)+' kg remaining',[focus('Field station',id),...orders])
  if(d)for(const a of d.items)equipment(d,a,orders,false)
 }
 if(region&&(region.watch||region.districts.some(d=>['building','running','paused','depleted'].includes(d.status)))){
  const i=0,w=region.watch
  for(const a of region.hub.items)equipment(region.hub,a,[
   o.moon?false:w?.active?field(i,'Bank heat','bank'):region.received>=40&&field(i,'Begin night run','begin'),
   field(i,'Supply crew','crew'),field(i,'Feed plant','plant'),field(i,'Keep reserve','reserve')],true)
 }
 if(o.moon){
  const absent=new Set(['miner','plant','hab','crew','socket','west','east','bench','argo','person0','person1','annex','person2','person3','Faraday Array','Sun Gate','depot','works','powerhub','powersolar','powerfission','powerfarm','powerplant','stack','yard','port','assembly'])
  if(!owns(o,'cruiser'))absent.add('rover')
  if(!owns(o,'utility')){absent.add('storeBay');absent.add('exchangeBay')}
  if(!owns(o,'tanker')){absent.add('northPump');absent.add('homePump')}
  if(!owns(o,'digger')){
   absent.add('pit')
   if(!owns(o,'hauler'))absent.add('hopper')
  }
  for(let i=list.length-1;i>=0;i--)if(absent.has(list[i].id))list.splice(i,1)
  const car=list.find(v=>v.id==='rover')
  if(car){
   car.reason='Drive to a prospect, survey the ground, then drill a core.'
   car.actions=[action(driving?'Step out':'Drive','drive'),action(r.lamps?'Lights off':'Lights on','lights'),action('Choose prospect','map')]
   if(o.cargo)car.actions.unshift(action('Unload ice','sample.deposit'))
  }
 }
 instanceCards(s,list,cam)
 if(o.moon){
  addRidgeActions(o,list)
  if(o.flow)diagnose(o,list)
  if(o.winter)serviceCards(o,list)
 }
 else markSortie(s,cam,list)
 if(o.camp)campCards(o,list,cam,add)
 if(o.watch)crewCards(o,add,list)
 // A held control is a discrete order. Avoid duplicate actions when two
 // remedies point to the same backup pack or charge controller.
 return list.map(p=>{
  if(o?.growth)p.actions=p.actions.filter(({cmd})=>{
   if(/^(?:go\.|pickup\.|sample\.|drive$)/.test(cmd))return owns(o,'cruiser')
   if(cmd.startsWith('site:haul:'))return owns(o,'crawler')
   const unit=cmd.match(/^(?:site:motor:|motors\.(?:watch|enter)\.)(\w+)/)
   return !unit||owns(o,unit[1])
  })
  p.actions=p.actions.filter((a,i,all)=>all.findIndex(b=>b.cmd===a.cmd)===i)
  return p
 })
}

function supplyAlloy(o){
 const q=o.quarry
 if(!q)return 'Commission West cut first'
 if(o.noLink||!running(o,'relay'))return 'Restore the survey relay'
 if(o.refuge)return 'Restore life support first'
 const route=cutBelt(o)
 const belt=o.flow?route&&!route.paused:o.line?.belt&&o.line.rolling
 const loaded=o.flow?route?.packets.length:o.line?.load
 const trip=o.bots?.some(b=>b.job==='metal'||b.ticket==='metal')||loaded
 const available=worker(o)
 if(!belt&&!trip&&!available)return 'Free a worker or start the alloy belt'
 const inTransit=loaded||o.bots?.some(b=>b.carry&&b.ticket==='metal')
 if(!o.ingots&&!inTransit){
  if(!q.bank&&!q.bed&&!q.bucket&&!q.bin&&!q.batch)return 'Extend West cut before the next batch'
  if(q.batch&&q.job!=='smelt')return 'Finish the current mill batch first'
 }
 if(!belt&&!trip&&!assign(o,available.id,'metal'))return 'Worker unavailable'
 if(!o.ingots&&!inTransit){
  q.recipe='smelt';q.paused=false;q.cycle=true
 }
 return (belt?'Conveyor':available&&!trip?available.name:'Worker')+' assigned to West cut'
}

// All state-changing commands check live inventory and validate their
// target again. No production is granted here; existing systems step it.
export function stationAction(s,cmd,cam){
 if(!cmd.startsWith('site:'))return null
 const [,key,arg,op]=cmd.split(':'),i=Number(arg),o=s.o
 const stale='Changed since selection · Check the current status'
 if(!o)return stale
 if(key==='cut'||key==='join'){
  const b=o.buildings[i]
  if(!b||!channels(b).includes(op)||!plans[b.kind])return stale
  const open=key==='cut'
  if(connected(b,op)!==open)return stale
  const name=op==='pipe'?'Water hose':'Power cable'
  const local=!open&&b[op]&&nearBoots(cam,socket(b,op),3.25)
  const result=local?reseat(s,b,op,...cam.getPosition()):setLine(s,b,op,b[op]||[],open)
  if(!result)return 'Check the route length and sockets'
  const msg=name+(open?' released':' connected')+(result==='kit'?' · +1 kit':'')
  record(o,plans[b.kind].name,msg)
  return msg
 }
 if(key==='rescue'){
  if(!o.refuge&&s.battery>=.025*s.cap&&o.water&&s.oxygen)return stale
  return rescue(s)?'Emergency pack connected':'No emergency packs available'
 }
 if(!o.crew)return stale
 const q=o.quarry
 switch(key){
  case 'pod':{
   if(!['utility','kite','rover'].includes(op)||!o.supply?.rack.some(a=>a.uid===i))return stale
   return sendPod(o,cam?.rover,i,op)||modes[op]+' assigned to pod '+i
  }
  case 'feed':{
   const src=feedSource(s)
   if(!src)return 'No ice available or inlet full'
   if(s.bin)s.bin--
   else o.raw-=.045
   s.buffer++
   return 'Moved 45 g from '+src+' to the plant'
  }
  case 'on':case 'off':
   if(!['machine','printing','order','crack'].includes(arg)||arg==='crack'&&!o.refinery||arg==='printing'&&key==='on'&&o.parts>=20)return stale
   o[arg]=key==='on'
   if(arg==='order')delete o.sealOnce
   return ({machine:'Frame press',printing:'Printer',order:'Cold press',crack:'Refinery'})[arg]+(o[arg]?' enabled':' stopped')
  case 'policy':
   if(!['industry','balanced','shelter'].includes(arg))return stale
   o.policy=arg;return 'Grid priority · '+arg
  case 'cell':return configure(o,'mode',arg)?'Fuel cell · '+arg:stale
  case 'grid':return authorityAction(s,arg,op)?'Grid settings updated':stale
  case 'line':return lineAction(o,arg,op)?'South works updated':stale
  case 'alloy':return supplyAlloy(o)
  case 'recipe':
   if(!q||!['smelt','mill','blanket'].includes(arg)||arg==='blanket'&&q.layers===3)return stale
   q.recipe=arg;return 'Next batch · '+stages[arg][0]
  case 'stroke':return q&&order(q,arg)?stages[arg][0]:stale
  case 'batch':
   if(!q||q.job||!next(q))return stale
   q.cycle=true;q.paused=false;return 'One batch requested'
  case 'mill':
   if(!q)return stale
   if(['repeat','once'].includes(arg)&&trained(q)){
    q.auto=arg==='repeat';if(q.auto)q.paused=false
    return q.auto?'Repeat enabled':'Repeat stopped'
   }
   if(!q.job||!['hold','resume'].includes(arg))return stale
   q.paused=arg==='hold';return q.paused?'Mill on hold':'Mill running'
  case 'recut':
   if(!q||q.job||q.atMill||q.bank||q.bed||o.parts<3)return stale
   q.bank=1280;o.recut=(o.recut||0)+1;o.parts-=3
   record(o,'New face','West cut extended. 1,280 kg exposed.')
   return 'West cut extended · 1,280 kg'
  case 'haul':{
   const n=o.route<0?0:(o.second?.route??-1)<0?1:o.route===i?0:1
   return direct(o,n,i)?'Crawler 0'+(n+1)+' assigned to '+o.sites[i].name:stale
  }
  case 'crawler':{
   const v=i===0?o:i===1?o.second:null
   if(!v||v.route<0)return stale
   v.hold=op==='hold';return v.hold?'Crawler on hold':'Crawler resumed'
  }
  case 'service':return service(o,i)?'Service started':'Dock and reserve one kit'
  case 'worker':
   if(!o.bots?.[i])return stale
   return assign(o,i,op)?o.bots[i].name+' · '+o.bots[i].status:stale
  case 'motor':{
   const m=o.motors,v=m?.units[arg]
   if(!v||!Object.hasOwn(types,arg)||!['dispatch','charge','hold','loader','charger'].includes(op))return stale
   if(op==='charge'&&(v.recharge||v.charge>=v.size-.001)||['loader','charger'].includes(op)&&m[op])return stale
   if(!motorOrder(o,arg,op))return stale
   if(op==='charge'&&v.mode==='idle')v.mode='park'
   return types[arg][0]+' · '+({dispatch:'Dispatched',charge:'Charge requested',hold:'On hold',loader:'Loading enabled',charger:'Charger restored'})[op]
  }
  case 'grader':
   if(!o.civil?.jobs.length)return stale
   o.civil.held=arg==='hold';return o.civil.held?'Grading on hold':'Grading resumed'
 }
 return stale
}

const legacyIDs={refinery:'yard',annex:'annex',pad:'port',cell:'stack',tower:'powerhub',farm:'powersolar',reactor:'powerfission',warehouse:'works',tank:'waterMain',assembly:'assembly'}
const machines=new Set(['miner','plant','belt','pipe','bench','smelter','press','drill','thermal'])
function instanceCards(s,list,cam){
 const o=s.o
 if(!o.layout)return list
 const index=new Map(list.map(p=>[p.id,p]))
 function tools(p,b){
  p.instance=b.id
  if(unlocked(s,b.kind))p.actions.push(action('Copy','copy.'+b.id))
  if(!b.starter)p.actions.push(action('Remove','remove.'+b.id))
 }
 for(const [i,b] of o.buildings.entries()){
  const p=index.get('built'+i)
  if(p){
   tools(p,b)
   if(o.camp&&b.kind==='water')communityCard(o,b,p)
  }
 }
 const assigned=new Set()
 for(const b of o.layout.items){
  const k=b.kind,c=catalogue[k]
  if(b.field!=null){
   const p=index.get(b.id)
   if(p)tools(p,b)
   continue
  }
  if(b.starter){
   const p=index.get(k==='solar'?b.x<0?'west':'east':k)
   if(p)tools(p,b)
   continue
  }
  const original=o.moon||o.flow&&k==='assembly'?false:k==='pad'?padOf(o).id===b.id:!assigned.has(k)
  assigned.add(k)
  let p=original&&index.get(legacyIDs[k])
  const [w,d,h]=rotated([c.w,c.d,c.h],b.yaw)
  if(!p){
   p={id:'unit'+b.id,name:c.name,icon:c.icon,x:b.x,z:b.z,w,d,h,state:b.state||idle,
    status:b.why||'Commissioning',reason:c.hint,details:'',actions:[],alert:false}
   if(k==='pad'){
    p.actions.push(action('Set departure pad','launchat.'+b.id))
    p.status='Standby'
   }else if(k==='cell')p.actions.push(focus('Set reserve policy','stack'))
   else if(k==='tower')p.actions.push(focus('Find substation','powerhub'))
   else if(k==='warehouse'||k==='rack'){p.status='Cold storage';p.details=f(o.raw,2)+' / '+f(capacityKg(o),1)+' kg shared'}
   else if(k==='annex'||k==='tank'){p.status='Water reserve';p.details=f(o.water,2)+' / '+f(o.waterCap,1)+' L shared'}
   list.push(p)
  }else if(b.mobile)Object.assign(p,{x:b.x,z:b.z,w,d,h})
  if(o.flow&&['tower','cell','farm','reactor','warehouse','tank','refinery'].includes(k)){
   // Group-level switches are available at any member. The first-built
   // machine never owns the switch or displays the whole group's output.
   const group=index.get(legacyIDs[k])
   const shared=group?.actions.filter(a=>/^(site:|focus:)/.test(a.cmd)&&a.cmd!=='focus:assembly')||[]
   if(['farm','reactor','tower','cell'].includes(k))p.actions=shared.map(a=>a.cmd.includes(':switch:')?{...a,label:a.label+' · grid'}:a)
   if(k==='warehouse')p.actions=[action('Economy','economy')]
   if(k==='refinery')p.actions=[act(o.crack?'Stop all refineries':'Start refinery line',(o.crack?'off':'on')+':crack')]
   if(k==='tower'){p.details=group?.details||'';p.status=group?.status||p.status}
   if(k==='tank')p.actions.unshift(action(b.off?'Start unit':'Stop unit','powerunit.'+b.id))
   p.name=c.name
  }
  if(machines.has(k)||k==='refinery'||(o.flow||!original)&&['farm','reactor','assembly'].includes(k)){
   if(b.state){p.state=b.state;p.status=b.why==='Running'?'Running · '+f(b.kw||0,1)+' kW':b.why}
   if(k==='refinery'){
    p.name=c.name
    p.details=f(b.made||0,3)+' kg split here · '+f(o.raw,2)+' kg ice · '+f(o.fuel,2)+' / 18 kg fuel'
    p.actions=p.actions.map(a=>a.cmd==='site:off:crack'?action('Stop all refineries',a.cmd):a)
    if(!o.flow&&!original&&!o.raw)p.actions.unshift(focus('Locate workshop','bench'))
    if(!o.flow&&!o.crack&&!original)p.actions.unshift(act('Start refinery line','on:crack'))
   }else if(machines.has(k)){
    const stock=Object.entries(b.storage).map(([key,value])=>f(value,3)+' '+key).join(' · ')
    p.details=[Math.floor((b.progress||0)*100)+'% cycle',stock,b.made?b.made+' cycles':''].filter(Boolean).join(' · ')
   }
   if(k!=='refinery'||o.crack)p.actions.unshift(action(b.off?'Start unit':'Stop unit','powerunit.'+b.id))
  }
  if(o.moon&&k==='miner')p.actions.unshift(enter('miner:'+b.id))
  if(o.moon)communityCard(o,b,p)
  tools(p,b)
 }
 if(o.flow){networkCards(s,list,cam);factoryCards(s,list,cam);geologyCards(s,list)}
 return list
}

function networkCards(s,list,cam){
 const o=s.o,targets=new Map(),by=new Map(nodes(o).map(n=>[n.id,n])),seq={},totals={}
 const removed=o.moon&&removedLines(o)
 const chapter=s.story?.chapter||8
 for(const n of by.values())totals[n.kind]=(totals[n.kind]||0)+1
 for(const p of list){
  const id=p.id==='hab'?'hub':p.id==='mill'?'cut':p.instance
  const n=by.get(id)
  if(!n)continue
  const b=n.b,lines=attached(o,id),plant=b&&!b.starter&&b.dc===undefined
  targets.set(id,p)
  if(totals[n.kind]>1&&plant)p.name+=' '+(seq[n.kind]=(seq[n.kind]||0)+1)
  const a=p.actions,copy=a.filter(v=>/^(copy|remove)\./.test(v.cmd))
  p.actions=a.filter(v=>!copy.includes(v))
  const pin=ports(n),cables=lines.filter(e=>e.mode==='power')
  const down=lines.find(e=>e.paused&&!heldFreight(e)&&!e.shelter&&e.mode!=='power')||(!powered(o,id)&&cables.find(e=>e.paused))
  const district=o.moon&&b?.field!=null&&o.region?.districts[b.field]
  const outage=district?district.issue==='power':o.moon&&['home','port','exchange','annex'].includes(n.kind)?false:id!=='cut'&&(!powered(o,id)||o.moon&&b?.why==='No power')
  const missing=(plant||o.moon&&n.kind==='water')&&b.state===hold&&/^Needs /.test(b.why)
  let tips=[]
  if(plant||n.kind==='water'&&(o.moon||lines.some(l=>l.mode!=='power'))){
   const stores=Object.entries(b.storage).filter(([,v])=>v>1e-7).map(([k,v])=>+v.toFixed(3)+' '+k)
   if(['warehouse','rack','refinery','assembly','tank','cell','water'].includes(n.kind)){
    if(b.state){
     p.state=b.state;p.status=b.why
     if(n.kind!=='water'||online(b))p.alert=false
    }
    if(!o.moon||n.kind!=='water'){
     p.details=(stores.join(' · ')||'Empty')+(n.kind==='refinery'?' · '+f(b.made,3)+' kg refined':'')
     p.reason=catalogue[n.kind].hint
    }
   }
   if(b.state===run&&b.kw>0){
    const scale=b.rate<.995?' · '+pct(b.rate)+' speed':''
    p.status='Running · '+f(b.kw,1)+' kW'+scale
    if(scale)p.reason='Sharing limited power. Add generation or shed load.'
   }
   if(b.state===full){
    p.reason='Output full. Check the next inlet or add an outlet.'
    if(!o.moon)p.alert=lines.some(e=>e.mode!=='power'&&e.why==='Full')
   }
   const cause=Object.entries(b.stalls||{}).sort((a,b)=>b[1]-a[1])[0]
   if(cause&&b.samples>=20){
    const why=cause[0].replace(/^Needs /,'Waiting for ')
    const share=pct(cause[1]/b.samples)
    tips.push(why+' · '+share+' of time here')
    if(cause[0]===b.why)p.status=why+' · '+share
   }
   if(missing){
    const src=lines.find(e=>e.mode!=='power'&&e.to===id&&b.why.endsWith(e.item))
    if(!o.moon){p.alert=true;p.incidentKey=b.why}
    p.reason=src?b.why+'. '+src.id+' from '+by.get(src.from).name+' · '+src.why.toLowerCase()+'.':b.why+' at the inlet. Carry a load or connect a supply.'
   }
  }
  if(outage||down){
   p.state=outage?power:broken;p.status=outage?'No power':down.item+' disconnected'
   p.reason=down?'Line '+down.id+' is open. Cargo stays on the line.':
    o.moon?'Wire this machine to a lit array, charged battery or reactor.':'Connect a cable to a live machine or Hab 01.'
   p.alert=true
  }
  if((n.kind==='annex'||n.kind==='pad'||!o.moon&&n.kind==='water'||b?.starter)&&b){
   for(const [k,q] of Object.entries(b.storage))if(q>1e-7)tips.push('Local '+k+' · '+f(q,3))
  }
  if(plant||id==='hub'||id==='cut'||b?.starter||n.kind==='water'){
   const cargo=carryActions(s,id,cam)
   if(o.handCargo||o.porterOrder)p.actions.unshift(...cargo)
   else p.actions.push(...cargo)
  }
  for(const mode of new Set(pin.map(v=>v.mode))){
   if(chapter<({power:2,belt:3,pipe:4})[mode])continue
   const tool=action(({power:'Wire',belt:'Lay belt',pipe:'Lay pipe'})[mode],'route.'+mode+'.'+id)
   if(outage&&mode==='power'||!outage&&missing&&pin.some(v=>v.mode===mode&&v.side==='in'))p.actions.unshift(tool)
   else p.actions.push(tool)
  }
  const cut=o.moon?removed.get(id):o.flow.breaks?.find(e=>(e.from===id||e.to===id)&&
   !lines.some(l=>l.item===e.item&&(e.from===id?l.from===id:l.to===id)))
  if(cut&&!down&&(!outage||cut.mode==='power')){
   p.state=hold;p.status=cut.mode==='power'?'Missing power cable':'Missing '+cut.item+' '+cut.mode;p.alert=true
   p.reason=(cut.from===id?'Output to ':'Input from ')+by.get(cut.from===id?cut.to:cut.from)?.name+' was removed. Cargo was returned.'
   p.actions.unshift(action('Restore '+cut.mode,'edit.'+cut.id+'.mend'))
  }
  if(down||outage||cut)delete p.incidentKey
  if(down)p.actions.unshift(action('Reconnect '+down.id,'edit.'+down.id+'.toggle'))
  if(cables.length)tips.push('Power · '+cables.map(e=>e.id+(e.paused?' open':'')).join(' / '))
  for(const e of lines)if(e.mode!=='power')tips.push(e.id+' '+e.item+' '+(e.to===id?'from '+by.get(e.from).name:'to '+by.get(e.to).name))
  p.details=[p.details,...tips].filter(Boolean).join(' · ')
  p.actions.push(...copy)
 }
 for(const e of links(o)){
  const a=targets.get(e.from),b=targets.get(e.to)
  if(!a||!b)continue
  const path=e.deck||pathOf(o,e),m=Math.floor((path.length-1)/2)
  const x=(path[m][0]+path[m+1][0])/2,z=(path[m][1]+path[m+1][1])/2
  const cable=e.mode==='power',name=cable?'Cable':e.mode==='belt'?'Belt':'Pipe'
  const why=heldFreight(e)?'Paused by operator':e.paused?'Disconnected':e.why,off=why==='No power'||e.paused
  const status=why==='Moving'?pct(e.packets.length/slots(e))+' full':why
  const actions=[action(heldFreight(e)?'Resume':e.paused?'Reconnect':cable?'Isolate':'Pause','edit.'+e.id+'.toggle')]
  if(o.moon&&!cable)actions.push(action(e.priority?'Share equally':'Give 3 turns','edit.'+e.id+'.priority'))
  if(!cable&&e.tier<3)actions.push(action('Upgrade · Mk '+(e.tier+1),'edit.'+e.id+'.upgrade'))
  actions.push(focus(a.name,a.id),focus(b.name,b.id),action('Recover line','edit.'+e.id+'.remove'))
  const fault=!heldFreight(e)&&(o.moon?e.paused&&!e.shelter:off||why==='Full')
  list.push({id:'line'+e.id,name:name+' '+e.id,icon:cable?'bolt':'lines',x,z,w:.58,d:.58,h:1.1,
   state:off&&fault?broken:why==='Full'?full:off||why?.startsWith('Waiting')?hold:run,status,alert:fault,
   reason:a.name+(cable?' ↔ ':' → ')+b.name+' · '+e.item,
   details:f(e.length,1)+' m'+(cable?'':' · Mk '+e.tier+' · '+f(e.sent-e.delivered,3)+' on line · '+f(e.delivered,3)+' delivered'),
   actions,path,parent:a.id,rise:((path[m][2]??1)+(path[m+1][2]??1))/2})
 }
 for(const p of list)if(p.actions[0]?.cmd.startsWith('copy.')&&[power,broken,hold,full].includes(p.state))
  p.actions.unshift(action('Inspect fault','details'))
}
