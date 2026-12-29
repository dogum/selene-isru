import assert from 'node:assert/strict'
import {PerspectiveCamera,Ray,Vector3} from 'three'
import {buildRow,bootsSite,buildBar} from './build-bar.js'
import {catalogue,overlaps,inspect} from './layout.js'
import {authorityAction,powerObstacles} from './authority.js'
import {worksAt,worksBodies} from './works.js'
import {kitePose,kitePilot,kiteTake,kiteStep,kiteRelease} from './kite-link.js'
import {receiver} from './depot.js'

const height=()=>0
const at=(x,y,z,dx,dy,dz)=>new Ray(new Vector3(x,y,z),new Vector3(dx,dy,dz).normalize())
for(const spec of Object.values(catalogue)){
 const target=bootsSite(at(0,2,4,0,-2,-9),[0,0],spec,height)
 assert(Math.abs(target.z+5)<.01,'shoulder lens points to exact ground')
 assert(bootsSite(at(1,1.65,6,0,0,-1),[1,6],spec,height).z<6,'level gaze carries ahead')
 assert(!bootsSite(at(0,1,0,0,.8,-1),[0,0],spec,height),'sky must never place')
}
for(const [kind,spec] of Object.entries(catalogue)){
 for(const yaw of [0,Math.PI/2,Math.PI,3*Math.PI/2]){
  for(const snap of [true,false]){
   for(const [x,z] of [[65,1],[-72,-1],[1,90],[1,-66]]){
    const p={kind,x:0,z:0,yaw}
    const rows=buildRow(p,{x,z},spec,snap)
    assert(rows.length>2)
    assert.deepEqual(rows[0],p)
    for(const [i,b] of rows.entries()){
     if(i)assert(!overlaps(rows[i-1],b),kind+' has sufficient clearance')
     assert.equal(Math.abs(x)>Math.abs(z)?b.z:b.x,0)
    }
   }
  }
 }
}

// The new objects own their own colliders. The old machinery sites must
// be clear, and each camera and the flight controls must use the same pose.
{
 const mobile=(kind,x,z)=>({kind,x,z,mobile:true})
 const o={crew:2,line:{store:true},authority:{hub:true,solar:true,fission:true},
  layout:{items:[mobile('tower',-21,42),mobile('farm',0,64),mobile('reactor',70,-22),mobile('warehouse',55,55)]}}
 assert.deepEqual(powerObstacles(o),[])
 assert.deepEqual(worksBodies(o),[])
 assert.equal(worksAt(o).x,55)
 assert.equal(authorityAction({o},'view','hub').x,-21)
 assert.equal(authorityAction({o},'view','fission').z,-22)
 o.flight={origin:{x:receiver.x,z:60},t:0}
 assert.equal(kitePose(o,'kite',height).z,60)
 kiteTake(o)
 o.flight.t=4
 kitePilot(o,'kite',1,0,false,false)
 kiteStep(o,.1)
 assert.equal(o.flight.trim.x,0)
 assert(o.flight.trim.z<0)
 o.flight.t=68
 delete o.flight.trim
 assert.equal(kitePose(o,'kite',height).target.z,60)
 assert.equal(kitePose(o,'kite',height).z,60)
 kiteRelease(o)
}

// Minimal HUD boundary. Exercise the real input adapter, live checks and
// command arguments, rather than driving the layout transaction directly.
class Node {
 constructor(){
  this.dataset={}
  this.style={}
  this.classList={toggle(){},add(){},remove(){}}
  this.hidden=false
 }
 append(){}
 setAttribute(){}
 removeAttribute(){}
 getBoundingClientRect(){return {top:620}}
 querySelector(s){
  if(s==='kbd')return {outerHTML:'<kbd></kbd>'}
  if(s==='#build-row')return {children:[new Node(),new Node()]}
  return this[s]??=new Node()
 }
 querySelectorAll(){
  return Array.from(this.innerHTML.matchAll(/data-tool="(\w+)"/g),([,tool])=>{
   const b=new Node()
   b.dataset.tool=tool
   return b
  })
 }
}
globalThis.window={addEventListener(){}}
globalThis.innerWidth=1200
globalThis.innerHeight=780
globalThis.document={createElement:()=>new Node(),body:new Node(),addEventListener(){}}
let pose,why,aim,ended=0
const s={sandbox:true,o:{layout:{items:[]},buildings:[{kind:'bench',id:'shop',starter:true,x:-9,z:18,yaw:0,storage:{}}],sites:[],parts:40,components:6}}
const cam={ground:(x,y)=>({x:x/10,z:y/10}),mode:'overview',syncPointer(){},getPosition:()=>[0,0]}
const modal={open:false},world={camera:new PerspectiveCamera(42,1,.01,1000),height}
world.camera.position.y=80
world.camera.lookAt(0,0,0)
world.camera.updateMatrixWorld()
const orders=[],notices=[]
const bar=buildBar({
 cam,modal,world,colony:{film:()=>false,write(){}},state:()=>s,notify:x=>notices.push(x),
 preview(p,error){pose=p;why=error},
 aim:()=>aim,order(k,p,batch){
  orders.push([k,p,batch])
  if(k==='place')return inspect(s,p,cam,height).error
  if(k==='free')s.o.layout.freeBuild=!s.o.layout.freeBuild
  return ''
 },endBatch(){ended++}
})
const key=key=>bar.key({key,preventDefault(){}})
const pointer=(x,y,type='mouse')=>({clientX:x,clientY:y,button:0,pointerType:type,
 pointerId:27,currentTarget:{setPointerCapture(){}},preventDefault(){}})
key('b')
assert(bar.active&&world.pickerOpen)
key('1')
assert.equal(pose.kind,'battery')
key('r')
assert.equal(pose.yaw,Math.PI/2)
key('x')
bar.move(pointer(559,498))
bar.update()
assert.equal(pose.x,55.9)
assert.equal(pose.z,49.8)
key('x')
assert.equal(pose.x,56)
assert.equal(pose.z,50)
key('b')
assert(!bar.active&&!world.pickerOpen&&!pose)
bar.open('refinery')
bar.move(pointer(400,380))
bar.update()
assert.equal(why,'')
s.o.components=0
key('e')
assert.match(notices.at(-1),/frame/i)
assert.equal(orders.length,0)
s.o.components=6
bar.tap(pointer(440,390,'touch'))
assert.equal(orders.length,0,'touch aims first')
key('e')
assert.equal(orders.at(-1)[1].x,44)
bar.tap(pointer(520,390))
assert.equal(orders.at(-1)[1].x,52)
bar.down({...pointer(620,390),shiftKey:true})
bar.move(pointer(780,395))
bar.update()
bar.up(pointer(780,395))
assert.equal(ended,1)
const batch=orders.filter(([,p,b])=>b)
assert.equal(batch.length,3)
assert(batch.every(([,p])=>p.kind==='refinery'&&p.z===39))
// A bad start and a blocked middle leave independent gaps. Keep one batch
// and charge only for successful sites. The preview reflects the start lot.
s.o.layout.items.push({...batch[0][1],id:'t1'},{...batch[2][1],id:'t2'})
bar.down({...pointer(620,390),shiftKey:true})
bar.move(pointer(870,390))
bar.update()
assert.match(why,/Clear/)
const before=orders.length
bar.up(pointer(870,390))
assert.equal(ended,2)
assert.equal(orders.length-before,4)
assert.match(notices.at(-1),/2 placed · 2 skipped/)
s.o.layout.items=[]
key('u')
assert.equal(orders.at(-1)[0],'undo')
key('q')
aim={kind:'smelter',x:64,z:44,id:'u47',yaw:Math.PI/2}
bar.update()
assert.equal(why,'Copy')
key('e')
assert.equal(pose.kind,'smelter')
assert.equal(pose.yaw,aim.yaw)
key('Delete')
bar.update()
key('e')
assert.deepEqual(orders.at(-1).slice(0,2),['remove','u47'])
key('Escape')
assert(!bar.active)
cam.mode='suit'
cam.mouseLocked=true
world.camera.position.set(64,1.7,44)
world.camera.lookAt(64,1.7,40)
world.camera.updateMatrixWorld()
cam.getPosition=()=>[64,44]
bar.open('battery')
assert(pose.z<44)
const first=pose
world.camera.lookAt(70,1.7,44)
world.camera.updateMatrixWorld()
bar.update()
assert(pose.x>64)
assert.notDeepEqual(pose,first)
bar.down(pointer(0,0))
assert.equal(orders.at(-1)[1].x,pose.x)
// Suggest with the view up at the sky, then look around and walk. The
// marker stays on the suggested lot and the camera stays in boots.
cam.setCenter=()=>assert.fail('suggest on foot must not change camera')
world.camera.lookAt(64,20,44)
world.camera.updateMatrixWorld()
key('y')
const pinned=pose
assert(pinned)
world.camera.lookAt(64,1.7,40)
world.camera.updateMatrixWorld()
cam.moving=true
bar.move({...pointer(200,200),movementX:4});bar.update()
assert.deepEqual(pose,pinned)
key('y');assert.notDeepEqual(pose,pinned)
cam.moving=false
modal.open=true
bar.update()
assert(!bar.active&&!pose)
console.log('Build bar · sight, snap, rows, live cost, copy, undo, repeat, removal, touch and modal handoff passed')

// Exercise the same tap, E, tier and branch controls as a player uses.
// The mock camera uses one screen pixel per decimetre in overview.
modal.open=false
cam.mode='overview';cam.mouseLocked=false
const build=(kind,id,x,z)=>({kind,id,x,z,yaw:0,storage:{}})
s.o.layout.items=[build('miner','mine',44,24),build('plant','plant',77,24),build('belt','second',95,42)]
s.o.flow={rev:1,next:1,links:[]}
// This fixture exercises UI gestures, including tier switching, with
// costs waived. Factory accounting has independent, paid route tests.
s.o.layout.freeBuild=true
let frame
cam.setCenter=(...v)=>frame=v
const lines=s.o.flow.links
bar.route('belt','mine','plant')
const [cx,cz,span]=frame
for(const {x,z} of s.o.layout.items.slice(0,2)){
 const px=600+(x-cx)*780/span,py=390+(z-cz)*780/span
 assert(px>300&&px<1100&&py<560&&py>130,'the two machines clear the mission and construction strip')
}
assert.equal(world.routeAim.suggested,'plant')
assert(world.routeAim.path.length>=2)
assert.equal(lines.length,0)
bar.tap(pointer(630,350))
assert.equal(lines.length,0,'open ground drops a bend')
key('x')
bar.move(pointer(770,240))
bar.update()
assert.equal(world.routeAim.hover,'plant')
key('e')
assert.equal(lines.length,1)
assert.deepEqual(lines[0].points,[[63,35]])
assert.equal(lines[0].tier,2)
assert.equal(lines[0].item,'ice')
bar.tap(pointer(950,420))
assert.equal(lines.length,2,'branch from pinned output')
assert.equal(lines[1].from,'mine')
assert.equal(lines[1].to,'second')
key('x')
assert.equal(lines[1].tier,3,'upgrade existing branch')
key('e')
assert(lines[1].paused)
key('Delete')
assert.equal(lines.length,1)
key('u')
assert.equal(lines.length,1,'clear source first')
key('u')
assert.equal(lines.length,0,'undo last connection')
bar.route('belt','plant')
bar.tap(pointer(660,350))
bar.tap(pointer(550,370))
bar.tap(pointer(440,240))
assert.equal(lines[0].from,'mine','wire in reverse from the input')
assert.equal(lines[0].to,'plant')
assert.deepEqual(lines[0].points,[[55,37],[66,35]])
bar.route('power')
bar.tap(pointer(440,240))
key(']')
bar.tap(pointer(600,380))
key('[')
bar.tap(pointer(680,420))
bar.tap(pointer(770,240))
assert.equal(lines[1].mode,'power')
assert.deepEqual(lines[1].points,[[60,38,1.595],[68,42]],'height applies per bend')
bar.close()
assert.equal(world.routeAim,null)
s.story={chapter:2}
bar.route('pipe','mine')
assert(!bar.active,'no pipes before the chapter')
console.log('Lines · live route preview, bends, split, tier, undo, pause, cut, reverse, cable and chapter gating passed')
// Different copies keep their own recipes. The operator may still lay a
// line for any other compatible part before changing either machine.
{
 const {routeUI}=await import('./route-ui.js')
 const {itemName}=await import('./recipes.js')
 const a={...build('assembly','one',35,24),recipe:'split'}
 const b={...build('assembly','two',58,24),recipe:'drive'}
 const l={...build('lab','three',79,24),study:'cryo'}
 const store=build('warehouse','four',100,24)
 const s={sandbox:true,o:{layout:{items:[a,b,l,store],freeBuild:true},buildings:[],flow:{links:[],next:1,rev:1}}}
 let preview
 const ui=routeUI({world:{},cam,state:()=>s,colony:{write(){}},project:(x,z)=>[x*12,z*12,.5],notify(){},feedback:p=>preview=p})
 const hover=n=>ui.update(n.x*12,n.z*12,n)
 ui.start('beltRun',a.id);hover(b)
 assert.equal(preview.material,'Blank')
 const count=preview.options.length,all=new Set()
 for(let i=0;i<count;i++){
  all.add(preview.material)
  ui.command('rotate');hover(b)
 }
 assert.equal(preview.material,'Blank')
 assert.deepEqual(all,new Set(preview.options.map(p=>itemName(p.item))))
 ui.command('place')
 assert.equal(s.o.flow.links.at(-1).item,'blanks')
 ui.start('beltRun',store.id);hover(l)
 assert(['Glass','Wire'].includes(preview.material))
 l.study='mobility';hover(l)
 assert(['Servo','Plate'].includes(preview.material))
 ui.start('beltRun');hover(store)
 assert(preview.note.length<100)
}
console.log('Line suggestions · two independent assembly recipes, lab demand and full R cycle passed')
