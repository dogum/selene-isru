import * as T from 'three'
// Weld tiny parts to a spatial grid. Original buffers stay available for the full-detail view.
function cluster(g,step){
 const a=g.attributes,xyz=a.position
 if(!xyz||xyz.count<780||!a.normal)return g
 const cells=new Map(), lookup=new Uint32Array(xyz.count), ids=[]
 for(let i=0;i<xyz.count;i++){
  const code=(Math.round(xyz.getX(i)/step)+2048)*16777216+(Math.round(xyz.getY(i)/step)+2048)*4096+Math.round(xyz.getZ(i)/step)+2048
  let id=cells.get(code)
  if(id===undefined){id=ids.length;cells.set(code,id);ids.push(i)}
  lookup[i]=id
 }
 const len=g.index?g.index.count:xyz.count,index=[],arr=g.index?.array
 for(let i=0;i<len;i+=3){
  let u=lookup[arr?arr[i]:i],v=lookup[arr?arr[i+1]:i+1],w=lookup[arr?arr[i+2]:i+2]
  if(u!==v&&u!==w&&w!==v)index.push(u,v,w)
 }
 if(!index.length)return g
 let out=new T.BufferGeometry()
 out.setIndex(index)
 for(let [key,b] of Object.entries(a)){
  let f=new b.array.constructor(ids.length*b.itemSize)
  for(let j=0;j<ids.length;j++)for(let k=0;k<b.itemSize;k++)f[j*b.itemSize+k]=b.array[ids[j]*b.itemSize+k]
  out.setAttribute(key,new T.BufferAttribute(f,b.itemSize,b.normalized))
 }
 out.computeVertexNormals()
 return out
}
export function qualitySwitch(scene,ground,renderer){
 const items=[]
 scene.traverse(o=>{
  if(!o.isMesh||o.userData.heroDetail||!o.material.isMeshStandardMaterial)return
  let mat=o.material,geo=o.geometry
  items.push({o,mat,geo,count:o.isInstancedMesh?o.count:0})
 })
 let mode=false
 function apply(on){
  if(mode===on)return
  mode=on
  for(let item of items){
   let {o,mat,geo,count}=item
   if(on&&!item.low){
    let soil=o===ground.children[0]
    let low=new T.MeshLambertMaterial({color:mat.color,side:mat.side,vertexColors:mat.vertexColors,map:mat.map,transparent:mat.transparent,opacity:mat.opacity})
    low.color=mat.color;low.emissive=mat.emissive;low.emissiveIntensity=mat.emissiveIntensity
    if(soil){
     low.normalMap=mat.normalMap;low.normalScale.copy(mat.normalScale);low.onBeforeCompile=mat.onBeforeCompile
    }
    item.low=low
    item.simplified=(o.isInstancedMesh||soil||mat.map)?geo:cluster(geo,.043)
   }
   o.geometry=on?item.simplified:geo
   o.material=on?item.low:mat
   if(count&&o.parent===ground)o.count=on?Math.ceil(count*.29):count
  }
  renderer.shadowMap.type=on?T.BasicShadowMap:T.PCFShadowMap
  renderer.shadowMap.needsUpdate=true
 }
 function update(){if(mode)for(let i of items)i.low.emissiveIntensity=i.mat.emissiveIntensity}
 return {apply,update}
}
