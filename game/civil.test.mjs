import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {bank,vertex,handMove,design,schedule,checkCivil,cancelLast,capacity,civilStep,routes} from './civil.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {openColony} from './sandbox.js'
import {operate,construct,placeCheck} from './occupation.js'
import {criticalKW} from './quarry.js'
import {launch,buildUnit} from './industry.js'
import {validate,snapshot} from './saves.js'
const data=readFileSync('dist/ground.bin')
const base=terrainHeight(new Int16Array(data.buffer,data.byteOffset,data.byteLength/2),Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)),h=terrainWorks(base)
const reload=s=>validate(snapshot(s,{mode:'orbit',rover:{x:0,z:0},getPosition:()=>[0,0]},-1)).sim
function enqueue(o,type,params={}){
 const plan=design(o,base,{type,...params})
 assert(!plan.error,plan.error)
 assert(schedule(o,plan));assert(!schedule(o,plan))
 return plan.job
}
function finish(s){
 const c=s.o.civil
 for(let i=0;i<60*1400&&c.jobs.length;i++){
  operate(s)
  if(i%1500===0)checkCivil(c)
 }
 assert.equal(c.jobs.length,0,c.hold)
 assert(Math.abs(c.charge+c.used-capacity-c.kWh*.92)<1e-6)
 checkCivil(c);h.bindCivil(c)
}
const cut={x:-34,z:-32,depth:90,size:6}
{
 const old=reload(openColony());assert(!old.o.civil)
 const o=old.o,c=bank(o),d=design(o,base,{type:'shield'})
 assert(d.missing>33000&&d.error)
 assert(!schedule(o,d))
 assert(design(o,base,{type:'cut',x:0,z:0}).error)
 assert(design(o,base,{type:'cut',x:170,z:0}).error)
 const job=enqueue(o,'cut',cut)
 assert(job.cut>d.missing)
 enqueue(o,'shield')
 assert(design(o,base,{type:'shield'}).error)
 assert(!handMove(o,-34,-32))
 for(let i=0;i<810;i++)operate(old)
 assert(c.stock>0&&c.stock<job.cut)
 const paused=JSON.stringify(c.jobs);c.held=true
 for(let i=0;i<500;i++)operate(old)
 assert.equal(JSON.stringify(c.jobs),paused);c.held=false
 const s=reload(old),prev=criticalKW(s.o)
 finish(s)
 const b=s.o.civil
 assert.equal(b.stock,job.cut-d.missing);assert.equal(b.done,2)
 assert(Math.abs(prev-criticalKW(s.o)-.6)<1e-7)
 assert(Math.abs(h(-34,-32)-base(-34,-32)+.9)<1e-6)
 assert(Math.abs(h(23,0)-base(23,0)-1.2)<1e-6)
 const box=enqueue(s.o,'fill',{x:-10,z:-32,depth:30,size:3})
 finish(s)
 assert.equal(b.stock,job.cut-d.missing-box.fill)
 assert(Math.abs(h(-10,-32)-base(-10,-32)-.3)<1e-6)
 assert.throws(()=>checkCivil({...b,stock:0}))
 console.log('Earthworks • pit',job.cut,'L, shield',d.missing,'L, raised',box.fill,'L, reserve',b.stock,'L')
}
{
 let s=openColony(),o=s.o
 assert(handMove(o,40,32));assert.equal(o.civil.bag,20)
 assert(!handMove(o,0,0))
 s=reload(s);o=s.o
 assert(handMove(o,41,32))
 const c=o.civil
 assert.equal(c.bag,0);assert.equal(c.stock,0)
 assert.equal(c.cells[vertex(40,32)][0],-.02)
 assert.equal(c.cells[vertex(41,32)][0],.02)
 const p=enqueue(o,'cut',cut)
 const starting=o.parts;enqueue(o,'road',{via:0});assert.equal(o.parts,starting-2);cancelLast(o);assert.equal(o.parts,starting)
 for(let i=0;i<500;i++)operate(s)
 assert(c.stock>0);const held=c.stock
 cancelLast(o);assert.equal(c.stock,held);assert.equal(c.done,0)
 checkCivil(c)
}
{
 const s=openColony(),o=s.o
 const site={x:-43,z:-25}
 assert.equal(placeCheck(o,'battery',site.x,site.z,null,h),'Beyond cable reach')
 enqueue(o,'level',site)
 assert.match(placeCheck(o,'battery',site.x,site.z,null,h),/Grader/)
 finish(s)
 assert(Math.abs(h(site.x+2,site.z)-h(site.x-2,site.z))<.002)
 assert(construct(s,'battery',site.x,site.z,0,null,h))
 assert(design(o,base,{type:'cut',...site}).error)
}
for(const retrofit of [false,true]){
 const s=openColony(),o=s.o
 if(retrofit)assert(buildUnit(o,'pad'))
 const before=o.parts
 const j=enqueue(o,'pad')
 assert(!buildUnit(o,'pad'));assert(!launch(o,'feed'))
 finish(s)
 assert(o.civil.pad)
 if(!retrofit)assert(buildUnit(o,'pad'))
 assert.equal(o.parts,before-1+(retrofit?2:0))
 assert(design(o,base,{type:'pad'}).error)
}
{
 const s=openColony(),o=s.o
 const route=routes(2);route[1]={x:70,z:-64}
 enqueue(o,'road',{via:2,route})
 enqueue(o,'cut',cut)
 enqueue(o,'shield')
 enqueue(o,'level',{x:-14,z:-29})
 assert(design(o,base,{type:'cut',x:95,z:32}).error)
 const c=o.civil,draw=x=>1,stop=()=>{}
 o.noLink=true;civilStep(o,.1,draw,true,stop);assert.equal(c.jobs[0].elapsed,0)
 o.noLink=false;finish(s)
 assert.equal(c.done,4);assert(c.charge<=capacity&&c.kWh>0);assert.deepEqual(c.route,route)
 assert.deepEqual(reload(s).o.civil,c)
 console.log('Custom corridor + excavation + berm + certified site •',c.done,'orders,',c.kWh.toFixed(2),'kWh bus charge. EVA, commissioning, interlocks, migration and holds passed.')
}
for(const type of ['shield','pad','level']){
 const s=openColony(),o=s.o
 o.parts=12
 if(type==='shield'){enqueue(o,'cut',cut);finish(s)}
 const spec={x:-14,z:-29},j=enqueue(o,type,spec),c=o.civil
 for(let i=0;i<30000&&j.elapsed<.52*j.seconds;i++)operate(s)
 assert(j.i>0&&j.elapsed<j.seconds)
 assert(cancelLast(o))
 assert(!Object.values(c.cells).some(v=>v[2]===j.kind))
 checkCivil(c)
 enqueue(o,type,spec)
 finish(s)
 if(type==='shield')assert.equal(c.stock,41584-33480)
 if(type==='level')assert.equal(c.cert.length,1)
 if(type==='pad')assert(c.pad)
}
{
 const s=openColony()
 enqueue(s.o,'road',{via:0});finish(s)
 assert.equal(placeCheck(s.o,'solar',31,9),'Keep the haul road clear')
}
{
 const s=openColony(),o=s.o
 enqueue(o,'cut',cut)
 const c=o.civil
 c.charge=0;o.policy='shelter';s.battery=s.cap*.52
 operate(s);assert.equal(c.hold,'Shelter reserve · 85%');assert.equal(c.power,0)
 o.policy='balanced';o.t=220
 operate(s);assert.equal(c.hold,'Waiting for sunrise');assert.equal(c.power,0)
 o.t=12;s.battery=s.cap
 operate(s);assert.equal(c.hold,'Charging');assert(c.power>0)
}
