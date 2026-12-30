import {clamp} from './assets.js'

// A vertical camera keeps -Z (the survey map's north) at the top. Span is
// measured across the terrain, so one screen of drag always pans one screen.
export function overview(w){
 const c=w.camera
 let x=0,z=0,span=60,target=span,u=0,v=0
 const edge=()=>w.height.moon?.limit??215
 // Use the actual lens on portrait screens. Leave enough far plane for
 // the deepest basin and a return flight at a large map scale.
 const limit=()=>w.height.moon?Math.min(5000,2.1*edge()/Math.min(1,c.aspect)):Math.min(840,465/Math.min(1,c.aspect))
 const lens=()=>c.aspect<1?54:42
 const focal=()=>1/(2*Math.tan(lens()*Math.PI/360))
 const scale=()=>span/innerHeight
 function center(X,Z,S=span){
  x=clamp(X,-edge(),edge());z=clamp(Z,-edge(),edge())
  span=target=clamp(S,10,limit())
 }
 function pan(dx,dz){
  x=clamp(x+dx*scale(),-edge(),edge())
  z=clamp(z+dz*scale(),-edge(),edge())
 }
 function zoom(amount,px=innerWidth/2,py=innerHeight/2){
  target=clamp(target*Math.exp(amount),10,limit())
  u=(px-innerWidth/2)/innerHeight;v=(py-innerHeight/2)/innerHeight
 }
 function paint(dt,fast){
  target=Math.min(limit(),target)
  if(target!==span){
   const next=fast||Math.abs(target-span)<.001?target:span+(target-span)*(-Math.expm1(-dt*16))
   // A point under the cursor is fixed when camera translation is parallel
   // to its ray. Account for changes in the ground below the new camera.
   const floor=w.height(x,z)
   let d=span-next,X=x,Z=z
   for(let i=0;i<5;i++){
    X=clamp(x+d*u,-edge(),edge());Z=clamp(z+d*v,-edge(),edge())
    d=span-next+(floor-w.height(X,Z))/focal()
   }
   x=X;z=Z;span=next
  }
  c.position.set(x,w.height(x,z)+span*focal(),z)
  c.rotation.set(-Math.PI/2,0,0,'YXZ')
  return lens()
 }
 // Intersect the same deformed terrain used by boots and wheel contacts.
 function ground(px,py){
  const dx=(px-innerWidth/2)/innerHeight/focal(),dz=(py-innerHeight/2)/innerHeight/focal()
  const h=w.height(x,z)+span*focal()
  let lo=0,hi=w.height.moon?span*focal()*2+500:h+80
  for(let i=0;i<(w.height.moon?23:19);i++){
   const t=(lo+hi)/2
   if(h-t>w.height(x+t*dx,z+t*dz))lo=t
   else hi=t
  }
  return {x:x+hi*dx,z:z+hi*dz}
 }
 return {center,pan,zoom,paint,ground,get span(){return span},get centerPoint(){return [x,z]}}
}
