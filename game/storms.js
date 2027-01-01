// Standalone game versions of the simulator's storm and landing curves.
// See STORMS.md for dose bounds, plume scale and compressed event timing.
import {allBuildings} from './layout.js'
import {pay,shortage} from './factory-cost.js'
import {converted} from './tracer.js'

const lead=300,period=28*60,initial=35*60
const atPort=(o,id)=>o.layout.items.find(b=>b.id===id&&b.kind==='port')
const array=b=>['solar','farm','fieldSolar'].includes(b.kind)
const panels=o=>allBuildings(o).filter(array).concat((o.region?.districts||[]).flatMap(d=>
 d.items.filter(b=>!b.placed&&b.state!=='planned'&&b.kind==='solar')))
const refuge=o=>o.layout.items.find(b=>b.kind==='home'&&b.soilRoof)
const fmt=x=>Math.floor(Math.max(0,Math.ceil(x))/60)+':'+String(Math.max(0,Math.ceil(x))%60).padStart(2,'0')
const pct=v=>Math.round(100*v)+'%'
const count=(n,unit)=>n+' '+unit+(n===1?'':'s')
const short=t=>Math.ceil(t)+' s'
const message=(o,title,body,alert=false)=>{
 const s=o.storm
 s.msg=title+' · '+body
 if(alert){s.alert=s.msg;s.serial++}
 if(o.records&&(!alert||!o.winter)){o.records.unshift({t:o.t,title,body});o.records.length=Math.min(o.records.length,30)}
}
export function stormDose(cm){
 const layer=1.4*Math.max(0,cm)
 const cover=[0,1,5,10,20],dose=[500,360,182,108,54]
 const i=cover.findIndex(q=>q>layer)
 return i<0?54:dose[i-1]+(dose[i]-dose[i-1])*(layer-cover[i-1])/(cover[i]-cover[i-1])
}
function thrown(distance){
 let sum=0
 for(let i=1;i<=100;i++){
  const speed=Math.sqrt(distance*1.62/Math.sin(2*i*Math.PI/18000))
  sum+=Math.exp(-.5*((speed-70)/100)**2)
 }
 return sum
}
const reference=thrown(155)
export const landingDust=metres=>thrown(Math.max(0,metres))/reference
export const transmission=dust=>Math.exp(-.396*dust)
const plume=b=>b?.sealedPad?0:b?.berm ? .1 : 1
const flightScale=.08  // small robotic Tern relative to the full reference plume
const projected=(b,x,z,factor)=>landingDust(Math.hypot(x-b.x,z-b.z))*factor
export function throwDust(o,x,z,factor=1){
 const s=o?.storm
 if(!s?.enabled||!factor||!Number.isFinite(x+z))return
 let min=1
 for(const b of panels(o)){
  b.deposition=(b.deposition||0)+projected(b,x,z,factor*s.scale)
  b.transmission=transmission(b.deposition)
  min=Math.min(b.transmission,min)
 }
 s.plumes++
 if(min<.9&&min<=s.nextDust){
  s.nextDust=Math.max(0,min-.15)
  s.pendingDust=min
 }
}
export function ternDust(o,id){
 if(!o.storm?.enabled)return
 const b=atPort(o,id)||o.camp?.courier
 if(!b)return
 const yaw=b.yaw||0
 throwDust(o,b.x-2.09*Math.sin(yaw),b.z-2.09*Math.cos(yaw),flightScale*plume(b))
}
export function stormForecast(o,t=o.t){
 const s=o.storm
 if(!s?.enabled)return {start:Infinity,end:Infinity,active:false,warning:false}
 const first=s.start+initial,duration=Math.round(120*s.scale)
 const n=Math.max(0,1+Math.floor((t-first-duration)/period))
 const start=first+n*period
 return {start,end:start+duration,active:t>=start,warning:t>=start-lead&&t<start}
}
// Include approach time. A late shipment stays in orbit with all cargo
// reserved and one bill until it can complete an uninterrupted approach.
export function clearApproach(o,arrival){
 if(!o.storm?.enabled)return arrival
 const {start,end}=stormForecast(o,arrival-22)
 return arrival>=start?end+22:arrival
}

const bills={roof:{soil:480,kits:1},pad:{plates:2},berm:{soil:240}}
const actions={roof:'Installed 15 cm of regolith',pad:'Sealed pad · no plume dust',berm:'Berm raised · 90% less dust'}
const flights=o=>[o.market?.flight,o.supply?.flight]
function postpone(o){
 // An existing booking can straddle a change in the hazard settings.
 // Recompute both approaches, preserving order and their shared airspace.
 let free=0
 for(const f of flights(o).filter(Boolean).sort((a,b)=>a.arrival-b.arrival)){
  if(!f.down){
   const when=clearApproach(o,Math.max(f.arrival,free))
   if(when>f.arrival){f.approach=false;f.arrival=when;f.deferred=true}
  }
  free=f.arrival+(f.exports?.length?62:50)
 }
}
function applyDust(o,on){
 for(const b of panels(o))if(b.deposition)b.transmission=on?transmission(b.deposition):1
}
const protection=o=>refuge(o)?'shelter':o.storm.booked?'capsule':''
const duration=40
function sweep(o,s){
 for(const b of panels(o)){b.transmission=1;b.deposition=0}
 s.sweep=0;s.nextDust=.9;s.sweeps++;delete s.pendingDust
 message(o,'Panels clean','All arrays back to full transmission.')
}
function recall(o,s){
 // The backup shelter is always available, even with an empty account.
 // A missed warning costs ready meals and time off duty, never a death.
 const lost=Math.min(2,o.life?.food||0)
 if(o.life){
  o.life.food-=lost
  o.life.rest=Math.max(0,o.life.rest-.18)
 }
 s.lost+=lost;s.recalls++;s.fallback=true
 message(o,'Emergency muster','Crew under cover · lost '+lost+' meals and 18% rest.',true)
}
export function stormStep(o,dt,{enabled,start,scale=1}){
 if(!enabled){
  if(o.storm?.enabled){
   const s=o.storm
   s.enabled=s.recall=s.active=s.warning=false;s.alert='';delete s.pendingDust
   applyDust(o,false)
  }
  return
 }
 const s=o.storm??={enabled:false,serial:0,start,scale,msg:'',alert:'',sweep:0,sweeps:0,nextDust:.9,plumes:0,
  warnings:0,count:0,dose:0,recalls:0,lost:0,booked:false,warning:false,active:false,recall:false}
 if(!s.enabled||s.scale!==scale||s.start!==start){
  s.start=start;s.scale=scale;s.enabled=true
  applyDust(o,true);postpone(o)
 }
 const f=stormForecast(o)
 if(f.warning&&!s.warning){
  s.warnings++
  message(o,'Solar storm in '+fmt(f.start-o.t),'Stock up before Tern holds. '+(protection(o)?'Shelter ready.':'Shield a habitat or reserve a pack.'),true)
 }
 if(s.pendingDust!=null&&s.warning===f.warning&&s.active===f.active){
  message(o,'Dust on solar cells',pct(s.pendingDust)+' light on the worst array. Sweep the panels or seal the landing site.',true)
  delete s.pendingDust
 }
 s.warning=f.warning
 s.recall=f.active||f.warning&&f.start-o.t<90
 if(f.active&&!s.active){
  s.count++;s.dose=0;s.fallback=false
  s.capsule=s.booked&&!refuge(o)
  if(s.capsule)s.booked=false
  message(o,'Solar storm','Tern in orbit · '+(protection(o)||s.capsule?'crew under cover.':'Reserve a pack within '+short((f.end-o.t)*.25)+' or lose two meals and rest.'),true)
 }
 if(f.active){
  const protectedNow=refuge(o)||s.fallback||s.capsule
  s.dose+=stormDose(protectedNow?15:0)*dt/(f.end-f.start)
  if(!protectedNow&&s.dose>=125)recall(o,s)
 }else if(s.active){
  s.capsule=false
  message(o,'Storm clear','Dose index '+pct(s.dose/250)+' · Tern approaches open.')
  s.alert=''
 }
 s.active=f.active
 if(s.sweep>0&&!s.recall){
  s.sweep=Math.max(0,s.sweep-dt)
  if(s.sweep<1e-6)sweep(o,s)
 }
}

export function stormOrder(o,str){
 const s=o.storm,[,op,id]=str.split('.')
 if(!s?.enabled)return 'Enable the night watch first'
 if(op==='clean'){
  if(s.recall)return 'Wait for the storm to clear'
  if(s.sweep)return 'Sweep under way'
  if(!panels(o).some(b=>b.deposition>0))return 'All panels clean'
  s.sweep=duration
  return 'Dry sweep started · '+duration+' s'
 }
 if(op==='muster'){
  if(refuge(o)||s.booked||s.active&&(s.capsule||s.fallback))return 'Already protected'
  if(!(o.emergency>=1))return 'Need a rescue pack · Call Earth'
  o.emergency--
  if(s.active)s.capsule=true
  else s.booked=true
  return 'Rescue pack committed · capsule ready for one storm'
 }
 if(!Object.hasOwn(bills,op))return 'Check the equipment'
 const b=o.layout.items.find(b=>b.id===id)
 if(!b||b.kind!==(op==='roof'?'home':'port'))return 'Choose a suitable site'
 const key={roof:'soilRoof',pad:'sealedPad',berm:'berm'}[op]
 if(b[key]||op==='berm'&&b.sealedPad)return 'Already protected'
 const receipt=pay(o,bills[op])
 if(!receipt)return shortage(o,bills[op])
 for(const [from,item,n] of receipt){
  const source=o.layout.items.find(a=>a.id===from)
  if(source)converted(o,source,{[item]:n},{})
 }
 b[key]=true
 if(op==='roof'&&s.booked){s.booked=false;o.emergency++}
 return actions[op]
}

const button=(id,label,off=false)=>'<button data-do="storm.'+id+'"'+(off?' disabled':'')+'>'+label+'</button>'
export function stormPanel(o){
 const s=o.storm
 if(!s?.enabled)return ''
 const f=stormForecast(o),covered=refuge(o),safe=covered||s.booked||s.active&&(s.capsule||s.fallback)
 const homes=o.layout.items.filter(b=>b.kind==='home')
 const ports=o.layout.items.filter(b=>b.kind==='port')
 const panelList=panels(o),dark=panelList.sort((a,b)=>(a.transmission??1)-(b.transmission??1))[0]
 const worst=dark?.transmission??1
 const roof=homes[0]
 const ticks=f.active?fmt(f.end-o.t)+' remaining':fmt(f.start-o.t)+' to impact'
 const status=covered?'Shelter '+covered.id+' · 15 cm cover':safe?'Capsule reserved · one storm':'No storm shelter'
 return '<div class="nw-card"><h3>Solar storm · '+ticks+'</h3><p>'+status+' · '+
  (f.active?'Tern holding · dose '+pct(s.dose/250):'Tern will hold for '+fmt(f.end-f.start))+'</p>'+
  '<small>1989 storm · 200% of the dose limit in the open, 22% under 15 cm of soil. '+
  (safe?'Crew return automatically.':'Without cover, emergency recall costs two meals and 18% rest.')+'</small>'+
  '<div class="nw-row">'+(covered?'':(roof?button('roof.'+roof.id,'Cover '+roof.id+' · 480 kg soil + 1 kit'):'<small>Build a habitat for permanent cover.</small>')+
    (safe?'':button('muster','Reserve capsule · 1 rescue pack ('+(o.emergency||0)+')',!o.emergency)))+'</div>'+
  (s.count&&!f.active?'<small>Last dose '+pct(s.dose/250)+' · '+count(s.count,'storm')+' · '+count(s.recalls,'emergency recall')+'</small>':'')+'</div>'+
  '<div class="nw-card"><h3>Landing dust · '+pct(worst)+' light</h3>'+
  '<p>'+(dark?'Lowest transmission at '+dark.id+' · ':'')+count(s.plumes,'plume')+' · '+count(s.sweeps,'sweep')+'</p>'+
  '<div class="nw-row">'+button('clean',s.sweep?'Sweep · '+fmt(s.sweep)+(s.recall?' on hold':''):'Sweep all · 40 s',s.sweep||s.recall||worst===1)+'</div>'+
  (ports.length?ports.map(b=>{
   const near=Math.min(...panelList.map(a=>Math.hypot(a.x-b.x,a.z-b.z)))
   const fall=transmission(landingDust(near)*flightScale*plume(b)*s.scale)
   return '<p>'+b.id+' · '+(b.sealedPad?'Sealed pad':b.berm?'Berm · 90% less dust':'Open apron')+(Number.isFinite(near)?' · '+Math.round(near)+' m to solar · '+((1-fall)*100).toFixed(1)+'% loss per landing':'')+'</p>'+
    (b.sealedPad?'':'<div class="nw-row">'+button('pad.'+b.id,'Seal pad · 2 plates')+(b.berm?'':button('berm.'+b.id,'Raise berm · 240 kg soil'))+'</div>')
  }).join(''):'<small>A courier kicks up dust. Place a landing site far from your arrays or fit a sealed pad.</small>')+'</div>'
}

export function checkStorms(o){
 const s=o.storm
 if(!s)return
 const bad=()=>{throw Error('Invalid solar watch')}
 if(!o.moon||
    !['enabled','warning','active','recall','booked'].every(k=>typeof s[k]==='boolean')||
    !['serial','sweeps','plumes','warnings','count','recalls','lost'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)||
    ![s.start,s.scale,s.dose,s.sweep,s.nextDust].every(Number.isFinite)||
    s.scale<=0||s.scale>2||s.dose<0||s.sweep<0||s.sweep>duration||s.nextDust<0||s.nextDust>1||
    typeof s.msg!=='string'||typeof s.alert!=='string')bad()
 for(const b of panels(o)){
  if(b.deposition==null&&b.transmission==null)continue
  if(!Number.isFinite(b.deposition)||b.deposition<0||!Number.isFinite(b.transmission)||
     Math.abs(b.transmission-(s.enabled?transmission(b.deposition):1))>1e-8)bad()
 }
}
