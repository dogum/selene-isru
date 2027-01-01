import {displayKey,movementKeys,controllerActive,revision} from './controls-profile.js'
// Only campaign arrivals own the camera. As soon as both boots have
// touched down, the ordinary EVA controller receives the exact same pose.
import {approachStep,skipApproach,exitPose} from './arrival-camp.js'
import {landingRig} from './arrival-rig.js'
import {arrivalWindow} from './arrival-window.js'
import {sites} from './site-clock.js'

const markup=`
<div class="av-destination">
 <small>Selene &nbsp;01 &nbsp; / &nbsp; <span id="avStage">Final approach</span></small>
 <strong id="avSite"></strong>
</div>
<button id="avSkip" type="button">Skip flight</button>
<section id="avFlight">
 <div id="avAim"><svg viewBox="-36 -36 72 72" aria-hidden="true"><circle r="21"/><path d="M0 -32v17 M0 15v17 M-32 0h17 M15 0h17"/><circle r="2"/></svg></div>
 <div id="avCall" role="status"></div>
 <div class="av-tray">
  <div class="av-panel">
   <div><small>Altitude</small><span><b id="avHeight"></b> m</span></div>
   <div><small id="avDirection">Descent</small><span><b id="avRate"></b> m/s</span></div>
   <div><small>Fuel</small><span><b id="avFuel"></b> kg</span></div>
   <div><small>Slope</small><span><b id="avSlope"></b>°</span></div>
  </div>
  <div class="av-controls">
   <button id="avStick" type="button"><kbd>G</kbd><span>Take stick</span></button>
   <button id="avLens" type="button"><kbd>C</kbd><span>Landing camera</span></button>
  </div>
 </div>
 <div id="avScope">
  <canvas id="avRadar" width="304" height="304" aria-label="North up. Drag to steer the landing site. Three squares mark the cargo ships."></canvas>
  <small id="avHeading">Drag to steer</small>
 </div>
</section>
<section id="avExit" hidden>
 <small id="avResult"></small>
 <button id="avClimb" type="button"><kbd>E</kbd><span>Climb down</span></button>
 <span id="avLadder"></span>
</section>
<small id="avPaused" hidden>Paused</small>`

function radio(f,down){
 if(f.forecast.hazard)return f.forecast.hazard+' · steer for clear ground'
 if(f.manual&&!down&&f.agl<49)return 'The landing camera looks straight down between your feet.'
 if(f.manual)return 'Steer with '+movementKeys()+' or drag the radar. Guidance handles the burn.'
 if(f.t<8)return 'Three freight ships report safe landings.'
 if(f.t<17)return 'The ring marks your landing site. You can steer it with '+movementKeys()+'.'
 if(f.agl<6)return 'Stand by for contact.'
 if(f.agl<31)return 'Landing gear down and locked.'
 if(f.t>60&&f.t<68)return 'Your supplies are waiting in the three numbered holds.'
 return ''
}

// Surface radar is centred on the selected footprint. Inside the last few
// metres its accuracy stays useful even when the cue is under the nose.
function radar(canvas,c,stick){
 const f=c.flight,a=f.forecast,g=canvas.getContext('2d')
 const radius=Math.max(34,Math.hypot(f.x-a.x,f.z-a.z)*1.16),scale=123/radius
 const circle=r=>{g.beginPath();g.arc(0,0,r,0,2*Math.PI)}
 g.save();g.clearRect(0,0,304,304);g.translate(152,152)
 g.lineWidth=2;g.strokeStyle='#7bb3c574'
 for(const r of [61,123,144]){circle(r);g.stroke()}
 g.strokeStyle='#85d6f377'
 g.beginPath();g.moveTo(0,-117);g.lineTo(0,123);g.moveTo(-123,0);g.lineTo(123,0);g.stroke()
 g.fillStyle='#becbd1';g.font='bold 20px Arial';g.textAlign='center';g.fillText('N',0,-121)
 g.font='bold 21px Arial';g.fillText(Math.round(radius)+' m',0,99)
 circle(17);g.strokeStyle=a.hazard?'#ffb343':'#8ff4d5';g.lineWidth=3;g.stroke()
 for(const ship of c.cargo){
  const x=(ship.x-a.x)*scale,y=(ship.z-a.z)*scale
  const k=Math.min(1,130/Math.hypot(x,y))
  g.fillStyle=k===1?'#ffbd69':'#ddaf69ab'
  g.fillRect(k*x-6,k*y-6,12,12)
 }
 g.fillStyle='#a7f0ff'
 const x=(f.x-a.x)*scale,y=(f.z-a.z)*scale
 g.beginPath();g.moveTo(x,y-11);g.lineTo(x-8,y+9);g.lineTo(x,y+5);g.lineTo(x+8,y+9);g.fill()
 if(stick){
  g.translate(112*stick.x,112*stick.z)
  circle(19);g.fillStyle='#a7f0ffb0';g.fill()
 }
 g.restore()
}

export function arrivalView(world,cam,audio,paused=()=>false){
 const {scene,camera,height,crew}=world
 const keys=new Set()
 let current,rig,windowRig,root,skip=false,down=false,stick=null,operator
 const $=id=>root.querySelector('#av'+id)
 function text(id,v){
  const el=$(id)
  if(el.textContent!==v)el.textContent=v
 }
 function clear(){keys.clear();stick=null}
 function blocked(){return !current||current.stage==='boots'||paused()}
 function toggle(){
  if(blocked())return
  if(current.stage==='descent')current.flight.manual=!current.flight.manual
  else current.climbing=!current.climbing
  clear();audio.event('select')
 }
 function lens(){
  if(blocked()||current.stage!=='descent')return
  down=!down;audio.event('select')
 }
 function keyboard(e){
  if(!current||current.stage==='boots'||e.ctrlKey||e.metaKey||e.altKey)return
  const k=e.key.toLowerCase()
  if(k==='p'||k==='escape'||k==='tab'||document.querySelector('dialog[open]'))return
  if((k==='enter'||k===' ')&&e.target?.tagName==='BUTTON')return
  e.preventDefault();e.stopImmediatePropagation()
  if(e.type==='keyup'){keys.delete(k);return}
  if(e.repeat||blocked())return
  if(current.stage==='descent'){
   if(k==='g')return toggle()
   if(k==='c')return lens()
   if(['a','d','w','s','arrowup','arrowdown','arrowleft','arrowright'].includes(k))current.flight.manual=true
  }else{
   if(k==='e'||k==='enter')return toggle()
   if(['w','s','arrowup','arrowdown'].includes(k))current.climbing=false
  }
  keys.add(k)
 }
 function drag(e){
  const disk=$('Radar')
  if(blocked()||current.stage!=='descent'||!disk.hasPointerCapture(e.pointerId))return
  const r=disk.getBoundingClientRect(),x=(e.clientX-r.x)*2/r.width-1,z=(e.clientY-r.y)*2/r.height-1
  const d=Math.max(1,Math.hypot(x,z))
  stick={x:x/d,z:z/d};current.flight.manual=true
 }
 function mount(){
  root=document.createElement('section');root.id='suArrival'
  root.setAttribute('aria-label','Lunar approach')
  root.innerHTML=markup
  document.body.append(root)
  $('Skip').onclick=()=>{if(!blocked())skip=true}
  $('Climb').onclick=$('Stick').onclick=toggle
  $('Lens').onclick=lens
  $('Radar').onpointerdown=e=>{e.currentTarget.setPointerCapture(e.pointerId);drag(e)}
  $('Radar').onpointermove=drag
  $('Radar').onlostpointercapture=()=>{stick=null}
  window.addEventListener('blur',clear)
  window.addEventListener('keydown',keyboard,true)
  window.addEventListener('keyup',keyboard,true)
  operator=scene.getObjectByName('EVA • surface operator')
 }
 function step(s,dt){
  const o=s.o,c=o.camp
  if(c.stage==='boots')return
  const pressed=(a,b)=>Number(keys.has(a)||keys.has(b))
  const x=pressed('d','arrowright')-pressed('a','arrowleft')
  const z=pressed('s','arrowdown')-pressed('w','arrowup')
  const before=c.stage,wasSkipped=skip,stepBefore=Math.floor(15*c.rung)
  if(skip)skipApproach(c,height)
  else approachStep(c,dt,height,stick||{x,z,climb:z})
  if(!skip&&c.stage==='ladder'&&Math.floor(15*c.rung)!==stepBefore)audio.event('pin')
  if(before!==c.stage){
   clear();skip=false
   audio.event(c.stage==='ladder'?'touchdown':wasSkipped?'latch':'land')
   if(c.stage==='boots'){
    const [x,z,az,look]=exitPose(c)
    if(wasSkipped)cam.restore({camera:{view:'suit',boots:[x,z],az,look,range:3.6}})
    else cam.suitAt(x,z,az,look)
    cam.update(0)
   }
  }
 }
 let shortcuts=-1
 function update(s){
  const o=s?.o,c=o?.camp
  if(c!==current){
   rig?.dispose();rig=null;current=c;down=false;skip=false;clear()
   if(c)rig=landingRig(scene,camera,height,crew,c)
  }
  const active=c&&c.stage!=='boots'
  if(!active){
   if(root&&!root.hidden){
    root.hidden=true;document.body.classList.remove('arriving')
    windowRig?.hide()
   }
   rig?.update(o)
   return
  }
  if(!root)mount()
  if(shortcuts!==revision){
   shortcuts=revision
   for(const [id,k] of [['Stick','G'],['Lens','C'],['Climb','E']])
    $(id).querySelector('kbd').textContent=displayKey(k,'arrival')
   text('Ladder',controllerActive?'Left stick · down to descend, up to climb':
    'Hold '+displayKey('S','arrival')+' to descend · '+displayKey('W','arrival')+' to climb back')
  }
  root.hidden=false;document.body.classList.add('arriving')
  if(operator)operator.visible=false
  if(paused())clear()
  $('Paused').hidden=!paused()
  const f=c.flight,ladder=c.stage==='ladder'
  $('Exit').hidden=!ladder;$('Flight').hidden=ladder
  text('Stage',ladder?'Surface':down?'Landing camera':'Final approach')
  text('Site',sites[f.site].name)
  text('Skip',ladder?'Skip ladder':'Skip flight')
  if(ladder){
   windowRig?.hide()
   $('Result').classList.toggle('unsafe',f.rough)
   text('Result',f.rough?f.why+' · two meals lost':'Contact light · hatch clear')
   $('Climb').lastElementChild.textContent=c.climbing?'Stop on ladder':'Climb down'
  }else{
   windowRig??=arrivalWindow(scene,camera,height)
   const marker=windowRig.aim(f,down)
   const aim=$('Aim')
   aim.hidden=marker.z>1||marker.z< -1||Math.abs(marker.x)>.79||marker.y<-.54||marker.y>.72
   if(!aim.hidden){
    aim.style.left=50*(1+marker.x)+'%';aim.style.top=50*(1-marker.y)+'%'
    aim.classList.toggle('unsafe',!!f.forecast.hazard)
   }
   const msg=radio(f,down)
   $('Call').hidden=!msg;text('Call',msg)
   $('Call').classList.toggle('unsafe',!!f.forecast.hazard)
   text('Height',f.agl.toFixed(f.agl>60?0:1))
   text('Rate',Math.abs(f.vy).toFixed(1));text('Direction',f.vy>0?'Climb':'Descent')
   text('Fuel',Math.round(f.fuel).toString())
   text('Slope',f.forecast.slope.toFixed(1))
   text('Heading',f.manual?'Stick active':'Drag to steer')
   const g=$('Stick'),l=$('Lens')
   g.lastElementChild.textContent=f.manual?'Hold target':'Take stick'
   g.classList.toggle('active',f.manual)
   l.lastElementChild.textContent=down?'Cabin window':'Landing camera'
   radar($('Radar'),c,stick)
  }
  rig.update(o)
 }
 return {update,step,get active(){return !!current&&current.stage!=='boots'},
  get heat(){return current?.stage==='descent'?current.flight.throttle:0}}
}
