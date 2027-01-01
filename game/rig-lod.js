// At street distances draw the same articulated figure in one submission.
// Bake in each rigid part's local coordinates, with one joint per vertex.
// A shared suit may reuse the reduced geometry, but never the skeleton.
import * as T from 'three'

const library=new WeakMap()
const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.54,metalness:.2})
function reduce(parts,pitch){
 const positions=[],colors=[],indices=[],weights=[]
 for(let bone=0;bone<parts.length;bone++){
  const {attributes:{position:p,color},index}=parts[bone].geometry
  // Collapse small bevels onto one representative point. Keep the
  // original face colour rather than bleeding a seal into white cloth.
  const points=new Map(),map=[]
  for(let j=0;j<p.count;j++){
   const x=p.getX(j),y=p.getY(j),z=p.getZ(j)
   const key=Math.round(x/pitch)*1048576+Math.round(y/pitch)*1024+Math.round(z/pitch)
   let point=points.get(key)
   if(!point){point=[x,y,z];points.set(key,point)}
   map.push(point)
  }
  const n=index?.count||p.count
  for(let j=0;j<n;j+=3){
   const a=index?index.getX(j):j,b=index?index.getX(j+1):j+1,c=index?index.getX(j+2):j+2
   if(map[a]===map[b]||map[b]===map[c]||map[c]===map[a])continue
   for(const i of [a,b,c]){
    positions.push(...map[i])
    colors.push(color.getX(i),color.getY(i),color.getZ(i))
    indices.push(bone,0,0,0);weights.push(1,0,0,0)
   }
  }
 }
 const geometry=new T.BufferGeometry()
 geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3))
 geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3))
 geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
 geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
 geometry.computeVertexNormals()
 return geometry
}
export function streetDetail(root,pitch){
 const parts=[]
 // Cargo, service lamps and glass keep their live visibility and finish.
 // Start at an unloaded pose and leave all those meshes untouched.
 for(const child of root.children)child.traverseVisible(m=>{
  if(m.isMesh&&!m.isInstancedMesh&&m.geometry.attributes.color&&(m.material.isMeshBasicMaterial||m.material.roughness>.2))parts.push(m)
 })
 if(!parts.length)return ()=>{}
 const key=parts[0].geometry
 if(!library.has(key))library.set(key,reduce(parts,pitch))
 const skin=new T.SkinnedMesh(library.get(key),enamel)
 skin.name='Street detail'
 skin.userData.heroDetail=true
 skin.visible=false
 skin.castShadow=skin.receiveShadow=true
 skin.bind(new T.Skeleton(parts,parts.map(()=>new T.Matrix4())),new T.Matrix4())
 // Covers a complete stride or wave without re-skinning the CPU bounds.
 skin.boundingSphere=new T.Sphere(new T.Vector3(0,.95,0),1.6)
 root.add(skin)
 return distance=>{
  const far=distance>(skin.visible?11:13)
  if(far===skin.visible)return
  skin.visible=far
  for(const part of parts)part.visible=!far
 }
}
