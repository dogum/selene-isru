import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Mesh,BoxGeometry} from 'three'
import {openColony} from './sandbox.js'
import {motorState} from './motor-line.js'
import {stations,stationAction} from './stations.js'
import {fieldLabels} from './overview-labels.js'
import {surfacePick,alerts,cardPosition,statusText} from './surface.js'

const s=openColony(),cam={mode:'overview',rover:{x:6.7,z:12.9},getPosition:()=>[-9,11]}
motorState(s.o)
const camera=new PerspectiveCamera(45,1.6,.04,1200)
camera.position.set(0,120,0);camera.up.set(0,0,-1);camera.lookAt(0,0,0);camera.updateMatrixWorld()
const all=stations(s,cam),flat=()=>0
const pick=(x,z,list=all,touch=false)=>{
 const v=new Vector3(x,0,z).project(camera)
 return surfacePick(camera,list,flat,(v.x+1)*800,(1-v.y)*500,1600,1000,false,touch)?.id
}
for(const id of ['miner','plant','bench','built0','WT-01']){
 const item=all.find(p=>p.id===id)
 for(const touch of [true,false])assert.equal(pick(item.x,item.z,all,touch),id)
}
assert.equal(pick(-38,-24),undefined)
const hose=all.find(p=>p.id==='built2pipe')
const [[hx,hz],[tx,tz]]=hose.path
assert.equal(pick(hx*.65+tx*.35,hz*.65+tz*.35),'built2pipe')
const route={...hose,x:4,z:6,path:[[0,6],[4,6],[4,11]]}
assert.equal(pick(1,6,[route]),route.id)
assert.equal(pick(4,10,[route]),route.id)
assert.equal(pick(1,10,[route]),undefined)
const list=fieldLabels(s,cam,{items:all},7,camera,flat)
assert(list.some(a=>a.id==='WT-01'&&a.interactive))
camera.position.set(-12.7,1.7,11);camera.up.set(0,1,0);camera.lookAt(-12.7,2,0);camera.updateMatrixWorld()
const aim=h=>surfacePick(camera,all,h,800,500,1600,1000,true)
assert.equal(aim(flat).id,'miner')
const rig=new Mesh(new BoxGeometry(1,1,1))
const hit=()=>surfacePick(camera,all.filter(p=>p.id==='miner'),flat,800,500,1600,1000,true,false,{miner:rig})
rig.position.set(-12.7,2,0);rig.updateMatrixWorld()
assert.equal(hit().id,'miner')
rig.position.x+=2;rig.updateMatrixWorld()
assert(!hit(),'click through the air inside a machine bounding box')
assert.equal(aim(flat).id,'miner','reticle retains the forgiving target')
assert(!aim((x,z)=>z>5&&z<7?7:0))
assert.equal(fieldLabels(s,{...cam,mode:'suit'},{items:all,target:'miner'},16,camera,flat).find(a=>a.id==='miner').aimed,true)
const alarm=alerts()
const water=()=>stations(s,cam).filter(a=>['built2','built2pipe'].includes(a.id))
const act=label=>stationAction(s,water().find(a=>a.id==='built2').actions.find(a=>a.label===label).cmd,cam)
assert(!alarm.poll(water(),0))
act('Release hose')
assert.match(statusText(alarm.poll(water(),200)),/! Hose open/)
assert(!alarm.poll(water(),400,'built2'),'no duplicate alert for a hose and its parent')
assert(!alarm.poll(water(),12000))
act('Reconnect hose')
assert(!alarm.poll(water(),13000))
act('Release hose')
assert.equal(alarm.poll(water(),14000).id,'built2')
act('Reconnect hose')
assert(!alarm.poll(water(),15000))
for(const [x,y] of [[600,330],[1030,600],[20,520],[1330,25]]){
 const {left,top}=cardPosition(x,y,280,242,1360,735,[{left:0,top:0,right:378,bottom:140}])
 assert(left>=10&&top>=10&&left+280<=1350&&top+242<=725)
 assert(x<left||x>left+280||y<top||y>top+242)
}
console.log('Equipment rays, open ground, tall terrain, touch, hose bends, tanker labels, alert recovery and card bounds passed')

// Regression at the actual HUD boundary. The reticle is deliberately
// centred on the tank while the astronaut stands by its low hose socket.
import {interaction} from './interact.js'
import {socket,setLine} from './circuits.js'
import {factoryAction} from './factory.js'
import {initLayout,placeBuilding} from './layout.js'
import {initFlow} from './flow.js'

class Node{
 constructor(){
  this.children=[];this.style={};this.dataset={};this.classList={add(){},remove(){}}
 }
 querySelector(id){return this[id]??=new Node()}
 append(){} before(){} setAttribute(){} addEventListener(){}
 removeAttribute(){} closest(){return this}
 getBoundingClientRect(){return {left:0,top:0,right:0,bottom:0,width:0,height:0}}
 matches(){return false}
 replaceChildren(...a){this.children=a}
}
const hud={}
globalThis.document={body:new Node(),getElementById:id=>hud[id]??=new Node(),createElement:()=>new Node()}
globalThis.window={addEventListener(){}}
globalThis.innerWidth=1600
globalThis.innerHeight=1000
document.getElementById('level').parentElement=new Node()
for(const key of ['e','Enter']){
 const save=openColony(),o=save.o,b=o.buildings.find(b=>b.kind==='water')
 delete save.sandbox;delete o.free
 o.crew=0;o.landing=-1
 save.story={chapter:2,flags:{},ends:[10]}
 initLayout(o)
 initFlow(o)
 assert(setLine(save,b,'pipe',[],true))
 const {x,z}=socket(b,'pipe')
 const feet={...cam,mode:'suit',getPosition:()=>[x,z-2],syncPointer(){},
  setCenter(){assert.fail('The marker is in reach. Stay in Boots.')}}
 camera.position.set(x,1.67,z-2)
 camera.lookAt(b.x,1.65,b.z)
 camera.updateMatrixWorld()
 const world={camera,height:flat,renderer:{shadowMap:{}}}
 const control=interaction({cam:feet,world,colony:{film:()=>false,write(){}},audio:{event(){}},modal:{},notify(){},state:()=>save})
 const {items,target}=control.update(performance.now())
 assert.equal(surfacePick(camera,items,flat,800,500,1600,1000,true)?.id,'built2')
 assert.equal(target,'built2pipe')
 const text='Latch the water hose'
 assert.equal(items.find(p=>p.id==='built2').actions[0].label,text)
 assert.equal(hud['use-hint'].querySelector('span').textContent,text)
 assert.equal(hud.actions.children[0].textContent,text)
 world.buildInput={active:true}
 hud.goal.textContent='Map the deposits'
 assert.equal(control.update(performance.now()+200),null)
 assert.equal(hud.goal.textContent,text)
 world.buildInput.active=false
 control.update(performance.now()+400)
 if(key==='e')assert(control.key('e'))
 else hud.actions.children[0].onclick()
 assert(!b.pipeOpen,key+' must repair the hose')
 assert.equal(feet.mode,'suit')
}
console.log('Chapter 2 overlapping tank and hose · E and the highlighted action both latch in Boots')
{
 // The legacy shift HUD is repainted before interaction every frame.
 // A live job must win even when the belt tool owns the pointer.
 const s=openColony()
 delete s.sandbox;delete s.o.free
 initLayout(s.o);initFlow(s.o)
 s.story={chapter:4,flags:{},ends:[10,20,30]}
 const world={camera,height:flat,renderer:{shadowMap:{}},buildInput:{active:true}}
 const control=interaction({cam:{...cam,syncPointer(){}},world,colony:{film:()=>false,write(){}},audio:{event(){}},modal:{},notify(){},state:()=>s})
 for(const now of [0,50,200]){
  hud.goal.textContent='Map the deposits'
  assert.equal(control.update(now),null)
  assert.equal(hud.goal.textContent,'Lay an alloy belt')
  assert.match(hud.status.textContent,/West mill.*workshop/)
 }
}
console.log('Chapter 4 objective survives the build bar')
{
 // Select the fifth process, then the second research path. Both must
 // survive the card's live recheck and dispatch against the correct ID.
 const s=openColony(),o=s.o
 const world={camera,height:flat,renderer:{shadowMap:{}}}
 const colony={film:()=>false,write(){},action:cmd=>factoryAction(s,cmd)}
 const control=interaction({cam:{...cam,syncPointer(){}},world,colony,audio:{event(){}},modal:{},notify(){},state:()=>s})
 const place=(kind,x)=>{
  assert.equal(placeBuilding(s,{kind,x,z:35,yaw:0},cam,flat),'')
  return o.layout.items.at(-1)
 }
 Object.assign(hud.unit,{offsetWidth:292,offsetHeight:410})
 const cutter=place('assembly',-32),other=place('assembly',-18),lab=place('lab',-6)
 camera.position.set(0,120,0)
 camera.lookAt(0,0,0)
 camera.updateMatrixWorld()
 control.update(performance.now())
 function click(b,cmd){
  assert(world.selectUnit('unit'+b.id))
  const buttons=hud.orders.children
  const target=buttons.find(a=>a.dataset.cmd===cmd)
  assert(target,cmd+' is missing')
  if(cmd.endsWith('.wire'))assert(buttons.indexOf(target)>=4)
  hud.orders.onclick({target})
 }
 click(cutter,'recipe.'+cutter.id+'.split')
 click(other,'recipe.'+other.id+'.wire')
 assert.equal(cutter.recipe,'split')
 assert.equal(other.recipe,'wire')
 assert(!other.off&&!cutter.off)
 click(lab,'study.'+lab.id+'.alloy')
 assert.equal(lab.study,'alloy')
 assert(!o.factory.research.alloy,'Choosing a project without goods grants no unlock')
}
console.log('Two cell cards, fifth recipe and alternate research order dispatched on site')
