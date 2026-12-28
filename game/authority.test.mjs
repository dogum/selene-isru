import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {gridPower,authorityAction as doGrid,authorityPanel,powerObstacles,powerSites} from './authority.js'
import {authorityRig,makeFission,makeSolarFarm,makeSubstation} from './authority-rig.js'
import {openColony} from './sandbox.js'
import {terrainHeight} from './landscape.js'
import {industryStep,approve,buildUnit} from './industry.js'
import {operate} from './occupation.js'
import {program} from './fleet.js'
import {cellPower} from './night.js'
import {snapshot,validate} from './saves.js'
const close=(a,b,tol=1e-7)=>assert.ok(Math.abs(a-b)<tol,a+' ≠ '+b)
const dt=1/60
function equipped(){
 const s=openColony()
 Object.assign(s.o,{parts:12,components:6,refinery:true,crack:true})
 for(const id of ['hub','solar','fission'])assert.equal(doGrid(s,'build',id),true)
 return s
}
{
 const s=openColony(),o=s.o,raw=JSON.stringify(s),initial=o.parts
 assert.equal(gridPower(s,dt),0)
 assert.match(authorityPanel(s),/East substation/)
 assert.equal(doGrid(s,'switch','yard'),false)
 assert.equal(doGrid(s,'build','fission'),false)
 assert.equal(doGrid(s,'build','hub',[powerSites.hub]),false)
 assert.equal(doGrid(s,'build','toString'),false)
 assert.equal(JSON.stringify(s),raw)
 o.sites[1].via={x:93,z:65}
 assert.equal(doGrid(s,'build','hub'),false)
 delete o.sites[1].via
 assert.ok(doGrid(s,'build','hub'))
 assert.equal(doGrid(s,'build','hub'),false)
 assert.equal(doGrid(s,'switch','yard'),false)
 assert.equal(doGrid(s,'order','typo'),false)
 assert.equal(doGrid(s,'reserve','-1'),false)
 assert.equal(doGrid(s,'build','fission'),false)
 assert.ok(doGrid(s,'build','solar'))
 assert.equal(o.parts,initial-5);assert.equal(o.components,1)
 assert.equal(powerObstacles(o).length,9)
 close(gridPower(s,dt,33),0)
 s.battery=2
 const gen=gridPower(s,dt),a=o.authority
 close(gen,14);close(a.solarKW,16);close(a.fissionKW,0)
 assert.ok(a.lossKW>0&&a.chargeKW>0)
 assert.ok(doGrid(s,'order','bank'))
 const output=gridPower(s,dt)
 assert.ok(output>9&&output<10);close(a.chargeKW,6)
 assert.ok(doGrid(s,'switch','home'))
 for(let i=0;i<6200;i++)assert.equal(gridPower(s,dt),0)
 close(a.bank,8);close(a.spillKW,16)
 doGrid(s,'switch','home');doGrid(s,'switch','solar')
 s.battery=0;o.shadow=true;s.shade=1
 doGrid(s,'reserve','100')
 assert.equal(gridPower(s,dt),0)
 doGrid(s,'reserve','25')
 for(let i=0;i<5000;i++)gridPower(s,dt)
 close(a.bank,2);close(a.homeKW,0)
 doGrid(s,'reserve','0')
 for(let i=0;i<1400;i++)gridPower(s,dt)
 close(a.bank,0)
 close(a.generated,a.lost+a.delivered+a.spilled+a.bank)
}
{
 const s=equipped(),o=s.o,a=o.authority
 s.battery=2
 for(let i=0;i<1200;i++)gridPower(s,dt)
 close(a.fissionKW,6)
 const restored=validate(snapshot(s,{mode:'orbit',getPosition:()=>[0,0],rover:{x:3}},-1)).sim
 for(let i=0;i<1200;i++){gridPower(s,dt);gridPower(restored,dt)}
 assert.deepEqual(a,restored.o.authority)
 close(a.fissionKW,12);close(a.generated,16*40/60+4+1/600)
 assert.equal(doGrid(s,'switch','yard'),true)
 const before=o.raw
 gridPower(s,dt)
 close(a.yardKW,12)
 industryStep(s,dt,()=>assert.fail('Base bus cannot draw on the ridge circuit'),true,()=>{})
 close(o.refineryKW,a.yardKW);close(before-o.raw,o.refineryKW*dt*9/3000)
 s.battery=2;s.shade=1;o.shadow=true
 gridPower(s,dt)
 const first=a.homeKW
 assert.ok(a.yardKW<8)
 doGrid(s,'order','yard')
 gridPower(s,dt)
 assert.ok(a.homeKW<first);close(a.yardKW,12)
 for(let i=0;i<4500;i++)gridPower(s,dt)
 assert.ok(a.award&&a.watch.home>=4&&a.watch.yard>=4)
 o.shadow=false;gridPower(s,dt)
 assert.equal(a.watch,null)
 doGrid(s,'switch','fission')
 for(let i=0;i<2400;i++)gridPower(s,dt)
 close(a.fissionKW,0)
 close(a.generated,a.lost+a.delivered+a.spilled+a.plant+a.bank)
 close(o.refined,9*a.plant/50);close(o.fuel+o.raw,before)
}
{
 const s=equipped(),o=s.o,a=o.authority
 s.battery=2
 doGrid(s,'switch','yard');doGrid(s,'order','yard')
 s.shade=1;o.shadow=true;s.battery=0
 o.cell={mode:'backup',priority:'hab',water:0,returned:0,kg:0,purge:0,kw:0,kWh:0}
 o.fuel=9
 gridPower(s,dt)
 assert.equal(a.yardKW,0)
 assert.ok(cellPower(s,dt,0,7)>0)
 gridPower(s,dt)
 assert.equal(a.yardKW,0)
 o.cell.mode='night';o.cell.kw=0
 gridPower(s,dt)
 assert.equal(a.yardKW,0)
 o.cell.mode='off';o.fuel=18-1e-5
 const before=o.raw
 gridPower(s,dt);close(o.fuel,18);close(o.raw,before-1e-5)
 gridPower(s,dt);assert.equal(a.yardKW,0)
 o.raw=.000001;o.fuel=0;gridPower(s,dt);close(o.raw,0);close(o.fuel,.000001)
 gridPower(s,dt);assert.equal(a.yardKW,0)
}
{
 const s=equipped(),o=s.o,a=o.authority
 s.battery=2
 doGrid(s,'switch','yard')
 const input=o.raw
 for(let i=0;i<18000;i++){
  s.shade=(i%149)/148;o.shadow=s.shade>.5
  s.battery=s.cap*(i%227)/226
  if(i%331===0)doGrid(s,'switch','fission')
  if(i%293===0)doGrid(s,'switch','home')
  if(i%73===0)doGrid(s,'order',['home','yard','bank'][i%3])
  if(i%541===0)doGrid(s,'reserve',['0','25','100'][i%3])
  const h=(i%17+1)/60
  gridPower(s,h)
  assert.ok(a.bank>=0&&a.bank<=8)
  assert.ok(a.homeKW>=0&&a.homeKW<14.00001&&a.yardKW>=0&&a.yardKW<12.00001)
  close(o.fuel+o.raw,input);close(o.refined,a.plant*9/50)
  close(a.generated,a.lost+a.delivered+a.spilled+a.plant+a.bank)
 }
}
// Play both outcomes from the unmodified sandbox stock through first dawn.
// Low-priority home service still feeds the base but loses Split shift.
for(const priority of ['bank','yard']){
 const s=openColony(),o=s.o
 assert.ok(buildUnit(o,'annex'));assert.ok(approve(s));assert.ok(buildUnit(o,'refinery'))
 assert.ok(doGrid(s,'build','hub'));assert.ok(doGrid(s,'build','solar'))
 assert.equal(program(o,1,93,65),false)
 assert.ok(doGrid(s,'switch','yard'));assert.ok(doGrid(s,'order',priority))
 assert.equal(o.components,0);o.crack=true
 for(let i=0;i<268*60;i++)operate(s)
 const a=o.authority
 assert.equal(a.award,priority==='bank'?1:0)
 assert.equal(o.fullNights,1);assert.equal(o.crew,4);assert.equal(o.stability,100)
 assert.equal(o.records.filter(r=>r.title==='Split shift').length,a.award)
 close(o.refined,a.plant*9/50)
 close(a.generated,a.lost+a.delivered+a.spilled+a.plant+a.bank)
}
const soil=readFileSync('dist/ground.bin'),height=terrainHeight(new Int16Array(soil.buffer,soil.byteOffset,soil.byteLength/2),
 Array.from({length:513},(_,i)=>{const u=i/256-1;return u*54+510*u**7}))
const scene=new T.Scene(),renderer={shadowMap:{}},update=authorityRig({scene,height,renderer})
update(null);assert.equal(scene.children.length,0)
const s=equipped()
gridPower(s,dt)
const state=JSON.stringify(s)
update(s.o);assert.equal(JSON.stringify(s),state)
assert.ok(renderer.shadowMap.needsUpdate)
scene.updateMatrixWorld()
let meshes=0,triangles=0
scene.traverse(m=>{
 if(!m.isMesh)return
 meshes++
 const {position,normal}=m.geometry.attributes
 triangles+=(m.geometry.index?.count??position.count)/3
 assert.ok(position.array.every(Number.isFinite)&&normal.array.every(Number.isFinite))
 const p=new T.Vector3()
 for(let i=0;i<position.count;i++){
  p.fromBufferAttribute(position,i).applyMatrix4(m.matrixWorld)
  assert.ok(p.y>=height(p.x,p.z)-.22,'Check terrain contact')
 }
})
assert.ok(meshes<=32&&triangles<40000)
const all=[makeSubstation,makeSolarFarm,makeFission]
for(const [i,make] of all.entries()){
 const root=make(),p=powerSites[Object.keys(powerSites)[i]]
 assert.ok(root.children.length)
 const b=new T.Box3().setFromObject(root,true)
 assert.ok(b.getSize(new T.Vector3()).toArray().every(x=>x>.04&&x<24))
 assert.ok(new T.Box3().setFromObject(root,true).min.y>-.05)
 assert.equal(doGrid(s,'view',Object.keys(powerSites)[i]).x,p.x)
 assert.notEqual(scene.getObjectByName(root.name),root)
}
const arm=scene.getObjectByName('Breaker home')
assert.ok(arm.rotation.x<0)
doGrid(s,'switch','home');update(s.o)
assert.ok(arm.rotation.x>0)
update(null);assert.ok(scene.children.every(g=>!g.visible))
update(s.o);assert.ok(scene.children.every(g=>g.visible))
console.log('Power Authority • all priorities, ramp and save, 18,000 mixed loads, both interlocks, Split shift · '+meshes+' meshes · '+triangles+' triangles')
