// The pair outside each pressurised home share the existing EVA skeleton.
// Only suit up the inspection team within walking distance of the camera.
// Their route stays inside the footprint, on either side of the stairs.
export function watchCrew(scene,camera,height,suit){
 const pool=[]
 function technician(){
  const body=suit.clone()
  const [,helmet,left,armL,right,armR]=body.children.filter(x=>x.isGroup)
  const limbs=[[1,left,armL],[-1,right,armR]].map(([side,leg,arm])=>
   ({side,leg,shin:leg.children[0],arm,fore:arm.children[0]}))
  body.name='Habitat • exterior watch'
  scene.add(body)
  const pose=(home,side,t)=>{
   const phase=t*.52+side*1.95
   const pace=Math.sin(phase),step=Math.sin(3.95*t+side)*pace
   const u=side<0?-4.02-1.04*Math.cos(phase):2.84-1.74*Math.cos(phase)
   const y=home.yaw||0,c=Math.cos(y),s=Math.sin(y),v=3.43
   const x=home.x+c*u+s*v,z=home.z-s*u+c*v
   const stop=Math.max(0,1-2.5*Math.abs(pace))
   body.position.set(x,height(x,z)+.164+.048*Math.abs(step),z)
   // Local forward is -X. Face the piping for the wrist check.
   body.rotation.set(0,y-Math.PI*.5*(1+Math.tanh(5*pace)),.068*stop)
   helmet.rotation.set(0,.24*Math.sin(1.4*t),.39*stop)
   for(const {side,leg,shin,arm,fore} of limbs){
    leg.rotation.z=side*step*.45
    shin.rotation.z=Math.max(0,-side*Math.cos(t*3.95+side))*.42*Math.abs(pace)
    arm.rotation.set(-side*.102,0,-.07-side*step*.31-stop*.59)
    fore.rotation.z=-.34-stop*.69
   }
   body.visible=true
  }
  return {body,pose}
 }
 return o=>{
  let used=0
  if(o?.moon)for(const b of o.layout.items){
   if(b.kind!=='home'||b.off)continue
   const c=camera.position
   if((b.x-c.x)**2+(b.z-c.z)**2>28*28||Math.abs(c.y-height(b.x,b.z))>16)continue
   for(const side of [-1,1]){
    const tech=pool[used]??=technician()
    tech.pose(b,side,o.t)
    used++
   }
  }
  for(let i=used;i<pool.length;i++)pool[i].body.visible=false
 }
}
