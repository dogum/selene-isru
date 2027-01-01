import {tidyMap} from './tidy.js'
import {tidyPreview,tidyApply} from './elevation.js'
import {solidBodies} from './solids.js'
import {prepareDawn} from './dawn.js'
import {exitPose} from './arrival-camp.js'
import {firstLanding,campOrder,syncFeet} from './camp.js'
import {hulls,early} from './camp-kit.js'
import {campHud,campTask,cargoDesk,radioDesk} from './camp-ui.js'
import {siteChoice} from './welcome.js'
import {orderGuards} from './live-orders.js'
import {createDock} from './dock.js'
import {charged} from './lunar-economy.js'
import {districtRig} from './district-rig.js'
import {region,regionCommand} from './region.js'
import {patch as patchMap,regionalLog,mapLayout,drawMap,fieldPrompt,fieldFocus} from './region-map.js'
import {supplyState} from './supply.js'
import {supplyRig,shotSupply,berth} from './supply-rig.js'
import {supplyMarkup,supplyCommand,resetBoard} from './supply-desk.js'
import {routePods,statusLine,timeLeft} from './supply-routes.js'
import {dispatchRover,releaseRover,runRover} from './rover-run.js'
import {motorDesk} from './motor-desk.js'
import {motorState,districtObstacles} from './motor-line.js'
import {earthworks} from './earthworks.js'
import {tabs,exchangePanel} from './exchange.js'
import {north,overlook,available,depotState,loadContract,exchange,abandon,manifests,parked} from './depot.js'
import {depotRig,depotObstacles} from './depot-rig.js'
import {bindCircuit} from './circuits.js'
import {initGeology,prospect} from './geology.js'
import {geologyRig} from './geology-rig.js'
import {stations} from './stations.js'
import {production} from './production.js'
import {flightConsole} from './flight-console.js'
import {factoryAction} from './factory.js'
import {routeRig} from './route-rig.js'
import {editLink,initFlow,links} from './flow.js'
import {carryOrder} from './carry.js'
import {layoutRig} from './layout-rig.js'
import {allBuildings as allSiteBuildings,catalogue,placedObstacles,initLayout,primary,layoutOrder,byId,endGroup} from './layout.js'
import {lineAction,worksAt,works,worksBodies,monitorWorks} from './works.js'
import {worksRig,beltPose} from './works-rig.js'
import {authorityAction,powerObstacles} from './authority.js'
import {authorityRig} from './authority-rig.js'
import {welcomeMarkup,welcomeSlot} from './welcome.js'
import {allowed,visible} from './unlocks.js'
import {storyTick,fieldItems,objective,chapters} from './campaign.js'
import {configure,nameColony} from './night.js'
import {stackRig,stackSite} from './stack.js'
import {dedicationMarkup,watchMarkup,watchLine} from './watch.js'
import {commandDesk} from './command.js'
import {newSite,openColony} from './sandbox.js'
import {destination,fieldWork,fieldTask as surveyTask} from './fieldwork.js'
import {sites as terrainSites,skyAt,conditions,RIDGE} from './site-clock.js'
import {inventory} from './inventory.js'
import {bots,claimed,dock,extension} from './robots.js'
import {droidRig} from './droids.js'
import {vehicle,room as freightRoom} from './fleet.js'
import {spaceRig} from './outpost.js'
import {annexRig,annexBodies} from './annex.js'
import {receiving,marketFlight,marketPad} from './supply.js'
import {marketOrder} from './market.js'
import {owns} from './vehicle-access.js'
import {marketPage} from './market-ui.js'
import {handoff,settlementName,assemble} from './growth.js'
import {nightHud,winterPanel} from './night-desk.js'
import {winterOrder} from './winter.js'
import {stormOrder} from './storms.js'
import {gridOrder} from './island-power.js'
import {roadMap,yardPage,campaignHud} from './growth-ui.js'
import {masonryPanel,masonryOrder} from './masonry.js'
import {pay} from './factory-cost.js'
import {itemName} from './recipes.js'
import {visitDeck,locations} from './visit-ui.js'
import {freshVisit} from './ridge-snapshot.js'
import {communityOrder} from './community.js'
import {sendKite,padOf,flightPose,port as apron,yard,stocks} from './industry.js'
import {fresh,trained,roundTrips,criticalKW,order,next,location,exclusion,stages} from './quarry.js'
import {cutRig} from './cut-rig.js'
import {ridge,terminal,near,startField,drain,swap,aimAt,strength,modes,capture,fileReport,yieldRate} from './ridge.js'
import {frontier} from './frontier.js'
import {running,online,channels,connected,socket,path,measure,setLine,undoLine,reseat,gaps} from './circuits.js'
import {trips,progress,takeTrip,activeSortie,sortieGoal,stepSortie,heading} from './sorties.js'
import * as T from 'three'
import {makeInfrastructure} from './infrastructure'
import {makeArrival} from './arrival'
import {freightRig} from './freight'
import {icon} from './icons'
import {cartography,instrument,lockReturn} from './field'
import {plans,count,distance,landingReserve,sunlight,begin,operate,readyToLand,land,touchdown,windowAt,camp,record,load,unload,dispatch,certify,rescue,transit} from './occupation.js'
import {put,read,remove} from './saves.js'
const $=id=>document.getElementById(id)
const txt=(id,v)=>{if($(id).textContent!==v)$(id).textContent=v}
const time=t=>Math.max(0,Math.floor(t/60)).toString().padStart(2,'0')+':'+Math.max(0,Math.floor(t%60)).toString().padStart(2,'0')
const fixed=n=>n.toFixed(1)
const btn=(id,label,primary=false,disabled=false)=>'<button data-do="'+id+'" '+(disabled?'disabled':'')+' class="'+(primary?'primary':'')+'">'+label+'</button>'
const row=(...items)=>'<div class="row">'+items.join('')+'</div>'
const hint=str=>'<div class="micro">'+str+'</div>'
const tile=(title,detail,end='',ic='')=>'<div class="tile">'+(ic?'<i>'+icon(ic)+'</i>':'')+'<section><b>'+title+'</b><span class="muted">'+detail+'</span></section>'+end+'</div>'
const metrics=(...items)=>'<div class="metrics">'+items.map(([a,b])=>'<div><small>'+a+'</small><b>'+b+'</b></div>').join('')+'</div>'
const policyDesc={balanced:'Pause packing, fabrication and nonessential loads in shade. Restart automatically at sunrise.',shelter:'Prioritize the reserve even in sunlight. Delay work until there is plenty of charge.',industry:'Keep the factory running in shadow. Watch the reserve or risk losing the habitat.'}
const policies={balanced:'Balanced',shelter:'Shelter',industry:'Industry'}
const sym={solar:'sun',water:'drop',battery:'battery',relay:'nav',well:'ice'}
const noAir='Connect a water station and charge the landing reserve.'
export function shift(world,cam,audio,api){
 const modal=$('modal'),panel=$('panel')
 const units=layoutRig(world),routes=routeRig(world),geology=geologyRig(world)
 const terrain=frontier(world.scene,world.height)
 let s,o,infra,arrival,drone,plan=null,goal=-1,scan=null,chart=cartography(world.height)
 let key='',wall=0,last=0,tickSave=0,failed=false,startModal=false,lastMap=-1,aim=null
 let rig,drone2,droids,habitat,launchSlot,events={},heard=''
 const power=stackRig(world),followStack=()=>primary(o,'cell')||stackSite,reduced=matchMedia('(prefers-reduced-motion: reduce)')
 let introTime=0,ceremony=0
 function leaveMenu(){
  startModal=false
  modal.removeAttribute('aria-labelledby')
  document.body.classList.remove('welcoming')
 }
 const followCut=()=>{
  const p=location(o.quarry),f=(p.z+20)/14
  return {x:p.x-2.2*(1-f),z:p.z-1+2*f}
 }
 const watching=()=>o.quarry&&cam.tracking(followCut)
 let service=null,lastCycle=0,lastAlert=0,lastTrip=0
 const write=(slot='auto',loud=false)=>{
  if(world.testing||!s?.started)return false
  if(o?.camp)slot=slot==='manual'?'pioneer-manual':'pioneer'
  else if(o?.moon)slot=(o.visit?'visit':o.moon.site)+(slot==='manual'?'-manual':'')
  else if(s.sandbox)slot=slot==='manual'?'freeManual':'free'
  const ok=put(slot,s,cam,goal)
  if(loud||!ok&&!failed)api.notify(ok?'Shift saved on this device':'Storage unavailable • Keep this tab open',4)
  failed=!ok
  return ok
 }
 const close=()=>{if(modal.open)modal.close();cam.locked=!!plan||film();scan=null}
 const film=()=>o&&o.landing>=0&&o.landing<26
 const {checkOrder,rememberOrders}=orderGuards(()=>({s,cam,board,selected:motors.selected}),api.notify)
 const panels=createDock(modal,panel,close,{checkOrder,rememberOrders})
 function show(section,title,body,page){
  if(plan||film())return
  motors.keysOff();scan=null;cam.locked=true
  panels.show(section,title,body,s,page)
 }
 const flightUI=flightConsole({modal,panel,show,close,cam,state:api.state,audio,notify:api.notify,write})
 const regional=districtRig(world),ui={index:0,message:'',at:0,next:0}
 let seen=0,seenDrop=0,freezeMap=false
 const fieldTarget=()=>fieldFocus(o.region.districts[ui.index])
 function followField(){
  const d=o.region.districts[ui.index]
  inspectSite(fieldTarget,d.status==='surveying'?7:34,-.59,.52)
 }
 world.pickDistrict=ray=>{
  if((s?.story?.chapter||8)<6||!o?.region||plan||film())return false
  const hit=ray.intersectObjects(regional.beacons(),false)[0]
  if(!hit)return false
  ui.index=hit.object.userData.district
  followField();audio.event('select')
  return true
 }
 function updateMap(force=false){
  if(!modal.open||!modal.classList.contains('field-live')||!o?.region)return
  if(!force&&(panels.holding||wall<ui.next))return
  if(wall>ui.at)ui.message=''
  ui.next=wall+.25
  drawMap(o,ui,chart,cam.rover,target(),freezeMap,time(o.t),o.moon?skyAt(o.moon.site,o.t,o):windowAt(o.t))
  patchMap($('rmCourses'),mapRoutes());panels.remember()
 }
 function fieldOrder(i,cmd){
  if(!o.crew||!o.sites[i])return
  region(o);ui.index=i;ui.message=''
  if(cmd==='select'){
   if(!modal.open||!modal.classList.contains('field-live'))map()
   else updateMap(true)
   return
  }
  if(cmd==='watch'){followField();return}
  const why=regionCommand(o,i,cmd,record)
  if(why){
   if(modal.open){ui.message=why;ui.at=wall+5}
   else api.notify(why)
  }else{
   audio.event(cmd==='start'?'build':'linkbot')
   write()
  }
  key='';updateMap(true)
 }
 const tern=supplyRig(world),trackTern=()=>o?.moon?marketPad(o)||cam.rover:berth
 let board=resetBoard(),notice=0,fastArrival=false
 function resupply(cmd,arg){
  if(!o?.crew)return
  const p=supplyState(o)
  if(!cmd){
   board.page=p.rack.length||p.open.length&&!p.queue.length?'transit':'plan'
   board.msg='';board.selected=0
  }
  if(cmd==='run'){close();return}
  if(cmd==='watch'){
   const f=marketFlight(o)
   fastArrival=!!(p.queue.length&&!f||f&&f.arrival-o.t>22)
   inspectSite(trackTern,19,-.67,.34)
   api.speed(fastArrival?4:1)
   if(fastArrival)api.notify('Tern tracking · 4× until final approach')
   return
  }
  const focus=document.activeElement?.dataset?.do
  const scroll=modal.scrollTop
  if(cmd&&cmd!=='refresh'){
   const launched=supplyCommand(s,cam.rover,board,cmd,arg,cam.mode==='drive')
   if(!['page','via','due','choose'].includes(cmd))write()
   if(launched){
    if(launched==='drive'||launched==='rover')goal=5
    if(launched==='drive'){close();cam.drive();api.speed(1);api.play();write();return}
    if(launched==='rover'){close();cam.track(()=>cam.rover,.64,13,.37);api.play();write();return}
    if(launched==='utility'){motors.action(o,'select','utility');return}
    if(launched==='kite'){action('see.pad');return}
   }
  }
  show('Earth logistics &nbsp; / &nbsp; '+time(o.t),'Resupply',supplyMarkup(s,cam.rover,board,cam.mode==='drive'),'arrival')
  modal.classList.add('resupply')
  if(cmd&&cmd!=='page'&&cmd!=='refresh'){
   modal.scrollTop=scroll
   if(focus)Array.from(panel.querySelectorAll('button')).find(b=>b.dataset.do===focus)?.focus({preventScroll:true})
  }
 }
 const northScene=depotRig(world),southScene=worksRig(world),ridgeScene=authorityRig(world)
 let followedLine=''
 const lookNorth=()=>overlook,lookWorks=()=>worksAt(o),lookBelt=()=>beltPose(o,world.height,followedLine)
 const lookPress=()=>({x:-9,z:18,aim:1.6})
 let gridView,tab='north'
 const lookGrid=()=>gridView
 const positions=()=>{
  const [x,z]=cam.getPosition()
  return cam.mode==='suit'||cam.mode==='overview'?[cam.rover,{x,z}]:[cam.rover]
 }
 function economy(next='north',keep=false){
  if(!o.crew||!Object.hasOwn(tabs,next))return
  tab=next
  const scroll=modal.scrollTop
  show('Lunar economy &nbsp; / &nbsp; '+time(o.t)+' &nbsp; · &nbsp; '+o.crew+' aboard',tabs[tab],exchangePanel(s,tab,positions()),'economy')
  modal.classList.add('exchange')
  if(keep)modal.scrollTop=scroll
  if($('exchangeMap'))chart($('exchangeMap'),o,cam.rover,o.depot.road?.leg==='back'?camp:north,true)
 }
 function inspectSite(get,range,angle=.52,pitch=.33){
  close();cam.track(get,angle,range,pitch);api.play()
 }
 const models=inventory(world,modal,panel,close,motorPool,id=>motors.action(o,'select',id)),space=spaceRig(world)
 const civil=earthworks({world,cam,show,close,modal,api,write,audio,record,btn,build(kind,p){
  return buildOrder('place',{kind,x:p.x,z:p.z,yaw:0})
 }})
 const motors=motorDesk({world,cam,modal,api:{...api,civil:()=>action('civil')},show,close,write,audio})
 const desk=commandDesk({show,btn,tile,row,hint,metrics,chart,close,cam,world,write,api,audio})
 const visitor=visitDeck({cam,world,routes,close,cards:()=>stations(s,cam,world),notify:api.notify,write,release:()=>{if(motors.active)motors.releaseSeat()}})
 function clear(){
  if(o?.moon)visitor.stop(o)
  flightUI.exit()
  $('inHand').hidden=true
  surveyPlan=null;world.buildInput?.clear();units.clear();routes.clear();geology(null)
  regional(null,0);ui.index=0;ui.next=0;ui.message='';seen=seenDrop=0
  tern(null,0);board=resetBoard();notice=0;fastArrival=false
  motors.clear();civil.reset();leaveMenu();northScene(null,0);southScene(null,0);ridgeScene(null,0);power(null);ceremony=0
  drone2?.(null,0);droids?.(null,0);habitat?.(null,0);space(null);events={}
  key='';plan=null;service=null;$('loom').setAttribute('hidden','');document.body.classList.remove('wiring');scan=null;goal=-1;tickSave=0;startModal=false;aim=null
  rig?.update(null);heard="";terrain(null,0);s=api.state();o=s.o;infra?.clear();arrival?.reset();drone?.(null,0)
  document.body.classList.remove('placing','landing','occupied','camping','pioneer','offshift')
  $('offwatch').hidden=true;world.campEarly=false
  for(const k of ['waymark','caption','drive','ops','waterTile','weather','navhud'])$(k).hidden=true
  world.renderer.shadowMap.needsUpdate=true;cam.locked=false
  chooseTerrain(null)
  cam.resetRover();$('walk').hidden=false
  if(!o){world.colony=null;world.obstacles=()=>[]}
 }
 function chooseTerrain(m){
  world.selectSite?.(m)
  document.body.classList.toggle('survey-site',!!m)
  for(const [id,normal,field] of [['ice','Ice loads','Cargo'],['air','Habitat O₂','Light'],['water','Water','Surface']]){
   const label=$(id).parentElement?.querySelector?.('small')
   if(label)label.textContent=m?field:normal
  }
 }
 function setScene(){
  if(o.moon){
   chooseTerrain(o.moon)
   if(o.region?.hub?.name==='Hab 01')o.region.hub.name='Freight berth'
  }
  initLayout(o);initFlow(o);initGeology(o);bindCircuit(s)
  if(o.crew){motorState(o);notice=supplyState(o).signal;const p=region(o);seen=p.events;seenDrop=p.last?.id||0}
  civil.bind(o)
  if(!infra)infra=makeInfrastructure(world.scene,world.height)
  if(!arrival)arrival=makeArrival(world.scene,world.height,world.crew)
  stocks(o);if(o.crew)bots(o)
  if(!drone2)drone2=freightRig(world.scene,world.height,2)
  if(!habitat)habitat=annexRig(world)
  if(!drone)drone=freightRig(world.scene,world.height)
  ;['entry','jump'].forEach(id=>$(id).hidden=id==='entry')
  document.body.classList.add('occupied')
  lastCycle=o.cycles;lastAlert=o.refuge;lastTrip=o.trips
  let lastLayout=-1,blocks=[]
  const placed=()=>{
   if(o.layout.rev!==lastLayout){
    lastLayout=o.layout.rev
    blocks=placedObstacles(o)
   }
   return blocks
  }
  world.colony=o
  world.obstacles=()=>o.moon?[...solidBodies(o),...(o.camp?hulls(o.camp):[]),...(early(o)?[]:districtObstacles(o)),...annexBodies(o)]:[...placed(),...solidBodies(o,{linesOnly:true}),
   ...districtObstacles(o),...annexBodies(o),...(o.cell&&!primary(o,'cell')?.mobile?[[stackSite.x,stackSite.z,3.3]]:[]),...(o.refinery&&!primary(o,'refinery')?.mobile?[[yard.x,yard.z,3.6]]:[]),...(o.pad&&!primary(o,'pad')?.mobile?[[apron.x,apron.z,5.7]]:[]),
   ...(o.crew?[dock,...depotObstacles]:[]),...(o.bots?.length>2?[extension]:[]),...powerObstacles(o),...worksBodies(o),...(o.quarry?exclusion:[]),...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
   ...o.sites.map(f=>[f.x,f.z,1]),...(o.crew?ridge.map(t=>[t.x,t.z,t.r]):[]),...(o.crew?[[30,-23,5.5],[-9,18,3.9]]:[])
  ]
  cam.locked=!!film()
  $('entry').hidden=true
 }
 function restore(data){
  if(!data)return
  close();clear();api.replace(data.sim);s=data.sim;o=s.o;goal=data.goal??-1
  if(o){setScene();habitat(o,s.t);space(o)}
  if(o?.moon)ui.index=Math.max(0,o.moon.target)
  cam.restoreRover(data.rover)
  cam.restore(data,!!o?.crew)
  document.body.classList.toggle('pioneer',!!o?.camp)
  document.body.classList.toggle('camping',early(o))
  world.campEarly=early(o)
  if(world.campEarly)cam.hideRover(true)
  if(film())document.body.classList.add('landing')
  write();if(o?.camp){if(data.saved)api.notify('Crew log restored · '+terrainSites[o.moon.site].name);return}
  api.notify(o?.visit?!o.visit.avenues?'Earlier Meridian · N to preview routes. Save manually before M → Restore colony for the new streets.':'Meridian · M for outposts or restore · Ask for a turn at any machine':o?.moon?terrainSites[o.moon.site].name+' · '+(data.saved?'Survey resumed':'WASD drive · F lights · M map'):data.legacy&&o?.factory?.preRoutes?'Free play · Goods kept in place, slag at West mill. Copied cell recipes. Original protected.':data.legacy&&o?.flow?.migrated?'Free-play copy · '+o.flow.migrated+' lines laid · Ice at Hab 01, kits at workshop. Original preserved.':data.legacy?(data.sim.sandbox?'Free-play copy • Original preserved':'Campaign copy • Original preserved'):data.saved?'Shift restored':'Open colony • M for districts · O for Fleet')
 }
 function launch(){
  clear()
  const saved=read('auto'),campaign=saved?.legacy?null:saved,free=read('free')
  launchSlot=welcomeSlot(campaign,free)
  startModal=true;cam.locked=true;introTime=performance.now()/1000
  document.body.classList.add('welcoming')
  modal.className='welcome'
  modal.setAttribute('aria-labelledby','welcomeTitle')
  panel.innerHTML=welcomeMarkup(campaign,free,Object.fromEntries([...Object.keys(terrainSites),'visit'].map(k=>[k,!!read(k)])),read('pioneer')||false)
  if(!modal.open)modal.showModal()
  modal.scrollTop=0
  panel.querySelector('[autofocus]').focus({preventScroll:true})
 }
 function openSave(){
  const buttons=slot=>{
   const d=read(slot),label=d?time(d.sim.t)+' · '+new Date(d.saved).toLocaleString():'Empty'
   const site=slot.startsWith('pioneer')?{name:'First landing'}:slot.startsWith('visit')?{name:'Finished colony'}:terrainSites[slot.replace('-manual','')]
   return tile(site?site.name+(slot.endsWith('-manual')?' · Manual':' · Auto'):slot==='auto'?'Campaign · Auto':slot==='free'?'Open colony · Auto':slot==='freeManual'?'Open colony · Manual':slot==='air'?'First breath checkpoint':'Manual save',label,d?btn('load.'+slot,'Load'):'')
  }
  const originals=['factory-','flow-','layout-','prior-','surface-','archive-'].map(source=>['auto','manual','air','free','freeManual'].map((slot,i)=>{
   const d=read(source+slot)
   return d?tile(['Campaign','Campaign manual','First breath','Open colony','Open colony manual'][i],time(d.sim.t)+' · '+new Date(d.saved).toLocaleString(),btn('load.'+source+slot,source==='factory-'?'Load 2.6 copy':source==='flow-'?'Load 2.5 copy':source==='layout-'?'Load 2.4 copy':source==='prior-'?'Load 2.3 copy':source==='surface-'?'Load 2.2 copy':'Load earlier copy')):''
  }).join('')).join('')
  show('Local storage','Shift records','<p>The game saves every 10 seconds and after key actions. Saves stay in this browser on this device. Keep a manual save to try a different strategy.</p>'+buttons('pioneer')+buttons('pioneer-manual')+buttons('auto')+buttons('air')+buttons('manual')+buttons('free')+buttons('freeManual')+buttons('visit')+buttons('visit-manual')+Object.keys(terrainSites).map(k=>buttons(k)+buttons(k+'-manual')+row(btn('resetSite.'+k,'New '+terrainSites[k].name))).join('')+(originals?'<h3>Protected originals</h3><p>Load a copy into the active autosave. Established bases open in free play. Shifts before First Breath continue the introduction.</p>'+originals:'')+row(btn('save','Save now',true,!s?.started),btn('new','New campaign'),btn('newFree','New open colony'),s.started?btn('title','Save & exit to title'):btn('guide','Field guide')))
 }
 function warm(){
  if(!s.o){begin(s);o=s.o;document.body.classList.remove('clean')}
  if(!o)return
  api.speed(1);setScene();write('air');write();audio.event('win')
  api.notify('First breath • Airlock ready',4)
 }
 function jobs(){
  const e=progress(o)
  show('Surface crew &nbsp; / &nbsp; optional work','Airlock sorties',
   '<p>Follow the gold marker on foot or use the route button. Pick up the part, then carry it to the next marker and deliver it.</p>'+
   trips.map((j,i)=>tile(j.name,j.note+' '+j.reward+'.',e.done.includes(i)?'<span class="good">Done</span>':claimed(o,i)?'<span class="good">ORBIT</span>':btn('sortie.'+i,'Accept',e.id<0,e.id>=0),'helmet')).join('')+
   row(btn('desk','Delegate'),e.id>=0?btn('abort','Cancel job'):'',btn('close','Back to site')))
 }
 function waypoint(){
  const e=o?.eva,tag=$('waymark')
  tag.hidden=true
  if(cam.mode!=='suit')return
  if(!e||e.id<0){
   if(o.field?.payload===null&&near(cam.rover,0)&&o.field.wh>=65){mark(terminal.x,terminal.z,'Array console');return}
   const f=fault()
   if(f&&f.b[f.k]){
    const p=socket(f.b,f.k)
    mark(p.x,p.z,lineName(f.k))
   }
   return
  }
 }
 function mark(x,z,name,rise=1.25){
  const tag=$('waymark'),p=new T.Vector3(x,world.height(x,z)+rise,z).project(world.camera)
  if(p.z>1||p.z<0||Math.abs(p.x)>.84||Math.abs(p.y)>.59)return
  tag.hidden=false;tag.style.left=((p.x+1)*50)+'%';tag.style.top=((1-p.y)*50)+'%'
  tag.textContent=name+' · '+Math.ceil(Math.hypot(x-world.camera.position.x,z-world.camera.position.z))+' m'
 }
 const sectionsForLog={'desk.crew':'Workers','desk.fleet':'Freight','desk.settle':'Settlement','desk.mill':'Factory','desk.port':'Spaceport'}
 let surveyPlan
 function tidyOffer(){
  return links(o).length?row(btn('resurvey','Preview tidy routes')):''
 }
 function localDeck(name){
  const terrain=terrainSites[o.moon.site].name
  const escape=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
  const buildings=allSiteBuildings(o),units=new Map(buildings.map(b=>[b.id,b]))
  const label=id=>{const b=units.get(id);return b?catalogue[b.kind].name+' '+id:escape(id)}
  if(name==='lines'){
   const list=links(o).slice().sort((a,b)=>Number(b.paused)-Number(a.paused)||Number(a.mode==='power')-Number(b.mode==='power'))
   const lines=list.map(e=>{
    const power=e.mode==='power'
    return tile(e.id+' · '+(power?'Power':itemName(e.item)),label(e.from)+' → '+label(e.to)+'<br>'+(e.paused?'Isolated':escape(e.why||(power?'Connected':e.packets.length+' loads moving'))),
     btn('locate.line'+e.id,'Show')+(power?'':btn('ride.'+e.id,'Ride')))
   }).join('')
   return show(terrain,'Routes',hint(list.length+' connections')+tidyOffer()+(lines||'<p>Choose a machine to wire it or lay a line.</p>'),name)
  }
  if(name==='log')return show(terrain,'Shift log',row(btn('map','Outposts'),btn('saves','Saves'))+
   o.records.map(r=>tile(escape(r.title),escape(r.body),'<span class="clock">'+time(r.t)+'</span>')).join(''),name)
  const port=name==='arrival',kinds=port?['port']:['exchange','pad','warehouse','home','annex']
  let body=port&&receiving(o)?row(btn('arrival.watch','Watch Tern'),btn('rates','Production')):''
  if(o.visit||o.growth)body+=row(btn('grow','Technology'),btn('market.tab.supplies','Call Earth'),btn('masonry','Slag works'))
  for(const k of kinds){
   const found=buildings.filter(b=>b.kind===k)
   if(!found.length)body+=tile(catalogue[k].name,'Choose a site on this map.',btn('add.'+k,'Build'))
   for(const b of found){
    const stock=Object.entries(b.storage||{}).filter(([,q])=>q>.0001).map(([item,q])=>+q.toFixed(2)+' '+itemName(item)).join(' · ')
    body+=tile(label(b.id),escape(b.why||b.state||'Ready')+'<br>'+escape(stock||'Stores empty'),btn('locate.unit'+b.id,'Inspect'))
   }
  }
  show(terrain,port?'Earth landing':'Local trade & stores',body,name)
 }
 function log(){
  const milestones=o.crew?[
   [o.bots.some(b=>b.done),'Delegate a completed job','desk.crew'],
   [o.loads&&o.second?.loads,'Return cargo with both crawlers','desk.fleet'],
   [o.crew===4,'Welcome the second watch','desk.settle'],
   [o.built,'Press a local frame','desk.mill'],
   [o.flights,'Bring Kite home with supplies','desk.port']
  ]:[]
  const complete=milestones.filter(m=>!!m[0]).length
  const objectives=milestones.length?hint('Colony milestones   /   '+complete+' of 5')+
   milestones.map(([done,text,id])=>tile(text,sectionsForLog[id],done?'<span class="good">Done</span>':btn(id,'Open'))).join(''):''
  const economyGoals=[
   [o.depot?.hauls,'Bring a North Depot order home by road','economy.north','Trade'],
   [o.line?.moved,'Deliver an ingot on the conveyor','economy.supply','Logistics'],
   [o.bots?.slice(2).some(b=>b.done),'Finish a job with a new ORBIT worker','desk','Workers'],
   [o.line?.assembled,'Machine a servo kit from alloy','economy.shop','Assembly'],
   [o.authority?.award,'Power both feeders through a shadow','economy.power','East Ridge']
  ]
  const regional=o.crew?hint('Lunar economy   /   '+economyGoals.filter(g=>g[0]).length+' of 5')+
   economyGoals.map(([done,t,id,section])=>tile(t,section,done?'<span class="good">Done</span>':btn(id,'Open'))).join(''):''
  show('Hab 01 &nbsp; / &nbsp; '+time(s.t),'Mission log',metrics(['Crew',o.crew+(o.annex?'/4':'/2')],['Shadow cycles',o.cycles],['Kits',o.parts])+
   (o.free?'<p>Choose your own goals. Each operation keeps running when you leave it to work on another part of the colony.</p>':'<p>Clear Argo 02, survey three deposits and send a crawler to haul field ice. Pack three cold pallets and complete three shadows. Keep the crew supplied through at least one whole shadow. The log also tracks optional airlock sorties.</p>')+
   row(btn('save','Save now',true),btn('saves','Saves'),btn('guide','Field guide'))+(o.crew?row(btn('jobs','Airlock sorties · '+progress(o).done.length+' / 3'),btn('factory','Workshop')):'')+
   (o.crew?tile(o.cell?.badge?'First Lunar Colony':'Night watch',watchLine(o),btn('night','Night watch',!o.cell?.name)): '')+regionalLog(o,hint,tile)+objectives+regional+(o.crew?hint('Civil engineering')+[
    [o.civil?.roads?.length,'Grade a road to North Depot','road'],
    [o.civil?.shield,'Protect Hab 01 with an east berm','shield'],
    [o.civil?.cert.length,'Certify a foundation','level'],
    [o.civil?.pad,'Prepare the Kite apron','pad']
   ].map(([done,title,id])=>tile(title,'GR-01',done?'<span class="good">Done</span>':btn('civil.'+id,'Survey'))).join(''):'')+(o.motors?hint('Fleet operations')+[
    [o.motors.handoffs,'Take the wheel and hand a truck back','tanker'],
    [o.motors.tipped,'Excavate and return soil from North','hauler'],
    [o.motors.ballast,'Commission the water jacket','tanker'],
    [o.motors.spares,'Bring spare parts home by truck','utility']
   ].map(([done,title,k])=>tile(title,'Surface fleet',done?'<span class="good">Done</span>':btn('motors.select.'+k,'Fleet'))).join(''):'')+hint('Station channel')+o.records.map(r=>tile(r.title,r.body,'<span class="clock">'+time(r.t)+'</span>')).join(''))
 }
 function grid(){
  if(o.moon){
   const site=terrainSites[o.moon.site],sky=skyAt(o.moon.site,o.t,o)
   const at=b=>conditions(o,b.x,b.z)
   const panels=allSiteBuildings(o).filter(b=>['solar','farm','battery','reactor','tower','cell'].includes(b.kind))
   return show('Grid   /   '+site.name,'Power by location',metrics(['Generating',fixed(s.gen)+' kW'],['Drawing',fixed(s.draw)+' kW'],['Stored',fixed(s.battery)+' / '+fixed(s.cap)+' kWh'])+
    hint((sky.phase?'Sunrise in ':'Next shadow in ')+time(sky.left))+
    '<p>Each wired group draws on its own storage. '+(o.moon.site===RIDGE?'The ridge can send power down to the cold trap. Panels in permanent shadow cannot charge.':'Night here lasts 384 lunar hours, compressed to 80 seconds. Pair batteries with solar or use fission.')+'</p>'+
    row(btn('winter.power','Breakers & priorities',true))+panels.map(b=>tile(catalogue[b.kind].name+' · '+b.id,(b.circuit||'Isolated')+' / '+Math.round(at(b).lit*100)+'% local sun · '+(b.charge!=null?fixed(b.charge)+' kWh':fixed(b.kw||0)+' kW'),btn('locate.unit'+b.id,'Show'))).join('')+row(btn('add.solar','Solar array'),btn('add.battery','Battery'),btn('add.reactor','Reactor')),'grid')
  }
  const w=windowAt(o.t),peak=15+s.deploy*9+running(o,'solar')*9
  const extra=o.buildings.filter(b=>b.kind==='solar'&&online(b)).reduce((n,b)=>n+9*(sunlight(b.x)+.035),0)
  const net=Math.max(.01,criticalKW(o)-(o.ridgeFeed?1.5:0)+Number(!!running(o,'relay'))*.5-(.675+.63*s.deploy+extra))
  const next=w.left+o.t+.001
  const duration=w.phase?w.left:windowAt(next).duration
  const prediction=net*duration/60
  const reserve=s.battery>=prediction
  show('Station power &nbsp; / &nbsp; '+time(o.t),'Grid control',
   metrics(['Generation',fixed(s.gen)+' kW'],['Bus load',fixed(s.draw)+' kW'],['Storage',fixed(s.battery)+' kWh'])+
   '<canvas id="chart" width="950" height="126"></canvas>'+
   '<p><span class="'+(reserve?'good':'warn')+'">'+(reserve?'Critical load covered.':'Reserve needs charging.')+'</span> '+fixed(s.battery)+' of '+fixed(s.cap)+' kWh stored. Before ridge or fuel cell support, allow about '+fixed(prediction)+' kWh for life support and radio '+(w.phase?'until sunrise.':'through the next shadow.')+' Factory loads draw extra.</p>'+
   (o.crew?tile('Night watch',watchLine(o),btn('night','Night watch',true),'battery'):'')+hint('Power priority')+row(...Object.keys(policies).map(k=>btn('policy.'+k,policies[k],o.policy===k)))+'<p>'+policyDesc[o.policy]+'</p>'+
   tile('Habitat integrity · '+Math.round(o.stability)+'%',Math.round(s.oxygen*1000)+' g oxygen   /   '+o.water.toFixed(2)+' L drinking water',btn('reserve','Use pack · '+o.emergency,false,!o.emergency||!o.crew),'helmet')+
   tile('Daylight peak · '+fixed(peak)+' kW','Western arrays retain partial sun during ridge shadow.',btn('build','Build'),'sun')+
   row(o.crew?btn('economy.power','Power Authority'):'',btn('lines','Lines'),btn('factory','Workshop',false,!o.crew),btn('close','Return to site')))
  const c=$('chart').getContext('2d')
  c.fillStyle='#0d1520';c.fillRect(0,0,950,126)
  for(let x=0;x<950;x++){
   const sh=windowAt(Math.max(0,o.t-30+x*420/950)).shade
   c.fillStyle=sh>.1?'#40597b66':'#d69e4526';c.fillRect(x,0,1,126)
   let y=17+85*sh;c.fillStyle=sh>.1?'#88cfee':'#ffbd59';c.fillRect(x,y,1,4)
  }
  c.fillStyle='white';c.fillRect(68,6,3,114);c.font='18px SeleneLabel, Space, sans-serif';c.fillText('NOW',78,74);c.fillText('+6 MIN',857,74)
 }
 const commands={smelt:'Separate alloy',dig:'Scoop 80 kg',haul:'Haul to mill',tip:'Tip load',mill:'Form footings',blanket:'Pack skirt',back:'Return empty'}
 function quarry(){
  if(!o.crew)return
  const q=o.quarry||fresh(),linked=running(o,'relay'),ready=trained(q),done=!q.bank&&!q.atMill&&!q.job&&!q.bed
  const blocked=!o.quarry&&exclusion.some(([x,z,r])=>Math.hypot(cam.rover.x-x,cam.rover.z-z)<r+4)
  show('Heavy industry   /   West cut','Regolith works',
   metrics(['Bank',q.bank+' kg'],['Processed',q.used+' kg'],['Bus energy',fixed(q.kWh)+' kWh'])+
   '<p>'+(!linked?'Connect a survey relay to operate the cut.':blocked?'Move the rover away from the west cut.':done?'Current bench exhausted.':q.job?stages[q.job][0]+' · '+Math.floor(q.u*100)+'% · '+(q.hold||fixed(q.kw)+' kW'):ready?'Repeat '+(q.auto?'enabled':'available')+' · '+roundTrips(q)+' round trips complete.':'Run two bucket passes, haul and tip. Choose a product at the bin. Return empty to unlock repeat.')+'</p>'+
   tile('Thermal skirt · '+q.layers+' / 3','6 kW for 10 s. Reduce continuous habitat demand by 400 W per layer.',btn('product.blanket',q.recipe==='blanket'&&q.layers<3?'Selected':'Select',q.recipe==='blanket'&&q.layers<3,(!linked||blocked)&&!o.quarry||q.layers>=3||done))+
   tile('Footings · '+q.pads*2+' kits made','10 kW for 14 s. Combine 160 kg with landed hardware for two kits.',btn('product.mill',q.recipe==='mill'||q.recipe==='blanket'&&q.layers===3?'Selected':'Select',q.recipe==='mill'||q.recipe==='blanket'&&q.layers===3,done||!o.quarry&&(!linked||blocked)))+
   tile('Alloy · '+o.ingots+' ingots ready','14 kW for 42 s. Two 20 kg ingots and 120 kg tailings. Dispatch workers for transport.',btn('product.smelt',q.recipe==='smelt'?'Selected':'Select',q.recipe==='smelt',done||!o.quarry&&(!linked||blocked)))+
   (done?tile('Open a fresh bench','Re-site the cutter on the next seam. Costs 3 kits for a new 1,280 kg face.',btn('recut','Extend',false,o.parts<3)):'')+
   tile('Repeat cycle',ready?'Uses the selected product on the next batch. After three layers, switches to footings.':'Complete a manual round trip first.',btn('repeat',q.auto?'Stop repeat':'Automate',false,!ready||done))+
   '<p>Habitat '+fixed(criticalKW(o))+' kW · '+policies[o.policy]+' priority. Below 25% charge, work needs 10 kW of spare solar.</p>'+
   row(btn('watch',done?'Inspect':q.job||q.auto?'Track hauler':'Take control',true,!o.quarry&&(!linked||blocked)),btn('grid','Grid'),btn('cutexit','Back to base')))
 }
 function cutPrompt(task){
  const q=o.quarry,j=next(q)
  if(q.job)return task(q.hold||stages[q.job][0],Math.floor(q.u*100)+'%  ·  '+fixed(q.kw)+' kW   /   '+(q.auto?'Repeat':'Manual'),'holdcut',q.paused?'Resume':'Hold','quarry','Controls')
  if(!j)return task('Cut exhausted','Bench exhausted · '+fixed(q.kWh)+' kWh drawn','cutexit','Back to base','quarry','Results')
  if(q.bin)return task('160 kg at the mill','Choose a thermal skirt, footings or two alloy ingots.','process.'+j,commands[j],'quarry','Products')
  return task('West cut   /   '+(q.auto?'Repeat':'Manual'),j==='dig'?'Fill the bed with two passes.':j==='back'?'Return to the excavator to continue.':j==='haul'?'Full bed. Drive the loaded tipper to the mill.':'Lift the bed and release the tailgate.','stroke.'+j,commands[j],'quarry','Controls')
 }
 function factory(){
  show('Operations &nbsp; / &nbsp; cargo bay','Field workshop',
   metrics(['Raw ice',fixed(o.raw)+' kg'],['Cold pallets',o.crates+' / 3'],['Build kits',o.parts])+
   tile('Cold press · 9 kW','Freeze each 1.2 kg of field ice for the next rotation. Current pallet '+Math.floor(o.crate/1.2*100)+'% full.',btn('order',o.order?'Stop press':'Start press',!o.order),'ice')+
   tile('Kit assembly · 7 kW','Assemble spare frames from landing stock. Current kit '+Math.floor(o.print*100)+'% complete. Stops at 20.',btn('print',o.printing?'Pause':'Assemble',!o.printing),'build')+
   tile('Frame press & propellant','Route ingots to the factory, pack cargo or split water.',btn('desk.mill','Factory'),'build')+
   tile('West cut','Regolith for kits, alloy or thermal protection.',btn('quarry','Quarry'),'cut')+
   tile('Crawler 01 · '+o.trips+' trips',o.route<0?'Return one load by rover to teach the crawler.':o.sites[o.route].name+' / '+(o.noLink?'Waiting for relay':o.leg==='back'?'Returning loaded':'Outbound')+' / '+fixed(o.delivered)+' kg delivered.',btn('map','Routes'),'drive')+
   '<p>'+policyDesc[o.policy]+'</p>'+row(btn('grid','Grid control'),btn('bench','View workshop'),btn('close','Done',true)))
 }
 const lineName=k=>k==='pipe'?'Water hose':'Power cable'
 const tagName=i=>plans[o.buildings[i].kind].name+' '+String(i+1).padStart(2,'0')
 const impact=b=>({battery:online(b)?'6 kWh on bus':fixed(b.held||0)+' kWh isolated',water:online(b)?'Purifier connected':'Filtration stopped',solar:online(b)?'9 kW peak':'No generation',relay:online(b)?'Survey uplink active':'Uplink offline'})[b.kind]
 function lines(){
  let html='',n=0,live=0,total=0
  o.buildings.forEach((b,i)=>{
   if(!channels(b).length)return
   const status=online(b)
   n++;live+=Number(status)
   let detail=[]
   for(const k of channels(b)){
    const m=measure(b,k)
    if(b[k])total+=m.length
    detail.push(lineName(k)+' '+(!b[k]?'missing':connected(b,k)?fixed(m.length)+' m':'open'))
   }
   html+=tile(tagName(i),' <span class="'+(status?'good':'warn')+'">'+impact(b)+'</span> · '+detail.join(' · '),btn('inspect.'+i,'Inspect',!status),sym[b.kind])
  })
  show('Construction &nbsp; / &nbsp; surface network','Service lines',
    tidyOffer()+metrics(['Online',live+' / '+n],['Installed',Math.round(total)+' m'],['Open ports',gaps(o).length])+
    (html||'<p>Place a storage skid or water station to start a line.</p>')+
    (!o.sealTest?'<p><b>Seal check · +1 kit</b> &nbsp; Disconnect a water hose, select Walk to port and reseat it on foot. The water tank covers the interruption.</p>':hint('Seal check passed &nbsp; / &nbsp; 1 kit recovered'))+
    row(btn('build','Build'),btn('grid','Grid'),btn('close','Done')))
 }
 function inspect(i){
  const b=o.buildings[i]
  if(!b||!channels(b).length)return lines()
  let html=''
  for(const k of channels(b)){
   const {length,budget}=measure(b,k),active=connected(b,k),id=i+'.'+k
   html+=hint((k==='pipe'?'H₂O &nbsp; / &nbsp; Hab 01':'DC &nbsp; / &nbsp; East mast')+' &nbsp; • &nbsp; <span class="'+(active?'good':'warn')+'">'+(!b[k]?'Empty':active?'Latched':'Released')+'</span>')+
    tile(lineName(k),b[k]?fixed(length)+' m of '+budget+' m · '+b[k].length+' stakes':'No line installed.',btn('lay.'+id,b[k]?'Reroute':'Lay line',!b[k]),k==='pipe'?'drop':'bolt')+
    row(active?btn('cut.'+id,'Disconnect'):b[k]?btn('walkline.'+id,'Walk to port',true,o.eva?.id>=0):'',!active?btn('join.'+id,b[k]?'Remote latch':'Auto-connect'):'')
  }
  const reward=b.kind==='water'&&!o.sealTest?'Reseat a released hose on foot for one spare kit. ':''
  show('Lines &nbsp; / &nbsp; '+impact(b),tagName(i),html+
   '<p>'+reward+(o.eva?.id>=0?'Finish your sortie before walking to a port.':'A disconnected line stays on the ground. Reconnect remotely or walk up to its red marker.')+'</p>'+
   row(btn('lines','All lines'),b.previous?btn('undo.'+i,'Undo change'):'',btn('close','Done')),'inspect.'+i)
 }
 function commitLine(b,k,message,fx='latch'){
  record(o,lineName(k)+' · '+plans[b.kind].name,message)
  world.renderer.shadowMap.needsUpdate=true;audio.event(fx);write();key=''
  if(service&&connected(service.b,service.k))service=null
 }
 function editLine(name,i,k){
  const b=o.buildings[i]
  if(!b||!channels(b).includes(k))return
  if(name==='lay')return lay(i,k)
  if(name==='walkline'){
   if(o.eva?.id>=0||!b[k]||connected(b,k))return
   close();service={b,i,k}
   const {x,z}=socket(b,k),a=b.yaw+(k==='pipe'?Math.PI:0)
   cam.suitAt(x+Math.sin(a)*5.6,z+Math.cos(a)*5.6,a,-.29)
   api.play();api.speed(1);return
  }
  if(name==='seat'){
   if(cam.mode!=='suit')return
   const result=reseat(s,b,k,...cam.getPosition())
   if(result){
    const msg=result==='kit'?'Seal verified • +1 kit':'Connector seated • '+impact(b)
    commitLine(b,k,msg);api.notify(msg,4)
   }
   return
  }
  const open=name==='cut'
  if(open!==connected(b,k))return
  if(setLine(s,b,k,b[k]||[],open)){
   commitLine(b,k,open?'Port released. '+impact(b):impact(b),open?'vent':'latch')
   inspect(i)
  }
 }
 function lay(i,k,next=false){
  const b=o.buildings[i],home=plan?.home||cam.mode
  close()
  const points=(b[k]||[]).map(p=>p.slice()),p=path(b,k,points)
  const x=(p[0][0]+p.at(-1)[0])/2,z=(p[0][1]+p.at(-1)[1])/2
  plan={kind:b.kind,b,i,k,points,home,next,origin:{x,z}}
  cam.survey(x,z,Math.max(37,Math.hypot(x-p[0][0],z-p[0][1])*4.45+8))
  cam.locked=true;document.body.classList.add('placing','wiring')
  $('loom').removeAttribute('hidden')
  routePreview()
 }
 function routePreview(){
  const {b,k,points}=plan
  Object.assign(plan,measure(b,k,points));key=''
 }
 function drawRoute(){
  const {b,k,points,error}=plan
  const xy=path(b,k,points).map(([x,z])=>{
   const p=new T.Vector3(x,world.height(x,z)+.18,z).project(world.camera)
   return [Math.round((1+p.x)*innerWidth/2),Math.round((1-p.y)*innerHeight/2)]
  })
  const str=xy.join(' '),color=error?'#ff7644':k==='pipe'?'#72ddff':'#ffc054'
  const el=$('loom')
  if(el.dataset.last===str+color+k)return
  el.dataset.last=str+color+k
  let svg='<polyline points="'+str+'" fill="none" stroke="#05090d" stroke-width="7"/><polyline points="'+str+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-dasharray="9 4"/>'
  xy.forEach(([x,y],i)=>{
   const end=i===0||i===xy.length-1
   const name=i===0?'PORT':k==='pipe'?'HAB 01':'DC BUS'
   svg+='<g transform="translate('+x+' '+y+')" fill="#0a101a"><circle r="'+(end?10:7)+'" stroke="'+color+'" stroke-width="3"/>'+(end?'<circle r="4" fill="'+color+'"/><rect x="-32" y="'+(i?-43:17)+'" width="64" height="21" rx="5"/><text y="'+(i?-29:31)+'" text-anchor="middle" fill="'+color+'">'+name+'</text>':'')+'</g>'
  })
  el.innerHTML=svg
 }
 function finishLine(){
  const {b,i,k,next,points}=plan
  if(!setLine(s,b,k,points))return
  commitLine(b,k,fixed(plan.length)+' m laid · '+impact(b))
  if(next&&k==='dc'&&b.kind==='water')return lay(i,'pipe',true)
  cancel();api.play();api.notify(impact(b))
 }
 function fault(){
  if(service&&(!o.buildings.includes(service.b)||connected(service.b,service.k)))service=null
  const open=gaps(o)
  if(cam.mode==='suit'){
   const [x,z]=cam.getPosition()
   open.sort((a,b)=>distance(socket(a.b,a.k),{x,z})-distance(socket(b.b,b.k),{x,z}))
  }
  if(service)service.i=o.buildings.indexOf(service.b)
  return service||open[0]
 }
 function builds(){
  let html=''
  for(let k of ['battery','water','solar','relay','well']){
   const b=plans[k],n=count(o,k),ok=k!=='well'||o.sites.some(f=>f.scanned&&!f.well)
   const lock=!o.crew&&k==='well'
   html+=tile(b.name+(n?' × '+n:''),lock?'Unlocks after touchdown.':!ok?'Survey a new field to drill.':b.hint,btn('add.'+k,b.cost+(b.cost===1?' kit':' kits'),!n&&ok&&!lock,lock||!ok||o.parts<b.cost),sym[k])
  }
  if(o.crew)html+=tile('Annex 02 and spaceport','Add crew quarters or build a cargo terminal.',btn('desk.settle','Annex')+btn('desk.port','Port'))
  show('Construction &nbsp; / &nbsp; '+o.parts+' kits','Expand the station',html+'<p>Choose a plan to place it in the world. To reroute automatic connections, select a cable or hose and choose Route by hand.</p>'+row(btn('lines','Lines'),btn('manage','Reclaim'),btn('factory','Make kits',false,!o.crew),btn('close','Done')))
 }
 function manage(){
  let html=o.buildings.map((b,i)=>tile(plans[b.kind].name+' '+(i+1),(b.paid?.[0]??plans[b.kind].cost)+' kits returned'+(b.kind==='battery'?(b.held?'. Stored charge on this skid will be lost.':'. Charge above the new limit is lost.'):'.'),btn('remove.'+i,'Reclaim'))).join('')
  show('Construction','Installed modules',(html||'<p>No additional modules installed yet.</p>')+row(btn('build','Back to build'),btn('close','Done')))
 }
 function fieldBrief(){
  const f=o.field,r=cam.rover,back=f?.payload!=null,atBase=distance(r,camp)<=20,ready=atBase&&!o.cargo&&Math.abs(r.speed)<.25&&!(o.eva?.id>=0)
  let reason=o.eva?.id>=0?'Finish your EVA first.':o.cargo?'Unload your cargo first.':!atBase?'Pick up the instrument pack at Hab 01.':'Park the rover before departure.'
  const route=(i,name,main=false)=>btn((f?'go.':'depart.')+i,name,main,!f&&!ready)
  show('Optional expedition  /  NW sector','Beyond the Ridge',
   f?.done?tile('Archive filed',modes[f.payload].reward,'','log')+row(btn('map','Map'),btn('close','Done')):
   '<p>Faraday went silent with a season of ice maps still onboard. Drive out, step down and aim the antenna. Bring one recording home.</p>'+
   metrics(['Field pack',Math.floor(f?.wh??320)+' Wh'],['Faraday',Math.round(distance(r,ridge[0]))+' m'],['Sun Gate',Math.round(distance(r,ridge[1]))+' m'])+
   (back?tile('Recorder sealed',modes[f.payload].title+' · Return to the apron.',btn('go.-1','Drive home',true)):
    (f||ready?'':'<p class="warn">'+reason+'</p>')+
    tile('Direct   /   65 Wh','Surface log · +3 kits on return.',route(3,'Faraday'))+
    tile('Via Sun Gate   /   200 Wh','Swap packs at the solar rack for the deep archive. +25% yield at every bore.',route(4,'Sun Gate',true))+
    '<p>The instrument pack uses about 1 Wh per metre. Uphill travel costs more. Driving and lamps run on a separate bus. Steer to take over any course.</p>')+
    row(!atBase&&!back?btn('go.-1','Drive home'):'',f?btn('abandon','Cancel expedition'):'',btn('map','Map'),btn('close','Back')))
 }
 function dishLock(){
  const p=ridge[0]
  return aimAt({...p,rise:world.height(2,-12)+6.8-world.height(p.x,p.z)-7.71})
 }
 function signal(){
  const az=Number($('azimuth').value),el=Number($('elev').value),target=dishLock(),q=strength(target,az,el)
  txt('azval',az+'°  '+(Math.abs(az-target[0])<3?'•':az<target[0]?'→':'←'))
  txt('elval',el.toFixed(1)+'°  '+(Math.abs(el-target[1])<.5?'•':el<target[1]?'→':'←'))
  txt('linkState',q>=90?'Locked · '+q+'%':'Signal · '+q+'%')
  $('signalBar').style.width=q+'%'
  for(let i=0;i<2;i++)$('read'+i).disabled=q<90||o.field.wh<modes[i].cost
  return q
 }
 function consoleView(){
  if(cam.mode!=='suit'||!near(cam.rover,0)||!o.field||o.field.payload!==null)return
  const [x,z]=cam.getPosition()
  if(distance({x,z},terminal)>3.8)return
  const slider=(id,title,val,min,max,step)=>'<label class="dial">'+title+'<output id="'+val+'"></output><input type="range" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+min+'"></label>'
  show('Faraday  /  '+Math.floor(o.field.wh)+' Wh remaining','Acquire the relay',
   '<p>Follow the arrows to peak both axes above 90% combined signal. There is room for one recording.</p>'+
   '<b id="linkState"></b><div class="meter"><div id="signalBar"></div></div>'+
   slider('azimuth','Bearing','azval',75,158,1)+slider('elev','Elevation','elval',-6,8,.1)+
   modes.map((m,i)=>tile(m.title+' · '+m.cost+' Wh',m.reward,btn('capture.'+i,o.field.wh<m.cost?'Low charge':'Record',true,true).replace('<button','<button id="read'+i+'"'))).join('')+
   row(btn('go.4','Drive to Sun Gate'),btn('close','Back')))
  let last=0
  $('azimuth').oninput=$('elev').oninput=()=>{
   const q=signal()
   if(q>=90&&last<90)audio.event('carrier')
   else if(Math.floor(q/10)!==Math.floor(last/10))audio.event('select')
   last=q
  }
  signal()
 }
 function fieldTask(task,r){
  const f=o.field,pack=Math.floor(f.wh)+' Wh',returning=f.payload!==null
  if(r.autopilot)return task('On course   /   '+target().name,(returning?'Recording secured':pack+' in instrument pack')+' · C camera · F lights','stop','Stop rover','expedition','Expedition')
  if(returning){
   if(distance(r,camp)<=19&&Math.abs(r.speed)<.25)return task('Recorder aboard',modes[f.payload].reward+'.','file','File report')
   return task('Bring the recorder home',modes[f.payload].title+' sealed. Return to the south apron.','go.-1','Drive home','map','Map')
  }
  if(near(r,1)){
   if(f.wh<320)return task('Sun Gate   /   '+pack,'Exchange the instrument pack for a full 320 Wh cartridge.','swap','Swap pack','go.3','Skip stop')
   return task('Full charge   /   320 Wh','Enough for the deep archive. Drive to the dish.','go.3','Drive to Faraday','map','Map')
  }
  if(near(r,0)){
   if(f.wh<65)return task('Pack low   /   '+pack,'Sun Gate has a spare cartridge.','go.4','Drive to Sun Gate','expedition','Brief')
   if(cam.mode!=='suit')return task('Faraday Array   /   '+pack,'Walk to the console at the foot of the dish.'+(f.wh<200?' Deep archive needs 200 Wh.':''),'egress','Step down','go.4','Sun Gate')
   const [x,z]=cam.getPosition(),d=distance({x,z},terminal)
   if(d<=3.8)return task('At the console   /   '+pack,'Point the dish toward the east mast.','dish','Align dish','expedition','Brief')
   return task('Faraday Array   /   '+pack,heading(world.camera,terminal.x,terminal.z)+' · '+Math.ceil(d)+' m · Walk to the marked console.','expedition','Brief','egress','Face console')
  }
  return task('Beyond the Ridge   /   '+pack,'Park within 13 m of the dish or swap packs at Sun Gate.','go.'+(goal===4||f.wh<65?4:3),'Set course','expedition','Brief')
 }
 function target(){return o.moon?destination(o):goal===5?north:o.sites[goal]||ridge[goal-3]||camp}
 function holdRover(){
  if(!o?.crew)return 'The motor pool opens when the crew lands.'
  if(o.eva?.id>=0)return 'Finish your EVA job first.'
  if(o.field&&!o.field.done)return 'Finish the expedition first.'
  if(o.cargo||o.hauling||o.depot?.road)return 'Unload the rover before switching.'
  if(o.moon&&Math.hypot(cam.rover.x,cam.rover.z)>32)return 'Return within 32 m of base camp.'
  if(!o.moon&&distance(cam.rover,camp)>20)return 'Return to within 20 m of the Hab 01 cargo apron.'
  if(cam.rover.autopilot||Math.abs(cam.rover.speed)>.2)return 'Stop the rover before switching.'
  return ''
 }
 function roverDesk(msg=''){
  const d=depotState(o),c=d.road
  show('Fleet operations &nbsp; / &nbsp; Rover freight',cam.roverName,
   '<p>'+(c?manifests[c.id][1]+' · '+(c.leg==='out'?c.pod?'Collect Earth cargo':'Pallet bound for North':'Loaded at North')+' · '+(c.robot?c.robotHold||'Automatic':'Manual'):'Seal a 1.2 kg ice pallet. Your deployed rover can drive both legs and exchange cargo while you work elsewhere.')+'</p>'+
   (c?row(btn(c.robot?'roverstop':'roverauto',c.robot?'Take controls':'Resume haul',true),btn('ride','Ride along')):
   Object.entries(manifests).map(([id,[label,goods]])=>tile(label,goods+' · '+d.stock[id]+' in stock',btn('roverauto.'+id,'Dispatch',true))).join(''))+
   '<p>'+(msg||'Take over with WASD. The manifest stays aboard. Choose Resume haul to hand it back.')+'</p>'+
   row(btn('motors','Fleet'),btn('motor','Motor pool'),btn('economy','Contracts')),'roverdesk')
 }
 function motorPool(){
  const reason=holdRover(),clv=cam.rover.vehicle==='clv'
  const card=(id,name,image,info,active)=>'<article><img src="'+image+'.jpg" alt=""><section><h3>'+name+'</h3><p>'+info+'</p>'+
   btn('stage.'+id,active?'Deployed':'Drive '+(id==='clv'?'CLV-1':'Cruiser'),!active,active||!!reason)+'</section></article>'
  show(o.moon?terrainSites[o.moon.site].name:'Hab 01 &nbsp; / &nbsp; South apron','Motor pool',
   '<div class="motor">'+card('heavy','Lunar Cruiser','heavy','Six wheels and an enclosed cabin. Reach distant bores at up to 31 km/h.',!clv)+
   card('clv','CLV-1','light','Open cockpit and four-wheel steering. Survey close to the ground at up to 10 km/h.',clv)+'</div>'+
   '<p class="poolNote">'+(reason||(o.moon?'Both rovers carry 2.7 kg of samples. Switch at camp.':'Either rover carries 2.7 kg of samples or one trade bundle. Switching puts you in the driver’s seat at Hab 01.'))+'</p>'+
   row(btn('motors','Fleet operations',true),o.moon?btn('drive',cam.mode==='drive'?'Step out':'Take the wheel'):btn('roverdesk','Auto freight'),btn('map','Field map'),btn('inspectRide','Inspect rover'),btn('close','Back')))
  modal.classList.add('garage')
 }
 function map(){
  if(!o.crew){show('Navigation','Flight hold','<p>The field map opens after Argo 02 touches down. Prepare a water station and storage skid for the crew.</p>'+row(btn('build','Build',true),btn('close','Back')));return}
  motorState(o);region(o);ui.message=''
  show('Field map &nbsp; / &nbsp; <span id="rmClock"></span>',o.moon?terrainSites[o.moon.site].name:'South pole',locations(o)+mapLayout()+'<div id="rmCourses"></div>','map')
  modal.classList.add('field-live');updateMap(true)
 }
 function mapRoutes(){
  if(o.moon){
   const d=o.region.districts[ui.index],f=o.sites[ui.index],a=terrainSites[o.moon.site]
   const polar=o.moon.site===RIDGE
   let html='<div class="rm-old">'+tile(a.coords,'2.4 km square · 5 m measurements. '+(polar?'Ice prospect and cold trap are modeled.':'Apollo 17 is 4.1 km west of camp.'))+
    tile('Base camp · '+Math.round(Math.hypot(cam.rover.x,cam.rover.z))+' m','Landed ice · '+fixed(o.moon.cache||0)+' kg',btn('go.-1','Return'),'home')
   if(polar&&f.scanned&&f.grade){
    const cmd=(k,title)=>btn('field.'+ui.index+'.'+k,title)
    html+=tile('District · '+d.name,(d.alert||d.status)+' · '+fixed(d.kw)+' kW used. Supply from a wired skid in permanent shadow.',
      d.status==='surveyed'?cmd('start','Commission'):btn('motors','Fleet'))
    if(!f.well)html+=tile('Ice bore','Portable power included. Place beside the beacon.',btn('bore.'+ui.index,'Place bore'))
   }
   return html+'</div>'
  }
  const has=running(o,'relay')
  let html='<div class="rm-old">'+tile(cam.roverName,'Deployed vehicle',btn('motor','Motor pool'),'drive')
  html+=tile('North Depot · '+Math.round(distance(north,cam.rover))+' m','Trade one ice pallet by rover or Kite.',btn('economy','Contracts')+btn('go.5','Drive',goal===5),'nav')
  if(has||o.field)html+=tile('Beyond the Ridge',o.field?.done?'Report filed · '+(o.deepCore?'Bores +25%':'3 kits issued'):o.field?'Faraday Array · '+Math.floor(o.field.wh)+' Wh':'Optional expedition · Recover a lost ice survey.',btn('expedition',o.field?.done?'Report':o.field?'Resume':'Explore',!o.field?.done),'helmet')
  html+=tile('Hab 01 · '+Math.round(distance(camp,cam.rover))+' m','Cargo apron and life support.',btn('go.-1','Return',!!o.cargo),'home')
  if(has)for(let [i,f] of o.sites.entries()){
   html+=tile(f.name+' · '+Math.round(distance(f,cam.rover))+' m',!f.scanned?'Unknown ice grade':f.grade+'% ice'+(f.well?' / '+fixed(f.stock)+' kg stored':' / Bore available'),
    (f.well&&(o.manual||o.free)&&o.route<0?btn('route.'+i,'Assign'):f.well&&o.route===i?btn('follow','Track'):f.well&&o.route>=0?btn('reroute.'+i,o.next===i?'Queued':'Reassign',false,o.next===i):'')+btn('go.'+i,'Drive',goal===i),'nav')
  }else html+=count(o,'relay')?'<p>Reconnect relay power to resume field operations.</p>'+row(btn('lines','Lines')):'<p>Build a relay to locate the three survey beacons.</p>'
  return html+'</div><p>Drive sets an assisted course. Take the wheel with WASD. Survey the return signal within 12 m of a beacon.</p>'+row(btn('desk.fleet','Freight'),btn('tow',o.depot?.road?'Recover & cancel haul':o.field&&!o.field.done?'Recover rover & end expedition':'Recover rover'),btn('close','Close'))
 }
 function scanField(i){
  if(!o.sites[i]||distance(o.sites[i],cam.rover)>12||!running(o,'relay')||o.noLink||o.sites[i].scanned)return
  cam.rover.speed=0;cam.rover.autopilot=null
  show('Ground radar &nbsp; / &nbsp; core sample',o.sites[i].name,'<p>Slide the amber band over the tallest echo. Lock three returns to estimate recoverable ice.</p><canvas id="signal" width="930" height="300"></canvas><div id="readout"><span id="depth"></span><span id="echo"></span></div><input type="range" id="tuner" min="0" max="100" value="50" aria-label="Tune ground radar">'+row(btn('lock','Lock return',true),btn('close','Leave')))
  scan={i,level:0}
  $('tuner').oninput=tune;tune();$('tuner').focus()
  const adjust=e=>{const b=$('signal').getBoundingClientRect();$('tuner').value=100*(e.clientX-b.left)/b.width;tune()}
  $('signal').onpointerdown=e=>{$('signal').setPointerCapture(e.pointerId);adjust(e)}
  $('signal').onpointermove=e=>{if(e.buttons)adjust(e)}
 }
 function tune(){
  let matched=instrument($('signal'),scan.i,scan.level,+$('tuner').value)
  txt('depth','Pass '+(scan.level+1)+' / 3   ·   '+[.5,1.2,2.4][scan.level]+' m')
  txt('echo',matched?'Signal locked':'Sweep band')
  panel.querySelector('[data-do=lock]').disabled=!matched
  return matched
 }
 function lock(){
  if(!scan||!tune())return
  const i=scan.i,f=o.sites[i]
  const result=lockReturn(o,scan,+$('tuner').value,cam.rover)
  if(result.reason){
   if(result.close)close()
   api.notify(result.reason)
   return
  }
  audio.event('build')
  if(!result.done){tune();return}
  scan=null
  goal=i;write()
  show('Survey '+o.science+' of 3 &nbsp; / &nbsp; +2 kits',f.name,
   metrics(['Water ice',f.grade+'%'],['Recovery',fixed(yieldRate(o,f)*60)+' kg/h'],['Range',Math.round(distance(f,camp))+' m'])+
   '<p>'+['Shallow ice under a mantle of fine grains. The short return trip keeps the crawler close to home.','Bands of ice alternate with rubble. A strong deposit within a short drive of the apron.','A dense lens of almost pure frost in a dark pocket. More ice per hour, with a longer haul.'][i]+'</p>'+
   row(btn('bore.'+i,'Place bore',true,o.parts<2),btn('map','Other sites'),btn('close','Return')))
 }
 function nav(i,auto=true){
  if(o.moon){
   if(i!==-1&&!o.sites[i])return
   o.moon.target=i
   ui.index=Math.max(0,i)
  }
  close();goal=i;if(cam.mode!=='drive')cam.drive();api.speed(1);api.play()
  const f=target()
  cam.rover.autopilot=auto?{x:f.x,z:f.z,...(i>=3?{stand:2}:{})}:null
  api.notify((auto?'Course set • ':'Manual • ')+f.name);write()
 }
 function place(kind,id){
  if(plan||kind&&!catalogue[kind])return
  close()
  if(motors.active)motors.releaseSeat()
  if(kind==='well'){
   if(!o.sites[id]?.scanned)id=o.sites.findIndex(f=>f.scanned&&!f.well)
   if(id>=0){goal=id;const f=o.sites[id];cam.setCenter(f.x,f.z,38)}
  }
  if(!['suit','overview'].includes(cam.mode)){
   const [x,z]=o.moon?cam.getPosition():[0,0]
   cam.setCenter(x,z,62)
  }
  world.buildInput.open(kind)
 }
 function endBatch(){
  endGroup(o)
  world.renderer.shadowMap.needsUpdate=true
  audio.event('build');key='';write()
 }
 function buildOrder(op,p,batch=false){
  const error=layoutOrder(s,op,p,cam,world.height,batch)
  if(!error&&op==='place')units.anchor({id:'u'+(o.layout.next-1)})
  if(batch)return error
  if(error){api.notify(error);return error}
  endBatch()
  const feedback={undo:'Undone',grade:'Foundation queued · Grader dispatched',free:o.layout.freeBuild?'Free build · Materials waived':'Build with colony stores',remove:early(o)?'Equipment repacked · foundation recovered':'Recovered · Full refund'}
  api.notify(feedback[op]||catalogue[p.kind].name+' placed · U to undo',1.6)
  return ''
 }
 function blueprint(p,status){
  routes.ghost(p||null)
  if(!p)units.ghost(null)
  else units.ghost(p.kind,p.x,p.z,p.yaw,status==='Copy'||status==='Recycle'?status:!status)
 }
 function cancel(){
  if(!plan)return
  const prior=plan.home
  plan=null;cam.locked=false;key=''
  document.body.classList.remove('placing','wiring');$('loom').setAttribute('hidden','')
  cam.endSurvey(prior)
 }
 const ray=new T.Raycaster()
 function point(e){
  if(!plan)return
  const ndc=new T.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/innerHeight*2)
  ray.setFromCamera(ndc,world.camera)
  const {origin:a,direction:d}=ray.ray
  if(d.y>-.05)return
  let y=world.height(plan.origin.x,plan.origin.z),x,z
  for(let i=0;i<4;i++){const k=(y-a.y)/d.y;x=a.x+d.x*k;z=a.z+d.z*k;y=world.height(x,z)}
  if(plan.k){
   const p=[Math.round(x*2)/2,Math.round(z*2)/2]
   if(plan.drag||plan.points.length>=5)plan.points[plan.points.length-1]=p
   else{plan.points.push(p);audio.event('pin')}
   return routePreview()
  }
 }
 $('stage').addEventListener('pointerdown',e=>{if(plan){point(e);plan.drag=true}})
 $('stage').addEventListener('pointermove',e=>{if(plan&&plan.drag)point(e)})
 window.addEventListener('pointerup',()=>{if(plan)plan.drag=false})
 function changeRoute(i){
  if(o.route<0||!o.sites[i]?.well||i===o.route)return
  o.next=i
  record(o,'Dispatch change','After unloading, Crawler 01 will switch to '+o.sites[i].name+'.')
  map();write()
 }
 function clearance(){
  if(!readyToLand(s))return
  show('Flight control &nbsp; / &nbsp; window open','Clear Argo 02?',
   metrics(['Crew','02'],['Stored',fixed(s.battery)+' kWh'],['Water',fixed(o.water)+' L'])+
   '<p>“Hab 01, this is Reyes. We have your beacon. Park and I are ready for powered descent.”</p><p>Once the crew arrives, air and water consumption begin. The first shadow crosses camp in just over three minutes.</p>'+
   row(btn('land','Clear to land',true),btn('close','Hold in orbit')))
 }
 function finishFilm(){
  touchdown(s);motorState(o);region(o);bots(o);api.play();document.body.classList.remove('landing');cam.locked=false;cam.home()
  $('caption').hidden=true;world.renderer.shadowMap.needsUpdate=true
  audio.event('win');write();api.notify('Reyes & Park • Hab 01 occupied',4)
 }
 function report(){
  show('First Occupation &nbsp; / &nbsp; completed','We live here now.',
   '<p>“We can see the crawler from the galley. Park just took the first two mugs of water off the purifier. You’ve got a home down here.”</p>'+
   metrics(['Occupied',time(o.finished)],['Clean shadows',o.fullNights],['Hauls',o.trips])+hint('Extra duties complete · '+progress(o).done.length+' of 3')+
   metrics(['Field ice',fixed(o.delivered+o.manual)+' kg'],['Driven',fixed(cam.rover.km)+' km'],['Pallets',o.crates])+
   '<p>The colony stays live after the shift. Expand the grid, drill the remaining sites or keep sending pallets to the next rotation.</p>'+
   row(btn('close','Keep playing',true),btn('night','Night watch'),btn('log','Log'),btn('saves','Saves')))
 }
 function night(focus){
  if(!o?.crew)return
  const scroll=modal.scrollTop
  show('East yard &nbsp; / &nbsp; Power and flight','Night watch',watchMarkup(s))
  modal.className='desk night'
  modal.setAttribute('aria-label','Night watch')
  const form=$('christen')
  if(form)form.onsubmit=e=>{
   e.preventDefault()
   if(!nameColony(o,$('callsign').value)){
    $('callsign').setCustomValidity('Use a letter or number in the name.')
    $('callsign').reportValidity()
    $('callsign').oninput=()=>$('callsign').setCustomValidity('')
    return
   }
   write();dedicate()
  }
  if(focus){
   modal.scrollTop=scroll
   const next=focus==='cell.install'?'cell.view':focus==='cell.skid'?'cell.refine':focus
   panel.querySelector('[data-do="'+next+'"]')?.focus({preventScroll:true})
  }else if(!panels.refreshing)panel.querySelector('.closebtn').focus({preventScroll:true})
 }
 function dedicate(){
  if(!o?.cell?.badge||!o.cell.name)return
  cam.locked=true;ceremony=performance.now()/1000
  document.body.classList.add('welcoming')
  panel.innerHTML=dedicationMarkup(o)
  modal.className='dedication'
  modal.setAttribute('aria-label','Colony dedication')
  panel.querySelector('button').focus({preventScroll:true})
  audio.event('charter')
 }
 // Title is an idle scene. Dedication is a live view of the current shift.
 function pose(now){
  if(modal.className==='welcome')cam.invite(world.software?0:now-introTime)
  else if(ceremony){
   const c=world.camera,{x,z}=stackSite
   const t=(world.reducedMotion??reduced.matches)?0:Math.min(1,(now-ceremony)/13)
   const u=t*t*(3-2*t),a=.46+u*.76,d=(11+u*26)*Math.max(1,.92/c.aspect)
   c.fov=c.aspect<1?56:43
   c.position.set(x+d*Math.sin(a),world.height(x,z)+3.2+u*13,z+d*Math.cos(a))
   c.lookAt(x-u*17,world.height(x,z)+1.1-u*2,z+u*8)
   c.updateProjectionMatrix();c.updateMatrixWorld()
  }
 }
 function cellAction(str,arg,port){
  if(!o.crew)return
  if(arg==='view'&&o.cell){
   close();cam.track(followStack,-.47,10,.29);api.play();return
  }else if(arg==='refine'&&o.refinery)o.crack=!o.crack
  else if(!configure(o,arg,port))return
  write();night(str)
 }
 // Before the colony goes commercial the same docks show only earned
 // stations. Locate returns to the live machine, even during a moving job.
 const briefs={
  grid:['Power & water',/^(west|east|hab|plant|built\d+$|stack|power)/],
  build:['Construction',/^(bench|built\d+$|hab|yard|port|annex)/],
  map:['Field map',/^(seam|field|crawler|rover|deposit|apron|UT-|WT-)/],
  desk:['Workers',/^(ORBIT|dock|person|argo)/],
  lines:['Service lines',/(pipe|dc|belt|bus)/],
  quarry:['Regolith works',/^(cut|mill|bank|tipper)/],
  factory:['Workshop',/^(bench|works|yard|port|assembly|mill)/],
  night:['Night watch',/^(stack|annex|yard|thermal-|apron-)/],
  log:['Missions',/^$/]
 }
 function rates(item){show('Production  /  last minute','Material flow',production(s,item),item?'rates.'+item:'rates')}
 function brief(name){
  if(!o||!briefs[name])return
  const [heading,filter]=briefs[name],ch=s.story.chapter,g=objective(s,cam,world)
  const escape=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
  const items=fieldItems(s,cam,world,g)
  const here=p=>btn('locate.'+escape(p.id),'Locate')
  const current=items.find(p=>p.objective)
  let html=current?tile(escape(g.label),escape(g.why),here(current)):''
  if(name==='log'){
   if(g)html+='<p>“'+escape(g.hint)+'”</p>'
   html+=row(btn('saves','Shift records'),btn('save','Save now'))
   html+=s.story.ends.map((t,i)=>tile(chapters[i].title,'Completed · '+time(t))).reverse().join('')
  }else{
   if(name==='grid'||name==='night')html+=metrics(['Power',fixed(s.gen-s.draw)+' kW'],['Reserve',fixed(s.battery)+' kWh'],['Water',fixed(o.water)+' L'])
   if(name==='build')html+='<p>'+o.parts+' kits at the workshop</p>'+ (ch>=4?row(...['solar','battery','water','relay'].map(k=>btn('add.'+k,plans[k].name))):'')
   if(name==='map')html+='<canvas id="story-radar" width="460" height="310" style="width:100%"></canvas>'
   for(const p of items.filter(p=>filter.test(p.id)&&p!==current)){
    html+=tile(escape(p.name),escape(p.status)+' · '+escape(p.details||p.reason),here(p))
   }
  }
  show('0'+ch+' &nbsp; / &nbsp; '+chapters[ch-1].title,heading,html,name)
  if(name==='map'&&$('story-radar'))chart($('story-radar'),o,cam.rover,target())
 }
 function landingSites(){
  show('First landing   /   01','Choose your landing',
   '<p>Three freighters are down. There is no base. Fly the last two minutes with guidance, or take the controls.</p>'+
   (read('pioneer')?'<p>Starting again replaces only the First landing autosave. Manual saves and older campaigns stay here.</p>':'')+
   '<div class="descent-sites">'+Object.keys(terrainSites).map(site=>'<div>'+siteChoice(site,false).replace('moon.','arrive.')+
    '<p>'+(site===RIDGE?'Recommended · long light, ice in distant cold traps and lean ore.':'Dry valley · titanium and iron in rich soil, no local ice.')+'</p>'+
    row(btn('arrive.'+site,'Fly descent',site===RIDGE),btn('arrive.'+site+'.skip','Skip to surface'))+'</div>').join('')+'</div>')
 }
 function growthPanel(key=''){
  show('Colony   /   Development','Grow the colony',roadMap(s,key),'grow.'+key)
  if(key&&!panels.refreshing)panel.querySelector('.growth .gt-info')?.scrollIntoView({block:'nearest'})
 }
 function yard(){show('Colony   /   Workshop','Cargo & vehicles',yardPage(o),'yard')}
 function stone(){show('Colony   /   Works','Slag works',masonryPanel(o,cam.getPosition(),world.height),'masonry')}
 let watchTab='calendar',inspectNight
 function seasonDesk(tab='calendar'){
  watchTab=tab
  show('Operations   /   Night watch',({calendar:'Shadow calendar',care:'Service bay',power:'Power islands',heat:'Heat reserves',weather:'Space weather'})[tab],winterPanel(o,tab,inspectNight),'winter.'+tab)
 }
 let marketTab='supplies'
 function freight(tab=marketTab){marketTab=tab;show('Landing site   /   Tern','Call Earth',marketPage(o,tab),'market.'+tab)}
 function action(str,field=false){
  let [name,arg,port]=str.split('.'),i=Number(arg)
  if(film()&&!['skip','title'].includes(name)||plan&&!['install','cancel','unpin','direct'].includes(name))return
  if(o&&name==='resurvey'){
   if(arg==='confirm'){
    const applied=tidyApply(o,surveyPlan)
    surveyPlan=null;close()
    if(applied){world.renderer.shadowMap.needsUpdate=true;write()}
    api.notify(applied?'Automatic routes tidied':'Routes changed · Preview again')
    return
   }
   const p=surveyPlan=tidyPreview(o)
   return show('Engineering','Tidy routes',hint(p.changes.length+' changes · '+p.manual+' hand-routed lines kept · '+p.blocked+' obstructed')+
    tidyMap(o,p)+row(btn('resurvey.confirm','Apply routes',true,!p.changes.length),btn('lines','Keep current routes')))
  }
  if(name==='arrive'&&Object.hasOwn(terrainSites,arg)){
   restore(firstLanding(arg,port==='skip'));return
  }
  if(o?.camp&&name==='camp'){
   syncFeet(o,cam)
   if(arg==='cargo'&&early(o))return show('Cargo   /   Landed freight','Three holds',cargoDesk(o))
   if(arg==='radio')return show('Surface net   /   Live','Crew radio',radioDesk(o))
   if(arg==='find'){o.camp.mark=Number(port);close();return}
   const answer=campOrder(o,str.slice(5))
   if(arg==='open'&&modal.open)action('camp.cargo')
   else close()
   audio.event(arg==='take'?'latch':'select')
   api.notify(answer,5);write();return
  }
  if(early(o)){
   if(['map','inventory','catalog'].includes(name))return action('camp.cargo')
   if(['guide','grid','log','night'].includes(name))return action('camp.radio')
   if(['drive','motors','motor','desk','civil','ship','rates','arrival','economy','quarry','factory'].includes(name))return
  }
  if(o?.moon&&name==='grid'&&arg){
   api.notify(gridOrder(o,str),4);write()
   if(field===true){audio.event('latch');return}
   return o.growth||o.visit?seasonDesk(arg==='reserve'&&watchTab==='calendar'?'calendar':arg==='priority'&&watchTab==='heat'?'heat':'power'):seasonDesk('power')
  }
  if(o?.moon&&!o.growth&&!o.visit&&name==='winter'&&!early(o))return seasonDesk('power')
  if(o?.growth||o?.visit){
   if(name==='night'){inspectNight=undefined;return seasonDesk()}
   if(name==='winter'&&arg==='inspect'){inspectNight=Number(port);return seasonDesk()}
   if(name==='winter'||name==='storm'){
    if(name==='winter'&&(!arg||['calendar','heat','power','weather','care'].includes(arg)))return seasonDesk(arg)
    const [x,z]=cam.getPosition()
    const msg=name==='storm'?stormOrder(o,str):winterOrder(o,str,cam.mode==='suit'?{x,z}:null)
    api.notify(msg,5);write()
    if(field===true){audio.event('latch');return}
    return seasonDesk(name==='storm'?'weather':arg==='mode'?'calendar':['auto','hand','swap'].includes(arg)?'care':'heat')
   }
   const accept=msg=>{api.notify(msg,4);write()}
   if(name==='grow')return growthPanel(arg)
   if(name==='yard')return yard()
   if(name==='masonry'){
    if(arg)accept(masonryOrder(o,arg,port,cam.getPosition(),world.height))
    return stone()
   }
   if(name==='arrival'&&!arg&&o.growth)return freight('supplies')
   if(name==='market'){
    if(arg==='watch')return resupply('watch')
    if(arg==='tab')return freight(port)
    accept(marketOrder(o,str))
    return freight()
   }
   if(o.growth){
    if(name==='landed')return accept(handoff(o,arg,port))
    if(name==='charter'){accept(settlementName(o,$('settlementName')?.value||''));return growthPanel('name')}
    if(name==='issue'){
     const receipt=pay(o,{kits:1})
     if(receipt)o.parts++
     accept(receipt?'Service kit issued':'No construction kits available')
     return yard()
    }
    if(name==='assemble'){accept(assemble(o,arg));return yard()}
    if(!owns(o,'cruiser')&&(['drive','stage','tow','go','inspectRide','roverstop'].includes(name)||name==='ride'&&!arg))return freight('fleet')
    if(!owns(o,'crawler')&&(name==='route'&&Number.isInteger(i)||name==='follow'&&!arg))return freight('fleet')
   }
  }
  if(name==='visit'||(name==='renew'&&o?.visit)){
   const data=name==='visit'&&read('visit')
   restore(data||freshVisit())
   return
  }
  if(o?.moon){
   if(visitor.order(o,name,arg))return
   if(name==='catalog')return place('')
   if(['lines','log','economy','arrival'].includes(name)&&str!=='arrival.watch')return localDeck(name)
   if(name==='arrival'&&!receiving(o))return localDeck('arrival')
   if(name==='desk'&&o.crew)return desk.action(s,'desk','crew')
   if(['jobs','desk','expedition','night','quarry','manage','factory','roverdesk'].includes(name))return action(({factory:'rates',manage:'catalog',night:'grid',desk:'economy',quarry:'civil',roverdesk:'motor'})[name]||'map')
  }
  if(o&&name==='ship'&&(!s.story||s.story.chapter>=8)){if(o.moon)visitor.stop(o,true);return flightUI.deck(arg)}
  if(o&&name==='prospect'){close();api.notify(prospect(s,arg,cam));write();return}
  if(o&&['recipe','study','project','selectRecipe','qualify','partsOnly','outlet'].includes(name)){api.notify(factoryAction(s,str));write();return}
  if(o&&str.startsWith('carry:')&&!(s.story?.chapter<3)){
   api.notify(carryOrder(s,str,cam));write();return
  }
  if(o&&name==='route'&&['power','belt','pipe'].includes(arg)){
   world.buildInput.route(arg,port,str.split('.')[3]);return
  }
  if(o&&name==='edit'){
   const e=links(o).find(l=>l.id===arg)
   if(!e&&port!=='mend')return
   if(o.visit&&e)visitor.worked(o,str)
   const msg=editLink(o,arg,port,true)
   api.notify(msg||({mend:'Route restored',toggle:e?.paused?'Line isolated · cargo held':'Line live',priority:e?.priority?'Three turns per split':'Sharing equally',upgrade:'Line upgraded',remove:'Line recovered · cargo returned'})[port])
   write();return
  }
  if(!allowed(s,name))return
  if(o&&name==='rates')return rates(arg)
  if(o){
   if(name==='build')return place('')
   if(name==='catalog')return s.story?.chapter<7?brief('build'):builds()
   if(name==='unit'||name==='add')return place(arg,goal)
   if(name==='cell'&&(arg==='install'||arg==='skid'))return place(arg==='skid'?'refinery':'cell')
   if(name==='power'&&arg==='build')return place(({hub:'tower',solar:'farm',fission:'reactor'})[port])
   if(o.flow&&name==='line'&&arg==='add'&&port==='belt'){
    return world.buildInput.route('belt','cut',o.layout.items.find(b=>b.starter&&b.kind==='bench')?.id)
   }
   if(name==='line'&&arg==='add'&&port!=='belt')return place(({store:'warehouse',cell:'assembly',tank:'tank'})[port])
   if(name==='copy'||name==='remove'&&arg?.startsWith('u')){
    const b=byId(o,arg)
    if(b)world.buildInput.open(name,b)
    return
   }
   if(name==='powerunit'||name==='launchat'){
    const b=byId(o,arg)
    if(!b)return
    if(name==='powerunit'){if(o.visit)visitor.worked(o,str);b.off=!b.off}
    else if(!o.flight&&b.kind==='pad')o.layout.launch=b.id
    write();return
   }
  }
  if(name==='locate'){
   const instance=arg?.startsWith('unit')&&stations(s,cam,world).find(p=>p.instance===arg.slice(4))
   world.selectUnit?.(instance?.id||arg,true);return
  }
  if(o&&s.story?.chapter<7&&Object.hasOwn(briefs,name)&&arg===undefined)return brief(name)
  if(name==='motorOverview'&&motors.active){
   motors.action(o,'exit')
   if(cam.mode!=='overview')cam.ascend()
   write();return
  }
  if(name==='motors'){
   if(arg==='swap'){motors.sync();arg=motors.control}
   motors.action(o,arg,port);key='';return
  }
  if(motors.active){
   if(name==='camera'||name==='lights'){motors.action(o,name==='camera'?'cam':'lamps');return}
   if(!['close','save','saves','load','title','guide','log','inventory','grid','build','manage','lines','quarry',
    'jobs','factory','arrival','economy','map','night','motor','expedition','desk','civil'].includes(name))motors.releaseSeat()
  }
  if(startModal)modal.removeAttribute('aria-labelledby')
  if(!['close','cancel','lock'].includes(name))audio.event('select')
  if(name==='inventory'||name==='inspectRide'){
   if(modal.open&&!modal.matches(':modal'))modal.close()
   modal.removeAttribute('aria-labelledby')
   modal.setAttribute('aria-label','3D inventory')
  }
  switch(name){
   case 'close':close();return
   case 'inspectRide':cam.locked=true;models.open(o,cam.rover.vehicle==='clv'?'clv':'cruiser',id=>visible(s,id));return
   case 'inventory':cam.locked=true;models.open(o,undefined,id=>visible(s,id));return
   case 'local':if(o?.moon){
    const msg=communityOrder(o,str)
    if(o.visit&&!/full|Wait|No such|changed/.test(msg))visitor.worked(o,str)
    api.notify(msg);key='';write()
   }return
   case 'courier':if(o?.moon){
    const issue=sendKite(o,byId(o,arg))
    api.notify(issue||'Kite · Ice outbound, two ingots back')
    if(!issue){audio.event('build');write();action('kiteCam')}
   }return
   case 'kiteCam':if(o?.flight?.local){
    const f=o.flight
    inspectSite(()=>{const p=flightPose(f.t,world.height,f.trim,f.origin);return {...p,aim:p.y-world.height(p.x,p.z)+2}},15,1.1,.25)
   }return
   case 'resetSite':
    if(!Object.hasOwn(terrainSites,arg))return
    show('Free build',terrainSites[arg].name,'<p>Start on bare ground? This replaces only this site’s autosave. Its manual save, other sites and campaign stay intact.</p>'+row(btn('freshSite.'+arg,'Start over',true),btn('saves','Cancel')));return
   case 'moon':
   case 'freshSite':{
    if(!Object.hasOwn(terrainSites,arg))return
    if(s.started&&!write())return
    const data=name==='moon'&&read(arg)
    restore(data||{sim:newSite(arg),rover:{x:0,z:0,yaw:0,speed:0,lamps:false,km:0},mode:'drive',goal:0})
    return
   }
   case 'locateSite':
    if(!o?.moon||!o.sites[i])return
    goal=o.moon.target=ui.index=i
    if(cam.rover.autopilot){cam.rover.autopilot=null;cam.rover.speed=0}
    close();write();api.notify('Marked · '+target().name);return
   case 'sample':
    if(!o?.moon)return
    api.notify(fieldWork(o,cam,arg),5);goal=o.moon.target
    audio.event(arg==='scan'?'select':arg==='deposit'?'latch':'servo')
    key='';write();return
   case 'firstLight':return landingSites()
   case 'title':
    if(s.started&&!write()){close();api.notify('Could not save • Keep this shift open');return}
    api.restart();launch();return
   case 'continue':restore(read(launchSlot));return
   case 'newFree':
    if(read('free')){show('Open colony','Reset open colony?','<p>Only the open colony autosave will be replaced. Your campaign and manual saves stay available.</p>'+row(btn('freshFree','Reset colony',true),btn('saves','Cancel')));return}
   case 'free':
    if(s.sandbox){close();return}
    if(read('free')){if(s.started)write();restore(read('free'));return}
   case 'freshFree':
    if(s.started)write()
    restore({sim:openColony(),mode:'suit',goal:-1})
    return
   case 'save':write('manual',true);write();close();return
   case 'saves':openSave();return
   case 'load':restore(read(arg));return
   case 'guide':close();api.help();return
   case 'new':return landingSites()
   case 'restart':close();remove('auto');api.restart();return
  }
  if(!plan&&['install','unpin','direct'].includes(name))return
  if(!o||(!o.crew&&['drive','go','manual','tow','factory','jobs'].includes(name)))return
  if(['go','manual','exchange','stop','tow'].includes(name)&&o.depot?.road?.robot)releaseRover(o,cam.rover)
  if(name==='civil'){civil.action(o,arg,port);key='';return}
  if(desk.action(s,name,arg,port)){key='';return}
  switch(name){
   case 'field':fieldOrder(i,port);break
   case 'arrival':resupply(arg,port);break
   case 'economy':economy(arg);break
   case 'power':{
    const result=authorityAction(s,arg,port,positions())
    if(!result)break
    if(typeof result==='object'){gridView=result;inspectSite(lookGrid,result.range,result.angle,result.pitch);break}
    world.renderer.shadowMap.needsUpdate=true
    audio.event(arg==='build'?'build':'latch');write();economy('power',true);break
   }
   case 'line':
    if(lineAction(o,arg,port,positions())){
     if(arg==='add'){record(o,'South works','New equipment connected.');world.renderer.shadowMap.needsUpdate=true}
     audio.event(arg==='add'?'build':'latch');write();economy(tab,true)
    }
    break
   case 'seal':
    if(!available(o)){if(!o.order)o.sealOnce=o.order=true;write();inspectSite(lookPress,11)}
    break
   case 'look':
    if(arg==='north')inspectSite(lookNorth,26,-.36,.37)
    if(arg==='works')inspectSite(lookWorks,18,.39,.36)
    if(arg==='belt'){followedLine=port||'';inspectSite(lookBelt,10)}
    break
   case 'road':
    if(loadContract(o,cam.rover,arg)){
     record(o,'Surface haul',manifests[arg][0]+' reserved. Exchange one pallet at North Depot.')
     audio.event('dock');nav(5)
    }break
   case 'cancelRoad':
    if(o.depot?.road?.leg==='out'&&abandon(o)){cam.rover.autopilot=null;goal=-1;write();economy()}
    break
   case 'exchange':{
    const id=o.depot?.road?.id
    if(id&&exchange(o,cam.rover)){
     audio.event('dock')
     if(o.depot.road){
      record(o,'North Depot',o.depot.road.pod?'Earth shipment collected. Return to Hab 01.':'Pallet unloaded. Return the manifest to Hab 01.')
      api.notify('Locked on board • '+manifests[id][1]);close();write()
     }else{
      record(o,'Surface delivery',manifests[id][1]+' received.')
      api.notify('Delivery complete • '+manifests[id][1],5);goal=-1;close();write()
     }
    }break
   }
   case 'night':night();break
   case 'tribute':dedicate();break
   case 'cell':cellAction(str,arg,port);break
   case 'recut':{
    const q=o.quarry
    if(q&&!q.job&&!q.atMill&&!q.bank&&!q.bed&&o.parts>=3){
     q.bank=1280;o.recut++;o.parts-=3;record(o,'New face','West cut extended. 1,280 kg exposed.');write();quarry()
    }break
   }
   case 'quarry':quarry();break
   case 'product':
    if(!o.quarry)o.quarry=fresh()
    o.quarry.recipe=arg;write();quarry();break
   case 'repeat':
    if(o.quarry&&trained(o.quarry)){o.quarry.auto=!o.quarry.auto;if(o.quarry.auto)o.quarry.paused=false;write();quarry()}break
   case 'watch':
    if(!o.quarry)o.quarry=fresh()
    close();cam.track(followCut,.88,11.7,.406);api.play();write();break
   case 'cutexit':close();cam.home();break
   case 'holdcut':
    if(o.quarry?.job){o.quarry.paused=!o.quarry.paused;if(!o.quarry.paused)api.play();write()}break
   case 'process':
    if(o.quarry?.bin&&!o.quarry.job)o.quarry.recipe=arg
   case 'stroke':
    if(o.quarry&&order(o.quarry,arg)){api.play();write()}break
   case 'expedition':fieldBrief();break
   case 'depart':
    if(running(o,'relay')&&startField(o,cam.rover,camp)){
     record(o,'Beyond the Ridge','Instrument pack loaded. Bring one recording back from Faraday.')
     nav(i)
    }
    break
   case 'swap':
    if(swap(o,cam.rover)){audio.event('cartridge');api.notify('Instrument pack • 320 Wh');write()}
    break
   case 'egress':{
    if(!near(cam.rover,0))break
    if(cam.mode!=='suit')cam.dismountAt(terminal)
    else {
     const [x,z]=cam.getPosition()
     cam.suitAt(x,z,Math.atan2(x-terminal.x,z-terminal.z),-.16)
    }
    write();break
   }
   case 'dish':consoleView();break
   case 'capture':{
    const [x,z]=cam.getPosition()
    if(cam.mode==='suit'&&capture(o,cam.rover,{x,z},signal(),i)){
     close();goal=-1;audio.event('win');api.notify('Recorder sealed • Return to Hab 01')
     record(o,'Faraday Array',modes[i].title+' recovered.');world.renderer.shadowMap.needsUpdate=true;write()
    }
    break
   }
   case 'file':
    if(fileReport(o,cam.rover,camp)){
     const result=o.deepCore?'Drilling upgraded • +25% at every bore':'Workshop resupplied • +3 kits'
     record(o,'Faraday report filed',result);api.notify(result,6);audio.event('win');write()
    }
    break
   case 'abandon':
    show('Faraday Array','Return the instrument pack?','<p>The recording will be lost. You can restart this expedition at Hab 01.</p>'+row(btn('cancelField','End expedition'),btn('expedition','Keep exploring',true)))
    break
   case 'cancelField':
    if(o.field&&!o.field.done){delete o.field;cam.rover.autopilot=null;cam.rover.speed=0;goal=-1;close();write()}
    break
   case 'lights':cam.lights();audio.event('pin');write();break
   case 'camera':cam.changeView();break
   case 'decline':o.declined=true;write();break
   case 'jobs':jobs();break
   case 'sortie':
    if(o.depot?.road){api.notify('Finish the surface haul first');economy();break}
    if(allowed(s,'jobs')&&!claimed(o,i)&&takeTrip(o,i)){
     close();api.speed(1);api.play();key=''
     if(cam.mode==='orbit'||cam.mode==='fly')cam.suit()
     record(o,trips[i].name,trips[i].note);write()
    }
    break
   case 'abort':
   case 'walkEVA':
   case 'reach':{
    const job=trips[o.eva?.id],result=stepSortie(s,cam,str)
    if(!result)break
    if(result==='aborted'){close();api.notify('Surface job cancelled')}
    if(result==='blocked'){api.notify('No clear path · Move closer on foot');break}
    if(result==='walking')api.notify('Walking to '+sortieGoal(s,cam).name+' · WASD to steer')
    if(result==='picked'){api.notify('Secured • '+job.item);audio.event('build')}
    if(result==='done'){
     audio.event('win');api.notify(job.reward,5);record(o,job.name,job.reward)
    }
    write();break
   }
   case 'log':log();break
   case 'grid':grid();break
   case 'policy':if(policies[arg]){o.policy=arg;grid();write()}break
   case 'reserve':if(rescue(s)){grid();write();audio.event('build')}break
   case 'factory':factory();break
   case 'print':o.printing=!o.printing;factory();write();break
   case 'order':delete o.sealOnce;o.order=!o.order;factory();write();break
   case 'press':o.order=true;api.play();api.notify('Cold press enabled • 9 kW');write();break
   case 'bench':close();cam.suitAt(-9,23,0);break
   case 'lines':lines();break
   case 'inspect':inspect(i);break
   case 'lay':case 'cut':case 'join':case 'seat':case 'walkline':editLine(name,i,port);break
   case 'undo':{
    const b=o.buildings[i],k=b?.previous?.k
    if(b&&k&&undoLine(s,b)){commitLine(b,k,'Previous connection restored.');inspect(i)}
    break
   }
   case 'unpin':plan.points.pop();routePreview();break
   case 'direct':plan.points=[];routePreview();break
   case 'manage':manage();break
   case 'remove':if(o.buildings[i]&&!buildOrder('remove',o.buildings[i].id))manage();break
   case 'bore':if(o.sites[i]?.scanned&&!o.sites[i].well)place('well',i);break
   case 'install':finishLine();break
   case 'cancel':cancel();break
   case 'airlock':cam.suitAt(10.1,8.1,0);break
   case 'clear':clearance();break
   case 'land':
    if(land(s)){
     close();api.play();api.speed(1);cam.locked=true
     document.body.classList.add('landing');write();audio.event('start')
    }
    break
   case 'skip':if(!s.story&&film())finishFilm();break
   case 'roverdesk':roverDesk();break
   case 'roverauto':{
    const error=dispatchRover(o,cam.rover,arg)
    if(error){roverDesk(error);break}
    goal=o.depot.road.leg==='out'?5:-1
    close();if(cam.mode==='orbit')cam.track(()=>cam.rover,.64,13,.37)
    api.play();write();api.notify(cam.roverName+' • Automatic freight');break
   }
   case 'roverstop':releaseRover(o,cam.rover);cam.rover.speed=0
   case 'ride':close();cam.drive();api.play();write();break
   case 'motor':if(o?.crew)motorPool();break
   case 'stage':
    if(!o?.crew||!['clv','heavy'].includes(arg)||holdRover()||(arg==='clv')===(cam.rover.vehicle==='clv'))return
    close();cam.swapRover(arg);if(o.visit){cam.rover.x=o.visit.avenues?-8:15;cam.rover.z=o.visit.avenues?30:17}goal=-1;api.play();audio.event('latch');api.notify(cam.roverName+' • C for cameras · F for lights');write();break
   case 'map':map();break
   case 'drive':if(o?.moon)close();if(cam.mode==='drive')cam.leave();else{cam.drive();api.play()}break
   case 'go':nav(i);break
   case 'manual':nav(i,false);break
   case 'stop':cam.rover.autopilot=null;cam.rover.speed=0;break
   case 'tow':close();if(abandon(o))record(o,'Recovery','Depot reservation released. Exported pallets stay at North Depot.');if(o.field&&!o.field.done){delete o.field;record(o,'Expedition ended','Recovery returned the pack without data.')}cam.resetRover(true);cam.drive();goal=-1;if(o.visit){cam.rover.x=o.visit.avenues?-8:15;cam.rover.z=o.visit.avenues?30:17}api.notify(cam.roverName+(o.moon?' recovered at camp':' recovered at Hab 01'));write();break
   case 'scan':scanField(i);break
   case 'lock':lock();break
   case 'pickup':if(!o.hauling&&distance(cam.rover,o.sites[i])<=17&&load(o,i)){goal=-1;audio.event('build');api.notify(fixed(o.cargo)+' kg collected • Make for Hab 01');write()}break
   case 'drop':if(distance(cam.rover,camp)<=19&&unload(o)){audio.event('build');api.notify('Cargo deposited • Crawler unlocked');write()}break
   case 'reroute':changeRoute(i);break
   case 'route':if(dispatch(o,i)){close();cam.suitAt(4,28,.1);api.notify('Route active • Crawler 01 departing');write()}break
   case 'follow':{
    let p=transit(o);if(p){close();cam.track(()=>transit(o));api.notify('Crawler 01 • '+(o.leg==='back'?'Loaded':'Outbound'))}
    break
   }
   case 'certify':if(certify(s)){write();report();audio.event('win')}break
   case 'report':report();break
   case 'warp':api.speed(4);api.play();api.notify('Operations accelerated • 4×');break
  }
  key=''
 }
 document.addEventListener('click',e=>{
  const b=e.target.closest('[data-do]')
  if(b&&!b.disabled)action(o?.growth&&b.id==='colonyButton'?'grow':b.dataset.do)
 })
 $('drive').onclick=()=>action('drive')
 function current(){
  const {rover:r}=cam,aut=!!r.autopilot
  const task=(title,text,id,label,alt='',altName='')=>({title,text,id,label,alt,altName})
  if(plan?.k)return task(lineName(plan.k)+'   /   '+fixed(plan.length)+' of '+plan.budget+' m',plan.error||'Tap ground to add up to five stakes. Drag to adjust the newest.','install',plan.k==='dc'?'Latch power':'Seal hose','unpin','Undo stake')
  if(early(o))return campTask(o)
  if(o.growth&&!plan&&!motors.active&&['suit','overview'].includes(cam.mode)){
   const [x,z]=cam.getPosition()
   if(cam.mode==='overview'||Math.hypot(x,z)<65&&!o.cargo)return task(o.growth.name||'Surface colony',o.growth.credits+' cr · '+o.factory.reels+' reels · '+o.life.food+' meals','grow','Technology','market.tab.supplies','Call Earth')
  }
  if(o.moon&&!plan&&!motors.active&&!cam.tracking(trackTern))return visitor.current(o)||surveyTask(o,cam)
  const leg=sortieGoal(s,cam)
  if(leg&&!motors.active){
   const bearing=cam.mode==='suit'&&!leg.near?heading(world.camera,leg.x,leg.z)+' · ':''
   const range=leg.near?'Within reach':Math.ceil(leg.distance)+' m'
   return task(leg.name+'   /   '+bearing+range,leg.objective+'.',leg.cmd,leg.label,'abort','Cancel job')
  }
  if(s.story&&!motors.active)return task('','','','')
  if(civil.following)return civil.current(task)
  if(watching())return cutPrompt(task)
  if(o.region&&cam.tracking(fieldTarget))return fieldPrompt(o,o.region.districts[ui.index],task)
  if(o.cell&&cam.tracking(followStack)){
   const c=o.cell
   const tip=c.badge&&!c.name?'Your colony earned its standard. Choose a name for the dedication.':
    c.trial?.problem?c.trial.problem+' · Try again at dusk.':
    o.crew<4?'Open Night watch to bring the second crew to Annex 02.':
    c.mode==='off'?'Fuel cell off. Hold at least 80% charge for a solar crossing.':
    !o.crack&&!o.fuel?'Open Night watch and start refining field ice.':
    c.kw?'The stack is supporting the grid and returning water to storage.':
    c.priority==='kite'&&o.fuel<=9?'Kite has first call on the next 9 kg. Change priority to use it here.':
    c.mode==='backup'?'Backup starts below 35% charge.':o.shadow?'Solar covers the habitat load.':'The stack will start at dusk if the habitat needs power.'
   return task('FC-01   /   '+(c.badge?'Colony standard earned':'Surface power'),tip,'night',c.badge&&!c.name?'Name colony':'Night watch','base','Home')
  }
  if(cam.tracking(trackTern)){
   const p=o.supply,f=marketFlight(o),at=f?.arrival-o.t
   const msg=f?(at>0?'Touchdown in '+timeLeft(at)+' · '+f.kg+' kg inbound':f.unloaded?'Cargo released · Tern departing':'Cargo release in '+timeLeft(at+12)):
    p.queue.length?'Launch in '+timeLeft(p.gate-o.t)+' · '+p.queue.length+' queued':p.open.length?p.rack.length+' at North · '+(p.open.length-p.rack.length)+' assigned':'Receiving berth ready'
   return task(o.moon?'Tern   /   Earth freight':'Tern LF-01   /   North Depot',msg,o.growth||o.market?.flight?'market.tab.supplies':'arrival','Resupply','base','Home')
  }
  if(cam.tracking(lookNorth))return task('North Depot   /   Receiving berth','Pallets exchanged '+depotState(o).received+' · Road deliveries '+o.depot.hauls+' · Flights '+o.flights,'economy','Contracts','base','Home')
  if(cam.tracking(lookGrid))return task('East Ridge   /   '+gridView.name,fixed(o.authority?.homeKW||0)+' kW to home · '+fixed(o.authority?.yardKW||0)+' kW to the skid','economy.power','Power Authority','base','Home')
  if(cam.tracking(lookWorks)||cam.tracking(lookBelt)){
   const l=o.line,belt=cam.tracking(lookBelt),cell=l.cell&&!belt,expand=cell&&l.drives>0&&o.bots.length<4
   const title=belt&&o.flow?'Alloy belt   /   '+followedLine:(belt?'Alloy conveyor':'South works')+'   /   '+fixed(belt?l.beltKW||0:l.kw)+' kW'
   return task(title,monitorWorks(o,belt&&(followedLine||true)),
    cell?'economy.shop':'economy.supply',cell?'Assembly':'Logistics',expand?'desk.crew':'base',expand?'Workers':'Home')
  }
  if(cam.tracking(lookPress)){
   const ready=available(o)>0
   return task('Cold press   /   '+(ready?'Pallet ready':Math.floor(o.crate/1.2*100)+'% sealed'),ready?'Choose a return load and send the rover or Kite.':o.packRate?'Packing one ice pallet for North Depot.':o.shadow?'Waiting for power in shadow.':'Check the grid and ice supply.','economy','Contracts',ready?'base':'warp',ready?'Home':'4× speed')
  }
  const prompt=desk.prompt(s,task)
  if(prompt)return prompt
  const f=fault()
  if(f){
   const {b,i,k}=f,port=socket(b,k),[x,z]=cam.getPosition(),d=Math.hypot(port.x-x,port.z-z)
   const suffix='.'+i+'.'+k,title=tagName(i)+'   /   '+lineName(k)
   if(!b[k])return task(title,'Port empty. Stake a route or let the crew connect it.','lay'+suffix,'Lay line','join'+suffix,'Auto-connect')
   const foot=cam.mode==='suit',near=foot&&d<=3.25
   if(foot&&!near&&service)return task(title,heading(world.camera,port.x,port.z)+' · '+Math.ceil(d)+' m · Walk within 3 m of the red marker.','inspect.'+i,'Inspect','join'+suffix,'Remote latch')
   return task(title,(near?'Port in reach':foot?heading(world.camera,port.x,port.z)+' · '+Math.ceil(d)+' m':impact(b))+' · '+(k==='pipe'&&!o.sealTest?'Reseat by hand for +1 kit.':'Look for the red marker.'),near?'seat'+suffix:'walkline'+suffix,near?'Reseat':foot?'Approach port':'Walk to port','inspect.'+i,'Inspect')
  }
  if(!count(o,'battery')||!count(o,'water')){
   const k=!count(o,'battery')?'battery':'water'
   if(o.parts<2)return task('Kits needed','Reclaim a spare module to free two kits.','manage','Reclaim')
   return k==='battery'?task('Inbound   /   Argo 02','Two crew in orbit. Install a storage skid to carry life support through shadow.','add.battery','Place battery','build','Build menu'):
    task('Crew provisions','Set a water station near the habitat. The surface crew will need drinking water.','add.water','Place purifier','grid','Grid')
  }
  if(!o.crew){
   const [x,z]=cam.getPosition(),near=cam.mode==='suit'&&Math.hypot(x-10.1,z-4.8)<4.5
   if(!readyToLand(s))return task('Charging  /  '+fixed(s.battery)+' of '+fixed(s.story?landingReserve(s):5.5)+' kWh',noAir,'grid','Check grid','warp','4× speed')
   return near?task('Hab 01   /   Airlock','Air and water confirmed. Clear the crew for landing.','clear','Clear Argo 02'):
    task('First breath','Inspect the hatch on foot or transmit clearance from here.','airlock','Walk to hatch','clear','Clear landing')
  }
  if(o.refuge||o.stability<75)return task('Emergency   /   '+Math.round(o.stability)+'% integrity',o.refuge?'Crew sheltering in Argo. Restore reserves to 35% to return.':'Life support interrupted. Select Shelter or use a reserve pack.','grid','Life support','build','Build')
  if(!running(o,'relay')&&!o.depot?.road)return task('Connect the ridge','Deploy a survey relay to find ice beyond the landing site.',o.parts?'add.relay':'factory',o.parts?'Place relay':'Make kits','grid','Grid')
  if(o.field&&!o.field.done)return fieldTask(task,r)
  if(o.depot?.road?.robot){
   const c=o.depot.road
   return task(cam.roverName+'   /   Auto freight',c.robotHold||(c.leg==='out'?c.pod?'Collecting Earth cargo':'Delivering pallet to North Depot':'Returning to Hab 01 · '+manifests[c.id][1]),'roverstop','Take controls','roverdesk','Manifest')
  }
  if(o.depot?.road&&!aut){
   const {leg,id,pod}=o.depot.road,out=leg==='out',near=parked(r,out?north:camp,out?13:20)
   if(pod&&out)return task('North Depot   /   Earth cargo',near?'Collect '+manifests[id][1].toLowerCase()+'.':'Go to North Depot to collect your pod.',near?'exchange':'go.5',near?'Collect cargo':'Drive north','arrival','Resupply')
   return task('Surface haul   /   '+manifests[id][0],near?out?'Hand over the pallet and collect your return cargo.':manifests[id][1]+' ready to unload.':out?'Deliver the sealed pallet to North Depot.':'Bring your return load to the Hab 01 apron.',near?'exchange':out?'go.5':'go.-1',near?out?'Exchange cargo':'Unload cargo':out?'Drive north':'Drive home','economy','Contracts')
  }
  if(goal===5&&!aut&&parked(r,north,14))return task('North Depot   /   Rover bay','Load an ice pallet at Hab 01 to start a surface exchange.','go.-1','Drive home','economy','Contracts')
  if(o.depot?.road&&aut)return task('Auto-drive   /   '+target().name,'On course. Steer to take control. Press C to switch cameras.','stop','Stop rover','economy','Contracts')
  const nearby=o.sites.findIndex(f=>distance(f,r)<12&&!f.scanned)
  if(nearby>=0&&!o.cargo)return task('Science   /   '+o.sites[nearby].name,'Acquire three radar echoes to determine local ice grade.','scan.'+nearby,'Scan deposit','map','Field map')
  if(o.cargo&&distance(r,camp)<19&&freightRoom(o)<.01)return task('Store reserved','Start the cold press or make propellant to free space.','desk.mill','Factory')
  if(o.cargo&&distance(r,camp)<19)return task('Loading apron','Unload '+fixed(o.cargo)+' kg into the cold store.','drop','Unload ice')
  if(aut)return task('Auto-drive   /   '+target().name,'On course. Steer to take control. Press C to switch cameras.','stop','Stop rover','map','Map')
  if(o.cargo)return task('First freight   /   '+fixed(o.cargo)+' kg','Drive to the south apron at Hab 01 to unload your field sample.','go.-1','Drive home','map','Field map')
  const ready=o.sites.findIndex(f=>f.well&&distance(f,r)<17)
  if(ready>=0&&(!o.manual||cam.mode==='drive')){
   const f=o.sites[ready]
   return f.stock<.45?task('Bore running  /  '+f.stock.toFixed(2)+' kg','Wait for 0.45 kg or collect a larger load. The rover holds 2.7 kg.','warp','4× speed','map','Field map'):
   task('Cargo ready  /  '+fixed(f.stock)+' kg','Transfer up to 2.7 kg of field ice to the rover.','pickup.'+ready,'Load ice','map','Field map')
  }
  if(o.free||o.certified){
   if(o.cell?.badge&&!o.cell.name)return task('First Lunar Colony','Four crew made it through the shadow. Your colony has earned its standard.','night','Name colony','desk','Dispatch')
   const active=o.bots.filter(b=>b.job).length
   return task('Surface operations   /   '+active+' of '+o.bots.length+' assigned',!active?'Delegate a job to an ORBIT worker or dispatch a crawler.':fixed(o.raw)+' kg ice · '+o.parts+' kits · '+o.components+(o.components===1?' frame':' frames'),'desk','Dispatch',o.certified?'report':'economy',o.certified?'Report':'Economy')
  }
  if(!o.manual){
   let index=o.sites.findIndex(f=>f.well)
   if(index>=0)return task('Your first haul','Collect ice at '+o.sites[index].name+' to teach a cargo crawler the route.','go.'+index,'Drive to bore','map','Map')
   index=o.sites.findIndex(f=>f.scanned)
   if(index>=0)return task('Field operations','Install a self-powered ice bore beside the beacon or survey another field.',o.parts>=2?'bore.'+index:'factory',o.parts>=2?'Place ice bore':'Make kits','map','Field map')
   return task('Scout three sites','Take the rover beyond the ridge. Choose a beacon or follow the first course.','go.0','Drive to Kepler','map','Choose site')
  }
  if(o.route<0)return task('Hand off the route','Assign the first haul to Crawler 01 and watch it leave the apron.','route.'+(o.lastSource??o.sites.findIndex(f=>f.well)),'Automate haul','map','Routes')
  if(!o.order&&o.crates<3)return task('Prepare the next rotation','Switch on the cold press. It seals 1.2 kg of field ice into each pallet.','press','Start press','factory','Workshop')
  if(o.science===3&&!o.certified&&progress(o).done.length<3&&o.cycles<3&&!o.declined&&running(o,'solar')){
   return task('While the crawler works','Take an optional EVA job to improve the station before the next shadow.','jobs','Airlock sorties','decline','Continue')
  }
  if(o.science<3){
   const j=o.sites.findIndex(f=>!f.scanned)
   return task('Survey   /   '+o.science+' of 3','Visit '+o.sites[j].name+'. Your crawler will keep hauling while you explore.','go.'+j,'Next deposit','map','Map')
  }

  if(!running(o,'solar')&&o.parts>=2&&o.cycles<3)return task('Power margin','Build on the western rise to keep partial sunlight in shadow.','add.solar','Place solar','grid','Grid')
  if(o.stability<90||s.oxygen<.72||o.water<2)return task('Restore reserves','Hold 75% oxygen, 2 L water and 90% integrity to qualify.','grid','Life support','warp','4× speed')
  if(o.trips<2||o.crates<3)return task('Export order   /   '+o.crates+' of 3','Crawler deliveries '+o.trips+' / 2. The press idles when the cold store runs dry.','factory','Workshop','warp','4× speed')
  if(o.cycles<3||!o.fullNights)return task('Reliability trial','Complete three shadows, one with uninterrupted life support. '+(o.fullNights?'One clean crossing secured.':'Watch your reserves.'),'grid','Check forecast','warp','4× speed')
  return task('Flight control','Three shadows complete. Transmit the station record to clear permanent occupation.','certify','Transmit record','log','Mission log')
 }
 function hud(){
  if(!o||film())return
  if(!s.story)waypoint()
  const crew=!!o.crew,walk=cam.mode==='suit',drive=cam.mode==='drive',w=o.moon?skyAt(o.moon.site,o.t,o):windowAt(o.t),r=cam.rover
  const stage=!crew?0:!running(o,'relay')?1:!o.manual?2:o.route<0?3:o.science<3?4:o.certified?6:5
  const active=current()
  const packet=o.handCargo||o.porterOrder
  $('inHand').hidden=!packet
  if(packet)txt('inHand',o.handCargo?'Carrying · '+ +packet.amount.toFixed(3)+' '+packet.item:'ORBIT · Choose a destination for '+packet.item)
  $('colonyButton').classList.toggle('warn',o.moon?links(o).some(e=>e.paused):gaps(o).length>0)
  aim=active.id
  for(let id of ['ops','waterTile'])$(id).hidden=false
  $('entry').hidden=true;$('drive').hidden=!crew
  $('drive').classList.toggle('active',drive)
  txt('ice',s.bin+s.buffer+s.cargo.length);txt('air',Math.round(100*s.oxygen/s.target)+'%')
  txt('water',fixed(o.water)+' L');txt('charge',s.cap?Math.round(100*s.battery/s.cap)+'%':'—')
  $('charge').style.color=s.battery<s.cap*.22?'var(--amber)':'white'
  $('air').style.color=s.oxygen<.4?'var(--amber)':'white'
  $('water').style.color=o.water<.7?'var(--amber)':'white'
  const outside=activeSortie(s)&&!plan&&!motors.active
  if(outside)$('level').parentElement.hidden=false
  txt('episode',outside?'EVA   /   '+(o.eva.done.length+1)+' of 3':plan?'Construction   /   '+o.parts+' kits':['02  /  First occupation','03  /  First shift','04  /  The ice fields','05  /  Automation','06  /  Survey','07  /  Self-sufficient','08  /  Permanent base'][stage])
  txt('goal',outside?trips[o.eva.id].name:plan?.k?lineName(plan.k):plan?plans[plan.kind].name:['Prepare for landing','Establish a link','Beyond the ridge','Teach the crawler','Map the deposits','Keep the lights on','Habitat secure'][stage])
  const jobs=[o.trips>=2,o.crates>=3,o.cycles>=3,o.fullNights>=1,o.stability>=90&&o.water>=2&&s.oxygen>=.72]
  let p=[(Number(!!running(o,'battery'))+Number(!!running(o,'water'))+Math.min(1,s.battery/5.5))/3,0,(!o.science?0:o.cargo?.84:count(o,'well')?.62:.35),.5,o.science/3,jobs.filter(Boolean).length/5,1][stage]
  txt('status',outside?trips[o.eva.id].reward:plan?.k?plan.points.length+' / 5 stakes · '+(plan.k==='pipe'?'Hab 01':'East mast'):plan?'Jack lift '+plan.jack+' cm · R rotates the frame.':!crew?'Clear the approach for two crew.':o.refuge?'Crew sheltering in Argo 02':o.crew===4?'4 aboard  ·  '+policies[o.policy]+'  ·  '+fixed(s.gen-s.draw)+' kW net':stage===5?o.crates+' pallets  ·  '+o.trips+' hauls  ·  '+o.fullNights+' clean shadows':o.crew+' aboard  ·  '+policies[o.policy]+'  ·  '+fixed(s.gen-s.draw)+' kW net')
  if(outside)p=o.eva.carry?.5:0
  if(plan?.k)p=plan.length/plan.budget
  else if(plan)p=plan.error?0:1
  $('level').style.width=Math.min(100,100*p)+'%'
  txt('progress',plan?.k?fixed(plan.length)+' / '+plan.budget+' m':plan?(plan.error?'Move frame':'Level ready'):outside?(o.eva.carry?'Return leg':'Outbound'):!crew?'Grid '+Math.round(100*p)+'%':stage===4?o.science+' / 3 sites':stage===5?Math.min(3,o.cycles)+' / 3 shadows':Math.round(o.stability)+'% integrity')
  if(!plan&&!outside&&crew&&(o.free||o.certified)){
   txt('episode',(o.free?'Open colony':'Permanent base')+'   /   '+o.crew+' aboard')
   txt('goal',o.flight?'Kite in flight':o.cell?.name||(o.crew===4?'Second watch':'South Pole'))
   txt('status',o.trips+(o.trips===1?' haul':' hauls')+'  ·  '+o.flights+(o.flights===1?' flight':' flights')+'  ·  '+fixed(s.gen-s.draw)+' kW net')
   txt('progress',Math.round(o.stability)+'% integrity');$('level').style.width=o.stability+'%'
  }
  const run=o.region?.watch
  if(!plan&&!outside&&run?.active&&!o.refuge&&o.stability>=90){
   const packs=run.counting?run.used:charged(o.region)
   txt('episode','Three shadows   /   '+run.streak+' secured')
   txt('goal',run.name)
   txt('status',(run.counting?fixed(run.relief)+' kW heat · ':packs<run.target?'Heat '+40*(run.target-packs)+' L by dusk · ':'Ready for dusk · ')+fixed(s.gen-s.draw)+' kW net')
   txt('progress',packs+' / '+run.target+' warm')
   $('level').style.width=Math.min(100,100*packs/run.target)+'%'
  }
  if(!plan&&!outside&&o.depot?.road){
   const trip=o.depot.road,out=trip.leg==='out',d=distance(r,out?north:camp)
   txt('episode','North Depot   /   '+manifests[trip.id][0])
   txt('goal',out?trip.pod?'Collect Earth cargo':'Deliver ice':'Bring cargo home')
   txt('status',out&&!trip.pod?'One sealed pallet on board':manifests[trip.id][1])
   txt('progress',Math.ceil(d)+' m to '+(out?'depot':'apron'))
   $('level').style.width=Math.min(100,Math.max(0,100*(1-d/distance(camp,north))))+'%'
  }
  if(!plan&&!outside&&o.field&&!o.field.done){
   const e=o.field
   txt('episode','Expedition   /   Faraday')
   txt('goal',e.payload!==null?'Return to Hab 01':near(r,0)?'Recover the survey':goal===4?'Reach Sun Gate':'Find the array')
   txt('status',e.payload!==null?modes[e.payload].title+' secured':'Log 65 Wh · Archive 200 Wh')
   txt('progress',Math.floor(e.wh)+' / 320 Wh')
   $('level').style.width=(e.wh/3.2)+'%'
  }
  if(!plan&&cam.tracking(lookPress)){
   txt('episode','Cold press   /   North Depot')
   txt('goal',available(o)?'Ready to trade':'Seal one pallet')
   txt('status',fixed(o.raw)+' kg of ice · '+fixed(o.packRate*9)+' kW at the press')
   txt('progress',available(o)?'1.20 kg sealed':o.crate.toFixed(2)+' / 1.20 kg')
   $('level').style.width=(available(o)?100:100*o.crate/1.2)+'%'
  }
  if(!plan&&watching()){
   const q=o.quarry
   txt('episode','Heavy industry   /   '+q.loads+' of '+(8*(1+o.recut))+' loads')
   txt('goal','West cut')
   txt('status','Bucket '+q.bucket+'   ·   Bed '+q.bed+'   ·   Bin '+q.bin+' kg')
   txt('progress',q.job?Math.floor(q.u*100)+'%':q.used+' kg processed')
   $('level').style.width=(q.job?q.u*100:q.used/(12.8*(1+o.recut)))+'%'
   txt('tip','E operate · Q controls · 0 base')
  }
  if(o.cell&&cam.tracking(followStack)&&!plan){
   txt('episode','East yard   /   FC-01')
   txt('goal',o.cell.name||'Night watch')
   txt('status',fixed(o.cell.kw)+' kW  ·  '+fixed(o.fuel)+' kg in tanks  ·  '+fixed(o.cell.water)+' L to Hab')
   txt('progress',o.cell.trial?o.cell.trial.kWh.toFixed(2)+' kWh this shadow':'Tank '+Math.floor(o.fuel/18*100)+'%')
   $('level').style.width=o.fuel/18*100+'%'
  }
  if(civil.following&&o.civil&&!plan){
   const c=o.civil,j=c.jobs[0]
   txt('episode','Civil engineering   /   GR-01')
   txt('goal',j?active.title.split('/   ').at(-1):'Work complete')
   txt('status',(c.stock/1000).toFixed(1)+' m³ banked · '+c.charge.toFixed(1)+' kWh aboard')
   const u=j?j.elapsed/j.seconds:1
   txt('progress',Math.floor(u*100)+'%  ·  '+c.jobs.length+' open')
   $('level').style.width=100*u+'%'
   txt('tip','C camera · Z Earthworks · 0 base')
   if(civil.blade)txt('droneAlt','GR-01 / TOOL FEED')
  }else if(walk&&crew&&!cam.inAnnex&&o.civil?.bag)txt('tip','X deposit soil · Space jump · C camera')
  txt('clock',time(crew?o.t:s.t))
  $('weather').hidden=!crew
  $('supplyButton').hidden=!crew||!!plan
  if(o.moon&&!o.growth&&!receiving(o))$('supplyButton').hidden=true
  if(crew){
   txt('supplyStatus',o.growth?o.market?.flight?'Tern inbound':'Call Earth':statusLine(o))
   $('supplyButton').classList.toggle('pending',o.growth?!!o.market?.flight:!!o.supply?.active)
  }
  $('nightButton').hidden=!!o.moon||active.id==='night'||active.alt==='night'
  $('nightButton').classList.toggle('earned',!!o.cell?.badge&&!o.cell.name)
  txt('forecast',(w.phase?'Sunrise in ':'Shadow in ')+time(w.left)+'  ·  '+(w.phase?(o.cell?.kw?'Stack '+fixed(o.cell.kw)+' kW':'On storage'):windowAt(o.t+w.left+.001).duration+'s crossing'))
  if(o.moon){
   const [bx,bz]=cam.getPosition(),x=cam.mode==='overview'?world.camera.position.x:bx,z=cam.mode==='overview'?world.camera.position.z:bz
   const m=o.moon,env=conditions(o,x,z),site=terrainSites[m.site],pc=Math.round(env.lit*100)
   txt('ice',+o.cargo.toFixed(2)+' kg');txt('air',pc+'%');txt('water',Math.round(env.kelvin-273.15)+' °C')
   txt('episode','Free build   /   '+site.name)
   txt('goal',env.terrain)
   txt('status',Math.round(world.height(x,z))+' m rel.  ·  '+x.toFixed()+' E  /  '+(-z).toFixed()+' N')
   txt('progress',fixed(s.gen)+' kW in  ·  '+fixed(s.draw)+' kW used')
   $('level').style.width=pc+'%'
   txt('forecast',env.dark>.98?'No sunrise here · F headlights':(w.phase?'Sunrise in ':'Shadow in ')+time(w.left))
   $('waymark').hidden=true
   if(!early(o)&&!plan&&!motors.active&&!visitor.hud(o,mark,txt)&&(drive||walk)){
    const g=target()
    if((!o.growth||drive||Math.hypot(bx,bz)>65)&&Math.hypot(g.x-bx,g.z-bz)>14)mark(g.x,g.z,g.name)
   }
  }
  txt('prompt',active.title);txt('desc',active.text)
  let id=[plan?.kind,!!plan?.error,active.id,active.label,active.alt,active.altName].join('/')
  if((!s.story||outside||plan||motors.active)&&key!==id){
   key=id;$('actions').innerHTML=btn(active.id,active.label,true,!!plan?.error)+(active.alt?btn(active.alt,active.altName):'')+(plan?btn('direct','Straight')+btn('cancel','Cancel'):'')
  }
  $('navhud').hidden=!drive
  if(drive){
   txt('driveCam',cam.viewName());$('driveLight').classList.toggle('active',r.lamps)
   const f=target()
   if(wall-lastMap>.1||lastMap<0){chart($('radar'),o,r,f);lastMap=wall}
   txt('roverID',cam.roverName);txt('kph',Math.round(Math.abs(r.speed)*3.6)+' km/h  ·  '+r.km.toFixed(2)+' km')
   txt('bearing',f.name+'   '+Math.round(distance(r,f))+' m')
  }
  if(!early(o)&&walk&&crew&&motors.nearSeat(o))txt('tip','E inspect · X soil · Space jump')
  if(!early(o))motors.hud(o,wall,txt)
  if(o.camp)campHud(s,txt,mark)
  if(o.growth)campaignHud(o,txt)
  if(o.winter)nightHud(o,txt)
  $('weather').classList.toggle('winter-ready',!!o.growth||!!o.visit)
  if(o.growth||o.visit)$('nightButton').hidden=false
 }
 // Call renderers, never replay the order which originally opened a panel.
 const refreshers={ship:flightUI.deck,rates,build:builds,manage,lines,grid,log,jobs,quarry,factory,expedition:fieldBrief,
  motor:motorPool,roverdesk:()=>roverDesk(),saves:openSave,night:()=>night(),
  economy:()=>economy(tab,true),arrival:()=>resupply('refresh'),civil:()=>civil.redraw(),
  motors:()=>motors.redraw(),desk:section=>desk.redraw(section),inspect:i=>inspect(i),land:clearance}
 const siteViews={...refreshers,winter:seasonDesk,grow:growthPanel,market:freight,yard,masonry:stone,...Object.fromEntries(['lines','log','economy','arrival'].map(id=>[id,()=>localDeck(id)]))}
 const campaignViews={...refreshers,...Object.fromEntries(Object.keys(briefs).map(name=>[name,()=>brief(name)]))}
 function update(dt,now,paused){
  wall=now;models.paint(now)
  if(o?.camp){
   if(world.campEarly&&!early(o)){
    world.campEarly=false;cam.hideRover(false);document.body.classList.remove('camping')
   }
   const c=o.camp
   if(!paused&&c.signals.length&&(!c.nextSignal||o.t>=c.nextSignal)){
    const line=c.signals.shift()
    api.notify(line,6);audio.event(/breath|morning/.test(line)?'win':'latch');c.nextSignal=o.t+6
   }
  }
  if(!s)s=api.state()
  if(s.o!==o)o=s.o
  flightUI.tick(now)
  freezeMap=paused
  panels.tick(now,s,paused,o?.moon?siteViews:s.story?.chapter<7?campaignViews:refreshers)
  if(!o)return
  if(film()){
   let t=o.landing
   if(!paused)o.landing=Math.min(26,t+dt)
   if(t<14&&o.landing>=14)audio.event('touchdown')
   $('caption').hidden=false
   txt('sub',paused?'Descent paused. Press P to resume.':t<5?'“Argo 02. We have the beacon.”':t<9.4?'“Coming down over the east rim.”':t<14?'“Five metres. Steady.”':t<16.5?'“Contact. Engine off.”':t<21.4?'“Lift is clear. Opening the hatch.”':'“Hab 01, we’re home.”')
   if(o.landing>=26)finishFilm()
  }
  updateMap()
  if(o.region&&!paused){
   const p=o.region
   if(p.events!==seen&&p.notice){
    seen=p.events;audio.event(p.notice.tone)
    api.notify(p.notice.title+' • '+p.notice.body,4);write()
   }
   if(p.last&&p.last.id!==seenDrop){
    seenDrop=p.last.id;audio.event('dock')
    api.notify(p.last.kind==='tanker'?p.last.amount+(o.moon?' L at the freight berth':' L received at Hab 01'):p.last.amount+' kits delivered to '+p.districts.find(d=>d.id===p.last.site).name);write()
   }
  }
  if((o.supply?.active||o.market)&&!paused){
   const p=supplyState(o),f=marketFlight(o)
   if(fastArrival&&(!cam.tracking(trackTern)||f&&f.arrival-o.t<=22||!f&&(!p.queue.length||p.gate-o.t>175))){
    fastArrival=false;api.speed(1)
   }
   if(p.signal!==notice&&p.notice){
    notice=p.signal
    audio.event(p.notice.tone)
    api.notify(p.notice.title+' • '+p.notice.body,5);write()
   }
  }
  if(!paused&&o.depot?.road?.robot&&(!o.depot.road.pod||cam.mode==='drive')){
   const msg=runRover(o,cam,Math.min(dt,.36),record)
   goal=o.depot?.road?.leg==='out'?5:-1
   if(msg){write();api.notify(msg)}
  }
  civil.finish()
  if(lastCycle!==o.cycles){
   lastCycle=o.cycles
   if(o.cell?.badge?.cycle===o.cycles){
    api.notify(s.story?'First Lunar Colony • Name your home at the habitat':'First Lunar Colony • Open Night watch (Y) to name your base',10)
    audio.event('charter')
   }else if(o.region?.watch?.wonCycle!==o.cycles)api.notify('Sunrise '+o.cycles+' • '+(o.interrupted?'Check reserves':'Full life support'))
   write()
  }
  if(lastAlert!==o.refuge){lastAlert=o.refuge;api.notify(o.refuge?'Crew sheltering • Restore life support':'Crew returned to Hab 01',5);audio.event(o.refuge?'warn':'win')}
  if(lastTrip!==o.trips){lastTrip=o.trips;api.notify('Crawler 0'+(1+(o.received||0))+' • Freight received');audio.event('select');write()}
  if(o.crew){
   const next={made:o.line?.assembled||0,kits:o.line?.kits||0,exchanges:o.depot?.received||0,jobs:bots(o).reduce((n,b)=>n+b.done,0),crew:o.crew,flights:o.flights,built:o.built,charging:o.bots.some(b=>b.kw>0)}
   if(events.crew){
    if(events.exchanges!==next.exchanges&&o.flight){audio.event('dock');api.notify(o.moon?'Exchange · Ice delivered':'North Depot • Manifest exchanged')}
    if(events.made!==next.made||events.kits!==next.kits){audio.event('stamp');api.notify(events.made!==next.made?'Servo ready • Expand ORBIT or upgrade freight':'South works • Two build kits ready');write()}
    if(events.crew!==next.crew){audio.event('win');api.notify('Annex 02 • Second watch aboard');write()}
    if(events.jobs!==next.jobs){audio.event('linkbot');api.notify(o.records[0]?.title||'ORBIT • Transfer complete');write()}
    if(!events.charging&&next.charging)audio.event('linkbot')
    if(events.flights!==next.flights){audio.event('touchdown');api.notify('Kite • '+o.records[0].body);write()}
    if(events.built!==next.built){audio.event('latch');api.notify('Frame press • New frame ready')}
   }
   events=next
  }
  if(o.quarry){
   const q=o.quarry,id=q.job+(q.job==='dig'&&q.u>.59||q.job==='tip'&&q.u>.28?'drop':'')
   if(id!==heard){
    if(watching()&&!paused)audio.event(id.endsWith('drop')?'gravel':id?'servo':'latch')
    if(!id&&heard==='blanket')api.notify('Thermal skirt • Habitat now '+fixed(criticalKW(o))+' kW')
    if(!id&&heard==='smelt')api.notify('Two alloy ingots ready • Dispatch a worker')
    if(!id&&heard==='mill')api.notify('Footings ready • Two build kits added')
    if(!id&&heard==='back'&&roundTrips(q)===1)api.notify('Repeat unlocked • Q to automate')
    heard=id
    if(!id)write()
   }
  }
  drain(o,cam.rover,world.height)
  o.moving=cam.rover.speed
  if(!o.moon&&o.crew&&Math.floor(o.t)%360===166&&last!==Math.floor(o.t)){last=Math.floor(o.t);api.notify('Shadow in 25 seconds • Check the grid',4);audio.event('warn')}
 }
 function paint(now){
  world.scene.userData.chapter=s?.story?.chapter??Infinity
  if(!o)return
  if(!early(o))regional(o,now);if(cam.mode==='overview')for(const mark of regional.beacons())mark.visible=false
  if(!early(o))civil.paint(o,now);power(o,now);northScene(o.moon?null:o,now);tern(o,now);southScene(o.moon?null:o,now);ridgeScene(o.moon?null:o,now)
  if(plan?.k)drawRoute()
  if(o?.factory?.notice){api.notify(o.factory.notice,6);delete o.factory.notice}
  units.update(o,now);routes.update(o,now);if(!early(o))geology(s)
  if(infra.update(o.buildings,early(o)?[]:o.moon||o.crew&&count(o,'relay')?o.sites:[],now,s.shade,o))world.renderer.shadowMap.needsUpdate=true
  if(o.quarry&&!rig)rig=cutRig(world.scene,world.height)
  rig?.update(o.quarry)
  terrain(o.moon?null:o,now);if(!early(o)){drone(owns(o,'crawler')?o:null,now);drone2(owns(o,'crawler2')?vehicle(o,1):null,now)}if(!o.moon)arrival.update(o.landing,now)
  if(o.crew&&!droids)droids=droidRig(world.scene,world.height)
  droids?.(o,now);habitat(o,now);space(o)
  if(o.flight&&desk.watchingPad()&&!(world.reducedMotion??reduced.matches)){
   const t=o.flight.t,apron=padOf(o),p=flightPose(t,world.height,o.flight.trim,apron),c=world.camera
   // A pad-side lens for each burn and a broadside chase at altitude.
   const u=Math.min(t,68-t)
   if(u<4)c.position.set(apron.x+10,world.height(apron.x,apron.z)+5.6,apron.z+12)
   else if(u<23)c.position.set(p.x+16,p.y+5,p.z+13)
   else c.position.set(154,world.height(151,-145)+6.7,-128)
   c.lookAt(p.x-(u>=23?2:0),p.y+1.9,p.z)
  }
  if(film())arrival.shot(world.camera,o.landing)
  else {
   if(!early(o))motors.paint(o,now)
   if(cam.tracking(trackTern)&&!(world.reducedMotion??reduced.matches)&&!motors.active)shotSupply(world.camera,world.height,o)
  }
 }
 function keydown(k){
  if(film()){if(k==='escape'&&!s.story)finishFilm();return k!=='p'}
  if(plan){
   if(k==='escape')cancel()
   if((k==='backspace'||k==='z')&&plan?.k)action('unpin')
   if((k==='e'||k==='enter'&&document.activeElement.tagName!=='BUTTON')&&plan&&!plan.error)finishLine()
   return true
  }
  if(early(o)){
   if(['m','k'].includes(k))action('camp.cargo')
   if(['g','l','q','n'].includes(k))action('camp.radio')
   return !['p','v','h','escape'].includes(k)
  }
  if(o?.moon&&cam.mode==='drive'&&k==='enter'&&aim){action(aim);return true}
  if(k==='9'&&o?.crew){action('arrival');return true}
  if(k==='v'&&motors.active){action('motorOverview');return true}
  if(allowed(s,'motors')&&o?.crew&&!['b','m','g','l','t','n','q','z','j','u','y','k'].includes(k)&&motors.keydown(o,k))return true
  if(k==='k'&&cam.mode!=='fly'&&!document.body.classList.contains('clean')){action('inventory');return true}
  if(!o||document.body.classList.contains('clean'))return false
  if(k==='c'&&civil.lens()){key='';return true}
  if(k==='x'&&cam.mode==='suit'&&o.crew){action('civil.hand');return true}
  const a={z:o.crew?'civil':'',u:o.crew?'economy':'',y:o.crew?'night':'',j:o.crew?'motor':'',t:o.crew?'desk':'',q:o.crew?'quarry':'',f:cam.mode==='drive'?'lights':'',n:'lines',g:o.growth?'grow':'grid',b:'build',l:'log',m:'map',e:aim,r:o.crew?'drive':''}[k]
  if(a&&cam.mode!=='fly'){action(a);return true}
  return false
 }
 function step(){
  s=api.state()
  if(!s.hard&&s.won&&!s.o)warm()
  if(s.o){
   if(!o)o=s.o
   if(s.o.crew&&!s.o.motors)motorState(s.o)
   syncFeet(o,cam)
   const safeBefore=o.life?.rescue
   operate(s,world.height,motors.input())
   if(o.camp){
    if(prepareDawn(o,cam.rover,world.height))cam.restoreRover({...cam.rover})
    if(!safeBefore&&o.life.rescue>0){
     world.buildInput?.clear()
     if(motors.active)motors.releaseSeat()
     close();cam.suitAt(...exitPose(o.camp));syncFeet(o,cam)
    }
   }
   storyTick(s,cam,world)
   if(s.o.supply?.active){
    routePods(s.o,cam.rover,cam.mode==='drive')
    // Match autonomous legs to the running logistics clock. At the wheel,
    // the regular rover camera owns the drive clock and manual handoff.
    if(s.o.depot?.road?.robot&&s.o.depot.road.pod&&cam.mode!=='drive'){
     const msg=runRover(s.o,cam,1/60,record)
     goal=s.o.depot.road?.leg==='out'?5:-1
     if(msg){write();api.notify(msg)}
    }
   }
  }
 }
 function sync(now){
  if(!s?.started)return
  if(now-tickSave>10){tickSave=now;write()}
 }
 window.addEventListener('pagehide',()=>write())
 document.addEventListener('visibilitychange',()=>{if(document.hidden)write()})
 modal.addEventListener('close',()=>{
  if(modal.open)return
  scan=null;modal.className='';cam.locked=flightUI.locked||motors.active||!!plan||!!film()
  modal.removeAttribute('aria-label')
  if(ceremony){ceremony=0;leaveMenu();cam.home();return}
  if(startModal&&!s.started){launch();return}
  leaveMenu()
 })
 return {trial(data){if(world.testing)restore(data)},flightUI,pose,close,order:buildOrder,endBatch,preview:blueprint,get finishedShot(){
  return !!s?.story&&cam.mode==='orbit'&&(
   desk.watchingPad()&&!s.o?.flight||
   cam.tracking(trackTern)&&(!s.o?.supply?.flight||s.o.supply.flight.unloaded))
 },guideDock:label=>panels.guide(label),get motorSpeed(){return motors.speed},get motorActive(){return motors.active},get followingGrader(){return civil.following||motors.active},get atTitle(){return startModal},step,update,hud,paint,clear,launch,keydown,write,sync,action,film,get scanning(){return !!scan},get placing(){return !!plan},get locked(){return flightUI.locked||motors.active||!!plan||!!film()}}
}
