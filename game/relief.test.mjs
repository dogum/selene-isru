import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import * as T from 'three'
import {surface,skies} from './assets.js'
import {elevation,trapDepth,skyline,lattice,tileIndex} from './relief.js'
import {vertex} from './ground-cell.js'

// Independent checksums of the 97² near DEM posts and 240 maxima from the
// original .bin products. Extending the map must preserve those samples.
const survey={
 'connecting-ridge':['d6cad2e1eb66e1b959157c0d114058b8c83f0b6d0b18803798702a64bf2a66d7','f4e455ba2e48b8603472ea395662df155d2f2cc12926ecbcc0ab842c4d2d959e'],
 'apollo-17':['e2e2c0350a493800ef45bf1976392e741542a172d614359c4fa21757b6673ed9','2fff7c0c93526a152284b7fe5df26f8f99c2d470045d112b9cfb1cc913798e91']
}
function hash(n,read){
 const b=Buffer.alloc(n*2)
 for(let k=0;k<n;k++)b.writeInt16LE(Math.round(read(k)),2*k)
 return createHash('sha256').update(b).digest('hex')
}
const {height:h,ground}=surface(readFileSync('dist/ground.bin').buffer,Array.from({length:5},()=>new T.Texture()))
const scene=new T.Scene(),sky=skies(scene,new T.Texture()),classic=h(36,32)
const camera={position:new T.Vector3(0,4,0)}
const ray=new T.Raycaster(new T.Vector3(),new T.Vector3(0,-1,0))
for(const [site,[dem,rays]] of Object.entries(survey)){
 const y=(x,z)=>elevation(site,x,z)
 assert.equal(hash(97*97,k=>y(k%97*5-240,Math.floor(k/97)*5-240)*50),dem)
 assert.equal(hash(240,k=>skyline(site,k*1.5)*500),rays)
 assert(lattice(site).every(Number.isFinite))
 assert.equal(elevation(site,0,0,'other'),undefined)
 assert.equal(trapDepth(site,960,0),Number(site==='connecting-ridge'))
 assert.equal(trapDepth(site,0,0),0)
 let grade=0
 for(let x=0;x<960;x+=5)grade=Math.max(grade,Math.abs(y(x+5,0)-y(x,0))/5)
 assert(grade<.35)
 h.select({site});sky.userData.site(site)
 const model=ground.children.at(-1),[mesh,rim]=model.children
 assert(ground.children[0].visible===false)
 const {index,drawRange,attributes:{position}}=mesh.geometry
 assert(drawRange.count/3<60000)
 let area=0
 for(let i=0;i<drawRange.count;i+=3){
  const a=index.getX(i),b=index.getX(i+1),c=index.getX(i+2)
  const twice=(position.getX(c)-position.getX(a))*(position.getZ(b)-position.getZ(a))-
   (position.getZ(c)-position.getZ(a))*(position.getX(b)-position.getX(a))
  assert(twice>0)
  area+=twice*.5
 }
 assert.equal(area,2400**2)
 assert(rim.geometry.attributes.position.array.every(Number.isFinite))
 h.routes.add(tileIndex(900,12))
 ground.userData.cull(camera,false)
 const contact=(x,z)=>{
  ray.ray.origin.set(x,400,z)
  const hits=ray.intersectObjects(h.patch?[mesh,h.patch]:[mesh],false)
  assert(hits.length>0)
  for(const v of hits)assert(Math.abs(v.point.y-h(x,z))<.0001)
 }
 contact(911.3,14.1)
 const cells={}
 for(const x of [256,257,940,941])for(const z of [-3,-2])cells[vertex(x,z)]=[.21,1,1]
 assert(h.bindCivil({cells,rev:1}))
 ground.userData.cull(camera,true)
 for(const x of [256.4,940.7]){
  assert.equal(h.road(x,-2.8),1)
  assert(Math.abs(h(x,-2.8)-y(x,-2.8)-.21)<.001)
  contact(x,-2.8)
 }
 assert(h.bindCivil(null))
 h.select(null);sky.userData.site(null)
 assert.equal(h(36,32),classic)
 assert(ground.children[0].visible&&!model.visible)
 console.log(site,'· preserved 9409 DEM posts, 240 bearings, max haul grade',Math.round(grade*1000)/10+'%')
}
