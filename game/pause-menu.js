// A native modal keeps Tab, controller focus and clicks out of the flight
// controls. This menu alone owns a pause, never the ordinary work panels.
export function pauseMenu({cam,colony,setPause,paused,quality,graphics,sound,toggle}){
 const box=document.createElement('dialog')
 box.id='shiftMenu'
 box.setAttribute('aria-labelledby','menuHeading')
 document.body.append(box)
 let settings=false,initial=false
 const button=(action,title,selected)=>'<button data-menu="'+action+'"'+(selected==null?'':' aria-pressed="'+selected+'"')+'>'+title+'</button>'
 function page(value){
  settings=value
  box.innerHTML='<div class="menuName">SELENE &nbsp; / &nbsp; '+(colony.flightUI.locked?'Flight':'Surface')+'</div>'+
   '<h2 id="menuHeading">'+(value?'Settings':'Paused')+'</h2>'+
   (value?'<p>Graphics</p><div class="qualityRow">'+['auto','full','lean'].map((key,i)=>button(key,['Auto','Full','Light'][i],quality()===key)).join('')+'</div>'+
    button('sound',sound()?'Sound on':'Sound off',sound())+button('back','Back'):
    button('resume','Resume')+button('save','Save')+button('settings','Settings')+button('title','Back to title'))+
    '<div role="status">'+(value?'':'Progress saves on this device.')+'</div>'
  box.querySelector('button')?.focus()
 }
 function hide(){
  box.close()
  cam.locked=colony.locked
  setPause(initial)
 }
 function back(){
  if(settings)page(false)
  else hide()
 }
 box.addEventListener('cancel',e=>{e.preventDefault();back()})
 window.addEventListener('keydown',e=>{
  if(!box.open)return
  e.stopImmediatePropagation()
  if(e.key==='Escape'){e.preventDefault();if(!e.repeat)back()}
 },true)
 box.onclick=e=>{
  const key=e.target.closest('button')?.dataset.menu
  if(!key)return
  if(key==='resume'){initial=false;hide();return}
  if(key==='settings')return page(true)
  if(key==='back')return back()
  if(key==='save'){
   box.querySelector('[role=status]').textContent=colony.write('manual')?'Manual save complete.':'Save failed. Keep this tab open.'
   return
  }
  if(key==='title'){
   hide();colony.action('title');return
  }
  if(key==='sound')toggle()
  else graphics(key)
  page(true)
  box.querySelector('[data-menu="'+key+'"]').focus()
 }
 return ()=>{
  if(box.open||colony.atTitle)return
  initial=paused()
  colony.flightUI.release()
  cam.locked=true
  setPause(true)
  page(false)
  box.showModal()
 }
}
