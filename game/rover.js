import {hits,top,crosses} from './shapes.js'
import {north} from './depot.js'
import {depot} from './fleet.js'
import {cockpit} from './cabin.js'
// Lunar Cruiser. World coordinates in metres, +X is forward, yaw about +Y.
import * as T from 'three'
const {sin,cos,hypot,abs,min,max,atan2,PI}=Math
const clamp=(x,a,b)=>max(a,min(b,x))
const approach=(v,to,rate)=>v+clamp(to-v,-rate,rate)
const G=1.62, LIMIT=215
const berth={x:6.7,z:12.9,yaw:-2.72,speed:0,km:0,steer:0,autopilot:null,lamps:false}
export const plant=[[-13,0,4.8,2.27,5.8],[0,0,3.33,2.66,7],[12,0,4.31,3.26,6],[10.1,3.8,1.2,1,2],[-11,-12,2,1.6,6],[2,-12,2,1.6,6],[-4.8,10.6,.45,.45,2],[-5.9,0,3.2,.88,1.4],[5.5,0,2.8,.5,1],[-12.5,3.7,1.2,1,1],[15,4.8,.6,.9,1],[2.33,2.44,.73,.56,1.4],[-7,-4.7,.64,.84,1],[-3.8,-5.1,.64,.84,1],[14,-5.5,.64,.84,1]]
const angle=q=>atan2(sin(q),cos(q))
function hit(x,z,r,extra){
 if(!extra.moon&&abs(x)<25&&abs(z)<20){
  for(const [a,b,w,d] of plant)if(max(abs(x-a)-w,0)**2+max(abs(z-b)-d,0)**2 < r*r)return true
 }
 for(const b of extra.sweep?.(x,z)||extra)if(hits(b,x,z,r,.4,4.05))return true
 return false
}
function blocked(x,z,a,extra){
 if(max(abs(x),abs(z))>(extra.moon?.limit??LIMIT))return true
 const u=1.25*cos(a),v=-1.25*sin(a)
 return hit(x+u,z+v,2.33,extra)||hit(x-u,z-v,2.33,extra)||hit(x,z,2.33,extra)
}
// Two metre site grid. A bounded shortest path search runs only when a target
// changes. Pull the route taut where the Cruiser's turning envelope is clear.
function course(s,g,extra,pin=false){
 // Reserve another half metre on a return to the Hab apron. Without this
 // margin the Cruiser can brake beside the robot dock yet clip it when
 // turning in place for the next dispatch. Keep physical collisions intact.
 const margin=g.x===home.x&&g.z===home.z&&g.stand===2?.5:0
 const end=(x,z)=>hypot(x-g.x,z-g.z)<(pin?.2:4.85+(g.stand||0))
 function clear(a,b){
  const dx=b.x-a.x,dz=b.z-a.z,n=Math.ceil(hypot(dx,dz))
  if(extra.moon){
   // At kilometre range, intersect the route analytically with each
   // footprint. No metre-by-metre scan of empty space in a detour.
   const d=hypot(dx,dz),stop=max(0,d-(pin?.2:4.85+(g.stand||0)))
   if(!stop)return true
   const u=dx/d,v=dz/d
   for(const body of extra.sweep?.(a.x,a.z,b.x,b.z)||extra){
    if(body[4]){
     if(crosses(body,a,a.x+u*stop,a.z+v*stop,3.82+margin,4.05))return false
     continue
    }
    const [x,z,size]=body,px=x-a.x,pz=z-a.z
    const along=px*u+pz*v
    if(along<=0)continue
    const r=3.82+margin+size,t=min(stop,along)
    if((px-u*t)**2+(pz-v*t)**2<r*r)return false
   }
   return true
  }
  for(let k=1;k<=n;k++){
   let x=a.x+dx*k/n,z=a.z+dz*k/n
   if(end(x,z))return true
   if(hit(x,z,3.82+margin,extra))return false
  }
  return true
 }
 if(clear(s,g))return [g]
 const open=[{x:s.x,z:s.z,cost:0,f:0}],seen=new Map()
 for(let it=0;open.length&&it<3000;it++){
  let best=0
  for(let i=1;i<open.length;i++)if(open[i].f<open[best].f)best=i
  const a=open[best];open[best]=open.at(-1);open.pop()
  if(end(a.x,a.z)||clear(a,g)){
   const path=[g]
   for(let node=a;node.prev;node=node.prev)if(node===a||!clear(node.prev,path[0]))path.unshift(node)
   return path
  }
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
   if(!i&&!j)continue
   const x=a.x+i*2,z=a.z+j*2,k=Math.round(x)*4097+Math.round(z),cost=a.cost+hypot(i,j)*2
   if(max(abs(x),abs(z))>(extra.moon?.limit??LIMIT)||cost>=(seen.get(k)??Infinity)||hit(x,z,3.75+margin,extra))continue
   seen.set(k,cost);open.push({x,z,cost,f:cost+1.12*hypot(x-g.x,z-g.z),prev:a})
  }
 }
 return [g]
}
// Keep the ordinary site pathfinder on the unprepared approaches. Only
// snap to the selected corridor when leaving a terminal or resuming on it.
// The nearest *directed segment* prevents backtracking after a mid-haul save.
const home=depot(0)
function byRoad(s,g,extra,route){
 // A selected field lane may serve any beacon and either direction.
 // Choose the nearer end, including on resume partway along the lane.
 const lunar=!!extra.moon
 const near=p=>hypot(p.x-g.x,p.z-g.z)
 const out=lunar?route?.length&&near(route.at(-1))<=near(route[0]):g.x===north.x&&g.z===north.z
 if(!route?.length||(lunar?near(out?route.at(-1):route[0])>45:!out&&(g.x!==home.x||g.z!==home.z)))return course(s,g,extra)
 const points=route.filter(p=>!hit(p.x,p.z,3.85,extra))
 if(!out)points.reverse()
 points.push(g)
 let from=lunar?points[0]:out?home:north,index=0,best=Infinity
 for(let i=0;i<points.length;i++){
  const to=points[i],dx=to.x-from.x,dz=to.z-from.z
  const u=clamp(((s.x-from.x)*dx+(s.z-from.z)*dz)/(dx*dx+dz*dz||1),0,1)
  const d=hypot(from.x+dx*u-s.x,from.z+dz*u-s.z)
  if(d<=best){
   best=d;index=i
   if(i+1<points.length&&(1-u)*hypot(dx,dz)<1.3)index++
  }
  from=to
 }
 if(best>21)return course(s,g,extra)
 const path=[]
 from=s
 for(let i=index;i<points.length;i++){
  const pin=i+1<points.length
  const to=pin?{...points[i],lane:true}:g
  if(pin&&hypot(to.x-from.x,to.z-from.z)<1.3)continue
  for(const p of course(from,to,extra,pin))path.push(p===to?p:{x:p.x,z:p.z,approach:true})
  from=to
 }
 return path
}
// Each wheel assembly reads its own compaction at the contact patch.
// CLV-1 has two axles, the Cruiser has three. Braking and rolling resistance
// transition smoothly as the outside tires leave the compacted track.
function support(road,s,fx,fz,light){
 const half=light?1.59:2,gauge=light?1.025:1.94
 let q=0
 for(let i=-1;i<=1;i++){
  if(i===0&&light)continue
  const x=s.x+i*half*fx,z=s.z+i*half*fz
  q+=road(x-gauge*fz,z+gauge*fx)+road(x+gauge*fz,z-gauge*fx)
 }
 return clamp(q/(light?4:6),0,1)
}
export function chassis(height,topSpeed=8.5){
 const reverse=-min(4,topSpeed)
 const s={...berth},light=topSpeed<4
 const mass=light?650:6000 // assumed vehicle masses (kg), excluding the manifest
 let goal=null,path=[],lastExtra,working
 function step(dt,pedal,turn,brake,extra=[]){
  if(height.moon){
   if(lastExtra!==extra||working?.moon!==height.moon){
    lastExtra=extra;working=Object.assign(extra.slice(),{moon:height.moon,sweep:extra.sweep})
   }
   extra=working
  }
  if(abs(pedal)>.035||abs(turn)>.035||brake)s.autopilot=null
  if(goal!==s.autopilot){
   goal=s.autopilot
   path=goal?byRoad(s,goal,extra,height.route?.()):[]
  }
  const fx=cos(s.yaw),fz=-sin(s.yaw)
  const road=height.road?support(height.road,s,fx,fz,light):0
  const kg=height.payload?.()||0
  const traction=mass/(mass+kg)
  let aim=null
  if(goal){
   let d=hypot(goal.x-s.x,goal.z-s.z)
   if(d<=5.7+(goal.stand||0)){s.autopilot=goal=null;s.speed=0;return}
   if(path.length>1&&hypot(path[0].x-s.x,path[0].z-s.z)<1.3)path.shift()
   const next=path[0],dx=next.x-s.x,dz=next.z-s.z
   const remain=path.length>1?hypot(dx,dz)-1:d-5.25-(goal.stand||0)
   aim=angle(atan2(-dz,dx)-s.yaw)
   // Carry speed through shallow surveyed bends. The same turn envelope
   // applies on the survey run. Detours between structures crawl through
   // waypoints to keep clearance while avoiding a full stop at each turn.
   let exit=0
   if(next.lane||next.approach){
    const ahead=path[1]
    const bend=abs(angle(atan2(ahead.z-next.z,ahead.x-next.x)-atan2(dz,dx)))
    exit=next.lane?min(topSpeed,(1.5+.4*road)/max(.21,bend)):max(0,2.6-1.8*bend)
   }
   const demand=min(6.6+1.8*road,topSpeed,Math.sqrt(max(0,exit*exit+2*(1.18+.2*road)*remain)))*max(0,cos(aim*1.45))
   brake=s.speed>demand+.2||s.speed<-.02
   pedal=brake?0:clamp((demand-s.speed)*1.7,0,1)
   turn=clamp(-aim*2,-1,1)
  }
  s.steer=approach(s.steer,turn,dt*4.5)
  const rise=(height(s.x+2*fx,s.z+2*fz)-height(s.x-2*fx,s.z-2*fz))/4
  const slope=Math.atan(rise)
  const grip=G*cos(slope)
  // Rolling loss, regenerative braking, and gravity parallel to the grade.
  if(brake||pedal*s.speed<-.04)s.speed=approach(s.speed,0,dt*(grip*(1.35+.11*road)+.62*traction))
  else if(abs(pedal)<.03&&abs(s.speed)<.04)s.speed=0
  else {
   s.speed+=dt*(pedal*grip*(.91+.07*road)*traction-G*sin(slope))
   s.speed=clamp(approach(s.speed,0,dt*(pedal ? .08-.05*road+(.017-.007*road)*s.speed*s.speed : .67-.10*road)),reverse,topSpeed)
  }
  const yawRate=min(.91,2.6/max(1,abs(s.speed)))
  const yaw=angle(s.yaw+dt*(aim===null?-s.steer*yawRate*(s.speed<-.05?-1:1):clamp(aim*2.6,-yawRate,yawRate)))
  const distance=s.speed*dt*cos(slope),x=s.x+cos(yaw)*distance,z=s.z-sin(yaw)*distance
  if(blocked(x,z,yaw,extra)){
   s.autopilot=goal=null
   if(!blocked(x,z,s.yaw,extra)){s.x=x;s.z=z;s.km+=abs(s.speed*dt)*.001}
   else{if(!blocked(s.x,s.z,yaw,extra))s.yaw=yaw;s.speed=0}
  }else {s.x=x;s.z=z;s.yaw=yaw;s.km+=abs(s.speed*dt)*.001}
 }
 function restore(data={}){
  const limit=height.moon?.limit??LIMIT
  Object.assign(s,berth);s.lamps=!!data?.lamps
  for(const k of ['x','z','yaw','speed','km'])if(Number.isFinite(data?.[k]))s[k]=data[k]
  s.x=clamp(s.x,-limit,limit);s.z=clamp(s.z,-limit,limit);s.speed=clamp(s.speed,reverse,topSpeed)
  if(data?.autopilot&&max(abs(data.autopilot.x),abs(data.autopilot.z))<=limit)s.autopilot={x:data.autopilot.x,z:data.autopilot.z,...(data.autopilot.stand===2?{stand:2}:{})}
  goal=null
 }
 return {s,step,restore}
}
// The packed hero asset merges primitives by material. Separate just the
// six tread / hub assemblies while keeping the axle mounts on the body.
function rig(car){
 const tires=[]
 for(const x of [-2,0,2])for(const z of [-1.94,1.94]){
  const hub=new T.Group()
  hub.position.set(x,.75,z);car.add(hub)
  tires.push({x,z,hub,spin:0})
 }
 for(const mesh of [...car.children]){
  if(!mesh.isMesh)continue
  const geo=mesh.geometry,len=geo.index?.count
  const layout=len===316608?[6144,25344,3336,13208]:len===82872?[1248,4848,624,1656]:null
  if(!layout)continue
  const [mount,rolling,fixed,moving]=layout,ind=geo.index.array,stay=[]
  for(let j=0;j<6;j++){
   const {x,z,hub}=tires[j]
   const f=j*(mount+rolling),k=j*(fixed+moving)+fixed
   for(let i=f;i<f+mount;i++)stay.push(ind[i])
   const wheel=new T.BufferGeometry()
   for(const [key,a] of Object.entries(geo.attributes))wheel.setAttribute(key,new T.BufferAttribute(a.array.slice(a.itemSize*k,a.itemSize*(k+moving)),a.itemSize,a.normalized))
   wheel.setIndex(new T.BufferAttribute(ind.slice(f+mount,f+mount+rolling).map(i=>i-k),1))
   wheel.translate(-x,-.75,-z)
   const obj=new T.Mesh(wheel,mesh.material)
   obj.castShadow=obj.receiveShadow=true;hub.add(obj)
  }
  for(let i=6*(mount+rolling);i<len;i++)stay.push(ind[i])
  geo.setIndex(stay)
 }
 return tires
}
// Short ballistic ejecta arcs, no floating clouds in vacuum. The bounded
// tread print buffer follows the actual surface rather than the chassis.
export function tracks(scene,height,halfTrack=1.94,rear=2,width=.57){
 const count=800,particles=128,tmp=new T.Object3D()
 const print=new T.InstancedMesh(new T.PlaneGeometry(width,.3),new T.MeshBasicMaterial({color:0x16121a,transparent:true,opacity:.26,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2}),count)
 const grit=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshBasicMaterial({color:0x857e76}),particles)
 print.frustumCulled=grit.frustumCulled=false
 print.count=grit.count=0
 scene.add(print,grit)
 const debris=[]
 let index=0,i=0,travel=0
 function stamp(s){
  const u=cos(s.yaw),v=-sin(s.yaw)
  for(const side of [-halfTrack,halfTrack]){
   const x=s.x-rear*u-v*side,z=s.z-rear*v+u*side,y=height(x,z)
   const pitch=atan2(height(x+.18*u,z+.18*v)-height(x-.18*u,z-.18*v),.36)
   const bank=atan2(height(x-.29*v,z+.29*u)-height(x+.29*v,z-.29*u),.58)
   tmp.position.set(x,y+.017,z)
   tmp.rotation.set(0,s.yaw,pitch,'YZX');tmp.rotateX(-bank-PI/2);tmp.rotateZ(PI/2+Math.sign(side)*.14)
   tmp.scale.set(1,1,1)
   tmp.updateMatrix();print.setMatrixAt(index,tmp.matrix);index=(index+1)%count;print.count=min(count,print.count+1)
   const rnd=()=>Math.random()-.5
   if(abs(s.speed)>1.45)debris[i++%particles]={x:x+rnd()*.5,y:y+.05,z:z+rnd()*.5,vx:-u*1.18+rnd(),vy:.48+Math.random()*.7,vz:-v*1.18+rnd(),age:0}
  }
  print.instanceMatrix.needsUpdate=true
 }
 function advance(s,dt,dist){
  travel+=abs(dist)
  if(travel>=.34){stamp(s);travel%=.34}
  let n=0
  for(const p of debris){
   const t=p.age+=dt;if(t>1.6)continue
   const y=p.y+p.vy*t-.5*G*t*t,x=p.x+p.vx*t,z=p.z+p.vz*t
   if(y<height(x,z)){p.age=2;continue}
   tmp.position.set(x,y,z);tmp.scale.setScalar(.038*(1-t/1.62))
   tmp.updateMatrix();grit.setMatrixAt(n++,tmp.matrix)
  }
  grit.count=n;if(n)grit.instanceMatrix.needsUpdate=true
 }
 return {advance,clear(){debris.length=0;travel=i=index=print.count=grit.count=0}}
}
// A soft contact patch beneath each wheel survives the shadow map's texel
// spacing. Build these directly on the terrain tangents as the chassis rolls.
export function wheelContact(scene,n=6,width=1.32,length=1.07){
 const bytes=new Uint8Array(32*32*4)
 for(let i=0;i<32*32;i++){
  const r2=((i%32-15.5)/15.5)**2+((Math.floor(i/32)-15.5)/15.5)**2
  bytes[i*4+3]=Math.floor(142*max(0,1-r2)**2)
 }
 const map=new T.DataTexture(bytes,32,32)
 map.magFilter=T.LinearFilter;map.needsUpdate=true
 const patches=new T.InstancedMesh(new T.PlaneGeometry(width,length),
  new T.MeshBasicMaterial({map,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),n)
 patches.frustumCulled=false;scene.add(patches)
 const tmp=new T.Object3D()
 return (s,tires,pitch,bank)=>{
  const u=cos(s.yaw),v=-sin(s.yaw)
  for(const [j,t] of tires.entries()){
   const x=s.x+u*t.x-v*t.z,z=s.z+v*t.x+u*t.z
   tmp.position.set(x,t.y+.013,z)
   tmp.rotation.set(-bank,s.yaw,pitch,'YZX');tmp.rotateX(-PI/2)
   tmp.updateMatrix();patches.setMatrixAt(j,tmp.matrix)
  }
  patches.instanceMatrix.needsUpdate=true
 }
}
export function expeditionDrive(w){
 const car=w.crew.car,height=w.height,c=w.camera,tires=rig(car)
 const marks=new T.Group();car.parent.add(marks)
 const {s,step,restore}=chassis(height),trail=tracks(marks,height)
 const target=new T.Vector3(),eye=new T.Vector3(),contact=wheelContact(marks)
 const cockpitRig=w.scene?cockpit(w.scene,car,height):null
 let radius=14,elev=.35,offset=0,hold=0,hood=0,heading=s.yaw,shadows=0,camHeight=0,lift=0
 function pose(distance,turn,dt){
  const u=cos(s.yaw),v=-sin(s.yaw)
  let avg=0,pitch=0,bank=0
  for(const t of tires){
   t.y=height(s.x+u*t.x-v*t.z,s.z+v*t.x+u*t.z)
   avg+=t.y/6;pitch+=t.y*t.x/16;bank+=t.y*t.z/(6*1.94*1.94)
  }
  pitch=Math.atan(pitch);bank=Math.atan(bank)
  const y=avg+.75*(1/max(.65,cos(pitch)*cos(bank))-1)
  car.position.set(s.x,y,s.z)
  car.rotation.set(-bank,s.yaw,pitch,'YZX')
  for(const t of tires){
   const dx=distance+t.z*turn,dz=-t.x*turn
   let steer=atan2(-dz,dx)
   if(abs(steer)>PI/2)steer-=Math.sign(steer)*PI
   if(abs(distance)+abs(turn)<1e-5)steer=0
   t.spin-=hypot(dx,dz)*Math.sign(dx)/.75
   t.hub.position.y=.75+clamp(t.y-avg-Math.tan(pitch)*t.x-Math.tan(bank)*t.z,-.27,.27)
   t.hub.rotation.set(0,approach(t.hub.rotation.y,steer,dt*4.3),t.spin,'YXZ')
  }
  contact(s,tires,pitch,bank)
  trail.advance(s,dt,distance)
  if((shadows-=dt)<=0&&(distance||turn)){
   w.renderer.shadowMap.needsUpdate=true;shadows=w.soft?.33:.068
  }
 }
 function run(dt,throttle,steer,brake,remote=false){
  const extra=w.obstacles?.()||[],steps=Math.ceil(dt*90),wasYaw=s.yaw
  let dist=0
  for(let i=0;i<steps;i++){
   step(dt/steps,throttle,steer,brake,extra)
   dist+=s.speed*dt/steps
  }
  pose(dist,angle(s.yaw-wasYaw),dt)
  if(remote)return
  const y=car.position.y
  camHeight+=clamp(1-Math.exp(-dt*8),0,1)*(y-camHeight)
  heading+=angle(s.yaw-heading)*(1-Math.exp(-dt*7.5))
  if((hold-=dt)<0&&abs(s.speed)>.3)offset*=Math.exp(-dt*2.7)
  const a=heading+offset,u=cos(a),v=-sin(a)
  cockpitRig?.update(s,hood===2)
  if(hood===2&&cockpitRig){
   const {cab}=cockpitRig
   c.position.copy(cab.position);c.quaternion.copy(cab.quaternion)
   c.rotateY(clamp(offset,-.63,.63));c.rotateX(clamp(.19-elev,-.5,.22))
   return c.aspect<1?84:72
  }
  if(hood){
   eye.set(3.34,3.64,0).applyQuaternion(car.quaternion).add(car.position)
   c.position.copy(eye)
   const slope=atan2(height(s.x+9*u,s.z+9*v)-y,9)
   c.lookAt(eye.x+u,eye.y+Math.tan(clamp(slope*.75+.17-elev,-1.2,1)),eye.z+v)
   return c.aspect<1?85:70
  }
  const r=radius*(c.aspect<1?1.25:1)
  eye.set(s.x-u*r*cos(elev),camHeight+2.4+r*sin(elev),s.z-v*r*cos(elev))
  target.set(s.x+u*1.75,camHeight+2.55,s.z+v*1.75)
  let floor=height(eye.x,eye.z)+1
  for(let k=1;k<=8;k++){
   const f=k/8,x=s.x+(eye.x-s.x)*f,z=s.z+(eye.z-s.z)*f
   let h=height(x,z)+.68
   if(!height.moon&&abs(x)<25&&abs(z)<20)for(const [bx,bz,l,d,H] of plant)if(abs(x-bx)<l+.6&&abs(z-bz)<d+.6)h=max(h,H+.6)
   for(const b of extra)if(hits(b,x,z,.4,0,Infinity))h=max(h,height(x,z)+top(b,x,z)+.4)
   floor=max(floor,y+2.8+(h-y-2.8)/f)
  }
  // Lift over obstacles immediately, settle back to the target smoothly.
  lift=max(0,floor-eye.y,lift*Math.exp(-dt*4.4))
  eye.y+=lift
  c.position.copy(eye);c.lookAt(target)
  return (c.aspect<1?66:52)+abs(s.speed)*.56
 }
 function begin(){heading=s.yaw;camHeight=car.position.y;lift=offset=hold=0;hood=0}
 function reset(data){
  restore(data);trail.clear()
  for(const t of tires){t.spin=0;t.hub.rotation.y=0}
  pose(0,0,0);begin();cockpitRig?.update(s,false)
  w.renderer.shadowMap.needsUpdate=true
 }
 function inside(x,z){
  const dx=x-s.x,dz=z-s.z,a=s.yaw
  return abs(dx*cos(a)-dz*sin(a))<3.42&&abs(dx*sin(a)+dz*cos(a))<2.63
 }
 reset()
 return {s,inside,run,begin,reset,
  setActive(on){
   if(!on){
    s.lamps=false
    cockpitRig?.update(s,false)
   }
   marks.visible=car.visible=on
   w.renderer.shadowMap.needsUpdate=true
  },
  coast(dt){trail.advance(s,dt,0)},stop(){cockpitRig?.update(s,false);s.speed=s.steer=0;s.autopilot=null;w.renderer.shadowMap.needsUpdate=true},
  drag(dx,dy){offset=angle(offset-dx*.006);elev=clamp(elev+dy*.004,.09,1.22);hold=1.6},
  zoom(n){radius=clamp(radius*Math.exp(n),9,32)},
  get view(){return ['Chase','Hood','Cabin'][hood]},
  lights(){s.lamps=!s.lamps;cockpitRig?.update(s,hood===2)},
  change(){hood=(hood+1)%3;elev=.35;offset=hold=0;heading=s.yaw}
 }
}
