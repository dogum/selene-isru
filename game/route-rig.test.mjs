import assert from 'node:assert/strict'
import * as T from 'three'
import {routeRig,profile,sample} from './route-rig.js'
import {nodes,ports,connect,editLink} from './flow.js'
import {pairs} from './route-ui.js'
import {catalogue} from './layout.js'

const height=(x,z)=>.025*x+.012*z
const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.02,1300)
const world={scene,height,camera,renderer:{shadowMap:{}}}
const rig=routeRig(world)
function all(name){return scene.getObjectByName(name)}
function finite(){
 scene.traverse(m=>{
  if(!m.isInstancedMesh)return
  for(let i=0;i<16*m.count;i++)assert(Number.isFinite(m.instanceMatrix.array[i]),m.name+' finite transform')
 })
}
{
 const path=profile([{x:0,z:0,rise:1},{x:20,z:0},{x:20,z:5,rise:1}],'belt',height)
 const a=Math.hypot(20,.29),b=Math.hypot(5,.29)
 assert(Math.abs(path.length-a-b)<1e-6)
 const p=sample(path,(a+.5*b)/path.length)
 assert(Math.abs(p.y-height(20,2.5)-.855)<1e-6,'the ramp is continuous across terrain samples')
 assert(Math.abs(p.x-20)<1e-6&&Math.abs(p.z-2.5)<1e-6,'cargo follows each bend')
 const p1=sample(path,1)
 assert(Math.abs(p1.y-height(20,5)-1)<1e-6)
 assert.equal(sample(profile([{x:0,z:0},{x:0,z:0}],'pipe',height),.1),null)
}
const node=(kind,x,z)=>({kind,x,z,id:kind,yaw:0,storage:{}})
// Rendering fixture uses free build for the tier 2 preview.
const o={layout:{freeBuild:true,items:[node('drill',0,0),node('smelter',51,0),node('plant',5,25)]},buildings:[],flow:{rev:1,next:1,links:[]}}
const drill=ports(nodes(o).find(n=>n.kind==='drill'))
const smelter=ports(nodes(o).find(n=>n.kind==='smelter'))
assert.equal(pairs(smelter,drill,'belt')[0].reverse,true)
const add=(...args)=>assert.equal(connect(o,...args),'')
add('drill','smelter','belt','soil',2,[[20,10],[38,10]])
add('plant','hub','pipe','oxygen')
add('drill','hub','power')
const [belt,pipe]=o.flow.links
belt.packets.push({qty:.5,u:.5})
pipe.packets.push({qty:.024,u:.24})
const prev=JSON.stringify(o)
assert.equal(rig.update(o),2)
assert.equal(JSON.stringify(o),prev,'the renderer cannot mutate the ledger')
assert(all('Ore').count>0)
assert(all('Lines and couplings').count>4)
assert(all('Decks and ports').count>10)
finite()
const mesh=all('Ore')
const before=mesh.instanceMatrix.array.slice(0,16)
const version=all('Decks and ports').instanceMatrix.version
rig.update(o,100)
assert.deepEqual(mesh.instanceMatrix.array.slice(0,16),before,'no phantom travel while paused')
belt.packets[0].u=.62
rig.update(o,100)
assert.notDeepEqual(mesh.instanceMatrix.array.slice(0,16),before,'packet follows simulation only')
assert.equal(version,all('Decks and ports').instanceMatrix.version,'no static re-upload')
for(const kind of Object.keys(catalogue)){
 rig.ghost({...node(kind,4,6),yaw:Math.PI/2});rig.update(o)
 const skip=kind==='well'||kind.startsWith('field')
 assert.equal(all('Route preview').visible,!skip,kind)
}
rig.ghost(null)
{
 const old=belt.item
 for(const item of ['wire','seals','drives','section','engine','stage','rocket','panels','glass','ceramic','electronics']){
  belt.item=item;rig.update(o);finite()
  if(item==='wire')assert(all('Cylindrical freight').count>=3)
 }
 belt.item=old;rig.update(o)
}
world.routeAim={mode:'belt',path:[drill[0],{x:10,z:10},smelter[0]],start:drill[0],end:smelter[0],source:'drill'}
rig.update(o)
assert(all('Route preview').count>10)
world.routeAim=null
camera.position.y=150
belt.packets=Array.from({length:4096},(_,i)=>({u:i/4096,qty:.5}))
assert.equal(rig.update(o),4097)
assert.equal(all('Ore').count,4096)
assert(all('Surface routes').children.length<=8,'bounded draw calls')
finite()
const count=all('Decks and ports').count
editLink(o,belt.id,'remove')
rig.update(o)
assert.equal(all('Ore').count,0)
assert(all('Decks and ports').count<count,'cut removes physical deck')
rig.clear()
assert(all('Surface routes').children.every(m=>m.count===0))
console.log('Surface routes · bends, directed ports, ghost models, pause, live removal and 4097 packets in bounded batches passed')

// Cross the editor boundary in both directions. Releasing one branch
// while another still feeds the bus must never create a second skid.
{
 const {initFlow,powered,pathOf}=await import('./flow.js')
 const {bindCircuit,online,path,setLine,undoLine}=await import('./circuits.js')
 const cell={...node('battery',20,7),yaw:Math.PI*.5,dc:[[26,8]]}
 const colony={layout:{items:[node('miner',40,10)]},buildings:[cell]}
 const s={o:colony,cap:8,battery:6}
 initFlow(colony)
 bindCircuit(s)
 const home=()=>colony.flow.links.find(e=>e.dc)
 const miner=()=>colony.flow.links.find(e=>e.from==='miner')
 const edit=(e,cmd)=>assert.equal(editLink(colony,e.id,cmd),'')
 assert.deepEqual(path(cell,'dc'),pathOf(colony,home()))
 edit(home(),'toggle')
 assert.equal(s.cap,2)
 assert.equal(cell.held,4.5)
 assert(!online(cell)&&!powered(colony,cell.id))
 const bends=[[19,4],[18,3]]
 assert(setLine(s,cell,'dc',bends))
 assert.equal(s.cap,8)
 assert.equal(s.battery,6)
 assert.deepEqual(home().points,bends)
 assert(undoLine(s,cell))
 assert.equal(s.cap,2)
 assert.deepEqual(home().points,[[26,8]])
 assert(home().paused)
 assert.equal(connect(colony,cell.id,'miner','power'),'')
 assert(online(cell)&&powered(colony,cell.id))
 assert.equal(s.cap,8)
 edit(home(),'remove')
 assert.equal(cell.dc,null)
 assert(online(cell),'fed by the alternate route')
 for(let i=0;i<100;i++){
  edit(miner(),'toggle')
  assert(!online(cell))
  assert.equal(s.cap,2)
  assert.equal(s.battery+cell.held,6)
  edit(miner(),'toggle')
  assert.equal(s.cap,8)
  assert.equal(s.battery,6)
 }
 assert.equal(connect(colony,'hub',cell.id,'power','power',1,bends),'')
 assert.deepEqual(cell.dc,bends.slice().reverse())
 assert.deepEqual(path(cell,'dc'),pathOf(colony,home()).reverse())
 edit(miner(),'toggle')
 assert(online(cell)&&powered(colony,cell.id))
 assert.equal(s.cap,8)
 assert.equal(s.battery,6)
}
console.log('DC compatibility · rotated terminals, reversed bends, graph isolation ×100 and redundant feed passed')
