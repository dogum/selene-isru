import {atMarker,highlighted,paceGuard,chapters,finales,issue,nearTarget,token,progressStory,fieldItems} from './campaign.js'
import {allowed} from './unlocks.js'

const $=id=>document.getElementById(id)
function txt(el,line){if(el.textContent!==line)el.textContent=line}
const make=(text,fn,style='')=>{
 const b=document.createElement('button')
 b.type='button';b.textContent=text;b.className=style;b.onclick=fn
 return b
}
export function storyteller({state,world,cam,colony,notify,audio,pace,close,select}){
 let shift,g,previous='',speeding='',changed=0,buttons='',messageEnd=0
 const beat=document.createElement('aside')
 beat.id='chapter-end';beat.hidden=true
 beat.innerHTML='<small></small><strong></strong><span></span>'
 document.body.append(beat)
 const name=document.createElement('input')
 name.id='colony-name';name.maxLength=24;name.placeholder='Colony name';name.autocomplete='off'
 name.setAttribute('aria-label','Colony name');name.hidden=true
 $('orders').before(name)
 name.onkeydown=e=>{
  e.stopPropagation()
  if(e.key==='Enter')$('orders').firstElementChild?.click()
  if(e.key==='Escape')close()
 }
 function reset(){
  $('level').parentElement.hidden=false
  previous='';speeding='';buttons='';beat.hidden=true;name.hidden=true;name.value=''
  document.body.classList.remove('story')
  for(const b of $('ops').children)b.hidden=false
 }
 function query(){
  const s=state()
  if(s!==shift){reset();shift=s}
  if(!s.story){g=null;return}
  const n=s.story.chapter
  if(colony.finishedShot)cam.home()
  g=progressStory(s,cam,world)
  if(n!==s.story.chapter){
   const ch=chapters[n-1]
   // At first handover leave the parked cab for the dispatcher's view.
   if(n===3&&cam.mode==='drive')cam.home()
   beat.querySelector('small').textContent='0'+n+'   /   '+ch.title+'   ✓'
   beat.querySelector('strong').textContent=n===6?s.o.cell.name:finales[n-1]
   beat.querySelector('span').textContent=n===6?finales[n-1]:['','Crew channel   /   Reyes','Crawler 01   /   Radio control unlocked','Workshop   /   Kite and lab unlocked','North Depot   /   Manifest received','','Flight programme   /   Orbit ahead'][n-1]
   beat.hidden=false;messageEnd=performance.now()+5300
   beat.getAnimations().forEach(a=>{a.currentTime=0})
   audio.event('win')
   world.renderer.shadowMap.needsUpdate=true
   colony.write()
  }
  if(previous!==token(g)||speeding&&paceGuard(s)){
   changed=performance.now();previous=token(g)
   if(speeding){pace(1);speeding=''}
   buttons=''
  }
  return g
 }
 function run(cmd,fromCard=false){
  const s=state()
  if(!s.story||colony.placing||colony.atTitle||colony.film()||colony.motorActive)return
  query()
  if(cmd!==token(g))return notify('Assignment changed · Check the marker')
  if(g.cmd==='nameColony'&&!fromCard){
   select(g.target,cam.mode!=='suit')
   name.dataset.focus='yes'
   return
  }
  if(g.cmd==='nameColony'&&!/[\p{L}\p{N}]/u.test(name.value)){name.focus();notify('Give the colony a name');return}
  close()
  const before=g
  const message=issue(s,cam,world,cmd,{
   name:name.value,
   walk:(p,r)=>cam.walkNear(p,r)?'Walking to '+p.name+' · WASD to steer':'No clear path · Move closer on foot',
   pace:()=>{
    if(g.id==='touchdown'){
     colony.action('arrival.watch');return 'Tern on final · Live camera'
    }
    speeding=speeding?'':cmd;pace(speeding?4:1)
    return speeding?'4× until the next decision':'Normal speed'
   },
   native:id=>{colony.action(id)}
  })
  if(!s.story)reset()
  if(before.cmd==='pace'&&speeding&&cam.mode==='overview'){
   const target=fieldItems(s,cam,world,before).find(p=>p.objective)
   if(target)cam.setCenter(target.x,target.z,Math.min(52,Math.max(21,cam.overviewSpan)))
  }
  world.renderer.shadowMap.needsUpdate=true
  audio.event(g?.id==='cut'?'start':g?.id==='pipe'||g?.id==='dock'?'latch':'select')
  if(message&&typeof message==='string')notify(message)
  query();colony.write();buttons=''
 }
 // Placement owns the action strip and pointer, never the campaign goal.
 // Keep reading the live objective even when hit testing is suspended.
 let buildQuery=-Infinity
 function building(s,t){
  if(s!==shift||!g||t-buildQuery>125){query();buildQuery=t}
  if(!g||!s.story)return
  if(performance.now()>messageEnd)beat.hidden=true
  heading(chapters[s.story.chapter-1])
 }
 function heading(ch){
  txt($('episode'),'0'+ch.no+'   /   '+ch.title)
  txt($('goal'),g.label)
  txt($('status'),g.why)
  const pct=Number.isFinite(g.progress)?Math.max(0,Math.min(1,g.progress)):null
  $('level').parentElement.hidden=pct===null
  $('level').style.width=((pct||0)*100)+'%'
  txt($('progress'),ch.no===1?'Moon to orbit':ch.no===8?'Flight programme':ch.no<3?'Surface crew':ch.no===3?'Field operations':'Radio control')
 }
 function paint(s,items){
  if(!s.story||!g||colony.atTitle)return
  const ch=chapters[s.story.chapter-1],t=performance.now()
  if(t>messageEnd)beat.hidden=true
  document.body.classList.add('story')
  $('entry').hidden=true
  if(s.o){
   for(const b of $('ops').children)b.hidden=!allowed(s,b.dataset.do)
   if(!allowed(s,'night'))$('nightButton').hidden=true
   if(!allowed(s,'arrival'))$('supplyButton').hidden=true
   if(!allowed(s,'drive'))$('drive').hidden=true
   if(ch.no<7)$('waymark').hidden=true
  }
  heading(ch)
  if(colony.placing||colony.film()||colony.motorActive){buttons='';return}
  const p=items.find(a=>a.objective)
  if(!p)return
  if(name.dataset.focus&&!cam.transitioning&&!name.hidden&&!$('unit').hidden&&!$('unit').style.visibility){
   delete name.dataset.focus
   name.focus({preventScroll:true})
  }
  const near=nearTarget(g,p,cam),assist=g.cmd?.startsWith('manual.')
  const [x,z]=cam.getPosition()
  const dist=Math.ceil(Math.hypot(p.x-x,p.z-z))
  const request=token(g),action=p.actions[0].label,fast=request===speeding
  const walking=!near&&cam.hiking,guard=g.cmd==='pace'&&paceGuard(s)
  txt($('prompt'),(walking?'Approaching   /   ':'')+p.name+(!near?'   ·   '+dist+' m':fast?'   /   4×':''))
  const stuck=t-changed>15500
  const voice=s.o?.crew?(ch.no%2?'Reyes':'Park'):'Flight'
  txt($('desc'),stuck?voice+'   /   “'+g.hint+'”':!near?ch.no===1?'Follow the gold marker or walk there with the route button.':'Follow the marker. Use E up close, or select the card for a route.':
   ch.no===1&&!s.started?'Press E to cut ice. We’re building a ship for orbit.':
   assist?'The Cruiser brakes at the beacon. WASD for manual driving.':
   cam.mode==='drive'&&g.cmd!=='pace'?'E   ·   '+action+'   /   '+g.hint:
   fast?'Back to normal speed at the next decision.':
   g.id==='touchdown'?'Watch the final approach at normal speed.':
   guard?guard+' · '+g.hint:
   g.cmd==='pace'?'Select the marked card for 4× until the next decision.':
   g.cmd?.startsWith('add.')?'B to build   ·   '+g.hint:
   ch.no>=3||cam.mode==='overview'?g.hint:'E at the marker   ·   WASD to move   ·   V for Overview')
  const here=atMarker(g,p,cam)
  const value=[request,action,fast,walking,cam.mode,here].join('/')
  if(buttons!==value||!$('actions').querySelector('.story-act')){
   buttons=value
   const label=ch.no>1&&!here?assist&&cam.mode==='drive'?'Check course':'Locate '+p.name:fast?'Resume 1×':walking?'On foot…':action
   const task=g
   const primary=make(label,()=>{
    if(state()!==s||!s.story||!query()||token(g)!==request)return
    const marker=fieldItems(s,cam,world,g).find(a=>a.objective)
    if(here&&!atMarker(g,marker,cam))return notify('Move back to the marker')
    highlighted(s,task,run,id=>{
     if(assist&&cam.mode==='drive')return notify(g.why)
     select(id,true)
     if(task.cmd==='nameColony')name.dataset.focus='yes'
    },marker,cam)
   },'story-act primary')
   primary.disabled=walking&&ch.no===1
   const controls=[primary]
   if(ch.no===1&&!near)controls.push(make('Locate',()=>{if(state()===s)select(p.id,true)}))
   $('actions').replaceChildren(...controls)
  }
 }
 return {run,paint,building,query,reset,items:()=>fieldItems(state(),cam,world,query()),
  card(p){name.hidden=!p.objective||g?.cmd!=='nameColony'},
  get fast(){return !!speeding},
  cancelSpeed(){speeding='';buttons=''},
  get current(){return g}}
}
