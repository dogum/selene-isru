import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {location} from './quarry.js'

const {PI,sin,cos,hypot,atan2,acos}=Math
const S=x=>{x=Math.min(1,Math.max(0,x));return x*x*(3-2*x)}
const V=T.Vector3,up=new V(0,1,0)
const white=0xe3e1d6,iron=0x444950,dark=0x191d21,steel=0x929ca4,orange=0xed7215,soil=0x625c59
// One vertex-colour batch per rigid body. Pistons slide along their actual pin axes.
export function cutRig(scene,h){
 const root=new T.Group(),batches=new Map(),shell=new T.MeshStandardMaterial({vertexColors:true,roughness:.64,metalness:.27})
 scene.add(root)
 function group(parent,x=0,y=0,z=0){
  const g=new T.Group();parent.add(g);g.position.set(x,y,z);return g
 }
 function add(parent,g,color,x,y,z){
  if(g.index)g=g.toNonIndexed()
  g.translate(x,y,z)
  const c=new T.Color(color),n=g.attributes.normal,colors=new Float32Array(n.count*3)
  for(let i=0;i<n.count;i++){
   const f=.91+.09*n.getY(i)
   colors.set([c.r*f,c.g*f,c.b*f],i*3)
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  g.deleteAttribute('uv')
  if(!batches.has(parent))batches.set(parent,[])
  batches.get(parent).push(g)
 }
 const box=(p,c,x,y,z,w,d,l,a=0)=>add(p,new T.BoxGeometry(w,d,l).rotateX(a),c,x,y,z)
 const shellBox=(p,c,x,y,z,w,d,l,r=.04)=>add(p,new RoundedBoxGeometry(w,d,l,1,r),c,x,y,z)
 const cyl=(p,c,x,y,z,r,l,a=0,b=0)=>add(p,new T.CylinderGeometry(r,r,l,16).rotateX(a).rotateZ(b),c,x,y,z)
 const pin=(p,x,y,w)=>{cyl(p,iron,x,y,0,.155,w,PI/2);cyl(p,steel,x,y,0,.097,w+.06,PI/2)}
 const rams=[]
 function ram(parent,start,end){
  const barrel=group(parent),shaft=group(parent)
  cyl(barrel,iron,0,.5,0,.083,1);cyl(barrel,orange,0,.45,0,.087,.78)
  cyl(shaft,steel,0,.5,0,.05,1)
  rams.push(()=>{
   const a=start(),b=end(),delta=b.clone().sub(a),len=delta.length()
   barrel.position.copy(a);shaft.position.copy(b)
   barrel.quaternion.setFromUnitVectors(up,delta.normalize())
   shaft.quaternion.setFromUnitVectors(up,delta.negate())
   barrel.scale.y=Math.min(len*.88,.9);shaft.scale.y=len-barrel.scale.y+.04
  })
 }
 const baseY=h(-59,-20),stand=group(root,-59,baseY,-20),head=group(stand,0,1.24,0)
 shellBox(stand,dark,0,.66,0,2.2,.52,2.25)
 for(const i of [-1,1])for(const j of [-1,1]){
  const x=i*1.13,z=j*1.13,y=h(x-59,z-20)-baseY
  box(stand,orange,x*.77,.72,z*.77,.9,.26,.9)
  cyl(stand,iron,x,.76,z,.184,.77);cyl(stand,steel,x,(y+.65)/2,z,.116,.65-y)
  cyl(stand,dark,x,y+.04,z,.39,.14)
 }
 cyl(stand,steel,0,1,0,1.05,.22);cyl(stand,dark,0,1.17,0,.97,.15)
 for(let i=0;i<32;i++)cyl(stand,iron,.97*sin(i*PI/16),1.13,.97*cos(i*PI/16),.045,.08)
 shellBox(head,orange,-.29,.15,0,2.52,.31,1.88)
 shellBox(head,white,-.99,.69,0,1.1,.86,1.82)
 for(let i=0;i<11;i++)box(head,dark,-1.56,.67,-.74+i*.148,.06,.57,.081)
 for(let s of [-1,1]){
  box(head,iron,-.99,.57,s*.92,1.08,.21,.06)
  box(head,orange,-1.36,.7,s*.95,.16,.83,.04)
  box(head,iron,.1,.48,s*.31,.65,.58,.14)
  cyl(head,steel,-.74,1.57,s*.69,.04,.99)
  cyl(head,orange,-.74,2.06,s*.69,.094,.16)
 }
 // Removable drive covers, fins, corner guards and hoisting eyes.
 shellBox(head,iron,-.99,1.14,0,.82,.07,1.52)
 for(let i=-6;i<=6;i++)box(head,steel,-.99,1.188,i*.108,.69,.041,.041)
 for(const a of [-1,1]){
  for(const b of [-1,1]){
   cyl(head,steel,-1.565,.68+.326*a,.831*b,.041,.04,0,PI/2)
   cyl(stand,steel,1.13*a,.97,1.13*b,.192,.044)
  }
  box(head,orange,-1.59,.27,.72*a,.052,.13,.32)
  shellBox(head,steel,-.16,.43,.79*a,.39,.24,.27)
  for(let j=0;j<3;j++)cyl(head,iron,-.3+j*.125,.574,.79*a,.039,.074)
 }
 const boom=group(head,0,.7),stick=group(head),scoop=group(head)
 for(const [p,l,w] of [[boom,2.65,.5],[stick,2.25,.33]]){
  box(p,orange,l/2,0,0,l,.34,w)
  box(p,iron,l/2,-.18,0,l,.047,w+.05)
  for(const s of [-1,1]){
   box(p,white,l*.52,.02,s*w*.51,l*.47,.145,.018)
   box(p,dark,l*.45,.2,s*.12,l*.8,.043,.043)
  }
  pin(p,0,0,w+.34)
 }
 pin(scoop,0,0,.95)
 box(scoop,iron,-.24,-.26,0,.13,.6,.96)
 box(scoop,steel,.08,-.55,0,.78,.09,1.03)
 for(const s of [-1,1])box(scoop,iron,.06,-.32,s*.48,.7,.47,.05)
 for(let i=-3;i<=3;i++)box(scoop,orange,.5,-.54,.139*i,.21,.11,.073)
 const dirt=group(scoop,.07,-.51,0)
 box(dirt,soil,0,.188,0,.52,.36,.88)
 const local=(g,x,y,z)=>()=>new V(x,y,z).applyQuaternion(g.quaternion).add(g.position)
 for(const s of [-.45,.45])ram(head,()=>new V(.81,.28,s),local(boom,1.5,-.08,s))
 ram(head,local(boom,1.28,.26,0),local(stick,-.18,.32,0))
 ram(head,local(stick,.93,.21,0),local(scoop,.01,.21,0))
 const bank=group(root,-59,h(-59,-24)-.25,-24)
 add(bank,new T.IcosahedronGeometry(1,2).scale(1.66,1.16,1.5),soil,0,0,0)
 for(let i=0;i<76;i++){
  const a=i*2.4,r=Math.sqrt(i/76)
  add(bank,new T.DodecahedronGeometry(.12+.105*sin(i*4)**2),i%2?0x817a70:0x504d4b,1.45*r*cos(a),1.08*Math.sqrt(1-r*r),1.42*r*sin(a))
 }
 // Bidirectional electric tipper. Front wheels face the excavation.
 const frame=group(root),truck=group(frame),bed=group(truck,0,1.46,1.31),gate=group(bed,0,.78,0)
 box(truck,dark,0,.75,0,1.75,.5,3.54)
 shellBox(truck,white,0,.9,0,1.83,.31,3.6)
 box(truck,iron,0,1.1,0,1.92,.14,3.66)
 shellBox(truck,orange,0,1.42,-1.55,1.93,.72,.57)
 box(truck,dark,0,1.57,-1.85,1.77,.28,.07)
 for(let i=-3;i<=3;i++)box(truck,steel,i*.17,1.56,-1.9,.046,.24,.05)
 box(bed,iron,0,0,-1.2,2.22,.17,2.4)
 box(bed,white,0,.45,-2.37,2.23,.86,.13)
 shellBox(gate,orange,0,-.34,0,2.19,.71,.12)
 for(let s of [-1,1]){
  const x=s*1.052
  shellBox(bed,white,x,.44,-1.21,.134,.79,2.45)
  box(bed,orange,x,.836,-1.21,.18,.096,2.53)
  for(let j=0;j<6;j++)box(bed,steel,x*1.07,.44,-.16-j*.411,.047,.68,.084)
  box(truck,dark,s*.81,1.69,-1.6,.16,1.21,.14)
  box(truck,0xffdd9d,s*.81,2.32,-1.6,.2,.12,.19)
  ram(truck,()=>new V(s*.69,1.03,.27),local(bed,s*.69,-.08,-1.89))
 }
 // Structural cradle under the dump body. Gate pivots ride on the bed.
 for(const a of [-1,1]){
  box(truck,iron,.84*a,1.27,.07,.114,.215,2.6)
  box(truck,steel,.84*a,1.334,.07,.129,.047,2.67)
  cyl(truck,iron,.86*a,1.417,1.31,.132,.51,0,PI/2)
  cyl(truck,steel,1.113*a,1.417,1.31,.062,.036,0,PI/2)
  box(truck,orange,.89*a,1.16,.04,.11,.088,3.27)
  for(let j=0;j<12;j++)box(truck,dark,.95*a,1.16,-1.41+.25*j,.02,.093,.11)
  cyl(bed,iron,a, .78,0,.099,.32,0,PI/2)
  cyl(bed,steel,a*1.16,.78,0,.061,.038,0,PI/2)
  for(const z of [-1.19,0,1.19])cyl(truck,dark,a*.87,.544,z,.135,.55,0,PI/2)
  shellBox(truck,iron,.73*a,.89,1.82,.4,.24,.12)
  box(truck,0xe04719,.74*a,.94,1.891,.22,.069,.027)
  box(truck,white,.74*a,.842,1.891,.22,.046,.027)
  box(gate,white,.87*a,-.41,.075,.09,.39,.028)
  for(let j=0;j<4;j++)box(gate,iron,.87*a,-.55+.095*j,.095,.09,.045,.018)
 }
 shellBox(truck,iron,0,.71,1.85,1.64,.134,.19)
 for(let i=-4;i<=4;i++)box(truck,dark,i*.093,.91,1.815,.052,.193,.06)
 box(gate,iron,0,-.355,.066,1.342,.455,.044)
 for(let j=-3;j<=3;j++)box(gate,steel,.18*j,-.355,.094,.048,.369,.031)
 for(let i=-2;i<=2;i++)box(gate,orange,i*.238,-.14,.11,.115,.051,.018)
 const ore=group(bed,0,.09,-1.19)
 box(ore,soil,0,.24,0,1.95,.48,2.18)
 for(let i=0;i<38;i++)add(ore,new T.IcosahedronGeometry(.18),i%2?soil:0x736d65,.8*sin(8*i),.46+.075*cos(i),.9*sin(i*.72))
 const wheels=[]
 for(const x of [-1.13,1.13])for(const z of [-1.19,0,1.19]){
  const w=group(frame,x,0,z);wheels.push(w)
  for(const [r,l,c] of [[.46,.38,dark],[.34,.402,steel],[.265,.42,iron],[.15,.444,orange],[.085,.48,dark]])cyl(w,c,0,0,0,r,l,0,PI/2)
  for(let j=0;j<8;j++)cyl(w,steel,0,.212*cos(j*PI/4),.212*sin(j*PI/4),.024,.442,0,PI/2)
  for(let i=0;i<24;i++){
   const a=i*PI/12
   box(w,iron,0,.467*cos(a),.467*sin(a),.393,.044,.069,a)
  }
 }
 const mill=group(root,-55,h(-55,-3),-3),stock=group(mill,0,.32,0)
 box(mill,dark,0,.19,0,2.41,.48,1.99)
 box(stock,soil,0,.31,0,2.05,.61,1.67)
 for(let s of [-1,1]){
  box(mill,steel,s*1.11,.67,0,.16,1,2)
  box(mill,orange,s*1.11,1.18,0,.21,.12,2.1)
  box(mill,white,0,.64,s*.94,2.22,.92,.13)
  for(let i=-5;i<=5;i++)box(mill,iron,i*.183,1.112,s*.94,.086,.065,.14)
  box(mill,iron,s*1.12,1,1.27,.19,2.28,.35)
  cyl(mill,orange,s*1.12,2.16,1.27,.13,.22)
 }
 shellBox(mill,white,0,1.33,1.27,2.45,1.61,.56)
 for(let i=-6;i<=6;i++)box(mill,iron,i*.15,1.49,1.56,.071,.85,.04)
 // Bin skid, throat grate, vibrator and inspection plate.
 for(const s of [-1,1]){
  box(mill,steel,s*.97,.26,0,.144,.21,2.17)
  for(let j=-1;j<=1;j++)cyl(mill,iron,s*.97,.09,j*.82,.148,.25)
  shellBox(mill,iron,s*1.2,.71,0,.14,.49,1.27)
  cyl(mill,orange,s*1.34,.68,0,.19,.22,0,PI/2)
  cyl(mill,steel,s*1.48,.68,0,.102,.078,0,PI/2)
  box(mill,orange,s*1.147,1.34,1.56,.092,1.39,.062)
 }
 for(let i=-6;i<=6;i++)box(mill,steel,i*.152,.49,0,.052,.079,1.85)
 box(mill,iron,0,.805,1.576,1.97,.217,.066)
 for(let i=-8;i<=8;i++)box(mill,i<0?orange:steel,.107*i,.8,1.617,.064,.109,.019)
 const grains=new T.InstancedMesh(new T.IcosahedronGeometry(.065),new T.MeshStandardMaterial({color:soil}),72)
 grains.frustumCulled=false;root.add(grains)
 const grain=new T.Object3D()
 for(const [g,parts] of batches){
  const mesh=new T.Mesh(mergeGeometries(parts),shell)
  mesh.castShadow=mesh.receiveShadow=true;g.add(mesh)
  for(const p of parts)p.dispose()
 }
 batches.clear()
 return {root,mill,wheels,bed,boom,head,grains,update(q){
  root.visible=!!q
  if(!q)return
  const {x,z}=location(q),u=q.u,d=q.job==='dig'?u:0,t=q.job==='tip'?u:0
  frame.position.set(x,0,z)
  let mean=0,roll=0,slope=0
  for(const w of wheels){
   const a=w.position.x,b=w.position.z,y=h(x+a,z+b)
   w.position.y=y+.489;w.rotation.x=(z+20)/.489
   mean+=y/6;roll+=y/a/6;if(b)slope+=y/b/4
  }
  truck.position.y=mean-.043*q.bed/160
  truck.rotation.set(-Math.atan(slope),0,Math.atan(roll))
  const tip=S(t/.45)-S((t-.65)/.35)
  bed.rotation.x=tip*1.07;gate.rotation.x=-tip*1.72
  const dump=S((t-.27)/.36)
  ore.visible=q.bed>0&&dump<1;ore.scale.y=Math.max(.001,q.bed/160*(1-dump))
  stock.scale.y=Math.max(.001,(q.bin+q.bed*dump+q.batch*(1-u))/160)
  stock.visible=stock.scale.y>.001
  const release=S((d-.58)/.12)
  const lift=S((d-.17)/.25)-S((d-.86)/.14)
  head.rotation.y=PI/2*(1-S((d-.29)/.27)+S((d-.73)/.23))
  const reach=4.36-.68*S(d/.2)+.32*lift+.68*S((d-.8)/.2)
  const rise=h(-59,-24)-baseY+.51-.47*sin(PI*Math.min(1,d/.19))+lift*(h(-55,-20)+3.19-h(-59,-24))
  const dy=rise-1.24,len=hypot(reach,dy)
  const a=atan2(dy,reach)+acos(Math.min(1,(len*len+2.65**2-2.25**2)/(5.3*len)))
  boom.rotation.z=a;stick.position.set(2.65*cos(a),.7+2.65*sin(a),0)
  stick.rotation.z=atan2(.7+dy-stick.position.y,reach-stick.position.x)
  scoop.position.set(reach,rise,0)
  scoop.rotation.z=-.46+.7*S(d/.18)-1.52*(release-S((d-.72)/.11))-.7*S((d-.84)/.16)
  const fill=S((d-.07)/.13)*(1-release)
  dirt.visible=fill>0;dirt.scale.y=Math.max(.001,fill)
  bank.scale.y=.32+.68*(q.bank+q.bucket*(1-S((d-.07)/.13)))/1280
  if(q.job==='dig')ore.scale.y+=release*.5
  if(release)ore.visible=true
  for(const update of rams)update()
  grains.count=0
  // Ballistic stream, 1.62 m/s². Start times staggered across the gate.
  for(let i=0;i<72&&(d||t);i++){
   const age=t?t*5-1.37-i*.018:d*8-4.72-i*.011
   if(age<0)continue
   const Y=(t?mean+1.77:mean+3.12)-.81*age*age
   if(Y<(t?mill.position.y+.64:mean+1.66))continue
   grain.position.set(x+sin(i*2.4)*(t?.89:.37),Y,z+(t?1.43+age*1.55:cos(i)*.43))
   grain.rotation.set(age*4,i,age*7);grain.updateMatrix();grains.setMatrixAt(grains.count++,grain.matrix)
  }
  grains.instanceMatrix.needsUpdate=true
 }}
}
