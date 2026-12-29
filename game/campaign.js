// Missions are queries over the same colony played in free play. Nothing in
// here reads the DOM, presses a hidden control or advances the simulation.
import {act} from './sim.js'
import {readyToLand,windowAt} from './occupation.js'
import {running,gaps,setLine} from './circuits.js'
import {assign} from './robots.js'
import {nameColony} from './night.js'
import {stations,stationAction} from './stations.js'
import {midChapters} from './mid-story.js'
import {lateChapters,lateTick} from './late-story.js'
import {visible,permitted} from './unlocks.js'

export function campaign(s){
 if(!s.hard)s.story={chapter:1,flags:{},ends:[]}
 return s
}
const task=(id,target,label,why,hint,action,range,progress)=>({
 id,target,label,why,hint,range,progress,...(typeof action==='function'?{run:action}:{cmd:action})
})
const first=k=>s=>act(s,k)?'':'Check the connection.'
function firstLight(s){
 if(s.o)return null
 if(!s.started)return task('cut','miner','Cut the first ice','We need air before anyone can land.','One small scoop. We’ll need a shipload for orbit.',first('start'),5.9,0)
 if(!s.processed&&!s.buffer){
  if(s.story.flags.carry)return task('feed','plant','Load the O₂ plant','Carry your 45 g sample to the splitter.','The tall white tank. Put the ice in and keep the hydrogen.',s=>{
   s.buffer++;s.story.flags.carry=false
   return 'Electrolysis · 40 g oxygen + 5 g hydrogen'
  },5.1,.18)
  if(!s.bin)return task('dig','miner','Check the cutter','Filling the sample tray · '+Math.floor(s.work*100)+'%','Hear that? The bucket’s biting.','pace',5.9,.05)
  return task('carry','miner','Lift the ice sample','Take the first load out by hand.','Grab the sample, then look for the tall white tank.',s=>{
   s.bin--;s.story.flags.carry=true;return '45 g of water ice on your pack'
  },5.9,.1)
 }
 if(!s.builtP)return task('pipe','hab','Connect habitat oxygen','Seal the return hose at the airlock.','The round hatch on Hab 01. The plant keeps the hydrogen.',first('pipe'),6.6,.26)
 if(!s.builtB)return task('belt','miner','Start continuous mining','Connect the conveyor for the next 23 loads.','One trip was plenty. Let the belt do the rest.',first('belt'),5.9,.35)
 if(!s.kit)return task('array','west','Unfold solar wings','Power the splitter from the west array.','The second wing is stowed. Pull the release at the mast.',first('solar'),5.8,.46)
 if(!s.eva)return task('cell','spare','Pick up the spare cell','We need a reserve for the ridge shadow.','Small case by the Cruiser. Watch your toes.',first('pickup'),3.2,.55)
 if(s.eva===1)return task('dock','socket','Plug in the cell','Give the plant 3 kWh of backup power.','Find the low socket by the plant’s feet.',first('dock'),3.25,.64)
 return task('air','plant','Run the pressure test',Math.round(s.oxygen*1000)+' / 960 g delivered · '+s.processed+' loads split','We can speed through this check. The pump cuts out at full pressure.','pace',5.2,.7+.3*s.oxygen/s.target)
}
export function commission(s,b){
 // The first potable-water return needs an operator at the coupling.
 if(s.story?.chapter===2&&b.kind==='water'&&!s.o.sealTest)setLine(s,b,'pipe',b.pipe||[],true)
}
function arrival(s){
 const o=s.o
 const fault=gaps(o)[0]
 if(fault){
  const {i,k}=fault
  return task('seal'+i+k,'built'+i+k,k==='pipe'?'Latch the water hose':'Connect the power lead','Seat the coupling by hand before landing.','Look for the socket on the edge of the skid. We proof-test every seal.','site:join:'+i+':'+k,3.25,.23)
 }
 if(!running(o,'battery'))return task('skid','hab','Place a storage skid','A landing needs 5.5 kWh in reserve.','The ghost shows a clear site. Press E to install or drag it elsewhere.','add.battery',6.6,.06)
 if(!running(o,'water'))return task('water','hab','Place a water station','Give the incoming crew clean water.','Press E to accept the site. You’ll seal the hose yourself.','add.water',6.6,.16)
 if(!o.crew){
  if(o.landing>=0)return task('descent','hab','Guide Argo down','Reyes and Park on final approach.','Keep the pad clear.','skip',0,.34)
  if(!readyToLand(s))return task('charge','built'+o.buildings.findIndex(b=>b.kind==='battery'),'Charge the landing reserve',s.battery.toFixed(1)+' / 5.5 kWh stored','Let the grid charge the skid.','pace',4,.27)
  return task('land','hab','Clear Argo to land','Air, water and power checked. Bring them home.','Give us the green light from the airlock.','land',6.6,.32)
 }
 const worker=o.bots?.[0]
 if(o.kitsLeft>0&&!o.bots?.some(b=>b.job==='kits'||b.ticket==='kits'||b.done>0))
  return task('worker','ORBIT-01','Delegate the unloading','Send ORBIT-01 to bring construction kits to the shop.','The robot by the workshop can lift more than either of us.',s=>{
   assign(s.o,0,'kits');return 'ORBIT-01 · Unloading Argo'
  },4,.44)
 if(!running(o,'solar'))return task('sun','bench','Expand the solar field','Add an array to cover the night shift.','Try the west side. It catches light later.','add.solar',5.6,.54)
 if(!running(o,'relay'))return task('relay','bench','Raise the survey relay','The relay brings the ice fields into radio range.','One last kit for the antenna. We’re almost in business.','add.relay',5.6,.62)
 if(o.kitsLeft>0&&!o.bots.some(b=>b.done))return task('unload','ORBIT-01','Track the first delivery',worker.status+' · Argo to workshop','The worker returns to charge between shifts.','pace',0,.68)
 if(!o.cycles){
  const w=windowAt(o.t)
  return task(o.shadow?'dark':'dusk','hab',o.shadow?'Hold through shadow':'Test the night reserve',
   (o.shadow?'Sunrise':'Shadow')+' in '+Math.ceil(w.left)+' s · '+s.battery.toFixed(1)+' kWh stored',
   o.shadow?'We’re on batteries. The sun should be along any second.':'Run to dusk. We’ll check the batteries at the crossing.','pace',0,.72+o.t/266*.28)
 }
 return null
}
export const chapters=[
 {no:1,title:'First Light',goal:firstLight},
 {no:2,title:'Boots Down',goal:arrival},
 ...midChapters,...lateChapters,
 {no:8,title:'Orbit',goal:()=>task('orbit','port','Build a ship from the Moon','Orbital flight is coming next. Your colony is open for free play.','The pad is yours. Keep building until the shipyard arrives.','freePlay',0,1)}
]
export const finales=[
 'First breath. That air came from the Moon.',
 'Sunrise. The coffee’s hot. So are the batteries.',
 'First automatic haul. You have the radio now.',
 'Our first lunar frame. One less thing to ship from Earth.',
 'Kite is away. That was our ice in the tanks.',
 'Three crossings, four crew. Now we’ve got a home.',
 'The Moon is shipping freight. Next stop, orbit.'
]
export const objective=(s,cam,world)=>s.story&&chapters[s.story.chapter-1].goal(s,cam,world)
export function storyTick(s,cam,world){
 if(!s.story||!s.o)return
 lateTick(s)
 // Test active production each physics tick. Expensive planning queries
 // run at presentation cadence and once more before any order.
}
export function progressStory(s,cam,world){
 const st=s.story
 if(!st)return
 while(st.chapter<8&&!objective(s,cam,world)){
  st.ends.push(s.t);st.chapter++
 }
 return objective(s,cam,world)
}
export const nearTarget=(g,p,cam)=>!g.range||cam.mode==='suit'&&Math.hypot(cam.getPosition()[0]-p.x,cam.getPosition()[1]-p.z)<=g.range
export const token=g=>'story:'+g.id+':'+g.target+':'+(g.cmd||'run')
export function fieldItems(s,cam,world,g=objective(s,cam,world)){
 let list=stations(s,cam,world)
 if(!g)return list
 list=list.filter(p=>visible(s,p.id))
 for(const p of list){
  p.actions=p.actions.filter(a=>permitted(s,a.cmd,g,cam,p))
  if(p.id===g.target){
   p.objective=g.label
   p.reason=g.why
   const label=g.cmd?.startsWith('manual.')?'Take the wheel':g.cmd==='freePlay'?'Keep building':nearTarget(g,p,cam)?g.label:'Walk to '+p.name
   p.actions=[{cmd:token(g),label},...p.actions.filter(a=>a.cmd!==g.cmd&&a.label!==label)]
  }
 }
 return list
}
// Both the player and the no-cheats run submit a current, visible card.
// A long press cannot execute a different order at the new chapter.
export function issue(s,cam,world,cmd,adapter){
 const g=objective(s,cam,world)
 if(!g||cmd!==token(g))return 'Assignment changed.'
 const p=fieldItems(s,cam,world,g).find(p=>p.id===g.target)
 if(!p||p.actions[0]?.cmd!==cmd)return 'Station unavailable.'
 if(!nearTarget(g,p,cam))return adapter.walk(p,g.range)
 if(g.run)return g.run(s,cam,world)
 if(g.cmd.startsWith('site:'))return stationAction(s,g.cmd,cam)
 if(g.cmd==='nameColony')return nameColony(s.o,adapter.name)?'Colony registered.':'Enter a name with letters or numbers.'
 if(g.cmd==='freePlay'){delete s.story;s.o.free=true;return 'Free play · All systems online'}
 if(g.cmd==='pace')return adapter.pace(g)
 return adapter.native(g.cmd)
}
