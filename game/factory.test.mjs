import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {initFlow,nodes,links,connect,stock,transfer,editLink,stepFlow,powered,roomFor} from './flow.js'
import {placeBuilding,layoutOrder,primary} from './layout.js'
import {factoryAction} from './factory.js'
import {production,readings} from './production.js'
import {advanced,availableStock,buildingBill} from './factory-cost.js'
import {recipes,names,studies,oYield} from './recipes.js'
import {workshops,refine} from './layout-flow.js'
import {audit,plan} from './rocket-tree.mjs'
import {snapshot,validate,read,put} from './saves.js'
import {stations} from './stations.js'

const cam={mode:'overview',getPosition:()=>[2,12],rover:{x:7,z:16}}
const fresh=()=>{const s=openColony();s.o.geology.seed=2601;initFlow(s.o);s.o.layout.freeBuild=true;return s}
const build=(s,kind,x,z=-70,live=true)=>{
 const o=s.o
 assert.equal(placeBuilding(s,{kind,x,z},cam,()=>0),'')
 const b=o.layout.items.at(-1)
 if(live&&!powered(o,b.id))assert.equal(connect(o,'hub',b.id,'power'),'')
 return b
}
const tick=(s,n)=>{for(let i=0;i<n*10;i++){refine(s.o,.1,()=>1,true);workshops(s,.1,()=>1,true);stepFlow(s.o,.1)}}
const near=(x,y)=>assert(Math.abs(x-y)<1e-7,x+' vs '+y)
const choose=(s,b,r)=>factoryAction(s,'recipe.'+b.id+'.'+r)
assert.equal(audit().size,26)
assert.equal(plan().runs.find(a=>a.id==='mre').cycles,8.25)
for(const [id,change] of [['rocket',{inputs:{}}],['engine',{kw:0}],['drive',{inputs:{drives:1}}],['mre',{outputs:{metal:1,slag:60,oxygen:30}}],['section',{tech:'flight'}]]){
 const book=structuredClone(recipes);Object.assign(book[id],change)
 assert.throws(()=>audit(book))
}
assert.throws(()=>audit({...recipes,foil:{...recipes.split,outputs:{foil:1}}},{...names,foil:'foil'}),/unused/)
assert.throws(()=>audit(recipes,{...names,missing:'missing'}),/unreachable/)
assert.throws(()=>audit({...recipes,strip:{...recipes.strip,outputs:{stage:3,electronics:2,propellant:9}}}),/free material/)
{
 const s=fresh(),o=s.o,a=build(s,'assembly',-103),b=build(s,'assembly',-80),lab=build(s,'lab',-56)
 choose(s,a,'split');choose(s,b,'drive')
 assert.match(choose(s,b,'stage'),/requirements/)
 assert.equal(connect(o,a.id,b.id,'belt','blanks'),'')
 assert.equal(connect(o,a.id,lab.id,'belt','blanks'),'')
 factoryAction(s,'study.'+lab.id+'.salvage')
 transfer(o,a.id,'metal',5)
 assert.match(production(s,'blanks'),/Waste recovery/)
 tick(s,1)
 const research=stations(s,cam).find(p=>p.instance===lab.id)
 assert.match(research.status,/Waste recovery/)
 assert.equal(research.actions[0].cmd,'route.belt.'+lab.id)
 assert.match(production(s),/Fuse slag/)
 tick(s,21)
 const copy=validate(snapshot(s,cam,1)).sim
 tick(s,93);tick(copy,93)
 assert.deepEqual(o.factory,copy.o.factory)
 assert.deepEqual(o.flow,copy.o.flow)
 assert.equal(a.recipe,'split');assert.equal(b.recipe,'drive')
 assert.equal(o.factory.research.salvage,true)
 assert.equal(o.factory.used.blanks,10)
 assert.equal(lab.storage.blanks,0)
 assert.equal(b.storage.drives,4)
 assert.equal(readings(o).find(x=>x.key==='drives').at,4)
 assert.match(production(s,'drives'),/Wind servos/)
 assert.equal(buildingBill(s,'solar').kits,undefined)
 assert.doesNotMatch(production(s,'wire'),/NaN|undefined/)
 assert(links(o).some(e=>e.to===lab.id&&e.delivered===2))
 assert.equal(factoryAction(s,'study.'+lab.id+'.salvage'),'Check project requirements')
}
{
 const s=fresh(),o=s.o,first=build(s,'warehouse',-105),second=build(s,'warehouse',-83)
 const hub=primary(o,'bench')
 o.parts=0;o.components=0
 transfer(o,first.id,'wire',1);transfer(o,second.id,'panels',1)
 o.layout.freeBuild=false;o.factory.research.salvage=true
 assert.deepEqual(buildingBill(s,'solar'),advanced.solar)
 const line=links(o).find(l=>l.to===second.id)
 editLink(o,line.id,'toggle')
 assert.equal(availableStock(o,'panels'),0)
 editLink(o,line.id,'toggle')
 build(s,'solar',-54)
 assert.equal(availableStock(o,'wire'),0);assert.equal(availableStock(o,'panels'),0)
 assert.equal(layoutOrder(s,'undo',null,cam,()=>0),'')
 assert.equal(stock(o,first.id,'wire'),1);assert.equal(stock(o,second.id,'panels'),1)
 o.factory.reels=0
 assert.match(connect(o,first.id,second.id,'belt','wire'),/Blank/)
 transfer(o,second.id,'blanks',1)
 assert.equal(connect(o,first.id,second.id,'belt','wire'),'')
 const id=links(o).at(-1).id
 assert.match(editLink(o,id,'upgrade'),/Servo/)
 transfer(o,first.id,'drives',1)
 assert.equal(editLink(o,id,'upgrade'),'')
 transfer(o,hub.id,'wire',1);transfer(o,second.id,'electronics',1)
 assert.equal(editLink(o,id,'upgrade'),'')
 assert.equal(availableStock(o,'wire'),0)
 assert.equal(editLink(o,id,'remove'),'')
 assert.equal(availableStock(o,'wire'),2);assert.equal(availableStock(o,'drives'),1)
 assert.equal(availableStock(o,'blanks'),1);assert.equal(availableStock(o,'electronics'),1)
 assert.equal(connect(o,first.id,second.id,'belt','wire'),'')
 assert.equal(layoutOrder(s,'remove',{id:second.id},cam,()=>0).startsWith('Empty'),true)
 for(const k of ['blanks','panels','electronics']){const q=stock(o,second.id,k);transfer(o,second.id,k,-q);transfer(o,first.id,k,q)}
 assert.equal(layoutOrder(s,'remove',{id:second.id},cam,()=>0),'')
 assert.equal(availableStock(o,'blanks'),1)
 assert.equal(layoutOrder(s,'undo',null,cam,()=>0),'')
 assert.equal(availableStock(o,'blanks'),0)
 assert(links(o).some(e=>e.from===first.id&&e.to===second.id&&e.item==='wire'))
 assert(!stations(s,cam).find(p=>p.instance===first.id).name.includes('South'))
}
{
 const s=fresh(),o=s.o,a=build(s,'smelter',-116),b=build(s,'smelter',-92),c=build(s,'plant',-66),d=build(s,'fuelTank',-52)
 o.factory.research.alloy=true
 assert.equal(roomFor(o,d.id,'propellant'),72)
 choose(s,a,'sort');choose(s,b,'reduce')
 transfer(o,a.id,'soil',100);transfer(o,c.id,'ice',.45)
 assert.equal(connect(o,a.id,b.id,'belt','concentrate'),'')
 assert.equal(connect(o,c.id,b.id,'pipe','hydrogen'),'')
 assert.equal(connect(o,c.id,d.id,'pipe','oxygen'),'')
 tick(s,80)
 assert.equal(b.made,1)
 const amount=k=>readings(o).find(r=>r.key===k).at
 near(amount('slag')+amount('water')-o.water+amount('iron')+amount('hydrogen')+amount('oxygen'),100.45)
 near(amount('iron'),recipes.reduce.outputs.iron)
 near(amount('oxygen'),.4)
 assert(!c.vented)
}
{
 const s=fresh(),o=s.o,a=build(s,'miner',-103),b=build(s,'belt',-77),d=build(s,'warehouse',-50)
 assert.equal(connect(o,a.id,b.id,'belt','ice'),'')
 assert.equal(connect(o,b.id,d.id,'belt','ice'),'')
 tick(s,60)
 const cards=stations(s,cam),get=b=>cards.find(p=>p.instance===b.id)
 assert(!get(b).alert);assert.equal(get(b).state,'idle')
 assert.match(get(a).status,/Supply limit/)
 const link=links(o).find(e=>e.item==='ice')
 assert.equal(editLink(o,link.id,'toggle'),'')
 assert(stations(s,cam).find(p=>p.instance===b.id).alert)
}
{
 // A real v6 schema, no factory or survey fields. Imported storage stays local.
 const s=fresh(),o=s.o,b=build(s,'assembly',-96)
 o.line.product='drive';o.line.run=true;b.storage.metal=2;b.progress=.3;o.slag=120
 delete b.recipe;delete o.factory;delete o.geology
 for(const e of links(o))delete e.deck
 const data=snapshot(s,cam,1),key='selene.occupation.v6.manual',store=new Map([[key,data]])
 globalThis.localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
 const loaded=read('flow-manual')
 assert(loaded?.legacy)
 const u=loaded.sim.o.layout.items.at(-1)
 assert.equal(u.recipe,'autoDrive');assert.equal(u.storage.metal,2);assert.equal(u.progress,.3)
 assert.equal(stock(loaded.sim.o,'cut','slag'),120)
 tick(loaded.sim,65)
 assert.equal(u.storage.drives,2)
 assert(put('manual',loaded.sim,cam,2))
 assert.equal(store.get(key),data)
 const broken=JSON.parse(store.get('selene.occupation.v8.manual'))
 broken.sim.o.factory.reels=-1
 assert.throws(()=>validate(JSON.stringify(broken)))
}
console.log('Production · paid tiers and refund, crewed research, 2-cell fork, replay, MRE and iron balances, warning source and protected 2.5 copy passed')
{
 // One pre-researched factory. Only excavation can supply its parts or
 // fuel. Supply unconstrained bus power so this test isolates material flow.
 const s=fresh(),o=s.o
 for(const k of Object.keys(studies))o.factory.research[k]=true
 const grid={},units=[]
 function putUnit(id,kind,r){
  const i=units.length,b=build(s,kind,-170+32*(i%6),-174+23*Math.floor(i/6))
  units.push(b);grid[id]=b
  if(r)choose(s,b,r)
  return b
 }
 for(const r of plan().runs)putUnit(r.id,recipes[r.id].kind,r.id)
 putUnit('second','miner');putUnit('third','miner');putUnit('fourth','miner')
 putUnit('rock','warehouse');putUnit('oxygen','fuelTank');putUnit('pad','pad')
 const join=(from,to,k,mode='belt')=>assert.equal(connect(o,grid[from].id,grid[to].id,mode,k),'',from+' → '+to+' '+k)
 for(const id of ['cut','second','third','fourth'])join(id,'fuel','ice')
 join('fuel','rocket','propellant','pipe')
 join('dig','mre','soil');join('mre','oxygen','oxygen','pipe')
 for(const id of ['glass','ceramic','rock'])join('mre',id,'slag')
 for(const id of ['split','frame'])join('mre',id,'metal')
 for(const id of ['wire','drive','plates'])join('split',id,'blanks')
 for(const id of ['engine','electronics'])join('wire',id,'wire')
 for(const id of ['section','seals'])join('plates',id,'plates')
 for(const id of ['engine','section'])join('seals',id,'seals')
 for(const id of ['engine','electronics','seals'])join('ceramic',id,'ceramic')
 join('glass','electronics','glass');join('drive','engine','drives')
 join('engine','stage','engine');join('section','stage','section');join('frame','stage','frames')
 join('stage','rocket','stage');join('electronics','rocket','electronics');join('rocket','pad','rocket')
 for(let i=0;i<150&&!grid.pad.storage.rocket;i++)tick(s,10)
 console.log('Rocket delivered to pad at',Math.round(o.factory.time),'seconds')
 assert(grid.pad.storage.rocket,JSON.stringify(units.map(b=>[b.recipe||b.kind,b.why,b.storage])))
 assert.equal(o.factory.imported.electronics,undefined)
 assert.match(factoryAction(s,'qualify.'+grid.pad.id+'.flightTest'),/Ignition/)
 tick(s,2)
 const test=validate(snapshot(s,cam,0)).sim
 assert(!test.o.factory.installed.flightTest)
 tick(test,4);tick(s,4)
 assert.equal(test.o.factory.installed.flightTest,1)
 assert.equal(o.factory.installed.flightTest,1)
 assert.equal(grid.pad.storage.rocket,0)
 tick(s,690)
 assert.equal(grid.mre.why,'Full')
 assert.equal(grid.mre.limiting,'oxygen')
 const used=o.factory.used.soil
 near(used*oYield,o.factory.made.oxygen)
 near(used,o.factory.made.metal*20+o.factory.made.oxygen+o.factory.made.slag)
 console.log('From soil and ice to ground test without imports · '+o.factory.time.toFixed(1)+' s including blocked oxygen outlet')
}
