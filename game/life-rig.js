// A pressure tunnel over three rails of greens. Bulkheads, cable trays and
// the folded radiator share the colony's welded finish. The leaves are one
// independently scaled mesh so neighbouring crops can be at different ages.
import * as T from 'three'
import {weld} from './frontier.js'

export function makeGarden(){
 const root=new T.Group(),plants=new T.Group()
 const {box,strut,finish}=weld(root)
 const ivory=0xe7e5d7,alloy=0x878d98,coal=0x222933,gold=0xe39031,pine=0x14746c
 const base=1.24,r=2.36,span=3.22
 box(coal,[0,.36,0],[6.76,.32,4.93])
 box(ivory,[0,.84,0],[6.62,.73,4.8])
 box(coal,[0,1.18,0],[6.64,.14,4.83])
 for(const s of [-1,1]){
  const z=s*2.445
  box(pine,[0,1,z],[6.62,.124,.1])
  box(alloy,[0,.57,z],[6.68,.05,.074])
  for(const a of [-1,1]){
   const x=3.08*a
   strut(coal,[x,0,s*2.16],[x,.22,s*2.16],.28)
   box(gold,[x,.78,z],[.26,.69,.17])
  }
  for(let i=-4;i<=4;i++)box(alloy,[i*.641,.762,z],[.034,.29,.031])
  // Supply manifold and protected service socket.
  box(coal,[1.5*s,.735,z],[1.16,.37,.17])
  for(let i=0;i<3;i++){
   const x=1.5*s+.33*(i-1)
   strut(i===1?pine:ivory,[x,.74,z],[x,.74,z+s*.14],.096)
  }
  box(coal,[s*3.27,1.61,0],[.21,2.3,1.38])
  box(ivory,[s*3.38,1.61,0],[.12,2.14,1.2])
  box(gold,[s*3.46,1.32,0],[.069,.15,1.21])
  strut(coal,[s*3.43,2,0],[s*3.49,2,0],.39,false,16)
  strut(0x295466,[s*3.45,2,0],[s*3.5,2,0],.303,false,16)
  box(alloy,[s*3.32,.34,0],[.42,.124,1.48])
 }
 const point=(x,i)=>[x,base+r*Math.sin(i*Math.PI/12),r*Math.cos(i*Math.PI/12)]
 for(let j=-3;j<=3;j++){
  const x=j*span/3,end=Math.abs(j)===3
  for(let i=0;i<12;i++){
   strut(end?ivory:alloy,point(x,i),point(x,i+1),end?.087:.042,false,6)
  }
  for(const s of [-1,1])box(gold,[x,base+.014,s*r],[.149,.201,.18])
 }
 for(const i of [1,4,6,8,11])strut(ivory,point(-span,i),point(span,i),i===6?.107:.044)
 for(const s of [-1,1]){
  box(coal,[0,2.88,1.34*s],[6.37,.096,.191])
  box(0xe2ffe9,[0,2.827,1.34*s],[6.19,.024,.127],null,true)
 }
 const leaves=weld(plants)
 for(const j of [-1,0,1]){
  const z=j*1.31
  box(pine,[0,1.409,z],[6.27,.32,.96])
  box(coal,[0,1.578,z],[6.14,.051,.83])
  for(const side of [-1,1])box(ivory,[0,1.563,z+side*.47],[6.33,.09,.092])
  for(let i=0;i<10;i++){
   const x=(i-4.5)*.595,k=(i+2*j+3)%4
   for(let c=0;c<4;c++){
    const a=c*Math.PI/2+k*.67,tilt=.52+.27*(c%2)
    const g=new T.OctahedronGeometry(1).scale(.137,.366+.04*k,.082)
    g.translate(0,.347,0).rotateZ(tilt).rotateY(a)
    leaves.add(g,[0x5b992e,0xbada52,0x72b744,0x4d9841][(k+c)%4],[x,0,z])
   }
  }
 }
 finish()
 root.children[1].name='Garden lamps'
 leaves.finish()
 plants.position.y=1.576;plants.name='Hydroponic leaves'
 root.add(plants)
 const shell=new T.CylinderGeometry(r,r,2*span,12,1,false,0,Math.PI)
 const film=new T.MeshPhongMaterial({color:0x8ec4c6,specular:0x9dbad1,shininess:46,
  transparent:true,opacity:.18,depthWrite:false})
 const canopy=new T.Mesh(shell,film)
 canopy.rotation.z=Math.PI/2;canopy.position.y=base
 root.add(canopy)
 return root
}

// Two sets of pleated night screens fit inside Kepler's four existing
// observation window frames. The cabin lights stay warm behind the folds.
export function berthScreens(root){
 for(const pair of [0,1]){
  const g=new T.Group(),{box,finish}=weld(g)
  g.name='Bunk screens '+pair
  g.position.y=3.139;g.visible=false
  for(let i=0;i<2;i++){
   const x=-.17+.84*(2*pair+i)
   box(0x343a43,[x,-.42,2.248],[.736,.84,.014])
   for(let j=0;j<10;j++){
    box(j%2?0xb89b76:0x8b7461,[x,-.046-j*.08,2.263],[.721,.079,.013],[j%2?.23:-.23,0,0])
   }
   box(0x283541,[x,-.824,2.27],[.731,.048,.024])
   box(0xf5b36e,[x,-.826,2.284],[.217,.012,.009],null,true)
  }
  finish()
  g.children[0].castShadow=false
  root.add(g)
 }
}
