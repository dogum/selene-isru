import {flightThreshold} from './night.js'
import {bots,orders,capacity,assign} from './robots.js'
import {fleet,vehicle,transit,limit,direct,program} from './fleet.js'
import {running} from './circuits.js'
import {record} from './occupation.js'
import {manifests,available,stocks,buildUnit,approve,clearance,launch,port,yard} from './industry.js'
import {enterAnnex,exitAnnex,annexSite} from './annex.js'
const pct=v=>Math.floor(v*100)+'%',fixed=v=>v.toFixed(1)
const sections={crew:'Workers',fleet:'Freight',settle:'Settlement',mill:'Factory',port:'Spaceport'}
const label=(o,i)=>orders(o,i).find(t=>t.id===o.bots[i].job)?.label||'Standby'
const state=v=>v.hold?'Operator hold':v.wait||(v.leg==='back'?'Returning · '+fixed(v.pending)+' kg':'Outbound')
export function commandDesk({show,btn,tile,row,hint,metrics,chart,close,cam,world,write,api,audio}){
 let s,o
 const work=[0,1].map(i=>()=>o.bots[i]),haul=[0,1].map(i=>()=>transit(vehicle(o,i)))
 const pad=()=>port,plant=()=>yard,room=()=>{
  const a=annexSite(o);return {...a,aim:a.y-world.height(a.x,a.z)+1.67}
 }
 const onboard=()=>o.bots.reduce((n,b)=>n+b.kw,0)
 function workers(){
  return metrics(['Dock draw',fixed(onboard())+' kW'],['Tasks done',o.bots.reduce((n,b)=>n+b.done,0)],['Argo kits',o.kitsLeft])+
   o.bots.map((b,i)=>tile(b.name+' · '+pct(b.wh/capacity),label(o,i)+' / '+b.status+(b.carry?' · '+b.carry:'')+
    '<div class="meter"><div style="height:100%;background:var(--mint);width:'+pct(b.wh/capacity)+'"></div></div>',btn('detail.'+i,'Assign',!b.job)+btn('robot.'+i,'Follow'))).join('')+
   '<p>Set one job per unit. Workers return for a charge between runs. Reassigning a loaded worker lets it finish the delivery first.</p>'+
   row(btn('jobs','Crew sorties'),btn('grid','Grid'),btn('inventory','3D inventory'))
 }
 function detail(i){
  const b=o.bots[i]
  show('Dispatch   /   '+pct(b.wh/capacity)+' battery',b.name,
   '<p>'+label(o,i)+' · '+b.status+' · '+b.done+' complete</p>'+
   orders(o,i).map(t=>tile(t.label,t.detail,btn('send.'+i+'.'+t.id,t.disabled?'—':t.id==='recall'?'Recall':'Assign',false,t.disabled))).join('')+
   row(btn('desk','Workers'),btn('robot.'+i,'Follow',true)))
 }
 function freight(){
  let controls=''
  const eligible=o.manual||o.free,ready=eligible&&running(o,'relay')
  for(const [n,v] of fleet(o).entries()){
   let f=o.sites[v.route]
   controls+=hint('Crawler 0'+(n+1)+'  /  '+(v.loads??o.trips)+' loads')+
    tile(f?f.name+' · '+fixed(f.stock)+' kg at bore':'Parked on apron',f?state(v)+(v.next!=null?' · Next '+o.sites[v.next].name:''):'Assign a commissioned bore.',f?btn('track.'+n,'Follow'):'')+
    row(...o.sites.map((e,i)=>e.well?btn('to.'+n+'.'+i,e.name,v.route===i,!ready):''))
   if(f)controls+=row(btn('rule.'+n+'.hold',v.hold?'Release':'Hold',v.hold),btn('rule.'+n+'.full',v.full?'Full 2.7 kg':'Min 1.2 kg'),btn('rule.'+n+'.day',v.day?'Day only':'All hours'),btn('via.'+v.route,'Edit route'))
  }
  return metrics(['Store / '+limit,fixed(o.raw)+' kg'],['Delivered',fixed(o.delivered)+' kg'],['Hauls',o.trips])+
   (!ready?'<p class="warn">'+(eligible?'Connect the survey relay.':'Teach the fleet by bringing one load home in the rover.')+'</p>':'')+controls+
   '<p>Use different sides of the ridge for simultaneous runs. Each crawler reserves room before it leaves. Route changes take effect at the apron.</p>'+row(btn('map','Map'),btn('desk.mill','Factory'))
 }
 function plan(i){
  const f=o.sites[i],text=f.via?'Waypoint '+f.via.x+' E / '+(-f.via.z)+' N':'Direct from freight lane'
  show('Dispatch   /   Route training',f.name,'<canvas id="surveyMap" width="850" height="522"></canvas><p id="routeNote">'+text+'. Tap beyond the apron on the '+(f.x<0?'west':'east')+' side to route both crawlers via one waypoint.</p>'+row(btn('straight.'+i,'Clear waypoint'),btn('desk.fleet','Done',true)))
  const map=document.getElementById('surveyMap')
  function draw(){
   chart(map,o,cam.rover,null,true)
   const g=map.getContext('2d'),scale=522/302
   g.strokeStyle='#ffbf4c';g.lineWidth=4;g.setLineDash([9,5]);g.beginPath()
   for(const p of [{x:3,z:22},{x:f.x<0?-35:43,z:27},...(f.via?[f.via]:[]),{x:f.x,z:f.z+6}])g.lineTo(425+p.x*scale,261+(p.z-10)*scale)
   g.stroke();g.setLineDash([])
  }
  draw()
  map.onclick=e=>{
   const b=map.getBoundingClientRect()
   const x=Math.round(((e.clientX-b.left)/b.width-.5)*850*302/522),z=Math.round(((e.clientY-b.top)/b.height-.5)*302+10)
   if(program(o,i,x,z)){audio.event('pin');write();plan(i)}
   else document.getElementById('routeNote').textContent='Route blocked. Use clear ground outside 46 m on the field side, away from equipment and the bore.'
  }
 }
 function settlement(){
  const hold=clearance(s)
  return metrics(['Crew',o.crew+' / '+(o.annex?4:2)],['Water',fixed(o.water)+' L'],['Kits',o.parts])+
   (!o.annex?tile('Annex 02 · 3 kits','Two berths, lab and galley. Choose a foundation on the north rim. Adds 2 kW to the critical bus.')+row(btn('unit.annex.west','West rim',false,o.parts<3),btn('unit.annex.east','East rim',false,o.parts<3)):
   tile('Annex 02 · '+(o.west?'West':'East')+' rim','Two additional beds · 2 kW continuous',btn('room',cam.inAnnex?'Exit':'Enter',true)+btn('see.room','View'))) +
   tile('Second watch',o.crew===4?'Imani and Costa are home. Keep the larger crew supplied.':o.rotation?'Surface transfer in '+Math.ceil(o.rotation)+' s':(hold?hold+'. ':'')+'Arrival doubles air and water consumption. Clearance is rechecked after the 32 s transfer.',o.crew===2?btn('approve','Admit two',!hold,!!hold):'')+
   '<p>Keep 7 kWh, 2.5 L of water, 780 g of oxygen and 90% integrity. Bring the relay and water station online in daylight. Add western solar and storage before running both production lines.</p>'+row(btn('build','Build'),btn('grid','Grid'),btn('night','Night watch'))
 }
 function mill(){
  return metrics(['Mill',o.ingots+' ingots'],['Workshop',o.metal+' ingots'],['Frames',o.components+' / 6'])+
  tile('Alloy separator · West cut','Select Alloy and run a quarry cycle. Each 160 kg batch yields two 20 kg ingots and 120 kg of tailings.',btn('quarry','Quarry'))+
  tile('Ingot transfer','Order a worker to haul ingots, or collect one at the mill in the rover.',btn('desk.crew','Workers'))+
  tile('Frame press · 8 kW',o.machine?(o.casting?pct(1-o.casting)+' · '+fixed(o.fabricatorKW)+' kW':o.components>=6?'Frame rack full':o.metal?'Queued':'Waiting for ingots'):'One 20 kg ingot per frame. Repeats in 30 s cycles.',btn('toggle.machine',o.machine?'Stop':'Start',!o.machine))+
  tile('Cold press · '+fixed(o.raw)+' kg ice',available(o)+' ready · '+pct(o.crate/1.2)+' packed. '+(o.single?'Holds after one pallet for refueling.':'Shares ice with the refinery.'),btn('toggle.order',o.order?'Stop':'Start'))+
  row(btn('toggle.single',o.single?'Limit to one ✓':'Limit to one pallet',o.single))+
  row(btn('factory','Workshop'),btn('desk.port','Spaceport'),btn('grid','Grid'))
 }
 function space(){
  const cost='1 frame and 2 kits',blocked=o.components<1||o.parts<2
  const cargo=o.flight,hold=cargo?'Kite away':!o.pad?'Build a pad':!o.refinery?'Install the skid':o.noLink?'Check relay':o.fuel<flightThreshold(o)?(o.cell?.priority==='hab'?'Refuel to 13.5 kg · 4.5 kg reserved':'Refuel'):!available(o)?'Pack one pallet':''
  return metrics(['Field ice',fixed(o.raw)+' kg'],['Propellant',fixed(o.fuel)+' kg'],['Pallets',available(o)])+
   (!o.pad||!o.refinery?hint(o.components+' frames · '+o.parts+' kits available'):'')+
   (o.refinery?tile('Electrolysis · '+fixed(o.refineryKW)+' kW',fixed(o.fuel/9)+' kg H₂ / '+fixed(o.fuel*8/9)+' kg O₂ · '+(o.fuel>=18?'Full':!o.crack?'Idle':!o.raw?'Waiting for ice':o.cell?.kw?'Stack active':o.refineryKW?'Splitting ice':'Grid hold'),btn('toggle.crack',o.crack?'Stop':'Refine',!o.crack)+btn('see.plant','View')):
    tile('Propellant skid · 12 kW',cost+'. Split 9 kg of ice in 250 s at full power.',btn('unit.refinery','Install',!blocked,blocked)))+
   (!o.pad?tile('Kite landing pad',cost+'. Reusable cargo hopper and surface beacon.',btn('unit.pad','Build',!blocked,blocked)):
    tile('Kite · '+o.flights+(o.flights===1?' flight':' flights'),cargo?manifests[cargo.id][0]+' inbound in '+Math.ceil(68-cargo.t)+' s':'Short hop to North Depot · 520 m each way.',btn('see.pad',cargo?'Watch':'View')))+
   hint((hold?hold+' · ':'')+'Manifest / 1 pallet + 9 kg propellant')+
   (o.repeatFlight?tile('Auto dispatch · '+manifests[o.repeatFlight][0],'Next flight leaves when cargo, fuel and relay are ready.',btn('repeatFlight.off','Cancel')):'')+
   Object.entries(manifests).map(([id,[label,reward]])=>tile(label,reward,(o.refinery&&o.pad?btn('repeatFlight.'+id,'Repeat',o.repeatFlight===id):'')+btn('flight.'+id,'Launch',!hold,!!hold))).join('')+
   row(btn('night','Night watch'),btn('desk.mill','Factory'),btn('desk.fleet','Freight'))+
   '<p>Repeat launches automatically whenever the cargo, fuel and relay are ready. Cancel leaves a flight already in progress alone.</p>'
 }
 function desk(section='crew'){
  const body={crew:workers,fleet:freight,settle:settlement,mill,port:space}[section]()
  show('Surface operations   /   '+o.crew+' aboard','Dispatch',
    '<div class="dispatchTabs">'+Object.entries(sections).map(([id,t])=>btn('desk.'+id,t,id===section)).join('')+'</div>'+body)
 }
 function watch(fn,range=7){
  close()
  if(fn===pad||fn===plant||fn===room)cam.track(fn,.56,fn===room?17:15,.3)
  else cam.track(fn,.68,range,.29)
  api.play()
 }
 function action(current,name,arg,portID){
  if(!current.o?.crew)return false
  s=current;o=stocks(s.o);bots(o)
  const i=Number(arg)
  switch(name){
   case 'desk':desk(arg);break
   case 'detail':detail(i);break
   case 'send':
    if(assign(o,i,portID)){
     watch(work[i],4.7);audio.event('linkbot');api.notify(o.bots[i].name+' · '+label(o,i));write()
    }break
   case 'robot':watch(work[i],4.7);break
   case 'base':close();cam.home();break
   case 'track':watch(haul[i],9.5);break
   case 'rule':{
    const v=fleet(o)[i]
    v[portID]=!v[portID];if(v.wait==='Operator hold')v.wait='';write();desk('fleet');break
   }
   case 'to':if(direct(o,i,+portID)){write();audio.event('pin');desk('fleet')}break
   case 'via':plan(i);break
   case 'straight':delete o.sites[i].via;write();plan(i);break
   case 'unit':{
    const dest=arg==='pad'?port:arg==='refinery'?yard:annexSite({west:portID==='west'})
    if(Math.hypot(cam.rover.x-dest.x,cam.rover.z-dest.z)<10){close();api.notify('Move the rover off the foundation');break}
    if(buildUnit(o,arg,portID==='west')){
     record(o,{annex:'Annex 02',pad:'Kite pad',refinery:'Electrolysis skid'}[arg],'Construction complete.')
     audio.event('build');world.renderer.shadowMap.needsUpdate=true
     watch(arg==='annex'?room:arg==='pad'?pad:plant,arg==='annex'?14:12);write()
    }break
   }
   case 'room':close();if(cam.inAnnex)exitAnnex(cam,o);else enterAnnex(cam,o);audio.event('vent');write();break
   case 'approve':if(approve(s)){watch(room,13);write();api.notify('Second watch • Surface transfer cleared')}break
   case 'see':watch({room,plant,pad}[arg],arg==='room'?14:12);break
   case 'toggle':o[arg]=!o[arg];write();desk(arg==='crack'?'port':'mill');break
   case 'repeatFlight':
    if(portID===undefined&&(arg==='off'||Object.hasOwn(manifests,arg))){o.repeatFlight=arg==='off'?'':arg;write();desk('port')}break
   case 'flight':if(launch(o,arg)){api.speed(1);watch(pad,13);audio.event('lift');write()}break
   case 'ingot':if(o.ingots&&Math.hypot(cam.rover.x+55,cam.rover.z+3)<12&&!o.hauling&&!o.cargo){
    o.ingots--;o.hauling=true;write();api.notify('Ingot loaded • Return to the workshop')
   }break
   case 'deliverMetal':if(o.hauling&&Math.hypot(cam.rover.x+9,cam.rover.z-18)<17){o.hauling=false;o.metal++;write();audio.event('latch')}break
   default:return false
  }
  return true
 }
 function prompt(current,task){
  o=current.o
  if(!o.crew)return
  if(cam.inAnnex)return task('Annex 02   /   Cabins',o.crew===4?'Both berths occupied · Second watch on duty.':'Galley, workstations and two crew berths.','room','Leave annex','desk.settle','Settlement')
  if(cam.tracking(room))return task('Settlement   /   '+o.crew+' aboard',o.rotation?'Transfer in '+Math.ceil(o.rotation)+' s':'Annex 02 · 2 kW on the habitat bus','room','Enter annex','desk.settle','Settlement')
  if(cam.tracking(pad)||cam.tracking(plant))return task(o.flight?'Kite   /   '+(o.flight.t<28?'Outbound':o.flight.t<40?'Cargo transfer':'Inbound')+'  ·  '+Math.ceil(68-o.flight.t)+' s':'Spaceport   /   '+o.flights+(o.flights===1?' flight':' flights'),fixed(o.raw)+' kg ice · '+fixed(o.fuel)+' kg propellant · '+available(o)+' pallets','desk.port','Spaceport','base','Home')
  for(const i of [0,1]){
   if(cam.tracking(work[i])){
    const b=o.bots[i]
    return task(b.name+'   /   '+pct(b.wh/capacity)+' battery',label(o,i)+' · '+b.status+(b.carry?' · '+b.carry:'')+' · '+b.done+' complete','detail.'+i,'Give order','desk','Dispatch')
   }
   if(cam.tracking(haul[i])){
    const v=vehicle(o,i)
    return task('Crawler 0'+(i+1)+'   /   '+o.sites[v.route].name,state(v)+' · '+fixed(o.raw)+' kg stored','desk.fleet','Freight','base','Home')
   }
  }
  if(o.hauling&&!cam.rover.autopilot){
   const near=Math.hypot(cam.rover.x+9,cam.rover.z-18)<17
   return task('20 kg ingot','Deliver to the workshop at Hab 01.',near?'deliverMetal':'go.-1',near?'Unload ingot':'Drive home','desk.mill','Factory')
  }
  if(o.ingots&&!o.cargo&&Math.hypot(cam.rover.x+55,cam.rover.z+3)<12)return task('Mill   /   '+o.ingots+' ingots','Collect one 20 kg ingot for the frame press.','ingot','Load ingot','desk','Delegate')
 }
 return {action,prompt,watchingPad:()=>cam.tracking(pad)}
}
