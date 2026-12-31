// The visit is a snapshot of this build, never a second production model.
// Supply stock belongs to specific physical stores. Construction uses ordinary
// free-build validation, including footprints, berths, slopes and utility ports.
import {placeBuilding,allBuildings,inspect} from './layout.js'
import {connect,links,editLink,transfer} from './flow.js'
import {factoryAction} from './factory.js'
import {recipes,fluids} from './recipes.js'
import {elevation} from './relief.js'
import {surveyAt,drillBeacon} from './ore.js'
import {region} from './region.js'
import {yard,shipOrder} from './spaceport.js'
import {startLife} from './life.js'
import {normalize} from './flight.js'

export function buildWorks(s){
 const o=s.o,h=(x,z)=>elevation(o.moon.site,x,z),v=o.visit??={}
 const ids=v.ids={},at={}
 const cam={mode:'overview',getPosition:()=>[0,10],rover:{x:15,z:17}}
 const build=(key,x,z,kind=recipes[key]?.kind||key,yaw=0)=>{
  let p={x,z,kind,yaw},error=inspect(s,p,cam,h).error
  if(error){
   for(let r=1;r<=14&&error;r++)for(let i=0;i<8*r&&error;i++){
    const a=i*Math.PI/(4*r)
    p={x:x+Math.round(r*Math.cos(a)),z:z+Math.round(r*Math.sin(a)),kind,yaw}
    error=inspect(s,p,cam,h).error
   }
  }
  if(error||placeBuilding(s,p,cam,h))throw Error(key+' '+x+' '+z+' '+error)
  const b=allBuildings(o).find(t=>t.x===p.x&&t.z===p.z)
  ids[key]=b.id;at[key]=b
  if(recipes[key]&&['assembly','smelter','plant','refinery'].includes(kind))factoryAction(s,'recipe.'+b.id+'.'+key)
  if(kind==='battery'||kind==='tower')b.charge=kind==='battery'?6:8
  if(kind==='reactor')b.kw=12
  return b
 }
 // Habitable spine. Keep an open road to the east, away from the apron.
 build('home',0,0)
 build('annex',-16,0)
 build('trade',60,50,'exchange')
 build('earth',60,-50,'port')
 build('warehouse',9,10,'warehouse',Math.PI)
 build('freight',22,12,'warehouse')
 build('relay',15,-8)
 build('pad',-15,82)
 build('kite',6,82,'pad')
 o.layout.launch=ids.kite

 // North-facing ridge supply. Redundant batteries carry short eclipses.
 build('tower',0,-48)
 for(let i=0;i<12;i++)build(i?'farm'+i:'farm',-49+i%6*10,-69-20*Math.floor(i/6),'farm')
 for(let i=0;i<4;i++)build(i?'reactor'+i:'reactor',-49+i*14,-55,'reactor')
 for(let i=0;i<12;i++)build(i?'battery'+i:'battery',-18+Math.floor(i/2)*5,-44+5*(i%2),'battery')
 build('solar',13,-35)
 build('cell',13,-27)

 // Ice enters the cold store from the east. Liquids leave toward the homes.
 build('water',0,-14)
 build('melt',-10,-14)
 build('electrolysis',-20,-15)
 build('waterSplit',-20,-24)
 build('pipe',-10,-24)
 build('thermal',0,-24)
 build('blend',-28,-32)
 build('fuel',-18,-32)
 build('fuelTank',-7,-32)
 build('rack',-32,-15)
 build('silo',-40,-15,'fuelTank')
 build('lab',-10,16)
 build('bench',-22,31)

 // Recovered material comes across the works from west to east.
 build('dig',-95,-15)
 build('mre',-84,-15)
 build('sort',-84,-25)
 build('reduce',-72,-25)
 build('cast',-61,-25)
 build('glass',-72,-15)
 build('tint',-61,-15)
 build('ceramic',-51,-15)
 build('tailings',-72,-37,'warehouse')
 build('oxygenBank',-84,-37,'pipe')
 build('frame',-60,4)
 build('split',-73,4)
 build('wire',-61,14)
 build('ironWire',-51,4)
 build('plates',-61,24)
 build('drive',-61,34)
 build('kits',-51,34)
 build('panels',-40,14)
 build('electronics',-39,4)
 build('seals',-51,24)
 build('section',-40,24)
 build('engine',-40,34)
 build('chassis',-39,44)
 build('stage',-28,44)
 build('rocket',-18,44)
 build('strip',-8,44)
 build('ready',-6,57,'fuelTank')

 // A separate district and a small experimental ice conveyor share a feeder.
 surveyAt(o,960,0);drillBeacon(o,o.sites[0]);region(o)
 build('well',960,-10)
 build('fieldSolar',978,-14)
 build('fieldDrill',979,-23)
 build('fieldPlant',989,-23)
 build('fieldTank',989,-14)
 build('cut',942,-12,'miner',Math.PI)
 build('belt',932,-12,'belt',Math.PI)
 // The shop has two dedicated prospecting drills and the cryogenic
 // plant has parallel skids. Work the deeper benches on the same claims.
 build('westDrill',-110,-32,'drill')
 build('northDrill',-91,-46,'drill')
 for(const [i,x,z] of [[1,923,-43],[2,995,-5],[3,960,-67],[4,967,34]]){
  build('ice'+i,x,z,'miner',Math.PI)
 }
 build('liquid1',-32,-43,'refinery')
 build('liquid2',-42,-43,'refinery')
 for(let i=0;i<6;i++)build('eastFarm'+i,12+i%3*10,-69-20*Math.floor(i/3),'farm')
 for(let i=0;i<4;i++)build('baseLoad'+i,-60-i*14,-57,'reactor')
 for(let i=0;i<6;i++)build('bank'+i,13+5*i,-45,'battery')
 // Remove incidental near-neighbour couplers before laying the engineered
 // electrical tree. A user moving these machines gets standard snapping.
 build('cuts',902,-31,'miner',Math.PI)
 build('northCut',944,-34,'miner',Math.PI)
 build('eastCut',1002,-32,'miner',Math.PI)
 build('garden',-21,14,'greenhouse')
 for(const b of Object.values(at))if(b.kind==='miner'||b.kind==='drill')factoryAction(s,'outlet.'+b.id+'.deep')
 for(const key of ['pipe','oxygenBank'])factoryAction(s,'outlet.'+ids[key]+'.vent')
 factoryAction(s,'outlet.'+ids.tailings+'.stack')
 for(const key of ['pad','bench','rack','warehouse','freight'])factoryAction(s,'outlet.'+ids[key]+'.export')
 for(const l of [...links(o)])editLink(o,l.id,'remove')
 // Short service lines within each camp. There is deliberately only one
 // long feeder to Frost Hollow. Leave the transfer road clear to its south.
 const wire=(a,b,via=[])=>join(a,b,'power',1,via)
 function join(a,b,item,tier=1,via=[]){
  const mode=item==='power'?item:fluids.includes(item)?'pipe':'belt'
  const why=connect(o,ids[a],ids[b],mode,item,tier,via)
  if(why)throw Error(a+' → '+b+' · '+item+' · '+why)
  return links(o).at(-1)
 }
 function branch(root,filter){
  const live=[root],pending=Object.keys(at).filter(key=>key!==root&&key!=='well'&&filter(at[key]))
  while(pending.length){
   let length=Infinity,src,index
   for(const a of live)for(const [j,b] of pending.entries()){
    const d=(at[a].x-at[b].x)**2+(at[a].z-at[b].z)**2
    if(d<length){length=d;src=a;index=j}
   }
   const key=pending.splice(index,1)[0]
   wire(src,key)
   live.push(key)
  }
 }
 branch('tower',b=>b.x<500)
 branch('fieldSolar',b=>b.x>=500)
 v.feeder=wire('relay','fieldSolar',[[110,-9],[785,-10],[944,-6]]).id
 const feed=(from,item,...targets)=>{for(const to of targets)join(from,to,item,2)}
 const prefer=(src,dst,item)=>{
  const e=links(o).find(l=>l.from===ids[src]&&l.to===ids[dst]&&l.item===item)
  editLink(o,e.id,'priority')
 }
 feed('cut','ice','belt')
 feed('northCut','ice','belt')
 feed('eastCut','ice','belt')
 feed('cuts','ice','belt')
 for(let i=1;i<=4;i++)feed('ice'+i,'ice','belt')
 v.trunk=join('belt','warehouse','ice',3,[[916,-12],[80,-12],[39,10]]).id
 feed('warehouse','ice','water','melt','electrolysis','thermal','fuel','kite')
 feed('warehouse','ice','liquid1','liquid2')
 feed('liquid1','propellant','fuelTank')
 feed('liquid2','propellant','fuelTank')
 feed('water','water','home','garden')
 feed('melt','water','waterSplit')
 feed('thermal','water','annex')
 feed('electrolysis','oxygen','pipe')
 feed('pipe','oxygen','home')
 feed('electrolysis','hydrogen','reduce','blend')
 feed('waterSplit','hydrogen','blend')
 feed('waterSplit','oxygen','blend','home','annex','pipe')
 feed('blend','propellant','fuelTank')
 feed('fuel','propellant','fuelTank')
 feed('fuelTank','propellant','cell','ready')
 feed('cell','water','home')
 feed('ready','propellant','pad','kite','rocket')

 // High-temperature processes. A small hydrogen line lets the foundry
 // recover the last iron fraction, but separation is slow on polar soil.
 feed('dig','soil','mre','sort','lab')
 feed('westDrill','soil','sort')
 feed('northDrill','soil','sort')
 factoryAction(s,'study.'+ids.lab+'.assay')
 feed('mre','metal','split','frame')
 feed('mre','oxygen','oxygenBank')
 feed('oxygenBank','oxygen','silo')
 feed('silo','oxygen','blend')
 feed('mre','slag','ceramic','glass','tailings')
 feed('sort','slag','tint','tailings')
 feed('sort','concentrate','reduce','tint')
 feed('reduce','iron','cast','ironWire')
 feed('reduce','slag','ceramic')
 feed('reduce','water','waterSplit')
 feed('cast','metal','split')
 feed('glass','glass','electronics','panels')
 feed('tint','glass','rack')
 feed('ceramic','ceramic','electronics','engine','seals')
 feed('ironWire','wire','engine')
 feed('wire','wire','panels','engine','electronics')
 feed('split','blanks','wire','drive','kits','plates')
 feed('kits','kits','rack','bench')
 feed('plates','plates','seals','section','panels')
 feed('panels','panels','rack')
 feed('seals','seals','engine','section')
 feed('section','section','stage','pad')
 feed('electronics','electronics','rocket','pad','chassis')
 feed('drive','drives','engine','chassis','pad')
 feed('frame','frames','stage','chassis','pad')
 feed('engine','engine','stage')
 feed('stage','stage','rocket','pad')
 feed('rocket','rocket','strip')
 feed('strip','stage','pad')
 feed('strip','electronics','pad')
 feed('strip','propellant','pad')
 feed('chassis','chassis','bench')
 feed('earth','electronics','warehouse')
 feed('earth','seals','warehouse')
 feed('warehouse','ice','trade')
 feed('warehouse','metal','split')
 feed('trade','metal','warehouse')
 feed('kite','metal','warehouse')

 prefer('sort','reduce','concentrate')
 prefer('reduce','cast','iron')
 prefer('mre','split','metal')
 prefer('split','drive','blanks')
 prefer('ready','pad','propellant')
 prefer('stage','rocket','stage')
 prefer('drive','engine','drives')
 prefer('electrolysis','blend','hydrogen')
 // The visitor inherits a running shift, including last month's fuel, ore
 // and partly completed lots. Nothing is granted again as the plant runs.
 const stock=(key,manifest)=>{
  for(const [item,q] of Object.entries(manifest)){
   const got=transfer(o,ids[key],item,q)
   if(Math.abs(got-q)>1e-8)throw Error(key+' capacity '+item+' '+got+'/'+q)
  }
 }
 stock('warehouse',{ice:15,kits:10,metal:3})
 stock('freight',{ice:6,metal:6})
 stock('bench',{kits:5})
 stock('annex',{water:5,oxygen:2})
 stock('home',{water:4,oxygen:1})
 stock('electrolysis',{ice:.27})
 stock('water',{ice:.45})
 stock('melt',{ice:.45})
 stock('thermal',{ice:.45})
 stock('fuel',{ice:2.7})
 stock('waterSplit',{water:1.8})
 stock('blend',{hydrogen:.2,oxygen:2.4})
 stock('fuelTank',{propellant:62})
 stock('ready',{propellant:58})
 stock('dig',{soil:180})
 stock('sort',{soil:220,concentrate:5})
 stock('mre',{soil:360,metal:3,slag:120})
 stock('cast',{iron:18})
 stock('reduce',{concentrate:13,hydrogen:.14,iron:1.2})
 stock('split',{metal:6,blanks:8})
 stock('glass',{slag:55})
 stock('tint',{concentrate:4,slag:32})
 stock('ceramic',{slag:60,ceramic:6})
 stock('plates',{blanks:4,plates:6})
 stock('seals',{plates:3,ceramic:3,seals:4})
 stock('electronics',{wire:6,ceramic:4,glass:2,electronics:3})
 stock('drive',{blanks:8,drives:4})
 stock('wire',{blanks:3,wire:12})
 stock('engine',{drives:2,wire:6,ceramic:4,seals:4})
 stock('section',{plates:6,seals:2,section:3})
 stock('frame',{metal:4,frames:4})
 stock('stage',{frames:1,engine:1,section:2,stage:1})
 stock('rocket',{stage:1,electronics:2,propellant:9})
 stock('kite',{ice:1.2,propellant:18})
 stock('pad',{propellant:650,stage:1,section:1,frames:1,drives:1,electronics:1})
 const ship=yard(o,at.pad)
 ship.design=normalize({cabin:false})
 o.space.proofs.push({...ship.design})
 shipOrder(o,ids.pad,'repeat','return')
 startLife(s)
 return at
}
