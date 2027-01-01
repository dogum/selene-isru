import {goods,kinds,importHold,modes,passage,unload,travelTime,initialWindow,planning,planWindow,inbound,carriers,support,request,assign,standDown,withdraw,promote,setFloor,sharePod,restock} from './supply.js'
import {sendPod,transferHold} from './supply-transfer.js'
import {budget,arrivals,nextDelivery,routeConflict,countDown,timeLeft,cargoPhase} from './supply-routes.js'
import {icon} from './icons.js'

const button=(key,name,primary=false,disabled=false)=>'<button data-do="'+key+'"'+(primary?' class="primary"':'')+(disabled?' disabled':'')+'>'+name+'</button>'
const b=(key,...args)=>button('arrival.'+key,...args)
const pick=(action,choices,value)=>'<div class="rs-pick">'+Object.entries(choices).map(([key,name])=>'<button data-do="arrival.'+action+'.'+key+'" aria-pressed="'+(key===String(value))+'">'+name+'</button>').join('')+'</div>'
const badge=id=>'<i class="rs-material" style="--tint:'+goods[id].color+'">'+icon(id==='spares'?'build':id==='stores'?'o2':id==='electronics'?'bolt':id==='seals'?'pipe':'ice')+'</i>'
const desc=a=>goods[a.id].n+' '+goods[a.id].unit
const ships=o=>inbound(o).length
const label=a=>'#'+String(a.uid).padStart(2,'0')
const urgency=(id,o)=>id==='shadow'?Math.max(1,(191-o.t%360+360)%360||360):Number(id)
const safe=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
function banner(o,route,via){
 const p=o.supply
 const cells=[[p.active?'Next cutoff':'First cutoff',timeLeft(route.cut),p.active?'14 s to prepare':'From first request'],
 ['North Depot',timeLeft(route.north),'84 s flight + 12 s unload'],
 [via==='hold'?'Hold at North':'Hab 01',via==='hold'?'On call':timeLeft(route.home),via==='hold'?'Dispatch on arrival':(p.queue.length?'First order · ':'Estimate · ')+modes[via]]]
 return '<div class="rs-banner"><div class="rs-world" aria-hidden="true"></div>'+
  cells.map(([name,t,txt])=>'<div class="rs-node"><small>'+name+'</small><strong>'+t+'</strong><span>'+txt+'</span></div>').join('')+'</div>'
}
function manifest(o){
 const p=o.supply,gate=p.active?p.gate:o.t+initialWindow
 const {items,slots,limit,kg,spaces,delay}=planWindow(o,p.queue,gate)
 const timing=arrivals(o)
 const status=(a)=>{
  const eta=timing.get(a.uid).home,slack=a.due-o.t-eta
  const due=Number.isFinite(eta)&&a.via!=='hold'?'<span class="'+(slack<0?'rs-late':'rs-safe')+'">Hab in '+timeLeft(eta)+' · '+timeLeft(Math.abs(slack))+(slack<0?' late':' early')+'</span>':''
  const phase=delay[a.uid]||(!a.ready?'Awaiting relay':a.ready>o.t?'Packing · '+timeLeft(a.ready-o.t):'Cleared')
  return phase+' · '+modes[a.via]+due
 }
 return '<div class="rs-kicker">Flight '+String(p.sequence).padStart(2,'0')+'<span>'+kg+' / '+limit+' kg</span></div>'+
 '<div class="rs-mass">'+items.map(a=>'<i style="width:'+goods[a.id].kg/limit*100+'%;background:'+goods[a.id].color+'"></i>').join('')+'</div>'+
 '<div class="rs-sub">'+items.length+' of '+slots+' bays booked · '+spaces+' of 6 rack spaces free</div>'+
 (p.queue.length?'<div class="rs-list">'+p.queue.map((a,i)=>'<div class="rs-slip">'+badge(a.id)+'<div><strong>'+desc(a)+'</strong><span class="'+(delay[a.uid]?'rs-tight':'')+'">'+status(a)+'</span></div>'+
 (i?b('first.'+a.uid,'First'):'')+b('cancel.'+a.uid,'Cancel')+'</div>').join('')+'</div>':'<p class="rs-hint">Choose supplies for the next flight. The first request replaces automatic depot refills with your manifests.</p>')+
 '<div class="rs-support">'+icon('ice')+'<div>'+(support(o)?'Local cooling ice available · '+support(o)+' pallet'+(support(o)===1?'':'s')+'. Three bays can fly if the cargo fits.':'Deliver ice to North before cutoff to free a third bay and 24 kg of payload.')+'</div></div>'+
 (p.active&&!p.queue.length&&!p.open.length&&!p.flight&&!Object.keys(p.rules).length?b('end','Restore routine refills'):'')
}
function routePicker(o,r,via,driving){
 const conflict=routeConflict(o,r,via,driving)
 return '<div class="rs-kicker">Pickup for new requests</div>'+pick('via',modes,via)+
 '<div class="rs-sub '+(conflict&&via!=='hold'?'rs-tight':'')+'">'+(conflict?(via==='hold'?'': 'Pickup waits · ')+conflict:
  (via==='kite'?'9 kg propellant · ':via==='rover'?'Uses the deployed rover · ':'Battery powered · ')+budget(o,via)+' s estimated round trip'+(budget(o,via)>travelTime[via]?' · based on recent trips':''))+'</div>'
}
function requestPage(s,r,ui,driving){
 const o=s.o,p=o.supply,all=planning(o)
 const options=kinds.map(id=>nextDelivery(s,ui.via,id))
 const best=Math.min(...options.map(x=>x.home))
 const late=ui.via!=='hold'&&best>urgency(ui.due,o)
 return '<div class="rs-cols"><div><div class="rs-kicker">At the colony<span>Before delivery</span></div>'+
 kinds.map((id,i)=>{
  const g=goods[id],f=options[i].forecast[id],count=all.filter(a=>a.id===id).length
  const blocked=importHold(o,id)
  const short=f.risk==='late'?f.seconds<1?'Needed now':'Short in '+timeLeft(f.seconds):f.risk==='tight'?'Low reserve':'Covered'
  return '<div class="rs-item">'+badge(id)+'<div><strong>'+g.name+'</strong><span>'+f.onHand+' on hand'+(count?' · '+count*g.n+' ordered':'')+' · <em class="rs-'+f.risk+'">'+short+'</em></span><span>'+(blocked||f.why)+'</span>'+(p.queue.length&&ui.via!=='hold'?'<span class="rs-'+(options[i].home>urgency(ui.due,o)?'tight':'safe')+'">New request · '+(Number.isFinite(options[i].home)?'Hab in ~'+timeLeft(options[i].home):'On hold')+'</span>':'')+'</div>'+
   b('add.'+id,'Request '+g.n+' · '+g.kg+' kg',f.shortfall>count*g.n,p.queue.length>=6||!!blocked)+'</div>'
 }).join('')+
 '<div class="rs-kicker rs-space">Need at Hab 01</div>'+pick('due',{300:'In 5 min',480:'In 8 min',shadow:'Next shadow'},ui.due)+
 '<div class="rs-sub '+(late?'rs-tight':'')+'">'+(!Number.isFinite(best)?(o.noLink?'Requests wait until the relay is back.':'Free a slot by delivering a pod or giving it to North.'):ui.via==='hold'?'Dispatch a vehicle before your deadline.':(late?'Soonest new order is '+timeLeft(best-urgency(ui.due,o))+' late. ':'')+'Traffic, stops and charging can add time.')+'</div>'+
 '</div><div>'+routePicker(o,r,ui.via,driving)+'<div class="rs-space"></div>'+manifest(o)+'</div></div>'
}
function shipments(s,r,ui,driving){
 const o=s.o,p=o.supply,list=inbound(o),onBoard=carriers(o)
 if(!list.length)return '<p>No flight cargo outstanding. '+(p.queue.length?'Your manifest is waiting for launch.':'Place an order to choose its route.')+'</p>'+b('page.plan','Request cargo',true)
 const a=list.find(x=>x.uid===ui.selected)||list[0],rack=p.rack.includes(a),moving=onBoard.includes(a),via=a.via||'hold'
 const hold=via==='hold'?'':via==='rover'&&driving?'Exit the rover for auto pickup':rack?transferHold(o,r,a.uid,via):routeConflict(o,r,via,driving)
 const eta=arrivals(o).get(a.uid)
 const margin=eta&&a.due-o.t-eta.home
 const timing=!eta?'':'<div class="rs-sub">'+(rack?'Ready at North':'North release in '+timeLeft(eta.north))+
   (via==='hold'?' · Pickup on call':' · Hab in ~'+timeLeft(eta.home)+
    '<span class="rs-'+(margin<0?'late':'safe')+'">'+timeLeft(Math.abs(margin))+(margin<0?' behind target':' ahead of target')+'</span>')+'</div>'
 const menu=pick('pod'+a.uid,modes,via)
 const actions=via==='hold'?'':b('send.'+a.uid,'Dispatch '+modes[via],true,!!hold)
 const c=o.depot?.road
 const follow=a===c?.pod?button('roverdesk','Rover controls',true):a===o.flight?.pod?button('see.pad','Watch Kite',true):button('motors.select.utility','UT-01 controls',true)
 return '<div class="rs-cols"><div><div class="rs-kicker">Location<span>Time to deadline · '+list.length+' outstanding</span></div>'+
 list.map(x=>'<button class="rs-slip rs-select" aria-pressed="'+(x.uid===a.uid)+'" data-do="arrival.choose.'+x.uid+'">'+badge(x.id)+'<div><strong>'+label(x)+' · '+desc(x)+'</strong><span>'+safe(cargoPhase(o,x))+'</span></div><span class="'+(o.t>x.due?'rs-late':'')+'">'+countDown(x.due-o.t)+'</span></button>').join('')+'</div>'+
 '<div><div class="rs-kicker">'+label(a)+' · '+goods[a.id].kg+' kg<span>'+modes[via]+'</span></div>'+
 '<h3>'+goods[a.id].name+'</h3>'+timing+
 (moving?'<p>'+safe(cargoPhase(o,a))+'. Supplies become usable when the carrier unloads at Hab 01.</p>'+follow:
 '<p>'+(rack?'Released at North. A reserved vehicle will collect it when the route is free.':'Set a pickup before touchdown. Tern unloads the pod at North, then the assigned vehicle leaves from home.')+'</p>'+menu+
 '<div class="rs-sub">'+(hold?'Waiting · '+hold:via==='hold'?'No automatic collection.':via==='kite'?'Kite needs 9 kg of propellant.':'Automatic pickup · no export pallet needed.')+'</div>'+
 (rack?'<div class="rs-row rs-space">'+actions+b('drive.'+a.uid,'Drive myself',false,!!transferHold(o,r,a.uid,'drive'))+
 (goods[a.id].earth?'':b('share.'+a.uid,'Give to North',false,o.depot.stock[a.id]>=3))+'</div><p>Driving requires a free rover at home. '+
 (goods[a.id].earth?'These parts unload at Hab 01. Connect a belt to the assembly cell.':'Giving a pod to North restocks the exchange rack instead of supplying Hab 01.')+'</p>':''))+
 '</div></div>'
}
function forecasts(s,r,ui,route,driving){
 const o=s.o,p=o.supply
 return '<div class="rs-cols"><div><div class="rs-kicker">Demand through pickup<span>At full power</span></div>'+
 kinds.map(id=>{
  const f=route.forecast[id],g=goods[id]
  return '<div class="rs-item">'+badge(id)+'<div><strong>'+f.onHand+' of '+f.need+' '+g.unit+'</strong><span class="rs-'+f.risk+'">'+f.why+'</span><span>'+f.fallback+'</span></div>'+
  button(id==='feed'?'quarry':id==='stores'?'grid':'factory',id==='feed'?'Quarry':id==='stores'?'Grid':'Workshop')+'</div>'
 }).join('')+
 '<p>Includes running orders, worker service, recent use and a reserve. Future deliveries and local output are excluded.</p></div>'+
 '<div>'+routePicker(o,r,ui.via,driving)+'<p>Pick a minimum stock. Earth tops up by full pods, counting orders already on the way.</p>'+
 kinds.map(id=>{
  const g=goods[id],v=p.rules[id]
  return '<div class="rs-rule"><div><strong>'+g.name+'</strong><span>'+(v?modes[v.via]+' · ':'')+(route.forecast[id].rate*60).toFixed(1)+'/min used</span></div>'+pick('floor'+id,{0:'Off',1:g.n,2:g.n*2},v?.bundles||0)+'</div>'
 }).join('')+'<div class="rs-sub">Turning off a rule keeps existing orders. Cancel them in Request cargo.</div></div></div>'
}
function legs(a){
 if(!Number.isFinite(a.gate))return ''
 const surface=a.gate+passage+unload
 const wait=(Number.isFinite(a.pickup)?a.pickup:a.t)-surface
 const haul=Number.isFinite(a.pickup)?' · Haul '+timeLeft(a.t-a.pickup):''
 return '<span>Launch wait '+timeLeft(a.gate-a.placed)+' · Flight + unload '+timeLeft(passage+unload)+
  (wait>1?' · At North '+timeLeft(wait):'')+haul+'</span>'
}
function history(o){
 const p=o.supply
 return '<div class="rs-kicker">'+p.flown+(p.flown===1?' flight':' flights')+' · '+(p.delivered-p.late)+' on time · '+p.late+' late · '+p.shared+' shared with North<span>'+p.slips+(p.slips===1?' deferral':' deferrals')+'</span></div>'+
 (p.history.length?p.history.map(a=>'<div class="rs-slip">'+badge(a.id)+'<div><strong>'+label(a)+' · '+desc(a)+'</strong><span>'+modes[a.via]+' · '+timeLeft(a.t-a.placed)+' from request</span>'+legs(a)+'</div><strong class="'+(a.t>a.due&&!a.share?'rs-late':'rs-safe')+'">'+(a.share?'North Depot':a.t>a.due?timeLeft(a.t-a.due)+' late':a.due-a.t<1?'On time':timeLeft(Math.floor(a.due-a.t+1e-6))+' early')+'</strong></div>').join(''):'<p>Each delivery records the elapsed time from the original request through unloading. A late shipment still supplies the colony.</p>')
}
export const resetBoard=()=>({page:'plan',via:'rover',due:'300',selected:0,msg:''})
export function supplyMarkup(s,r,ui,driving=false){
 const o=s.o,p=o.supply,route=nextDelivery(s,ui.via)
 const tabs={plan:'Request cargo',transit:'Shipments · '+ships(o),auto:'Standing orders',history:'Delivery log'}
 const head=p.queue[0],eta=head?arrivals(o).get(head.uid):route
 const body=ui.page==='transit'?shipments(s,r,ui,driving):ui.page==='auto'?forecasts(s,r,ui,route,driving):ui.page==='history'?history(o):requestPage(s,r,ui,driving)
 return '<nav aria-label="Resupply tabs">'+pick('page',tabs,ui.page)+'</nav>'+
 (ui.page==='plan'?banner(o,{...route,...eta},head?.via||ui.via):'')+
 '<div class="rs-content">'+body+'</div>'+
 '<footer><div class="rs-sub" role="status">'+(ui.msg||'Windows follow the shift clock. Check the cutoff before ordering.')+'</div>'+
 '<div class="rs-row">'+button('economy.north','Depot')+b('watch',p.flight||p.queue.length?'Track Tern':'View berth')+
 b('run','Done',true)+'</div></footer>'
}
export function supplyCommand(s,r,ui,cmd,arg,driving=false){
 const o=s.o,p=o.supply,uid=Number(arg),msg=t=>{ui.msg=t}
 ui.msg=''
 if(cmd==='page'){ui.page=arg;ui.selected=0}
 if(cmd==='choose'){
  if(inbound(o).some(a=>a.uid===uid))ui.selected=uid
  else msg('This pod is no longer in transit.')
 }
 if(cmd==='via'&&Object.hasOwn(modes,arg)||cmd==='due'&&['300','480','shadow'].includes(arg))ui[cmd]=arg
 if(cmd==='add'){
  const a=request(o,arg,ui.via,urgency(ui.due,o))
  msg(!a?importHold(o,arg)||'Queue full.':label(a)+' queued for '+modes[ui.via]+'.')
 }
 if(cmd==='first'&&!promote(o,uid))msg(p.queue[0]?.uid===uid?'Already first.':'Manifest closed. Check Shipments.')
 if(cmd==='cancel'){
  const rule=p.queue.find(a=>a.uid===uid)?.rule
  if(withdraw(o,uid))msg(rule?'Cancelled. Turn off the standing order to prevent a replacement.':'Request cancelled.')
  else msg('Manifest closed. Check Shipments.')
 }
 if(cmd==='end')msg(standDown(o)?'Routine depot refills restored.':'Finish pending shipments and switch off standing orders first.')
 if(cmd.startsWith('pod')&&!assign(o,+cmd.slice(3),arg))msg('This pod has already left or changed carrier.')
 if(cmd.startsWith('floor')){
  const id=cmd.slice(5)
  if(setFloor(o,id,+arg,ui.via)){
   restock(o)
   msg(+arg?'Minimum set. Orders include incoming stock.':'Standing order cleared.')
  }
 }
 if(cmd==='share')msg(sharePod(o,uid)?'Supply released to North.':'The exchange rack is full or reserved.')
 if(cmd==='send'||cmd==='drive'){
  const a=p.rack.find(x=>x.uid===uid)
  const mode=cmd==='drive'?'drive':a?.via
  const why=mode==='rover'&&driving?'Exit the rover for auto pickup':sendPod(o,r,uid,mode)
  if(!why)return mode
  msg(why)
 }
 return ''
}
