import {displayKey,revision} from './controls-profile.js'
// Boots HUD. Keep the key next to the live button, and invoke that same
// button so changing objectives and failed placement checks still apply.
const controls={
 pause:'P',speed:'7',sound:'8',guide:'/',incident:'F',perspective:'C',
 photo:'[',clean:'H',show:'H',jump:'Space',walk:'V',drive:'R'
}
const docks={build:'B',map:'M',grid:'G',log:'L'}
const placement={rotate:'R',unpin:'Z',cancel:'Escape',direct:'5',manualwire:'5',suggest:'6'}
const extra=['speed','sound','guide','incident','photo']

function mark(button,key){
 if(!key){
  delete button.dataset.edgeKey
  delete button.dataset.logicalKey
  button.removeAttribute('aria-keyshortcuts')
  return
 }
 button.dataset.logicalKey=key
 key=displayKey(key)
 button.dataset.edgeKey=key==='Escape'?'Esc':key
 button.setAttribute('aria-keyshortcuts',displayKey(button.dataset.logicalKey,'keyboard'))
}

export function edgeKeys({cam,colony,modal}){
 const $=id=>document.getElementById(id)
 const coarse=matchMedia('(pointer:coarse)')
 const enabled=()=>!coarse.matches&&!colony.atTitle&&!colony.motorActive&&!colony.film()&&
  (cam.mode==='suit'||colony.placing)
 const actions=$('actions')
 let observed=-1,active=false,inDock=false,buttons=[],clicked=null
 // A keyboard-focused control owns Enter. A HUD button that retained focus
 // after a mouse click should not steal the next objective's shortcut.
 document.addEventListener('focusin',e=>{
  clicked=e.target.matches('button:not(:focus-visible)')?e.target:null
 })
 function update(){
  const on=enabled()
  if(observed!==revision||active!==on||inDock!==modal.open){
   observed=revision
   active=on;inDock=modal.open
   // Inside a panel only the existing dock shortcuts and Pause remain active.
   for(const [id,label] of Object.entries(controls))mark($(id),on&&(!inDock||id==='pause')&&label)
   for(const b of $('ops').children)mark(b,on&&docks[b.dataset.do])
   for(const b of buttons)mark(b,null)
   buttons=[]
  }
  if(!active||inDock)return
  // Story, open colony and placement replace this row as the task changes.
  const row=actions.children
  if(row.length===buttons.length&&buttons.every((b,i)=>row[i]===b))return
  buttons=Array.from(row)
  let next=5
  const first=buttons.find(b=>b.classList.contains('primary'))||buttons[0]
  for(const b of buttons)mark(b,b===first?'Enter':placement[b.dataset.do]||String(next++))
 }
 function key(e){
  if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.repeat||e.isComposing||
     e.target?.closest?.('input,textarea,select,[contenteditable]')||modal.open||!enabled())return false
  const k=e.key.length===1?e.key.toUpperCase():e.key
  // A closing <dialog> can restore a stale dock opener with :focus-visible.
  // In the world Enter always belongs to the highlighted action. Controls
  // inside a card or dialog still receive native keyboard activation.
  if(k==='Enter'&&e.target!==clicked&&e.target?.closest?.('button,a,summary')&&
     !e.target.closest('#ops,#tools,#actions,#views,#incident,#use-hint,#entry,#jump,#show'))return false
  // Keep camera, dock, pause, rotate, undo and escape with their existing handlers.
  if(!['Enter','5','6','7','8','/','[','F'].includes(k))return false
  update()
  const id=extra.find(id=>controls[id]===k)
  const b=id?$(id):buttons.find(b=>b.dataset.logicalKey===k)
  if(!b||b.disabled||!b.getClientRects().length||getComputedStyle(b).visibility!=='visible')return false
  e.preventDefault()
  b.click()
  return true
 }
 return {update,key}
}
