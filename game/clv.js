import {hits,top} from './shapes.js'
// CLV-1 Polar mobility study. See baking/pack-clv.py for source identification,
// seated pose, batch layout and LOD generation. All coordinates are metres.
import * as T from 'three'
import {chassis,tracks,wheelContact,plant} from './rover.js'
import {clamp} from './assets.js'
const {sin,cos,abs,hypot,atan2,max,min,PI}=Math
const angle=a=>atan2(sin(a),cos(a))
const ends=['fl','fr','rl','rr']
const originals=new WeakMap()

export async function loadCLV(){
 const response=await fetch('clv.bin')
 if(!response.ok)throw new Error('CLV study asset unavailable')
 const raw=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 const view=new DataView(raw)
 if(view.getUint32(0)!==0x434c5631)throw new Error('Unsupported CLV format')
 const length=view.getUint32(4,true)
 const {parts,palette,origins}=JSON.parse(new TextDecoder().decode(new Uint8Array(raw,8,length)))
 const surfaces=new Uint8Array(palette.length*4)
 palette.forEach(([r,g,b,metal,rough],i)=>surfaces.set([255,Math.round(255*rough),Math.round(255*metal),255],4*i))
 const finish=new T.DataTexture(surfaces,palette.length,1)
 finish.needsUpdate=true
 const body=new T.MeshStandardMaterial({metalness:1,roughness:1,metalnessMap:finish,roughnessMap:finish,vertexColors:true})
 const lamps=new T.MeshStandardMaterial({color:0x87949f,metalness:.24,roughness:.13,emissive:0xd4e9ff,emissiveIntensity:0})
 const status=new T.MeshBasicMaterial({color:0x73ffd5})
 const geometry={}
 let offset=8+length
 function take(Type,count){
  const a=new Type(raw,offset,count)
  offset+=a.byteLength
  return a
 }
 for(const [key,n,count] of parts){
  const xyz=Float32Array.from(take(Int16Array,n*3),x=>x*.0001)
  const normals=take(Int8Array,n*3),ids=take(Uint8Array,n),ao=take(Uint8Array,n)
  offset=(offset+3)&~3
  const index=take(n<=65535?Uint16Array:Uint32Array,count)
  for(let j=1;j<count;j++)index[j]+=index[j-1]
  offset=(offset+3)&~3
  const uv=new Float32Array(n*2),colors=new Float32Array(n*3)
  for(let j=0;j<n;j++){
   const id=ids[j],coat=palette[id],light=ao[j]/255
   uv[2*j]=(id+.5)/palette.length;uv[2*j+1]=.5
   for(let k=0;k<3;k++)colors[3*j+k]=coat[k]*light
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.BufferAttribute(xyz,3))
  g.setAttribute('normal',new T.BufferAttribute(normals,3,true))
  g.setAttribute('uv',new T.BufferAttribute(uv,2))
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.setIndex(new T.BufferAttribute(index,1))
  geometry[key]=g
 }
 const root=new T.Group()
 root.name='CLV-1'
 function add(name,parent=root,key=name,mat=body){
  const mesh=new T.Mesh(geometry[key],mat)
  mesh.name=name
  mesh.userData.heroDetail=true
  mesh.castShadow=mesh.receiveShadow=true
  mesh.position.fromArray(origins[name]||[0,0,0]).sub(parent.position)
  parent.add(mesh)
  return mesh
 }
 add('body')
 add('lights',root,'lights',lamps)
 add('status',root,'status',status)
 const pilot=add('pilot')
 add('helmet',pilot)
 for(const side of ends){
  add(side+'_arm')
  add(side+'_carrier')
  const steer=add(side+'_steer')
  const wheel=add(side+'_wheel',steer,'fl_wheel')
  if(side[1]==='r')wheel.scale.z=-1
 }
 const model=root.clone()
 const lens=model.getObjectByName('lights')
 lens.material=lamps.clone()
 lens.material.emissiveIntensity=.16
 originals.set(root,{model,geometry})
 root.visible=pilot.visible=false
 return root
}

// A static exhibit shares immutable geometry, never a moving steering angle,
// low-detail buffer, missing visor or live dashboard from the player's vehicle.
export function clvModel(clv){
 return originals.get(clv).model.clone()
}

// Overlay the engineering model's central instrument glass, not the viewport.
function instrument(car){
 if(typeof document==='undefined')return ()=>{}
 const canvas=document.createElement('canvas')
 canvas.width=400;canvas.height=188
 const ctx=canvas.getContext('2d')
 if(!ctx)return ()=>{}
 const map=new T.CanvasTexture(canvas)
 map.colorSpace=T.SRGBColorSpace
 const display=new T.Mesh(new T.PlaneGeometry(.212,.099),new T.MeshBasicMaterial({map,toneMapped:false}))
 display.position.set(.5655,1.513,0)
 display.rotation.y=-PI/2;display.rotateX(-.322)
 car.add(display)
 let previous=''
 return s=>{
  const speed=Math.round(abs(s.speed)*3.6)
  const course=Math.round((450-s.yaw*180/PI)%360)%360
  const mode=s.autopilot?'AUTO':s.speed<-.02?'REV':'4WS'
  const key=[speed,course,s.lamps,mode].join()
  if(key===previous)return
  previous=key
  ctx.fillStyle='#061116';ctx.fillRect(0,0,400,188)
  ctx.font='bold 28px monospace';ctx.fillStyle='#82d6d5'
  ctx.fillText('CLV-1',18,35);ctx.fillText(mode,190,35)
  ctx.fillStyle=s.lamps?'#ffd885':'#618087';ctx.fillText('LAMP',305,35)
  ctx.fillStyle='white';ctx.font='bold 79px monospace'
  ctx.fillText(String(speed).padStart(2,'0'),12,119)
  ctx.font='bold 22px monospace';ctx.fillText('KM/H',116,114)
  ctx.font='bold 60px monospace';ctx.fillText(String(course).padStart(3,'0')+'°',231,115)
  for(let i=0;i<24;i++){
   ctx.fillStyle=i*10/24<speed?(i<18?'#68d7c7':'#ffb12d'):'#20343e'
   ctx.fillRect(13+i*15.7,143,12,23)
  }
  map.needsUpdate=true
 }
}

export function clvDrive(w){
 const car=w.clv,camera=w.camera,height=w.height
 // Study level-ground target, 10 km/h. Use the same governor for the
 // approach planner, manual driving and saves handed off by the Cruiser.
 const {s,step,restore}=chassis(height,10/3.6)
 const {geometry}=originals.get(car)
 const meshes=[]
 car.traverse(m=>{
  if(!m.isMesh)return
  const low=geometry[(m.name.endsWith('_wheel')?'fl_wheel':m.name)+'-far']
  if(low)meshes.push({m,high:m.geometry,low})
 })
 let distant=false
 function detail(){
  const next=camera.position.distanceToSquared(car.position)>(distant?23**2:27**2)
  if(distant===next)return
  distant=next
  for(const {m,high,low} of meshes)m.geometry=next?low:high
 }
 const marks=new T.Group()
 car.parent.add(marks)
 const trail=tracks(marks,height,1.025,1.59,.24),contact=wheelContact(marks,4,.73,.58)
 const part=key=>car.getObjectByName(key)
 const pilot=part('pilot'),helmet=part('helmet'),lamps=part('lights').material
 const readout=instrument(car)
 // The two rigs are mutually exclusive. Share the spotlights so the GPU
 // does not need to shade two more lights in every frame of the campaign.
 const beams=[-1,1].map(side=>[side,w.scene?.getObjectByName('CruiserFlood'+side)])
 const wheels=ends.map(id=>{
  const steer=part(id+'_steer'),{x,z}=steer.position
  return {x,z,arm:part(id+'_arm'),carrier:part(id+'_carrier'),steer,wheel:part(id+'_wheel')}
 })
 let active=false,driving=false,view=0,heading=s.yaw,offset=0,elev=.3,radius=8.6,hold=0,lift=0,camY=0,shadow=0
 function systems(){
  pilot.visible=driving
  helmet.visible=view!==2
  lamps.emissiveIntensity=active&&s.lamps?3:0
  if(!active)return
  for(const [side,l] of beams){
   if(!l)continue
   l.intensity=s.lamps?730:0
   if(!s.lamps)continue
   l.position.set(.85,2.19,.44*side).applyQuaternion(car.quaternion).add(car.position)
   l.target.position.set(16,-.65,side*2.05).applyQuaternion(car.quaternion).add(car.position)
  }
  if(driving)readout(s)
 }
 function pose(distance,turn,dt){
  const u=cos(s.yaw),v=-sin(s.yaw)
  let avg=0,gx=0,gz=0
  for(const t of wheels){
   t.y=height(s.x+u*t.x-v*t.z,s.z+v*t.x+u*t.z)
   avg+=t.y*.25
   gx+=t.y*t.x/(4*1.59**2)
   gz+=t.y*t.z/(4*1.025**2)
  }
  const pitch=Math.atan(gx),bank=Math.atan(gz)
  car.rotation.set(-bank,s.yaw,pitch,'YZX')
  car.position.set(s.x,avg+.4*(1/max(.65,cos(pitch)*cos(bank))-1),s.z)
  for(const t of wheels){
   const dx=distance+t.z*turn,dz=-t.x*turn
   let steer=atan2(-dz,dx)
   if(abs(steer)>PI/2)steer-=Math.sign(steer)*PI
   if(abs(distance)+abs(turn)<1e-6)steer=0
   t.steer.rotation.y+=clamp(steer-t.steer.rotation.y,-dt*5,dt*5)
   t.wheel.rotation.z=angle(t.wheel.rotation.z-hypot(dx,dz)*Math.sign(dx)/.4)
   // Fixed-length trailing arms rotate about the inboard pivots. The
   // upright remains vertical as it follows the resulting arc.
   const dy=.14+clamp(t.y-avg-gx*t.x-gz*t.z,-.14,.185)
   const reach=Math.sqrt(.81**2+.14**2-dy**2)
   const side=Math.sign(t.x)
   t.arm.rotation.z=side*(atan2(dy,reach)-atan2(.14,.81))
   t.carrier.position.set(t.arm.position.x+side*reach,.86+dy,t.z)
   t.steer.position.copy(t.carrier.position)
  }
  contact(s,wheels,pitch,bank)
  trail.advance(s,dt,distance)
  if((shadow-=dt)<=0&&(distance||turn)){
   w.renderer.shadowMap.needsUpdate=true
   shadow=w.soft?.33:.068
  }
  systems()
 }
 function run(dt,pedal,steer,brake,remote=false){
  const extra=w.obstacles?.()||[],steps=Math.ceil(dt*90),yaw=s.yaw
  let distance=0
  for(let i=0;i<steps;i++){
   step(dt/steps,pedal,steer,brake,extra)
   distance+=s.speed*dt/steps
  }
  pose(distance,angle(s.yaw-yaw),dt)
  if(remote)return
  camY+=(car.position.y-camY)*(1-Math.exp(-dt*9))
  heading+=angle(s.yaw-heading)*(1-Math.exp(-dt*8))
  if((hold-=dt)<0&&abs(s.speed)>.3)offset*=Math.exp(-dt*2.6)
  if(view){
   // Driver sits on the left. The centre console remains in view to the right.
   if(view===2)camera.position.set(.073,1.71,-.3827)
   else camera.position.set(1.24,1.19,0)
   camera.position.applyQuaternion(car.quaternion).add(car.position)
   camera.quaternion.copy(car.quaternion)
   camera.rotateY(-PI/2+clamp(offset,-1.1,1.1)-(view===2?.18:0))
   camera.rotateX(clamp(.15-elev,-.85,.35))
   detail()
   return camera.aspect<1?88:view===2?76:68
  }
  const a=heading+offset,u=cos(a),v=-sin(a)
  const r=radius*(camera.aspect<1?1.29:1)
  const eye=camera.position
  eye.set(s.x-r*u*cos(elev),camY+1.32+r*sin(elev),s.z-r*v*cos(elev))
  const pivot=car.position.y+1.6
  let floor=height(eye.x,eye.z)+.6
  for(let i=1;i<=10;i++){
   const f=i*.1,x=s.x+(eye.x-s.x)*f,z=s.z+(eye.z-s.z)*f
   let h=height(x,z)+.46
   if(abs(x)<25&&abs(z)<20)for(const [bx,bz,l,d,H] of plant)if(abs(x-bx)<l+.48&&abs(z-bz)<d+.48)h=max(h,H+.6)
   for(const b of extra)if(hits(b,x,z,.4,0,Infinity))h=max(h,height(x,z)+top(b,x,z)+.4)
   floor=max(floor,pivot+(h-pivot)/f)
  }
  lift=max(0,floor-eye.y,lift*Math.exp(-dt*4.4))
  eye.y+=lift
  camera.lookAt(s.x+u*1.13,camY+1.35,s.z+v*1.13)
  detail()
  return (camera.aspect<1?65:50)+abs(s.speed)*.52
 }
 function fresh(){
  heading=s.yaw
  camY=car.position.y
  view=offset=hold=lift=0
  elev=.3
 }
 function reset(state){
  restore(state)
  trail.clear()
  for(const t of wheels)t.wheel.rotation.z=t.steer.rotation.y=0
  driving=false
  view=0
  pose(0,0,0)
  fresh()
  w.renderer.shadowMap.needsUpdate=true
 }
 function inside(x,z){
  const dx=x-s.x,dz=z-s.z
  return abs(dx*cos(s.yaw)-dz*sin(s.yaw))<2.23&&abs(dx*sin(s.yaw)+dz*cos(s.yaw))<1.44
 }
 function setActive(on){
  if(active&&!on)for(const [,l] of beams)if(l)l.intensity=0
  active=marks.visible=car.visible=on
  systems()
  w.renderer.shadowMap.needsUpdate=true
 }
 reset()
 setActive(false)
 return {s,reset,inside,run,setActive,
  begin(){fresh();driving=true;systems();w.renderer.shadowMap.needsUpdate=true},
  stop(){s.speed=s.steer=0;s.autopilot=null;driving=false;view=0;systems();w.renderer.shadowMap.needsUpdate=true},
  coast(dt){if(active){trail.advance(s,dt,0);detail()}},
  get view(){return ['Chase','Hood','Driver'][view]},
  lights(){s.lamps=!s.lamps;systems()},
  drag(dx,dy){offset=angle(offset-dx*.006);elev=clamp(elev+dy*.004,view?-.18:.07,1.22);hold=1.6},
  zoom(n){radius=clamp(radius*Math.exp(n),5.5,25)},
  change(){view=(view+1)%3;offset=hold=0;elev=.3;heading=s.yaw;systems();w.renderer.shadowMap.needsUpdate=true}
 }
}
