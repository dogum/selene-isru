import {interruptWatch} from './winter.js'
import {pauseMenu} from './pause-menu.js'
import {arrivalView} from './arrival-view.js'
import {aboard} from './camp-kit.js'
import {touchCamp} from './camp.js'
import {launchRig} from './launch-rig.js'
import {edgeKeys} from './edge-keys.js'
import {buildBar} from './build-bar.js'
import {campaign,paceGuard} from './campaign.js'
import {interaction} from './interact.js'
import {overviewLabels} from './overview-labels.js'
import {cameraUI} from './camera-ui.js'
import {sites as surveySites} from './site-clock.js'
import {stackSite} from './stack.js'
import {guideMarkup,bindGuide} from './guide.js'
import {online} from './circuits.js'
import {shift} from './shift'
import * as T from 'three'
import {setup} from './world'
import {controls} from './view'
import {makeAudio} from './audio'
import {initial,act,tick,STEP} from './sim'
import {icon} from './icons'
const $=id=>document.getElementById(id),txt=(id,value)=>{let a=$(id);if(a.textContent!==String(value))a.textContent=value}
document.querySelectorAll('[data-i]').forEach(a=>a.innerHTML=icon(a.dataset.i))
const fmt=t=>Math.floor(t/60).toString().padStart(2,'0')+':'+Math.floor(t%60).toString().padStart(2,'0')
let sim=campaign(initial()),paused=false,speed=1,lastKey='',notice=0,world,cam,wonAt=null,time=0,lag=0,shown=false
const audio=makeAudio(),modal=$('modal')
function notify(msg,duration=3){txt('toast',msg);$('toast').hidden=false;notice=performance.now()+duration*1000}
function setPause(newval){
 paused=newval;$('pause').innerHTML=icon(paused?'play':'pause');$('pause').title=paused?'Resume':'Pause (P)';$('pause').ariaLabel=paused?'Resume':'Pause'
 $('pause').classList.toggle('active',paused)
 if(paused)notify('Paused',1e6);else $('toast').hidden=true
}
let colony,cameras,use,edges,bar
let monitor=false,monitorTimes=[],updateAt=0
let check=null,quality="auto",adjusted=false
function beginBench(){
 monitor=false;monitorTimes=[]
 modal.close()
 check={last:0,start:0,times:[],draws:0,triangles:0}
 cam.tour();setClean(true,true)
 $('benchmark').hidden=false;txt('benchmark','Warming up…')
}
function endBench(complete){
 let b=check;if(!b)return
 check=null;$('benchmark').hidden=true
 if(!complete)return
 setClean(false)
 let sorted=b.times.sort((x,y)=>x-y)
 let mean=1000*sorted.length/sorted.reduce((a,x)=>a+x,0)
 let p95=sorted[Math.floor(sorted.length*.95)]
 let description=mean>=50?'Smooth on this device.':mean>=25?'Playable, with some slow frames.':'Heavy rendering load. Try a smaller window or a faster GPU.'
 let r=world.renderer
 const trial=['Selene 3.3',sim.o?.visit?'Meridian':surveySites[sim.o?.moon?.site]?.name||'Original site',quality,r.domElement.width+' × '+r.domElement.height,mean.toFixed(1)+' fps','p95 '+p95.toFixed(1)+' ms',sorted.length+' frames',speed+'× clock',b.draws+' peak draws',Math.round(b.triangles/1000)+'k peak triangles'].join(' · ')
 $('panel').innerHTML=`<div class="eyebrow">Flyby complete</div><h2>${mean.toFixed(1)} fps</h2>
 <p>${description}</p><p>${sorted.length} measured frames at ${r.domElement.width} × ${r.domElement.height} pixels.<br>95% of frame intervals were under ${p95.toFixed(1)} ms.</p>
 <p>Six camera passes, with the current simulation speed and resolution. The first two seconds are warm-up.</p><textarea id="trialReadout" readonly rows="3" aria-label="Graphics comparison" onclick="this.select()">${trial}</textarea><div class="row"><button class="primary" id="resume">Return to site</button></div>`
 $('resume').onclick=()=>modal.close();cam.locked=true
 modal.className='desk summary'
 colony.guideDock('Flyby results')
}
function sample(now){
 if(!check)return
 let b=check
 if(!b.start)b.start=now
 let t=(now-b.start)/1000
 if(t>=2&&b.last){
  b.times.push(now-b.last)
  const info=world.renderer.info.render
  b.draws=Math.max(b.draws,info.calls)
  b.triangles=Math.max(b.triangles,info.triangles)
 }
 b.last=now
 if(t>=36&&b.times.length>1){endBench(true);return}
 const a=b.times.slice(-45)
 if(a.length)txt('benchmark','GPU TEST   /   '+Math.ceil(36-t)+'s   ·   '+(a.length*1000/a.reduce((s,v)=>s+v,0)).toFixed(1)+' fps')
}

function setClean(b,fly=false){
 if(!b&&check)endBench(false)
 document.body.classList.toggle('clean',b);$('show').querySelector('span').textContent=fly?'Exit flyby':'Show controls'
 if(!b&&cam.mode==='fly')cam.exitPhoto()
}
function replay(hard){
 modal.close();sim=campaign(initial(hard));colony.clear();wonAt=null;shown=false;speed=1;txt('speed','1×');time=lag=0
 cam.spawn(!!sim.story);lastKey='';setPause(false);setClean(false);refresh()
}
function dialog(type){
 const end=type==='end',s=sim
 modal.className=end?'desk summary':'field-guide'
 const data=end?
 `<div class="eyebrow">${s.won?'Habitat online':'Arrival window closed'}</div>
 <h2>${s.won?'Welcome home.':'The crew held in orbit.'}</h2>
 <p>${s.won?'The airlock is ready. Your line filled the oxygen bank in <b>'+fmt(s.finish)+'</b>. '+(s.finish<=s.deadline?'The crew can land on schedule.':'The crew will take the next landing window.'):'You filled '+Math.floor(s.oxygen/s.target*100)+'% of the reserve. Charge before the shadow, then sprint when sunlight returns.'}</p>
 <p>${s.processed} loads processed &nbsp; · &nbsp; ${Math.round(s.oxygen*1000)} g O₂ delivered<br>${Math.round(s.battery/s.cap*100)}% battery remaining</p>`:
 guideMarkup(s,colony.atTitle)
 $('panel').innerHTML=end?data+`<div class="row"><button class="primary" id="resume">Explore site</button><button id="restart">Restart</button><button id="hard">${s.hard?'First light':'Shadow run'}</button></div>`:data
 if(!end){
  bindGuide($('panel'))
  if(colony.atTitle){
   $('resume').querySelector('span').textContent='Back to title'
   $('resume').ariaLabel=$('resume').title='Back to title'
   // Timing tools need a running scene. Keep the selected save untouched
   // until the player explicitly chooses a start.
   for(const id of ['live','runbench']){
    $(id).disabled=true;$(id).title='Start or resume a shift first'
   }
   $('live').parentElement.insertAdjacentHTML('beforebegin','<p>Start or resume a shift to measure performance.</p>')
  }
  $('runbench').onclick=beginBench
  $('live').onclick=()=>{monitor=!monitor;monitorTimes=[];updateAt=0;$('benchmark').hidden=!monitor;modal.close()}
  const opts=['auto','full','lean']
  function reflectMode(k){
   $(k).classList.toggle('active',quality===k)
   $(k).setAttribute('aria-pressed',quality===k)
  }
  for(let k of opts){
   reflectMode(k)
   $(k).onclick=()=>{
    graphics(k)
    opts.forEach(reflectMode)
   }
  }
 }
 // Keep the factory running even while a restart decision is pending.
 const confirmed=(id,label)=>{
  const b=$(id)
  if(b.dataset.confirmed)return true
  b.dataset.confirmed='yes'
  b.textContent=label
  return false
 }
 $('restart').onclick=()=>{
  if(colony.atTitle)return colony.action('new')
  if(s.sandbox)return colony.action('newFree')
  if(!s.started||confirmed('restart','Confirm restart · Replace autosave'))replay(s.hard)
 }
 $('hard').onclick=()=>{
  if((!colony.atTitle&&!s.started)||confirmed('hard','Switch · Replace campaign autosave'))replay(!s.hard)
 }
 $('resume').onclick=()=>modal.close()
 cam.locked=true
 if(!colony.atTitle)colony.guideDock(end?'Shift results':'Field guide')
 else{
  if(modal.open&&!modal.matches(':modal'))modal.close()
  if(!modal.open)modal.showModal()
 }
}
modal.onclose=()=>{cam.locked=modal.open||colony.locked}
function command(key){
 if(key==='results')return dialog('end')
 if(key==='replay')return replay(sim.hard)
 if(!act(sim,key))return
 colony.write()
 audio.event(key==='start'?'start':['solar','cell','pipe','belt'].includes(key)?'build':'select')
 if(key==='start'){notify('Excavator online')}
 if(key==='belt')notify('Ice transfer linked')
 if(key==='pipe')notify('Oxygen line connected')
 if(key==='solar'){notify('Deploying solar wings')}
 if(key==='cell')notify('Reserve battery connected')
 refresh()
}
const btn=(id,text,i,primary=false)=>'<button data-act="'+id+'" class="'+(primary?'primary':'')+'">'+(i?icon(i):'')+text+'</button>'
$('actions').onclick=e=>{let b=e.target.closest('button');if(b?.dataset.act)command(b.dataset.act)}
const tags=[['Harvester',-12,4.51,0],['O₂ plant',0,6.65,0],['Habitat',12,5.95,0],['Cruiser',6.7,5,12.9],['Solar',-11,5.9,-12],['Ice belt',-5.8,1.6,0],['O₂ pipe',5.5,.92,0],['Crew',-4.8,2.1,10.6],['East array',2,5.9,-12]].map(([label,x,y,z],j)=>{
 let a=document.createElement('button');a.className='tag';a.textContent=label
 a.onclick=()=>{if(!sim.started&&j===0)return command('start')
 if(sim.started&&!sim.builtB&&j===5)return command('belt')
 if(sim.builtB&&!sim.builtP&&j===6)return command('pipe')
 if(j===8&&!sim.kit)return notify('Choose a power source below')
 audio.event('select');cam.focus(j)};$('tags').append(a);return {label,p:new T.Vector3(x,y,z),a}
})
function positionTags(){
 if(cam.mode!=='orbit'||sim.story)return
 const vec=new T.Vector3(),w=innerWidth,h=innerHeight,small=w<720||h<565,t=sim,top=cam.distant&&world.camera.position.y>25
 if(t.o)tags[3].p.set(cam.rover.x,cam.rover.vehicle==="clv"?world.clv.position.y+2.97:world.crew.car.position.y+5,cam.rover.z)
 else tags[3].p.set(6.7,5,12.9)
 let active=!t.started?0:!t.builtB?5:!t.builtP?6:!t.kit?8:2
 let occupied=[]
 for(let j of [...new Set([active,0,1,2,3,4,5,6,7,8])]){
  let {p,a,label}=tags[j]
  if(!cam.distant||j>2&&!top&&j!==active||small&&j!==active&&j>2||j===7||j===8&&!t.solar&&active!==8){a.hidden=true;continue}
  vec.copy(p).project(world.camera)
  let x=(vec.x*.5+.5)*w,y=(.5-vec.y*.5)*h-19
  if(vec.z>1||x<47||x>w-48||y<(x<310?Math.min(270,h*.31):80)||y>h-104||occupied.some(([xx,yy])=>Math.abs(x-xx)<(small?90:120)&&Math.abs(y-yy)<35)){a.hidden=true;continue}
  occupied.push([x,y]);a.hidden=false
  let ready=[t.dig,t.split,t.flow||t.won,0,!t.shade,t.builtB,t.builtP,1,t.solar][j]
  let str=j===3&&cam.rover.vehicle==='clv'?'CLV-1':label
  if(j===0&&t.bin>=5)str='Hopper full'
  if(j===1&&t.tank>.159)str='Tank full'
  if(j===2&&t.won)str=t.o?.refuge?'Shelter':t.o?.crew?'Hab · 0'+t.o.crew:'Online'
  if(j===active&&[5,6,8].includes(j))str=['+ Belt','+ Pipe','Power kit'][[5,6,8].indexOf(j)]
  if(a.textContent!==str)a.textContent=str;a.className='tag'+(j===active&&!t.won?' focus':ready?' ready':'')
  a.style.left=x+'px';a.style.top=y+'px'
 }
}
const target=new T.Vector3()
function eva(action=false){
 const s=sim,b=$('entry')
 if(!s.kit||s.won||s.lost||s.eva===2||cam.mode==='fly'){b.hidden=true;return}
 b.hidden=false
 const first=s.eva===0
 if(cam.mode!=='suit'){
  b.className=''
  txt('entry',first?'↗   Retrieve spare cell on foot':'↗   Carry cell to plant')
  if(action){
   if(first)cam.pickupView();else cam.carryView()
   speed=1;txt('speed','1×')
   audio.event('select')
  }
  return
 }
 let c=world.camera
 target.set(...(first?[2.42,.38,12.8]:[2.33,.99,2.46]))
 const [x,z]=cam.getPosition();let dist=Math.hypot(x-target.x,z-target.z)
 if(dist>2.4){
  b.className='far'
  let yaw=Math.atan2(target.x-x,z-target.z)-cam.heading*Math.PI/180
  let dir=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(yaw*4/Math.PI)+8)%8]
  txt('entry',dir+'   '+(first?'Cruiser cell':'O₂ plant socket')+'   ·   '+Math.ceil(dist)+' m')
 }else{
  b.className='near'
  txt('entry',(matchMedia('(pointer:coarse)').matches?'':'[E]  ')+(first?'Pick up cell':'Connect cell'))
  if(action&&act(s,first?'pickup':'dock')){
   audio.event('build')
   notify(first?'Cell secured • Return to O₂ plant':'Power restored • +3 kWh')
   b.hidden=true
  }
 }
}

function refresh(){
 cameras(colony.motorActive)
 if(sim.o){colony.hud();positionTags();return}
 const s=sim,stage=s.won||s.lost?5:!s.started?0:!s.builtB?1:!s.builtP?2:!s.kit?3:4
 const key=stage+'/'+s.hard
 let air=Math.min(100,Math.floor(s.oxygen/s.target*100+1e-5)),battery=Math.round(s.battery/s.cap*100)
 txt('ice',s.bin+s.buffer+s.cargo.length);txt('air',air+'%');txt('charge',battery+'%')
 $('charge').style.color=battery<23?'var(--amber)':'white'
 txt('progress',air+'% FULL');$('level').style.width=air+'%'
 txt('clock',s.hard?fmt(Math.max(0,Math.ceil(s.deadline-s.t)))+' LEFT':fmt(s.t))
 if(s.story){$('entry').hidden=true;return}
 txt('episode',s.hard?'02  /  Shadow run':'01  /  First light')
 txt('goal',s.won?'Habitat online':s.lost?'Landing delayed':'Make breathable air')
 let start=s.hard?31:44,end=s.hard?59:64
 txt('status',stage===5?'Oxygen delivered • '+Math.round(s.oxygen*1000)+' g':stage<3?'Fill the habitat’s oxygen reserve.':s.shade?'Sunlight returns in '+Math.ceil(end-s.t)+'s':s.t<start?'Ridge shadow in '+Math.ceil(start-s.t)+'s':s.t>s.deadline?'Next landing window open':'Sunlight restored')
 if(key!==lastKey){
  lastKey=key
  txt('prompt',['Step 1 / 4   ·   Mine','Step 2 / 4   ·   Transport','Step 3 / 4   ·   Connect','Step 4 / 4   ·   One spare kit','Power mode',s.won?'First breath':'Time expired'][stage])
  $('actions').innerHTML=[btn('start','Start harvester','play',true),btn('belt','Build conveyor','belt',true),btn('pipe','Lay oxygen pipe','pipe',true),btn('solar','Solar array','sun',true)+btn('cell','Battery pack','battery'),btn('save','Eco')+btn('auto','Balanced')+btn('rush','Sprint','bolt'),btn('results','Results','arrow',true)+btn('replay','Replay')][stage]
  if(stage===0&&!s.hard){
   $('actions').innerHTML+='<button data-do="free">'+icon('dispatch')+'Open colony</button>'
   txt('prompt','Campaign   /   First Light')
  }
 }
 const line=s.shade?(s.throttle<.98?'Battery empty. The line will recover in sunlight.':'In shadow. Eco keeps the battery alive longer.'):s.throttle<.98?'Power limited. Try Eco to recharge.':s.t<start?'Save charge for the shadow or sprint ahead.':'The sun is back. Sprint to finish sooner.'
 txt('desc',[
 s.hard?'Press E to start mining water ice.':'Press E to start the harvester or open a working colony.',
 s.bin===5?'The hopper is full. Give the ice somewhere to go.':'Send ice to the oxygen plant automatically.',
 'Connect the plant to the crew habitat.',
 'More power in sunlight or extra charge for the dark?',
 line,s.won?'Airlock ready. Take a walk to the habitat.':'The crew is holding in orbit.'
 ][stage])
 if(stage===4){
  txt('prompt',(s.shade?'Shadow  ·  ':'Power  ·  ')+Math.round(s.gen)+' kW in  /  '+Math.round(s.draw)+' kW used')
  $('actions').querySelectorAll('button').forEach(b=>b.classList.toggle('active',b.dataset.act===s.mode))
 }
 eva()
 positionTags()
}
function graphics(k){
 quality=k;adjusted=false;world.economy(k==='lean'?true:k==='auto'?'auto':null)
}
function bind(){
 const openMenu=pauseMenu({cam,colony,setPause,paused:()=>paused,quality:()=>quality,graphics,
  sound:()=>$('sound').classList.contains('active'),toggle:()=>$('sound').click()})

 world.showMenu=()=>{if(!modal.open&&!check&&!bar.active&&!colony.placing)openMenu()}
 cameras=cameraUI(cam,$,setClean)
 $('entry').onclick=()=>eva(true)
 $('pause').onclick=()=>setPause(!paused)
 $('speed').onclick=()=>{const reason=paceGuard(sim);if(reason)return notify(reason);use.cancelSpeed();speed=speed===1?2:speed===2?4:1;txt('speed',speed+'×')}
 $('sound').onclick=()=>{let enabled=audio.toggle();$('sound').innerHTML=icon(enabled?'sound':'mute');$('sound').classList.toggle('active',enabled);audio.event('select')}
 $('guide').onclick=()=>sim.o?.camp&&!sim.o.growth?colony.action('camp.radio'):dialog('guide')
 $('jump').onclick=()=>cam.jump()
 $('clean').onclick=()=>setClean(true);$('show').onclick=()=>setClean(false)
 window.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&!e.repeat&&!modal.open&&!colony.atTitle&&!check&&!bar.active&&!colony.placing){
   e.preventDefault()
   if(use.key('escape'))return
   openMenu();return
  }
  if(!check&&colony.flightUI.key(e)){e.preventDefault();return}
  if(e.repeat||e.ctrlKey||e.metaKey||e.target?.matches?.('input,textarea,select,[contenteditable]'))return
  if(e.key.toLowerCase()==='p'&&!colony.atTitle){setPause(!paused);return}
  if(modal.open){
   if(modal.matches(':modal')||!sim.o||!['b','m','g','l','t','o','n','q','z','j','u','y','k','9'].includes(e.key.toLowerCase()))return
  }
  let k=e.key.toLowerCase()
  if(!check&&k==='i'){monitor=!monitor;monitorTimes=[];updateAt=0;$('benchmark').hidden=!monitor;return}
  if(sim.o?.camp&&(sim.o.life.asleep||sim.o.life.rescue)){
   if(k==='e'&&sim.o.life.asleep)colony.action('camp.wake')
   return
  }
  if(!check&&bar.key(e)){e.preventDefault();return}
  if(!check&&edges.key(e))return
  if(!check&&use.key(k))return
  if(!check&&colony.keydown(k))return
  if(k==='v'&&!check){
   if(cam.mode==='fly')cam.ascend()
   setClean(false)
  }
  if(k==='h')setClean(!document.body.classList.contains('clean'))
  if(check&&!['h','escape'].includes(k))return
  if(!sim.story&&!sim.o&&k==='e'&&!document.body.classList.contains('clean'))eva(true)
  if(k==='escape')setClean(false)
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&check)setClean(false)})
}
async function start(){
 world=await setup($('stage'));cam=controls(world,$,audio,notify)
 const liftoff=launchRig(world)
 const labels=overviewLabels(world,$)
 colony=shift(world,cam,audio,{
  state:()=>sim,replace:data=>{sim=data;wonAt=null;shown=false;lag=0;lastKey='';time=sim.t;speed=1;txt('speed','1×');setPause(false)},
  play:()=>{if(paused)notify('Paused · P to resume')},speed:n=>{speed=n;txt('speed',n+'×')},
  notify,help:()=>dialog('guide'),restart:()=>replay(false)
 })
 use=interaction({world,cam,colony,audio,modal,notify,command,pace:n=>{speed=n;txt('speed',n+'×')},state:()=>sim})
 bar=buildBar({world,cam,colony,state:()=>sim,notify,audio,modal,order:colony.order,aim:use.aim,
  preview:colony.preview,endBatch:colony.endBatch,closeCard:use.close})
 edges=edgeKeys({cam,colony,modal})
 const approach=arrivalView(world,cam,audio,()=>paused)
 bind();colony.launch()
 let last=performance.now(),lastUi=-1,age=0,slow=0,lastRender=-1,lastPose=""
 function frame(now){
  sample(now)
  const rawElapsed=Math.max(0,(now-last)*.001)
  let elapsed=Math.min(.75,rawElapsed);last=now;age++
  if(monitor&&!paused&&sim.started&&elapsed>0){
   monitorTimes.push(rawElapsed*1000);if(monitorTimes.length>240)monitorTimes.shift()
   if(now>updateAt){
    const a=monitorTimes.slice().sort((x,y)=>x-y)
    const n=a.length,fps=1000*n/a.reduce((x,y)=>x+y,0)
    const info=world.renderer.info.render
    txt('benchmark',fps.toFixed(1)+' fps   ·   p95 '+a[Math.floor(.95*n)].toFixed(1)+' ms   ·   '+info.calls+' draws   ·   '+Math.round(info.triangles/1000)+'k triangles')
    updateAt=now+600
   }
  }
  let dt=Math.min(.36,elapsed)
  const presenting=modal.open&&['welcome','dedication'].includes(modal.className)
  world.sample=sim.story?.flags.carry
  const camp=sim.o?.camp,life=camp&&sim.o.life,arriving=camp&&camp.stage!=='boots'
  world.pace=life?.pace||1;world.caseKind=aboard(sim.o)?.kind
  const updateView=!presenting&&!colony.film()&&!arriving&&!life?.asleep&&!life?.rescue
  // On a slow frame at 4× the grader can move several metres. Follow its
  // final pose for this frame, while keeping driver inputs before physics.
  const followAfterStep=updateView&&colony.followingGrader
  const still=presenting&&modal.className==='welcome'&&world.software
  if(presenting)colony.pose(now/1000)
  else if(updateView&&!followAfterStep)cam.update(check||paused&&cam.mode==='drive'?0:dt,check?(now-check.start)/1000:null,paused)
  // The simulation owns its clock. Menus consume input, never ticks.
  // No active shift exists on the title, and hidden tabs cannot paint.
  if(speed!==1&&paceGuard(sim)){speed=1;txt('speed','1×');use.cancelSpeed()}
  const freeze=paused||colony.atTitle||document.hidden
  if(!freeze){
   let s=sim
   time+=elapsed*(s.won&&!s.o||s.lost?1:speed)
   const resting=life?.asleep||life?.rescue>0
   lag+=elapsed*(arriving?1:resting?32:speed)
   if(s.won)s.hatchAge+=elapsed
   let prior=s.shade
   while(lag>=STEP){
    lag-=STEP
    if(camp&&camp.stage!=='boots'){
     approach.step(s,STEP)
     if(camp.stage==='boots'){touchCamp(s.o);colony.write();lag=0}
    }else{
     if(!s.o)tick(s)
     const serial=s.o?.winter?.serial
     if(s.won&&!s.hard)colony.step()
     const alert=interruptWatch(s.o,serial)
     if(alert){
      speed=1;txt('speed','1×');use.cancelSpeed();lag=0
      notify(alert,7);audio.event('warn')
     }
     if(resting&&!life.asleep&&!life.rescue)lag=0
    }
   }
   if(!camp&&!prior&&s.shade){audio.event('warn');notify(s.o?.cell?'Ridge shadow • Night watch':'Ridge shadow • Battery supply')}
   if(!camp&&prior&&!s.shade)notify('Solar power restored')
   if(!s.o&&(s.won||s.lost)&&wonAt===null){
    wonAt=time;audio.event(s.won?'win':'warn');notify(s.won?'Habitat online':'Window closed')
    if(cam.mode==='orbit'&&s.won)cam.focus(2)
   }
   if(wonAt!==null&&time-wonAt>4.0&&!shown&&!modal.open){shown=true;setClean(false);dialog('end')}
  }
  if(followAfterStep)cam.update(dt,null,paused)
  colony.update(elapsed,now/1000,freeze)
  if(!colony.atTitle)colony.sync(now/1000)
  if(now>notice)$('toast').hidden=true
  let p=world.camera.position
  let waterPump=0
  if(sim.o?.filterRate){
   const pump=sim.o.buildings.find(b=>b.kind==='water'&&online(b))
   if(pump)waterPump=sim.o.filterRate/(1+.07*((p.x-pump.x)**2+(p.z-pump.z)**2+p.y**2))
  }
  const stackLoad=sim.o?.cell?.kw?sim.o.cell.kw/(6*(1+.032*((p.x-stackSite.x)**2+(p.z-stackSite.z)**2+p.y**2))):0
  const local=(x,z)=>1/(1+.016*((p.x-x)**2+(p.z-z)**2+(p.y-world.height(x,z)-2)**2))
  const spindle=(sim.o?.line?.motor||0)/8*local(-16,47)
  const carrierLoad=(sim.o?.line?.beltKW||0)/1.2*Math.max(local(-55,Math.min(47,Math.max(-1,p.z))),local(Math.min(-19,Math.max(-55,p.x)),47))
  const relayHum=Math.min(1,((sim.o?.authority?.homeKW||0)+(sim.o?.authority?.yardKW||0))/12)*local(93,65)
  const gr=sim.o?.civil?.pose
  const grader=gr&&gr.action!=='idle'?local(gr.x,gr.z)*(gr.action==='drive'?.35:1):0
  audio.update({...sim,rocket:Math.max(approach.heat||0,colony.flightUI.heat||0),grader,spindle,carrierLoad,relayHum,stackLoad,waterPump,drive:cam.mode==='drive'?cam.rover.speed:colony.motorSpeed,landing:sim.o?.landing??-1,scanning:colony.scanning,walk:cam.mode==='suit',moving:cam.moving,paused:freeze,distPlant:p.length(),distMine:Math.hypot(p.x+12,p.y,p.z)})
  if(!colony.atTitle){
   if(now-lastUi>90){
    refresh();lastUi=now
    if(modal.open&&modal.classList.contains('field-guide')){
     const values=['O₂ '+Math.min(100,Math.round(sim.oxygen/sim.target*100))+'%',
      sim.cap?'Battery '+Math.min(100,Math.round(sim.battery/sim.cap*100))+'%':'No battery',(sim.o?.crew||0)+' crew']
     $('panel').querySelectorAll('.fg-stats span').forEach((el,i)=>{
      if(el.lastChild?.nodeType===3&&el.lastChild.data!==values[i])el.lastChild.data=values[i]
     })
    }
   }else if(cam.mode==='orbit')positionTags()
  }
  const field=use.update(now)
  labels(sim,cam,field)
  bar.update()
  edges.update()
  if(age>4&&quality==="auto"&&adjusted!==true&&sim.started&&!check&&!paused){
   slow=elapsed>.06?slow+1:Math.max(0,slow-1)
   if(slow>7){
    const light=elapsed>.2||adjusted==='scaled'
    world.economy(light);slow=0;adjusted=light?true:'scaled'
    if(light)notify('Light graphics • Change in help')
   }
  }
  let c=world.camera,pose=[c.position.x,c.position.y,c.position.z,c.quaternion.x,c.quaternion.y,c.quaternion.z,c.fov,c.aspect].join()
  let quiet=!bar.active&&cam.mode!=='fly'&&!colony.placing&&(!sim.started||paused||sim.lost||!sim.o&&sim.hatchAge>4)
  const presentationDue=presenting&&now-lastRender>=1000/24&&(pose!==lastPose||!still&&now-lastRender>1500)
  const gameDue=!presenting&&(!quiet||pose!==lastPose||now-lastRender>(paused?1500:135))
  if(age===1||!document.hidden&&(presentationDue||gameDue)){
    colony.paint(time);approach.update(colony.atTitle?null:sim);liftoff.update(sim.o,time,colony.flightUI.id,colony.flightUI.mode)
    world.draw(time,sim,now/1000);liftoff.restore();lastRender=now;lastPose=pose
  }
  if(age===1){$('loading').style.opacity=0;setTimeout(()=>$('loading').hidden=true,450)}
  requestAnimationFrame(frame)
 }
 requestAnimationFrame(frame)
}
start().catch(e=>{console.error(e);$('loadingtext').textContent='Unable to start 3D. Try a WebGL 2 browser with hardware acceleration. '+e.message})
