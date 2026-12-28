import {initial,tick,act} from './sim.js'
import assert from 'node:assert/strict'
let trials=0
function test(hard,kit,mode,delay=1,change=0){
 let s=initial(hard);act(s,'start')
 for(let k=0;k<60*300&&!s.won&&!s.lost;k++){
  if(k===delay*60)act(s,'belt')
  if(k===delay*120)act(s,'pipe')
  if(k===delay*180){act(s,kit);act(s,mode)}
  if(change&&k%430===0)act(s,['auto','rush','save'][Math.floor(k/430)%3])
  tick(s)
  assert(s.bin<=5&&s.bin>=0&&s.buffer>=0&&s.cargo.length+s.buffer<=6)
  assert(s.made===s.processed+s.bin+s.cargo.length+s.buffer)
  assert(Math.abs(s.tank+s.oxygen-.04*s.processed)<1e-7)
  assert(s.battery>=0&&s.battery<=s.cap&&s.draw<=s.gen+26.0001)
 }
 assert(s.won||s.lost)
 trials++
 return s.won?s.finish.toFixed(1):'late '+s.oxygen.toFixed(2)
}
for(let hard of [false,true])for(let k of ['cell','solar',''])console.log(hard,k,...['rush','auto','save'].map(m=>test(hard,k,m,3)))
for(let i=0;i<96;i++)test(i%2,['cell','solar',''][i%3],['auto','rush','save'][i%3],i%17+1,i%5)
console.log(trials,'runs passed')
// Cover staging, refused shortcuts, resource conservation and the EVA reserve.
for(let hard of [true,false])for(let kit of ['solar','cell']){
 let s=initial(hard)
 assert(!act(s,'belt')&&!act(s,'pipe')&&!act(s,'pickup')&&!act(s,'dock'))
 assert(act(s,'start'))
 for(let k=0;k<60*14;k++)tick(s)
 assert.equal(s.bin,5);assert.equal(s.dig,0)
 for(let a of ['belt','pipe',kit,'rush'])assert(act(s,a))
 assert(!act(s,kit==='solar'?'cell':'solar'))
 for(let k=0;k<60*23;k++)tick(s)
 assert(act(s,'pickup')&&!act(s,'pickup'))
 let charge=s.battery
 assert(act(s,'dock')&&!act(s,'dock'))
 assert.equal(s.battery,charge+3)
 for(let k=0;k<60*160&&!s.won&&!s.lost;k++){
  const energy=s.battery;tick(s)
  if(!s.won&&!s.lost)assert(Math.abs(s.battery-Math.max(0,Math.min(s.cap,energy+(s.gen-s.draw)/3600)))<1e-7)
 }
 assert(s.won||s.lost)
 if(!hard)assert(s.won)
 const finished=JSON.stringify(s)
 tick(s);assert.equal(finished,JSON.stringify(s))
}
assert(!test(true,'solar','rush',3).includes('late'))
assert(test(true,'','save',10).includes('late'))
console.log('EVA, charge, full hopper, replay state, success and timeout checks passed')
