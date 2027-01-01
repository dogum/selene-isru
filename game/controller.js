// Standard Gamepad API indices are independent of device and button icons.
// Surface axes retain their range. Other seats use the same press/release
// edges as a held keyboard stick, including the approach and orbital burn.
import {profile,sendKey,usingPad} from './controls-profile.js'
export function stick(x=0,y=0){
 const r=Math.hypot(x,y)
 if(!(r>.17))return [0,0]
 const k=Math.min(1,(r-.17)/.83)/r
 return [x*k,y*k]
}
export function seatKeys(x,y,pressed,seat){
 const keys=[]
 if(x<-.24)keys.push('a')
 if(x>.24)keys.push('d')
 if(y<-.24)keys.push('w')
 if(y>.24)keys.push('s')
 if(seat==='flight'){
  if(pressed(4))keys.push('q')
  if(pressed(5))keys.push('e')
 }else if(seat==='motor'&&pressed(1))keys.push(' ')
 return keys
}
const $=id=>document.getElementById(id)
const focusable='button:not(:disabled),input:not(:disabled),select:not(:disabled),summary,[tabindex="0"]'
function controls(root){
 return [...root.querySelectorAll(focusable)].filter(b=>b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden')
}
// Up/down traverse document order so nested scroll areas are reachable.
// Left/right can also adjust a slider or select a different live route.
function navigate(panel,dir){
 const items=controls(panel)
 if(!items.length)return
 const current=document.activeElement,i=items.indexOf(current),sign=dir===12||dir===14?-1:1
 if(i>=0&&dir>=14){
  if(current.type==='range'){
   if(sign<0)current.stepDown()
   else current.stepUp()
   current.dispatchEvent(new Event('input',{bubbles:true}));return
  }
  if(current.tagName==='SELECT'){
   current.selectedIndex=Math.max(0,Math.min(current.options.length-1,current.selectedIndex+sign))
   current.dispatchEvent(new Event('change',{bubbles:true}));return
  }
 }
 const next=items[i<0?0:(i+sign+items.length)%items.length]
 next.focus({preventScroll:true})
 next.scrollIntoView({block:'nearest',inline:'nearest'})
}
function accept(panel){
 const target=panel.contains(document.activeElement)?document.activeElement:null
 if(target?.matches(focusable))target.click()
 else (panel.querySelector('button.primary:not(:disabled)')||controls(panel)[0])?.click()
}
function back(panel){
 if(panel?.matches('dialog:modal')){
  if(panel.id==='shiftMenu'||!panel.matches('.welcome')){
   const close=new Event('cancel',{cancelable:true})
   if(panel.dispatchEvent(close))panel.close()
  }
 }else{sendKey('keydown','Escape');sendKey('keyup','Escape')}
}
export function controller(w,colony,box){
 const held=new Set()
 let last=0,previous=0,repeat=0,axis=null,active=false,menuFlight=false,id
 const raw={x:0,y:0,dx:0,dy:0,run:false,brake:false,zoom:0}
 w.stick=raw
 function clear(){
  raw.x=raw.y=raw.dx=raw.dy=raw.zoom=0
  raw.run=raw.brake=false
 }
 function hold(keys){
  for(const key of held)if(!keys.includes(key)){
   sendKey('keyup',key);held.delete(key)
  }
  for(const key of keys)if(!held.has(key)){
   sendKey('keydown',key);held.add(key)
  }
 }
 function reset(){
  clear();hold([]);previous=0;axis=null;active=false
  menuFlight=false;id=undefined
  usingPad(w,false)
 }
 window.addEventListener('blur',reset)
 window.addEventListener('gamepaddisconnected',e=>{if(e.gamepad.index===id)reset()})
 function press(key){
  sendKey('keydown',key);sendKey('keyup',key)
 }
 function status(on){
  if(w.padPresent===on)return
  w.padPresent=on
  const meter=$('padState')
  if(meter)meter.textContent=on?'Connected':'Press a button on a standard controller'
 }
 function poll(now,testing){
  if(document.hidden||!document.hasFocus()||testing){
   if(active)reset()
   return
  }
  let pad
  if(navigator.getGamepads&&!w.padBlocked){
   try{
    const list=navigator.getGamepads()
    for(let i=0;i<list.length;i++)if(list[i]?.connected&&list[i].mapping==='standard'){
     pad=list[i];break
    }
   }catch{w.padBlocked=true}
  }else w.padBlocked=true
  status(!!pad)
  if(!pad||!profile.pad){if(active)reset();return}
  const pressed=n=>pad.buttons[n]?.pressed
  let mask=0
  for(let i=0;i<16;i++)if(pressed(i))mask|=1<<i
  const tapped=n=>!!(mask&1<<n)&&!(prior&1<<n)
  const prior=previous
  previous=mask
  const [x,y]=stick(pad.axes[0],pad.axes[1]),[dx,dy]=stick(pad.axes[2],pad.axes[3])
  const dt=Math.min(.08,(now-last)*.001);last=now
  if(!active){
   // The button that woke the device must not accept a new campaign
   // or activate the first menu item until it has been released.
   if(mask||x||y||dx||dy)return
   active=true;id=pad.index
  }
  clear()
  const dialog=box.open?box:$('modal')?.open?$('modal'):null
  const card=w.cardOpen?$('unit'):null
  const build=w.buildInput?.active?$('build-kit'):null
  const flight=colony.flightUI?.locked
  const arrival=document.body.classList.contains('arriving')
  if(!flight)menuFlight=false
  if(!dialog&&tapped(8)&&flight){
   menuFlight=!menuFlight
   if(menuFlight)navigate($('flightHUD'),13)
  }
  const panel=dialog||card||(menuFlight&&$('flightHUD'))
  if(mask!==prior||x||y||dx||dy)usingPad(w,true)
  if(tapped(9)){
   hold([])
   if(dialog||card)back(panel)
   else press('Escape')
   return
  }
  if(panel||build){
   hold([])
   const surface=panel||build
   let dir=[12,13,14,15].find(pressed)??null
   if(panel){
    if(Math.abs(y)>.55)dir=y<0?12:13
    else if(Math.abs(x)>.55)dir=x<0?14:15
    if(dy)surface.scrollTop+=dy*dt*510
   }
   if(dir!==null&&(dir!==axis||now>=repeat)){
    navigate(surface,dir)
    repeat=now+(dir!==axis?390:125)
   }
   axis=dir
   if(tapped(1)){
    if(menuFlight&&!dialog)menuFlight=false
    else back(surface)
   }else if(tapped(0))accept(surface)
   else if(card&&tapped(5))press('e')
   else if(build&&!panel){
    if(tapped(5))press('e')
    if(tapped(2))press('r')
    if(tapped(3))press('v')
    if(tapped(4))press('z')
   }
   if(panel)return
  }else axis=null
  const seat=flight?'flight':arrival?'arrival':colony.motorActive?'motor':''
  if(seat){
   hold(seatKeys(x,y,pressed,seat))
   if(tapped(0))press(flight?' ':arrival&&$('avExit')?.hidden?'g':'e')
   if(tapped(2))press('c')
   if(tapped(3))press(flight?'m':arrival?'g':'v')
   if(seat==='motor'){
    if(tapped(4))press('r')
    if(tapped(5))press('f')
   }
   return
  }
  hold([])
  Object.assign(raw,{x,y,dx,dy,run:!!pressed(10),brake:!!pressed(1),
   zoom:(pad.buttons[6]?.value||0)-(pad.buttons[7]?.value||0)})
  if(build)return
  for(const [n,k] of [[0,'e'],[1,' '],[2,'c'],[3,'v'],[4,'r'],[5,'Enter'],[8,'p'],[11,'f'],[12,'m'],[13,'y'],[14,'b'],[15,'g']]){
   if(tapped(n)){press(k);break}
  }
 }
 return poll
}
