import assert from 'node:assert/strict'
import * as T from 'three'
import {spaceRig} from './outpost.js'
import {makeInfrastructure} from './infrastructure.js'
import {port,flightPose} from './industry.js'

// Use the live batched objects, including moving parts. Only labels need a
// canvas stub. No GPU, wall clock, or generated fixtures required.
const ctx=new Proxy({},{get:()=>()=>ctx})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(), height=(x,z)=>.021*x+.044*z
const hardware=makeInfrastructure(scene,height)
const flight=spaceRig({scene,height})
const o={
 crew:2,refinery:true,pad:true,water:1,waterCap:4,sites:[{stock:6}],
 buildings:[{kind:'water',x:4,z:11},{kind:'well',x:-95,z:53,site:0}],
 crates:2,exported:1,crate:.6
}
const get=name=>asserted(scene.getObjectByName(name),name)
function asserted(item,name){assert.ok(item,name);return item}
function render(t){
 const before=JSON.stringify(o)
 hardware.update(o.buildings,[],t,0,o)
 flight(o)
 assert.equal(JSON.stringify(o),before)
 scene.updateMatrixWorld()
 scene.traverse(m=>assert.ok(m.matrixWorld.elements.every(Number.isFinite),m.name))
}
render(0)
assert.equal(get('water level').scale.x,.25)
assert.equal(get('cargo0').scale.y,1)
assert.equal(get('cargo1').scale.y,.5)
assert.equal(get('cargo2').visible,false)
const y=get('frame press').position.y
assert.equal(get('frame').visible,false)
assert.equal(get('Engine plumes').visible,false)
const auger=get('auger')
render(20)
assert.equal(auger.rotation.y,0)
o.sites[0].stock=3.3;o.casting=.5;o.water=3;o.exported=2;o.flight={id:'feed',t:1}
render(21)
assert.equal(auger.rotation.y,-3.4)
assert.equal(get('water level').scale.x,.75)
assert.equal(get('cargo0').scale.y,.5)
assert.equal(get('cargo1').visible,false)
assert.equal(get('frame').visible,true)
assert.ok(get('frame press').position.y<y-.3)
const ship=get('Kite'),plumes=get('Engine plumes')
assert.equal(ship.position.x,flightPose(1,height).x)
assert.equal(plumes.visible,true)
assert.equal(plumes.children.length,2)
for(const m of plumes.children){
 const {color,position}=m.geometry.attributes
 assert.equal(color.itemSize,4)
 assert.ok(color.getW(0)>.7&&color.getW(position.count-1)<.001)
}
for(const object of [ship,get('Cryogenic skid'),get('Cargo pad')]){
 assert.ok(object.children.filter(m=>m.isMesh).length<=5,'Fixed equipment should be merged by material')
}
o.flight.t=3
render(23)
assert.equal(plumes.visible,false)
o.flight.t=34
render(54)
assert.equal(ship.visible,true)
assert.equal(ship.position.x,151)
assert.equal(ship.position.z,-145)
assert.equal(ship.position.y,height(151,-145)+1.56)
o.flight.t=67
render(87)
assert.equal(ship.visible,true)
assert.equal(plumes.visible,true)
o.flight=null;o.casting=0
render(88)
assert.equal(plumes.visible,false)
assert.equal(get('frame press').position.y,y)
console.log('Equipment • gauges, full-buffer drill, moving press, exported stock, batched hardware and four-engine flight cycle passed.')
