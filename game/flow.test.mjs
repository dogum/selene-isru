import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {operate} from './occupation.js'
import {placeBuilding,initLayout,primary} from './layout.js'
import {stations} from './stations.js'
import {nodes,links,initFlow,connect,editLink,stock,powered,transfer,attached,stepFlow,ports} from './flow.js'
import {snapshot,validate,read,put} from './saves.js'
import {workshops} from './layout-flow.js'
const cam={mode:'overview',getPosition:()=>[10,14],rover:{x:6,z:15}}
const close=(a,b)=>assert(Math.abs(a-b)<1e-8,a+' ≠ '+b)
const tick=(o,n=1)=>{for(let i=0;i<n;i++)stepFlow(o,.1)}
const build=(s,kind,x,z)=>{
 const msg=placeBuilding(s,{kind,x,z},cam,()=>0)
 assert.equal(msg,'',kind+' '+x+', '+z+' '+msg)
 return s.o.layout.items.at(-1)
}
function fresh(){
 const s=openColony()
 initLayout(s.o).freeBuild=true;initFlow(s.o)
 return s
}
const add=(o,...args)=>{assert.equal(connect(o,...args),'');return links(o).at(-1)}
const wire=(o,b)=>{if(!powered(o,b.id))add(o,b.id,'hub','power')}
const count=(o,k)=>nodes(o).reduce((v,n)=>v+(n.id==='cut'&&k!=='metal'?0:stock(o,n.id,k)),0)+
 links(o).reduce((v,e)=>v+(e.item===k?e.packets.reduce((x,p)=>x+p.qty,0):0),0)
{
 const s=fresh(),o=s.o,a=build(s,'miner',-115,-102),b=build(s,'belt',-64,-102),store=build(s,'warehouse',-30,-102)
 for(const n of [a,b,store])wire(o,n)
 const initial=o.raw
 for(let i=0;i<1800;i++)operate(s)
 close(o.raw,initial);close(a.storage.ice,.225);assert(!b.storage.ice)
 const first=add(o,a.id,b.id,'belt','ice'),last=add(o,b.id,store.id,'belt','ice')
 for(let i=0;i<60;i++)operate(s)
 assert(first.packets.length>0);assert.equal(last.delivered,0)
 editLink(o,first.id,'toggle')
 const stopped=JSON.stringify(first.packets)
 for(let i=0;i<1200;i++)operate(s)
 assert.equal(JSON.stringify(first.packets),stopped)
 const cards=stations(s,cam,{height:()=>0})
 for(const n of [a,b]){
  const p=cards.find(p=>p.instance===n.id)
  assert.match(p.status,/disconnected/);assert.equal(p.actions[0].cmd,'edit.'+first.id+'.toggle')
 }
 editLink(o,first.id,'toggle')
 for(let i=0;i<2800;i++)operate(s)
 assert(last.delivered>0&&store.storage.ice>0);close(count(o,'ice'),initial+a.made*.045)
 const before=count(o,'ice')
 editLink(o,first.id,'remove');close(count(o,'ice'),before)
 const broken=stations(s,cam,{height:()=>0})
 for(const n of [a,b]){
  const p=broken.find(p=>p.instance===n.id)
  assert.match(p.status,/Missing ice belt/)
  assert.equal(p.actions[0].cmd,'edit.'+first.id+'.mend')
 }
 assert.equal(editLink(o,first.id,'mend'),'')
 assert(links(o).some(e=>e.from===a.id&&e.to===b.id&&e.item==='ice'))
 close(count(o,'ice'),before)
 const cable=attached(o,a.id).find(e=>e.mode==='power')
 editLink(o,cable.id,'toggle')
 assert(!powered(o,a.id))
 operate(s);assert.equal(a.why,'No power')
 const lead=attached(o,primary(o,'miner').id)[0]
 editLink(o,lead.id,'toggle');o.airCall=true
 operate(s);assert.equal(s.dig,0)
}
{
 const s=fresh(),o=s.o
 const a=build(s,'drill',-103,-101),b=build(s,'smelter',-53,-105),c=build(s,'smelter',-68,-120),d=build(s,'warehouse',-22,-103)
 for(const n of [a,b,c,d])wire(o,n)
 add(o,a.id,b.id,'belt','soil');add(o,a.id,c.id,'belt','soil')
 add(o,b.id,d.id,'belt','metal',3);add(o,c.id,d.id,'belt','metal',2)
 transfer(o,a.id,'soil',1600)
 tick(o,300)
 assert.equal(b.storage.soil,800);assert.equal(c.storage.soil,800)
 for(let i=0;i<1200;i++){workshops(s,.1,()=>1,true);stepFlow(o,.1)}
 assert(d.storage.metal>=6)
 close(1600+40*(a.made||0),count(o,'soil')+count(o,'metal')*20+count(o,'slag')+count(o,'oxygen')-(o.oxygen||0))
 const saved=snapshot(s,cam,1)
 const copy=validate(saved).sim
 for(let i=0;i<600;i++){operate(s);operate(copy)}
 assert.deepEqual(o.flow,copy.o.flow)
 assert.deepEqual(d.storage,copy.o.layout.items.at(-1).storage)
 const bad=JSON.parse(saved)
 bad.sim.o.flow.links[0].to='unknown'
 assert.throws(()=>validate(JSON.stringify(bad)),/Invalid line/)
}
{
 const s=fresh(),o=s.o
 const a=build(s,'miner',-120,-90),b=build(s,'warehouse',-30,-90)
 wire(o,a);wire(o,b)
 const e=add(o,a.id,b.id,'belt','ice')
 const plant=build(s,'refinery',-75,-88)
 wire(o,plant)
 assert(attached(o,plant.id).some(v=>v.from===a.id&&v.points.length))
 assert(ports(plant).some(v=>v.mode==='pipe'&&v.side==='out'))
 const near=build(s,'miner',-130,-126),adj=build(s,'belt',-122,-126)
 assert(links(o).some(v=>v.from===near.id&&v.to===adj.id))
 editLink(o,e.id,'upgrade');assert.equal(e.tier,2)
 editLink(o,e.id,'upgrade');assert.equal(e.tier,3)
 assert(editLink(o,e.id,'upgrade'))
}
{
 const s=fresh(),o=s.o,skid=build(s,'refinery',-41,-91),miner=build(s,'miner',-101,-91)
 miner.storage.ice=3
 delete o.flow
 const original=snapshot(s,cam,1)
 const m=new Map([['selene.occupation.v5.free',original]])
 globalThis.localStorage={getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v)}
 const {sim}=read('free')
 assert(sim.sandbox);assert(sim.o.flow.migrated>0);assert.equal(sim.o.layout.items.at(-2).id,skid.id)
 assert(links(sim.o).some(e=>e.to===skid.id&&e.item==='ice'))
 close(stock(sim.o,miner.id,'ice'),.135)
 put('free',sim,cam,1)
 assert.equal(m.get('selene.occupation.v5.free'),original)
 assert.deepEqual(read('free').sim.o.flow,sim.o.flow)
}
console.log('Physical custody · 51 m gap, blocked ends, DC isolation, splits, merges, taps, migration and exact mid-line reload passed.')

{
 // A crowded save uses real payloads, not renderer-only positions.
 const s=fresh(),o=s.o
 const routes=[]
 for(let i=0;i<40;i++){
  const a=build(s,'warehouse',-184,-172+i*8),b=build(s,'warehouse',184,-172+i*8)
  wire(o,a);wire(o,b)
  const l=add(o,a.id,b.id,'belt','ice',2)
  transfer(o,a.id,'ice',16.2)
  routes.push(l)
 }
 tick(o,430)
 const total=routes.reduce((v,e)=>v+e.packets.length,0)
 assert(total>4000,total)
 const raw=snapshot(s,cam,1),t=validate(raw).sim
 const now=performance.now()
 tick(o,400)
 const ms=(performance.now()-now)/400
 tick(t.o,400);assert.deepEqual(t.o.flow,o.flow)
 close(count(o,'ice'),40*16.2+10.2)
 console.log(total+' real parcels · '+raw.length+' save characters · '+ms.toFixed(3)+' ms / exchange on this CPU')
}
{
 const s=fresh(),o=s.o
 const a=build(s,'refinery',-95,-120)
 wire(o,a)
 transfer(o,a.id,'ice',.5)
 o.raw=0
 for(let i=0;i<120;i++)operate(s)
 const p=stations(s,cam,{height:()=>0}).find(p=>p.instance===a.id)
 assert.equal(p.state,'running')
 assert.equal(p.alert,false,'The empty header must not flag a loaded local skid')
 assert.match(p.status,/kW/)
 const drills=[build(s,'drill',-80,-115),build(s,'drill',-71,-115)]
 for(const b of drills)wire(o,b)
 workshops(s,.016,kw=>Math.min(1,3/kw),true)
 assert.deepEqual(drills.map(b=>b.kw),[1.5,1.5])
 console.log('Local alarm and shared brownout passed.')
}
