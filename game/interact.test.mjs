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
