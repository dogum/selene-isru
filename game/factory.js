import {outletCards,outletOrder,checkOutlets} from './overflow.js'
import {converted} from './tracer.js'
import {siteRecipe,meanIlmenite} from './ore.js'
import {recipes,studies,product,eligible,itemName,billText,qty,names,deliveries} from './recipes.js'
import {roomFor,powered,nodes,attached,ports} from './flow.js'

const plus=(dest,bill)=>{for(const [k,q] of Object.entries(bill))dest[k]=(dest[k]||0)+q}
export function meter(o,input,output){
 if(!o.factory)return
 plus(o.factory.made,output)
 plus(o.factory.used,input)
}
export function tickMeter(o,dt){
 const f=o.factory
 if(!f)return
 f.time+=dt
 const l=f.samples
 if(!l.length||f.time-l.at(-1).t>=1){
  l.push({t:f.time,m:{...f.made},u:{...f.used}})
  while(l.length>1&&f.time-l[1].t>=60)l.shift()
 }
}
function shortage(a,bill){
 return Object.keys(bill).find(k=>(a[k]||0)+1e-9<bill[k])
}
function spend(a,bill){
 for(const [k,q] of Object.entries(bill))a[k]=Math.max(0,a[k]-q)
}
function process(b,o){
 let id=product(b)
 if(id==='autoDrive')id=b.storage.blanks>=2?'drive':'split'
 if(id==='autoKits')id=b.storage.blanks>=1?'kits':'split'
 return siteRecipe(o,recipes[id],b.soilGrade)
}
export function queueRecipe(o,b,run,block){
 const r=process(b,o),a=b.storage
 if(!r)return
 const short=shortage(a,r.inputs),full=Object.entries(r.outputs).find(([k,q])=>roomFor(o,b.id,k)+1e-9<q)
 // Time the same obstructed outlet, in colony seconds. A trickle draining
 // the buffer is progress even if a whole batch still won't fit.
 if(o.moon&&(full||b.obstruction)){
  if(!full||block||b.off){
   if(b.obstruction)delete b.obstruction
  }else if(b.limiting!==full[0]||b.obstruction?.level!==a[full[0]])
   b.obstruction={since:o.factory.time,level:a[full[0]]}
 }
 b.limiting=full?.[0]||short||''
 run(b,r.kw,r.time,block||full&&'Full'||short&&'Needs '+short,()=>{
  if(shortage(a,r.inputs))return false
  const f=o.factory
  for(const k of ['electronics','seals','rocket'])if(r!==recipes.strip&&r.outputs[k]&&!f.made[k]){
   const title=k==='rocket'?'Flight article ready':'Made here · '+itemName(k)
   const body=k==='rocket'?'Belt it to a pad for a ground test.':f.imported[k]?'That part came down on Tern last time. We’re making our own now.':'One less item on the Earth manifest.'
   f.notice=title+' · '+body;o.records?.unshift({t:o.t,title,body})
  }
  if(o.moon)converted(o,b,r.inputs,r.outputs)
  spend(a,r.inputs);plus(a,r.outputs);meter(o,r.inputs,r.outputs)
  if(r.outputs.frames)o.built++
  if(r.outputs.propellant)o.refined+=r.outputs.propellant
  if(o.line){
   const l=o.line
   l.cut+=r.outputs.blanks?1:0;l.assembled+=r.outputs.drives||0;l.kits+=r.outputs.kits||0
  }
 })
}
const canStudy=(o,t)=>Object.hasOwn(studies,t)&&!o.factory.research[t]&&studies[t].requires?.every(k=>o.factory.research[k])!==false
export function study(o,b){
 const f=o.factory,t=b.study,r=studies[t]
 b.rate=b.kw=0;b.state='idle';b.why='Choose a project'
 // Keep a repeatable one-kilogram destructive test available after research.
 // Use the actual blended grade received with the parcels, not the lab site.
 if(o.moon&&b.assaying){
  if(b.off){b.why='Off';return ''}
  if((b.nextTest||0)>f.time){b.why='Sampling every two minutes';return ''}
  if(!(b.storage.soil>=1)){b.state='waiting';b.why='Needs a kilogram of soil';return ''}
  if(!powered(o,b.id)){b.state='waiting';b.why='No power';return ''}
  b.storage.soil--;meter(o,{soil:1},{})
  b.result=b.soilGrade??meanIlmenite(o.moon.site)
  b.assays=(b.assays||0)+1;b.nextTest=f.time+120
  return 'Sample '+b.assays+' · '+b.result.toFixed(2)+'% ilmenite'
 }
 if(!r)return ''
 if(!canStudy(o,t)){delete b.study;return ''}
 const missing=shortage(b.storage,r.need)
 if(missing){b.state='waiting';b.why='Needs '+missing;return ''}
 if(!powered(o,b.id)){b.state='waiting';b.why='No power';return ''}
 spend(b.storage,r.need);meter(o,r.need,{})
 f.research[t]=true
 f.notice=r.name+' ready · '+r.why
 o.records?.unshift({t:o.t,title:r.name,body:r.why})
 delete b.study;b.why=r.name+' ready';b.lastStudy=t
 return r.name+' unlocked · '+r.why
}
export function factoryAction(s,str){
 const [cmd,id,t]=str.split('.'),o=s.o,f=o.factory,b=o.layout.items.find(v=>v.id===id)
 if(cmd==='partsOnly'){f.strict=!f.strict;return f.strict?'Use local parts only':'Use kits if short of parts'}
 if(!b||b.starter)return 'Check the machine'
 if(cmd==='outlet')return outletOrder(o,b,t)
 const r=recipes[t]
 if(cmd==='recipe'&&Object.hasOwn(recipes,t)&&r.kind===b.kind&&eligible(o,r)){
  if(b.recipe!==t){b.progress=0;b.stalls={};b.samples=0;delete b.obstruction}
  b.recipe=t;b.off=false
  if(b.kind==='refinery')o.crack=true
  return r.title+' · '+billText(r.inputs)
 }
 if(cmd==='study'&&b.kind==='lab'&&o.moon&&t==='assay'){
  b.assaying=!b.assaying
  if(!b.assaying)return 'Sampling stopped'
  delete b.study
  return study(o,b)||b.why
 }
 if(cmd==='study'&&b.kind==='lab'&&canStudy(o,t)){
  delete b.assaying
  b.study=t
  return study(o,b)||studies[t].name+' · deliver '+billText(studies[t].need)
 }
 if(cmd==='qualify'&&Object.hasOwn(deliveries,t)&&(t==='expedition'?['bench','assembly'].includes(b.kind):b.kind==='pad')&&powered(o,id)){
  const bill=deliveries[t]
  if(t==='expedition'&&f.installed.expedition)return 'Crawler 02 already upgraded'
  if(shortage(b.storage,bill))return 'Deliver '+billText(bill)+' here'
  if(b.ship?.progress||b.ship?.building||b.proof>0||b.kind==='pad'&&o.flight?.origin?.id===id)return 'Pad occupied'
  if(t==='flightTest')b.proof=5
  spend(b.storage,bill);meter(o,bill,{})
  if(t==='flightTest')return 'Ignition · five-second ground test'
  f.installed[t]=(f.installed[t]||0)+1
  return t==='expedition'?'Crawler 02 refitted · 3.36 m/s':'Ground test passed · '+billText(bill)
 }
 return 'Check project requirements'
}
const action=(label,cmd)=>({label,cmd})
export function factoryCards(s,list){
 const o=s.o,by=new Map(list.map(p=>[p.instance,p])),f=o.factory
 if(!f)return
 for(const b of o.layout.items){
  const p=by.get(b.id)
  if(!p||b.starter)continue
  const a=[],add=(label,cmd)=>a.push(action(label,cmd)),id=b.id
  if((o.growth||o.visit)&&['warehouse','press'].includes(b.kind))add('Slag works','masonry')
  if(o.growth){
   if(b.kind==='lab')add('Technology','grow')
   if(b.kind==='port')add('Call Earth','market.tab.supplies')
   for(const p of ports(b))if(p.side==='in')for(const k of p.items){
    if(k==='ice'?o.life.ice>0:o.growth.stock[k]>0)add('Unload '+itemName(k),'landed.'+id+'.'+k)
   }
  }
  if(b.kind==='lab'){
   const project=studies[b.study]
   if(project&&/^Needs /.test(b.why)&&powered(o,id)&&!attached(o,id).some(e=>e.paused)){
    p.status=project.name+' · '+b.why
    p.reason=project.why+' Deliver '+billText(project.need)+' here.'
   }else if(!p.alert)p.status=project?project.name+' · '+b.why:Object.keys(f.research).length===Object.keys(studies).length?'Research complete':'Choose research'
   if(!p.alert)p.reason=project?project.why+' Deliver '+billText(project.need)+'.':Object.keys(f.research).length===Object.keys(studies).length?'All projects complete.':f.research.salvage?'Choose a process and supply this lab.':'Recover slag for glass and ceramics, or use hydrogen to extract iron.'
   p.details='Here · '+(billText(b.storage)||'Empty')+' · '+(Object.keys(f.research).map(k=>studies[k].name).join(', ')||'No processes unlocked')
   if(o.moon){
    if(b.assaying&&!p.alert){
     p.status=b.why
     p.reason='Feed 1 kg of soil for each assay by hand or belt.'
    }
    if(Number.isFinite(b.result)){
     const yieldKg=siteRecipe(o,recipes.sort,b.result).outputs.concentrate
     const report='Sample '+b.assays+' · '+b.result.toFixed(2)+'% ilmenite · '+yieldKg.toFixed(2)+' kg concentrate per 100 kg'
     p.details=report+' · '+p.details
     if(b.assaying&&!p.alert)p.reason=report
    }
    add(b.assaying?'Stop assays':'Assay soil · 1 kg','study.'+id+'.assay')
   }
   for(const [key,r] of Object.entries(studies))if(canStudy(o,key)&&key!==b.study)add(r.name+' · '+billText(r.need),'study.'+id+'.'+key)
  }
  if(b.kind==='fuelTank')p.details=(billText(b.storage)||'Empty')+' · 72 kg fuel capacity'
  if(['assembly','smelter','plant','refinery'].includes(b.kind)){
   const r=process(b,o)
   p.details=[billText(r.inputs)+' → '+billText(r.outputs)+' / '+(o.moon?+r.time.toFixed(2):r.time)+' s · '+r.kw+' kW',p.details].filter(Boolean).join(' · ')
   if(o.moon&&r.inputs.soil&&b.storage.soil)p.details='Blend · '+(b.soilGrade??0).toFixed(2)+'% ilmenite · '+p.details
   p.reason=r.title+' · '+(b.why==='Full'?itemName(b.limiting)+' full. Add an outlet.':p.reason)
   for(const [key,v] of Object.entries(recipes))if(v.kind===b.kind&&eligible(o,v)&&(b.off||key!==product(b)))add(v.title,'recipe.'+id+'.'+key)
  }
  outletCards(o,b,p)
  if(['bench','assembly'].includes(b.kind)&&b.storage.chassis&&!f.installed.expedition)add('Refit Crawler 02','qualify.'+id+'.expedition')
  if(b.kind==='pad'&&(b.proof>0||b.storage.rocket)){
   p.status=b.proof>0?'Static fire · '+Math.ceil(b.proof)+' s':'Rocket on the stand'
   p.reason=b.proof>0?'Pad closed for hot fire.':'Fire on the stand or separate the article in Ship designer.'
  }
  if(b.kind==='pad'&&!(b.proof>0))for(const [key,bill] of Object.entries(deliveries))if(key!=='expedition'&&!shortage(b.storage,bill))add('Test '+billText(bill),'qualify.'+id+'.'+key)
  if(!s.story||s.story.chapter>=4){
   if(a.length||['warehouse','press','bench','fuelTank','lab'].includes(b.kind))add('Production / min','rates')
   const first=p.actions.findIndex(v=>!v.cmd.startsWith('carry:')&&!/^edit\.|^route\.power/.test(v.cmd)&&!(p.alert&&v.cmd.startsWith('route.')))
   if(!p.alert&&!o.handCargo&&!o.porterOrder&&(!b.study||!a.length))p.actions.unshift(...a)
   else p.actions.splice(first<0?p.actions.length:first,0,...a)
   if(b.kind==='pad'&&(!s.story||s.story.chapter>=8)){
    const ship=b.ship
    p.actions.unshift(action(ship?.flight?'Flight deck':'Ship designer','ship.'+b.id))
    if(ship&&!p.alert){
     p.status=ship.flight?.phase||ship.stand>0&&'Static fire'||ship.countdown!=null&&'Counting down'||ship.building&&'Building · '+Math.round(ship.progress*100)+'%'||ship.progress===1&&'Stack ready'||'Launch pad'
     p.reason=ship.flight?.why||ship.note||'Design a ship or practice a flight without risking hardware.'
     if(ship.building&&/^(Supply|Smelt|Blocked|Bring|Build|Check)/.test(ship.note)){p.alert=true;p.incidentKey='supply'}
    }
   }
  }
 }
 calmFeeders(o,by)
}
// Empty transport is a symptom. Follow each open inlet to the first
// producer and put the supply constraint there, keeping real faults visible.
function calmFeeders(o,by){
 const graph=new Map(nodes(o).map(n=>[n.id,n]))
 for(const b of o.layout.items){
  if(!['belt','pipe'].includes(b.kind)||b.why!=='Needs input')continue
  const p=by.get(b.id)
  if(!p||p.status?.startsWith('Missing')||!powered(o,b.id)||attached(o,b.id).some(e=>e.paused))continue
  const seen=new Set([b.id]),queue=[b.id]
  let src
  while(queue.length&&!src){
   const id=queue.shift()
   for(const e of attached(o,id)){
    if(e.to!==id||e.paused||e.mode==='power'||seen.has(e.from))continue
    seen.add(e.from)
    const n=graph.get(e.from)
    if(n.kind==='belt'||n.kind==='pipe')queue.push(n.id)
    else {src=n;break}
   }
  }
  if(!src)continue
  const q=by.get(src.id)
  const name=q?.name||src.name
  Object.assign(p,{alert:false,state:'idle',status:'Ready · '+name,reason:'Keeping up with '+name+'.'})
  delete p.incidentKey
  if(!q)continue
  p.actions.unshift(action('Find '+name,'focus:'+q.id))
  const share=(b.stalls?.['Needs input']||0)/(b.samples||1)
  if(share>.25&&b.samples>=20&&!q.alert&&src.b.state==='running'&&attached(o,b.id).some(e=>e.from===b.id&&e.mode!=='power')){
   q.status='Supply limit · '+Math.round(100*share)+'% gap'
   q.reason=p.name+' spends '+Math.round(100*share)+'% of its time empty. Add a second source or redirect a line.'
   // Survey sites keep utilization on the card. Preserve campaign cues.
   if(!o.moon){q.alert=true;q.incidentKey='supply'}
  }
 }
}

// The landing plant protects crew oxygen. It vents only after the
// separator's receiver is full. Industrial plants stop on either full outlet.
export function captureGas(o){
 if(!o?.flow)return
 const p=o.layout.items.find(b=>b.starter&&b.kind==='plant')
 if(!p)return
 const held=Math.min(.005,roomFor(o,p.id,'hydrogen'))
 p.storage.hydrogen=(p.storage.hydrogen||0)+held
 if(held<.005)p.vented=(p.vented||0)+.005-held
 meter(o,{ice:.045},{oxygen:.04,hydrogen:held})
}
export function checkFactory(o){
 const f=o.factory
 if(!f)return
 if(o.kitePad!==undefined&&typeof o.kitePad!=='string'||o.region?.freezer!==undefined&&typeof o.region.freezer!=='string')throw Error('Invalid freight destination')
 for(const k of ['nextPickup','nextCollection'])if(f[k]!==undefined&&(!Number.isFinite(f[k])||f[k]<0||f[k]>o.t+30.001))throw Error('Invalid collection time')
 const valid=(a,dict=names)=>a&&typeof a==='object'&&Object.entries(a).every(([k,v])=>Object.hasOwn(dict,k)&&Number.isFinite(v)&&v>=0)
 if(f.version!==1||!Number.isSafeInteger(f.reels)||f.reels<0||!Number.isFinite(f.time)||!valid(f.used)||!valid(f.made)||!valid(f.installed,deliveries)||!Array.isArray(f.samples)||f.samples.length>65||
  f.samples.some(x=>!Number.isFinite(x.t)||!valid(x.u)||!valid(x.m))||
  Object.entries(f.research).some(([k,v])=>!Object.hasOwn(studies,k)||v!==true))throw Error('Invalid production ledger')
 for(const b of o.layout.items){
  if(b.obstruction&&(!Number.isFinite(b.obstruction.since)||b.obstruction.since<0||b.obstruction.since>f.time||
     !Number.isFinite(b.obstruction.level)||b.obstruction.level<0))throw Error('Invalid outlet history')
  if(b.nextKite!==undefined&&(b.kind!=='pad'||!Number.isFinite(b.nextKite)||b.nextKite<0||b.nextKite>o.t+900.001))throw Error('Invalid Kite schedule')
  checkOutlets(o,b)
  if(b.proof!=null&&(!Number.isFinite(b.proof)||b.proof<0||b.proof>5||b.kind!=='pad'))throw Error('Invalid stand')
  if(b.assaying!=null&&(typeof b.assaying!=='boolean'||b.kind!=='lab'||!o.moon)||
   b.result!=null&&(!Number.isFinite(b.result)||b.result<0||b.result>100||!Number.isSafeInteger(b.assays)||!Number.isFinite(b.nextTest)))throw Error('Invalid assay')
  if(b.study&&(!Object.hasOwn(studies,b.study)||b.kind!=='lab'))throw Error('Invalid project')
  if(b.recipe&&!(b.kind==='assembly'&&['autoDrive','autoKits'].includes(b.recipe))&&recipes[b.recipe]?.kind!==b.kind)throw Error('Invalid recipe')
 }
}
