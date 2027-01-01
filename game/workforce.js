// Worker pages share the dispatch modal. A plan controls future departures
// only, so editing the queue never changes the load already in a worker's hands.
import {availableStock} from './factory-cost.js'
import {bots,orders,capacity,assign,commission,expansionHold,rackPosition,maxUnits,purgeSource,
 districts,thresholds,jobsFor,tune,service,serviceTime,serviceDistance} from './robots.js'
import {record} from './occupation.js'
const pct=v=>Math.floor(v*100)+'%'
const jobs={patrol:'Line repair',metal:'Ingots',kits:'Carry kits'}
export const jobLabel=(o,i)=>orders(o,i).find(t=>t.id===o.bots[i].job)?.label||'Standby'
const meter=(v,color)=>'<div class="meter"><div style="height:100%;background:var(--'+color+');width:'+pct(v)+'"></div></div>'
function telemetry(b){
 if(b.service)return 'Service '+pct(1-b.service/serviceTime)+(b.kw?'':' · Waiting for power')
 if(b.mode==='dock'&&b.kw&&b.dust<1){
  const seconds=Math.ceil((capacity-b.wh)*60/(900*b.kw))
  return 'Charging · '+b.kw.toFixed(1)+' kW · '+seconds+' s to full'
 }
 const wait=b.status==='Waiting for charge'&&!b.kw?' · Check grid':''
 return b.status+wait+(b.carry?' · '+b.carry:'')+(b.dust>=.8&&b.dust<1?' · '+pct(b.dust)+' dust':'')
}
const tabs={orders:'Orders',auto:'Auto shift',care:'Service'}
export function workforce({show,btn,tile,row,hint,metrics,cam,world,write,api,audio,watch}){
 let o,redraw
 const work=Array.from({length:maxUnits},(_,i)=>()=>o.bots[i])
 function roster(){
  const group=bots(o),total=key=>group.reduce((n,b)=>n+b[key],0)
  return metrics(['Dock draw',total('kw').toFixed(1)+' kW'],['Tasks done',total('done')],o.moon?['Carrying',o.bots.filter(b=>b.carry).length]:['Argo kits',o.kitsLeft])+
   group.map((b,i)=>tile(b.name+' · '+pct(b.wh/capacity),jobLabel(o,i)+' / '+telemetry(b)+
    meter(b.wh/capacity,b.service||b.dust>=1?'amber':b.kw?'ice':'mint'),
    btn('detail.'+i,b.dust>=1?'Service':b.job?'Manage':'Assign',!b.job||b.dust>=1)+btn('robot.'+i,'Follow'))).join('')+
   (!o.growth&&group.length<maxUnits?tile('Add ORBIT-0'+(group.length+1),'Use a servo kit or a frame and two kits.',btn('extendRack','Expand')):'')+
   '<p>Assign one job or set up an auto shift. Each worker returns to the rack for charging and seal care.</p>'+
   row(o.moon?'':btn('jobs','Crew sorties'),btn('grid','Grid'),btn('inventory','3D inventory'))
 }
 function direct(b){
  return orders(o,b.id).filter(t=>t.id!=='auto'&&t.id!=='recall').map(t=>
   tile(t.label,t.detail,btn('send.'+b.id+'.'+t.id,b.job===t.id?'Active':t.disabled?'Closed':'Assign',false,t.disabled))).join('')+
   '<p>A direct order replaces the auto shift. A loaded worker always delivers first.</p>'
 }
 function choices(b,setting,title,options){
  return hint(title)+'<div class="dispatchTabs" role="group" aria-label="'+title+'">'+
   Object.entries(options).map(([key,name])=>btn('orbit'+setting+'.'+b.id+'.'+key,name,String(b[setting])===key)
    .replace('<button','<button aria-pressed="'+(String(b[setting])===key)+'"')).join('')+'</div>'
 }
 function plan(b){
  const jobsInZone=jobsFor(b)
  const firsts=Object.fromEntries(Object.entries(jobs).filter(([key])=>jobsInZone.includes(key)))
  const desc=o.moon?'Deliver kits to storage and ingots to the press.':b.district==='all'?'Both sides of the base.':b.district==='west'?'West-side lines and mill pickups.':'East-side lines and Argo pickups.'
  return choices(b,'district','Work area',o.moon?{all:'All areas',west:'Press',east:'Warehouse'}:districts)+choices(b,'first','First priority',firsts)+
   tile('Departure order',jobsInZone.map((id,i)=>(i+1)+'. '+jobs[id]).join(' · '))+
   '<p>'+desc+' Before each departure the worker takes the first available task. Other workers can claim the next load. Crew sorties stay manual.</p>'+
   (b.job==='auto'?'<p class="good">Active · Changes apply at the next departure.</p>':row(btn('send.'+b.id+'.auto','Start auto shift',true)))
 }
 function care(b){
  const purge=purgeSource(o),kits=o.parts+(o.moon?availableStock(o,'kits'):0)
  const hold=b.service?'In service':b.mode!=='dock'?'Away':!b.dust?'Clean':!purge&&kits<1?'Need kit':''
  return choices(b,'threshold','Minimum departure charge',Object.fromEntries(thresholds.map(v=>[v,v+'%'])))+
   '<p>Charge at up to 1.6 kW. Always allow enough for the trip home and a 100 Wh reserve.</p>'+
   tile('Dust load · '+pct(b.dust),b.service?'Service '+pct(1-b.service/serviceTime)+(b.kw?'':' · Waiting for power'):
    'Change seals every '+serviceDistance+' m. Loaded travel wears them 25% faster.'+meter(b.dust,b.dust>=.8?'amber':'ice'),
    btn('seals.'+b.id,hold||(purge?'Purge · 50 g O₂':'Use 1 kit'),!hold&&b.dust>=.8,!!hold))+
   tile('Automatic service',purge?'At 100% dust, Okafor flushes the joints with 50 g of spare cabin oxygen. Falls back to a kit.':'At 100% dust, spend one kit at the dock. Keep two expedition kits in reserve. '+kits+' available.',
    btn('careMode.'+b.id,b.autoService?'On':'Off',b.autoService))+
   '<p>Service takes '+serviceTime+' s at 1.2 kW. The worker finishes its route before stopping. Recharging resumes after service.</p>'+
   metrics(['Travel',Math.round(b.metres)+' m'],['Grid input',((b.gridWh+b.serviceWh)/1000).toFixed(2)+' kWh'],['Services',b.services])
 }
 function detail(i,page){
  const b=o.bots[i]
  page=page||(b.dust>=1||b.service?'care':b.job==='auto'?'auto':'orders')
  redraw=()=>detail(i,page)
  show('Dispatch   /   '+pct(b.wh/capacity)+' battery',b.name,
   '<p>'+jobLabel(o,i)+' · '+telemetry(b)+' · '+b.done+' complete</p>'+
   '<div class="dispatchTabs">'+Object.entries(tabs).map(([id,name])=>btn('detail.'+i+'.'+id,name,id===page)).join('')+'</div>'+
   ({orders:direct,auto:plan,care})[page](b)+
   row(btn('desk','Workers'),b.job?btn('send.'+i+'.recall','Recall'):'',btn('robot.'+i,'Follow')),'desk.worker')
 }
 function blocked(){
  const [x,z]=rackPosition(o,1)
  if(o.bots.length<3){
   if(Math.hypot(cam.rover.x-x,cam.rover.z-z)<5.1)return 'Move the rover clear of the east rack'
   if(cam.mode==='suit'||cam.mode==='overview'){
    const [u,v]=cam.getPosition()
    if(Math.hypot(u-x,v-z)<2)return 'Step clear of the east rack'
   }
  }
  return expansionHold(o)
 }
 function expand(){
  redraw=expand
  const reason=blocked(),drives=o.line?.drives||0
  show('Workforce   /   '+o.bots.length+' of '+maxUnits,'Assemble ORBIT-0'+(o.bots.length+1),
   metrics(['Servos',drives],['Frames',o.components],['Kits',o.parts])+
   '<p>The east rack supports ORBIT-03 and 04. Each starts with an empty 2.2 kWh pack. A full charge takes 92 s at 1.6 kW.</p>'+
   (reason?'<p class="warn">'+reason+'.</p>':'')+
   tile('Factory assembly','Fit one servo kit.',btn('makeOrbit.drive','Use servo',!reason&&!!drives,!!reason||!drives))+
   tile('Workshop assembly','Fit one frame and two kits.',btn('makeOrbit.frame','Use frame',!reason&&!drives&&o.components>0&&o.parts>=2,!!reason||o.components<1||o.parts<2))+
   row(btn('desk','Workers'),btn('economy.shop','Assembly'),btn('desk.mill','Factory')),'desk.worker')
 }
 function settings(i,page,focus){
  write()
  const modal=globalThis.document?.getElementById('modal'),scroll=modal?.scrollTop
  detail(i,page)
  if(!modal)return
  modal.scrollTop=scroll
  modal.querySelector('[data-do="'+focus+'"]')?.focus({preventScroll:true})
 }
 function action(current,name,arg,value){
  o=current
  const i=Number(arg),b=o.bots[i]
  switch(name){
   case 'extendRack':expand();break
   case 'makeOrbit':
    if(!blocked()&&commission(o,arg)){
     const unit=o.bots.at(-1)
     record(o,unit.name+' · Assembled','East rack online. Charge the new pack before its first shift.')
     world.renderer.shadowMap.needsUpdate=true;audio.event('build');write();detail(unit.id,'auto')
    }else expand()
    break
   case 'detail':if(b)detail(i,value);break
   case 'send':
    if(assign(o,i,value)){
     watch(work[i],4.7);audio.event('linkbot');api.notify(b.name+' · '+jobLabel(o,i));write()
    }break
   case 'robot':if(b)watch(work[i],4.7);break
   case 'orbitdistrict':case 'orbitfirst':case 'orbitthreshold':{
    const setting=name.slice(5)
    if(tune(o,i,setting,setting==='threshold'?Number(value):value)){
     settings(i,setting==='threshold'?'care':'auto',[name,arg,value].join('.'))
    }
    break
   }
   case 'careMode':
    if(b&&tune(o,i,'autoService',!b.autoService))settings(i,'care',name+'.'+arg)
    break
   case 'seals':
    if(service(o,i)){write();watch(work[i],4.7);audio.event('servo')}
    break
   default:return false
  }
  return true
 }
 function prompt(current,task){
  o=current
  for(const b of bots(o)){
   if(!cam.tracking(work[b.id]))continue
   const due=b.dust>=1||b.service
   return task(b.name+'   /   '+pct(b.wh/capacity)+' battery',jobLabel(o,b.id)+' · '+telemetry(b)+' · '+b.done+' complete',
    'detail.'+b.id,due?'Service':'Give order','desk','Dispatch')
  }
 }
 return {roster,action,prompt,redraw:()=>redraw?.()}
}
