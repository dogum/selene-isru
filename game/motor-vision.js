import {runningLights} from './traffic-light.js'
import {signX} from './bay-furniture.js'
import {owns} from './vehicle-access.js'
import {hits,top} from './shapes.js'
import {revealed} from './scenery.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {makeMotorRig} from './motor-rigs.js'
import {types,bays,serviceBays} from './motor-line.js'
const {sin,cos,atan2,PI}=Math
const V=T.Vector3
const point=(p,h)=>new V(p.x,h(p.x,p.z),p.z)
const grey=0x303c44,metal=0xb2b8b8,ink=0x101820,safety=0xf58a18
// Merge static hardware by colour. The screens and bin contents stay live.
function hardware(parent,lit=false){
 const parts=new Map()
 function box(x,y,z,l,w,d,color,roll=0){
  const geo=new T.BoxGeometry(l,w,d)
  geo.rotateZ(roll);geo.translate(x,y,z)
  if(!parts.has(color))parts.set(color,[])
  parts.get(color).push(geo)
 }
 function finish(){
  for(const [color,group] of parts){
   const material=lit?new T.MeshBasicMaterial({color}):new T.MeshStandardMaterial({color,roughness:.65,metalness:.22})
   const mesh=new T.Mesh(mergeGeometries(group),material)
   mesh.castShadow=mesh.receiveShadow=!lit
   parent.add(mesh)
   for(const g of group)g.dispose()
  }
 }
 return [box,finish]
}
function panel(parent,width,height,w,h,x,y,z){
 const el=document.createElement('canvas');el.width=width;el.height=height
 const map=new T.CanvasTexture(el);map.colorSpace=T.SRGBColorSpace
 const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false}))
 mesh.position.set(x,y,z);parent.add(mesh)
 return {g:el.getContext('2d'),map,mesh}
}
function stations(scene,h,soil,o){
 const bays=serviceBays(o)
 const group=new T.Group()
 scene.add(group)
 const [box,finish]=hardware(group)
 let contents
 for(const [key,p] of Object.entries(bays)){
  if(!p||soil!==(key==='bin'||key==='pit'))continue
  const x=p.x,z=p.z
  for(const i of [-1,1])for(const j of [-1,1]){
   const X=x+4*i,Z=z+3.8*j,y=h(X,Z)
   box(X,y+.47,Z,.105,.94,.105,safety)
   box(X,y+.12,Z,.49,.21,.46,grey)
   box(X,y+.97,Z,.17,.22,.17,ink)
   box(X,y+1.08,Z,.14,.1,.14,0xdff8ff)
  }
  const sx=signX(key,x),sy=h(sx,z)
  box(sx,sy+1,z,.14,2,.14,metal)
  box(sx,sy+2.13,z,2.6,.75,.16,ink)
  const sign=panel(group,512,130,2.55,.71,sx,sy+2.13,z+.085)
  sign.g.fillStyle='#13232e';sign.g.fillRect(0,0,512,130)
  sign.g.fillStyle='#ffb136';sign.g.fillRect(0,0,17,130)
  sign.g.font='bold 53px monospace';sign.g.fillStyle='#f1f8fe'
  sign.g.fillText(({north:o.moon?'EXCHANGE':'NORTH  /  02',home:'FREIGHT 01',bin:'SOIL BIN',pit:'BORROW 01',store:'COLD STORE',ballast:'WT    /    01'})[key],33,85)
  for(const a of [-1,1])for(const b of [-1,1])
   box(sx+a*1.23,sy+2.13+b*.29,z+.12,.06,.06,.045,metal)
  if(key==='ballast'){
   // Three insulated water cassettes ready for WT-01.
   for(let i=-1;i<=1;i++){
    const X=x+5.8,Z=z+2*i,Y=h(X,Z)
    box(X,Y+.22,Z,1.68,.42,1.68,ink)
    box(X,Y+1.37,Z,1.45,1.94,1.45,grey)
    for(const dy of [.55,1.43,2.15])box(X,Y+dy,Z,1.51,.135,1.51,0x157f9d)
    box(X,Y+2.38,Z,.76,.2,.76,metal)
    box(X,Y+2.52,Z,.33,.18,.33,safety)
   }
  }
  if(key==='bin'){
   const X=x-3.5,Z=z+4.8,Y=h(X,Z)
   box(X,Y+.4,Z,4.2,.5,2.9,ink)
   for(const i of [-1,1]){
    box(X+2*i,Y+1.1,Z,.16,1.65,2.86,safety)
    box(X,Y+1.1,Z+1.4*i,4.15,1.65,.12,grey)
    for(let j=-2;j<=2;j++)box(X+j*.86,Y+1.1,Z+1.52*i,.1,1.73,.12,safety)
   }
   contents=new T.Mesh(new T.BoxGeometry(3.88,1,2.7),new T.MeshStandardMaterial({color:0x837b75,roughness:1}))
   contents.position.set(X,Y+.5,Z);group.add(contents);contents.userData.base=Y+.5
  }
 }
 finish()
 const update=(m,active)=>{group.visible=active;if(m&&contents){
   contents.scale.y=Math.max(.001,m.soil/8000*1.64);contents.position.y=contents.userData.base+contents.scale.y/2
 }}
 update.dispose=()=>{
  group.removeFromParent()
  group.traverse(t=>{
   if(!t.isMesh)return
   t.geometry.dispose()
   for(const m of [].concat(t.material)){m.map?.dispose();m.dispose()}
  })
 }
 return update
}
function consoleRig(scene){
 const root=new T.Group(),frame=new T.Group()
 scene.add(root);root.add(frame)
 // Instrument sill, tubular window posts, diagonal braces, grab handles and
 // individually guarded rocker switches. Rigidly mounted to the helmet lens.
 const [box,finish]=hardware(frame,true)
 box(0,-.69,-1.25,2.74,.48,.32,0x121920)
 box(0,-.42,-1.24,2.74,.042,.20,0x3b4349)
 box(0,-.47,-1.15,1.09,.305,.19,0x090e13)
 box(0,-.313,-1.15,1.14,.027,.18,0x545d62)
 for(const s of [-1,1]){
  box(1.05*s,.07,-1.24,.096,1.9,.16,0x202934,.21*s)
  box(1.12*s,.07,-1.24,.035,1.9,.165,0x626970,.21*s)
  box(.932*s,.07,-1.24,.028,1.5,.06,safety,.21*s)
  box(.86*s,-.415,-1.08,.45,.045,.27,0x68727a)
  for(let j=0;j<6;j++){
   const x=s*(.595+.065*j)
   box(x,-.463,-1.026,.045,.089,.046,j===1?safety:0x414b54)
   box(x,-.406,-1.026,.044,.012,.049,j%3?0x40c8b0:0xffb747)
  }
  for(let j=0;j<4;j++)box(s*.513,-.347-j*.057,-1.047,.015,.015,.012,0xa2b0ba)
 }
 box(0,.83,-1.26,2.7,.21,.25,ink);finish()
 const {map,g}=panel(frame,1024,244,.97,.227,0,-.449,-1.033)
 let prev=''
 return {root,update(camera,data){
  root.position.copy(camera.position);root.quaternion.copy(camera.quaternion)
  frame.scale.x=Math.max(.56,Math.min(1.15,camera.aspect/1.55))
  const {id,speed,pct,heading,dist,mode,action}=data
  const key=[id,speed,pct,heading,dist,mode,action].join('/')
  if(key===prev)return
  prev=key
  g.fillStyle='#091d27';g.fillRect(0,0,1024,244)
  g.fillStyle='#88bbbf';g.font='bold 29px monospace'
  for(const [x,str] of [[30,id],[290,'BEARING'],[545,'TO BAY'],[803,'PACK']])g.fillText(str,x,44)
  g.font='bold 65px monospace';g.fillStyle='#edfbff'
  for(const [x,s] of [[28,speed],[288,heading+'°'],[545,dist],[802,pct]])g.fillText(s,x,124,207)
  g.fillStyle='#314854';g.fillRect(32,146,937,3)
  g.fillStyle='#ffb740';g.font='bold 31px monospace';g.fillText(mode,32,192)
  g.fillStyle='#67eadc';g.fillText(action,335,192,635);map.needsUpdate=true
 }}
}
export function motorVision(world){
 const {scene,height:h,camera}=world,rigs={},up=new V(0,1,0),piv=new V()
 let traffic
 let stationKey,board,station,hopper,beam,from=null,angle=0,last=0,lift=0
 function hide(){
  if(board)board.root.visible=false
  if(beam)beam.visible=false
  from=null
 }
 function paint(o,id,p,lens,now,readout){
  const m=o?.motors
  const freight=!!m&&(owns(o,'tanker')||owns(o,'utility'))&&revealed(scene,'WT-01'),soil=!!m&&(owns(o,'digger')||owns(o,'hauler'))&&revealed(scene,'pit')
  const anchor=m&&serviceBays(o)
  if(anchor&&anchor!==stationKey){
   stationKey=anchor;station?.dispose();hopper?.dispose();station=hopper=null
  }
  if(freight&&!station)station=stations(scene,h,false,o)
  if(soil&&!hopper)hopper=stations(scene,h,true,o)
  station?.(m,freight);hopper?.(m,soil)
  for(const k of Object.keys(types)){
   if(!m||!owns(o,k)||!revealed(scene,types[k][0])){if(rigs[k])rigs[k].root.visible=false;continue}
   if(!rigs[k]){rigs[k]=makeMotorRig(k);scene.add(rigs[k].root)}
   const v=m.units[k],rig=rigs[k],internal=k===id&&lens>0
   const running=o.moon&&o.shadow&&k!==id&&Math.abs(v.speed)>.06
   rig.root.visible=true;rig.update(running?{...v,lights:true}:v,h,now,camera,internal)
   if(o.moon&&!internal){
    traffic??=runningLights(world)
    traffic.truck(v,rig,o.t,running||v.lights&&k!==id,o.shadow)
   }
   if(internal){rig.root.visible=false;if(k==='digger')rig.showTool?.()}
  }
  traffic?.finish()
  if(!p)return hide()
  const key=id+lens,dt=Math.max(0,Math.min(.25,now-last));last=now
  if(from!==key){angle=p.yaw;from=key;lift=0}
  const a=p.yaw-angle
  angle+=atan2(sin(a),cos(a))*(lens?1:1-Math.exp(-8*dt))
  const f=new V(cos(angle),0,-sin(angle)),side=new V(-sin(angle),0,-cos(angle)),ground=point(p,h)
  if(p.anchorY!=null)ground.y=p.anchorY
  const grade=(d)=>h(p.x+f.x*d,p.z+f.z*d)
  const slope=Math.max(-.4,Math.min(.4,(grade(1.75)-grade(-1.75))/3.5))
  const rig=rigs[id],sml=id.startsWith('crawler'),fixed=['miner','excavator','tipper','grader'].includes(id)
  const cab=id.startsWith('orbit')?[.35,1.57,0]:id==='kite'?[1.65,2.5,0]:id==='miner'?[1.75,3.35,1.45]:rig?.cab||[sml?.8:fixed?2.4:.9,sml?2.6:fixed?4.2:2.95,.15]
  const nose=id.startsWith('orbit')?[.34,1.25,0]:id==='kite'?[2,1,0]:rig?.nose||[sml?1.45:fixed?3.25:1.9,sml?1.7:fixed?3.35:2,.12]
  camera.up.copy(up)
  if(lens===0){
   const d=(id.startsWith('orbit')?4.4:rig?rig.length*.95+4.2:sml?7.6:10.9)*(camera.aspect<1?1.27:1)
   camera.position.copy(ground).addScaledVector(f,-d).addScaledVector(side,d*.42)
   camera.position.y=Math.max(h(camera.position.x,camera.position.z)+d*.32,ground.y+d*.41)
   piv.copy(ground).addScaledVector(f,1.25);piv.y+=sml?.88:1.55
   // Lift the chase camera above the pit lip, hopper or a passing truck.
   // Solve clearance along the line of sight and ease down after a crest.
   let rise=0
   const solids=world.obstacles?.()||[]
   for(let i=2;i<=10;i++){
    const t=i/10,x=piv.x+t*(camera.position.x-piv.x),z=piv.z+t*(camera.position.z-piv.z)
    let floor=h(x,z)+.9
    const bin=bays.bin
    if(Math.abs(x-bin.x+3.5)<2.8&&Math.abs(z-bin.z-4.8)<2.2)
     floor=Math.max(floor,h(bin.x-3.5,bin.z+4.8)+3.25)
    for(const [other,q] of Object.entries(m.units))if(id!==other&&(x-q.x)**2+(z-q.z)**2<9)
     floor=Math.max(floor,h(q.x,q.z)+rigs[other].height+.75)
    for(const b of solids){
     if((b[4]?.actor&&Math.hypot(b[0]-p.x,b[1]-p.z)<.2)||!hits(b,x,z,.44,0,Infinity))continue
     floor=Math.max(floor,h(x,z)+top(b,x,z)+.38)
    }
    rise=Math.max(rise,piv.y+(floor-piv.y)/t-camera.position.y)
   }
   lift=Math.max(Math.min(8,rise),lift*Math.exp(-dt*3.8))
   camera.position.y+=lift+(id==='digger'?1.65:0)
   camera.fov=camera.aspect<1?61:52
  }else if(id==='digger'){
   // The offset mast sees the whole linkage even with the chassis banked.
   const deck=rig.root.getObjectByName('Slew ring')
   if(lens===2){
    deck.localToWorld(camera.position.set(.68,3.03,-2.07))
    deck.localToWorld(piv.set(2.42,1.05,.29))
    camera.fov=63
   }else{
    deck.localToWorld(camera.position.set(cab[0],cab[1],-cab[2]))
    deck.localToWorld(piv.set(6.42,.8,.06))
    camera.fov=75
   }
  }else{
   const [dx,dy,dz]=lens===1?cab:nose
   camera.position.copy(ground).addScaledVector(f,dx).addScaledVector(side,dz)
   camera.position.y=Math.max(ground.y+dy+slope*dx,grade(dx)+.66)
   piv.copy(camera.position).addScaledVector(f,9);piv.y+=id==='kite'?(lens===1?-5:-24):slope*6-(lens===1?1.32:2.86)
   camera.fov=lens===1?75:71
  }
  camera.lookAt(piv);camera.updateProjectionMatrix();camera.updateMatrixWorld()
  if(!board&&lens===1)board=consoleRig(scene)
  if(board){board.root.visible=lens===1&&!id.startsWith('orbit');if(lens===1)board.update(camera,readout)}
  if(!beam){
   beam=new T.SpotLight(0xe6f6ff,260,.0,.59,.65,1.5);scene.add(beam,beam.target)
  }
  beam.visible=!!p.lights
  if(beam.visible){
   beam.position.copy(ground).addScaledVector(f,nose[0]);beam.position.y+=nose[1]
   beam.target.position.copy(ground).addScaledVector(f,13);beam.target.position.y=grade(13)
  }
 }
 return {paint,reset(){hide();station?.(null,false);hopper?.(null,false);for(const r of Object.values(rigs))r.root.visible=false}}
}
