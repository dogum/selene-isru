import assert from 'node:assert/strict'
import {R,MU,startFlight,stepFlight} from './flight.js'
import {coastPath,orbitChart,recordTrack,trackLimit} from './orbit-chart.js'
import {overlay} from './flight-console.js'
import {freshVisit} from './ridge-snapshot.js'
import {validateSpace} from './spaceport.js'

const close=(x,y,tol)=>assert(Math.abs(x-y)<tol,[x,y,tol])
const radius=R+18000,v=Math.sqrt(MU/radius)
const circular={...startFlight({}),alt:18000,vx:v,phase:'orbit'}
const circle=coastPath(circular)
assert.equal(circle.safe,true)
assert.equal(circle.impact,false)
close(circle.range,2*Math.PI*R,1e-6)
close(circle.low,18000,1e-6)
for(const [x,h] of circle.points)close(h,18000,1e-6)
assert(coastPath({...circular,vx:v*1.5}).escape)
assert(!coastPath({...circular,vx:v*1.5}).closed)
const inward=coastPath({...circular,vx:790,vy:-3200})
assert(inward.impact&&inward.range>0)
assert(!orbitChart({...circular,vx:790,vy:-3200}).includes('NaN'))
const retro=coastPath({...circular,vx:-v})
close(retro.range,-circle.range,1e-6)
assert.equal(coastPath({...circular,vx:0}).range,0)
const closeArc=(x,y,tol)=>close(Math.atan2(Math.sin((x-y)/R),Math.cos((x-y)/R))*R,0,tol)

// An actual powered ascent, sampled at several cuts. No thrust after
// cutoff. Compare the analytical prediction against the simulator landing.
const f=startFlight({cabin:false,legs:false,tanks:2,fuel:110})
let hits=0
for(let i=0;i<2400&&f.phase==='ascent';i++){
 stepFlight(f,.1)
 recordTrack(f)
 if(i%200!==60)continue
 const saved=structuredClone(f),plot=coastPath(f)
 const svg=orbitChart(f)
 assert(!/NaN|Infinity|undefined/.test(svg))
 assert.deepEqual(f,saved)
 close(plot.high,f.apo,1e-4)
 close(plot.low,f.peri,1e-4)
 if(!plot.impact)continue
 const check={...saved,auto:false,throttle:0}
 stepFlight(check,10000)
 assert.equal(check.phase,'failed')
 closeArc(plot.points.at(-1)[0],check.x,Math.abs(check.vx)*.101+.01)
 const mirror=coastPath({...f,vx:-f.vx})
 close(mirror.range,-plot.range,1e-6)
 hits++
}
assert(hits>=6)
assert.equal(f.phase,'orbit')
assert(coastPath(f).safe)
assert.match(orbitChart(f),/Closed orbit/)
for(let i=0;i<200;i++){stepFlight(f,80);recordTrack(f)}
assert.equal(f.track.length,trackLimit)
const o=freshVisit().sim.o,pad=o.layout.items.find(b=>b.id===o.visit.ids.pad)
pad.ship.design=f.design;pad.ship.flight=f
assert.match(overlay(o,pad,'chase'),/Closed orbit/)
assert.doesNotMatch(overlay(o,pad,'chase',false),/Closed orbit/)
assert.match(overlay(o,pad,'chase',false),/Flight path/)
const old=structuredClone(o)
delete old.layout.items.find(b=>b.id===pad.id).ship.flight.track
validateSpace(old)
validateSpace(JSON.parse(JSON.stringify(o)))
f.track.push([Infinity,0])
assert.throws(()=>validateSpace(o),/Invalid flight record/)
console.log('Flight path · '+hits+' real engine cuts, reverse and radial trajectories, escape, closing orbit, bounded trail, old saves')
