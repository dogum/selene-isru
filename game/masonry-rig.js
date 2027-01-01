// The stacker occupies exactly the warehouse foundation and keeps its ports.
// A fixed gantry straddles a changing pile. Mass is drawn on a logarithmic
// scale so both a first pour and a long-running foundry stay readable.
import * as T from 'three'
import {weld} from './frontier.js'

const dark=0x37404a,steel=0x9d9c91,gold=0xe48a35,white=0xdbd8c6,edge=0x20242c
const block=[0x73675c,0x887969,0x716964,0x827463]
export const stacked=b=>b.kind==='warehouse'&&(!!b.overflow?.stack||b.released?.slag>0)
export function stacker(){
 const root=new T.Group(),{box,strut,finish}=weld(root)
 box(dark,[0,.116,0],[3.93,.232,3.93])
 box(edge,[0,.24,0],[3.75,.06,3.75])
 for(const s of [-1,1]){
  const x=s*1.78
  box(steel,[x,.47,0],[.15,.54,3.74])
  box(dark,[0,.4,x],[3.46,.31,.152])
  box(gold,[0,.551,x],[3.46,.055,.17])
  for(const t of [-1,1]){
   box(dark,[x,.5,t*1.78],[.27,.74,.27])
   box(white,[x,.78,t*1.78],[.28,.094,.28])
   strut(steel,[x,.33,t*1.52],[x,2.3,0],.078)
   strut(dark,[x,.33,t*1.52],[x,1.14,0],.055)
  }
  box(dark,[x,2.57,0],[.25,4.7,.36])
  box(white,[x,2.83,0],[.26,3.96,.17])
  for(let i=0;i<=12;i++)box(i%3?steel:gold,[x,1+i*.3,.19],[i%3?.13:.26,.054,.042])
  box(gold,[x,4.67,0],[.36,.57,.58])
  strut(steel,[x,3.71,0],[x*.54,4.68,0],.073)
 }
 box(steel,[0,4.73,0],[3.73,.31,.49])
 box(edge,[0,4.81,0],[3.52,.091,.51])
 box(white,[.23,4.8,0],[1.29,.51,.81])
 box(gold,[0,4.48,0],[.78,.19,.72])
 box(edge,[0,4.32,0],[.57,.16,.51])
 for(let i=0;i<5;i++)box(dark,[.21+i*.112,4.81,.41],[.071,.25,.042])
 finish()
 return root
}
function heap(){
 // Irregular nested contours keep the broken clinker silhouette stable
 // when adding a few kilograms or orbiting the camera.
 const p=[],c=[],rim=[],g=new T.BufferGeometry(),n=23
 const shade=new T.Color()
 for(let i=0;i<=7;i++){
  const r=1-i/7
  const row=[]
  for(let j=0;j<n;j++){
   const a=j*Math.PI*2/n+.103*i,d=r*(.91+.062*Math.sin(j*7+i*4)+.036*Math.cos(j*3+i*6))
   const peak=1-r**1.63+r*(1-r)*(.19*Math.sin(13*j+i*3)+.18*Math.cos(j*1.3+i*2.5))
   row.push([d*Math.cos(a)+.137*(1-r),peak,d*Math.sin(a)-.093*(1-r)])
  }
  rim.push(row)
 }
 function tri(a,b,d,i){
  p.push(...a,...b,...d)
  shade.setHex(block[i%4]).multiplyScalar(.75+.21*Math.sin(i*9))
  for(let k=0;k<3;k++)c.push(shade.r,shade.g,shade.b)
 }
 for(let i=1;i<rim.length;i++)for(let j=0;j<n;j++){
  const k=(j+1)%n,a=rim[i-1],b=rim[i]
  tri(a[j],b[j],a[k],i*17+j)
  if(i<7)tri(b[j],b[k],a[k],i*5+j+1)
 }
 // Scatter broken clinker across the contours. Each fragment is rooted
 // in a triangle of the pile and shares the same draw and scale.
 for(let i=1;i<7;i++)for(let j=0;j<n;j++){
  const seed=i*n+j
  if(Math.sin(seed*8.11)>.35)continue
  const [x,y,z]=rim[i][j],r=.048+.029*Math.sin(seed*23.4)
  const t=[x+.33*r,y+.86*r,z+.12*r],u=[x,y-.7*r,z]
  const ring=Array.from({length:5},(_,k)=>{
   const a=k*Math.PI*.4+seed
   return [x+Math.cos(a)*r,y+.24*r*Math.sin(3*k),z+.92*Math.sin(a)*r]
  })
  for(let k=0;k<5;k++){
   const a=ring[k],b=ring[(k+1)%5]
   tri(a,t,b,seed+k);tri(b,u,a,seed+5+k)
  }
 }
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.computeVertexNormals()
 return new T.Mesh(g,new T.MeshStandardMaterial({vertexColors:true,roughness:.99,metalness:.18}))
}

function shield(cover){
 const root=new T.Group(),{box,strut,finish}=weld(root)
 if(cover){
  // Leave the moving dish and the mast clear. The two supports at
  // the front frame the entry while the back pair straddle the tank.
  for(const x of [-3.51,1.36]){
   for(const z of [-3.61,.86]){
    box(dark,[x,2.58,z],[.138,5.16,.147])
    box(steel,[x,.12,z],[.37,.24,.36])
    strut(steel,[x,4.32,z],[x+Math.sign(-x)*.56,5.16,z],.061)
   }
   box(dark,[x,5.13,-1.38],[.19,.21,4.7])
  }
  for(const z of [-3.58,.81]){
   box(steel,[-1.08,5.19,z],[5.06,.21,.173])
   box(gold,[-1.08,5.19,z],[3.67,.083,.183])
  }
  for(let i=0;i<5;i++)for(let j=0;j<5;j++){
   // Cable chase along the west edge leaves the antenna exposed.
   const x=-2.04+.734*i,z=-3.142+j*.88
   box(block[(i+j*3)%4],[x,5.345,z],[.712,.193,.86])
   if(j===0||j===4)box(white,[x,5.387,z+(j===0?-.43:.43)],[.512,.076,.019])
  }
 }else{
  // Staggered courses below the two end windows, with an uninterrupted
  // rear face. All hard points stay inside the original habitat collider.
  for(const s of [-1,1]){
   box(dark,[s*4.45,.127,-1],[.68,.25,5.95])
   box(steel,[s*4.45,1.63,-1],[.661,.14,5.97])
   box(gold,[s*4.45,1.63,1.992],[.63,.118,.039])
   for(let i=0;i<4;i++)for(let j=0;j<6;j++)
    box(block[(i*3+j)%4],[s*4.45,.412+i*.33,-3.42+j*.96+(i%2)*.14],[.592,.314,.94])
  }
  box(dark,[0,.106,-3.98],[8.31,.21,.61])
  for(let i=0;i<5;i++)for(let j=0;j<8;j++)
   box(block[(i+j)%4],[-3.56+j+.12*(i%2),.382+i*.345,-3.98],[.982,.327,.563])
  box(steel,[0,1.986,-3.98],[8.3,.106,.621])
 }
 finish()
 return root.children[0]
}

// One terrain-draped mesh for the entire paved network. Eliminate duplicate
// tiles at intersections and resample only when the civil surface changes.
function pavement(roads,h){
 const p=[],c=[],used=new Set(),shade=new T.Color()
 function quad(x,z,w,d,color,lift){
  const y=(a,b)=>[a,h(a,b)+lift,b]
  const a=y(x,z),b=y(x+w,z),e=y(x,z+d),f=y(x+w,z+d)
  p.push(...a,...e,...b,...b,...e,...f)
  shade.setHex(color)
  for(let i=0;i<6;i++)c.push(shade.r,shade.g,shade.b)
 }
 for(const r of roads){
  if(!r.paved)continue
  const [a,b]=r.track,ew=a.z===b.z
  for(let i=0;i<12;i++)for(let j=-2;j<2;j++){
   const x=a.x+(ew?i:j),z=a.z+(ew?j:i),key=x+','+z
   if(used.has(key))continue
   used.add(key)
   quad(x+.012,z+.012,.976,.976,(i+j)%2?0x4d4a48:0x57524d,.033)
   if((j===-2||j===1)&&i%3!==2){
    const l=j===-2?.1:.815
    quad(x+(ew?.024:l),z+(ew?l:.024),ew?.952:.085,ew?.085:.952,gold,.047)
   }
  }
 }
 const g=new T.BufferGeometry()
 g.setAttribute('position',new T.Float32BufferAttribute(p,3))
 g.setAttribute('color',new T.Float32BufferAttribute(c,3))
 g.computeVertexNormals()
 return g
}
// All new hardware remains within the building envelope. Each fixture is
// shared across every site. None needs extra draw calls before installation.
function refugeRoof(){
 const root=new T.Group(),{box,strut,finish}=weld(root)
 // The overhead storm berth spans the central fuselage. A separate brick
 // roof fits beneath the regolith trays and doesn't foul the dish.
 for(const s of [-1,1]){
  const x=-.72+s*.79
  box(steel,[x,4.99,-1.27],[.085,1.03,.085])
  strut(dark,[x,4.39,-2.13],[x,5.48,-1.77],.055)
  strut(dark,[x,4.47,-.44],[x,5.48,-.76],.055)
  box(steel,[x,5.55,-1.27],[.103,.223,1.86])
  box(gold,[-.72,5.56,-1.27+s*.81],[1.58,.21,.07])
 }
 box(dark,[-.72,5.48,-1.27],[1.56,.09,1.61])
 for(let i=0;i<4;i++)for(let j=0;j<4;j++){
  const x=-1.28+.373*i,z=-1.84+.378*j
  box(block[(3*i+j)%4],[x,5.59,z],[.369,.15,.374])
  if(!j||j===3)box(white,[x,5.637,z],[.053,.077,.39])
 }
 finish()
 return root.children[0]
}
function skirt(berm){
 const root=new T.Group(),{box,finish}=weld(root)
 for(let i=0;i<48;i++){
  const a=i*Math.PI/24,u=Math.cos(a),v=Math.sin(a),rot=[0,-a,0]
  if(v>.82)continue
  if(berm){
   const r=Math.min(6.47,v<0?-5.61/v:7)
   box(dark,[r*u,.18,r*v-2.09],[.53,.33,.858],rot)
   box(block[i%4],[r*u,.47,r*v-2.09],[.49,.36,.84],rot)
   box(i%8?block[(i+1)%4]:gold,[r*u,.703,r*v-2.09],[.31,.139,.835],rot)
  }else{
   // Skirt the nozzles and close the deck rim. The forward freight
   // gangway, radial footings and port lights remain uncovered.
   box(steel,[5.785*u,.311,5.785*v-2.09],[.115,.642,.756],rot)
   box(i%4?white:gold,[5.788*u,.634,5.788*v-2.09],[.154,.052,.736],rot)
   box(dark,[5.774*u,.066,5.774*v-2.09],[.23,.132,.76],rot)
  }
 }
 finish()
 return root.children[0]
}

export function masonryRig(layer,batch,h){
 let pile,chips,wall,cover,path,civil,revision,roof,sealed,berm
 const matrix=new T.Matrix4(),scale=new T.Vector3(),discharges=new WeakMap()
 function build(name,m){return batch(layer,name,m.geometry,m.material)}
 return (items,o)=>{
  for(const {b,stacked,matrix:pose} of items){
   if(stacked){
    const kg=(b.storage.slag||0)+(b.released?.slag||0)
    if(kg>0){
     pile??=build('Foundry slag',heap())
     const y=Math.min(3.84,Math.log1p(kg/36)*.47),d=Math.min(1.685,.61+y*.76)
     pile.push(matrix.makeScale(d,y,d).setPosition(0,.263,0).premultiply(pose))
     // Ballistic fragments only on a real discharge. Keep the stream
     // within the stacker sills and stop at the top of the current pile.
     if(b.overflow.stack&&o.t-b.lastStack<2.6){
      chips??=batch(layer,'Clinker stream',new T.DodecahedronGeometry(1),new T.MeshStandardMaterial({color:0x938370,roughness:.94}),false)
      let drops=discharges.get(b)
      if(!drops){drops=[];discharges.set(b,drops)}
      if(drops.at(-1)!==b.lastStack)drops.push(b.lastStack)
      while(drops.length>6||drops[0]<o.t-2.6)drops.shift()
      for(const t of drops)for(let i=0;i<8;i++){
       const age=o.t-t-i*.054
       if(age<0)break
       const at=4.25-.81*age*age
       if(at<y+.26)continue
       const size=.056+.024*Math.sin(i*11)
       matrix.makeRotationY(i+age*3).scale(scale.set(size*1.4,size,size))
       chips.push(matrix.setPosition(.26*Math.sin(i*12),at,.23*Math.sin(i*7)).premultiply(pose))
      }
     }
    }
   }
   if(b.soilRoof)(roof??=build('Storm refuge',refugeRoof())).push(pose)
   if(b.sealedPad)(sealed??=build('Sealed flight deck',skirt(false))).push(pose)
   if(b.berm)(berm??=build('Blast berm',skirt(true))).push(pose)
   if(b.masonry?.wall)(wall??=build('Slag wall',shield(false))).push(pose)
   if(b.masonry?.cover)(cover??=build('Slag cover',shield(true))).push(pose)
  }
  pile?.finish();chips?.finish();wall?.finish();cover?.finish()
  roof?.finish();sealed?.finish();berm?.finish()
  const next=o?.civil
  if(civil===next&&revision===next?.rev)return
  civil=next;revision=next?.rev
  if(!next?.roads?.some(r=>r.paved)){if(path)path.visible=false;return}
  if(!path){
   path=new T.Mesh(undefined,new T.MeshStandardMaterial({vertexColors:true,roughness:.9}))
   path.receiveShadow=true
   path.name='Brick road'
   layer.add(path)
  }
  path.geometry.dispose()
  path.geometry=pavement(next.roads,h)
  path.visible=true
 }
}
