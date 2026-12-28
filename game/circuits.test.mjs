import assert from 'node:assert/strict'
import {initial,STEP} from './sim.js'
import {begin,operate,readyToLand,construct,land,touchdown,reclaim,survey,dispatch} from './occupation.js'
import {measure,running,setLine,undoLine,online,gaps,reseat,socket} from './circuits.js'
import {validate,snapshot} from './saves.js'
const cam={mode:'suit',rover:{x:3},getPosition:()=>[7,8]}
const save=s=>validate(snapshot(s,cam,1)).sim
const run=(s,seconds)=>{for(let i=0;i<seconds/STEP;i++)operate(s)}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' != '+b)
const s=Object.assign(initial(),{started:true,won:true,oxygen:.96})
begin(s)
const o=s.o
assert.ok(construct(s,'battery',13,-10,Math.PI/2,null,undefined,false))
assert.ok(construct(s,'water',18,8,0,null,undefined,false))
const [cell,purifier]=o.buildings
assert.equal(gaps(o).length,3)
assert.equal(gaps(save(s).o).length,3)
assert.equal(s.cap,2)
assert.ok(!readyToLand(s))
near(socket(cell,'dc').x,14.079)
near(socket(cell,'dc').z,-9.902)
const bends=[[10,-8],[6,-9]]
assert.ok(setLine(s,cell,'dc',bends))
assert.equal(s.cap,8)
assert.ok(setLine(s,purifier,'dc',[]))
run(s,35)
assert.ok(!readyToLand(s))
assert.ok(!setLine(s,purifier,'pipe',[[-28,-22]]))
assert.ok(measure(purifier,'pipe',[[11,7],[11.5,7]]).error)
assert.ok(!setLine(s,purifier,'pipe',[[NaN,2]]))
assert.ok(!setLine(s,cell,'pipe',[]))
assert.ok(setLine(s,purifier,'pipe',[[16,4],[11,3]]))
assert.ok(readyToLand(s))
const legacy=structuredClone(s)
for(const b of legacy.o.buildings)for(const k of ['dc','pipe','dcOpen','pipeOpen','previous'])delete b[k]
const migrated=save(legacy)
assert.ok(readyToLand(migrated))
assert.deepEqual(migrated.o.buildings[1].pipe,[])
assert.equal(migrated.cap,s.cap)
near(migrated.battery,s.battery)
assert.deepEqual(save(migrated),migrated)
s.battery=6
for(let i=0;i<200;i++){
 assert.ok(setLine(s,cell,'dc',cell.dc,true))
 near(s.battery+cell.held,6)
 assert.equal(s.cap,2)
 assert.equal(save(s).o.buildings[0].held,4.5)
 assert.ok(undoLine(s,cell))
 near(s.battery,6)
 assert.equal(s.cap,8)
 assert.ok(!undoLine(s,cell))
}
assert.deepEqual(cell.dc,bends)
assert.ok(land(s));touchdown(s)
assert.ok(setLine(s,purifier,'pipe',purifier.pipe,true))
const offline=save(s),unit=offline.o.buildings[1]
assert.equal(gaps(offline.o).length,1)
assert.deepEqual(unit.pipe,[[16,4],[11,3]])
const {x,z}=socket(unit,'pipe')
assert.ok(!reseat(offline,unit,'pipe',x,z+3.26))
run(offline,20)
assert.equal(offline.o.filtered,0)
near(offline.o.water,1.35-20*.00325)
const kits=offline.o.parts
assert.equal(reseat(offline,unit,'pipe',x,z+3.25),'kit')
assert.ok(online(unit))
assert.ok(!reseat(offline,unit,'pipe',x,z))
assert.ok(undoLine(offline,unit))
assert.ok(reseat(offline,unit,'pipe',x,z))
assert.equal(offline.o.parts,kits+1)
run(offline,20)
assert.ok(offline.o.filtered>0)
assert.ok(setLine(offline,unit,'dc',[],true))
const processed=offline.o.filtered
run(offline,25)
assert.equal(offline.o.filtered,processed)
assert.ok(undoLine(s,purifier))
assert.ok(construct(s,'solar',-25,-6,0))
assert.ok(construct(s,'relay',-1,14,0))
const [,,solar,relay]=o.buildings
operate(s)
near(s.gen,24)
assert.ok(setLine(s,solar,'dc',[],true))
operate(s)
near(s.gen,15)
assert.ok(undoLine(s,solar))
assert.ok(survey(o,0));assert.ok(construct(s,'well',-96,58,0))
o.manual=.5
assert.ok(dispatch(o,0))
o.leg='back';o.pending=1.25;o.freight=.3
assert.ok(setLine(s,relay,'dc',[],true))
assert.ok(!survey(o,1))
run(s,20)
near(o.freight,.3);near(o.pending,1.25);near(o.raw,0)
assert.ok(o.sites[0].stock>0)
assert.ok(undoLine(s,relay));run(s,20)
near(o.pending,0);near(o.raw,1.25);assert.equal(o.trips,1)
assert.equal(running(o,'relay'),1)
assert.ok(setLine(s,cell,'dc',[],true))
assert.ok(reclaim(s,0))
near(s.cap,2)
assert.equal(gaps(o).length,0)
assert.ok(!setLine(s,cell,'dc',[]))
console.log('Groundbreaking passed: v2 conversion, manual commissioning, reel limits, isolation ×200, EVA repair, water use, solar loss, loaded crawler hold and recovery.')

// Exercise the real Three geometry and frame hierarchy without a GPU.
// Only the texture paint calls are stubbed in this process.
const T=await import('three')
const {makeInfrastructure}=await import('./infrastructure.js')
const ctx=new Proxy({},{get:()=>()=>ctx})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
globalThis.matchMedia=()=>({matches:false})
const scene=new T.Scene()
const hardware=makeInfrastructure(scene,(x,z)=>.013*x+.024*z)
const hardwareList=[...o.buildings,cell]
for(const b of hardwareList){
 assert.ok(Number.isFinite(hardware.ghost(b.kind,b.x,b.z,b.yaw)))
 hardware.anchor(b)
}
hardware.ghost(null)
assert.ok(hardware.update(hardwareList,o.sites,0,0,o))
function inspectGeometry(){
 scene.updateMatrixWorld()
 let meshes=0
 scene.traverse(obj=>{
  if(!obj.isMesh)return
  meshes++
  assert.ok(obj.matrixWorld.elements.every(Number.isFinite))
  obj.geometry.computeBoundingSphere()
  assert.ok(Number.isFinite(obj.geometry.boundingSphere.radius))
 })
 assert.ok(meshes>20)
}
inspectGeometry()
setLine(s,purifier,'pipe',purifier.pipe,true)
hardware.update(hardwareList,o.sites,1,0,o)
inspectGeometry()
hardware.clear()
hardware.update(o.buildings,[],2,0,o)
inspectGeometry()
console.log('Three.js construction geometry passed: anchoring, cables, stakes, released hose, scene reset and rebuild.')
