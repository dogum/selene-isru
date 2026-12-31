import assert from 'node:assert/strict'
import {connect,initFlow,links,stepFlow,validateFlow} from './flow.js'
import {survey,routeAudit,fitNetwork,groundUtilities,waterCourse,level} from './elevation.js'
import {profile,sample} from './route-rig.js'
import {snapshot,read,put} from './saves.js'
import {openColony} from './sandbox.js'
import {catalogue} from './layout.js'

const unit=(id,x,z,yaw=0,kind='warehouse')=>({kind,id,x,z,yaw,storage:{}})
const point=([x,z,rise])=>({x,z,rise})
const flat=()=>0
const close=(a,b)=>assert(Math.abs(a-b)<1e-6,a+' ≠ '+b)
const high=deck=>Math.max(...deck.map(p=>p[2]))
const d=s=>s.deck.map(point)
const heightAt=(deck,axis,u)=>{
 for(let i=1;i<deck.length;i++){
  const p=deck[i-1],q=deck[i]
  if(p[axis]<=u&&q[axis]>=u&&q[axis]>p[axis])return p[2]+(q[2]-p[2])*(u-p[axis])/(q[axis]-p[axis])
 }
 throw Error('Missing span')
}

{
 // Dispense with cost, never with the socket, power or inventory checks.
 const [west,east,north,south]=[unit('west',35,65),unit('east',95,65),unit('north',65,35,-Math.PI/2),unit('south',65,95,-Math.PI/2)]
 const o={layout:{items:[west,east,north,south],rev:1,freeBuild:true},buildings:[]}
 initFlow(o)
 west.storage.metal=20;north.storage.frames=16
 assert.equal(connect(o,'west','east','belt','metal'),'')
 assert.equal(connect(o,'north','south','belt','frames'),'')
 const [a,b]=links(o).filter(e=>e.mode==='belt')
 const lower=heightAt(a.deck,0,65),upper=heightAt(b.deck,1,65)
 assert(lower-upper>=1.049&&upper<0,'second deck dips beneath the first with cargo')
 assert(b.length>south.z-north.z-catalogue.warehouse.w,'the dip costs travel time')
 for(const e of [a,b])close(e.length,profile(d(e),'belt',flat).length)
 for(let i=0;i<75;i++)stepFlow(o,.1)
 assert(a.packets.length&&b.packets.length)
 const cargo=JSON.stringify([a.packets,b.packets])
 // A rotated building placed after the line must clear existing cargo.
 const lab=unit('lab',82,65,Math.PI*.25,'lab')
 o.layout.items.push(lab);o.layout.rev++
 fitNetwork(o)
 assert.deepEqual(routeAudit(o),[])
 assert(high(a.deck)<=1.02,'route now goes around the lab at grade')
 assert(a.deck.some(p=>Math.abs(p[1]-65)>2))
 assert.equal(JSON.stringify([a.packets,b.packets]),cargo)
 const saved=structuredClone(o)
 validateFlow(saved)
 fitNetwork(saved)
 assert.deepEqual(saved.flow.links,o.flow.links,'crossings survive a second survey unchanged')
 for(let i=0;i<400;i++)stepFlow(o,.1)
 assert.equal(east.storage.metal,20)
 assert.equal(south.storage.frames,16)
 assert(!a.packets.length&&!b.packets.length)
}
{
 const o={layout:{items:[]},buildings:[],civil:{roads:[{track:[{x:72,z:0},{x:72,z:90}],radius:3}]}}
 for(const mode of ['pipe','belt','power']){
  const p=survey(o,mode,'a','b',[[36,40],[50,40,2.45],[92,40]])
  assert(high(p.deck)>=3.7)
  assert(heightAt(p.deck,0,69)>=3.7&&heightAt(p.deck,0,75)>=3.7)
  close(heightAt(p.deck,0,50),2.45)
  const underground=survey(o,mode,'a','b',[[36,40,-5],[92,40,-5]])
  close(high(underground.deck),-5)
  const samplePath=profile(d(p),mode,flat)
  assert(sample(samplePath,.65).y>3.45)
 }
 // A flush joint still has two endpoints for picking and station cards.
 assert.equal(survey(o,'belt','a','b',[[2,3],[2,3]]).deck.length,2)
}
{
 const o={buildings:[]}
 initFlow(o)
 assert(links(o).every(e=>high(e.deck)<=.32),'starter cables use a shared service lane at grade')
 const e=links(o)[0]
 assert.equal(connect(o,e.from,e.to,'power','power',1,[[0,2,NaN]]),'Invalid route')
}
console.log('Elevated routes · crossing belts in motion, road and roof clearances, signed stakes, length, resurvey and cargo conservation passed')

// Reproduce the *occupied* start. Its two batteries mask the straight
// service lanes, which the empty layout above doesn't exercise.
{
 const s=openColony(),o=s.o
 initFlow(o)
 assert.equal(links(o).length,12)
 for(const e of links(o)){
  assert.equal(e.mode,'power')
  assert(e.deck.every((p,i)=>p[2]===(i===0||i===e.deck.length-1?.32:level.power)),e.from+' must lay flat')
 }
 const west=links(o).find(e=>e.from==='u5')
 const east=links(o).find(e=>e.from==='u6')
 const water=o.buildings.find(n=>n.kind==='water')
 assert(waterCourse(o,water).every(v=>v[2]<.1))
 // Retain the previous west lead's orientation, raised east stake,
 // pipe cargo and cable isolation over old save conversion.
 assert.equal(connect(o,water.id,'hub','pipe','water'),'')
 const pipe=links(o).at(-1)
 pipe.packets.push({u:.31,qty:.25})
 const good=structuredClone(west.deck)
 for(const e of links(o))delete e.service
 west.paused=true;west.deck[1][2]=7.2;west.length+=8
 east.points=[[4.25,-2.4,1.595]]
 east.deck[1][2]=1.595
 const raised=structuredClone(east.deck)
 pipe.deck[1][2]=5.8
 const loaded=structuredClone(o)
 validateFlow(loaded)
 assert(groundUtilities(loaded))
 const migrated=links(loaded)
 assert.equal(west.deck[1][2],7.2,'original save intact')
 assert.deepEqual(migrated.find(e=>e.id===west.id).deck,good)
 assert(migrated.find(e=>e.id===west.id).paused)
 assert.deepEqual(migrated.find(e=>e.id===east.id).deck,raised)
 assert.deepEqual(migrated.at(-1).packets,pipe.packets)
 assert(high(migrated.at(-1).deck)<=.75)
 const json=JSON.stringify(loaded.flow)
 assert(!groundUtilities(loaded))
 assert.equal(JSON.stringify(loaded.flow),json)
 validateFlow(loaded)
 const cam={mode:'overview',getPosition:()=>[10,14],rover:{x:6,z:15}}
 const raw=snapshot(s,cam,1),key='selene.occupation.v7.manual'
 const slots=new Map([[key,raw]])
 globalThis.localStorage={getItem:k=>slots.get(k)??null,setItem:(k,v)=>slots.set(k,v)}
 const copy=read('factory-manual')
 assert(copy?.sim.sandbox)
 assert.deepEqual(copy.sim.o.flow,loaded.flow)
 assert(put('manual',copy.sim,cam,1))
 assert.deepEqual(read('manual').sim.o.flow,loaded.flow)
 assert.equal(slots.get(key),raw,'the 2.6 slot was not overwritten')
 delete globalThis.localStorage
}
{
 const reef=unit('mill',65,65,Math.PI/4,'refinery')
 const o={layout:{items:[reef],rev:1},buildings:[]}
 for(const mode of ['power','pipe']){
  const route=survey(o,mode,'a','b',[[35,65],[95,65]])
  close(high(route.deck),level[mode])
  assert(route.length>60,'route goes around the rotated building')
  for(let i=1;i<route.deck.length;i++){
   const p=route.deck[i-1],q=route.deck[i]
   for(let t=0;t<=1;t+=.01){
    const x=p[0]+t*(q[0]-p[0])-65,z=p[1]+t*(q[1]-p[1])-65
    assert(Math.abs((x-z)*Math.SQRT1_2)>3.5||Math.abs((z+x)*Math.SQRT1_2)>1.9)
   }
  }
  const road={buildings:[],civil:{roads:[{track:[{x:72,z:0},{x:72,z:90}],radius:3}]}}
  const trench=survey(road,mode,'a','b',[[35,65],[95,65]])
  assert(heightAt(trench.deck,0,72)<0)
  close(high(trench.deck),level[mode])
  const noHop=survey(o,mode,'a','b',[[35,12],[95,12]],[{mode:'belt',deck:[[60,1,.71],[60,20,.71]]}])
  close(high(noHop.deck),level[mode])
 }
}
console.log('Ground routing · twelve Open colony leads, detour around rotated casing, hand-raised stake, road sleeve and 2.6 utility migration passed')

// Use the actual player construction commands, including the lunar height
// map, rather than feeding a fabricated path to the renderer.
import {newSite} from './sandbox.js'
import {allBuildings,placeBuilding,inspect} from './layout.js'
import {elevation} from './relief.js'
import {postsOf,tidyPreview,tidyApply} from './elevation.js'
import {freshVisit} from './ridge-snapshot.js'
{
 const s=newSite('connecting-ridge',626),o=s.o
 const cam={mode:'overview',getPosition:()=>[3,4],rover:{x:22,z:16}}
 const h=(x,z)=>elevation(o.moon.site,x,z)
 const build=(kind,x,z,yaw=0)=>{
  assert.equal(placeBuilding(s,{x,z,kind,yaw},cam,h),'')
  return allBuildings(o).find(n=>n.x===x&&n.z===z)
 }
 const add=(from,to,item,points=[])=>{
  assert.equal(connect(o,from.id,to.id,'belt',item,1,points),'')
  return links(o).at(-1)
 }
 const west=build('warehouse',-30,-16),east=build('warehouse',30,-16)
 const freight=add(west,east,'metal')
 const straight=structuredClone(freight.deck)
 assert.match(inspect(s,{kind:'warehouse',x:-25.5,z:-16},cam,h).error,/socket/)
 const home=build('home',0,-16,.37)
 assert.notDeepEqual(freight.deck,straight,'a new foundation triggers a detour')
 const north=build('warehouse',-16,-37,-Math.PI/2),south=build('warehouse',-16,10,-Math.PI/2)
 const crossing=add(north,south,'kits')
 const sky=add(west,east,'wire',[[-17,-31,3.71],[17,-31,3.71]])
 const below=add(north,south,'frames',[[-10,-28,-1.06],[-10,0,-1.06]])
 assert(crossing.deck.some(p=>p[2]<0)&&below.deck.some(p=>p[2]<0))
 assert(postsOf(o,sky).some(p=>p[2]>3.5),'bridge stands on tall piers')
 assert.deepEqual(routeAudit(o),[])
 assert(routeAudit(o,()=>[]).some(f=>f.includes('unsupported')),'missing supports must fail inspection')
 const automatic=structuredClone(freight.deck)
 freight.deck=straight
 assert(routeAudit(o).some(f=>f.includes('crosses '+home.id)),'roof crossing must fail inspection')
 // Open an old untouched run alongside two player shapes. Previewing
 // cannot change the ledger or modify the slot. Applying preserves loads.
 delete freight.grounded
 freight.packets.push({qty:1,u:.49})
 freight.paused=true
 const saved=structuredClone(o.flow),plan=tidyPreview(o)
 assert.deepEqual(o.flow,saved)
 assert.equal(plan.manual,2)
 assert(plan.changes.some(c=>c.id===freight.id))
 assert(tidyApply(o,plan))
 assert(!tidyApply(o,plan),'a stale preview cannot replay')
 for(const e of [sky,below])assert.deepEqual(e,saved.links.find(l=>l.id===e.id))
 assert(freight.paused)
 assert.deepEqual(freight.packets,[{qty:1,u:.49}])
 assert.deepEqual(routeAudit(o),[])
 assert.equal(tidyPreview(o).changes.length,0)
 assert.deepEqual(freight.deck,automatic)
}
{
 const o=freshVisit().sim.o
 const belts=links(o).filter(e=>e.mode==='belt')
 assert(o.visit.avenues&&belts.length>20)
 assert.deepEqual(routeAudit(o),[],'inspect every shipped route, road crossing and support')
 assert(belts.every(e=>high(e.deck)<=1.02),'Meridian uses no overhead belts')
 assert(belts.some(e=>e.deck.some(p=>p[2]<0)),'tunnel entrances should exist in the visit')
 const pad=belts.filter(e=>e.from===o.visit.ids.dispatch&&e.to===o.visit.ids.pad)
 assert(pad.length>1&&new Set(pad.map(e=>JSON.stringify(e.deck))).size===1,'a single multi-product trunk to flight')
 console.log('Walking survey · '+links(o).length+' Meridian routes and a player camp · roof, tunnel, pier, port, hand bends, migration and cargo checks passed')
}

// The direct chord falls through both homes. Route controls must preview
// the actual alternative, including the physical tier of a shared belt.
import {routeUI} from './route-ui.js'
{
 const s=newSite('connecting-ridge',626),o=s.o
 const cam={mode:'overview',getPosition:()=>[3,4],rover:{x:22,z:16}}
 const h=(x,z)=>elevation(o.moon.site,x,z)
 for(const [x,kind] of [[-30,'warehouse'],[30,'warehouse'],[-14,'home'],[14,'home']]){
  assert.equal(placeBuilding(s,{x,z:-16,kind,yaw:0},cam,h),'')
 }
 const [a,b]=allBuildings(o)
 const world={}
 let preview
 const ui=routeUI({world,cam,state:()=>s,colony:{write(){}},project:(x,z)=>[(x+50)*12,(z+50)*12,.5],notify(){},feedback:p=>preview=p})
 const hover=()=>ui.update((b.x+50)*12,(b.z+50)*12,b)
 const command=cmd=>{ui.command(cmd);hover()}
 ui.start('beltRun',a.id)
 hover()
 command('place')
 command('rotate')
 assert.equal(preview.action,'Join belt')
 assert.match(preview.note,/Mixed belt/)
 command('snap')
 assert.equal(preview.action,'Connect','different motor tiers do not share throughput')
 command('snap');command('snap')
 command('raise')
 assert.match(preview.note,/Bridge/)
 command('lower');command('lower')
 assert.match(preview.note,/Tunnel/)
 const drawn=world.routeAim.path.map(p=>[p.x,p.z,p.rise])
 command('place')
 assert.deepEqual(links(o).at(-1).deck,drawn)
 assert.deepEqual(routeAudit(o),[])
}
console.log('Build preview · compatible mixed trunk, tier, bridge and tunnel controls matched the delivered path')
