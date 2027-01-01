// Input preferences belong to this browser, shared across every save slot.
// A binding names the logical key used by the existing surface, builder
// and flight handlers. Swapping two bindings cannot orphan an action.
const store='selene.controls.v1'
export const bindings=[
 ['Walk & fly',[['w','Forward / throttle up'],['s','Back / throttle down'],['a','Left / pitch left'],['d','Right / pitch right'],['shift','Run'],[' ','Jump / brake / guidance'],['e','Use / bank right'],['q','Quarry / bank left'],['r','Drive / rotate'],['f','Lights / incident'],['x','Work soil / snap']]],
 ['Look around',[['c','Change camera'],['v','Overview'],['0','Centre on camp'],['[','Photo / lower line'],[']','Raise line'],['=','Zoom in'],['-','Zoom out'],['h','Hide controls']]],
 ['Run the colony',[['b','Build'],['m','Map'],['g','Colony / landing guidance'],['l','Missions'],['y','Night watch'],['9','Call Earth'],['n','Routes'],['o','Fleet'],['k','Inventory'],['j','Workshop / grade'],['z','Civil / remove bend'],['t','Dispatch / plans'],['u','Contracts / undo']]],
 ['Time & sound',[['p','Pause'],['7','Clock speed'],['8','Sound'],['/','Field guide'],['i','Frame meter']]],
 ['Numbers & groups',[...['1','2','3','4','5','6'].map(k=>[k,'Slot '+k]),[',','Previous group'],['.','Next group']]]
]
const actions=bindings.flatMap(([,items])=>items.map(([k])=>k))
const keys=new Set([...actions,';',"'",'\\','`'])
export const acceptedKey=k=>keys.has(k)
export function keyName(k){
 return k===' '?'Space':k==='shift'?'Shift':k.length===1?k.toUpperCase():k
}
export function makeProfile(raw){
 const size=['regular','large','larger'].includes(raw?.size)?raw.size:'regular'
 const motion=['system','reduce','full'].includes(raw?.motion)?raw.motion:'system'
 const pairs=new Map([...keys].map(k=>[k,keys.has(raw?.keys?.[k])?raw.keys[k]:k]))
 if(new Set(pairs.values()).size!==pairs.size)for(const k of keys)pairs.set(k,k)
 return {size,motion,pad:raw?.pad!==false,keys:Object.fromEntries(pairs)}
}
export function swap(profile,action,physical){
 if(!keys.has(action)||!keys.has(physical))return false
 const map=profile.keys,other=Object.keys(map).find(k=>map[k]===physical)
 map[other]=map[action];map[action]=physical
 return true
}
export function resolve(profile,physical){
 return Object.keys(profile.keys).find(k=>profile.keys[k]===physical)??physical
}
function restore(){
 try{return makeProfile(JSON.parse(localStorage.getItem(store)))}catch{return makeProfile()}
}
export const profile=restore()
export let revision=0
const caps={surface:{E:'A',Space:'B',C:'X',V:'Y',R:'LB',Enter:'RB',F:'R3',M:'↑',Y:'↓',B:'←',G:'→',P:'View'},
 arrival:{E:'A',G:'A',C:'X'},flight:{Space:'A',C:'X',M:'Y',Q:'LB',E:'RB'},
 build:{E:'RB',R:'X',V:'Y',Z:'LB',B:'B'}}
export let controllerActive=false
export function usingPad(w,on){
 if(controllerActive===on)return
 controllerActive=on
 if(on)document.documentElement.dataset.pad='on'
 else document.documentElement.removeAttribute('data-pad')
 revision++;applyPreferences(w)
}
export function displayKey(k,mode='surface'){
 const code=k==='Space'?' ':k.toLowerCase()
 if(controllerActive&&caps[mode]?.[k])return caps[mode][k]
 return acceptedKey(code)?keyName(profile.keys[code]):k
}
export function movementKeys(keyboard=false){
 if(controllerActive&&!keyboard)return 'the left stick'
 const cap='WASD'.split('').map(k=>displayKey(k,'flight'))
 return cap.join(cap.some(k=>k.length>1)?' / ':'')
}
export const prefersReduced=()=>profile.motion==='system'?
 !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches:profile.motion==='reduce'
export function applyPreferences(w){
 w.reducedMotion=prefersReduced()
 const data=document.documentElement.dataset
 data.motion=w.reducedMotion?'reduce':'full'
 data.textSize=profile.size
 for(const [id,key] of [['walk','V'],['drive','R'],['use-hint','E']]){
  const tag=document.querySelector('#'+id+' kbd')
  if(tag)tag.textContent=displayKey(key)
 }
 for(const k of document.querySelectorAll('#build-kit kbd[data-shortcut]'))
  k.textContent=displayKey(k.dataset.shortcut,'build')
 for(const b of document.querySelectorAll('button[title]')){
  const title=b.dataset.originalTitle||b.title
  if(!/\([A-Z0-9]\)$/.test(title))continue
  b.dataset.originalTitle=title
  b.title=title.replace(/\(([A-Z0-9])\)$/,(_,k)=>'('+displayKey(k)+')')
 }
}
export function savePreferences(w){
 revision++;applyPreferences(w)
 try{localStorage.setItem(store,JSON.stringify(profile));return true}catch{return false}
}
const logical=new WeakSet()
export function sendKey(type,key,target=window,original={}){
 const e=new KeyboardEvent(type,{key:key==='shift'?'Shift':key,code:original.code,
  repeat:original.repeat,shiftKey:key==='shift'||original.shiftKey,bubbles:true,cancelable:true})
 logical.add(e)
 target.dispatchEvent(e)
 return e.defaultPrevented
}
export function installKeyboard(w){
 // Install before motor and arrival controllers register their capture
 // listeners. Preserve text input, accelerators and native dialog keys.
 const held=new Map()
 function key(e){
  if(e.type==='keydown'&&e.isTrusted&&!logical.has(e))usingPad(w,false)
  if(e.type==='keydown'&&w.menuKey?.(e))return
  if(logical.has(e)||e.isComposing)return
  const raw=e.key.toLowerCase(),id=e.code||raw
  let key=held.get(id)
  if(e.type==='keyup'){
   if(!key)return
   held.delete(id)
  }else{
   if(!acceptedKey(raw)||e.altKey||e.ctrlKey||e.metaKey||
    e.target?.closest?.('input,textarea,select,[contenteditable],dialog:modal'))return
   key??=resolve(profile,raw)
   if(key===raw)return
   held.set(id,key)
  }
  e.preventDefault();e.stopImmediatePropagation()
  sendKey(e.type,key,e.target,e)
 }
 window.addEventListener('keydown',key,true)
 window.addEventListener('keyup',key,true)
 window.addEventListener('blur',()=>held.clear())
 window.addEventListener('pointerdown',()=>usingPad(w,false),true)
}
