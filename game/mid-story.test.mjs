import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {connect,editLink,nodes,ports,links} from './flow.js'
import {factoryAction} from './factory.js'
import {itemName} from './recipes.js'
import {routeUI} from './route-ui.js'
import {cellLine,ingotsDelivered,midChapters} from './mid-story.js'
import {act,initial,tick,STEP} from './sim.js'
import {camp,plans,begin,land,touchdown,construct,operate,load,unload,distance} from './occupation.js'
import {instrument,lockReturn} from './field.js'
import {allBuildings,available,placeBuilding,suggestSite} from './layout.js'
import {stations,stationAction} from './stations.js'
import {launch} from './industry.js'
import {assign,bots,dock} from './robots.js'
import {chassis} from './rover.js'
import {depotObstacles} from './depot-rig.js'
import {ridge} from './ridge.js'
import {region} from './region.js'
import {motorState,districtObstacles} from './motor-line.js'
import {terrainHeight} from './landscape.js'

// Sweep the radar by reading its visible lock signal. A single scan request
// must never grant kits or reveal a grade. Three positive locks are required.
export function lockRadar(o,i,cam){
 assert(distance(cam.rover,o.sites[i])<=12&&!o.sites[i].scanned)
 const noop=()=>{},canvas={width:930,height:300,getContext:()=>({clearRect:noop,fillRect:noop,beginPath:noop,moveTo:noop,lineTo:noop,stroke:noop})}
 const returns=[],scan={i,level:0},kits=o.parts
 assert(lockReturn(o,scan,0,cam.rover).reason)
 assert.equal(scan.level,0)
 for(let pass=0;pass<3;pass++){
  let value=0
  while(value<=100&&!instrument(canvas,i,pass,value))value++
  assert(value>0&&value<=100)
  assert(!o.sites[i].scanned)
  assert.equal(scan.level,pass)
  assert.equal(o.parts,kits)
  if(pass===1){
   assert.match(lockReturn(o,scan,value,camp).reason,/12 m/)
   assert.equal(scan.level,pass)
  }
  const lock=lockReturn(o,scan,value,cam.rover)
  assert.equal(lock.done,pass===2,lock.reason)
  returns.push(value)
 }
 assert.equal(new Set(returns).size,3)
 assert(o.sites[i].scanned)
 assert.equal(o.parts,kits+2)
 assert.match(lockReturn(o,scan,returns.at(-1),cam.rover).reason,/Already/)
 assert.equal(o.parts,kits+2)
}
// Each pilot chooses a different patch of level ground. Use the bar's actual
// placement checks, material debits, rotation, and optional foundation search.
export function buildAt(s,cam,world,kind,variant=0,index=-1){
 assert(available(s,kind),kind+' locked in chapter '+s.story.chapter)
 const o=s.o,i=allBuildings(o).filter(b=>b.kind===kind).length
 const seeds={
  battery:[13,-10],water:[18,8],relay:[-19,10],solar:variant?[-34-i*15,-19]:[8+i*11,-36],
  refinery:[62,-31],pad:[56,-9],annex:[34,8],cell:[27,-10],
  tower:[91,65],farm:[110,83],reactor:[135,63],
  assembly:[-28+13*i,33],lab:[-27,52],drill:[-60,53],smelter:[-42,52],press:[-29,55]
 }
 const [X,Z]=kind==='well'?[o.sites[index].x,o.sites[index].z]:seeds[kind]
 const x=variant&&kind!=='well'?(kind==='solar'?X-7:-X):X
 const z=variant&&kind!=='well'?Z-13:Z
 const pose=suggestSite(s,{kind,x,z,yaw:variant*Math.PI/2},cam,world.height)
 assert(pose,'No valid place for '+kind+' with '+o.parts+' kits')
 assert.equal(placeBuilding(s,pose,cam,world.height),'',kind+' placement')
 const built=allBuildings(o).find(b=>b.kind===kind&&b.x===pose.x&&b.z===pose.z)
 assert(built,kind+' missing from the chosen pose')
 if(kind==='water'&&!o.sealTest)assert(built.pipeOpen)
 if(kind==='well')assert(o.sites[index].well,'Bore outside the chosen field')
 return built
}

// Same powered chassis and landing apron as the game. Nav orders change the
// driver's destination, never its position or the contents of its cargo bay.
export function makePilot(s,cam,world){
 if(cam.drive)return {
  go(i){
   if(cam.mode!=='drive')cam.drive()
   const {x,z}=i<0?camp:s.o.sites[i]
   cam.rover.autopilot={x,z}
  },
  step:dt=>cam.update(dt),
  stop(){cam.rover.autopilot=null}
 }
 const car=chassis(world.height)
 car.restore(cam.rover)
 cam.rover=car.s
 function go(i){
  cam.mode='drive'
  const {x,z}=i<0?camp:s.o.sites[i]
  car.s.autopilot={x,z}
 }
 function step(dt){
  if(!car.s.autopilot)return
  const o=s.o
  car.step(dt,0,0,false,world.obstacles?.()||[
   ...districtObstacles(o),dock,...depotObstacles,
   ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
   ...o.sites.map(p=>[p.x,p.z,1]),...ridge.map(p=>[p.x,p.z,p.r]),[30,-23,5.5],[-9,18,3.9]
  ])
 }
 return {go,step,stop(){car.s.autopilot=null}}
}

// Complete the same two port selections the belt preview asks for.
export function layBelt(s,cmd,bend=false){
 const o=s.o
 const [tool,mode,from,to]=cmd.split('.')
 assert.equal(tool,'route')
 assert.equal(mode,'belt')
 const source=nodes(o).find(b=>b.id===from),dest=nodes(o).find(b=>b.id===to)
 const item=source.kind==='assembly'?'blanks':'metal'
 const inlet=ports(dest).find(p=>p.mode===mode&&p.side!=='out'&&p.items.includes(item))
 assert(inlet,'No visible '+item+' inlet on '+dest.name)
 let preview
 const ui=routeUI({world:{},cam:{mode:'overview'},state:()=>s,colony:{write(){}},
  project:(x,z)=>[x*30,z*30,.5],notify(){},feedback:p=>preview=p})
 ui.start('beltRun',from,to)
 if(bend&&from==='cut'){
  ui.update(-900,480,{x:-30,z:16})
  assert.equal(preview.action,'Bend')
  ui.command('place')
 }
 const aim=()=>ui.update(inlet.x*30,inlet.z*30,inlet)
 aim()
 for(let i=0;i<preview.options.length&&preview.material!==itemName(item);i++){
  ui.command('rotate');aim()
 }
 assert.equal(preview.error,'')
 assert.equal(preview.action,'Connect')
 assert.equal(preview.material,itemName(item))
 ui.command('place')
 const lane=links(o).find(l=>l.from===from&&l.to===to&&l.item===item)
 assert(lane&&lane.delivered===0,'Laying a belt must not teleport a load')
}

export async function playMid(ctx){
 const log=[],start=ctx.s.t
 let last=''
 for(let i=0;i<2200;i++){
  const g=ctx.goal(),{chapter}=ctx.s.story
  if(chapter>5)return log
  assert(g,'Missing chapter '+chapter+' order')
  const changed=g.id!==last
  if(changed){
   last=g.id
   log.push([chapter,Math.round(ctx.s.t-start),last])
  }
  if(!g.cmd?.startsWith('manual.')&&(g.cmd!=='pace'||changed))await ctx.act(g)
  await ctx.advance(1)
 }
 assert.fail('Campaign stalled at '+last+' with '+JSON.stringify(log.slice(-6)))
}

export function middleStart(){
 const bytes=readFileSync(new URL('./dist/ground.bin',import.meta.url))
 const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
 const height=terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis)
 const s=initial(),cam={mode:'overview',getPosition:()=>[3,22]},world={height}
 const pilot=makePilot(s,cam,world)
 for(const k of ['start','belt','pipe','solar'])assert(act(s,k))
 assert(act(s,'pickup'));assert(act(s,'dock'))
 while(!s.won&&!s.lost)tick(s)
 assert(s.won)
 begin(s)
 const {o}=s
 for(const [k,x,z] of [['battery',13,-10],['water',18,8],['relay',-19,10],['solar',-29,-21]])assert(construct(s,k,x,z,0,cam.rover,height),k)
 const advance=t=>{
  for(let n=0;n<Math.round(t/STEP);n++){
   pilot.step(STEP)
   operate(s,height)
  }
 }
 advance(30)
 assert(land(s))
 advance(26)
 touchdown(s)
 bots(o);motorState(o);region(o)
 assert(assign(o,0,'kits'))
 advance(268)
 assert.equal(o.fullNights,1)
 s.story={chapter:3,flags:{}}
 function goal(){
  while(s.story.chapter<=5){
   const g=midChapters[s.story.chapter-3].goal(s,cam,world)
   if(g)return g
   s.story.chapter++
  }
 }
 function perform(g){
  const current=goal()
  assert.equal(current.id,g.id)
  assert(stations(s,cam,world).some(a=>a.id===g.target),'Missing physical target '+g.target)
  if(g.run)return g.run(s,cam,world)
  if(g.cmd.startsWith('site:'))return stationAction(s,g.cmd,cam)
  const [cmd,arg]=g.cmd.split('.')
  switch(cmd){
   case 'recipe':case 'study':return factoryAction(s,g.cmd)
   case 'route':return layBelt(s,g.cmd)
   case 'add':return buildAt(s,cam,world,arg)
   case 'bore':return buildAt(s,cam,world,'well',0,+arg)
   case 'scan':return lockRadar(o,+arg,cam)
   case 'go':return pilot.go(+arg)
   case 'pickup':assert(distance(cam.rover,o.sites[+arg])<=17);return assert(load(o,+arg))
   case 'drop':assert(distance(cam.rover,camp)<=19);return assert(unload(o))
   case 'flight':return assert(launch(o,arg))
   case 'pace':return
   default:assert.fail('Unexpected command '+g.cmd)
  }
 }
 return {s,cam,world,pilot,advance,goal,act:perform}
}
// An independent production line must also count. Start at the saved
// post-shadow boundary, earn the ice route and use the unlocked bar.
function alternateMill(){
 const ctx=middleStart(),{s,cam,world}=ctx,o=s.o
 for(let i=0;i<650&&s.story.chapter===3;i++){
  const g=ctx.goal()
  if(s.story.chapter!==3)break
  if(g.cmd!=='pace'&&!g.cmd?.startsWith('manual.'))ctx.act(g)
  ctx.advance(1)
 }
 assert.equal(s.story.chapter,4)
 for(let i=0;i<500&&o.parts<7;i++)ctx.advance(1)
 assert(o.parts>=7)
 const [drill,mill,press]=['drill','smelter','press'].map(k=>buildAt(s,cam,world,k))
 assert.equal(ctx.goal().cmd,'route.belt.'+mill.id+'.'+press.id)
 assert.equal(connect(o,mill.id,press.id,'belt','metal'),'')
 assert.equal(ctx.goal().cmd,'route.belt.'+drill.id+'.'+mill.id)
 assert.equal(connect(o,drill.id,mill.id,'belt','soil'),'')
 for(let i=0;i<700&&s.story.chapter===4;i++){
  ctx.advance(1);ctx.goal()
 }
 assert.equal(s.story.chapter,5)
 assert(!o.quarry&&ingotsDelivered(o)>=3&&o.built>=3)
 for(let i=0;i<250&&o.components<2;i++)ctx.advance(1)
 assert(o.components>=2,'Remote frames must reach construction stock')
 console.log('Independent drill → smelter → press → workshop earned Kite without West cut')
 // Branch the same smelter to two independently configured cells. The
 // guide must stay here even if the player never opens the West quarry.
 for(let i=0;i<600&&o.parts<4;i++)ctx.advance(1)
 const order=()=>cellLine(s,cam)
 const a=buildAt(s,cam,world,'assembly')
 assert.equal(order().cmd,'recipe.'+a.id+'.split')
 factoryAction(s,order().cmd)
 const b=buildAt(s,cam,world,'assembly')
 assert.equal(order().cmd,'recipe.'+b.id+'.drive')
 factoryAction(s,order().cmd)
 assert.equal(a.recipe,'split')
 assert.equal(b.recipe,'drive')
 const wire=links(o).find(l=>l.mode==='power'&&(l.from===a.id||l.to===a.id))
 assert(wire)
 assert.equal(editLink(o,wire.id,'toggle'),'')
 assert.equal(order().target,'unit'+a.id)
 assert.equal(order().cmd,'route.power.hub.'+a.id)
 assert.equal(editLink(o,wire.id,'toggle'),'')
 for(const [from,to] of [[mill,a],[a,b]]){
  const cmd=order().cmd
  assert.equal(cmd,'route.belt.'+from.id+'.'+to.id)
  layBelt(s,cmd)
  const belt=links(o).find(l=>l.from===from.id&&l.to===to.id&&l.mode==='belt')
  assert.equal(editLink(o,belt.id,'toggle'),'')
  assert.equal(order().target,'line'+belt.id)
  assert.equal(order().cmd,'edit.'+belt.id+'.toggle')
  assert.equal(editLink(o,belt.id,'toggle'),'')
 }
 for(let i=0;i<600&&!o.factory.made.drives;i++)ctx.advance(1)
 assert(o.factory.made.drives>=1&&!o.quarry,'No servo from the independent line')
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 alternateMill()
 const ctx=middleStart()
 const {s,cam,world}=ctx,o=s.o
 const crew=structuredClone(s)
 // District freight already delivered is evidence even without a bore.
 crew.o.region.received=80
 assert.equal(midChapters[0].goal(crew,cam,world),null)
 const log=await playMid(ctx)
 assert.equal(s.story.chapter,6)
 // A saved line must still be running, and three deliveries must be
 // real receipts. Isolating it should put the fix on this same belt.
 const resumed=structuredClone(s),line=links(resumed.o).find(e=>e.item==='metal')
 resumed.story.chapter=4
 const proof=()=>midChapters[1].goal(resumed,cam,world)
 assert.equal(proof(),null)
 assert.equal(editLink(resumed.o,line.id,'toggle'),'')
 assert.equal(proof().target,'line'+line.id)
 assert.equal(proof().cmd,'edit.'+line.id+'.toggle')
 assert.equal(editLink(resumed.o,line.id,'toggle'),'')
 assert.equal(proof(),null)
 resumed.o.built=2
 assert(proof(),'Two frames are insufficient')
 resumed.o.built=3;line.delivered=2
 assert(proof(),'Two successful receipts are insufficient')
 assert(o.manual>=.45&&o.route>=0&&o.trips>=2)
 assert(ingotsDelivered(o)>=3)
 assert(log.some(([ch,t,job])=>ch===4&&job==='beltRoute'))
 assert(log.some(([ch,t,job])=>ch===3&&job==='run1'))
 assert(cam.rover.km>.18)
 assert(o.quarry.used>=160&&o.slag>=120&&o.built>=3)
 assert(o.factory.made.drives>=1)
 assert(o.factory.made.blanks>=2)
 assert(o.fuel>=0&&o.refined>=9&&o.exported>=1&&o.spent===9)
 assert.equal(o.flight?.id,'spares')
 assert.equal(o.blackouts,0)
 console.log(log)
 console.log('Kite launched', {elapsed:o.t,parts:o.parts,frames:o.components,policy:o.policy,air:s.oxygen,water:o.water,trip:cam.rover.km,auto:o.quarry.auto})
}
