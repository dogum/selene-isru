import {assayText,localDeposit,registerCut,checkProbes,fieldBore} from './ore.js'
export {moonFields,assay,surveyAt,assayText,coreSample,drillBeacon} from './ore.js'
// The reserve belongs to the ground. A moved or recycled drill cannot reset
// the ledger. One integer per worked cell, never a mass rounded each tick.
const legacySeed=0x53454c45, cache=new WeakMap(), cardNames='ABCDEFGH'
const units={miner:.045,drill:40}, sectors=8, seconds=12
export function initGeology(o,seed=legacySeed){
 return o.geology??={version:1,seed:seed>>>0,used:{},scans:[],ping:null}
}
function hash(seed,x,z,salt){
 let h=seed^Math.imul(x,0x1a8d3977)^Math.imul(z,0x4bcaed21)^salt
 h=Math.imul(h^(h>>>16),0x7feb352d)
 h=Math.imul(h^(h>>>15),0x846ca68b)
 return (h^(h>>>16))>>>0
}
export function seams(o){
 if(o.moon)return []
 const g=o.geology
 if(g&&cache.get(g)?.seed===g.seed)return cache.get(g).seams
 const seed=g?.seed??legacySeed
 const result=Array.from({length:sectors},(_,i)=>{
  const h=hash(seed,i,19,341),kind=(seed+i)&1?'miner':'drill'
  const angle=(i*45+((h>>>8)%25-12))*Math.PI/180
  const at=r=>({x:Math.round(r*Math.cos(angle)),z:Math.round(r*Math.sin(angle))})
  // Keep the assay stakes clear of the story's permanent crawler beacons.
  const pos=[110+h%39,149,99].map(at).find(f=>!o.sites?.some(p=>Math.hypot(p.x-f.x,p.z-f.z)<31))||at(133)
  return {i,...pos,id:'seam'+i,name:(kind==='miner'?'Frost ':'Ilmenite ')+cardNames[i],
   kind,radius:17+(h>>>24)%5,loads:440+(h>>>15)%320,speed:2+(h>>>18)%5*.5}
 })
 if(g)cache.set(g,{seed,seams:result})
 return result
}
const complete=(g,i)=>!!g?.scans.includes(i)
function source(o,b){
 if(o.moon)return localDeposit(o,b)
 const {x,z,kind}=b,g=o.geology
 for(const p of seams(o)){
  if(kind!==p.kind||(x-p.x)**2+(z-p.z)**2>p.radius**2)continue
  return {key:p.id,speed:complete(g,p.i)?p.speed:1,loads:p.loads,seam:p}
 }
 // Above the impact pockets, the local blanket is patchy and shallower.
 const j=Math.floor((x+15)/30),k=Math.floor((z+15)/30),h=hash(g?.seed??legacySeed,j,k,kind==='drill'?31:19)
 return {key:kind+':'+j+':'+k,speed:.75+(h%3)*.25,loads:80+(h>>>3)%62}
}
export function ore(o,b){
 const src=source(o,b),count=Math.max(0,src.loads-(o.geology?.used[src.key]||0))
 return {...src,remaining:count*units[b.kind],why:o.moon?src.why:count?'':'Seam exhausted'}
}
export function extract(o,b,kg){
 if(!Number.isFinite(kg)||kg!==units[b.kind])return false
 const g=initGeology(o),p=ore(o,b)
 if(p.why||o.moon&&!registerCut(o,b,p))return false
 g.used[p.key]=(g.used[p.key]||0)+1
 return true
}
function summary(p,kind){
 const type=kind==='miner'?'ice':'soil'
 return p.why?'Exhausted':p.speed+'× '+type+' · '+Number(p.remaining.toFixed(3))+' kg left'
}
export function oreHint(o,p){
 if(!o||!Object.hasOwn(units,p.kind))return ''
 if(o.moon)return assayText(o,p.x,p.z,p.kind)
 const src=ore(o,p)
 return summary(src,p.kind)+(src.seam&&!complete(o.geology,src.seam.i)?' · Survey '+src.seam.name:'')
}
export function checkGeology(o){
 for(const f of o.sites||[])if(f.boreLeft!==undefined&&(!Number.isFinite(f.boreLeft)||f.boreLeft<0||f.boreLeft>260))throw Error('Invalid bore reserve')
 const g=o.geology
 if(g===undefined)return
 const bad=()=>{throw Error('Invalid mineral survey')}
 const valid=i=>Number.isInteger(i)&&i>=0&&i<sectors
 if(!g||g.version!==1||g.seed!==(g.seed>>>0)||!g.used||typeof g.used!=='object'||Array.isArray(g.used)
  ||!Array.isArray(g.scans)||!g.scans.every(valid)||new Set(g.scans).size!==g.scans.length)bad()
 if(g.ping!==null&&(!g.ping||!valid(g.ping.i)||complete(g,g.ping.i)||!Number.isFinite(g.ping.left)||g.ping.left<=0||g.ping.left>seconds))bad()
 if(o.moon)return checkProbes(o)
 for(const [key,n] of Object.entries(g.used)){
  const match=/^(drill|miner):(-?\d):(-?\d)$/.exec(key)
  const h=match&&hash(g.seed,+match[2],+match[3],match[1]==='drill'?31:19)
  const cap=match?80+(h>>>3)%62:seams(o).find(p=>p.id===key)?.loads
  if(!cap||!Number.isInteger(n)||n<0||n>cap)bad()
 }
}
// The mission beacons have separate, known grades. Bores share the shallow
// stratum. District processors already have a separate deep reserve.
export function pumpBore(o,f,kg){
 if(o.moon)return fieldBore(o,f,kg)
 f.boreLeft??=100+hash(o.geology?.seed??legacySeed,f.x,f.z,73)%160
 const amount=Math.min(Math.max(0,6-f.stock),f.boreLeft,kg)
 if(amount>0){f.stock+=amount;f.boreLeft-=amount}
}
const active=s=>s.o?.crew&&(!s.story||s.story.chapter>=4)
function finish(g,i){
 g.scans.push(i)
 if(g.ping?.i===i)g.ping=null
}
export function geologyStep(s,dt,record){
 const o=s.o,g=o.geology
 if(!g?.ping||o.noLink||!active(s))return
 g.ping.left-=dt
 if(g.ping.left>1e-9)return
 const p=seams(o)[g.ping.i]
 finish(g,p.i)
 record?.(o,'Assay complete',p.name+' · '+summary(ore(o,p),p.kind)+' within '+p.radius+' m.')
}
// If the player builds on the stake, move the small instrument, never the ore.
// This same position is used for the visible tripod, card and hand sampling.
export function stakeAt(o,p){
 const occupied=(x,z)=>(o.layout?.items||[]).some(b=>(b.x-x)**2+(b.z-z)**2<42)
 if(!occupied(p.x,p.z))return p
 for(let j=0;j<12;j++){
  const a=j*Math.PI/6,x=p.x+(p.radius-1)*Math.cos(a),z=p.z+(p.radius-1)*Math.sin(a)
  if(!occupied(x,z))return {x,z}
 }
 return p
}
export function prospect(s,arg,cam){
 const o=s.o
 if(o?.moon)return 'Use the field survey here'
 if(!active(s)||!/^(goto)?[0-7]$/.test(arg))return 'No assay here'
 const g=initGeology(o),p=seams(o)[Number(String(arg).slice(-1))]
 if(String(arg).startsWith('goto')){
  cam.setCenter(p.x,p.z,60)
  return p.name+' · Select the survey stake'
 }
 if(complete(g,p.i))return p.name+' · '+summary(ore(o,p),p.kind)
 if(['drive','suit'].includes(cam.mode)){
  const [x,z]=cam.getPosition(),a=stakeAt(o,p)
  if(Math.hypot(x-a.x,z-a.z)<=8){
   finish(g,p.i)
   return p.name+' sampled · '+summary(ore(o,p),p.kind)
  }
 }
 if(o.noLink)return 'Power the relay or sample within 8 m'
 if(g.ping)return 'Scanning '+seams(o)[g.ping.i].name+' · '+Math.ceil(g.ping.left)+' s'
 g.ping={i:p.i,left:seconds}
 return p.name+' · Radar survey underway'
}
export function geologyCards(s,list){
 if(!active(s))return list
 const o=s.o,g=o.geology,sites=seams(o),index=new Map(list.map(p=>[p.instance,p]))
 for(const [i,b] of (o.buildings||[]).entries()){
  if(b.kind!=='well')continue
  const f=o.sites[b.site],a=list.find(p=>p.id==='built'+i)
  if(!a||f?.boreLeft===undefined)continue
  a.details+=' · '+Number(f.boreLeft.toFixed(2))+' kg underground'
  if(!f.boreLeft){
   a.status='Bore exhausted';a.state='waiting';a.alert=true
   a.reason='Collect the last load, then send the crawler to another field.'
  }
 }
 for(const b of o.layout?.items||[]){
  if(b.starter||!Object.hasOwn(units,b.kind))continue
  const a=index.get(b.id)
  if(!a)continue
  const src=ore(o,b)
  const deposit=o.moon?assayText(o,b.x,b.z,b.kind)+(src.drilled?' · '+Number(src.remaining.toFixed(3))+' kg left':''):summary(src,b.kind)
  a.details=[a.details,deposit,src.seam?.name].filter(Boolean).join(' · ')
  if(o.moon&&!src.why&&src.drilled)a.reason=deposit+'. '+(a.reason||'')
  if(src.why){
   a.status=src.why;a.state='waiting';a.alert=true
   a.reason=o.moon?(src.loads?'Move along the seam to the next sample.':src.why):'This pocket is empty. Move to another patch or survey a deeper seam.'
   const distance=p=>Math.hypot(b.x-p.x,b.z-p.z)
   const next=sites.filter(p=>p.kind===b.kind&&!ore(o,p).why).sort((a,b)=>distance(a)-distance(b))[0]
   if(next)a.actions.unshift({label:'Find '+next.name,cmd:'focus:'+next.id})
  }else if(src.seam&&!complete(g,src.seam.i)&&!a.alert){
   a.actions.unshift({label:'Survey seam',cmd:'prospect.'+src.seam.i})
  }
 }
 for(const p of sites){
  const known=complete(g,p.i),scan=g?.ping?.i===p.i,ice=p.kind==='miner',src=ore(o,p)
  const build=ice?'harvester':'drill'
  const status=src.why||(known?summary(src,p.kind):scan?o.noLink?'Relay offline':'Scanning · '+Math.ceil(g.ping.left)+' s':'Unsurveyed')
  const at=stakeAt(o,p)
  list.push({id:p.id,name:p.name,icon:ice?'ice':'grade',x:at.x,z:at.z,w:1.6,d:1.6,h:1.9,
   state:src.why?'waiting':scan&&!o.noLink?'running':'idle',status,alert:false,
   reason:src.why?'No more material here. Look for another survey stake.':known?
    'Place a '+build+' inside the marked circle. All machines here share the same reserve.':
    'Survey by radar or take a sample within 8 m to locate the rich layer.',
   details:p.radius+' m radius · '+(ice?'Buried ice':'Ilmenite-bearing soil')+(known?'':' · 12 s by relay'),
   actions:src.why?[{label:'Find another seam',cmd:'map'}]:[known?{label:'Place '+build,cmd:'add.'+p.kind}:{label:scan?'Sample here':'Survey seam',cmd:'prospect.'+p.i}]})
 }
 return list
}
