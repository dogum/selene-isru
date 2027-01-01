// East Ridge. One game second runs the plant for one minute.
// Local battery power is measured on the DC bus, before line losses.
// The fission package is delivered sealed. The game only dispatches its output.
import {moved} from './layout-site.js'
const kinds={hub:'tower',solar:'farm',fission:'reactor'}
export const powerSites={
 hub:{x:93,z:65,r:4.8,aim:2.35,range:11,angle:-.48,pitch:.23,name:'East substation',kits:2,frames:0,
  detail:'Two feeders and an empty 8 kWh battery. Add either generator to start.'},
 solar:{x:106,z:84,r:10.5,aim:3.75,range:23,angle:-.915,pitch:.29,name:'Ridge solar farm',kits:3,frames:1,
  detail:'16 kW in sunlight. The high ridge retains 20% in deep shadow.'},
 fission:{x:138,z:60,r:7,aim:3.65,range:17,angle:-.41,pitch:.26,name:'Surface fission',kits:5,frames:3,
  detail:'12 kW day and night. A sealed power module takes 40 s to reach full output.'}
}
const capacity=8,eff=.94,rate=9/(50*60),goal=4
// Cable losses use nominal DC voltage and loop resistance. Work in kW.
// 300 V, 10 mm² conductor equivalent, nominal loop length includes slack.
const resistance={home:.425,yard:.391}
function sendLine(supply,want,branch){
 const k=resistance[branch]*1000/300**2
 // Smaller root of k*Psend²-Psend+Preceive=0.
 const sent=Math.min(supply,2*want/(1+Math.sqrt(1-4*k*want)))
 return {sent,net:sent-k*sent*sent}
}
export const fresh=()=>({home:true,yard:false,order:'home',reserve:25,bank:0,solarKW:0,fissionKW:0,
 homeKW:0,yardKW:0,chargeKW:0,spillKW:0,lossKW:0,generated:0,delivered:0,plant:0,lost:0,spilled:0,
 watch:null,best:0,award:0})
function log(o,title,body){
 if(!o.records)return
 o.records.unshift({t:o.t,title,body})
 o.records.length=Math.min(30,o.records.length)
}
// Use small overlapping proxies so a suited player can walk up to the
// battery face, up to the solar wings or alongside the radiator frame.
export function powerObstacles(o){
 const a=o?.authority
 if(!a?.hub)return []
 const out=moved(o,'tower')?[]:[[90.9,65,2.01],[93,65,1.91],[95.1,65,2.01]]
 if(a.solar&&!moved(o,'farm'))for(const d of [-1,1]){
  for(const m of [1.866,4.52,7.174])out.push([106+d*m*Math.cos(1.235),84+d*m*Math.sin(1.235),m===4.52?1.87:1.26])
 }
 if(a.fission&&!moved(o,'reactor'))out.push([138,60,2.9],[133.6,59.6,1.85],[142.4,59.6,1.85])
 return out
}
function occupied(o,p,positions){
 if(positions?.some(q=>q&&Math.hypot(q.x-p.x,q.z-p.z)<p.r+4.5))return 'Move clear of the foundation.'
 // Honour both newly plotted routes and the route held by a moving crawler.
 for(const f of o.sites||[]){
  if(f.x<0)continue
  for(const via of [f.via,o.freight&&o.sites[o.route]===f&&o.via,o.second?.freight&&o.sites[o.second.route]===f&&o.second.via]){
   if(!via)continue
   for(const b of [{x:43,z:27},{x:f.x,z:f.z+6}]){
    const dx=via.x-b.x,dz=via.z-b.z
    const t=Math.max(0,Math.min(1,((p.x-b.x)*dx+(p.z-b.z)*dz)/(dx*dx+dz*dz||1)))
    if(Math.hypot(p.x-b.x-dx*t,p.z-b.z-dz*t)<p.r+2)return 'Reroute freight and let the crawler return.'
   }
  }
 }
 return ''
}
function blocked(o,id,pos){
 const site=powerSites[id]
 if(!o.crew||!site||o.authority?.[id])return 'Unavailable'
 if(id!=='hub'&&!o.authority?.hub)return 'Install East substation first.'
 return occupied(o,site,pos)||((o.components||0)<site.frames||o.parts<site.kits?'Short on materials.':'')
}
export function authorityAction(s,action,id,pos=[]){
 const o=s?.o
 if(!o?.crew)return false
 if(action==='view'&&Object.hasOwn(powerSites,id)){
  const p=moved(o,kinds[id])
  return p?{...powerSites[id],x:p.x,z:p.z}:{...powerSites[id]}
 }
 if(action==='build'&&Object.hasOwn(powerSites,id)&&!blocked(o,id,pos)){
  const site=powerSites[id],a=o.authority??=fresh()
  o.components=(o.components||0)-site.frames;o.parts-=site.kits
  a[id]=true
  if(id!=='hub')a[id+'On']=true
  log(o,site.name,'Commissioned at East Ridge. '+site.detail)
  return true
 }
 const a=o.authority
 if(!a?.hub)return false
 if(action==='switch'){
  if(id==='home'||id==='yard'&&o.refinery){
   a[id]=!a[id]
   if(!a[id])a[id+'KW']=0
   if(id==='yard')o.refineryKW=0
  }else if((id==='solar'||id==='fission')&&a[id])a[id+'On']=!a[id+'On']
  else return false
 }else if(action==='order'&&['home','yard','bank'].includes(id))a.order=id
 else if(action==='reserve'&&['0','25','100'].includes(id))a.reserve=+id
 else return false
 return true
}
function inhibit(o){
 const c=o.cell
 if(!o.refinery)return 'Install the skid in Spaceport.'
 if(!o.crack)return 'Start refining in Spaceport.'
 if(o.layout?.items.find(b=>b.kind==='refinery')?.off)return 'Start the refinery on the ridge feed.'
 if(o.refuge)return 'Crew sheltering.'
 if(c?.kw||c?.mode==='night'&&o.shadow||c?.mode==='backup'&&c.standby)return 'Fuel cell interlock. Switch the stack off for a split shift.'
 if(o.fuel>=18-1e-8)return 'Tanks full.'
 return o.raw>1e-8?'':'Waiting for field ice.'
}
function meter(o,a,h){
 if(!o.shadow){a.watch=null;return}
 const w=a.watch??={home:0,yard:0}
 w.home+=a.homeKW*h;w.yard+=a.yardKW*h
 a.best=Math.max(a.best,Math.min(w.home,w.yard))
 if(!a.award&&a.best>=goal){
  a.award=(o.cycles||0)+1
  log(o,'Split shift','East Ridge sent 4 kWh to each feeder in shadow '+a.award+'.')
 }
}
import {powered,roomFor} from './flow.js'
import {groups} from './layout-flow.js'
export function gridPower(s,dt,localKW=0){
 const o=s.o,a=o.authority
 if(!a?.hub||!(dt>0))return 0
 const h=dt/60
 a.solarKW=a.solarOn?16*(1-.8*(s.shade||0)):0
 // Ramp down as well as up. The output remains connected during rundown.
 const target=a.fissionOn?12:0
 a.fissionKW+=Math.max(-.3*dt,Math.min(.3*dt,target-a.fissionKW))
 let yardLoad=0
 if(o.flow){
  const g=groups(o),live=g.tower?.some(b=>powered(o,b.id))
  a.solarKW=a.fissionKW=0
  for(const k of ['farm','reactor'])for(const b of g[k]||[]){
   const sol=k==='farm',max=sol?16:12,on=live&&!b.off&&powered(o,b.id)&&(sol?a.solarOn:a.fissionOn)
   b.kw=on?sol?16*(1-.8*(s.shade||0)):Math.min(max,(b.kw||0)+.3*dt):0
   b.rate=b.kw/max;b.why=b.kw?'Running':live?'Off':'No substation';b.state=b.kw?'running':'waiting'
   a[sol?'solarKW':'fissionKW']+=b.kw
  }
  if(live&&o.crack&&!o.cell?.kw)for(const b of g.refinery||[])if(b.recipe!=='blend'&&!b.off&&powered(o,b.id))
   yardLoad+=Math.min(12,Math.min(b.storage.ice||0,roomFor(o,b.id,'propellant'))/(dt*rate))
 }
 const supply=a.solarKW+a.fissionKW
 const backupStart=o.cell?.mode==='backup'&&s.battery<=.35*s.cap
 const wantsYard=o.flow?a.yard&&!backupStart?yardLoad:0:a.yard&&!inhibit(o)&&!backupStart?
  Math.min(12,Math.min(o.raw,18-o.fuel)/(dt*rate)):0
 // Preserve the independent ridge bank until shadow. In sunlight the plant
 // follows available generation. In shadow use storage only for actual demand.
 // Dispatch against previous demand and remaining battery headroom. This
 // avoids exporting to a full base on a sunny day. Subsecond changes in
 // industrial load can still clip output after the feeder meter.
 const homeNeed=a.home?Math.min(14,Math.max(0,(s.cap-s.battery)/h+(s.draw||0)-localKW)):0
 const maxCharge=Math.min(6,Math.max(0,capacity-a.bank)/(eff*h))
 const precharge=a.order==='bank'&&!o.shadow?Math.min(maxCharge,supply):0
 const discharge=o.shadow?Math.min(6,Math.max(0,a.bank-capacity*a.reserve/100)*eff/h):0
 let remaining=supply-precharge+discharge
 let sent=0
 for(const branch of a.order==='yard'?['yard','home']:['home','yard']){
  const line=sendLine(remaining,branch==='home'?homeNeed:wantsYard,branch)
  a[branch+'KW']=line.net
  sent+=line.sent;remaining-=line.sent
 }
 const draw=Math.max(0,sent-supply)
 const charge=Math.min(maxCharge,Math.max(0,supply-sent))
 a.chargeKW=charge-draw
 a.spillKW=Math.max(0,supply-sent-charge)
 const cable=Math.max(0,sent-a.homeKW-a.yardKW)
 a.lossKW=cable+(1-eff)*charge+(1/eff-1)*draw
 a.bank=Math.min(capacity,Math.max(0,a.bank+h*(eff*charge-draw/eff)))
 a.generated+=h*supply;a.lost+=h*a.lossKW;a.spilled+=h*a.spillKW
 a.delivered+=h*a.homeKW;a.plant+=h*a.yardKW
 // The transfer switch physically isolates this load from the base bus.
 // Same split as the normal workshop. Never refine during fuel cell discharge.
 if(!o.flow&&a.yardKW>0){
  const kg=Math.min(o.raw,18-o.fuel,a.yardKW*dt*rate)
  o.raw-=kg;o.refined+=kg;o.fuel+=kg
  if(o.fuel>18-1e-8)o.fuel=18
  else if(Math.abs(o.fuel-9)<1e-8)o.fuel=9
 }
 meter(o,a,h)
 return a.homeKW
}
const n=x=>(x||0).toFixed(1)
const btn=(cmd,label,primary=false,disabled=false)=>'<button data-do="'+cmd+'"'+(primary?' class="primary"':'')+(disabled?' disabled':'')+'>'+label+'</button>'
function options(key,current,labels){
 return '<div class="pa-options">'+Object.entries(labels).map(([id,label])=>'<button data-do="power.'+key+'.'+id+'" aria-pressed="'+(id===String(current))+'">'+label+'</button>').join('')+'</div>'
}
const modes={home:'Habitat',yard:'Fuel',bank:'Store first'}
const notes={home:'Feed Hab 01 first. Any power left can refine fuel on the ridge line.',yard:'Supply the skid first. The habitat takes the remaining power.',bank:'Charge the ridge battery first in sunlight. Hab 01 takes priority in shadow.'}
function block(o,a,id,pos){
 const p=powerSites[id],built=a[id],on=a[id+'On']
 // The existing plan command opens a movable ghost. Never gate it on
 // occupancy or material checks for the old surveyed foundation.
 const disabled=built?'':o.layout?(id!=='hub'&&!a.hub?'Build a substation first.':''):blocked(o,id,pos)
 const cost=p.kits+' kits'+(p.frames?' · '+p.frames+(p.frames===1?' frame':' frames'):'')
 const control=!built?btn('power.build.'+id,o.layout?'Choose site':'Install',!disabled,!!disabled):id==='hub'?'':btn('power.switch.'+id,on?'Stop':'Start',!on)
 const summary=id==='hub'?n(a.bank)+' / 8 kWh':(on?'':id==='fission'&&a.fissionKW?'Ramping down · ':'Off · ')+n(a[id+'KW'])+' kW'
 return '<div class="pa-unit"><div><b>'+p.name+'</b><strong>'+(built?summary:cost)+'</strong></div><p>'+p.detail+'</p>'+
 '<div class="pa-row">'+control+btn('power.view.'+id,built?'View':'Survey')+
 (disabled?'<span>'+disabled+'</span>':'')+'</div></div>'
}
function network(a){
 function node(x,y,label,val,live){
  return '<g transform="translate('+x+' '+y+')" class="'+(live?'flow':'idle')+'"><rect width="110" height="47" rx="6"/><text x="55" y="18">'+label+'</text><text x="55" y="36">'+val+'</text></g>'
 }
 function cable(d,on){return '<path d="'+d+'" class="'+(on?'flow':'idle')+'"/>'}
 return '<svg class="pa-schematic" viewBox="0 0 400 114" role="img" aria-label="Ridge battery '+n(a.bank)+' kWh. Habitat '+n(a.homeKW)+' kW. Skid '+n(a.yardKW)+' kW.">'+
 cable('M112 28 H130 V56 H145',a.solarKW>0)+cable('M112 86 H130 V56 H145',a.fissionKW>0)+
 cable('M255 56 H270 V28 H288',a.homeKW>0)+cable('M255 56 H270 V86 H288',a.yardKW>0)+
 node(2,4,'Solar',n(a.solarKW)+' kW',a.solarKW)+node(2,62,'Fission',n(a.fissionKW)+' kW',a.fissionKW)+
 node(145,33,'East bank',Math.round(a.bank/capacity*100)+'%',a.bank)+
 node(288,4,'Hab 01',a.home?n(a.homeKW)+' kW':'Isolated',a.homeKW)+node(288,62,'Refinery',a.yard?n(a.yardKW)+' kW':'Base grid',a.yardKW)+'</svg>'
}
export function authorityPanel(s,pos=[]){
 const o=s.o,a=o.authority||fresh(),off=!a.hub
 const switchRow=(id,label,text,disabled)=>'<div class="pa-row pa-feeder"><div><b>'+label+'</b><p>'+text+'</p></div>'+
 btn('power.switch.'+id,id==='home'?(a.home?'Isolate':'Connect'):(a.yard?'Use base':'Use ridge'),!a[id]&&!disabled,disabled)+'</div>'
 const state=a.chargeKW>.001?'charging':a.chargeKW<-.001?'discharging':'standby'
 const guidance=off?'Install East substation and add a generator.':!a.solar&&!a.fission?'Add a generator to energize the ridge.':!a.generated?'Ready to start. Check the generator switches.':''
 const split=a.award?'Earned in shadow '+a.award:a.watch?'Hab '+n(a.watch.home)+' · skid '+n(a.watch.yard)+' kWh':'Best simultaneous service · '+n(a.best)+' kWh each'
 return '<div class="pa-board"><div class="pa-band"><b>East Ridge</b><span>'+o.parts+(o.parts===1?' kit':' kits')+' · '+(o.components||0)+(o.components===1?' frame':' frames')+'</span><span>Habitat battery '+Math.round(100*s.battery/s.cap)+'%</span></div>'+
 '<div class="pa-grid"><section>'+Object.keys(powerSites).map(id=>block(o,a,id,pos)).join('')+
 '<div class="pa-goal"><b>Split shift · '+split+'</b><p>Send 4 kWh to each feeder in one shadow. Try four crew, Store first and ridge refining. Switch the fuel cell off.</p></div></section>'+
 '<section>'+network(a)+(guidance?'<p class="pa-notice">'+guidance+'</p>':
 '<p class="pa-notice">Bank '+state+' · '+n(Math.abs(a.chargeKW))+' kW &nbsp; / &nbsp; Loss '+n(a.lossKW)+' kW</p>')+
 '<fieldset '+(off?'disabled':'')+'><legend>Feeder priority</legend>'+options('order',a.order,modes)+'<p>'+notes[a.order]+'</p>'+
 switchRow('home','Habitat tie',a.home?'Up to 14 kW to the base.':'Ridge running independently.',off)+
 switchRow('yard','Electrolysis tie',a.yard?(inhibit(o)||'Independent of base load limits.'):o.refinery?'Skid draws from the base.':'Install a skid in Spaceport.',off||!o.refinery)+
 '<div class="pa-label">Shadow reserve</div>'+options('reserve',a.reserve,{0:'Use all',25:'Keep 25%',100:'Hold all'})+
 '<p>Keep part of the ridge battery out of service. It only discharges during shadow.</p></fieldset>'+
 '<details><summary>Energy log · '+n(a.generated)+' kWh generated</summary><p>Habitat '+n(a.delivered)+' · skid '+n(a.plant)+' · stored '+n(a.bank)+' · losses '+n(a.lost)+' · curtailed '+n(a.spilled)+' kWh.</p>'+
 '<p>300 V DC feeders lose more as current rises. The ridge battery accepts or supplies 6 kW at 94% efficiency each way. The habitat meter counts imports before any clipping at the base.</p></details></section></div>'+
 '<div class="pa-nav">'+btn('grid','Grid')+btn('desk.mill','Factory')+btn('desk.port','Spaceport')+btn('night','Night watch')+btn('close','Back to site',true)+'</div></div>'
}
