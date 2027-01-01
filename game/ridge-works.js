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
 v.avenues=1
 const ids=v.ids={},at={}
 const cam={mode:'overview',getPosition:()=>[0,10],rover:{x:-8,z:30}}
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
 // Homes open south onto the common. The eastern yard serves the ice
 // road. The works on the west send finished assemblies south to flight.
 build('home',0,0)
 build('annex',-20,0)
 build('trade',60,50,'exchange')
 build('earth',61,-31,'port')
 build('warehouse',9,10,'warehouse',Math.PI)
 build('freight',22,12,'warehouse')
 build('relay',24,-10)
 build('pad',-50,106)
 build('kite',7,106,'pad')
 o.layout.launch=ids.kite

 // Generation at the crest, distribution beside the waterworks.
 build('tower',0,-62)
 for(let i=0;i<12;i++)build(i?'farm'+i:'farm',-80+i%6*15,-95-26*Math.floor(i/6),'farm')
 for(let i=0;i<4;i++)build(i?'reactor'+i:'reactor',-55+i*18,-76,'reactor')
 for(let i=0;i<12;i++)build(i?'battery'+i:'battery',-38+Math.floor(i/2)*6,-65+6*(i%2),'battery')
 build('solar',23,-44)
 build('cell',21,-31)

 // One ice feed to the manifold behind the houses.
 build('manifold',4,-28,'belt',Math.PI)
 build('water',5,-16)
 build('melt',-6,-16)
 build('electrolysis',-19,-16)
 build('waterSplit',-21,-29)
 build('pipe',-9,-29)
 build('thermal',15,-17)
 build('blend',-25,-41)
 build('fuel',-13,-41)
 build('fuelTank',1,-42)
 build('rack',-55,11)
 build('silo',-43,-28,'fuelTank')
 build('lab',-113,-18)
 build('bench',-20,34)

 // Paired process rows on either side of Foundry Walk.
 build('dig',-130,-30)
 build('mre',-114,-30)
 build('sort',-114,-45)
 build('reduce',-99,-45)
 build('cast',-85,-45)
 build('glass',-99,-26)
 build('tint',-85,-26)
 build('ceramic',-69,-26)
 build('tailings',-99,-59,'warehouse')
 build('oxygenBank',-114,-59,'pipe')
 build('frame',-60,12)
 build('split',-113,10)
 build('wire',-98,10)
 build('ironWire',-83,10)
 build('plates',-98,26)
 build('drive',-98,42)
 build('kits',-82,42)
 build('panels',-68,26)
 build('electronics',-53,26)
 build('seals',-82,26)
 build('section',-68,42)
 build('engine',-53,42)
 build('chassis',-54,58)
 build('stage',-68,58)
 build('rocket',-53,70)
 build('strip',-40,70)
 build('ready',-26,91,'fuelTank')
 build('dispatch',-63,71,'belt')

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
 build('westDrill',-145,-43,'drill')
 build('northDrill',-133,-59,'drill')
 for(const [i,x,z] of [[1,923,-43],[2,995,-5],[3,960,-67],[4,967,34]]){
  build('ice'+i,x,z,'miner',Math.PI)
 }
 build('liquid1',-43,-43,'refinery')
 build('liquid2',-56,-43,'refinery')
 for(let i=0;i<6;i++)build('eastFarm'+i,12+i%3*15,-95-26*Math.floor(i/3),'farm')
 for(let i=0;i<4;i++)build('baseLoad'+i,-74-i*19,-76,'reactor')
 for(let i=0;i<6;i++)build('bank'+i,12+6*i,-61,'battery')
 // Remove incidental near-neighbour couplers before laying the engineered
 // electrical tree. A user moving these machines gets standard snapping.
 build('cuts',902,-31,'miner',Math.PI)
 build('northCut',944,-34,'miner',Math.PI)
 build('eastCut',1002,-32,'miner',Math.PI)
 build('garden',-18,16,'greenhouse')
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
 join('warehouse','manifold','ice',3)
 feed('warehouse','ice','kite')
 feed('manifold','ice','water','melt','electrolysis','thermal','fuel','liquid1','liquid2')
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
 feed('dig','soil','mre','lab')
 feed('westDrill','soil','sort')
 feed('northDrill','soil','sort')
 factoryAction(s,'study.'+ids.lab+'.assay')
 feed('mre','metal','split','frame')
 feed('mre','oxygen','oxygenBank')
 feed('oxygenBank','oxygen','silo')
 feed('silo','oxygen','blend')
 feed('mre','slag','glass','tailings')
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
 feed('wire','wire','panels','electronics')
 feed('split','blanks','wire','drive','kits','plates')
 feed('kits','kits','bench')
 feed('plates','plates','seals','section','panels')
 feed('panels','panels','rack')
 feed('seals','seals','engine','section')
 feed('section','section','stage','dispatch')
 feed('electronics','electronics','rocket','dispatch','chassis')
 feed('drive','drives','engine','chassis','dispatch')
 feed('frame','frames','stage','chassis','dispatch')
 feed('engine','engine','stage')
 feed('stage','stage','rocket','dispatch')
 for(const k of ['section','electronics','drives','frames','stage'])feed('dispatch',k,'pad')
 feed('rocket','rocket','strip')
 feed('strip','stage','pad')
 feed('strip','electronics','pad')
 feed('strip','propellant','pad')
 feed('chassis','chassis','bench')
 // Tern imports come off the apron by ORBIT, with custody at pickup.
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
