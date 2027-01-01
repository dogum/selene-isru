import assert from 'node:assert/strict'
import {bindings,profile,makeProfile,applyPreferences,savePreferences,installKeyboard,swap,resolve,displayKey,movementKeys} from './controls-profile.js'
import {controller,stick,seatKeys} from './controller.js'

const actions=bindings.flatMap(([,set])=>set.map(([k])=>k))
assert.equal(actions.length,new Set(actions).size)
const invalid=makeProfile({keys:{w:'s',q:'Escape'},motion:'broken',size:-1})
assert.deepEqual(invalid,makeProfile())
const rotated=makeProfile()
for(let i=0;i<actions.length;i++)assert(swap(rotated,actions[i],actions[(i+5)%actions.length]))
for(const k of actions)assert.equal(resolve(rotated,rotated.keys[k]),k)
assert(!swap(rotated,'m','Escape'))
assert.deepEqual(makeProfile(rotated),rotated)

// Fake only the browser input boundary. Exercise the real capture listener,
// including the synthetic releases that the flight and truck seats require.
globalThis.window=new EventTarget()
globalThis.KeyboardEvent=class extends Event{
 constructor(type,data){
  super(type,data)
  for(const k of ['key','code','shiftKey','repeat','ctrlKey','metaKey','altKey'])this[k]=data[k]
 }
}
const root={dataset:{},removeAttribute(){delete this.dataset.pad}}
const modal={open:false},nodes={modal}
globalThis.document={documentElement:root,querySelector:()=>null,querySelectorAll:()=>[],
 getElementById:k=>nodes[k],body:{classList:{contains:k=>k==='arriving'&&landing}},hasFocus:()=>true}
let persisted
Object.defineProperty(globalThis,'localStorage',{value:{setItem:(store,value)=>{persisted=value}}})
globalThis.matchMedia=()=>({matches:true})
const w={},colony={flightUI:{locked:false}}
applyPreferences(w)
assert(w.reducedMotion)
profile.size='larger';profile.motion='full'
swap(profile,'e','w')
assert(savePreferences(w))
assert.equal(w.reducedMotion,false)
assert.equal(root.dataset.textSize,'larger')
assert.deepEqual(makeProfile(JSON.parse(persisted)),profile)
assert.equal(displayKey('E'),'W')
assert.equal(movementKeys(),'EASD')
installKeyboard(w)
const events=[]
for(const type of ['keydown','keyup'])window.addEventListener(type,e=>{
 events.push((e.type==='keyup'?'-':'')+e.key)
})
const key=(type,k,opts)=>window.dispatchEvent(new KeyboardEvent(type,{key:k,code:'Key'+k.toUpperCase(),...opts}))
key('keydown','e');key('keydown','e',{repeat:true});key('keyup','e')
window.closest=()=>true
key('keydown','e');key('keyup','e')
window.closest=()=>false
key('keydown','w',{ctrlKey:true})
assert.deepEqual(events.splice(0),['w','w','-w','e','-e','w'])
w.menuKey=e=>{e.stopImmediatePropagation();return true}
key('keydown','w')
assert(!events.length)
w.menuKey=null

assert.deepEqual(stick(.09,-.1),[0,0])
assert.deepEqual(stick(1,0),[1,0])
assert(Math.abs(Math.hypot(...stick(1,1))-1)<1e-6)
assert.deepEqual(seatKeys(-1,.15,n=>n===4,'flight'),['a','q'])
assert.deepEqual(seatKeys(0,1,n=>n===1,'motor'),['s',' '])
let landing=false,time=0
const pad={connected:true,mapping:'standard',index:0,buttons:[],axes:[]}
Object.defineProperty(globalThis,'navigator',{value:{getGamepads:()=>[pad]},configurable:true})
const poll=controller(w,colony,{open:false})
function step(buttons=[],axes=[],testing=false){
 pad.buttons=Array.from({length:16},(_,i)=>({pressed:buttons.includes(i),value:Number(buttons.includes(i))}))
 pad.axes=axes
 poll(time+=17,testing)
}
step([0]);step([0]);step()
assert(!events.length,'Do not accept a menu item with the wake-up press')
step([0,10,7],[.6,-.6,.3,.8])
assert(w.stick.run&&w.stick.zoom===-1&&w.stick.x>.5&&w.stick.y<-.5&&w.stick.dy>.7)
assert.equal(displayKey('E'),'A')
assert.equal(displayKey('E','build'),'RB')
step([0]);step()
assert.deepEqual(events.splice(0),['e','-e'],'Do not remap or repeat controller actions')
step([14]);step()
assert.deepEqual(events.splice(0),['b','-b'])
landing=true;nodes.avExit={hidden:true}
step([0]);step();nodes.avExit.hidden=false;step([0]);step();landing=false
assert.deepEqual(events.splice(0),['g','-g','e','-e'])
colony.flightUI.locked=true
step([4],[1,0]);step([4],[1,0]);step()
assert.deepEqual(events.splice(0),['d','q','-d','-q'])
step([0]);step()
assert.deepEqual(events.splice(0),[' ','- '])
step([],[0,-1]);step([],[],true)
assert.deepEqual(events.splice(0),['w','-w'],'Release the stick during a benchmark')
step();step([],[1,0]);pad.connected=false;step()
assert.deepEqual(events.splice(0),['d','-d'],'Release the stick on disconnect')
assert.equal(displayKey('E'),'W')
assert(!w.stick.x&&!w.stick.y&&!w.stick.run&&!w.stick.brake)
console.log('Access ·',actions.length,'key swaps, saved text and motion, native focus, analog sticks, approach, flight and disconnect passed')
