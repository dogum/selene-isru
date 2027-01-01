// The fields are fictional prospecting results, not a mineral map. The
// priors come from model-ice-grade-v049 and model-mare-sites-v051. Each
// place owns its geology and ledger. The key reserves a stratum explicitly.
import {trap} from './relief.js'
const salt={miner:17,drill:73}
const quant=x=>Math.round(x*10)/10
const clamp=(v,a,b)=>Math.min(b,Math.max(a,v))
function draw(seed,j,k,s){
 let v=(seed^Math.imul(j,0x73687)^Math.imul(k,0x83191)^Math.imul(s,0x3ad74a37))>>>0
 v=Math.imul(v^(v>>>16),0x7feb352d)
 v=Math.imul(v^(v>>>15),0x846ca68b)
 return ((v^(v>>>16))>>>0)/4294967296
}
export const meanIlmenite=site=>site==='apollo-17'?13.4:.8
const polar=o=>o.moon.site==='connecting-ridge'
export function moonFields(o){
 const points=polar(o)?[[960,0,'Frost Hollow'],[885,-82,'Rime Pocket'],[1015,85,'Blue Apron']]:
  [[120,10,'North Massif'],[-110,-66,'Mare Shelf'],[175,145,'Basalt Spur']]
 return points.map(([x,z,name])=>({x,z,name,grade:0,scanned:false,stock:0}))
}
function probe(o,x,z,kind,layer=o.moon.layer||'surface',deep=false){
 const site=o.moon.site,ice=kind==='miner',seed=o.geology.seed
 const near=o.sites?.find(f=>(x-f.x)**2+(z-f.z)**2<=16**2)
 const j=Math.round((near?.x??x)/40),k=Math.round((near?.z??z)/40)
 const key=[layer,kind,j,k].join(':')
 const level=o.geology.probes?.[key]||0
 const rnd=i=>draw(seed,j,k,salt[kind]+i)
 // Scatter the predicted means as well as the residual. The intervals
 // show game survey bounds, not statistical confidence intervals.
 // Require even the far corner of a cell to stay in permanent shadow.
 const wet=ice&&polar(o)&&Math.hypot(Math.abs(j*40-trap.x)+20,Math.abs(k*40-trap.z)+20)<=trap.core
 const [base,delta,min,max]=ice?wet?[5.6,2.9,.5,12]:[0,0,0,0]:
   polar(o)?[.8,.4,.1,1.8]:[13.4,2.3,9.1,18.3]
 const predicted=base+(rnd(1)*2-1)*delta
 const low=quant(clamp(predicted-delta,min,max)),high=quant(clamp(predicted+delta,min,max))
 const grade=quant(low+(high-low)*rnd(2))
 const face=ice?grade?Math.round(1200*grade/5.6):0:Math.round(260+rnd(4)*340)
 // One shared extraction ledger. A long-reach cutter can follow the
 // same lode below the surface. Bare tools still stop at the first bench.
 const loads=face*(deep?16:1)
 const left=loads-(o.geology.used[key]||0)
 const speed=ice?grade/5.6:.86+.26*rnd(3)
 return {key,kind,grade,loads,face,deep:deep&&left<=loads-face,left,speed,low,high,surveyed:level>0,drilled:level===2,
  why:!loads?(polar(o)?'Dry ground · find permanent shadow':'Dry mare · no ice'):left<=0?'Seam exhausted':''}
}
export function assay(o,x,z,kind='miner'){
 const a=probe(o,x,z,kind)
 return {key:a.key,surveyed:a.surveyed,drilled:a.drilled,low:a.surveyed?a.low:null,high:a.surveyed?a.high:null,grade:a.drilled?a.grade:null}
}
export function assayText(o,x,z,kind='miner'){
 const a=assay(o,x,z,kind),unit=kind==='miner'?'ice':'ilmenite'
 if(!a.surveyed)return 'Unsurveyed · '+unit
 if(!a.high)return 'Dry ground · no ice'
 if(a.drilled)return 'Core · '+a.grade+'% '+unit
 return 'Survey · '+a.low+'–'+a.high+'% '+unit
}
function reveal(o,x,z,p,stage){
 const flags=o.geology.probes??={}
 flags[p.key]=Math.max(flags[p.key]||0,stage)
 for(const [i,f] of o.sites.entries()){
  if((polar(o)?'miner':'drill')!==p.kind||probe(o,f.x,f.z,p.kind).key!==p.key)continue
  if(!f.scanned){f.scanned=true;o.science++}
  f.range=p.low+'–'+p.high+'%'
  if(stage===2&&polar(o)){
   f.grade=p.grade
   if(o.region?.districts?.[i])o.region.districts[i].grade=p.grade
  }
 }
}
export function surveyAt(o,x,z,kind='miner'){
 const p=probe(o,x,z,kind)
 reveal(o,x,z,p,1)
 return assayText(o,x,z,kind)
}
export function localDeposit(o,b){
 const p=probe(o,b.x,b.z,b.kind,undefined,b.overflow?.deep)
 // The first cutting cycle gives the actual composition. Equipment
 // heading into a dry square returns a dry core before announcing it.
 if(!p.loads&&!p.drilled)return {...p,speed:1,why:''}
 return p
}
export function coreSample(o,x,z,kind='miner'){
 const p=probe(o,x,z,kind)
 if(!p.surveyed)return 'Survey first · '+surveyAt(o,x,z,kind)
 reveal(o,x,z,p,2)
 if(p.why)return p.why
 if(kind==='drill'){
  if(!p.drilled)o.moon.cores=(o.moon.cores||0)+1
  return assayText(o,x,z,kind)+' · deploy a drill here'
 }
 const space=Math.floor((2.7-(o.cargo||0)+1e-9)/.045)
 const parcels=Math.min(space,p.left,Math.max(1,Math.round(30*p.grade/5.6)))
 if(parcels<=0)return 'Cargo full · unload at a store'
 o.geology.used[p.key]=(o.geology.used[p.key]||0)+parcels
 o.cargo=+(o.cargo+parcels*.045).toFixed(4)
 return assayText(o,x,z,kind)+' · '+o.cargo+' kg aboard'
}
export function registerCut(o,b,p){
 reveal(o,b.x,b.z,p,2)
 if(!p.loads)return false
 if(b.kind==='drill')blendSoil(o,b,b.storage.soil||0,40,p.grade)
 return true
}
export function checkProbes(o){
 const g=o.geology
 if(g.probes!==undefined&&(!g.probes||typeof g.probes!=='object'||Array.isArray(g.probes)))throw Error('Invalid probe log')
 const decode=key=>{
  const match=/^([^:]+):(miner|drill):(-?\d+):(-?\d+)$/.exec(key)
  if(!match||match[1]!==o.moon.layer||Math.abs(+match[3])>31||Math.abs(+match[4])>31)throw Error('Invalid sample cell')
  return probe(o,+match[3]*40,+match[4]*40,match[2],match[1],true)
 }
 for(const [key,level] of Object.entries(g.probes||{})){
  decode(key)
  if(level!==1&&level!==2)throw Error('Invalid core sample')
 }
 for(const [key,n] of Object.entries(g.used)){
  if(!Number.isInteger(n)||n<0||n>decode(key).loads)throw Error('Invalid reserve')
 }
}
// A field drill stays at a surveyed beacon. Scale both its finite yield
// and the time to load by the measured grade. Keep the cargo on site.
export function drillBeacon(o,f){
 const p=probe(o,f.x,f.z,'miner')
 if(!p.drilled||!f.grade)reveal(o,f.x,f.z,p,2)
 return p.grade
}
export function fieldBore(o,f,kg){
 if(!f.grade)drillBeacon(o,f)
 if(!f.grade){f.boreLeft=0;return}
 f.boreLeft??=Math.round(120*f.grade/5.6)
 const q=Math.max(0,Math.min(6-f.stock,f.boreLeft,kg))
 f.stock+=q;f.boreLeft-=q
}
// Keep the source chemistry through storage, handoffs, branch merges,
// packet splits, undo and returns. Grade is an intensive quantity.
export function blendSoil(o,b,prior,amount,grade){
 if(!o.moon||amount<=0)return
 const nominal=meanIlmenite(o.moon.site)
 b.soilGrade=((b.soilGrade??nominal)*prior+(grade??nominal)*amount)/(prior+amount)
}
export function siteRecipe(o,r,grade){
 if(!o?.moon||!r?.inputs.soil)return r
 const site=o.moon.site,ilmenite=(grade??meanIlmenite(site))*.01
 if(r.outputs.concentrate){
  // Same recovery and concentrate purity as recipes.sort, applied to
  // each incoming blend. Tailings take precisely the remaining mass.
  const concentrate=r.outputs.concentrate*ilmenite/.075
  return {...r,outputs:{concentrate,slag:r.inputs.soil-concentrate}}
 }
 // At 2,200 K, the named-soil oxygen yields are from v0.46. For readable
 // batches the alloy is still one 20 kg ingot. Assume full Fe and Ti
 // recovery from ilmenite and 20% mixed alloy from the rest of the soil.
 const soil=20/(.20*(1-ilmenite)+ilmenite*(.055844+.047867)/.15171)
 const oxygen=soil*(site==='apollo-17'?.242:.368)
 return {...r,inputs:{soil},outputs:{metal:1,oxygen,slag:soil-20-oxygen},time:r.time*soil/r.inputs.soil}
}
