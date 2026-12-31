import assert from 'node:assert/strict'
import * as T from 'three'
import {makeShip,launchRig} from './launch-rig.js'
import {normalize,startFlight,stepFlight} from './flight.js'

const plain=makeShip(normalize({cabin:false,guidance:false,legs:false,tanks:2}))
const loaded=makeShip(normalize({engines:4,stages:2,tanks:12,cargo:10}))
assert.ok(plain.height<loaded.height&&loaded.upperBase>0)
loaded.pose(1,false,{stage:1,t:0},1,0)
const lower=loaded.root.getObjectByName('Main stage')
const upper=loaded.root.getObjectByName('Upper stage')
const hot=m=>m.getObjectByName('Vacuum exhaust').visible
assert.ok(hot(lower)&&!hot(upper))
loaded.pose(1,false,{stage:2,t:100},.5,15)
assert.ok(!hot(lower)&&hot(upper))
loaded.pose(1,false,{stage:2,t:106},.5,16)
assert.equal(lower.visible,false)
assert.equal(upper.position.y,-loaded.upperBase)
plain.dispose();loaded.dispose()

const scene=new T.Scene(),camera=new T.PerspectiveCamera(43,1407/871,.07,1300)
camera.position.set(2.5,26,3.7)
camera.lookAt(0,0,0);camera.updateMatrixWorld()
const original=camera.clone()
const rig=launchRig({scene,camera,height:(x,z)=>.0001*(x-z),renderer:{shadowMap:{}}})
const get=name=>scene.getObjectByName(name)
const kite=new T.Group();kite.position.set(58,1.6,-10);kite.name='Kite';scene.add(kite)
const pad=(id,x)=>({kind:'pad',id,x,z:-10,ship:{design:normalize({}),progress:0,countdown:null}})
const b=pad('a',58),c=pad('b',-50),o={layout:{items:[b,c]},space:{craters:[]}}
let t=0
function shot(mode){
 const stock=JSON.stringify(o)
 rig.update(o,++t,b.id,mode)
 scene.updateMatrixWorld()
 assert.deepEqual(JSON.stringify(o),stock)
 for(const x of [...camera.matrixWorld.elements,...camera.projectionMatrix.elements])assert.ok(Number.isFinite(x))
 scene.traverse(g=>{
  assert.ok(g.matrixWorld.elements.every(Number.isFinite),g.name)
 })
}
function end(){
 rig.restore()
 assert.equal(kite.visible,true)
 assert.deepEqual(camera.position,original.position)
 assert.deepEqual(camera.quaternion.toArray(),original.quaternion.toArray())
 assert.deepEqual(camera.projectionMatrix,original.projectionMatrix)
}
shot('design')
assert.equal(kite.visible,false)
const stack=get('Selene • orbital stack'),aim=new T.Vector3(58,3,-10).project(camera)
assert.ok(aim.x<-.2&&aim.x>-.55)
assert.ok(stack.getObjectByName('Thrust frame').children[0].material.isShaderMaterial)
end()
b.ship.progress=.49
b.ship.truck={x:12,z:-24,yaw:.7,load:{metal:4}}
c.ship.progress=1;c.ship.stand=2
shot('')
assert.equal(stack.getObjectByName('Pressure cabin').visible,false)
assert.ok(get('Pad • orbital freight').visible)
assert.equal(camera.position.y,original.position.y)
assert.equal(get('Launch complex b').getObjectByName('Vacuum exhaust').visible,true)
end()
b.ship.progress=1
const f=b.ship.flight=startFlight(b.ship.design)
shot('pad');assert.ok(get('Vacuum exhaust').visible);end()
shot('hab')
assert.ok(get('Hab 01 • observation port').visible)
assert.ok(camera.position.distanceTo(new T.Vector3(16.06,2.67,-.47))<1e-6)
end()
assert.equal(get('Hab 01 • observation port').visible,false)
stepFlight(f,12)
shot('cab');assert.ok(get('Capsule • flight deck').visible);assert.equal(stack.visible,false);end()
assert.ok(!get('Capsule • flight deck').visible)
for(let i=0;i<500&&f.phase==='ascent';i++)stepFlight(f,1)
assert.equal(f.phase,'orbit')
shot('chase')
assert.ok(get('Moon • horizon').visible)
assert.ok(camera.position.distanceTo(stack.position)<30)
assert.ok(stack.visible)
assert.ok(get('Moon • horizon').material.uniforms.foot.value.y>10000)
end()
shot('hab')
assert.equal(get('Hab 01 • observation port').visible,false)
assert.ok(camera.position.distanceTo(stack.position)<30)
end()
// A two-axis approach puts the marker and the banking ship on different
// parts of the same graded surface. The under-nose optic sees the cue.
const preview={x:5,z:-18,ground:-1.595+.0023,hazard:'Steep ground'}
const final=b.ship.flight={...f,phase:'descent',coast:0,terminal:true,origin:1.6018,preview,acc:0,
 x:7,z:-15,alt:15,agl:16.59,pitch:78,pitchRate:0,roll:12,rollRate:0}
shot('cab')
const ring=get('Touchdown projection'),screen=ring.position.clone().project(camera)
assert.ok(ring.visible&&Math.abs(screen.x)<1&&Math.abs(screen.y)<1&&screen.z<1)
assert.equal(ring.children[0].material.color.getHex(),0xff9449)
assert.ok(ring.position.distanceTo(new T.Vector3(63,.1291,-28))<1e-5)
assert.ok(stack.position.distanceTo(new T.Vector3(65,16.6018,-25))<1e-5)
const bank=12*Math.PI/180
const axis=new T.Vector3(0,1,0).applyQuaternion(stack.quaternion)
assert.ok(Math.abs(axis.z-Math.sin(bank))<1e-6&&Math.abs(axis.x-Math.cos(bank)*Math.sin(bank))<1e-6)
end()
assert.ok(!ring.visible)
final.preview.hazard=''
shot('chase')
assert.equal(ring.children[0].material.color.getHex(),0x69fff1)
end()
const hit=b.ship.flight=startFlight({...b.ship.design,offset:1})
shot('chase');end()
for(let i=0;i<30&&hit.phase!=='failed';i++)stepFlight(hit,1)
assert.equal(hit.reason,'tip')
b.ship.wreck={x:b.x+hit.x,z:b.z,salvage:3}
o.space.craters.push({x:b.x+hit.x,z:b.z})
shot('chase')
assert.ok(get('Impact scar').visible&&get('Recovery • wreckage').visible)
assert.ok(get('Exhaust wash').visible)
end()
o.layout.items=[]
shot('')
assert.equal(get('Recovery • wreckage'),undefined)
assert.ok(get('Impact scar'))
end()
rig.update(null,100)
assert.equal(get('Impact scar'),undefined)
console.log('Launch rig • independent pads, assembly, stage separation, cameras, orbit, impact and cleanup')
