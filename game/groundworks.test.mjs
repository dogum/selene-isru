import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {surface} from './assets.js'
import {terrainHeight} from './landscape.js'
import {terrainWorks} from './groundworks.js'
import {qualitySwitch} from './lean.js'

const file=readFileSync('dist/ground.bin')
const buf=file.buffer.slice(file.byteOffset,file.byteOffset+file.byteLength)
const axis=Array.from({length:513},(_,i)=>54*(i/256-1)+510*(i/256-1)**7)
const reference=terrainHeight(new Int16Array(buf),axis)
const {ground,height:h}=surface(buf,Array.from({length:5},()=>new T.Texture()))
const stock=ground.children[0],original=stock.geometry.index.array.slice()
const headless=terrainWorks(reference)
const quality=qualitySwitch(ground,ground,{shadowMap:{}})
const point=(x,z)=>513*(z+256)+x+256
function eq(a,b,tol=1e-7){assert(Math.abs(a-b)<tol,a+' vs '+b)}
let n=0
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
function inspect(x,z){
 const meshes=h.patch?.visible?[stock,h.patch]:[stock]
 ray.ray.origin.set(x,200,z)
 const hits=ray.intersectObjects(meshes,false)
 assert(hits.length,'Hole in soil at '+x+','+z)
 for(const hit of hits)eq(hit.point.y,h(x,z),4e-5)
 eq(h(x,z),headless(x,z))
 n++
}
function bind(c){
 const result=h.bindCivil(c)
 assert.equal(headless.bindCivil(c),result)
 return result
}
assert(!bind(null))
for(const [x,z] of [[6.12,1.25],[190,-191],[-165.13,128],[31,9]])eq(h(x,z),reference(x,z))
const rocks=ground.children.filter(c=>c.isInstancedMesh)
const origY=rocks.map(o=>o.instanceMatrix.array.slice())
let c={rev:1,cells:{}}
for(let x=-34;x<=-24;x++)for(let z=12;z<=21;z++)
 c.cells[point(x,z)]=[.75-reference(x,z),1,3]
assert(bind(c))
assert(!bind(c))
assert(h.patch.visible)
for(let x=-33.8;x<-24;x+=.32)for(let z=12.1;z<21;z+=.4){
 eq(h(x,z),.75)
 eq(h.base(x,z),reference(x,z))
 eq(h.road(x,z),1)
}
assert(rocks.some((o,i)=>o.instanceMatrix.array.some((v,k)=>v!==origY[i][k])))
// An isolated vertex lifted out of the survey affects the adjacent
// triangles, not a radius in a texture.
c.cells[point(140,-135)]=[.72,.8,1]
c.cells[point(-143,88)]=[-1.15,0,0]
c.cells[point(165,-165)]=[.04,.6,2]
c.rev+=50
assert(bind(c))
eq(h(140,-135),reference(140,-135)+.72)
eq(h.road(140.25,-134.75),.4)
eq(h.road(140.75,-134.25),0)
eq(h(-143,88),reference(-143,88)-1.15)
eq(h.road(-143,88),0)
// Midpoint quadrature over the six triangular support faces of a single
// excavation knot, across the original survey diagonal as well as the cut.
let excavated=0
for(let i=0;i<96;i++)for(let j=0;j<96;j++){
 const x=-144+(i+.5)/48,z=87+(j+.5)/48
 excavated+=(reference(x,z)-h(x,z))/(48*48)
}
eq(excavated,1.15,1e-5)
eq(h(165,-165),reference(165,-165)+.04)
eq(h.road(165,-165),.6)
for(const [x,z] of [[-34,12],[-24,21],[140,-135],[-143,88],[165,-165]]){
 for(let j=0;j<24;j++)inspect(x+1.55*Math.cos(j+2.3),z+1.1*Math.sin(j*11.2+1))
 for(const [u,v] of [[.28,.11],[.76,.89],[.83,.13],[-.23,.14],[-.31,-.55]])inspect(x+u,z+v)
}
c.cells[point(140,-135)][0]=-.38
delete c.cells[point(-143,88)]
c.rev++
bind(c)
eq(h(140,-135),reference(140,-135)-.38)
eq(h(-143,88),reference(-143,88))
inspect(140.5,-135.122)
const draw=h.patch.geometry
assert(draw.attributes.position.array.every(Number.isFinite))
assert(draw.attributes.normal.array.every(Number.isFinite))
assert(draw.attributes.civil.array.some(v=>v>0))
assert.equal(draw.drawRange.count%3,0)
assert.equal(draw.index.array.slice(0,draw.drawRange.count).some(i=>i>=draw.attributes.position.count),false)
const camera=new T.PerspectiveCamera()
for(const soft of [true,false]){
 quality.apply(soft)
 ground.userData.cull(camera,soft)
 assert.equal(stock.material,h.patch.material)
 const source={...T.ShaderLib[soft?'lambert':'standard'],uniforms:{}}
 stock.material.onBeforeCompile(source)
 assert.match(source.vertexShader,/bedState=civil/)
 assert.match(source.fragmentShader,/float worked/)
}
// Loading another slot with the same revision must replace, not accumulate.
const saved=JSON.parse(JSON.stringify(c))
const other={rev:c.rev,cells:{[point(90,80)]:[.88,0,4]}}
bind(other)
eq(h(90,80),reference(90,80)+.88)
eq(h(140,-135),reference(140,-135))
inspect(90.201,80.55)
bind(saved)
eq(h(140,-135),reference(140,-135)-.38)
inspect(-28.09,12.11)
// A final station may report no cut or fill. Its completed lane must still
// carry the two tyre prints without mutating the elevation or the survey.
const lane={rev:5,cells:{},roads:[]}
for(let x=33;x<=52;x++)for(let z=-19;z<=-10;z++)lane.cells[point(x,z)]=[.03,1,1]
bind(lane)
const at=h.patch.geometry.attributes,groove=at.chainage
function indexOf(x,z){
 for(let i=0;i<at.position.count;i++)if(at.position.getX(i)===x&&at.position.getZ(i)===z)return i
 throw new Error('Unmeshed point')
}
const left=indexOf(39,-16),right=indexOf(39,-14)
eq(groove.getX(left),7)
lane.roads.push({radius:4,via:0,track:[{x:33,z:-15},{x:44,z:-15},{x:51,z:-13}]})
assert(bind(lane))
assert(!bind(lane))
for(const i of [left,right]){
 eq(groove.getX(i),1)
 eq(groove.getY(i),6)
}
eq(h(39,-16),reference(39,-16)+.03)
inspect(43.53,-15.11)
lane.roads=[]
assert(bind(lane))
eq(groove.getX(left),7)
assert(bind(null))
assert(!h.patch.visible)
assert.deepEqual(stock.geometry.index.array,original)
for(const [i,o] of rocks.entries())assert.deepEqual(o.instanceMatrix.array,origY[i])
eq(h.road(140,-135),0)
inspect(140.32,-135.84)
console.log('Earthworks • '+n+' ray contacts, flat foundation, compaction, paired tyre tracks, atlas seams, rock clearance, graphics modes and slot restoration passed.')
