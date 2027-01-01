import * as T from 'three'
import {weld} from './frontier.js'
import {smooth} from './arrival-rig.js'

const {PI,sin,cos,min,max}=Math,rad=PI/180
const steel=0x717b86,paint=0x373d45,dark=0x10151b,rubber=0x07090c,white=0xc4c8c2
const gold=0xc68b41,lime=0x95ebcf,ice=0x91dfef,orange=0xffb447

// Forward glazing. The frame is 1 m from the eye. The seal, inner and
// outer retaining rings, glareshield and faceted console have real depth.
function glazing(root){
 const {box:B,strut:S,finish}=weld(root)
 const sides=[-1,1]
 for(const k of sides){
  const rail=(off,y,z,w,h,c)=>{
   S(c,[k*(.955+off),y,z],[k*(.889+off),y+h,z],w)
  }
  // Vertical mullion with a wired handhold.
  rail(0,-.64,-1,.074,1.25,steel)
  rail(-.028,-.64,-.982,.051,1.25,paint)
  rail(-.065,-.64,-1.033,.023,1.25,rubber)
  rail(-.093,-.64,-1.054,.01,1.25,gold)
  rail(-.102,-.64,-1.067,.007,1.25,steel)
  rail(.032,-.64,-.976,.021,1.25,dark)
  B(paint,[k*1.078,0,-1.008],[.304,1.36,.12],[0,0,k*.053])
  for(let i=0;i<16;i++){
   const y=-.56+.078*i,x=.948-(y+.6)*.053
   S(i%3?steel:dark,[k*x,y,-.913],[k*x,y,-.899],.008,false,6)
  }
  for(const y of [-.198,.154]){
   B(dark,[k*.862,y,-.914],[.064,.058,.08])
   S(steel,[k*.862,y,-.914],[k*.78,y,-.819],.015)
  }
  S(rubber,[k*.78,-.198,-.819],[k*.78,.154,-.819],.019)
  for(let i=0;i<3;i++)S(gold,[k*.78,-.18+i*.15,-.819],[k*.78,-.163+i*.15,-.819],.02)
  // Corner braces leave an uninterrupted horizon.
  for(const j of sides){
   const low=j<0?.121:.022
   const bar=(ofs,z,r,c)=>S(c,[k*(.618+ofs),j*(.622-low),z],[k*(.924+ofs),j*(.33-low),z],r)
   bar(0,-1.02,.061,steel);bar(-.031,-1.04,.036,dark)
   bar(-.065,-1.05,.014,gold);bar(.017,-.993,.055,paint)
   B(paint,[k*.907,j*(.616-low),-1.06],[.517,.292,.09],[0,0,-k*j*.74])
  }
  // Ignition guards, analogue selectors and grouped annunciator lamps.
  B(paint,[k*.735,-.452,-.839],[.529,.234,.139],[-.364,0,0])
  B(dark,[k*.679,-.411,-.749],[.378,.195,.027],[-.364,0,0])
  for(let i=0;i<4;i++){
   const x=k*(.533+.072*i)
   B(steel,[x,-.395,-.726],[.05,.085,.011],[-.364,0,0])
   S(dark,[x,-.384,-.743],[x,-.382,-.699],.018)
   S(white,[x,-.382,-.699],[x,-.363,-.678],.009)
   B([ice,orange,lime,paint][i],[x,-.341,-.746],[.035,.009,.008],null,true)
   for(let j=0;j<3;j++)B(j===2?orange:steel,[x,-.428-.014*j,-.69],[.05,.006,.008],null,j===2)
  }
  for(let j=0;j<7;j++){
   B(steel,[k*.674,-.302+j*.008,-.817],[.239,.004,.043])
   B(rubber,[k*.674,-.297+j*.008,-.817],[.239,.004,.031])
  }
  for(let i=0;i<11;i++){
   B(i===2?gold:steel,[k*(.079+.061*i),.548,-.941],[.023,.011,.022])
  }
 }
 B(paint,[0,.64,-1],[1.871,.179,.108])
 B(dark,[0,.548,-1],[1.822,.057,.114])
 B(steel,[0,.52,-1.021],[1.438,.012,.036])
 B(gold,[0,.516,-1.048],[1.438,.006,.022])
 // Deep glare hood around the instrument panel, angled away at the sides.
 B(paint,[0,-.562,-.953],[1.56,.356,.238],[-.41,0,0])
 B(rubber,[0,-.387,-.942],[1.436,.059,.263],[-.149,0,0])
 B(steel,[0,-.386,-.807],[1.387,.018,.017])
 B(dark,[0,-.486,-.742],[1.039,.31,.11],[-.396,0,0])
 for(let i=0;i<26;i++){
  const x=(i-12.5)*.031
  B(steel,[x,-.356,-.936],[.014,.009,.142],[-.104,0,0])
 }
 finish()
 for(const mesh of root.children){
  mesh.castShadow=mesh.receiveShadow=false
  // Give the interior a little diffuse light from the instrument bank.
  if(mesh.material.isMeshStandardMaterial)mesh.material.emissive.setHex(0x080c11)
 }
}

// Close to the surface a thin sheet of dust accelerates out from all four
// engine bells. The only atmospheric effect is the ballistic regolith.
function skirt(scene){
 const n=2240,g=new T.BufferGeometry(),p=new T.BufferAttribute(new Float32Array(n*3),3)
 g.setAttribute('position',p)
 const mat=new T.PointsMaterial({color:0xded5c4,transparent:true,depthWrite:false,size:.047})
 const dust=new T.Points(g,mat)
 dust.name='Selene 01 • wash';dust.frustumCulled=false;scene.add(dust)
 const seed=Array.from({length:n},(_,i)=>[sin(2.4*i),cos(2.4*i),.7+sin(5.6*i)*.47,10+cos(i*.302)*6,(i*.513)%1.9])
 function update(f,h){
  dust.visible=f.agl<27
  if(!dust.visible)return
  dust.position.set(f.x,h(f.x,f.z),f.z)
  mat.opacity=.62*smooth((27-f.agl)/19)
  for(let i=0;i<n;i++){
   const [dx,dz,up,v,offset]=seed[i]
   const age=(f.t+offset)%1.9,r=1.69+age*v
   p.setXYZ(i,dx*r,.076+age*(up-.81*age),dz*r)
  }
  p.needsUpdate=true
 }
 return {update,dust}
}

export function arrivalWindow(scene,camera,height){
 const frame=new T.Group()
 frame.name='SELENE 01 • forward glazing';scene.add(frame);glazing(frame)
 const wash=skirt(scene)
 const marker=new T.Vector3(),position=new T.Vector3()
 const tilt=new T.Quaternion(),spin=new T.Euler()
 function aim(f,down){
  const gl=smooth((f.t-2.5)/7.25)
  // Ease the sight from the horizon towards the selected footprint, then lift
  // the pilot's gaze to the cargo craft during the terminal vertical burn.
  const approach=Math.atan2(f.agl+6.8,max(8,f.z-f.targetZ))
  const look=(1-gl)*.256+gl*(min(1.295,approach)-.451*smooth((27-f.agl)/27))
  const vibe=f.throttle*.003
  tilt.setFromEuler(spin.set(rad*f.roll,0,rad*(f.pitch-90),'ZXY'))
  camera.position.set(f.x,f.alt,f.z)
  if(down){
   camera.position.y+=1.23
   camera.rotation.set(-PI/2,0,0);camera.fov=80
  }else{
   camera.position.add(position.set(0,6.967,-2.38).applyQuaternion(tilt))
   camera.quaternion.copy(tilt)
   // Start with the Earth in the polar window, then settle onto the
   // director. In portrait, keep one freighter in sight during the flare.
   const home=f.site==='connecting-ridge'?max(.23,.637-Math.atan(.27*camera.aspect)):0
   const berth=.694*smooth((1.23-camera.aspect)/.58)*smooth((42-f.agl)/36)
   camera.rotateY(home*(1-gl)+berth)
   camera.rotateX(-look+vibe*sin(41.3*f.t))
   camera.rotateZ(vibe*cos(f.t*27.4))
   camera.fov=62
  }
  camera.updateProjectionMatrix();camera.updateMatrixWorld()
  frame.visible=!down
  if(!down){
   frame.position.copy(camera.position);frame.quaternion.copy(camera.quaternion)
   frame.scale.x=camera.aspect*Math.tan(camera.fov*rad/2)
  }
  wash.update(f,height)
  const {x,z,ground}=f.forecast
  return marker.set(x,ground+.135,z).project(camera)
 }
 return {aim,hide(){frame.visible=wash.dust.visible=false}}
}
