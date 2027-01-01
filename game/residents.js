import {streetDetail} from './rig-lod.js'
// Match the pilot's EVA rig. Positions, footsteps and work belong to the
// simulation, not a cutscene. Pool suits only for the crew within sight.
import * as T from 'three'
import {crewColour} from './crew-day.js'

const {sin,cos,atan2,max,min}=Math
const cube=new T.BoxGeometry(),paint=new T.MeshStandardMaterial({metalness:.29,roughness:.45})
const stripe=new T.CylinderGeometry(.221,.218,.059,16)
function toolbox(){
 const box=new T.InstancedMesh(cube,paint,9),obj=new T.Object3D()
 let i=0
 function rail(x,y,z,w,h,d,c){
  obj.position.set(x,y,z);obj.scale.set(w,h,d);obj.updateMatrix()
  box.setMatrixAt(i,obj.matrix);box.setColorAt(i++,new T.Color(c))
 }
 rail(0,0,0,.265,.25,.472,0x353940)
 rail(0,0,0,.273,.181,.485,0xf6b844)
 rail(0,.153,0,.038,.034,.216,0x353940)
 for(const s of [-1,1]){
  rail(0,.125,.1*s,.032,.076,.023,0x252a31)
  rail(0,.01,.143*s,.282,.245,.042,0x676975)
  rail(-.15,.07,.143*s,.02,.076,.027,0xdbdddf)
 }
 box.name='Field tool case'
 return box
}
export function watchCrew(scene,camera,height,suit){
 const pool=[]
 function technician(){
  const body=suit.clone()
  const detail=streetDetail(body,.044)
  const [,helmet,left,armL,right,armR]=body.children.filter(x=>x.isGroup)
  const limbs=[[1,left,armL],[-1,right,armR]].map(([side,leg,arm])=>{
   const shin=leg.children[0]
   return {side,leg,shin,foot:shin.children[0],arm,fore:arm.children[0]}
  })
  const band=new T.Mesh(stripe,new T.MeshStandardMaterial({emissiveIntensity:.43}))
  band.position.set(.016,.285,0)
  helmet.add(band)
  const tools=toolbox()
  body.add(tools)
  body.name='Habitat • exterior watch'
  scene.add(body)
  let last,phase=0,yaw=0,walk=0,bend=0,prev,greet=-30
  function pose(p,o,ship){
   const t=o.t,q=o.watch.elapsed
   const dt=prev===p?min(.2,max(0,t-last)):.2
   if(prev!==p){yaw=p.yaw;phase=p.stride;walk=p.walk;bend=0;greet=-30}
   prev=p;last=t
   // Interrupt the inspection pose, never the scheduled task or route.
   // Walkers follow with their helmets while a stationary technician
   // sets the tools down and turns from the waist. A storm has priority.
   const turn=ship?atan2(ship.z-p.z,p.x-ship.x)-p.yaw:0
   const watch=ship?ship.attention:0
   const face=p.yaw+watch*(p.walk?.21:1)*atan2(sin(turn),cos(turn))
   yaw+=atan2(sin(face-yaw),cos(face-yaw))*min(1,dt*8)
   walk+=(p.walk-walk)*min(1,dt*10)
   const work=!p.task&&p.checks&&p.until>t&&p.status!=='Starting rounds'
   bend+=(Number(!!work)*(1-watch)-bend)*min(1,dt*4)
   // Interpolate the last collision-tested step. Extrapolating the
   // next one cuts across a machine when a route turns.
   const blend=p.walk*max(0,1-q*10)
   const x=p.x+((p.fromX??p.x)-p.x)*blend,z=p.z+((p.fromZ??p.z)-p.z)*blend
   phase+=max(0,p.stride-phase)*min(1,dt*16)
   const swing=sin(phase),lean=.073*walk+.218*bend
   const ground=height(x,z),rise=.164-.052*walk*swing*swing-.145*bend
   const sway=.012*(1-walk)*sin(1.8*t+p.role)
   body.position.set(x+sway*sin(yaw),ground+rise,z+sway*cos(yaw))
   body.rotation.set(.029*swing*walk,yaw,lean,'YXZ')
   const c=camera.position
   detail(c.distanceTo(body.position)/(camera.zoom||1))
   const toward=atan2(c.z-p.z,p.x-c.x)-yaw
   const angle=atan2(sin(toward),cos(toward))
   const near=(c.x-p.x)**2+(c.z-p.z)**2<4.9**2&&Math.abs(c.y-ground)<3.2&&Math.abs(angle)<1.19
   if(near&&t-greet>24&&walk>.65)greet=t
   const wave=(1-watch)*max(0,min(1,(t-greet)*3.5,(1.8-t+greet)*3.5))
   const bearing=turn+p.yaw-yaw
   const pitch=ship?min(.94,max(-.2,atan2(ship.y-ground-1.63,Math.hypot(ship.x-x,ship.z-z)))):0
   helmet.rotation.set(0,(1-watch)*(near?.49*angle:.17*sin(1.4*t+p.role))+
    watch*max(-.82,min(.82,atan2(sin(bearing),cos(bearing)))),
    .34*bend+.048*sin(t*2)*(1-watch)-pitch*watch)
   band.material.color.setHex(crewColour(p));band.material.emissive.copy(band.material.color)
   const carry=(p.role===1||p.role===3||p.role===0&&p.task==='return')&&!p.inside
   tools.visible=carry
   tools.position.set(-.429-.16*bend+.092*watch,.999-.04*bend-.126*watch,.018)
   tools.rotation.z=-lean
   for(const {side,leg,shin,foot,arm,fore} of limbs){
    // Two links, .46 m thigh and .44 m shin, match the player's stride.
    const sweep=side*swing*walk,forward=.344*sweep
    const lift=.164*max(0,-side*cos(phase))**2*walk
    const lateral=leg.position.z
    const dh=height(x+cos(yaw)*forward+sin(yaw)*lateral,z-sin(yaw)*forward+cos(yaw)*lateral)-ground
    const down=max(.37,min(.899,.88+rise-.157-dh-lift))
    const knee=Math.acos(max(-1,min(1,(forward**2+down**2-.46**2-.44**2)/(.92*.44))))
    const thigh=atan2(forward,down)-atan2(.44*sin(knee),.46+.44*cos(knee))
    leg.rotation.set(-side*.038,0,thigh-lean)
    shin.rotation.z=knee
    foot.rotation.z=-thigh-knee+lift*.74
    arm.rotation.set(-side*.14,0,carry?-.53:.07-.43*sweep-bend*(.64+.22*side*sin(t*4)))
    fore.rotation.z=carry?-.99:-.43-.21*walk-bend*.67
    if(side===-1&&!p.walk){
     // Raise the free glove to the visor at ignition.
     arm.rotation.z+=watch*(-1.53-arm.rotation.z)
     fore.rotation.z+=watch*(-1.09-fore.rotation.z)
    }
    if(!carry&&side===-1){
     arm.rotation.z-=wave*1.91
     fore.rotation.z-=wave*(.39+.25*sin(9*t))
    }
   }
   body.visible=true
  }
  return {body,pose}
 }
 return o=>{
  let used=0
  const c=camera.position
  let ship
  if(o?.watch?.people?.length&&!o.storm?.recall)for(const b of o.layout?.items||[]){
   const a=b.ship,f=a?.flight
   if(!a||a.practice)continue
   if(f?.phase==='ascent'&&f.alt<480||a.countdown!=null&&a.countdown<1.25){
    const lift=f?.alt??0
    ship={x:b.x+(f?.x||0),z:b.z+(f?.z||0),y:height(b.x,b.z)+4.8+lift,
     attention:min(1,1.25-(a.countdown||0),(480-lift)/260)}
    break
   }
  }
  for(const p of o?.watch?.people||[]){
   if(p.inside||p.ride||(p.x-c.x)**2+(p.z-c.z)**2>49*49||Math.abs(c.y-height(p.x,p.z))>25)continue
   const tech=pool[used]??=technician()
   tech.pose(p,o,ship)
   used++
  }
  for(let i=used;i<pool.length;i++)pool[i].body.visible=false
 }
}
