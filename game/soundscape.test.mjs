// Deterministic audio clocks. No audio device is needed to check pitch,
// envelopes, contact distances or game time vs real-time transitions.
import assert from 'node:assert/strict'
import {sampleYard,soundscape} from './soundscape.js'
import {makeAudio} from './audio.js'

const ear={x:0,z:0},pump={kind:'water',x:0,z:0,rate:1}
const press={kind:'press',x:0,z:0,rate:1}
const belt={mode:'belt',deck:[[-80,0,.7],[80,0,.7]],packets:[{u:.5}],rate:1}
const o={t:.79,buildings:[pump],layout:{items:[press]},flow:{links:[belt]}}
const near=()=>sampleYard(o,ear)
const a=near()
assert.ok(a.press&&a.line&&a.pump)
assert.equal(sampleYard(o,{...ear,agl:88}).line,0)
assert.equal(sampleYard(o,{...ear,agl:88}).press,0)
assert.equal(sampleYard(o,{x:0,z:62}).line,0)
assert.equal(sampleYard(o,{x:0,z:62}).press,0)
belt.packets=[]
assert.equal(near().line,0)
belt.packets=Array(5).fill({u:.45})
assert.ok(near().line>a.line)
belt.paused=true
assert.equal(near().line,0)
belt.paused=false

const cold={...pump,id:'p',gridAsk:1,gridDraw:0,frozen:true}
const breaker={mode:'power',from:'sun',to:'p',paused:true,breaker:true}
const grid={moon:true,layout:{items:[cold]},buildings:[{id:'sun',kind:'solar',x:178,z:0}],flow:{links:[breaker]}}
assert.equal(sampleYard(grid,ear).sag,0)
assert.equal(sampleYard(grid,ear).stall,0)
breaker.breaker=false
assert.equal(sampleYard(grid,ear).sag,1)

const voices=[],loops={}
const gain={value:.1,cancelScheduledValues(){},setValueAtTime(){},setTargetAtTime(){}}
const scene=soundscape((...v)=>{voices.push(v);return {gain}})
const mix=(k,amp,hz)=>loops[k]={amp,hz}
const read=(t,helmet=true,pause=false)=>scene.update(t,o,ear,helmet,0,mix,pause)
read(.01)
assert.equal(scene.mood,'day')
assert.equal(voices.length,0)
const dry=loops.driveTone.hz,muted=loops.conveyor.amp
read(.01,false)
assert.ok(loops.conveyor.amp>muted*3)
o.t=.8
read(.02)
assert.equal(voices.length,3)
read(.03)
assert.equal(voices.length,3)
o.t=2.4
read(.04)
assert.equal(voices.length,6)
press.off=true
o.t=4
read(.05)
assert.equal(voices.length,6)

pump.chill=.82
read(.2)
assert.ok(loops.driveTone.hz<dry-25&&loops.coldBearing.amp>0)
pump.gridAsk=4;pump.gridDraw=0
read(.3)
assert.equal(scene.mood,'trouble')
assert.ok(loops.grid.hz<53)
pump.gridPriority='spare'
assert.equal(near().sag,0)
pump.frozen=true
assert.equal(near().stall,1)
pump.off=true
assert.equal(near().stall,0)
o.shadow=true
read(5)
assert.equal(scene.mood,'night')
read(7)
assert.equal(voices.length,9)
assert.ok(voices.slice(-3).every(v=>v[0]==='sine'&&v[3]<.05))
o.storm={active:true}
read(7.2)
assert.equal(scene.mood,'trouble')
assert.equal(voices.length,11)
assert.ok(loops.radiation.amp>0)
o.layout.items.push({x:0,z:0,kind:'pad',ship:{flight:{phase:'ascent',alt:6,throttle:1}}})
read(7.4)
assert.equal(scene.mood,'launch')
assert.ok(loops.launchFloor.amp>.1)
read(7.5,true,true)
assert.ok(Object.values(loops).every(l=>l.amp===0))
assert.equal(scene.mood,'')

// Exercise the actual audio routing including lazy loop reuse after mute.
const check=(...args)=>assert.ok(args.every(Number.isFinite))
class Param{
 value=0
 setValueAtTime(value,time){check(value,time);this.value=value}
 linearRampToValueAtTime=check
 exponentialRampToValueAtTime(value,time){check(value,time);assert.ok(value>0)}
 cancelScheduledValues=check
 setTargetAtTime(value,time,tau){check(value,time,tau);this.value=value}
}
let ctx
class Node{
 gain=new Param();frequency=new Param();Q=new Param()
 threshold=new Param();ratio=new Param()
 connect(){}
 start=check
 stop=check
}
class TestContext{
 constructor(){ctx=this}
 destination={}
 currentTime=0
 sampleRate=8000
 gains=[]
 createGain(){const n=new Node();this.gains.push(n.gain);return n}
 createBuffer(n,length,sampleRate){return {duration:length/sampleRate,getChannelData:()=>new Float32Array(length)}}
 createOscillator(){return new Node()}
 createBufferSource(){return new Node()}
 createDynamicsCompressor(){return new Node()}
 createBiquadFilter(){return new Node()}
 async resume(){}
 async suspend(){}
}
globalThis.window={AudioContext:TestContext}
const audio=makeAudio()
assert.ok(audio.toggle())
const data={o,listener:ear,helmet:true,walk:true,moving:true}
const snapshot=JSON.stringify(o)
audio.update(data)
const staticGain=ctx.gains.find(g=>g.value===.043)
assert.ok(staticGain)
assert.equal(audio.toggle(),false)
assert.equal(staticGain.value,0)
assert.ok(audio.toggle())
audio.update(data)
assert.equal(staticGain.value,.043)
for(let i=0;i<300;i++){
 ctx.currentTime=i/30
 audio.update({...data,paused:i>270})
}
assert.equal(staticGain.value,0)
assert.equal(JSON.stringify(o),snapshot)
delete globalThis.window
console.log('Headset · contact distance, press timing, cold, shedding, weather, launch, score and mute')
