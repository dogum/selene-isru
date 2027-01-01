import assert from 'node:assert/strict'
import {Scene} from 'three'
import {direct,logistics,vehicle,transit,crawlerSpeed} from './fleet.js'
import {openColony} from './sandbox.js'
import {ore,oreHint,seams,initGeology,checkGeology,extract,prospect,geologyStep,geologyCards,pumpBore,stakeAt} from './geology.js'
import {geologyRig} from './geology-rig.js'

const s={o:{crew:2,layout:{items:[]}},story:{chapter:3}},o=s.o
checkGeology(o)
const legacy=seams(o)
assert.deepEqual(legacy,seams(structuredClone(o)))
const g=initGeology(o,42)
assert.notDeepEqual(seams(o),legacy)
assert.deepEqual(seams(o),seams(structuredClone(o)))
assert.equal(seams(o).filter(p=>p.kind==='miner').length,4)
assert.equal(seams(o).filter(p=>p.kind==='drill').length,4)
assert.deepEqual(geologyCards(s,[]),[])
const scene=new Scene(),rig=geologyRig({scene,height:(x,z)=>x*.02+z*.04})
rig(s);assert.equal(scene.children.length,0)
s.story.chapter=4
rig(s);assert.equal(scene.children.length,1)
const p=seams(o)[0],q=seams(o)[1],cam={mode:'overview'}
assert.match(prospect(s,0,cam),/underway/)
geologyStep(s,6);assert.equal(g.ping.left,6)
o.noLink=true
geologyStep(s,60);assert.equal(g.ping.left,6)
const saved=JSON.parse(JSON.stringify(s))
checkGeology(saved.o)
saved.o.noLink=o.noLink=false
geologyStep(saved,6);geologyStep(s,6)
assert.deepEqual(saved,s)
assert.equal(ore(o,p).speed,p.speed)
assert.match(prospect(s,1,{mode:'drive',getPosition:()=>[q.x,q.z]}),/sampled/)
assert.equal(g.ping,null)
assert.equal(geologyCards(s,[])[0].actions[0].cmd,'add.'+p.kind)
assert.match(oreHint(o,p),/kg left/)
const b={kind:p.kind,id:'u42',x:p.x+1,z:p.z}
o.layout.items.push(b);o.layout.rev=1
const at=stakeAt(o,p)
assert(Math.hypot(at.x-b.x,at.z-b.z)>6)
rig(s)
for(const mesh of scene.children[0].children){
 assert(mesh.count>0&&mesh.count<=mesh.instanceMatrix.count)
 assert(Number.isFinite(mesh.boundingSphere.radius))
}
rig(null);assert.equal(scene.children.length,0)
assert.equal(extract(o,b,1),false)
for(let i=0;i<p.loads;i++)assert(extract(o,i%2?p:b,40))
assert.equal(ore(o,p).remaining,0)
assert.equal(extract(o,b,40),false)
assert(ore(o,{...p,x:p.x+30}).remaining>0)
const card=geologyCards(s,[{instance:b.id,actions:[]}])[0]
assert.equal(card.alert,true)
assert.match(card.status,/exhausted/)
assert.match(card.actions[0].cmd,/^focus:seam/)
assert(extract(o,q,.045))
const local={x:0,z:0,kind:'miner'}
assert(extract(o,local,.045))
assert.equal(ore(o,{...local,x:10}).remaining,ore(o,local).remaining)
assert.notEqual(ore(o,{...local,x:32}).key,ore(o,local).key)
const f={x:-100,z:51,stock:6}
pumpBore(o,f,3)
const first=f.boreLeft
f.stock=5;pumpBore(o,f,3)
assert.equal(f.stock,6);assert.equal(f.boreLeft,first-1)
f.stock=0;f.boreLeft=.0125;pumpBore(o,f,1)
assert.equal(f.stock,.0125);assert.equal(f.boreLeft,0)
const reload=JSON.parse(JSON.stringify(o))
checkGeology(reload)
assert.deepEqual(ore(reload,p),ore(o,p))
reload.geology.used[p.id]++
assert.throws(()=>checkGeology(reload))
console.log('Geology · seeded reserves, placement, radar, hand sampling, shared depletion, save integrity and survey geometry passed.')

// The second route still observes lane and stock limits with a new chassis.
{
 const a=openColony().o
 assert(direct(a,0,0)&&direct(a,1,1))
 const b=structuredClone(a)
 b.factory={installed:{expedition:1}}
 for(const o of [a,b])for(let i=0;i<60;i++)logistics(o,1/60,()=>{})
 assert.equal(a.freight,b.freight)
 assert(Math.abs(b.second.freight/a.second.freight-1.5)<1e-8)
 assert(Math.abs(b.second.freight*transit(vehicle(b,1)).length-3.36)<1e-8)
 b.factory.installed.expedition++
 assert.equal(crawlerSpeed(b,1),3.36)
 assert.equal(crawlerSpeed(b,0),2.24)
 const c=openColony().o
 assert(direct(c,1,1))
 c.sites[1].boreLeft=0
 c.sites[1].stock=.125
 c.second.full=true
 for(let i=0;i<1900;i++)logistics(c,.1,()=>{})
 assert.equal(c.delivered,.125)
 assert.equal(c.sites[1].stock,0)
 assert.match(c.second.wait,/exhausted/)
}
console.log('Bore exhaustion, last partial load and Crawler 02 expedition chassis passed.')
