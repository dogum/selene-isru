import assert from 'node:assert/strict'
import {bootsMouse} from './mouse.js'

// Model both async halves of the browser API. An Esc exit looks exactly
// like a programmatic exit unless the controller remembers the latter.
const events={},body={dataset:{}},delta=[],notes=[]
let pending=[],exits=0,blocked=false,menus=0
const canvas={requestPointerLock(){return new Promise((ok,no)=>pending.push({ok,no}))}}
const doc={body,addEventListener:(n,f)=>events[n]=f,exitPointerLock(){exits++}}
const mouse=bootsMouse(canvas,()=>!blocked,(...d)=>delta.push(d),m=>notes.push(m),doc,()=>menus++)
const accept=()=>{doc.pointerLockElement=canvas;pending.shift().ok();events.pointerlockchange()}
const release=()=>{doc.pointerLockElement=null;events.pointerlockchange()}
const move=()=>events.mousemove({movementX:38,movementY:-7})
const tab=(repeat=false)=>{
 let prevented=false
 mouse.key({key:'Tab',repeat,preventDefault(){prevented=true}})
 return prevented
}
const block=value=>{blocked=value;mouse.sync()}
assert.equal(body.dataset.mouse,'pointing')
move();assert.deepEqual(delta,[])
assert(tab());assert(tab(true));assert.equal(pending.length,1)
move();assert(!mouse.looking());accept()
assert.equal(body.dataset.mouse,'looking');move()
assert.deepEqual(delta,[[38,-7]])
block(true);assert(!tab());assert.equal(exits,1)
move();assert.equal(delta.length,1)
block(false);block(true);release()
await Promise.resolve();assert.equal(pending.length,0)
block(false);await Promise.resolve();accept();assert(mouse.looking())
release() // native Esc
assert.equal(menus,1)
mouse.sync();await Promise.resolve()
assert(!mouse.preferred);assert.equal(pending.length,0)
tab();pending.shift().no(new Error('cooldown'))
await Promise.resolve();events.pointerlockerror()
assert.equal(notes.length,1);assert(!mouse.looking())
block(true);block(false);await Promise.resolve()
assert.equal(pending.length,0)
tab();accept();tab();move();assert.equal(delta.length,1)
assert.equal(exits,2);release()
tab();mouse.point();accept() // capture succeeded after blur
assert(!mouse.looking());assert.equal(exits,3);release()
tab();block(true);accept() // card opened before the grant
assert(!mouse.looking());assert.equal(exits,4)
block(false);await Promise.resolve()
assert.equal(pending.length,0);release()
await Promise.resolve();assert.equal(pending.length,1);accept()
doc.hidden=true;events.visibilitychange();release()
doc.hidden=false;events.visibilitychange()
assert(!mouse.looking());assert(!mouse.preferred)
canvas.requestPointerLock=()=>{throw new Error('unsupported')}
tab();assert(!mouse.looking());assert.equal(notes.length,2)
canvas.requestPointerLock=()=>undefined
tab();events.pointerlockerror();assert(!mouse.preferred);assert.equal(notes.length,3)
assert(!mouse.key({key:'Tab',shiftKey:true}))
assert.equal(menus,1,'only a native escape should open the menu')
console.log('Boots pointer handoffs, held keys, refusal, blur, Esc and late lock grants passed')
