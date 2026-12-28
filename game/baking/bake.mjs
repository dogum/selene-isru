import {createCanvas} from '@napi-rs/canvas'
import {makeHab} from '../hab.js'
import {makeMiner} from '../miner.js'
import {makePlant} from '../plant.js'
import fs from 'node:fs'
import * as T from 'three'
globalThis.document={createElement:()=>createCanvas(1,1)}
for(const [name,fn] of Object.entries({hab:makeHab,miner:makeMiner,plant:makePlant})){
 const r=fn().root;r.updateMatrixWorld(true);let p=[],n=[],i=[],off=0
 r.traverse(o=>{if(!o.isMesh||o.isInstancedMesh)return
 let g=o.geometry.clone().applyMatrix4(o.matrixWorld)
 p.push(Buffer.from(g.attributes.position.array.buffer));n.push(Buffer.from(g.attributes.normal.array.buffer))
 let idx=g.index?new Uint32Array(g.index.array):new Uint32Array(g.attributes.position.count).map((v,k)=>k)
 i.push(Buffer.from(idx.map(x=>x+off).buffer));off+=g.attributes.position.count
 })
 console.log(name,off)
 fs.writeFileSync('/tmp/'+name,Buffer.concat([Buffer.from(new Uint32Array([off]).buffer),...p,...n,...i]))
}
