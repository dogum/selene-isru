import {controller} from './controller.js'
import {bindings,profile,applyPreferences,savePreferences,makeProfile,acceptedKey,swap,keyName,resolve} from './controls-profile.js'

const button=(action,title,selected)=>'<button data-menu="'+action+'"'+(selected==null?'':' aria-pressed="'+selected+'"')+'>'+title+'</button>'
const names={main:'Paused',settings:'Settings',keys:'Keyboard',pad:'Controller'}
const entries=bindings.flatMap(([,group])=>group)
function choices(title,code,labels,current){
 return '<p>'+title+'</p><div class="qualityRow" role="group" aria-label="'+title+'">'+Object.entries(labels)
  .map(([k,label])=>button(code+'.'+k,label,current===k)).join('')+'</div>'
}
function keyboard(){
 let i=0
 return '<p>Choose an action, then press a key. Two actions swap if they share a key. Esc cancels.</p>'+
  bindings.map(([group,items])=>'<h3>'+group+'</h3>'+items.map(([k,name])=>
    button('bind.'+i++,name+'<kbd>'+keyName(profile.keys[k])+'</kbd>')).join('')).join('')+
  '<p>Tab, Esc, Enter and the arrow keys stay available for menus and movement.</p>'+button('reset','Restore default keys')
}
function pad(w){
 const rows=[
  ['Left stick','Walk, steer or fly. Click to run.'],
  ['Right stick','Look around. Click for lights.'],
  ['Triggers','Zoom out and in'],
  ['A / B','Use / jump or brake'],
  ['X / Y','Camera / overview'],
  ['LB / RB','Drive / highlighted action'],
  ['D-pad','↑ Map · ↓ Night watch · ← Build · → Colony'],
  ['Menu / View','Pause menu / pause clock'],
  ['In a panel','D-pad to browse, A to choose, B to leave. Right stick scrolls.'],
  ['Building','D-pad and A to choose. RB to place, X to rotate, B to cancel.'],
  ['Approach','A to take control or start down the ladder'],
  ['In flight','A for guidance, Y for chart, LB / RB to bank. View selects the flight controls.']
 ]
 return '<div id="padState">'+(w.padBlocked?'Controller access is unavailable on this page.':w.padPresent?'Connected':'Press a button on a standard controller')+'</div>'+
  button('enable',profile.pad?'Controller on':'Controller off',profile.pad)+
  '<dl>'+rows.map(([name,value])=>'<dt>'+name+'</dt><dd>'+value+'</dd>').join('')+'</dl>'
}
// The shift menu alone owns a pause, never the ordinary work panels.
export function pauseMenu({world,cam,colony,setPause,paused,quality,graphics,sound,toggle}){
 const box=document.createElement('dialog')
 box.id='shiftMenu'
 box.setAttribute('aria-labelledby','menuHeading')
 document.body.append(box)
 applyPreferences(world)
 globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').addEventListener?.('change',()=>applyPreferences(world))
 world.pollController=controller(world,colony,box)
 let current='main',initial=false,binding=null
 function settings(){
  return choices('Graphics','quality',{auto:'Auto',full:'Full',ultra:'Ultra',lean:'Light'},quality())+
   choices('Text size','size',{regular:'100%',large:'115%',larger:'130%'},profile.size)+
   choices('Motion','motion',{system:'System',reduce:'Reduced',full:'Full'},profile.motion)+
   button('sound',sound()?'Sound on':'Sound off',sound())+button('keys','Keyboard')+button('pad','Controller')
 }
 function status(text){box.querySelector('[role=status]').textContent=text}
 function page(next,focus='',message=''){
  const y=current===next?box.scrollTop:0
  current=next;binding=null;box.dataset.page=next
  box.innerHTML='<div class="menuName">SELENE &nbsp; / &nbsp; '+(colony.flightUI.locked?'Flight':'Surface')+'</div>'+
   '<h2 id="menuHeading">'+names[next]+'</h2>'+
   (next==='main'?button('resume','Resume')+button('save','Save')+button('settings','Settings')+button('title','Back to title'):
    (next==='settings'?settings():next==='keys'?keyboard():pad(world))+button('back','Back'))+
   '<div role="status"></div>'
  status(next==='main'?'Progress saves on this device.':message)
  box.scrollTop=y
  const target=box.querySelector('[data-menu="'+focus+'"]')||box.querySelector('button')
  target.focus({preventScroll:true})
  if(box.open&&focus)target.scrollIntoView({block:'nearest'})
 }
 function save(key,message){
  page(current,key,savePreferences(world)?message:'For this tab only. Storage is unavailable.')
 }
 function hide(){
  box.close()
  cam.locked=colony.locked
  setPause(initial)
 }
 function back(){
  if(binding!==null)return page('keys','bind.'+binding)
  if(current==='main')hide()
  else page(current==='settings'?'main':'settings',current)
 }
 box.addEventListener('cancel',e=>{e.preventDefault();back()})
 // Handle this before a held key can reach a truck or cabin controller.
 world.menuKey=e=>{
  if(!box.open)return false
  e.stopImmediatePropagation()
  if(e.key==='Escape'){
   e.preventDefault();if(!e.repeat)back()
  }else if(binding!==null){
   e.preventDefault()
   if(e.repeat||e.isComposing)return true
   const k=e.key.toLowerCase()
   if(!acceptedKey(k)||e.altKey||e.ctrlKey||e.metaKey){
    status('Use a letter, number, punctuation, Shift or Space. Esc cancels.')
    return true
   }
   const [action,name]=entries[binding],previous=resolve(profile,k)
   const other=entries.find(([key])=>key===previous)
   swap(profile,action,k)
   save('bind.'+binding,name+' · '+keyName(k)+(other&&other[0]!==action?'   /   '+other[1]+' · '+keyName(profile.keys[other[0]]):''))
  }
  return true
 }
 box.onclick=e=>{
  const b=e.target.closest('button'),key=b?.dataset.menu
  if(!key)return
  if(key==='resume'){initial=false;hide();return}
  if(key==='back')return back()
  if(key==='save'){
   status(colony.write('manual')?'Manual save complete.':'Save failed. Keep this tab open.')
   return
  }
  if(key==='title'){hide();colony.action('title');return}
  if(key in names)return page(key)
  const [code,value]=key.split('.')
  if(code==='bind'){
   if(binding!==null)page('keys',key)
   binding=Number(value)
   const row=box.querySelector('[data-menu="'+key+'"]')
   row.dataset.listening=''
   row.querySelector('kbd').textContent='Press a key'
   status('Esc cancels.')
   return
  }
  if(key==='sound')toggle()
  else if(code==='quality')graphics(value)
  else{
   if(key==='reset')profile.keys=makeProfile().keys
   else if(key==='enable')profile.pad=!profile.pad
   else if(code==='motion'||code==='size')profile[code]=value
   return save(key)
  }
  page(current,key)
 }
 return ()=>{
  if(box.open||colony.atTitle)return
  initial=paused()
  colony.flightUI.release()
  cam.locked=true
  setPause(true)
  page('main')
  box.showModal()
 }
}
