import assert from 'node:assert/strict'
import * as T from 'three'
import {watchCrew} from './residents.js'
import {flightPatch} from './launch-light.js'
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

// Keep the deck in view as the flight clears 25 m. Check the whole
// camera handoff in both orientations rather than a single frame.
for(const ratio of [1.61,.56]){
 const optic=new T.PerspectiveCamera(42,ratio,.1,7200),room=new T.Scene(),surface={scene:room,camera:optic,height:()=>0}
 const feed=launchRig(surface)
 for(const design of [normalize({cabin:false,legs:false,tanks:2,fuel:110}),normalize({}),normalize({engines:4,tanks:12})]){
  const flight=startFlight(design)
  const site={id:'p',kind:'pad',x:0,z:0,ship:{design,progress:1,flight}}
  const sim={buildings:[{kind:'home',x:30,z:80,rate:1},{kind:'home',x:15,z:-42,off:true}],layout:{items:[site]}}
  for(let i=0;i<400&&flight.alt<175;i++){
   feed.update(sim,i/10,'p','pad')
   const body=room.getObjectByName('Selene • orbital stack')
   const above=body.localToWorld(new T.Vector3(0,design.tanks*.45+(design.cabin?3.2:2),0))
   for(const point of [body.position.clone(),above]){
    point.project(optic)
    assert(Math.abs(point.y)<.9&&Math.abs(point.x)<.86,'Stack left the frame at '+flight.alt)
   }
   if(flight.alt<25){
    const deck=new T.Vector3(0,1.595,0).project(optic)
    assert(Math.abs(deck.x)<1&&Math.abs(deck.y)<1,'Deck left before tower clearance')
    const sheet=room.getObjectByName('Pad ejecta • ballistic sheet')
    assert(sheet.visible&&sheet.geometry.drawRange.count>0)
    assert(Math.abs(sheet.material.uniforms.age.value-flight.t)<1e-6)
   }
   feed.restore()
   stepFlight(flight,.1)
  }
  if(design.cabin)continue
  while(flight.phase==='ascent')stepFlight(flight,1)
  feed.update(sim,40,'p','chase')
  const lamps=room.getObjectByName('Orbital pass • settlement lights')
  assert(lamps.visible)
  assert.match(flightPatch(sim,site),/Home grid/)
  sim.buildings[0].off=true
  site.off=true
  assert.equal(flightPatch(sim,site),'')
  sim.buildings[0].off=false
  site.off=false
  assert.equal(lamps.geometry.drawRange.count,2,'Switched-off lights should disappear from orbit')
  const town=new T.Vector3().fromBufferAttribute(lamps.geometry.attributes.position,0)
  town.add(optic.position).project(optic)
  assert(Math.abs(town.x)<.9&&Math.abs(town.y)<.8)
  feed.restore()
  stepFlight(flight,160)
  feed.update(sim,200,'p','chase')
  assert(!lamps.visible,'Lights behind the horizon must disappear')
  feed.restore()
  // Temporary impulse in the operator camera is restored exactly.
  site.ship.flight=startFlight(design)
  optic.userData.suit=true
  const neutral=optic.quaternion.clone()
  feed.update(sim,1,'','')
  assert(!neutral.equals(optic.quaternion))
  feed.restore()
  assert(neutral.equals(optic.quaternion))
  surface.reducedMotion=true
  feed.update(sim,1,'','')
  assert(neutral.equals(optic.quaternion))
  feed.restore()
 }
}
console.log('Pad boom • deck clearance, ballistic sheet, suit vibration and optical horizon')


// An inspection pauses visually. Sightlines follow the vehicle. Practice
// and sheltering leave a worker's schedule and safety poses alone.
{
 const room=new T.Scene(),optic=new T.PerspectiveCamera(),suit=new T.Group()
 for(let i=0;i<6;i++){
  const joint=new T.Group(),knee=new T.Group()
  knee.add(new T.Group());joint.add(knee);suit.add(joint)
 }
 const crew=watchCrew(room,optic,()=>0,suit)
 const ship={flight:{phase:'ascent',alt:45,x:1,z:0}}
 const tech={walk:0,x:0,z:0,stride:0,role:2,yaw:0,checks:1,until:20}
 const sim={watch:{people:[tech],elapsed:0},t:10,layout:{items:[{x:18,z:8,ship}]}}
 const stock=JSON.stringify(sim)
 crew(sim)
 const helmet=room.children[0].children[1]
 assert(helmet.rotation.z<-.78)
 assert.equal(JSON.stringify(sim),stock)
 sim.storm={recall:true};sim.t+=.25
 crew(sim)
 assert(helmet.rotation.z>0)
 sim.storm.recall=false;ship.practice=true;sim.t+=.25
 crew(sim)
 assert(helmet.rotation.z>0)
}
