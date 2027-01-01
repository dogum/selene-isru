import {moved} from './layout-site.js'
import {receiver} from './depot.js'
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {podCase,tintPod} from './depot-rig.js'
import {yard,port,flightPose,padOf} from './industry.js'
export {makeAnnex} from './annex.js'
const pearl=0xe3e1d4,steel=0x919599,coal=0x22242c,black=0x111621,gold=0xd99732,orange=0xe8691b,blue=0x19779b,light=0x9df7ff
const tau=Math.PI*2
const stencil=['KITE    /    01','H₂','O₂','CRYO   /   02','LP   /   01','CAUTION    HOT']
// Each model owns one small sheet. Keep the labels with their parent so the
// field guide can release its copy without invalidating an in-world texture.
function paint(){
 const c=document.createElement('canvas');c.width=512;c.height=512
 const ctx=c.getContext('2d')
 ctx.fillStyle='#fff';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.font='900 54px Arial, sans-serif'
 stencil.forEach((s,i)=>ctx.fillText(s,256,i*64+34,490))
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 return new T.MeshStandardMaterial({map,alphaTest:.48,roughness:.71,vertexColors:true})
}
// Batch fixed equipment by surface finish rather than by every fitting.
function kit(){
 const root=new T.Group(),bins=[[],[],[],[]],p=new T.Vector3(),axis=new T.Vector3(0,1,0)
 function add(g,c,x,y,z,bin){
  if(g.index)g=g.toNonIndexed()
  g.translate(x,y,z)
  const n=g.attributes.normal,a=new Float32Array(n.count*3),color=new T.Color(c)
  for(let i=0;i<n.count;i++){
   const v=.91+.09*n.getY(i)
   a[i*3]=color.r*v;a[i*3+1]=color.g*v;a[i*3+2]=color.b*v
  }
  g.setAttribute('color',new T.BufferAttribute(a,3))
  bins[bin??(c===light?2:[gold,steel].includes(c)?1:0)].push(g)
 }
 function box(c,x,y,z,w,h,d,r=0){add(r?new RoundedBoxGeometry(w,h,d,2,r):new T.BoxGeometry(w,h,d),c,x,y,z)}
 function can(c,x,y,z,r,h,t=r,n=32){add(new T.CylinderGeometry(t,r,h,n),c,x,y,z)}
 function cap(c,x,y,z,r,h){add(new T.SphereGeometry(r,24,12).scale(1,h/r,1),c,x,y,z)}
 function pipe(c,r,x,y,z,a,b,d){
  p.set(a-x,b-y,d-z);const len=p.length()
  const geo=new T.CylinderGeometry(r,r,len,10).applyQuaternion(new T.Quaternion().setFromUnitVectors(axis,p.normalize()))
  add(geo,c,(x+a)/2,(y+b)/2,(z+d)/2)
 }
 function mark(id,c,x,y,z,w,h,yaw=0,flat=false){
  if(typeof document==='undefined')return
  const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setY(i,(7-id+.01+uv.getY(i)*.98)/8)
  if(flat)g.rotateX(-Math.PI/2)
  add(g.rotateY(yaw),c,x,y,z,3)
 }
 function band(c,x,y,z,r,width,n=24){
  add(new T.TorusGeometry(r,width,6,n).rotateX(Math.PI/2),c,x,y,z)
 }
 function finish(){
  for(const [i,b] of bins.entries())if(b.length){
   const mat=i===3?paint():i===2?new T.MeshBasicMaterial({vertexColors:true,toneMapped:false}):new T.MeshStandardMaterial({vertexColors:true,metalness:i?.58:.22,roughness:i?.37:.63})
   const mesh=new T.Mesh(mergeGeometries(b),mat)
   mesh.castShadow=i<2;mesh.receiveShadow=i!==2;root.add(mesh)
   for(const g of b)g.dispose()
  }
  return root
 }
 return {box,cap,pipe,can,add,mark,band,finish}
}
export function makeRefinery(ground=()=>-.41){
 const {box,cap,pipe,can,mark,band,finish}=kit()
 box(coal,0,.43,0,6.8,.32,3.4,.08)
 for(const side of [-1,1]){
  box(steel,0,.61,1.64*side,6.74,.07,.09)
  for(let k=-3;k<=3;k++){
   box(black,k,.43,1.698*side,.79,.145,.04)
   box(orange,k-.33,.43,1.721*side,.08,.145,.02)
  }
  for(const j of [-1,1]){
   const x=j*3,z=1.46*side,y=ground(x,z)
   can(steel,x,(y+.25)/2,z,.115,.25-y)
   can(orange,x,.26,z,.192,.34)
   can(black,x,y+.012,z,.311,.124,.282,10)
   can(steel,x,y+.096,z,.241,.09,.16,10)
   can(coal,x,.118,z,.197,.063)
  }
 }
 for(const s of [-1,1]){
  const x=s*1.9,c=s>0?blue:orange
  can(black,x,.78,0,1.08,.4)
  can(pearl,x,2.61,0,.97,3.25)
  cap(pearl,x,4.23,0,.97,.56)
  for(let j=0;j<3;j++)can(j===1?c:coal,x,1.35+1.23*j,0,.988,j===1?.21:.095)
  for(let j=0;j<14;j++){
   const a=j*tau/14
   can(steel,x+.988*Math.cos(a),3.89,.988*Math.sin(a),.028,.108,.028,6)
  }
  can(coal,x,4.81,0,.26,.28)
  can(steel,x,5,0,.15,.125)
  // Paired insulated lines end in separate headers. Break flanges and
  // dedicated isolation valves keep hydrogen and oxygen runs distinct.
  const dx=.322*s
  pipe(steel,.085,x,5,0,dx,5,0)
  can(steel,dx,4.302,0,.086,1.46)
  cap(steel,dx,5,0,.093,.093)
  for(let k=0;k<4;k++)can(k===2?c:coal,dx,3.813+k*.29,0,.123,k===2?.19:.062)
  for(const j of [-1,1]){
   const u=x+j*.356
   box(steel,u,3.28,.924,.078,.488,.127)
   // Instrumented vent ports on the shielded rear of each tank.
   pipe(steel,.039,u,3.89,-.909,u,4.382,-.909)
   can(c,u,4.411,-.909,.069,.086)
   can(coal,u,4.469,-.909,.084,.037)
  }
  box(coal,x,3.24,1.002,.852,.626,.088,.025)
  box(c,x,3.236,1.055,.782,.546,.029)
  mark(s<0?1:2,pearl,x,3.262,1.074,3.06,.472)
  for(let i=0;i<9;i++)box(black,x+s*.681,1.478+i*.113,.743,.105,.019,.091)
  // A level glass, mounting clips and protective rail.
  can(steel,x+s*.637,1.957,.763,.034,1.32)
  for(const y of [1.354,2.587])can(coal,x+s*.637,y,.763,.061,.129)
  for(const y of [1.33,3.791])band(steel,x,y,0,.987,.019,32)
  for(let j=-2;j<=2;j++)box(steel,x+.108*j,.836,1.026,.064,.299,.104)
  for(const side of [-1,1]){
   const u=x+side*.47
   pipe(steel,.047,u,1,.967,u,4.22,.967)
   for(let k=0;k<3;k++)can(coal,u,1.22+1.32*k,.967,.078,.142)
  }
  pipe(c,.079,x,.91,1.23,dx,.91,1.23)
  pipe(steel,.081,dx,.91,1.23,dx,.91,.94)
  for(let n=0;n<3;n++){
   const u=dx+s*(.2+.46*n)
   pipe(coal,.103,u,.91,1.23,u+s*.048,.91,1.23)
  }
  pipe(steel,.062,x,1.72,.91,x,1.72,1.22)
  can(steel,x,1.28,1.23,.06,.86)
  can(c,x,1.39,1.23,.15,.19)
  for(const y of [1.277,1.504])can(coal,x,y,1.23,.163,.043,.163,12)
  pipe(steel,.036,x,1.39,1.23,x,1.39,1.538)
  for(let i=0;i<8;i++){
   const a=i*tau/8,b=(i+1)*tau/8
   pipe(orange,.019,x+.146*Math.cos(a),1.39+.146*Math.sin(a),1.516,x+.146*Math.cos(b),1.39+.146*Math.sin(b),1.516)
   if(i%2===0)pipe(steel,.013,x,1.39,1.516,x+.146*Math.cos(a),1.39+.146*Math.sin(a),1.516)
  }
  // Rear service manifold and thermally isolated recovery tubes.
  for(let j=0;j<3;j++){
   const u=s*(.93+.229*j)
   can(steel,u,1.568,-1.042,.105,1.813)
   for(let y of [.796,2.341])can(c,u,y,-1.042,.114,.068)
   pipe(steel,.044,u,2.47,-1.042,u,2.47,-.611)
  }
  box(coal,s*.989,1.121,-1.188,1.017,.089,.086)
 }
 box(steel,0,2.14,0,1.38,3.03,1.72,.08)
 box(coal,0,2.03,.91,1.19,2.62,.18,.04)
 for(let i=0;i<18;i++)box(i%5===0?orange:steel,0,1+i*.081,1.05,1.03,.043,.16)
 box(black,0,2.92,1.02,.97,.59,.16)
 for(let i=0;i<6;i++)box(i===4?orange:light,-.345+i*.14,2.9,1.11,.077,.16,.025)
 box(black,0,3.423,.86,1.208,.276,.114)
 mark(3,pearl,0,3.423,.923,1.056,.157)
 for(const y of [3.868,4.799])box(coal,0,y,-.11,.891,.087,.181)
 box(coal,0,2.044,-.885,1.205,2.741,.147)
 for(let j=0;j<16;j++)box(steel,0,1.028+.135*j,-.988,1.049,.049,.123)
 return finish()
}
const engines=Array.from({length:4},(_,i)=>{
 const a=tau*(i+.5)/4
 return [Math.sin(a),Math.cos(a)]
})
export function makeHopper(){
 const {box,cap,pipe,can,add,mark,band,finish}=kit()
 // Bell cluster, insulated fuel tanks, four triangulated legs with dampers.
 can(steel,0,1.43,0,1.3,.22,1.5)
 can(black,0,1.8,0,.87,.921)
 for(const [x,z] of engines){
  const rod=(c,r,l,y,m,b)=>pipe(c,r,x*l,y,z*l,x*m,b,z*m)
  // Regenerative cooling rings around a hollow divergent bell. The throat
  // and plumbing move with the lift frame, even at the apex of the hop.
  const profile=[[.102,1.221],[.091,.88],[.174,.678],[.297,.419],[.319,.419],[.192,.697],[.118,.88],[.146,1.221]]
  add(new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),20),coal,.54*x,0,.54*z)
  for(const [r,y] of [[.316,.437],[.266,.532],[.194,.691],[.124,.888]])band(steel,.54*x,y,.54*z,r,.019,20)
  can(steel,.54*x,1.147,.54*z,.165,.298,.165,14)
  rod(steel,.045,.663,.998,1.041,1.376)
  // Harness two hold-down bars to a pivot above each landing shoe.
  pipe(coal,.115,x*2.48-z*.168,.249,z*2.48+x*.168,x*2.48+z*.168,.249,z*2.48-x*.168)
  for(const t of [-1,1]){
   pipe(steel,.064,x*2.48+t*z*.164,.249,z*2.48-t*x*.164,x*2.48+t*z*.206,.249,z*2.48-t*x*.206)
   can(steel,2.484*x+.257*t*z,.088,2.484*z-.257*t*x,.031,.057,.031,6)
  }
  cap(gold,x*1.05,1.97,z*1.05,.529,.59)
  can(coal,x*1.05,1.97,z*1.05,.533,.058)
  for(let i=0;i<3;i++)band(steel,1.05*x,1.7+.27*i,1.05*z,i===1?.534:.471,.015)
  pipe(steel,.046,x*1.05,1.97,z*1.05,x*1.05,1.97,z*1.49)
  can(coal,1.05*x,1.97,1.49*z,.082,.149)
  for(const j of [-1,1]){
   const a=1.22+j*.182
   pipe(steel,.043,x*a,1.462,z*(2.44-a),x*a,2.446,z*(2.44-a))
  }
  rod(steel,.052,.89,1.3,2.48,.23)
  rod(black,.11,1.28,2.56,2.48,.27)
  rod(orange,.145,1.49,2.16,1.95,1.28)
  rod(steel,.098,1.96,1.3,2.48,.17)
  for(let k=0;k<4;k++){
   const r=1.55+.102*k,h=2.043-.194*k
   rod(k===2?pearl:coal,.151,r,h,r+.034,h-.068)
  }
  rod(coal,.145,2.311,.59,2.384,.431)
  cap(steel,x*1.422,2.329,z*1.422,.165,.165)
  can(steel,x*2.48,.12,z*2.48,.37,.21,.21)
  can(black,x*2.48,.04,z*2.48,.39,.08)
  for(const t of [-1,1])pipe(coal,.04,x*1.15+t*z*.63,1.46,z*1.15-t*x*.63,x*2.46,.28,z*2.46)
 }
 can(coal,0,2.52,0,1.56,.23)
 for(let i=0;i<24;i++){
  const a=i*tau/24,u=Math.sin(a),v=Math.cos(a)
  add(new T.BoxGeometry(.095,.139,.076).rotateY(a),i%6===0?orange:steel,u*1.546,2.522,v*1.546)
  can(black,u*1.196,3.067,v*1.196,.028,.058,.028,6)
 }
 band(steel,0,2.398,0,1.54,.028,32)
 can(pearl,0,2.77,0,1.53,.31,1.3,12)
 can(orange,0,2.99,0,1.32,.126,1.32,12)
 box(pearl,0,3.61,0,2.08,1.23,1.93,.14)
 for(const s of [-1,1]){
  box(black,0,3.62,s*.975,1.42,1.04,.09,.043)
  box(steel,0,3.62,s*1.026,1.29,.91,.074,.034)
  for(let j=0;j<7;j++)box(coal,0,3.33+j*.09,s*1.07,1.09,.044,.04)
  box(black,0,3.953,s*1.072,1.144,.201,.039)
  mark(0,pearl,0,3.957,s*1.096,1.01,.157,s>0?0:Math.PI)
  for(const q of [-1,1]){
   box(coal,q*.835,3.63,s*.95,.121,1.126,.13)
   box(orange,q*.835,3.93,s*1.03,.16,.23,.089)
   for(let y of [3.249,3.684]){
    box(steel,q*.835,y,s*1.035,.168,.138,.066)
    pipe(black,.038,q*.835,y,s*1.061,q*.835,y,s*1.092)
   }
   // Lifting eyes and vented corner bumpers.
   add(new T.TorusGeometry(.086,.025,6,12),steel,q*.83,4.241,s*.671)
   box(black,q*.839,4.206,s*.671,.262,.086,.143)
   can(steel,s*1.141,3.084,q*.441,.105,.119,.08,10)
   can(black,s*1.141,3.161,q*.441,.063,.041,.063,10)
  }
  box(black,s*1.052,3.65,0,.063,.92,1.7)
  for(let j=0;j<6;j++){
   const z=-.683+j*.273
   for(let k=0;k<4;k++)box((j+k)%3?0x243e61:0x2b466f,s*1.09,3.366+k*.202,z,.04,.195,.263)
   box(steel,s*1.112,3.665,z,.007,.798,.011)
  }
  for(const y of [3.22,4.106])box(steel,s*1.085,y,0,.109,.038,1.719)
  pipe(steel,.021,s*1.11,3.191,.738,s*1.235,3.091,.692)
 }
 can(coal,0,4.25,0,.78,.113)
 cap(pearl,0,4.37,0,.585,.275)
 band(steel,0,4.33,0,.593,.028)
 band(black,0,4.264,0,.78,.019)
 for(let k=0;k<12;k++)can(steel,.688*Math.sin(tau*k/12),4.327,.688*Math.cos(tau*k/12),.026,.043,.026,6)
 can(coal,.703,4.338,-.335,.098,.193)
 can(steel,.703,4.703,-.335,.019,.621,.012,8)
 can(orange,.703,5.011,-.335,.024,.077)
 can(coal,-.68,4.381,0,.096,.167)
 can(steel,-.68,4.53,0,.03,.85)
 can(orange,-.68,4.97,0,.075,.13)
 box(black,0,4.24,.85,.8,.252,.34,.046)
 for(const i of [-1,1])box(light,i*.224,4.26,1.032,.21,.095,.028)
 pipe(steel,.104,0,4.25,1.012,0,4.25,1.076)
 pipe(black,.076,0,4.25,1.077,0,4.25,1.102)
 pipe(blue,.042,0,4.25,1.104,0,4.25,1.118)
 return finish()
}
export function makePad(){
 const {can,box,add,mark,finish}=kit()
 can(coal,0,-.65,0,5.87,1.81,5.68,16)
 can(steel,0,.268,0,5.62,.065,5.62,16)
 can(black,0,.311,0,5.42,.05,5.42,16)
 can(orange,0,.34,0,3.76,.022,3.76,32)
 can(coal,0,.354,0,3.57,.016)
 for(let i=0;i<16;i++){
  const a=i*tau/16,x=5.23*Math.cos(a),z=5.23*Math.sin(a)
  // Radial expansion joints, visual fiducials and a recessed servicing
  // channel outside the hot zone.
  const arc=(r,y,w,h,d,c)=>add(new T.BoxGeometry(w,h,d).rotateY(-a),c,r*Math.cos(a),y,r*Math.sin(a))
  arc(4.488,.339,1.391,.008,.039,0x393d44)
  arc(4.916,.346,.169,.009,1.599,coal)
  arc(4.547,.346,.342,.012,i%4===0?.923:.071,i%4===0?orange:steel)
  for(const j of [-1,1]){
   const b=a+.114*j
   can(steel,5.123*Math.cos(b),.351,5.123*Math.sin(b),.061,.036,.061,6)
  }
  arc(5.732,-.397,.191,1.217,.234,steel)
  can(black,x,.366,z,.22,.062,.179,12)
  can(orange,x,.39,z,.131,.162)
  can(light,x,.511,z,.093,.102)
 }
 for(let j=-1;j<=1;j++)box(pearl,j*1.31,.378,0,j? .35:2.52,.018,j?3.4:.31)
 for(const i of [-1,1]){
  mark(4,pearl,0,.366,i*4.137,2.813,.471,i===1?0:Math.PI,true)
  mark(5,pearl,i*4.134,.366,0,2.533,.416,i*Math.PI/2,true)
  for(const j of [-1,1])can(black,i*2.978,.372,j*.526,.126,.028,.126,8)
 }
 return finish()
}
export function spaceRig(world){
 const {scene,height}=world
 let pad,plant,ship,exhaust,led,pod
 const base=height(port.x,port.z)+1.2
 return o=>{
  const fixed=!!o?.refinery&&!moved(o,'refinery')
  if(fixed&&!plant){
   const y=height(yard.x,yard.z)+.4
   plant=makeRefinery((u,v)=>Math.min(.03,height(yard.x+u,yard.z+v)-y))
   plant.name='Cryogenic skid';plant.position.set(yard.x,y,yard.z)
   led=new T.Mesh(new T.BoxGeometry(.22,.09,.04),new T.MeshBasicMaterial({color:0xffa643}))
   led.position.set(0,3.19,1.12);plant.add(led);scene.add(plant)
  }
  if(plant){
   plant.visible=fixed
   led.material.color.setHex(o?.refineryKW?0x37efcc:0xffa643)
  }
  if(o?.pad&&!pad){
   pad=makePad();ship=makeHopper()
   pad.name='Cargo pad';ship.name='Kite'
   pad.position.set(port.x,base,port.z);scene.add(pad,ship)
   exhaust=new T.Group();exhaust.name='Engine plumes'
   // One merged layer per gas colour. Four tapered, fading plumes leave
   // their respective throats, with no simulated atmosphere or smoke.
   for(const [start,end,h,c] of [[.173,.449,2.36,0xc2fcff],[.245,.846,4.57,0x4378fb]]){
    const tubes=engines.map(([x,z])=>{
     const tube=new T.CylinderGeometry(start,end,h,12,3,true).translate(.54*x,-h/2,.54*z)
     const p=tube.attributes.position,a=new Float32Array(p.count*4)
     for(let i=0;i<p.count;i++)a.set([1,1,1,.74*(1+p.getY(i)/h)**2],i*4)
     tube.setAttribute('color',new T.BufferAttribute(a,4))
     return tube
    })
    const m=new T.MeshBasicMaterial({color:c,vertexColors:true,transparent:true,blending:T.AdditiveBlending,depthWrite:false})
    exhaust.add(new T.Mesh(mergeGeometries(tubes),m))
    tubes.forEach(g=>g.dispose())
   }
   exhaust.position.y=.421;ship.add(exhaust)
  }
  if(!pad)return
  ship.visible=!!o?.pad
  pad.visible=ship.visible&&!moved(o,'pad')
  if(!o?.pad)return
  const f=o.flight,t=f?.t||0,origin=padOf(o),p=flightPose(t,height,f?.trim,origin)
  const dock=origin.stop||receiver,yaw=Math.atan2(origin.z-dock.z,dock.x-origin.x)
  ship.position.set(p.x,p.y,p.z)
  ship.rotation.set(0,yaw,-p.tilt)
  // The gantry releases the pod at t=40. Match its exact position and
  // orientation in ship coordinates before the return burn begins.
  if(f?.pod&&t>=40){
   if(!pod){pod=podCase();ship.add(pod)}
   pod.rotation.y=-yaw
   pod.position.set(-2.16*Math.cos(yaw),4.87-1.56,-2.16*Math.sin(yaw))
   tintPod(pod,f.id);pod.visible=true
  }else if(pod)pod.visible=false
  exhaust.visible=!!f&&p.burn
  exhaust.scale.y=.94+.18*Math.sin(t*71)
 }
}
