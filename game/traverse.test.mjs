import assert from 'node:assert/strict'
import {ridge} from './ridge.js'
import {openColony} from './sandbox.js'
import {dock} from './robots.js'
import {exclusion} from './quarry.js'
import {annexBodies} from './annex.js'
import {plans} from './occupation.js'
import {chassis} from './rover.js'
import {terrainHeight} from './landscape.js'
import {readFileSync} from 'node:fs'
const data=readFileSync('dist/ground.bin'),grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7),h=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),grid)
for(const west of [true,false]){
const o=openColony().o
const extra=[...annexBodies({annex:true,west}),[55,-30,3.6],[58,-10,5.7],dock,...exclusion,...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.65:b.kind==='well'?2.6:plans[b.kind].r]),...o.sites.map(f=>[f.x,f.z,1]),...ridge.map(f=>[f.x,f.z,f.r]),[30,-23,5.5],[-9,18,3.9]]
for(const f of [...o.sites,...ridge]){
const {s,step}=chassis(h)
for(const g of [f,{x:3,z:22}]){
s.autopilot={x:g.x,z:g.z,...(g.r?{stand:2}:{})}
for(let i=0;i<13000&&s.autopilot;i++)step(1/90,0,0,false,extra)
assert(!s.autopilot&&Math.hypot(s.x-g.x,s.z-g.z)<(g.r?8.1:6.1),'Cruiser clearance to '+g.x+','+g.z)
}
}
}
console.log('20 Cruiser traverses with worker dock, both annex foundations, industry and spaceport passed.')
