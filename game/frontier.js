import {revealed} from './scenery.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {ridge,terminal} from './ridge.js'
const V=T.Vector3,P=Math.PI
const white=0xd8d5c9,dark=0x222831,steel=0x909498,gold=0xdf8521,foil=0xab7838
// Batch rigid hardware by finish, keeping the antenna on a separate bearing.
export function weld(root){
 const groups=[[],[]]
 function add(g,color,at,rot,lit=false){
  if(!g.index)g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i))
  if(rot)g.applyQuaternion(rot.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot)))
  g.translate(...at)
  const c=new T.Color(color),n=g.attributes.normal,col=[]
  for(let i=0;i<n.count;i++){
   let k=lit?1:.87+.13*n.getY(i)
   col.push(c.r*k,c.g*k,c.b*k)
  }
  g.setAttribute('color',new T.Float32BufferAttribute(col,3));groups[+lit].push(g)
 }
 const box=(color,at,size,rot,lit)=>add(new T.BoxGeometry(...size),color,at,rot,lit)
 function strut(color,a,b,r,lit=false,n=10){
  const p=new V(...a),v=new V(...b).sub(p)
  add(new T.CylinderGeometry(r,r,v.length(),n),color,p.addScaledVector(v,.5).toArray(),new T.Quaternion().setFromUnitVectors(new V(0,1,0),v.normalize()),lit)
 }
 function finish(){
  groups.forEach((list,i)=>{
   if(!list.length)return
   const mat=i?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):new T.MeshStandardMaterial({vertexColors:true,roughness:.57,metalness:.33})
   const mesh=new T.Mesh(mergeGeometries(list),mat)
   mesh.castShadow=mesh.receiveShadow=!i
   root.add(mesh);list.forEach(g=>g.dispose())
  })
 }
 return {box,add,strut,finish}
}
export function frontier(scene,h){
 const root=new T.Group(),dish=new T.Group(),fixed=weld(root)
 scene.add(root);root.visible=false
 for(const [i,site] of ridge.entries()){
  const {x,z}=site,y=h(x,z),Y=y+(i?5.2:6.35),{strut:S,box:B}=fixed
  for(let j=0;j<4;j++){
   const a=j*P/2+.13,u=x+Math.cos(a)*(i?1.25:2),v=z+Math.sin(a)*(i?1.25:2),g=h(u,v)
   S(dark,[u,g-.22,v],[u,g+.13,v],.37)
   S(steel,[u,g+.13,v],[u,y+1.08,v],.105)
   S(gold,[u,y+1.08,v],[x,y+3.6,z],.119)
   S(steel,[u,y+.88,v],[x,y+1,z],.115)
   S(white,[x+.42*Math.cos(a),y+1,z+.42*Math.sin(a)],[x+.42*Math.cos(a),Y,z+.42*Math.sin(a)],.063)
  }
  S(steel,[x,y-.45,z],[x,Y,z],.31)
  for(let j=0;j<10;j++){
   const t=y+1+j*.37
   S(j%3?dark:gold,[x,t,z],[x,t+.13,z],.43)
  }
  B(white,[x,y+1.42,z],[1.46,1.42,1.36])
  for(let j=0;j<6;j++)B(dark,[x,y+1.17+j*.113,z+.695],[1.13,.062,.04])
  if(i){
   // Charging gate with tilted blue cell strings and exposed rear truss.
   for(let s of [-1,1]){
    S(steel,[x,Y,z],[x+s*4.7,Y,z],.115)
    S(gold,[x,Y-1.35,z],[x+s*3.4,Y,z],.081)
    for(let k=0;k<4;k++){
     let u=x+s*(.9+1.096*k)
     B(white,[u,Y,z],[1.09,3.54,.12],[.28,0,0])
     for(let j=0;j<12;j++){
      let d=(j-5.5)*.284
      B(j%2?0x253553:0x1e2a46,[u,Y+d*.961-.023,z+.084+d*.276],[1.034,.275,.031],[.28,0,0])
     }
    }
   }
   S(steel,[x,Y,z],[x,Y+3,z],.053)
   S(0xffb034,[x,Y+3,z],[x,Y+3.36,z],.13,true)
   B(foil,[x,y+.61,z+1.02],[1.61,1.13,.61])
   for(let j=0;j<5;j++)B(0x76efda,[x-.58+j*.29,y+.79,z+1.35],[.212,.078,.041],null,true)
  }else{
   const a=terminal.x,b=terminal.z,t=h(a,b)
   S(dark,[a,t-.1,b],[a,t+1.2,b],.119)
   B(white,[a,t+1.03,b],[.98,.7,.48])
   B(dark,[a,t+1.06,b+.25],[.86,.51,.039])
   for(let j=0;j<7;j++)B(0xffbb4e,[a-.31+j*.104,t+1.16,b+.28],[.062,.084,.018],null,true)
   S(gold,[a,t+1,b],[x,y+1,z],.051)
   S(dark,[x,Y-.5,z],[x,Y+.6,z],.71)
   dish.position.set(x,Y+1.36,z);root.add(dish)
   const d=weld(dish)
   // Parabolic petals facing local +Z, segmented rim and tripod feed.
   const point=(a,r)=>[Math.sin(a)*r,Math.cos(a)*r,r*r*.083]
   for(let j=0;j<32;j++){
    let a=j*P/16,dt=P/16
    const petal=new T.LatheGeometry(Array.from({length:12},(_,n)=>new T.Vector2(n*.43+.12,(n*.43+.12)**2*.083)),3,a+.002,dt-.004)
    petal.rotateX(P/2)
    d.add(petal,j%4?white:0xbdbdb8,[0,0,0])
    d.strut(steel,point(a,4.85),point(a+dt,4.85),.065)
    d.strut(dark,point(a,.46),point(a,4.8),.028)
    if(j%8===0)d.strut(steel,point(a,4.73),[0,0,3.52],.052)
   }
   d.strut(foil,[0,0,3.22],[0,0,3.84],.39)
   d.strut(0xff833b,[0,0,3.84],[0,0,4.05],.134,true)
   d.finish();dish.children[0].material.side=T.DoubleSide
  }
 }
 fixed.finish()
 return (o,now)=>{
  root.visible=!!o?.crew&&revealed(scene,'expedition')
  if(!root.visible)return
  dish.rotation.set(o.field?.payload!=null?-.18:-.49,o.field?.payload!=null?1.08:.48+.14*Math.sin(now*.15),0,'YXZ')
 }
}
