import * as T from 'three'
import assert from 'node:assert/strict'
import {routes,clearSoil,obstructions} from './civil.js'
import {makeMarkers} from './civil-markers.js'

let rise=0,samples=0
const height=(x,z)=>{samples++;return rise+.08*x-.07*z+.41*Math.cos(.8*x)}
const scene=new T.Scene(),markers=makeMarkers({scene,height})
const get=name=>scene.getObjectByName('Civil • '+name)
const near=(a,b)=>assert(Math.abs(a-b)<.00002,a+' vs '+b)
function anchors(name,check){
 const batch=get(name),m=new T.Matrix4(),point=new T.Vector3()
 assert(batch&&batch.count)
 for(let i=0;i<batch.count;i++){
  batch.getMatrixAt(i,m)
  assert(m.elements.every(Number.isFinite))
  point.setFromMatrixPosition(m)
  near(point.y,height(point.x,point.z))
  if(name!=='Stud')near(m.elements[5],1)
  check?.(point,i)
 }
}
const c={roads:[],jobs:[{type:'road'}],cert:[],rev:0}
markers(null)
markers(c)
assert.equal(scene.children.length,0)
const road={track:routes(0),via:0,radius:4}
c.roads.push(road)
const world={buildings:[{kind:'well',x:55,z:2}],sites:[]}
markers(c,0,world)
assert.equal(scene.children.length,1)
const observed=n=>get(n).count
assert(observed('Reflector')>=10)
assert(observed('Stud')>=12)
assert(observed('Chevron')>=1)
const initial=get('Reflector lens').instanceColor.array.slice()
const plan=JSON.stringify(c),start=samples
for(let i=0;i<120;i++)markers(c,i/60,world)
assert.equal(JSON.stringify(c),plan)
assert.equal(samples,start)
c.route=structuredClone(road.track)
markers(c,0,world)
assert.notDeepEqual(get('Reflector lens').instanceColor.array,initial)
for(const kind of ['Reflector','Chevron'])anchors(kind,p=>assert(clearSoil(obstructions(world),p.x,p.z,'road')))
anchors('Stud')
rise+=.52;c.rev++
const ids=get('Reflector').uuid
markers(c,0,world)
assert.equal(ids,get('Reflector').uuid)
anchors('Reflector')
c.pad=c.shield=true
c.cert.push({x:-31,z:14})
for(const via of [1,2])c.roads.push({via,radius:3,track:routes(via)})
markers(c,.02,world)
assert.equal(observed('Apron'),8)
assert.equal(observed('Datum'),4)
anchors('Apron',p=>near(Math.hypot(p.x-58,p.z+10),8.7))
anchors('Datum',p=>near(Math.hypot(p.x+31,p.z-14),4.6))
anchors('Dosimeter',p=>{near(p.x,23);near(p.z,5.8)})
const flash=get('Apron lens').instanceColor.array.slice()
markers(c,.64,world)
assert.notDeepEqual(get('Apron lens').instanceColor.array,flash)
const all=scene.children[0].children
assert(all.length<=11)
const calls=all.length,reflectors=observed('Reflector'),studs=observed('Stud')
const save=JSON.stringify(c)
let disposed=0
for(const obj of all)obj.addEventListener('dispose',()=>disposed++)
markers(null,0)
assert.equal(disposed,calls)
assert.equal(scene.children.length,0)
markers(JSON.parse(save),.12,world)
assert.equal(get('Reflector').count,reflectors)
assert.equal(get('Stud').count,studs)
assert.equal(scene.children.length,1)
markers(null)
assert.equal(scene.children.length,0)
console.log('Civil • surveyed lanes, foundation corners, berm station, eight apron lights, restore and disposal', {calls,reflectors,studs})
