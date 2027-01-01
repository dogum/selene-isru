// GR-01. SI units. +X is the cutter end. The suspension, tool carriers,
// rotating tools and opening gate all follow a saved machine pose.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'

const {PI,sin,cos,abs,max,min,atan2,sqrt}=Math,Q=PI/2
const V=T.Vector3,Y=new V(0,1,0),flat=()=>0
const dark=0x14191e,slate=0x343b42,silver=0xbac2c4,titanium=0x818a91,
 white=0xe5e6df,amber=0xf58a18,red=0xd4401b,blue=0x3d8b9e,bronze=0x9d682c
const clamp=x=>max(0,min(1,x))
const part=(parent,name,x=0,y=0,z=0)=>{
 const g=new T.Group()
 parent.add(g);g.name=name;g.position.set(x,y,z)
 return g
}

// One batch per moving link, with separate glass, dust and light sources.
function tooling(){
 const paint=new T.MeshStandardMaterial({vertexColors:true,metalness:.29,roughness:.47})
 const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.63,roughness:.38})
 const glass=new T.MeshStandardMaterial({vertexColors:true,metalness:.61,roughness:.13})
 const soil=new T.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:true})
 const lit=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const bins=new Map()
 function add(p,c,x,y,z,g,mat=paint){
  if(g.index)g=g.toNonIndexed()
  g.translate(x,y,z);g.deleteAttribute('uv')
  const n=g.attributes.normal,colors=new Float32Array(3*n.count),base=new T.Color(c)
  for(let i=0;i<n.count;i++){
   const k=mat===lit?1:.86+.14*n.getY(i)
   colors[i*3]=base.r*k;colors[i*3+1]=base.g*k;colors[i*3+2]=base.b*k
  }
  g.setAttribute('color',new T.BufferAttribute(colors,3))
  if(!bins.has(p))bins.set(p,new Map())
  const map=bins.get(p)
  if(!map.has(mat))map.set(mat,[])
  map.get(mat).push(g)
 }
 function box(p,c,x,y,z,w,h,d,r=0,a=0,b=0,m){
  const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
  add(p,c,x,y,z,g.rotateX(a).rotateZ(b),m)
 }
 const cyl=(p,c,x,y,z,r,l,axis='y',n=14,m)=>add(p,c,x,y,z,new T.CylinderGeometry(r,r,l,n).rotateX(axis==='z'?Q:0).rotateZ(axis==='x'?Q:0),m)
 function tube(p,c,r,points,n=8){
  const path=new T.CatmullRomCurve3(points.map(v=>new V(...v)))
  add(p,c,0,0,0,new T.TubeGeometry(path,n,r,6),paint)
 }
 function finish(){
  for(const [p,map] of bins)for(const [mat,list] of map){
   const model=new T.Mesh(mergeGeometries(list),mat)
   p.add(model);model.castShadow=model.receiveShadow=mat!==lit
   model.userData.heroDetail=true
   list.forEach(g=>g.dispose())
  }
  bins.clear()
 }
 return {box,cyl,tube,add,metal,glass,lit,soil,finish}
}

// A single atlas holds the two flank stencils, warning labels and ID strip.
function decals(body){
 if(typeof document==='undefined')return
 const c=document.createElement('canvas');c.width=512;c.height=256
 const ctx=c.getContext('2d')
 if(!ctx?.beginPath||!ctx.fillRect)return
 ctx.fillStyle='#151b23';ctx.fillRect(0,0,512,256)
 ctx.fillStyle='#efebe2';ctx.font='bold 92px Arial';ctx.fillText('GR-01',23,101)
 ctx.fillStyle='#ffb641';ctx.font='bold 37px monospace';ctx.fillText('EARTHWORKS   /   06',18,193)
 ctx.fillStyle='#efebe2';ctx.fillRect(18,211,178,8)
 for(let i=0;i<34;i++)ctx.fillRect(223+8*i,211,1+(7*i)%6,23)
 ctx.fillStyle='#ffb641'
 for(let i=0;i<3;i++){
  const x=361+44*i
  ctx.beginPath();ctx.moveTo(x,100);ctx.lineTo(x+20,29);ctx.lineTo(x+43,29);ctx.lineTo(x+23,100);ctx.fill()
 }
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const plates=[]
 for(const s of [-1,1]){
  const plate=new T.PlaneGeometry(.9,.45)
  if(s<0)plate.rotateY(PI)
  plate.rotateX(s*.292).translate(-.43,1.556,s*1.157)
  plates.push(plate)
 }
 const mesh=new T.Mesh(mergeGeometries(plates),new T.MeshStandardMaterial({map,roughness:.63}))
 body.add(mesh);mesh.userData.heroDetail=true
 plates.forEach(g=>g.dispose())
}

function chassis(body,k){
 const {box:B,cyl:C,tube,add,metal,glass,lit}=k
 B(body,dark,0,.699,0,3.31,.34,1.66,.061)
 B(body,slate,0,.91,0,3.48,.185,1.97,.036)
 B(body,white,0,1.053,0,3.41,.129,2.98,.033)
 // Bucket shell, visible overflow lips, flanged pivots and jacking points.
 B(body,slate,-.393,1.132,0,2.36,.087,1.84)
 B(body,titanium,.726,1.555,0,.112,.868,2.26)
 B(body,amber,.75,1.986,0,.142,.084,2.54)
 for(const s of [-1,1]){
  B(body,amber,-.429,1.55,s*1.06,2.361,.909,.103,0,s*.292)
  B(body,slate,-.429,1.55,s*.993,2.34,.89,.039,0,s*.292)
  B(body,amber,-.427,1.988,s*1.197,2.44,.086,.156,.021)
  B(body,silver,-.407,2.033,s*1.19,2.364,.013,.125,0,0,0,metal)
  for(const x of [-1.51,-1.03,.167,.653]){
   B(body,slate,x,1.559,s*1.126,.095,.9,.096,0,s*.292)
   B(body,silver,x,1.568,s*1.172,.042,.758,.021,0,s*.292)
   for(const t of [-1,1])C(body,silver,x,1.56+.293*t,s*(1.19+.087*t),.023,.021,'z',6)
  }
  B(body,dark,-.43,1.55,s*1.128,.96,.514,.036,.019,s*.292)
  B(body,slate,-.42,.973,1.49*s,2.734,.107,.077,.024)
  B(body,silver,-.42,1.031,1.485*s,2.682,.017,.078)
  for(let j=0;j<18;j++)B(body,titanium,-1.423+.127*j,1.126,1.344*s,.04,.021,.263)
  for(let i=-1;i<2;i++){
   B(body,dark,i*1.086,.856,.91*s,.27,.11,.137)
   B(body,amber,i*1.086,.978,s*1.538,.223,.078,.021)
  }
  // Shielded service lines along the upper fender and a grab bar.
  for(let i=0;i<2;i++)tube(body,i?dark:amber,.026,[[-1.36,1.131,s*(1.169+i*.06)],[-1.31,1.21,s*(1.169+i*.06)],[.54,1.21,s*(1.169+i*.06)],[.65,1.17,s*(1.169+i*.06)]])
  tube(body,white,.025,[[-1.5,1.126,1.397*s],[-1.5,1.319,1.395*s],[-1.351,1.369,1.395*s],[-1.096,1.35,1.395*s],[-1.067,1.128,1.395*s]],10)
  C(body,titanium,-1.601,1.875,s*1.176,.095,.283,'z',16,metal)
  C(body,dark,-1.601,1.875,s*1.32,.067,.026,'z',8)
  B(body,red,-1.667,.918,s*1.105,.076,.137,.429,.021)
  B(body,0xff4028,-1.708,.936,s*1.105,.008,.052,.357,0,0,0,lit)
  B(body,slate,1.219,1.441,1.261*s,.839,.64,.287,.046)
  B(body,white,1.208,1.5,1.31*s,.765,.503,.214,.042)
  B(body,dark,1.17,1.463,1.42*s,.566,.327,.055,.021)
  for(let i=0;i<8;i++)B(body,silver,.946+i*.065,1.461,1.451*s,.027,.254,.03)
 }
 // Power electronics with castellated cooling stack and tow lugs.
 B(body,white,1.193,1.496,0,.823,.794,2.325,.066)
 B(body,slate,1.624,1.421,0,.085,.48,1.213,.028)
 for(let i=-5;i<6;i++)B(body,titanium,1.676,1.418,i*.101,.053,.401,.034,0,0,0,metal)
 B(body,amber,1.655,1.735,0,.138,.093,2.25,.024)
 B(body,slate,1.196,1.889,0,.669,.034,1.38)
 for(let i=-7;i<=7;i++)B(body,titanium,1.196,1.919,i*.087,.612,.031,.031)
 for(const s of [-1,1]){
  B(body,dark,1.638,1.504,s*.889,.097,.309,.395,.034)
  for(const j of [-1,1]){
   const z=s*(.89+.09*j)
   C(body,titanium,1.731,1.493,z,.088,.101,'x',16,metal)
   C(body,0xbcdfff,1.789,1.493,z,.067,.019,'x',16,lit)
   C(body,0xfffdf1,1.801,1.493,z,.042,.008,'x',8,lit)
  }
  add(body,amber,1.721,1.039,s*.565,new T.TorusGeometry(.085,.031,6,14))
  B(body,dark,1.381,1.842,s*.974,.564,.13,.262,.021)
  B(body,amber,1.394,1.931,s*.976,.431,.061,.154)
 }
 // The survey mast carries a laser scanner on a rotating pedestal.
 C(body,slate,1.153,2.016,0,.178,.167)
 C(body,silver,1.153,2.22,0,.099,.364,'y',16,metal)
 C(body,amber,1.153,2.194,0,.101,.097)
 tube(body,dark,.021,[[1.308,1.924,.146],[1.339,2.141,.172],[1.259,2.341,.141],[1.13,2.358,.102]])
 const head=part(body,'Survey head',1.153,2.411)
 B(head,dark,0,0,0,.317,.228,1.015,.048)
 B(head,white,.018,.125,0,.432,.078,1.051,.024)
 for(const s of [-1,1]){
  C(head,titanium,.169,0,s*.349,.086,.083,'x')
  C(head,0x102c46,.219,0,s*.349,.066,.024,'x',16,glass)
  C(head,blue,.233,.019,s*.354,.018,.006,'x',8,lit)
  B(head,amber,0,0,.51*s,.317,.173,.022)
 }
 B(head,0x6ff0e6,.167,.007,0,.034,.041,.246,0,0,0,lit)
 C(head,slate,0,.203,0,.136,.081);C(head,0x1b3743,0,.267,0,.122,.054,'y',16,glass)
 C(head,white,0,.316,0,.134,.037)
 C(body,slate,.852,2.159,1.127,.032,.562)
 C(body,dark,.852,2.479,1.127,.078,.093)
 const beacon=part(body,'Warning beacon',.852,2.558,1.127)
 C(beacon,0xffac29,0,0,0,.062,.077,'y',10,lit)
 decals(body)
 return {head,beacon}
}

// Equal diameter with six separate swing links. Side flanges are recessed
// and grousers move with the hub. Build each handed wheel only once.
const R=.457
function buildWheel(wheel,s,k){
 const {box:B,cyl:C}=k
 C(wheel,dark,0,0,0,.421,.403,'z',28)
 for(let i=0;i<28;i++){
  const a=i*PI/14
  B(wheel,i%2?0x5e6568:0x4a535d,.434*cos(a),.434*sin(a),0,.046,.042,.452,0,.153*s,a)
 }
 for(const side of [-1,1])C(wheel,slate,0,0,.196*side,.401,.058,'z',24)
 C(wheel,titanium,0,0,.224*s,.337,.032,'z',24)
 C(wheel,dark,0,0,.24*s,.292,.019,'z',22)
 for(let i=0;i<9;i++){
  const a=i*PI*2/9
  B(wheel,titanium,.227*cos(a),.227*sin(a),.247*s,.177,.049,.033,0,0,a)
  C(wheel,silver,.315*cos(a),.315*sin(a),s*.248,.017,.021,'z',6)
 }
 C(wheel,slate,0,0,s*.257,.177,.055,'z',18)
 C(wheel,amber,0,0,s*.291,.126,.032,'z',16)
 C(wheel,silver,0,0,s*.31,.074,.023,'z',8)
 B(wheel,dark,0,.098,s*.311,.029,.043,.01)
}

function tools(near,k){
 const {box:B,cyl:C,metal}=k
 const blade=part(near,'Floating blade',2.28),drum=part(blade,'Helical cutter')
 const yoke=part(near,'Finishing yoke',-2.249),roller=part(yoke,'Compaction roller')
 // A hardened, concave moldboard wraps around the aft quadrant of the drum.
 for(let i=0;i<8;i++){
  const a=-.63+i*.281
  B(blade,i===0?silver:i<3?slate:amber,-.483*cos(a),.483*sin(a),0,.072,.147,3.094,0,0,-a)
 }
 C(drum,slate,0,0,0,.309,2.92,'z',26)
 for(let i=-12;i<=12;i++){
  const z=.113*i
  for(let row=0;row<5;row++){
   const a=row*PI*.4+.192*abs(i)
   B(drum,titanium,.342*cos(a),.342*sin(a),z,.093,.105,.125,0,i>0?.33:-.33,a)
   B(drum,i%4===0?amber:silver,.403*cos(a),.403*sin(a),z,.07,.084,.079,0,0,a+.054,metal)
  }
 }
 C(roller,titanium,0,0,0,.33,2.914,'z',40,metal)
 for(let i=0;i<17;i++)C(roller,slate,0,0,i*.171-1.368,.332,.017,'z',24)
 for(let i=0;i<6;i++){
  const a=i*PI/3
  B(roller,slate,.329*cos(a),.329*sin(a),0,.01,.021,2.854,0,0,a)
 }
 B(yoke,amber,.29,.275,0,.129,.109,3.064)
 for(const s of [-1,1]){
  C(blade,amber,0,0,1.51*s,.313,.092,'z',22)
  B(blade,amber,-.246,.032,1.505*s,.465,.519,.107,.028)
  C(yoke,slate,0,0,1.505*s,.324,.084,'z',22)
  B(yoke,amber,.142,.188,1.506*s,.422,.214,.114,.031,0,.631)
  for(const p of [blade,yoke]){
   C(p,dark,0,0,s*1.565,.177,.116,'z',18)
   C(p,silver,0,0,s*1.634,.131,.035,'z',14,metal)
   C(p,slate,0,0,s*1.666,.074,.039,'z',6)
   for(let i=0;i<8;i++)C(p,titanium,.243*cos(i*PI/4),.243*sin(i*PI/4),s*1.553,.022,.029,'z',6)
  }
 }
 return {blade,drum,yoke,roller}
}

// The load surface is a deterministic heap inside the tapered bin. Its
// origin stays at the floor as the packed height and lateral extent vary.
function bin(body,k){
 const {box:B,cyl:C,soil,add}=k
 const pile=part(body,'Regolith charge',-.414,1.177,0)
 const gate=part(body,'Metering gate',-1.59,1.882,0)
 B(gate,amber,0,-.339,0,.101,.769,2.123,.035)
 B(gate,slate,-.069,-.417,0,.073,.43,1.987)
 for(let i=-6;i<=6;i++)B(gate,titanium,-.113,-.417,i*.152,.026,.379,.034)
 B(gate,silver,-.038,-.714,0,.118,.094,2.188)
 C(gate,slate,0,0,0,.075,2.294,'z',14)
 const m=new T.PlaneGeometry(2.21,2.15,25,24).rotateX(-Q),p=m.attributes.position
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),z=p.getZ(i)
  p.setY(i,.85+.194*cos(x*1.538)*cos(z*1.53)+.042*sin(i*176.73)+.019*sin(i*5.3))
 }
 m.computeVertexNormals()
 add(pile,0x69615e,0,0,0,m,soil)
 for(let i=0;i<54;i++){
  const x=sin(i*66.32)*.924,z=cos(i*3.1),y=.85+.192*cos(x*1.538)*cos(z*1.53)
  add(pile,i%2?0x484343:0x817774,x,y,z,new T.IcosahedronGeometry(.039+sin(18*i)**2*.053),soil)
 }
 return {gate,pile}
}

function debris(parent){
 const n=63,m=new T.InstancedMesh(new T.IcosahedronGeometry(1),new T.MeshStandardMaterial({color:0x847b73,roughness:1,flatShading:true}),n)
 parent.add(m);m.name='Ballistic ejecta';m.frustumCulled=false;m.visible=false
 m.userData.heroDetail=true
 const v=new T.Matrix4(),vector=new V()
 // Every grain has a fixed launch angle and speed. At 1.62 m/s² its
 // lifetime ends when the free arc crosses the local surface.
 return (cut,fill,now,blade,yoke,terrain)=>{
  m.count=Math.floor(n*max(cut,fill))
  m.visible=!!m.count
  const x=cut?2.57:-1.796,y=cut?blade.position.y-.192:yoke.position.y+.558
  for(let i=0;i<m.count;i++){
   const z0=sin(96.53*i)*(cut?1.33:.777)
   const h=max(.016,y-terrain(x,z0)),vy=cut?.2+.73*cos(i*17)**2:0
   const tEnd=(vy+sqrt(vy*vy+3.24*h))/1.62
   const t=((now/tEnd+i*.61803)%1)*tEnd
   const xx=x+t*(cut?.24+.431*sin(i*81)**2:-.092),zz=z0+t*.291*sin(i*1.7)
   const yy=y+vy*t-.81*t*t,r=yy>=terrain(xx,zz)?.014+.035*sin(1.1*i)**4:0
   v.makeRotationZ(i+6*t).scale(vector.set(r*1.26,r*.77,r)).setPosition(xx,yy,zz)
   m.setMatrixAt(i,v)
  }
  if(m.count)m.instanceMatrix.needsUpdate=true
 }
}

// Far silhouette is a single batch. It rides the same wheel support plane.
function proxy(parent,k){
 const g=part(parent,'GR-01 silhouette'),{box:B,cyl:C}=k
 B(g,slate,0,.72,0,3.42,.54,2.1)
 B(g,white,0,1.054,0,3.46,.138,2.97)
 B(g,amber,-.432,1.55,0,2.361,.91,2.35)
 B(g,slate,-.432,2.007,0,2.146,.017,2.156)
 B(g,white,1.19,1.49,0,.842,.805,2.61)
 B(g,slate,1.15,2.2,0,.18,.622,.182)
 B(g,dark,1.15,2.42,0,.335,.232,1.04)
 for(const s of [-1,1]){
  for(const x of [-1.08,0,1.08])C(g,dark,x,R,s*1.254,R,.57,'z',9)
  C(g,slate,2.27*s,.602,0,.383,3.101,'z',11)
  B(g,amber,1.949*s,.815,0,.824,.17,3.083,0,0,-s*.298)
 }
 return g
}

export function makeGrader(){
 const root=new T.Group()
 root.name='GR-01 • Autonomous grader'
 const near=part(root,'GR-01 detail'),body=part(near,'Sprung chassis')
 const k=tooling(),{cyl:C,box:B}=k
 const {head,beacon}=chassis(body,k),{gate,pile}=bin(body,k)
 const {blade,drum,yoke,roller}=tools(near,k)
 const spray=debris(near),far=proxy(root,k),ties=[],wheels=[]
 const start=new V(),end=new V(),delta=new V()
 function link(name,a,p,b,q,r,kind){
  const group=part(near,name)
  if(kind==='beam'){
   B(group,amber,0,.5,0,.163,1,.099,.021)
   B(group,slate,0,.5,0,.075,.492,.11)
  }else{
   C(group,slate,0,.5,0,r,1,'y',8)
   if(kind==='ram'){
    C(group,silver,0,.71,0,r*1.05,.52,'y',10)
    C(group,amber,0,.244,0,r*1.665,.483,'y',10)
    C(group,dark,0,.481,0,r*1.701,.062,'y',10)
   }
  }
  ties.push({group,a,p:new V(...p),b,q:new V(...q)})
 }
 const pairs=[]
 for(const s of [-1,1]){
  const side=s===1?'Right':'Left'
  const group=[]
  for(let i=-1;i<=1;i++){
   const x=i*1.08,z=s*1.23
   const hub=part(near,side+' hub '+i,x,R,z),rotor=part(hub,'Winding')
   if(!i)buildWheel(rotor,s,k)
   C(hub,slate,0,0,-.282*s,.154,.236,'z',10)
   C(hub,silver,0,0,-.387*s,.132,.126,'z',12)
   link('Swing link',body,[x+.229,.795,.719*s],hub,[0,0,-.312*s],.116)
   wheels.push({hub,rotor,x,z});group.push(rotor)
  }
  pairs.push(group)
  for(const [dir,tool] of [[1,blade],[-1,yoke]]){
   C(body,slate,1.579*dir,1.034,s*1.422,.141,.32,'z')
   C(body,silver,1.579*dir,1.034,s*1.596,.078,.037,'z',8)
   link('Carrier beam',body,[dir*1.579,1.034,s*1.506],tool,[0,0,s*1.506],0,'beam')
   C(body,slate,1.623*dir,.664,s*.769,.12,.214,'z')
   link('Lift cylinder',body,[dir*1.641,.672,s*.769],tool,[-.236*dir,.27,s*.77],.057,'ram')
  }
 }
 k.finish()
 for(const [a,b,c] of pairs){a.add(b.children[0].clone());c.add(b.children[0].clone())}
 let ox=0,oz=0,oy=0,cs=1,sn=0,h=flat
 function sample(x,z){return h(ox+cs*x+sn*z,oz-sn*x+cs*z)-oy}
 function seat(g,r,raise){
  const x=g.position.x,a=sample(x,-1.36),b=sample(x,1.36)
  g.position.y=max(.5*(a+b),sample(x,0))+r+raise
  g.rotation.x=-atan2(b-a,2.72)
 }
 function update(pose={},height=flat,now=0,camera){
  const {x=0,z=0,yaw=0,travel=0,action='idle',work=0,load=0}=pose
  const intensity=clamp(work),cut=action==='cut'?intensity:0,fill=action==='fill'?intensity:0
  const finish=action==='compact'?intensity:0
  ox=x;oz=z;h=height;oy=h(x,z);cs=cos(yaw);sn=sin(yaw)
  root.position.set(x,oy,z);root.rotation.y=yaw
  far.visible=!!camera?.position&&camera.position.distanceToSquared(root.position)>(near.visible?68:57)**2
  near.visible=!far.visible
  let sum=0,pitch=0,roll=0
  for(const wheel of wheels){
   const v=sample(wheel.x,wheel.z)
   sum+=v;pitch+=v*Math.sign(wheel.x);roll+=v*Math.sign(wheel.z)
   wheel.hub.position.y=v+R
   wheel.rotor.rotation.z=-travel/R
  }
  body.position.y=max(sum/6,-.248)
  body.rotation.set(-atan2(roll,7.38),0,atan2(pitch,4.32),'ZXY')
  if(far.visible){far.position.copy(body.position);far.quaternion.copy(body.quaternion);return}
  seat(blade,.414,.277*(1-cut))
  seat(yoke,.334,.184*(1-max(finish,fill)))
  drum.rotation.z=-travel/.427+now*3.6*cut
  roller.rotation.z=-travel/.333
  gate.rotation.z=-.67*fill
  const amount=clamp(load)
  pile.visible=amount>0
  pile.scale.set(1,max(.01,amount),.789+.211*amount)
  head.rotation.y=.347*sin(now*.939)
  beacon.visible=action!=='idle'&&now%1<.55
  for(const {a,p,b,q,group} of ties){
   start.copy(p).applyQuaternion(a.quaternion).add(a.position)
   end.copy(q).applyQuaternion(b.quaternion).add(b.position)
   delta.subVectors(end,start)
   group.scale.y=delta.length()
   group.position.copy(start)
   group.quaternion.setFromUnitVectors(Y,delta.normalize())
  }
  spray(cut,fill,now,blade,yoke,sample)
 }
 update()
 return {root,update}
}
