// Run with node occupation.test.mjs. Exercises the real production ticks and
// terrain placement. Player interactions are scripted at plausible times.
// Cinematic elapsed time and driving inputs are tested independently.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {STEP,initial,act,tick} from './sim.js'
import {terrainHeight} from './landscape.js'
import {snapshot,validate,read,put,remove} from './saves.js'
import {
  begin,windowAt,placeCheck,construct,reclaim,land,touchdown,operate,
  survey,load,unload,dispatch,transit,certify,rescue
} from './occupation.js'

const raw=readFileSync(new URL('./dist/ground.bin',import.meta.url))
const heights=new Int16Array(raw.buffer,raw.byteOffset,raw.byteLength/2)
const grid=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const height=terrainHeight(heights,grid)
const camp=[['battery',18,6],['water',-13,9],['relay',-1,14],['solar',-25,-6]]
const bores=[[-96,58],[57,131],[141,-73]]
const reload=s=>JSON.parse(JSON.stringify(s))
const near=(a,b,eps=1e-7)=>assert.ok(Math.abs(a-b)<eps,a+' differs from '+b)

function saveRoundTrip(s){
  const cam={mode:'drive',rover:{x:-34,z:15,yaw:.92,speed:1.8,km:.31},getPosition:()=>[-34,15]}
  const goal='survey'
  const data=validate(snapshot(s,cam,goal))
  assert.deepEqual(data.sim,s)
  assert.deepEqual(data.rover,cam.rover)
  assert.deepEqual(data.pos,cam.getPosition())
  assert.equal(data.goal,goal)
  assert.throws(()=>validate('{bad'))
  assert.throws(()=>validate(JSON.stringify({...data,version:999})))
  const store=new Map()
  const savedStorage=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const mock={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)}
  Object.defineProperty(globalThis,'localStorage',{value:mock,configurable:true})
  try {
    assert.equal(read('auto'),null)
    assert.ok(put('auto',s,cam,goal))
    assert.ok(put('manual',s,cam,goal))
    remove('manual')
    assert.equal(read('manual'),null)
    mock.setItem=()=>{throw Error('quota exceeded')}
    assert.equal(put('auto',s,cam,goal),false)
    return read('auto').sim
  } finally {
    if(savedStorage)Object.defineProperty(globalThis,'localStorage',savedStorage)
    else delete globalThis.localStorage
  }
}

function opening(kit='solar',hard=false){
  const s=initial(hard)
  begin(s)
  assert.equal(s.o,undefined)
  for(const k of ['start','belt','pipe',kit,'rush']){
    if(k)assert.ok(act(s,k))
    for(let i=0;i<180;i++)tick(s)
  }
  for(let i=0;i<180/STEP&&!s.won&&!s.lost;i++)tick(s)
  assert.ok(s.won)
  const pending=s.bin+s.buffer+s.cargo.length
  begin(s)
  assert.equal(s.bin+s.buffer+s.cargo.length,pending)
  if(hard){assert.equal(s.o,undefined);return s}
  assert.ok(s.o)
  const ref=s.o
  begin(s);assert.equal(s.o,ref)
  near(s.oxygen,s.target)
  return s
}

function check(s){
  const o=s.o
  assert.ok(s.bin>=0&&s.bin<=5&&s.buffer>=0&&s.buffer+s.cargo.length<=6)
  assert.ok(s.battery>=0&&s.battery<=s.cap&&s.draw>=0&&s.draw<=s.gen+31.00001)
  assert.ok(o.water>=0&&o.water<=o.waterCap&&s.oxygen>=0&&s.oxygen<=s.target+1e-8)
  assert.ok(o.stability>=0&&o.stability<=100&&o.parts>=0&&o.raw>=0)
  assert.ok(o.freight>=0&&o.freight<=1&&o.pending>=0&&o.pending<=2.7)
  assert.ok(o.sites.every(b=>b.stock>=0&&b.stock<=6))
  assert.equal(s.made,s.bin+s.buffer+s.cargo.length+s.processed+o.filtered)
  near(s.oxygen+o.consumed,s.target+o.produced)
  near(s.tank+s.oxygen+o.consumed,s.processed*.04)
  near(o.raw+o.crate+o.crates*1.2,o.manual+o.delivered)
  // A filter batch can partially overflow the full water tank.
  assert.ok(o.water+o.drunk<=1.35+.045*o.filtered+1e-7)
}

function run(s,seconds,verify=true){
  for(let n=0;n<Math.round(seconds/STEP);n++){
    const prior=s.battery
    operate(s)
    if(verify&&n%60===0){
      check(s)
      near(s.battery,Math.max(0,Math.min(s.cap,prior+(s.gen-s.draw)*STEP/60)))
    }
  }
  if(verify)check(s)
}

function build(s,kind,x,z,rover){
  const reason=placeCheck(s.o,kind,x,z,rover,height)
  assert.equal(reason,'',kind+' '+x+', '+z+' '+reason)
  assert.ok(construct(s,kind,x,z,0,rover,height))
}

function colony(kit='solar',extra=true,policy='balanced'){
  const s=opening(kit),o=s.o
  assert.equal(land(s),false)
  for(const b of camp.slice(0,extra?4:3))build(s,...b)
  run(s,24)
  assert.ok(land(s))
  assert.equal(land(s),false)
  // Argo's film does not stop plant time. The crew and shadow cycle
  // remain gated on touchdown and the bank may only gain solar energy.
  const before=reload(s)
  run(s,5,true)
  near(s.t,before.t+5)
  near(s.battery,Math.min(s.cap,before.battery+(s.gen-s.draw)*5/60))
  assert.deepEqual({...s,t:before.t,battery:before.battery},before)
  touchdown(s)
  touchdown(s)
  assert.equal(o.crew,2)
  assert.equal(o.landing,26)
  o.policy=policy
  return s
}

function placements(){
  const s=opening(),o=s.o
  assert.equal(survey(o,0),false)
  assert.equal(transit(o),null)
  assert.equal(certify(s),false)
  assert.ok(placeCheck(o,'battery',50,3))
  assert.ok(placeCheck(o,'battery',12,0))
  assert.ok(placeCheck(o,'battery',18,6,{x:18,z:6},height))
  assert.ok(placeCheck(o,'battery',18,6,null,x=>x*8))
  assert.ok(placeCheck(o,'solar',NaN,0))
  assert.ok(placeCheck(o,'well',...bores[0]))
  const before=reload(s)
  assert.equal(construct(s,'battery',18,6,NaN,null,height),false)
  assert.deepEqual(s,before)
  build(s,...camp[0])
  assert.ok(placeCheck(o,'water',19,6))
  assert.equal(s.cap,before.cap+6)
  run(s,50)
  assert.ok(reclaim(s,0))
  assert.equal(s.cap,before.cap)
  assert.equal(o.parts,before.o.parts)
  assert.ok(s.battery<=s.cap)
  assert.equal(reclaim(s,0),false)
  build(s,...camp[0]);build(s,...camp[1])
  assert.equal(land(s),false,'Battery reclaimed its empty capacity, not its charge')
}

function scout(s,i){
  const o=s.o,f=o.sites[i],parts=o.parts
  assert.ok(survey(o,i))
  assert.equal(o.parts,parts+2)
  assert.equal(survey(o,i),false)
  assert.equal(load(o,i),false)
  build(s,'well',...bores[i],f)
  assert.equal(o.parts,parts)
  assert.equal(f.well,true)
  assert.equal(reclaim(s,o.buildings.length-1),false)
  assert.ok(placeCheck(o,'well',f.x+8,f.z+8))
}

function route(s,i){
  const o=s.o
  o.printing=true
  run(s,135)
  scout(s,i)
  assert.equal(dispatch(o,i),false)
  run(s,70)
  const stock=o.sites[i].stock
  assert.ok(load(o,i));assert.equal(load(o,i),false)
  near(o.cargo+o.sites[i].stock,stock)
  run(s,60)
  assert.ok(unload(o));assert.equal(unload(o),false)
  assert.ok(dispatch(o,i));assert.equal(dispatch(o,i),false)
  assert.equal(transit(o).x,3)
  o.order=true
  run(s,120)
  for(let j=0;j<3;j++)if(j!==i){scout(s,j);run(s,120)}
  // Freeze a loaded autonomous freight trip mid-leg and resume it.
  for(let n=0;n<220&&!(o.leg==='back'&&o.pending>0&&o.freight<.97);n++)run(s,1)
  assert.equal(o.leg,'back')
  assert.ok(o.pending>0)
  assert.ok(Number.isFinite(transit(o).yaw+transit(o).length))
  return s
}

function finish(s){
  for(let i=0;i<950&&!certify(s);i++)run(s,1)
  const o=s.o
  assert.ok(o.certified&&o.crew===2)
  assert.ok(o.science===3&&o.trips>=2&&o.crates>=3&&o.cycles>=3&&o.fullNights>=1)
  assert.ok(o.stability>=90&&s.oxygen>=.72&&o.water>=2)
  assert.ok(o.fabricated>0&&o.manual>0)
  assert.equal(certify(s),false)
  return s
}

function recover(){
  const s=colony(),o=s.o
  assert.ok(reclaim(s,1))
  run(s,490)
  assert.ok(o.refuge&&o.stability===0&&o.blackouts===1)
  assert.equal(certify(s),false)
  build(s,...camp[1])
  const air=s.oxygen,water=o.water
  assert.ok(rescue(s))
  near(s.oxygen,Math.min(s.target,air+.4))
  near(o.water,Math.min(o.waterCap,water+1))
  run(s,170,false)
  assert.equal(o.refuge,0)
  assert.equal(o.stability,100)
  assert.equal(o.blackouts,1)
  assert.ok(rescue(s))
  const spent=reload(s)
  assert.equal(rescue(s),false)
  assert.deepEqual(s,spent)
}

function relayInterruption(){
  const s=route(colony(),1),o=s.o
  const payload=o.pending,where=o.freight
  assert.ok(reclaim(s,o.buildings.findIndex(b=>b.kind==='relay')))
  run(s,90)
  assert.equal(o.pending,payload)
  assert.equal(o.freight,where)
  build(s,...camp[2])
  const trips=o.trips
  run(s,80)
  assert.ok(o.trips>trips)
}

function oversubscription(){
  const s=route(colony('solar',true,'industry'),0),o=s.o
  run(s,1625-o.t)
  assert.ok(o.cut>0)
  assert.ok(o.blackouts>=1)
  assert.equal(o.fullNights,0)
  assert.equal(certify(s),false)
  o.policy='shelter'
  o.printing=false
  finish(s)
  console.log('Overdraw recovery at',Math.round(o.finished),'s after',o.blackouts,'shelter incident(s)')
}

opening('solar',true)
placements()
for(const [i,duration] of [76,96,119,94].entries()){
  const t=i*360+191
  assert.equal(windowAt(t-.1).phase,false)
  assert.equal(windowAt(t).phase,true)
  near(windowAt(t+duration*.5).shade,1)
  assert.equal(windowAt(t+duration).phase,false)
}
for(let i=0;i<3;i++){
  const s=route(colony(),i),saved=saveRoundTrip(s)
  assert.deepEqual(saved,s)
  finish(s);finish(saved)
  assert.deepEqual(saved,s,'JSON save/load diverged from uninterrupted simulation')
  const o=s.o
  assert.equal(o.cut,0)
  console.log(o.sites[i].name,Math.round(s.finish)+' s opening,',Math.round(o.finished)+' s occupied,',
    o.trips+' automated trips,',o.crates+' pallets,',o.fullNights+' clean shadows')
  const approvedAt=o.finished
  run(s,600)
  assert.ok(o.certified&&o.finished===approvedAt&&o.cycles>3)
}
finish(route(colony('cell',true,'shelter'),0))
recover()
relayInterruption()
oversubscription()
console.log('Occupation placement, supply, arrival, freight, certification, persistence and recovery checks passed.')

// Field contracts are optional, one-time rewards. A manual save can resume
// between pickup and drop-off and cannot award the same item twice.
const {trips,takeTrip,deliver,destination}=await import('./sorties.js')
for (let i=0;i<3;i++) {
 let s=colony(),o=s.o
 const old=s.cap,parts=o.parts
 assert.ok(takeTrip(o,i));assert.ok(!takeTrip(o,i))
 assert.equal(deliver(s,150,136),false)
 assert.equal(deliver(s,...destination(o)),'picked')
 s=reload(s);o=s.o
 assert.equal(deliver(s,...trips[i].to),'done')
 assert.ok(!takeTrip(o,i))
 assert.equal(deliver(s,...trips[i].to),false)
 if(i===0)near(s.cap,old+3)
 if(i===1)assert.equal(o.ridgeFeed,true)
 if(i===2)assert.equal(o.parts,parts+2)
}
{
 const s=route(colony(),0),o=s.o
 const before=o.trips
 o.next=1;run(s,75)
 assert.equal(o.route,1);assert.ok(o.trips>before);assert.ok(o.next==null)
}
console.log('Three EVA contracts and a loaded route change passed.')
