// The graphics flight has its own page, renderer and disposable copy of the
// ridge. Neither the operator's slot nor a live autopilot is a test fixture.
import {freshVisit} from './ridge-snapshot.js'
import {operate} from './occupation.js'
import {STEP} from './sim.js'
import {longest,startSeason} from './season.js'
import {startFlight,stepFlight} from './flight.js'

export const passes=['Village','Waterworks','Motor pool','Foundry','Pad camera','Overview']
export function trialSite(){
 const data=freshVisit(),o=data.sim.o,w=startSeason(o)
 // Sample inside a fully charged deep crossing and hold the shuttle on
 // the deck until the fifth pass. The factory and traffic run at 1×.
 w.start=o.t-1200;w.trained=true;w.next=o.t+2000
 w.forecast=[{start:o.t-60,end:o.t-60+longest.span,name:'Deep winter',hour:longest.hour,warned:true}]
 const pad=o.layout.items.find(b=>b.kind==='pad'&&b.ship?.progress===1)
 Object.assign(pad.ship,{repeat:false,countdown:null,flight:null})
 return {data,pad}
}
export function stats(samples){
 const ms=samples.map(a=>a.ms).sort((a,b)=>a-b)
 if(!ms.length)return 'No frames'
 const fps=1000*ms.length/ms.reduce((a,b)=>a+b,0)
 const percentile=q=>ms[Math.ceil(q*ms.length)-1].toFixed(1)
 const peak=k=>Math.max(...samples.map(a=>a[k]))
 return fps.toFixed(1)+' fps · p95 '+percentile(.95)+' ms · p99 '+percentile(.99)+' ms · '+peak('calls')+' draws · '+Math.round(peak('triangles')/1000)+'k tris'
}
export function graphicsTrial(world,cam,colony,liftoff,mode){
 const {data,pad}=trialSite(),s=data.sim,o=s.o,{camera:c,renderer,height:h}=world
 const $=id=>document.getElementById(id),banner=$('benchmark')
 document.title='Graphics test · Selene'
 document.body.classList.add('clean','testing')
 colony.trial(data);cam.tour();cam.update(0,0,true)
 const f=startFlight(pad.ship.design)
 stepFlight(f,.85)
 const samples=[]
 let prev,last,lag=0,done=false,i=-1,phaseTime=0,flightTime=0
 function shot(x,y,z,a,b,d,fov=60){
  c.position.set(x,h(x,z)+y,z)
  c.lookAt(a,h(a,d)+b,d)
  c.fov=fov;c.updateProjectionMatrix();c.updateMatrixWorld()
 }
 function frame(now){
  if(done)return
  const ms=now-(prev??now)
  if(last&&ms>0)samples.push({...last,ms})
  prev=now
  phaseTime+=ms*.001
  // Never skip a view because driver startup took more than two seconds.
  // On very slow renderers each pass must still submit a whole frame.
  if(phaseTime>=(i<0?2:6)){
   phaseTime=0
   if(++i===passes.length)return finish(false)
  }
  const u=i<0?0:phaseTime/6
  lag+=Math.min(.25,ms*.001)
  while(lag>=STEP){operate(s,h);lag-=STEP}
  const angle=.56+u*.39
  switch(Math.max(0,i)){
   case 0:shot(13-18*u,2.1,7.7,0,1.9,0,68);break
   case 1:shot(-17+46*u,9+7*u,-7,-2+43*u,1,-37);break
   case 2:shot(59-47*u,2.8,24,41-47*u,1.6,27,73);break
   case 3:shot(-57-49*u,4+5*u,-18,-76-37*u,1.8,-29,66);break
   case 4:shot(-38,4,100,pad.x,7,pad.z);break
   case 5:shot(-25+105*Math.sin(angle),206+54*u,22+105*Math.cos(angle),-25,0,22,56);break
  }
  colony.paint(s.t)
  // The launch director samples the real integrator independent of FPS.
  // Keep the shot separate from the shuttle's operating orders.
  if(i===4){
   const dt=phaseTime-flightTime
   if(dt>0)stepFlight(f,dt)
   flightTime=phaseTime
   pad.ship.flight=f
  }
  liftoff.update(o,s.t,i===4?pad.id:null,i===4?'pad':null)
  world.draw(s.t,s,s.t)
  liftoff.restore()
  pad.ship.flight=null
  last=i<0?null:{i,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles}
  $('loading').hidden=true;$('toast').hidden=true;banner.hidden=false
  banner.textContent=i<0?'Warming up…':'Meridian   /   '+passes[i]+'   ·   '+Math.ceil(36-6*i-phaseTime)+' s'
  requestAnimationFrame(frame)
 }
 function finish(cancelled){
  if(done)return
  done=true;banner.hidden=true;$('loading').hidden=true
  const canvas=renderer.domElement
  const text=['Selene 3.4 · Meridian · Deep winter · '+mode+(world.software?' (software)':'')+' · '+canvas.width+' × '+canvas.height+' · '+samples.length+(samples.length===1?' frame':' frames'),
   stats(samples),...passes.map((p,i)=>p+'   '+stats(samples.filter(a=>a.i===i)))].join('\n')
  const modal=$('modal')
  modal.className='desk summary'
  $('panel').innerHTML='<div class="eyebrow">Selene / Graphics test</div><h2>'+(cancelled?'Test interrupted':'Winter on the ridge')+'</h2>'+
   (cancelled?'<p>Keep this tab visible during the test.</p>':'<p>Peak draws and triangles include the shadow pass. Lower frame times mean steadier motion.</p><textarea id="trialReadout" rows="10" readonly aria-label="Graphics test results"></textarea>')+
   '<div class="row">'+(cancelled?'':'<button id="trialCopy" class="primary">Copy results</button>')+'<button id="again">Run again</button><button id="exitTrial">Return to game</button></div>'
  if(!cancelled){
   const area=$('trialReadout')
   area.value=text;area.onclick=()=>area.select()
   $('trialCopy').onclick=async()=>{
    area.select()
    try{await navigator.clipboard.writeText(text);$('trialCopy').textContent='Copied'}
    catch{$('trialCopy').textContent='Selected · copy text'}
   }
  }
  $('again').onclick=()=>location.reload()
  $('exitTrial').onclick=()=>{
   if(window.opener)window.close()
   else location.replace(location.pathname)
  }
  modal.oncancel=e=>e.preventDefault()
  modal.showModal();($('trialCopy')||$('again')).focus({preventScroll:true});modal.scrollTop=0
 }
 $('show').onclick=()=>finish(true)
 $('show').querySelector('span').textContent='End test'
 document.addEventListener('visibilitychange',()=>{if(document.hidden)finish(true)})
 window.addEventListener('keydown',e=>{if(e.key==='Escape')finish(true)})
 requestAnimationFrame(frame)
}
