// Two routes from the title to Orbit. Orders come from a specific card,
// never from the locator. Each pilot chooses sites on the live terrain.
// Elapsed time includes travel, radar, both landings and all speed locks.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {dockTabs} from './dock.js'
import {welcomeMarkup} from './welcome.js'
import {controls} from './view.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {initial,tick,STEP} from './sim.js'
import {ingotsDelivered} from './mid-story.js'
import {atMarker,campaign,progressStory,storyTick,issue,fieldItems,nearTarget,token,highlighted,paceGuard} from './campaign.js'
import {links,editLink} from './flow.js'
import {stationAction} from './stations.js'
import {predict} from './flight.js'
import {shipOrder,yard} from './spaceport.js'
import {factoryAction} from './factory.js'
import {allowed,visible,permitted} from './unlocks.js'
import {plans,begin,operate,land,touchdown,load,unload,distance,camp} from './occupation.js'
import {allBuildings} from './layout.js'
import {bots,dock} from './robots.js'
import {depotObstacles} from './depot-rig.js'
import {ridge} from './ridge.js'
import {launch,stocks} from './industry.js'
import {region,checkRegion} from './region.js'
import {motorState,checkMotors,districtObstacles} from './motor-line.js'
import {routePods} from './supply-routes.js'
import {checkSupply} from './supply.js'
import {snapshot,validate} from './saves.js'
import {makePilot,layBelt,buildAt,lockRadar} from './mid-story.test.mjs'

const bytes=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
function journey(variant){
const height=terrainWorks(terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis))
const world={camera:new T.PerspectiveCamera(42,16/9,.07,1300),height,scene:new T.Scene(),
 crew:{car:new T.Group()},renderer:{shadowMap:{}},objects:Array.from({length:7},()=>({root:{visible:true}}))}
world.scene.add(world.crew.car)
const stage={},pad={firstElementChild:{style:{}}}
globalThis.innerWidth=1600
globalThis.innerHeight=900
globalThis.window={addEventListener(){}}
globalThis.document={createElement:()=>({getContext:()=>({fillText(){},fillRect(){}})}),body:{dataset:{}},addEventListener(){}}
globalThis.matchMedia=()=>({matches:false})
const cam=controls(world,k=>({stage,pad})[k],{event(){}})
const title=welcomeMarkup(null,null)
assert.match(title,/data-do="firstLight"/)
assert.match(title,/orbit/i)
assert.match(title,/data-do="visit"/)
assert.match(title,/Visit the finished colony/)
const s=campaign(initial()),pilot=makePilot(s,cam,world)
cam.spawn(true)
world.obstacles=()=>{
 const o=s.o
 if(!o)return []
 return [...districtObstacles(o),...(o.crew?[dock,...depotObstacles,[30,-23,5.5],[-9,18,3.9],...ridge.map(p=>[p.x,p.z,p.r])]:[]),
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
  ...o.sites.map(p=>[p.x,p.z,1])]
}

let active=0,fast='',walks=0,firstShadow=0,locks=0,locations=0
const goal=()=>progressStory(s,cam,world)
function advance(seconds,speed=1){
 const n=Math.round(seconds/STEP)
 for(let j=0;j<n;j++){
  if(paceGuard(s)){
   speed=1;fast=''
  }
  if(s.o?.shadow&&!s.o.cycles){
   firstShadow+=STEP
   assert.equal(speed,1)
  }
  active+=STEP/speed
  if(j%speed===0){
   if(s.o?.civil)height.bindCivil(s.o.civil)
   pilot.step(STEP)
  }
  if(!s.o)tick(s)
  world.objects[3].root.visible=s.builtB;world.objects[4].root.visible=s.builtP
  if(s.won&&!s.o){begin(s);stocks(s.o)}
  if(s.o){
   const o=s.o
   operate(s,height)
   if(o.supply?.active)routePods(o,cam.rover,cam.mode==='drive')
   if(o.landing>=0&&!o.crew){
    o.landing+=STEP
    if(o.landing>=26-1e-7){
     touchdown(s);motorState(o);bots(o);region(o);cam.home()
    }
   }
   storyTick(s,cam,world)
  }
 }
}
const adapter={
 name:'Meridian',
 pace:g=>{if(g.id!=='touchdown')fast=token(g)},
 walk(p,r){assert(cam.walkNear(p,r),'No path to '+p.name);walks++},
 native(cmd){
  const [k,arg]=cmd.split('.'),i=Number(arg),o=s.o
  assert(allowed(s,k),cmd+' is locked')
  switch(k){
   case 'recipe':case 'study':return factoryAction(s,cmd)
   case 'route':return layBelt(s,cmd,variant)
   case 'add':case 'bore':{
    const kind=k==='bore'?'well':arg
    const prior=cam.mode
    cam.survey()
    advance(1)
    buildAt(s,cam,world,kind,variant,i)
    cam.endSurvey(prior)
    break
   }
   case 'scan':lockRadar(o,i,cam);locks+=3;advance(6);break
   case 'go':pilot.go(i);break
   case 'pickup':assert(distance(cam.rover,o.sites[i])<=17&&load(o,i));break
   case 'drop':assert(distance(cam.rover,camp)<=19&&unload(o));break
   case 'land':assert(land(s));break
   case 'flight':assert(launch(o,arg));break
   case 'ship':return yard(o,o.layout.items.find(b=>b.id===arg&&b.kind==='pad'))
   default:assert.fail('Unsupported native command '+cmd)
  }
 }
}
const times=[],drags=[],seen=new Set()
const decision=Number(process.env.CAMPAIGN_DECISION||1)
assert(decision>=1&&decision<=30)
let start=0,previous=0,last='',at=0,duration=0,chapter=1,orders=0
for(let n=0;n<7500;n++){
 const g=goal()
 assert(g,'Missing objective')
 const key=token(g),ch=s.story.chapter,changed=last!==key
 if(changed){
  if(last)drags.push([last,Math.round(s.t-at),+(active-duration).toFixed(2)])
  fast='';last=key;at=s.t;duration=active
  if(ch!==chapter){
   times.push([chapter,Math.round(s.t-previous),+(active-start).toFixed(2),orders])
   assert(orders>0)
   previous=s.t;start=active;orders=0
   assert.equal(ch,chapter+1)
   chapter=ch
   const save=validate(snapshot(s,cam,-1))
   assert.equal(save.sim.story.chapter,ch)
   if(ch===3){
    assert.equal(s.o.buildings.some(b=>b.kind==='battery'),!variant)
    assert.equal(s.o.buildings.some(b=>b.kind==='solar'),!!variant)
   }
   if(ch===4){
    assert(s.o.trips>=2,'Dispatch alone is not a working route')
    if(cam.mode==='drive')cam.home()
   }
   if(ch===6){
    assert(s.o.factory.made.drives>=1,'No servo made for the fuel cell')
    for(const recipe of ['split','drive'])
     assert(save.sim.o.layout.items.some(b=>b.kind==='assembly'&&b.recipe===recipe&&!b.off),'Missing '+recipe+' cell in save')
   }
   if(ch===7)assert(save.sim.o.factory.research[variant?'alloy':'salvage'])
   if(ch===5){
    assert(ingotsDelivered(s.o)>=3&&s.o.built>=3,'First frame alone is not a working line')
    assert.equal(ingotsDelivered(save.sim.o),ingotsDelivered(s.o))
   }
  }
  if(process.env.CAMPAIGN_TRACE)console.log(ch,Math.round(s.t),Math.round(active),key,g.why)
  if(ch===8)break
  assert.equal(allowed(s,'quarry'),ch>=4)
  assert.equal(allowed(s,'arrival'),ch>=7)
  assert.equal(allowed(s,'map'),ch>=3)
  assert.equal(allowed(s,'rates'),ch>=4)
  assert.equal(visible(s,'seam0'),ch>=4)
  assert.equal(permitted(s,'prospect.7',g,cam,{}),ch>=4)
  assert.equal(visible(s,'port'),ch>=5)
  assert.equal(visible(s,'annex'),ch>=6)
  const tabs=dockTabs('grid',!!s.o?.crew,s).map(a=>a.id)
  assert.equal(tabs.includes('arrival'),ch>=7)
  assert.equal(tabs.includes('night'),ch>=6)
  if(ch===2)assert.deepEqual(tabs,s.o.crew?['grid','lines','desk']:['grid','lines'])
  if(ch===1)assert.deepEqual(tabs,[])
 }
 if(s.t-at>=600&&process.env.CAMPAIGN_TRACE){const u=s.o.motors?.units.utility;console.log({mode:u?.mode,goods:u?.goods,trip:u?.trip,problem:u?.hold,at:u?.leg,crates:s.o.crates,stock:s.o.depot?.stock,power:s.gen,load:s.draw,fuel:s.o.fuel,parts:s.o.parts})}
 assert(s.t-at<600,'No progress · '+key+' '+g.why)
 if(cam.hiking){advance(.25);continue}
 if(g.cmd==='pace'&&paceGuard(s)||g.id==='touchdown'||g.cmd?.startsWith('manual.')){advance(.25);continue}
 if(fast===key){advance(1,4);continue}
 const cards=fieldItems(s,cam,world,g)
 const p=cards.find(a=>a.id===g.target)
 assert(p,'Target hidden · '+key)
 for(const a of cards){
  assert(visible(s,a.id))
  assert(!/^(copy|remove)\./.test(a.actions[0]?.cmd),a.name+' offered editing as the primary order')
  for(const b of a.actions)assert(b.cmd===key||permitted(s,b.cmd,g,cam,a),'Locked action '+b.cmd)
 }
 assert.equal(p.actions[0]?.cmd,key)
 const local=nearTarget(g,p,cam)
 if(!s.started){
  assert(active<10,'Opening took more than ten seconds.')
  assert.equal(g.target,'miner')
  assert(local,'Opening requires a walk')
 }
 // Pressing Enter over and over can only find this card. Prove it
 // explicitly at the first post-training decision before building anything.
 const act=cmd=>issue(s,cam,world,cmd,adapter)
 const locate=id=>{assert.equal(id,p.id);locations++}
 if(ch===2&&g.id==='reserve'&&!locations){
  for(let j=0;j<100;j++){
   highlighted(s,goal(),act,locate,p,cam)
  }
  assert.equal(token(goal()),key)
  assert.equal(s.o.buildings.length,0)
  assert.equal(s.o.crew,0)
  assert.equal(locations,100)
 }else if(ch>1&&!atMarker(g,p,cam))highlighted(s,g,()=>assert.fail('Locator issued a command'),locate,p,cam)
 if(g.id.startsWith('seal')&&p.parent){
  const tank=cards.find(a=>a.id===p.parent)
  assert.equal(tank.actions[0].cmd,key,'The tank and hose must offer the same repair before Copy')
  assert.equal(tank.actions[0].label,p.actions[0].label)
  if(local){
   assert(atMarker(g,p,cam))
   assert.equal(p.actions[0].label,g.label)
   assert.equal(highlighted(s,g,cmd=>cmd,()=>assert.fail('At hose but still locating'),p,cam),key)
  }
 }
 const solar=variant&&g.id==='reserve'
 if(solar)assert(p.actions.some(a=>a.cmd==='add.solar'))
 const alternate=variant&&g.id==='chooseStudy'?g.cmd.replace('.salvage','.alloy'):''
 if(alternate)assert(p.actions.some(a=>a.cmd===alternate),'Missing alternative research order on lab')
 const result=alternate?adapter.native(alternate):solar?adapter.native('add.solar'):ch===1||atMarker(g,p,cam)?highlighted(s,g,act,locate,p,cam):act(p.actions[0].cmd)
 if(g.id==='cut')assert.equal(issue(s,cam,world,key,adapter),'Assignment changed.')
 if(g.id==='carry'&&local){
  assert(s.story.flags.carry&&!s.builtB&&!s.builtP)
  const next=goal()
  let foot=false
  issue(s,cam,world,token(next),{walk(){foot=true}})
  assert(foot&&s.story.flags.carry&&s.buffer===0,'Standing still cannot start the plant')
 }
 assert(!/Station unavailable|Assignment changed|No path/.test(result||''),key+' '+result)
 if(!local)assert(cam.hiking,'Remote use bypassed the first walk')
 else {seen.add(g.id);orders++}
 advance(local?decision:.25)
}

assert.equal(s.story.chapter,8,'Campaign did not finish')
const o=s.o
assert(firstShadow>=75.9&&firstShadow<76.1,'First night lasted '+firstShadow)
assert.equal(locks,3)
assert(locations>100)
assert(walks>=5&&s.story.ends.length===7)
for(const id of ['cut','feed','pipe','belt','bore','load','deposit','delegate','run1','smelt','press','alloyOrder','beltRoute','addsplit','adddrive','setdrive','chooseStudy','ignite','dedication','road','ternOrder'])assert(seen.has(id),id)
assert(o.manual>=.45&&o.route>=0&&o.trips>=2&&cam.rover.km>.18)
assert(o.quarry.used>=160&&o.slag>=120&&o.built>=3)
assert(o.spent>=9&&o.flights&&o.crew===4&&o.cell.badge&&o.cell.name==='Meridian')
assert(s.story.flags.darkFactory&&o.region.watch.wins>0)
assert(o.authority.generated>0&&(o.authority.delivered>0||variant&&o.authority.bank>0),'No active second feed')
assert(o.region.districts.filter(d=>d.produced>0).length>=2)
assert(o.civil.roads.length&&o.motors.tipped>0&&o.supply.delivered>0&&o.depot.received>=2)
checkMotors(o);checkRegion(o);checkSupply(o)
assert.equal(o.blackouts,0)
// Chapter 8 is a result, not an auto-complete button. Both pilots must
// see the designer on their actual pad. Fly the first layout through the
// full supply chain, ballast flight, second build and crewed ascent.
const open=goal()
assert.equal(open.id,'orbit')
const padId=open.cmd.split('.')[1]
const port=o.layout.items.find(b=>b.kind==='pad'&&b.id===padId)
assert(port&&open.cmd==='ship.'+port.id)
assert.equal(fieldItems(s,cam,world,open).find(p=>p.objective).actions[0].label,'Ship designer')
assert.equal(issue(s,cam,world,token(open),adapter),port.ship)
if(!variant){
 const ship=(...args)=>shipOrder(o,padId,...args)
 const card=cmd=>{
  const shown=fieldItems(s,cam,world,goal()).some(p=>p.actions.some(a=>a.cmd===cmd))
  assert(shown,cmd+' unavailable')
  return stationAction(s,cmd,cam)
 }
 // Save the new face's alloy for launch hardware instead of feeding
 // every ingot into the chapter-four servo line.
 const belt=links(o).find(e=>e.from==='cut'&&e.item==='metal')
 assert(belt&&!belt.paused)
 assert.equal(editLink(o,belt.id,'toggle'),'')
 if(!o.quarry.bank&&!o.quarry.job&&!o.quarry.atMill)assert.match(card('site:recut'),/extended/)
 if(!o.quarry.auto)assert.match(card('site:mill:repeat'),/enabled/)
 let cargoSeen=false,poweredClimb=false
 for(const crew of [false,true]){
  const before=o.factory.made.stage||0
  ship('stack','truck')
  const a=port.ship
  assert(a.order&&a.dispatch)
  const start=s.t
  while(a.progress<1&&s.t-start<3000){
   advance(1,4)
   if(a.truck?.load.stage&&!cargoSeen){
    const loaded=validate(snapshot(s,cam,-1)).sim
    const pallet=loaded.o.layout.items.find(b=>b.id===padId).ship.truck
    assert.deepEqual(pallet.load,a.truck.load)
    cargoSeen=true
   }
  }
  assert.equal(a.progress,1,'Pad stalled · '+a.note)
  assert(o.factory.made.stage>before&&o.factory.research.flight)
  assert.equal(goal().cmd,open.cmd,'An assembled rocket is not orbit')
  if(!crew){
   ship('launch','crew')
   assert(!a.crew&&a.countdown==null,'A new design cannot take crew')
  }
  ship('launch',crew?'crew':'proof')
  assert(a.countdown>0&&a.crew===crew)
  const liftoff=s.t
  while(s.t-liftoff<450&&(!a.flight||a.flight.phase==='ascent')){
   advance(.25)
   if(!crew&&!poweredClimb&&a.flight?.alt>=25){
    assert(a.flight.slew,'A first flight needs a pitch-over order')
    ship('fly','auto')
    assert(a.flight.auto&&!a.flight.slew)
    poweredClimb=true
   }
  }
  const f=a.flight
  assert.equal(f.phase,'orbit',f.why)
  assert(f.peri>=10000&&f.apo<200000&&f.vx>1400)
  assert(Math.abs(f.fuel-predict(a.design).reserve)<.5,'Guidance did not deliver the forecast reserve')
  assert.equal(o.space.crewOrbit,Number(crew))
  assert.equal(o.space.orbits,crew?2:1)
  assert.equal(o.space.proofs.length,1)
  assert.equal(validate(snapshot(s,cam,-1)).sim.o.space.crewOrbit,Number(crew))
  console.log(crew?'Crew':'Ballast','· factory',Math.round(liftoff-start),'s · launch',Math.round(s.t-liftoff),'s · periapsis',Math.round(f.peri),'m · reserve',f.fuel.toFixed(2),'kg')
  if(!crew){
   assert.equal(goal().cmd,open.cmd,'Ballast does not win the campaign')
   ship('release')
   assert(!a.flight)
  }
 }
 assert(cargoSeen&&poweredClimb)
 assert(o.factory.made.engine>=2&&o.factory.made.section>=6&&o.factory.made.electronics>=2)
 assert.equal(o.blackouts,0)
 // Continue without touching the other slot's Open colony settlement.
 const end=goal()
 assert.equal(end.id,'orbit')
 assert.equal(fieldItems(s,cam,world,end).find(p=>p.objective).actions[0].label,'Keep building')
 assert.match(issue(s,cam,world,token(end),adapter),/Free play/)
 assert(o.free&&!s.story&&!s.sandbox&&s.o===o)
}
console.log(variant?'West solar':'Storage skid','· Chapter, simulated s, elapsed s (4× tracking), actions',times)
console.log('Longest intervals between objectives',drags.sort((a,b)=>b[2]-a[2]).slice(0,6))

return allBuildings(o)
}
const first=journey(0),second=journey(1)
for(const kind of ['water','relay','refinery','pad','cell','annex','farm','assembly','lab']){
 const a=first.find(b=>b.kind===kind),b=second.find(b=>b.kind===kind)
 assert(a&&b&&Math.hypot(a.x-b.x,a.z-b.z)>3,'Both pilots used the same '+kind+' site')
}
