import {displayKey,revision} from './controls-profile.js'
import {activeSortie} from './sorties.js'
import {atMarker} from './campaign.js'
import {storyteller} from './story-play.js'
import {Vector3} from 'three'
import {stations,stationAction} from './stations.js'
import {surfacePick,anchor,statusText,flag,alerts,cardPosition} from './surface.js'
import {icon} from './icons.js'

const $=id=>document.getElementById(id)
const put=(node,text)=>{if(node.textContent!==text)node.textContent=text}
import {byId as buildingById} from './layout.js'
export function interaction({world,cam,colony,audio,modal,notify,command,pace,state}){
 const ui=document.createElement('div')
 ui.id='surface-ui'
 ui.innerHTML=`
  <button id="incident" hidden aria-live="polite"><i>!</i><span></span>${icon('arrow')}</button>
  <button id="use-hint" hidden><kbd>E</kbd><span></span></button>
  <svg id="trace" hidden><line/><circle r="5"/></svg>
  <section id="unit" hidden aria-label="Equipment controls">
   <div class="unit-bar"><i></i><strong></strong><button aria-label="Close card" title="Close (Esc)">×</button></div>
   <div id="unit-status"></div><p id="why"></p>
   <div id="orders"></div>
   <details><summary>Details</summary><div id="reading"></div></details>
  </section>`
 document.body.append(ui)
 const card=$('unit'),orders=$('orders'),trace=$('trace'),hint=$('use-hint'),incident=$('incident')
 const leader=trace.querySelector('line'),dot=trace.querySelector('circle'),details=card.querySelector('details')
 const alarm=alerts(),point=new Vector3()
 const heads=['mission','weather','ops','task','views','guideview','toast','entry','incident','resources','tools'].map($)
 let items=[],stamp=-Infinity,shift,selected='',inMode='',target='',lastActions='',lastIcon='',lastPick=-Infinity
 let holding=false,incidentId='',lastMode='',lastLeg=''
 const enabled=()=>!world.buildInput?.active&&!colony.atTitle&&!colony.placing&&!colony.film()&&!document.body.matches('.welcoming,.clean,.landing,.placing,.arriving,.offshift')
 const story=storyteller({world,cam,colony,audio,modal,notify,pace,close,state,select:(...args)=>select(...args)})
 const outside=()=>state().story&&['orbit','drive'].includes(cam.mode)||cam.mode==='suit'||cam.mode==='overview'
 const refresh=()=>{const s=state();items=s.story&&!activeSortie(s)?story.items():stations(s,cam,world);stamp=performance.now();return items}
 const byId=id=>items.find(p=>p.id===id)
 const pick=(x=innerWidth/2,y=innerHeight/2,touch=false,roots=null)=>surfacePick(world.camera,items,world.height,x,y,innerWidth,innerHeight,cam.mode==='suit',touch,roots)
 function close(){
  card.hidden=true;trace.setAttribute('hidden','');details.open=false
  selected='';inMode='';world.cardOpen=false;lastActions='';holding=false;lastPick=-Infinity
  cam.syncPointer()
 }
 function choose(id,locate=false){
  if(!enabled())return false
  const p=byId(id)
  if(!p)return false
  if(modal.open)colony.close()
  if(locate&&colony.motorActive)colony.action('motorOverview')
  if(locate)cam.setCenter(p.x,p.z,Math.max(24,Math.max(p.w,p.d)*3.2)/Math.min(1,world.camera.aspect))
  if(selected!==id){details.open=false;lastActions=''}
  world.cardOpen=true;selected=id;inMode=cam.mode;cam.syncPointer()
  hint.hidden=true;holding=false
  if(incidentId===id){alarm.dismiss();incident.hidden=true}
  audio.event('select');render(p)
  return true
 }
 card.querySelector('.unit-bar button').onclick=close
 orders.onpointerdown=()=>{holding=true}
 for(const ev of ['pointercancel','pointerup','blur'])window.addEventListener(ev,()=>{holding=false})
 incident.onclick=()=>{
  refresh()
  if(!choose(incidentId,true))incident.hidden=true
 }
 function fieldFix(p){
  if(!p?.fieldFix||cam.mode!=='suit')return
  const [x,z]=cam.getPosition()
  if(Math.hypot(x-p.x,z-p.z)<=12)return p.fieldFix
 }
 function execute(id,cmd,label){
  // Validate both the physical owner and the current action. A press may
  // span a shadow, a robot arrival or a change of operating mode.
  refresh()
  const p=byId(id)
  if(!p?.actions.some(a=>a.cmd===cmd&&a.label===label)){
   if(p)render(p);else close()
   notify('Conditions changed · Check the current action');return
  }
  if(cmd==='details'){details.open=true;return}
  if(cmd.startsWith('story:')){
   story.run(cmd,true);stamp=-Infinity;return
  }
  if(cmd.startsWith('focus:')){
   if(!choose(cmd.slice(6),true))notify('Target unavailable')
   return
  }
  if(cmd.startsWith('camp.open.'))colony.action(cmd)
  else if(cmd.startsWith('first:'))command(cmd.slice(6))
  else if(cmd.startsWith('site:')){
   const message=stationAction(state(),cmd,cam)
   if(message!=null){
    world.renderer.shadowMap.needsUpdate=true
    audio.event(cmd.includes('join:')?'latch':cmd.includes('cut:')?'vent':'select')
    colony.write()
    if(message)notify(message)
   }
  }else{
   close()
   colony.action(cmd,p.fieldFix?.cmd===cmd);stamp=-Infinity;return
  }
  refresh()
  if(selected&&byId(id))render(byId(id))
  else if(selected)close()
 }
 orders.onclick=e=>{
  const b=e.target.closest('button')
  if(b&&b.dataset.owner===selected)execute(selected,b.dataset.cmd,b.dataset.label)
 }
 function render(p){
  story.card(p)
  card.hidden=false;card.dataset.state=flag(p)?'fault':p.state
  if(p.icon!==lastIcon){card.querySelector('i').innerHTML=icon(p.icon);lastIcon=p.icon}
  put(card.querySelector('strong'),p.name)
  put($('unit-status'),statusText(p));put($('why'),p.reason||'')
  put($('reading'),p.details||'')
  details.hidden=!p.details
  const key=JSON.stringify([revision,p.id,p.actions])
  if(key!==lastActions&&!holding){
   lastActions=key
   const buttons=p.actions.map(({label,cmd},i)=>{
    const b=document.createElement('button')
    b.dataset.cmd=cmd;b.dataset.label=label;b.dataset.owner=p.id;b.textContent=label
    if(!i){
     b.className=cmd.startsWith('story:')?'primary story-order':'primary'
     const k=document.createElement('kbd')
     k.textContent=displayKey('E');k.setAttribute('aria-hidden','true');b.append(k)
    }
    return b
   })
   orders.replaceChildren(...buttons)
  }
  position(p)
 }
 function position(p){
  anchor(p,world.height,point).project(world.camera)
  let x=Math.round((point.x+1)*innerWidth/2),y=Math.round((1-point.y)*innerHeight/2)
  if(!cam.transitioning&&(point.z>1||point.z< -1||x< -80||y< -80||x>innerWidth+80||y>innerHeight+80)){
   // A tall machine or a long hose can still fill the reticle when its
   // origin is out of frame. Retain the point of use in that case.
   if(cam.mode!=='suit'||pick()?.id!==p.id){close();return}
   x=innerWidth/2;y=innerHeight/2
  }
  if(cam.transitioning){card.style.visibility='hidden';trace.setAttribute('hidden','');return}
  card.style.visibility=''
  const w=card.offsetWidth,h=card.offsetHeight
  if(!holding&&!card.matches(':hover')){
   const guards=heads.filter(Boolean).map(a=>a.getBoundingClientRect()).filter(a=>a.width&&a.height)
   const box=cardPosition(x,y,w,h,innerWidth,innerHeight,guards)
   card.style.left=box.left+'px';card.style.top=box.top+'px'
  }
  const rect=card.getBoundingClientRect()
  trace.removeAttribute('hidden')
  const cx=Math.min(rect.right,Math.max(x,rect.left)),cy=Math.min(rect.bottom,Math.max(y,rect.top))
  for(const [k,val] of Object.entries({x1:x,y1:y,x2:cx,y2:cy}))leader.setAttribute(k,val)
  dot.setAttribute('cx',x);dot.setAttribute('cy',y)
 }
 function use(){
  if(!enabled()||colony.motorActive||!outside()||modal.open)return false
  refresh()
  const s=state()
  // In reach, the job wins even if the reticle hits a nearby machine.
  // An explicitly selected card keeps its printed E action.
  const marker=items.find(a=>a.objective)
  if(!selected&&marker&&atMarker(story.current,marker,cam)){
   story.run(marker.actions[0].cmd)
   stamp=-Infinity;return true
  }
  if(selected){
   const a=orders.firstElementChild
   if(a)execute(selected,a.dataset.cmd,a.dataset.label)
   else close()
   return true
  }
  const p=cam.mode==='suit'&&pick()
  const leg=items.find(a=>a.sortie)
  if(leg){
   if(p&&!p.sortie&&!leg.sortie.near)choose(p.id)
   else execute(leg.id,leg.actions[0].cmd,leg.actions[0].label)
   return true
  }
  if(s.story&&!activeSortie(s)){
   const goal=items.find(a=>a.objective)
   if(goal&&(p?.objective||cam.mode==='drive'||s.story.chapter===1&&(!p||story.current.range))){
    if(!cam.hiking||goal.actions[0].label===goal.objective)story.run(goal.actions[0].cmd)
    stamp=-Infinity;return true
   }
   if(p)choose(p.id)
   return true
  }
  // On the first frame the camera may still be settling into the suit.
  if(!s.started){
   command('start');stamp=-Infinity;return true
  }
  if(p){
   const fix=fieldFix(p)
   if(fix){execute(p.id,fix.cmd,fix.label);return true}
   const a=p.actions[0]
   if(!s.o&&!s.kit&&a?.cmd.startsWith('first:'))execute(p.id,a.cmd,a.label)
   else choose(p.id)
   return true
  }
  if(!s.o&&s.started&&!s.won&&!s.lost&&!s.kit){
   if(!s.builtP)command(s.builtB?'pipe':'belt')
   else choose('plant',true)
   return true
  }
  return false
 }
 hint.onclick=use
 world.pointUse=(x,y,type)=>{
  if(!enabled()||colony.motorActive||!outside()||cam.transitioning)return false
  refresh()
  const p=pick(x,y,type==='touch',type==='mouse'&&cam.mode==='suit'?world.pickRoots:null)
  if(p)return choose(p.id)
  if(selected){close();return cam.mode==='suit'}
  return false
 }
 // Point through the exposed part of a dock to change focus in one click.
 $('stage').addEventListener('pointerdown',e=>{
  if(modal.open&&!modal.matches(':modal')&&enabled()){
   // Let the same press pick a machine before restoring mouse look.
   if(cam.mode==='suit'&&e.pointerType==='mouse')cam.deferLook()
   colony.close()
  }
 },true)
 const select=(id,locate=false,bearing=false)=>{
  refresh()
  const p=byId(id)
  // An edge marker has no on-screen machine to anchor a card to. Offer
  // the same walk as the corner, never collect or deliver at a distance.
  if(bearing&&cam.mode==='suit'&&p?.sortie&&!p.sortie.near){
   if(modal.open)colony.close()
   execute(id,p.actions[0].cmd,p.actions[0].label)
   return true
  }
  return choose(id,locate)
 }
 world.selectUnit=select
 function key(k){
  if(k==='escape'&&selected){close();return true}
  if(k==='e')return use()
  if(selected&&['w','a','s','d','arrowup','arrowdown','arrowleft','arrowright',' ','r','v','0','c','h'].includes(k))close()
  return false
 }
 function update(now){
  const s=state()
  if(s!==shift){
   shift=s;close();story.reset();alarm.reset();items=[];stamp=-Infinity;incident.hidden=true
  }
  const active=enabled(),live=active&&!colony.motorActive&&outside()
  if(selected&&(!live||inMode!==cam.mode||modal.open))close()
  if(!active){
   if(s.story&&!colony.atTitle&&(world.buildInput?.active||colony.placing)&&!colony.film()&&!activeSortie(s))
    story.building(s,now)
   hint.hidden=incident.hidden=true
   return null
  }
  const legKey=activeSortie(s)?s.o.eva.id+'/'+s.o.eva.carry:''
  const fresh=now-stamp>125||lastMode!==cam.mode||legKey!==lastLeg
  lastLeg=legKey
  if(fresh){refresh();lastMode=cam.mode}
  if(s.story&&!activeSortie(s))story.paint(s,items)
  if(fresh||incidentId===selected){
   const entry=alarm.poll(items,now,selected)
   incidentId=entry?.id||''
   if(entry)put(incident.querySelector('span'),entry.name+' · '+entry.status)
   incident.hidden=!entry
  }
  if(!live){hint.hidden=true;target='';return null}
  if(selected){
   const p=byId(selected)
   if(!p)close()
   else if(fresh)render(p)
   else position(p)
  }
  const aiming=cam.mode==='suit'&&!selected&&!modal.open&&!cam.transitioning
  if(aiming&&(now-lastPick>60||fresh)){
   lastPick=now
   const p=pick()
   target=p?.id||''
   const job=s.story&&items.find(a=>a.objective)
   const leg=items.find(a=>a.sortie)
   const here=atMarker(story.current,job,cam)
   if(here)target=job.id
   const fix=fieldFix(p)
   const label=fix?p.name+' · '+fix.label:p?.status?.match(/^(Servicing|Thawing|Heater without power)/)?p.name+' · '+p.status:leg?(p&&!p.sortie&&!leg.sortie.near?p.name:leg.actions[0].label):job?(here||p?.objective||s.story.chapter===1&&(!p||story.current.range)?story.fast?'Resume 1×':!here&&cam.hiking&&job.actions[0].label!==job.objective?'':job.actions[0].label:p?.name):!s.started?'Start harvester':p?.name||(!s.o&&!s.won&&!s.lost&&!s.kit?
    !s.builtB?'Build conveyor':!s.builtP?'Lay oxygen pipe':'Find O₂ plant':'')
   hint.hidden=!label
   if(label)put(hint.querySelector('span'),label)
  }else if(!aiming){hint.hidden=true;target=''}
  return cam.mode==='orbit'?null:{items,selected,target,select}
 }
 function aim(x,y){
  if(performance.now()-stamp>140)refresh()
  const id=pick(x,y)?.instance
  return id&&buildingById(state().o,id)
 }
 return {key,update,cancelSpeed:story.cancelSpeed,aim,close}
}
