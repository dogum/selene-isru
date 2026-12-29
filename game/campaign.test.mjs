// One path from a fresh campaign to the Orbit invitation. We use the first
// visible action on each marked card and accept the proposed foundations.
// The clock includes travel, both landings, a second per decision and
// 12× only while following a sped-up job. This is not human reading time.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {dockTabs} from './dock.js'
import {welcomeMarkup} from './welcome.js'
import {controls} from './view.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {initial,tick,STEP} from './sim.js'
import {campaign,progressStory,storyTick,issue,fieldItems,nearTarget,token,commission} from './campaign.js'
import {allowed,visible,permitted} from './unlocks.js'
import {plans,begin,operate,construct,land,touchdown,load,unload,distance,camp} from './occupation.js'
import {constructionHold} from './live-orders.js'
import {bots,dock} from './robots.js'
import {depotObstacles} from './depot-rig.js'
import {ridge} from './ridge.js'
import {launch,stocks} from './industry.js'
import {region,checkRegion} from './region.js'
import {motorState,checkMotors,districtObstacles} from './motor-line.js'
import {routePods} from './supply-routes.js'
import {checkSupply} from './supply.js'
import {snapshot,validate} from './saves.js'
import {makePilot} from './mid-story.test.mjs'

const bytes=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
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
assert.match(title,/Open colony/)
const s=campaign(initial()),pilot=makePilot(s,cam,world)
cam.spawn(true)
world.obstacles=()=>{
 const o=s.o
 if(!o)return []
 return [...districtObstacles(o),...(o.crew?[dock,...depotObstacles,[30,-23,5.5],[-9,18,3.9],...ridge.map(p=>[p.x,p.z,p.r])]:[]),
  ...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),
  ...o.sites.map(p=>[p.x,p.z,1])]
}

let active=0,fast='',walks=0
const goal=()=>progressStory(s,cam,world)
function advance(seconds,speed=1){
 const n=Math.round(seconds/STEP)
 for(let j=0;j<n;j++){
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
 active+=n*STEP/speed
}
const adapter={
 name:'Meridian',
 pace:g=>{if(g.id!=='touchdown')fast=token(g)},
 walk(p,r){assert(cam.walkNear(p,r),'No path to '+p.name);walks++},
 native(cmd){
  const [k,arg]=cmd.split('.'),i=Number(arg),o=s.o
  assert(allowed(s,k),cmd+' is locked')
  switch(k){
   case 'add':{
    let pref={battery:[13,-10],water:[18,8],solar:[-24,-9],relay:[-19,10]}[arg]
    assert(pref)
    const prior=cam.mode
    cam.survey()
    advance(1)
    // The same golden-angle search as the Build preview, when the
    // preferred patch is steep or a worker crosses its footprint.
    for(let j=0;j<900&&constructionHold(o,arg,...pref,cam,height);j++){
     const a=j*2.39996,r=12+j%20
     pref=[Math.round(r*Math.cos(a)),Math.round(r*Math.sin(a))]
    }
    assert.equal(constructionHold(o,arg,...pref,cam,height),'',arg+' foundation blocked')
    assert(construct(s,arg,...pref,0,cam.rover,height))
    commission(s,o.buildings.at(-1))
    cam.endSurvey(prior)
    break
   }
   case 'go':pilot.go(i);break
   case 'pickup':assert(distance(cam.rover,o.sites[i])<=17&&load(o,i));break
   case 'drop':assert(distance(cam.rover,camp)<=19&&unload(o));break
   case 'land':assert(land(s));break
   case 'flight':assert(launch(o,arg));break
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
   if(ch===4&&cam.mode==='drive')cam.home()
  }
  if(process.env.CAMPAIGN_TRACE)console.log(ch,Math.round(s.t),Math.round(active),key,g.why)
  if(ch===8)break
  assert.equal(allowed(s,'quarry'),ch>=4)
  assert.equal(allowed(s,'arrival'),ch>=7)
  assert.equal(allowed(s,'map'),ch>=3)
  assert.equal(visible(s,'port'),ch>=5)
  assert.equal(visible(s,'annex'),ch>=6)
  const tabs=dockTabs('grid',!!s.o?.crew,s).map(a=>a.id)
  assert.equal(tabs.includes('arrival'),ch>=7)
  assert.equal(tabs.includes('night'),ch>=6)
  if(ch===2)assert.deepEqual(tabs,s.o.crew?['grid','lines','desk']:['grid','lines'])
  if(ch===1)assert.deepEqual(tabs,[])
 }
 assert(s.t-at<600,'No progress · '+key+' '+g.why)
 if(cam.hiking){advance(.25);continue}
 if(g.cmd==='skip'||g.id==='touchdown'||g.cmd?.startsWith('manual.')){advance(.25);continue}
 if(fast===key){advance(1,12);continue}
 const cards=fieldItems(s,cam,world,g)
 const p=cards.find(a=>a.id===g.target)
 assert(p,'Target hidden · '+key)
 for(const a of cards){
  assert(visible(s,a.id))
  for(const b of a.actions)assert(b.cmd===key||permitted(s,b.cmd,g,cam,a),'Locked action '+b.cmd)
 }
 assert.equal(p.actions[0]?.cmd,key)
 const local=nearTarget(g,p,cam)
 if(!s.started){
  assert(active<10,'Opening took more than ten seconds.')
  assert.equal(g.target,'miner')
  assert(local,'Opening requires a walk')
 }
 const result=issue(s,cam,world,p.actions[0].cmd,adapter)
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
assert(walks>=5&&s.story.ends.length===7)
for(const id of ['cut','feed','pipe','belt','bore','load','deposit','delegate','smelt','press','ignite','dedication','road','ternOrder'])assert(seen.has(id),id)
assert(o.manual>=.45&&o.route>=0&&o.trips>0&&cam.rover.km>.18)
assert(o.quarry.used>=160&&o.slag>=120&&o.built>=2)
assert(o.spent>=9&&o.flights&&o.crew===4&&o.cell.badge&&o.cell.name==='Meridian')
assert(s.story.flags.darkFactory&&o.region.watch.wins>0&&o.authority.delivered>0)
assert(o.region.districts.filter(d=>d.produced>0).length>=2)
assert(o.civil.roads.length&&o.motors.tipped>0&&o.supply.delivered>0&&o.depot.received>=2)
checkMotors(o);checkRegion(o);checkSupply(o)
assert.equal(o.blackouts,0)
// Continue here without touching the other slot's Open colony settlement.
const end=goal()
assert.equal(end.id,'orbit')
assert.equal(fieldItems(s,cam,world,end).find(p=>p.objective).actions[0].label,'Keep building')
assert.match(issue(s,cam,world,token(end),adapter),/Free play/)
assert(o.free&&!s.story&&!s.sandbox&&s.o===o)
console.log('Chapter, simulated s, elapsed s (12× tracking), actions',times)
console.log('Longest intervals between objectives',drags.sort((a,b)=>b[2]-a[2]).slice(0,6))
