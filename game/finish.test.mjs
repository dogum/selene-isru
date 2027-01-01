import assert from 'node:assert/strict'
import * as T from 'three'
import {layoutRig} from './layout-rig.js'
import {ports} from './flow.js'
import {serviceLife} from './winter.js'
import {pressStroke} from './fabrication.js'

const gradient=()=>({addColorStop(){}})
const ctx=new Proxy({createLinearGradient:gradient,createRadialGradient:gradient,measureText:()=>({width:8})},{get:(obj,key)=>obj[key]||(()=>{})})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1.6,.08,1100)
const height=(x,z)=>.04*x-.01*z
const rig=layoutRig({scene,camera,height})
const layer=scene.getObjectByName('Player construction')
const find=name=>layer.getObjectByName(name)
const hero=kind=>layer.children.find(m=>m.name==='Layout • '+kind)
const placed=(kind,id,x,z)=>({id,kind,x,z,mobile:true,storage:{},yaw:Math.PI/2,rate:0})
const cold=placed('water','a',21,3),warm=placed('water','b',13,3)
const o={layout:{items:[],rev:0},buildings:[cold,warm],watch:{people:[{last:'b'}]},flow:{links:[]}}
Object.assign(cold,{chill:.51,hours:.8*serviceLife})
camera.position.set(25,3,9)
function draw(t){
 const snapshot=JSON.stringify(o)
 rig.update(o,t)
 assert.equal(JSON.stringify(o),snapshot)
}
draw(0)
const kits=find('Rounds • service kits'),ice=find('Frost • joint crystals')
assert.equal(kits.count,1)
assert.equal(ice.count,6) // line collar + 2 lid valves + 2 return pipes + cartridges
assert.equal(find('Frost • service couplings').count,2)
const m=new T.Matrix4(),v=new T.Vector3()
const first=()=>{
 ice.getMatrixAt(0,m)
 return m.determinant()
}
const size=first()
const port=ports(cold).find(p=>p.mode==='pipe')
assert(v.setFromMatrixPosition(m).distanceTo(new T.Vector3(port.x,height(port.x,port.z)+port.rise,port.z))<1e-5)
const pumps=layer.children.filter(m=>m.name==='Layout • water')
function shader(root){
 let result
 root.traverse(m=>{
  if(result||!m.material?.isMeshStandardMaterial)return
  const {vertexShader,fragmentShader}=T.ShaderLib.standard
  const s={vertexShader,fragmentShader,uniforms:{}}
  m.material.onBeforeCompile(s)
  if(!s.uniforms.skidFinish)return
  assert(s.fragmentShader.includes('float rime='))
  assert(s.fragmentShader.includes('#include <opaque_fragment>'))
  assert(s.vertexShader.includes('vFitting='))
  result=s.uniforms
 })
 return result
}
const a=shader(pumps[0]),b=shader(pumps[1])
assert.equal(a.skidFinish.value,b.skidFinish.value)
assert.equal(a.skidWear.value.x,.51)
assert.equal(b.skidWear.value.x,0)
assert.equal(a.skidWear.value.y,.8)
Object.assign(cold,{chill:1,frozen:true,tracing:.91,jacket:true})
o.winter={hand:{id:'a'}}
draw(1)
assert.equal(a.skidWear.value.x,1)
assert.equal(a.skidWear.value.w,1)
assert.equal(a.skidHeat.value,.91)
assert.equal(b.skidHeat.value,0)
assert(first()>size*2)
assert.equal(kits.count,2)
assert.equal(find('Frost • heated bands').count,1)
camera.position.y=120
draw(2)
assert(!kits.visible&&!ice.visible&&!find('Frost • heated bands').visible)
assert(!pumps.some(p=>p.parent))
camera.position.y=3
Object.assign(cold,{chill:0,frozen:false,tracing:0,hours:0})
draw(3)
assert(!ice.visible&&!find('Frost • heated bands').visible)
assert.equal(a.skidWear.value.x,0)
assert.equal(a.skidHeat.value,0)
rig.clear()

// Near-only hardware and live gauges. The alternate slag stacker has no
// cold-room fittings. It can replace a warehouse in the same session.
const kinds=['rack','assembly','tank','smelter','warehouse','press']
o.buildings=kinds.map((k,i)=>placed(k,'b'+i,12+(i%3)*6,4+Math.floor(i/3)*6))
o.layout.rev++
const [rack,cell,tank,smelter,warehouse,press]=o.buildings
rack.storage.ice=2.7;tank.storage.water=3;warehouse.storage.ice=4.05
cell.recipe='wire';cell.progress=.34;cell.rate=1
smelter.rate=press.rate=1
draw(0)
for(const kind of kinds.slice(0,5)){
 const fit=hero(kind).getObjectByName('Fittings • '+kind)
 assert.equal(fit.children.length,1,kind)
 assert(fit.children[0].geometry.index.count/3<3000,kind)
}
assert.equal(find('South • water level').scale.y,.5)
assert.equal(find('South • cold gauge').scale.x,.25)
assert.equal(find('Kit cassettes').scale.x,.5)
assert.equal(find('Dock • coupling').position.y,3.12)
assert(find('South • windings').visible&&!find('South • blank').visible)
assert(find('Hot tap').visible)
assert.equal(pressStroke(0),0)
assert.equal(pressStroke(.8),1)
assert.equal(pressStroke(1.6),0)
assert.equal(find('frame press').position.y,0)
cell.recipe='split';smelter.rate=0
draw(.8)
assert(find('South • blank').visible&&!find('South • windings').visible)
assert(!find('Hot tap').visible)
assert.equal(find('frame press').position.y,-.62)
warehouse.overflow={stack:true}
press.rate=0
draw(2.4)
assert(!find('Fittings • warehouse'))
assert.equal(find('frame press').position.y,0)
rig.clear()
assert.equal(kits.count+ice.count,0)
console.log('Night watch • independent frost and wear, thaw, tracing, service kits, five fitted machines, live stock and frame press')
