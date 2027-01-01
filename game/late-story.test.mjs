// Same fixed ticks and terrain as the game. No free kits, fabricated hauls,
// artificial dusk or direct setting of production/flight milestones.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {storyTick,progressStory,fieldItems,issue,token} from './campaign.js'
import {openColony} from './sandbox.js'
import {chassis} from './rover.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {STEP} from './sim.js'
import {operate} from './occupation.js'
import {region,checkRegion} from './region.js'
import {motorState,checkMotors} from './motor-line.js'
import {bots} from './robots.js'
import {direct} from './fleet.js'
import {supplyState,checkSupply} from './supply.js'
import {routePods} from './supply-routes.js'
import {buildUnit,launch} from './industry.js'
import {factoryAction} from './factory.js'
import {buildAt,layBelt} from './mid-story.test.mjs'
import {stationAction} from './stations.js'

export function playLate({s,cam,world,goal,act,advance}){
 const o=s.o,times={},start=o.t
 let last='',at=start,chapter=s.story.chapter,previous=start
 for(let n=0;n<4000;n++){
  const g=goal()
  if(s.story.chapter!==chapter){
   times[chapter]=Math.round(o.t-previous)
   previous=o.t;chapter=s.story.chapter
  }
  if(!g||chapter>7)break
  if(g.id!==last){
   const card=fieldItems(s,cam,world,g).find(p=>p.id===g.target)
   assert.equal(card?.actions[0]?.cmd,token(g),g.id+' · missing '+g.target)
   if(process.env.LATE_TRACE)console.log(Math.round(o.t),g.id,g.target,g.why,o.parts+' kits',o.region.received+' L',o.crew+' crew',o.cell?.history[0]?.problem||'')
   last=g.id;at=o.t
  }
  assert(o.t-at<550,'No progress at '+g.id+' · '+g.why)
  if(g.cmd!=='pace')act('Meridian')
  advance(1)
 }
 assert.equal(o.crew,4)
 assert(o.cell.badge&&o.cell.name)
 assert(s.story.flags.darkFactory)
 assert(o.region.watch.wins>0)
 assert(o.authority.generated>0&&o.civil.roads.length)
 assert(o.region.districts.filter(d=>d.produced>0).length>=2)
 assert(o.motors.tipped>0&&o.supply.delivered>0&&o.depot.received>=2)
 checkRegion(o);checkMotors(o);checkSupply(o)
 return times
}

// Start this isolated regression on a normal free-play map and earn the
// gate to chapter 6. The end-to-end campaign test covers gated progression.
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const bytes=readFileSync(new URL('./dist/ground.bin',import.meta.url))
 const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
 const height=terrainWorks(terrainHeight(new Int16Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/2),axis))
 const s=openColony(),o=s.o,world={height},cam={mode:'overview',rover:chassis(height).s,getPosition:()=>[-5,11]}
 bots(o);motorState(o);supplyState(o);region(o)
 function advance(seconds){
  for(let i=0;i<seconds/STEP;i++){
   operate(s,height)
   routePods(o,cam.rover)
   storyTick(s,cam,world)
  }
 }
 assert(direct(o,0,0))
 assert(buildUnit(o,'refinery')&&buildUnit(o,'pad'))
 for(const cmd of ['on:printing','on:crack','on:machine','alloy','on:order'])stationAction(s,'site:'+cmd,cam)
 for(let i=0;i<800&&!o.flight;i++){
  advance(1)
  if(o.crates&&o.order)stationAction(s,'site:off:order',cam)
  launch(o,'spares')
 }
 assert(o.flight)
 s.story={chapter:6,flags:{},ends:[]}
 const goal=()=>progressStory(s,cam,world)
 function act(name){
  const g=goal(),card=fieldItems(s,cam,world,g).find(a=>a.id===g.target)
  assert.equal(card?.actions[0]?.cmd,token(g))
  const result=issue(s,cam,world,card.actions[0].cmd,{name,native(cmd){
   if(cmd.startsWith('recipe.')||cmd.startsWith('study.'))return factoryAction(s,cmd)
   if(cmd.startsWith('route.belt.')){layBelt(s,cmd);return ''}
   if(cmd==='flight.spares'){assert(launch(o,'spares'));return ''}
   assert.match(cmd,/^add\./)
   buildAt(s,cam,world,cmd.slice(4))
   return ''
  }})
  assert.doesNotMatch(result,/changed|unavailable/i,g.id+' · '+result)
  // Optional reading/AFK stress run. Keep industry ticking between orders.
  if(process.env.LATE_DELAY)advance(Number(process.env.LATE_DELAY))
 }
 const times=playLate({s,cam,world,goal,act,advance})
 assert.equal(o.blackouts,0)
 assert.equal(s.story.chapter,8)
 console.log('Late campaign · simulated seconds',times,'· nights',o.region.watch.attempts,'· water',o.region.received,'L · blackouts',o.blackouts)
}
