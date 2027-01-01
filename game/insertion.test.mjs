import assert from 'node:assert/strict'
import {startFlight,stepFlight,predict,safeOrbit,R,MU} from './flight.js'
import {coastPath} from './orbit-chart.js'
import {overlay} from './flight-console.js'
import {landingDust} from './storms.js'
import {spaceStep,yard,shipOrder,validateSpace} from './spaceport.js'

const close=(x,y)=>assert(Math.abs(x-y)<1e-6,[x,y])
const scout={cabin:false,legs:false,tanks:2,fuel:110}
assert(safeOrbit(10000,199999))
assert(!safeOrbit(9999,18000))
assert(!safeOrbit(10000,200000))

// At no sampled instant can the map confirm while the director still fires.
for(const d of [scout,{}, {tanks:7,fuel:504},{engines:2,stages:2,tanks:4,fuel:288}]){
 const f=startFlight(d)
 for(let i=0;i<8000&&f.phase==='ascent';i++){
  if(f.alt>9000)assert.equal(coastPath(f).safe,false)
  stepFlight(f,.1)
 }
 assert.equal(f.phase,'orbit')
 assert(coastPath(f).safe)
 assert.equal(f.throttle,0)
 const p=predict(d)
 close(f.inserted,p.elapsed);close(f.t,p.elapsed)
 close(f.peri,p.peri);close(f.apo,p.apo);close(f.fuel,p.reserve)
 if(d===scout)close(f.t,140.6)
 const mass=f.mass
 stepFlight(f,2)
 close(f.mass,mass)
 assert.equal(f.pitchRate,0)
 // An old save can be waiting for precise circular velocity with a good
 // ellipse. It must cut off before consuming even one additional tick.
 const old=JSON.parse(JSON.stringify(f))
 old.phase='ascent';old.throttle=1;delete old.inserted
 stepFlight(old,.1)
 close(old.mass,mass)
 assert.equal(old.phase,'orbit')
 assert.equal(old.throttle,0)
}
// A low circular path clears the ground but still misses mission clearance.
const low=startFlight(scout)
Object.assign(low,{alt:8000,vx:Math.sqrt(MU/(R+8000)),auto:false,throttle:0})
stepFlight(low,.1)
assert(coastPath(low).closed&&!coastPath(low).safe)
assert.equal(low.phase,'ascent')

// Fly a real tower cue at accelerated flight rates. Verify one signed flight
// report, readable fuel and time, return controls and a persistent record.
const pad={id:'u7',kind:'pad',x:40,z:12},o={layout:{items:[pad]},records:[],growth:{name:'Packet Bay'},buildings:[]}
const a=yard(o,pad)
a.design=startFlight(scout).design
a.flight=startFlight(a.design);a.flight.slew=true
for(let i=0;i<500&&a.flight.phase==='ascent';i++){
 if(a.flight.slew&&a.flight.alt>=25)shipOrder(o,pad.id,'fly','auto')
 spaceStep(o,.1,()=>1)
 if(coastPath(a.flight).safe)assert.equal(o.space.orbits,1)
}
assert.equal(a.flight.phase,'orbit')
assert.equal(o.space.orbits,1)
assert.equal(o.space.proofs.length,1)
assert.match(o.space.last.body,/Packet Bay/)
const hud=overlay(o,pad,'chase')
for(const bit of ['Packet Bay','First orbit','kg burned','Plan return','Closed orbit'])assert(hud.includes(bit))
assert.match(overlay(o,pad,'cab',true,true),/Brake &amp; land|Brake & land/)
spaceStep(o,60,()=>1)
assert.equal(o.space.orbits,1)
validateSpace(JSON.parse(JSON.stringify(o)))

// Only the real off-pad touchdown has a plume. The rig never generates dust.
o.storm={enabled:true,scale:1,plumes:0}
const wing={kind:'solar',id:'u8',x:217,z:12}
o.layout.items.push(wing)
for(const [x,practice] of [[22,true],[0,false],[22,false]]){
 a.practice=practice
 a.flight={...startFlight({}),x,phase:'descent',auto:false,throttle:0,alt:.01,vy:-1}
 spaceStep(o,.1,()=>1)
 assert.equal(a.flight.phase,'landed')
 assert.equal(o.storm.plumes,Number(x>0&&!practice))
}
close(wing.deposition,landingDust(155))
console.log('Insertion · first closed trajectory, director and chart parity, old coasts, flight record, touchdown dust')
