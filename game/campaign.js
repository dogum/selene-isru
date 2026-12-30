// Missions are queries over the same colony played in free play. Nothing in
// here reads the DOM, presses a hidden control or advances the simulation.
import {act} from './sim.js'
import {readyToLand,landingReserve,windowAt} from './occupation.js'
import {running,gaps,setLine} from './circuits.js'
import {assign} from './robots.js'
import {trained} from './quarry.js'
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
 const fault=gaps(o).find(({i})=>!running(o,o.buildings[i].kind))
 if(fault){
  const {i,k}=fault
  return task('seal'+i+k,'built'+i+k,k==='pipe'?'Latch the water hose':'Connect the power lead','Seat the coupling by hand before landing.','Look for the socket on the edge of the skid. We proof-test every seal.','site:join:'+i+':'+k,3.25,.23)
 }
 if(!o.crew){
  if(o.landing>=0)return task('descent','hab','Guide Argo down','Reyes and Park on final approach.','Keep the pad clear.','pace',0,.34)
  const need=landingReserve(s)
  if(s.cap<need)return task('reserve','hab','Store enough power for night',
   s.cap.toFixed(1)+' kWh capacity · '+need.toFixed(1)+' needed at dusk',
   'Choose storage or put solar in the west, where the light lasts longer.','add.battery',0,.06)
  if(!running(o,'water'))return task('water','hab','Supply drinking water','Give the incoming crew a clean water feed.',
   'Put a purifier wherever it fits, then seal the return hose on foot.','add.water',0,.16)
  if(!readyToLand(s))return task('charge','hab','Charge the landing reserve',s.battery.toFixed(1)+' / '+need.toFixed(1)+' kWh stored','The grid is charging. Set up a survey relay for the crew.','pace',0,.27)
  return task('land','hab','Clear Argo to land','Air, water and power checked. Bring them home.','Give us the green light from the airlock.','land',6.6,.32)
 }
 const worker=o.bots?.[0]
 if(o.kitsLeft>0&&!o.bots?.some(b=>b.job==='kits'||b.ticket==='kits'||b.done>0))
  return task('worker','ORBIT-01','Delegate the unloading','Send ORBIT-01 to bring construction kits to the shop.','The robot by the workshop can lift more than either of us.',s=>{
   assign(s.o,0,'kits');return 'ORBIT-01 · Unloading Argo'
  },4,.44)
 if(!running(o,'relay'))return task('relay','bench','Reach the ice fields','The field beacons need a radio link.','Build a survey relay where you have room for the mast.','add.relay',0,.62)
 if(o.kitsLeft>0&&!o.bots.some(b=>b.done))return task('unload','ORBIT-01','Track the first delivery',worker.status+' · Argo to workshop','The worker returns to charge between shifts.','pace',0,.68)
 if(!o.cycles){
  const w=windowAt(o.t)
  return task(o.shadow?'dark':'dusk','hab',o.shadow?'Hold through shadow':'Test the night reserve',
   (o.shadow?'Sunrise':'Shadow')+' in '+Math.ceil(w.left)+' s · '+s.battery.toFixed(1)+' kWh stored',
   o.shadow?'Watch the battery. Switch to Shelter at Hab 01 if it gets low.':'Check the charge or add western solar before dusk.','pace',0,.72+o.t/266*.28)
 }
 return null
}
// Card permission and physical reach are different. Radio control permits
// remote orders, but a locator only becomes an action at the actual marker.
export function atMarker(g,p,cam){
 if(!g||!p||g.target!==p.id||!cam||!['suit','drive'].includes(cam.mode))return false
 if(g.range&&cam.mode!=='suit'||g.cmd?.startsWith('manual.'))return false
 const [x,z]=cam.mode==='drive'?[cam.rover.x,cam.rover.z]:cam.getPosition()
 if(g.range)return Math.hypot(x-p.x,z-p.z)<=g.range
 // For a large module measure reach from the wall, not its centre.
 return Math.hypot(Math.max(0,Math.abs(x-p.x)-(p.w||0)/2),Math.max(0,Math.abs(z-p.z)-(p.d||0)/2))<=2.5
}
export function highlighted(s,g,act,locate,p,cam){
 return s.story.chapter===1||atMarker(g,p,cam)?act(token(g)):locate(g.target)
}
// Gate every way of advancing time, including fast-forward carried in from
// an earlier job. Use the event itself so loading mid-flight can't skip it.
export function paceGuard(s){
 if(s.o?.space&&s.o.layout.items.some(b=>b.ship&&!b.ship.repeat&&(b.ship.countdown!=null||['ascent','descent'].includes(b.ship.flight?.phase))))return 'Flying · 1× colony clock'
 if(!s?.story)return ''
 const o=s.o
 if(!o)return s.started&&s.t>=43&&s.t<64?'First eclipse · 1×':''
 if(o.landing>=0&&!o.crew)return 'Argo landing · 1×'
 if(o.crew&&!o.cycles&&o.t>=190)return 'First shadow · 1×'
 if(o.flight&&!o.flights)return 'First Kite flight · 1×'
 if(o.rotation&&o.crew===2)return 'Second watch arriving · 1×'
 if(o.supply?.flight?.approach&&!o.supply.delivered&&!o.supply.flight.unloaded)return 'First Tern landing · 1×'
 if(s.story.chapter===3&&!o.manual)return 'First haul · 1×'
 if(s.story.chapter===4&&!o.built){
  // Protect the first working cycle, never a silent drive waiting for dawn.
  if(o.quarry?.job&&!o.quarry.hold&&!trained(o.quarry))return 'First production cycle · 1×'
  if(o.fabricatorKW)return 'First lunar frame · 1×'
 }
 return ''
}
const actionLabel=(s,g)=>g.cmd==='pace'?
 (g.id==='touchdown'?'Watch Tern':paceGuard(s)||'Track at 4×'):
 g.cmd?.startsWith('ship.')?'Ship designer':g.id==='airTrade'?'Fly pallet on Kite':g.cmd?.startsWith('bore.')?'Position a bore':
 g.cmd?.startsWith('add.')?'Plan '+({battery:'storage',water:'water station',relay:'relay',solar:'solar wings',assembly:'assembly cell',lab:'research lab',refinery:'refinery',pad:'Kite pad',annex:'crew bunks',cell:'fuel cell',tower:'substation',farm:'ridge solar'}[g.cmd.slice(4)]||g.cmd.slice(4)):
 g.cmd?.startsWith('manual.')?'Take the wheel':g.cmd==='freePlay'?'Keep building':g.label

function orbitGoal(s){
 const o=s.o,p=o.space,pads=o.layout.items.filter(b=>b.kind==='pad')
 const b=pads.find(v=>v.ship?.crew)||pads.find(v=>v.ship?.building||v.ship?.progress)||pads.find(v=>v.id===o.layout.launch)||pads[0]
 const target=!b?'hab':b.id===o.layout.launch||!o.layout.launch?'port':'unit'+b.id
 if(p?.crewOrbit)return task('orbit',target,'We made orbit',(o.cell?.name||'Flight')+' · crew reached lunar orbit.','Every light down there is one of ours.','freePlay',0,1)
 if(!b)return task('orbit','hab','Put a crew in orbit','Build a launch pad anywhere with a clear apron.','We need a pad and a power line.','add.pad',0,0)
 const a=b.ship,qualified=p?.proofs.some(v=>v.cabin&&v.guidance)
 return task('orbit',target,'Put a crew in orbit',a?.flight?.phase==='failed'?a.flight.why:a?.building?a.note:qualified?'Fly a proven cabin with a pilot aboard.':'Prove a guided cabin with ballast. Then fly it with crew.',
 'Feed the pad by belt or send a tender. It can take samples to the lab and book time on the factory floor.','ship.'+b.id,0,qualified?.68:a?.progress*.45||.04)
}
export const chapters=[
 {no:1,title:'First Light',goal:firstLight},
 {no:2,title:'Boots Down',goal:arrival},
 ...midChapters,...lateChapters,
 {no:8,title:'Orbit',goal:orbitGoal}
]
export const finales=[
 'First breath. That air came from the Moon.',
 'Sunrise. The coffee’s hot. So are the batteries.',
 'Two loads without a driver. You have the radio now.',
 'Three lunar frames. A whole production line. Keep it running.',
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
 const marker=list.find(p=>p.id===g.target)
 for(const p of list){
  p.actions=p.actions.filter(a=>permitted(s,a.cmd,g,cam,p))
  if(p.id===g.target){
   p.objective=g.label
   p.reason=g.why
   const label=nearTarget(g,p,cam)?actionLabel(s,g):'Walk to '+p.name
   const alternative=g.id==='reserve'?[{cmd:'add.solar',label:'Plan western solar'}]:
    g.id==='chooseStudy'?[{cmd:g.cmd.replace('.salvage','.alloy'),label:'Study hydrogen loop'}]:[]
   p.actions=[{cmd:token(g),label},...alternative,...p.actions.filter(a=>a.cmd!==g.cmd&&a.label!==label&&!alternative.some(x=>x.cmd===a.cmd))]
  }else if(marker?.parent===p.id){
   // The tank and its coupling often occupy the same sightline. Let
   // either card operate the hose, preserving its own range check.
   const label=nearTarget(g,marker,cam)?actionLabel(s,g):'Walk to '+marker.name
   p.actions=[{cmd:token(g),label},...p.actions.filter(a=>a.cmd!==g.cmd)]
  }
  // The chapter filter may have hidden every operational control.
  // Keep Edit tools secondary, even on a fault with no unlocked fix.
  if(/^(copy|remove)\./.test(p.actions[0]?.cmd)){
   p.details||=p.reason||p.status
   p.actions.unshift({cmd:'details',label:'Inspect'})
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
 if(g.cmd==='pace')return g.id!=='touchdown'&&paceGuard(s)||adapter.pace(g)
 return adapter.native(g.cmd)
}
