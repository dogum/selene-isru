// Lunar motor pool • +X forward, +Y up. Equipment pivots and wheel stations in m.
// Batch by rigid body rather than by bolt. Each wheel is a shared handed mesh.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

const {sin,cos,atan2,PI,abs,max,min}=Math,H=PI/2,V=T.Vector3,Y=new V(0,1,0),sides=[-1,1]
const black=0x12171b,charcoal=0x28313a,alloy=0x78848d,steel=0xb4bdc1,snow=0xebeae3,
 amber=0xf49221,ochre=0xb95716,ocean=0x2d9aba,vermillion=0xe04727,mustard=0xffbf3a,ink=0x091728
const fleet={
 tanker:{id:'WT-01',role:'WATER',c:ocean,length:6.7,width:2.74,height:3.12,cab:[2.4,2.24,.4],nose:[3.38,1.83,0],r:.485,axles:[-2.42,-1.18,2.12]},
 hauler:{id:'AH-01',role:'HAUL',c:amber,length:6.92,width:2.94,height:3.26,cab:[2.55,2.36,.42],nose:[3.48,1.96,0],r:.55,axles:[-2.47,-1.11,2.09]},
 digger:{id:'EX-01',role:'DIG',c:mustard,length:5.76,width:2.78,height:3.52,cab:[.62,2.32,.78],nose:[1.28,1.8,.77],r:.455,axles:[-1.08,0,1.08]},
 utility:{id:'UT-01',role:'SERVICE',c:vermillion,length:4.6,width:2.36,height:2.9,cab:[1.43,1.94,.40],nose:[2.34,1.53,0],r:.402,axles:[-1.42,1.37]}
}
const clamp=t=>min(1,max(0,t))
function group(parent,name,x=0,y=0,z=0){
 const g=new T.Group()
 g.name=name;g.position.set(x,y,z);parent.add(g)
 return g
}

function workshop(){
 const enamel=new T.MeshStandardMaterial({vertexColors:true,roughness:.49,metalness:.24})
 const foil=new T.MeshStandardMaterial({vertexColors:true,roughness:.35,metalness:.59})
 const glass=new T.MeshStandardMaterial({vertexColors:true,roughness:.11,metalness:.59})
 const lamps=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const bins=new Map()
 function add(parent,color,x,y,z,g,material=enamel){
  if(g.index)g=g.toNonIndexed()
  g.deleteAttribute('uv');g.translate(x,y,z)
  const n=g.attributes.normal,vertices=new Float32Array(n.count*3),base=new T.Color(color)
  for(let i=0;i<n.count;i++){
   const ao=material===lamps?1:.87+.13*n.getY(i)
   vertices[3*i]=base.r*ao;vertices[3*i+1]=base.g*ao;vertices[3*i+2]=base.b*ao
  }
  g.setAttribute('color',new T.BufferAttribute(vertices,3))
  if(!bins.has(parent))bins.set(parent,new Map())
  const bucket=bins.get(parent)
  if(!bucket.has(material))bucket.set(material,[])
  bucket.get(material).push(g)
 }
 function B(p,c,x,y,z,w,h,d,r=0,az=0,ax=0,m){
  const geom=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d)
  add(p,c,x,y,z,geom.rotateZ(az).rotateX(ax),m)
 }
 function C(p,c,x,y,z,r,l,axis='y',n=12,m){
  add(p,c,x,y,z,new T.CylinderGeometry(r,r,l,n).rotateZ(axis==='x'?H:0).rotateX(axis==='z'?H:0),m)
 }
 function pipe(p,c,r,points,n=10,m){
  add(p,c,0,0,0,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(pt=>new V(...pt))),n,r,6),m)
 }
 function rail(p,c,r,a,b,m){
  const v=new V(...a),w=new V(...b),mid=v.clone().lerp(w,.5),axis=w.sub(v)
  add(p,c,...mid,new T.CylinderGeometry(r,r,axis.length(),8).applyQuaternion(new T.Quaternion().setFromUnitVectors(Y,axis.normalize())),m)
 }
 function bake(){
  for(const [p,bucket] of bins)for(const [material,parts] of bucket){
   const m=new T.Mesh(mergeGeometries(parts),material)
   m.userData.heroDetail=true;m.castShadow=m.receiveShadow=material!==lamps
   p.add(m)
   for(const g of parts)g.dispose()
  }
  bins.clear()
 }
 return {B,C,pipe,add,rail,enamel,foil,glass,lamps,bake}
}

function insignia(p,desc,x,y,z,w){
 if(typeof document==='undefined'||!document.createElement)return
 const canvas=document.createElement('canvas');canvas.width=512;canvas.height=192
 const ctx=canvas.getContext?.('2d')
 if(!ctx?.fillText)return
 ctx.fillStyle='#141d23';ctx.fillRect(0,0,512,192)
 ctx.fillStyle=new T.Color(desc.c).getStyle()
 ctx.fillRect(0,0,14,192)
 for(let i=0;i<3;i++){
  ctx.save();ctx.translate(388+i*42,18);ctx.transform(1,0,-.28,1,0,0);ctx.fillRect(0,0,25,78);ctx.restore()
 }
 ctx.fillStyle='#f0f1ee';ctx.font='900 103px Arial';ctx.fillText(desc.id,32,103)
 ctx.font='bold 38px monospace';ctx.fillText(desc.role,36,166)
 for(let i=0;i<43;i++)ctx.fillRect(246+i*5.8,131,1+(i*37)%4,35)
 const map=new T.CanvasTexture(canvas);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const planes=sides.map(s=>new T.PlaneGeometry(w,w*.375).rotateY(s<0?PI:0).translate(x,y,z*s))
 const plate=new T.Mesh(mergeGeometries(planes),new T.MeshStandardMaterial({map,roughness:.58}))
 p.add(plate);plate.userData.heroDetail=true
 planes.forEach(g=>g.dispose())
}

// Pressure shell and independent blackout shutters, wraparound glazing, pair of
// lens banks and a compact roof-mounted ranging platform shared by all four cabs.
function pressureCab(base,x,y,z,d,small,k){
 const {B,C,rail,pipe,glass,lamps,foil}=k,body=group(base,'Pressure cell',x,y,z),w=small?.52:d.id==='UT-01'?.91:1.07
 const accent=d.c
 B(body,charcoal,0,.057,0,1.56,.13,2*w+.04,.045)
 B(body,snow,0,.385,0,1.48,.647,2*w,.09)
 // A working passenger seat behind the service truck's side glazing.
 // It follows the suspension, including the sprung frame on slopes.
 let passenger,pane
 if(d.id==='UT-01'){
  B(body,black,-.063,.993,-.415,1.317,.85,.95,.079)
  B(body,black,-.574,.993,.43,.295,.85,.87,.036)
  B(body,charcoal,-.195,.988,.49,.114,.588,.488,.048)
  B(body,black,.496,.726,.446,.192,.192,.861,.017)
  pane=glass.clone();pane.transparent=true;pane.opacity=.42;pane.depthWrite=false
  passenger=group(body,'UT-01 • passenger')
  B(passenger,snow,.038,.761,.49,.348,.338,.558,.087)
  k.add(passenger,snow,.074,1.057,.49,new T.SphereGeometry(.221,16,10))
  k.add(passenger,0xd69d4a,.178,1.059,.49,new T.SphereGeometry(.162,14,8).scale(1,.81,1.22))
  C(passenger,0x60ceff,.073,1.204,.49,.177,.045,'y',14,lamps)
  C(passenger,steel,.012,1.037,.493,.077,.453,'z')
  for(const z of [.284,.703]){
   rail(passenger,snow,.071,[.062,.819,z],[.317,.758,z])
   B(passenger,alloy,.344,.758,z,.094,.129,.12,.021)
  }
 }else B(body,black,-.063,.993,0,1.317,.85,2*w-.04,.079)
 B(body,ink,.603,1.004,0,.04,.7,1.89*w,0,.132,0,glass)
 B(body,steel,.627,.758,0,.046,.02,1.79*w,0,.132)
 B(body,black,-.04,1.408,0,1.567,.123,2*w+.087,.047)
 B(body,snow,-.04,1.477,0,1.623,.076,2*w+.11,.028)
 B(body,accent,.777,1.464,0,.031,.042,1.965*w)
 B(body,accent,.738,.573,0,.057,.101,1.83*w)
 B(body,black,.752,.294,0,.062,.303,.97*w,.024)
 for(let i=-4;i<=4;i++)B(body,alloy,.787,.29,w*i*.102,.023,.248,.028)
 B(body,steel,.771,.105,0,.09,.07,1.94*w)
 for(const i of [-1,0,1])B(body,black,.628,1.016,i*.913*w,.048,.746,.054,0,.132)
 const lights=group(body,'Driving lights')
 for(const s of sides){
  B(body,ink,-.037,1.047,s*(w-.012),1.027,.56,.047,.016,0,0,s>0&&pane||glass)
  B(body,alloy,-.23,1.046,s*(w+.016),.028,.61,.015)
  B(body,snow,.586,1.035,s*(w-.034),.094,.82,.086,0,.129)
  B(body,snow,-.672,.942,s*(w-.029),.157,.968,.118)
  B(body,accent,.02,.639,w*s,1.313,.075,.033)
  B(body,charcoal,-.147,.344,s*w,.764,.444,.044,.015)
  B(body,snow,-.147,.344,s*(w+.029),.719,.401,.021)
  for(let i=0;i<6;i++)B(body,alloy,-.209,.215+.047*i,s*(w+.052),.451,.023,.027)
  C(body,black,.093,.323,s*(w+.05),.061,.061,'z')
  C(body,accent,.093,.323,s*(w+.09),.04,.025,'z',6)
  // Wing-mounted stereoscopic cameras have guarded lenses and a hard cable run.
  rail(body,alloy,.021,[.27,1.28,w*s],[.44,1.22,(w+.178)*s])
  B(body,charcoal,.481,1.241,(w+.19)*s,.218,.124,.093,.023)
  C(body,0x40749d,.604,1.241,(w+.19)*s,.039,.049,'x',12,glass)
  B(body,black,.758,.348,.754*w*s,.143,.274,.404*w,.036)
  for(const i of sides){
   const tz=(.754+.094*i)*w,r=small?.041:.076
   C(body,alloy,.831,.358,tz,r+.015,.067,'x',12,foil)
   C(body,0x465d70,.868,.358,tz,r,.034,'x',12,glass)
   C(lights,0xe0f5ff,.894,.358,tz,r,.025,'x',12,lamps)
  }
  B(body,0xf8a03e,.829,.248,.76*w*s,.021,.033,.287*w,0,0,0,lamps)
  pipe(body,steel,.021,[[-.61,.39,s*(w+.013)],[-.61,.422,s*(w+.1)],[-.61,.736,s*(w+.1)],[-.61,.78,s*w]],8,foil)
 }
 // Air-cooled power electronics are avoided. This panel is a thermal radiator.
 B(body,black,-.28,1.535,0,.86,.039,1.71*w)
 for(let i=-5;i<=5;i++)B(body,alloy,-.28,1.562,w*.149*i,.784,.021,.084*w)
 C(body,charcoal,.38,1.575,0,.137,.157)
 C(body,snow,.38,1.668,0,.165,.043)
 C(body,ink,.38,1.732,0,.143,.082,'y',16,glass)
 C(body,accent,.38,1.799,0,.158,.052)
 C(body,black,-.611,1.626,.74*w,.037,.208)
 const beacon=group(body,'Beacon')
 C(beacon,0xffad34,-.611,1.773,.74*w,.053,.103,'y',12,lamps)
 return {lights,beacon,passenger}
}

function wheel(p,s,R,k){
 const {B,C}=k
 // Ribbed spring-steel carcass, two bead rings and a ventilated spoke face.
 p.scale.setScalar(R)
 C(p,black,0,0,0,.918,.808,'z',28)
 for(let i=0;i<26;i++){
  const a=i*PI/13
  B(p,i%2?0x4c5355:0x575d61,.954*cos(a),.954*sin(a),0,.092,.098,.839,0,a,.094*s)
 }
 for(let i=0;i<3;i++)C(p,[charcoal,alloy,black][i],0,0,s*(.391+i*.032),[.882,.752,.646][i],.059,'z',24)
 for(let i=0;i<9;i++){
  const a=i*PI/4.5
  B(p,alloy,.47*cos(a),.47*sin(a),.49*s,.367,.112,.083,0,a)
  C(p,steel,.696*cos(a),.696*sin(a),.47*s,.036,.052,'z',6)
 }
 C(p,charcoal,0,0,.489*s,.37,.131,'z',16)
 C(p,ochre,0,0,.568*s,.285,.063,'z')
 C(p,steel,0,0,.605*s,.164,.041,'z',6)
 B(p,black,0,.178,.607*s,.043,.123,.013)
}

function tanker(p,k,d){
 const {B,C,pipe,add,foil,lamps}=k
 // Vacuum-jacketed horizontal cylinder with recessed service bulkhead, two
 // saddles, inspection hatch, paired lines and an external volume repeater.
 const y=2.04
 for(const s of sides){
  const x=-.877+s*1.38
  B(p,charcoal,x,1.31,0,.298,.352,1.52)
  add(p,snow,x,y,0,new T.SphereGeometry(.87,28,16).scale(.63,1,1))
  C(p,alloy,x,y,0,.902,.103,'x',36,foil)
  C(p,black,x-.083*s,y,0,.881,.057,'x',36)
  C(p,ocean,x-.24*s,y,0,.888,.223,'x',36)
  C(p,steel,x-.391*s,y,0,.889,.044,'x',36,foil)
  for(let i=0;i<20;i++){
   const a=i*PI/10
   C(p,charcoal,x+s*.063,y+.877*cos(a),.877*sin(a),.022,.04,'x',6)
  }
 }
 C(p,snow,-.877,y,0,.874,2.78,'x',36)
 C(p,charcoal,-.249,2.94,0,.294,.133)
 C(p,steel,-.249,3.017,0,.327,.065,'y',22,foil)
 C(p,ocean,-.249,3.062,0,.261,.041)
 const gauge=group(p,'Tank level',0,1.716),arm=group(p,'Fill coupling',-3.064,1.503)
 for(const s of sides){
  pipe(p,steel,.045,[[.488,2.82,s*.336],[.577,2.964,s*.458],[-.161,3.012,s*.526],[-2.253,3.012,s*.526],[-2.607,2.767,s*.547],[-2.85,2.23,s*.594],[-2.882,1.72,s*.652]],22,foil)
  pipe(p,ocean,.037,[[-2.84,1.731,s*.712],[-2.603,1.454,s*.932],[-1.392,1.42,s*.946],[.818,1.441,s*.955],[1.187,1.636,s*.793]],17)
  for(let i=0;i<9;i++)B(p,alloy,-2.101+.326*i,1.421,s*.947,.048,.134,.152)
  B(p,black,-.989,y,s*.883,1.167,.461,.079,.03)
  B(p,charcoal,-.162,2.048,.886*s,.302,.798,.082,.026)
  B(gauge,0x67eadf,-.214,.327,.935*s,.081,.654,.015,0,0,0,lamps)
  for(let i=0;i<9;i++)B(p,steel,-.094,1.729+i*.081,s*.936,i%4?.057:.12,.018,.017)
  C(p,charcoal,-2.945,1.656,s*.629,.122,.368,'x')
  C(p,s===1?vermillion:ocean,-3.129,1.656,s*.629,.152,.068,'x')
  C(p,alloy,-3.171,1.656,s*.629,.084,.044,'x',8)
  B(p,black,-2.912,1.281,s*.88,.54,.26,.258,.033)
  for(let i=0;i<7;i++)B(p,steel,-2.707-i*.067,1.299,s*1.022,.028,.18,.041)
 }
 C(p,black,-2.913,1.601,0,.292,.538,'x')
 C(arm,alloy,0,.1,0,.226,.251,'x',16,foil)
 C(arm,ocean,-.14,.1,0,.254,.077,'x',16)
 C(arm,black,-.183,.1,0,.167,.066,'x')
 C(arm,steel,-.214,.1,0,.126,.058,'x',8)
 insignia(p,d,-.989,y,.926,1.091)
 return (t,l,v)=>{
  const incoming=v.trip?v.trip.amount/400:1
  const level=v.service?(v.leg==='home'?l*(1-v.service):incoming*v.service):l
  gauge.visible=level>0
  gauge.scale.y=max(level,.001)
  arm.position.x=-3.064-.4*t
 }
}

function fillHeap(p,k,w,d,h){
 const tray=group(p,'Spoil')
 const g=new T.PlaneGeometry(w,d,20,14).rotateX(-H),pts=g.attributes.position
 for(let i=0;i<pts.count;i++){
  const x=pts.getX(i)/w,z=pts.getZ(i)/d
  pts.setY(i,h*(.865+.261*cos(PI*x)*cos(PI*z)+.049*cos(i*18.19)+.022*sin(i*.72)))
 }
 g.computeVertexNormals()
 k.add(tray,0x6b6564,0,0,0,g)
 for(let i=0;i<45;i++){
  const x=.429*sin(i*41.382),z=.419*cos(i*17.2)
  k.add(tray,i%2?0x887f75:0x534e4a,x*w,h*(.867+.261*cos(PI*x)*cos(PI*z)),z*d,
   new T.IcosahedronGeometry((.034+.053*sin(i*7.1)**2)*min(1,d)))
 }
 return tray
}

// Transfer is a transaction on the simulation side. Render falling grains
// from its progress, never from wall time, so a held machine freezes mid-tip.
function discharge(p,k,x,y,z,width,dir){
 const g=group(p,'Falling spoil'),grains=[]
 for(let i=0;i<46;i++){
  const draw=new T.IcosahedronGeometry(.058+.038*sin(i*31.548))
  const a=draw.attributes.position
  for(let j=0;j<a.count;j++)grains.push([a.getX(j),a.getY(j),a.getZ(j),i])
  k.add(g,i%3===0?0x78726a:0x4a4746,0,0,0,draw)
 }
 return (s,l)=>{
  g.visible=!!l&&s>0&&s<1
  if(!g.visible)return
  const mesh=g.children[0],pts=mesh.geometry.attributes.position
  mesh.frustumCulled=false
  for(let i=0;i<46;i++){
   const offset=(.6180339*i)%1
   const t=(s-offset*.58)/.42*Math.sqrt(y/.81)
   const dy=y-.81*t*t,dx=x+dir*t*(.32+.306*sin(i*42.71)**2)
   const dz=z+width*(.468*sin(i*6.135)+.05*t*cos(i*7.66))
   const scale=t>=0&&dy>0?.67+.33*l:0
   for(let j=i*60;j<(i+1)*60;j++){
    const a=grains[j]
    pts.setXYZ(j,dx+a[0]*scale,max(0,dy)+a[1]*scale,dz+a[2]*scale)
   }
  }
  pts.needsUpdate=true
 }
}

function hauler(p,k,d,link){
 const {B,C}=k
 const bed=group(p,'Tipping bed',-3.228,1.306),gate=group(bed,'Tailgate',-.009,1.173)
 B(bed,charcoal,1.472,0,0,3.099,.147,2.456,.042)
 B(bed,alloy,1.49,.078,0,3.038,.043,2.376)
 B(bed,amber,3.002,.803,0,.137,1.59,2.671,.029,.128)
 B(bed,amber,3.116,1.567,0,.506,.152,2.717,.026)
 B(gate,amber,-.073,-.54,0,.124,1.127,2.379)
 B(gate,alloy,-.15,-1.039,0,.076,.084,2.434)
 C(gate,charcoal,0,0,0,.09,2.871,'z')
 for(let j=-6;j<=6;j++)B(gate,ochre,-.146,-.588,j*.18,.092,.775,.079)
 for(const s of sides){
  B(bed,amber,1.466,.644,1.226*s,3.088,1.206,.132,0,0,s*.142)
  B(bed,alloy,1.463,.64,1.147*s,2.927,1.177,.041,0,0,s*.142)
  B(bed,amber,1.457,1.255,1.321*s,3.156,.134,.171,.031)
  B(bed,steel,1.457,1.324,1.321*s,3.105,.017,.159)
  B(bed,ochre,1.47,.13,1.208*s,3.044,.132,.11)
  for(const x of [.024,.52,.993,2.343,2.879]){
   B(bed,ochre,x,.659,1.319*s,.135,1.166,.133,0,0,s*.142)
   B(bed,amber,x,.659,1.377*s,.139,1.12,.038,0,0,s*.142)
   for(const y of [.29,1.024])C(bed,charcoal,x,y,(1.421+.147*(y-.65))*s,.025,.045,'z',6)
  }
  B(bed,black,1.669,.732,1.389*s,1.146,.46,.149,.029)
  C(bed,charcoal,0,0,1.289*s,.146,.262,'z')
  C(bed,alloy,0,0,1.418*s,.086,.058,'z',8)
  link(p,[-.372,1.015,s*.779],bed,[2.036,-.07,.779*s],.081)
 }
 const heap=fillHeap(bed,k,2.808,2.125,1.175)
 heap.position.set(1.423,.105,0)
 insignia(bed,d,1.669,.732,1.468,1.117)
 const spill=discharge(p,k,-3.506,1.218,0,1.977,-1)
 return (t,l,v)=>{
  // The bed stays flat under the loading chute. On the return trip, the
  // gate trails the bed and the charge slides aft before it clears the lip.
  const up=v.leg==='north'?0:t,s=v.service||0
  bed.rotation.z=.859*up;gate.rotation.z=-1.55*up
  const out=v.leg==='home'?clamp((s-.217)*2.34):0
  heap.visible=l>0&&out<1
  heap.position.x=1.423*(1-out)
  heap.scale.x=1-out*.968;heap.scale.y=max(.002,l*(1-out*.67))
  spill(out,l)
 }
}

function utility(p,k,d){
 const {B,C,pipe,rail}=k
 B(p,alloy,-.917,1.007,0,2.325,.107,1.803)
 for(let j=-5;j<=5;j++)B(p,steel,-.935,1.073,.134*j,2.201,.031,.026)
 const lift=group(p,'Service lift',-.993,1.089)
 for(const s of sides){
  B(p,snow,-.926,1.328,.976*s,2.405,.646,.277,.041)
  for(const x of [-1.688,-.912,-.157]){
   B(p,charcoal,x,1.334,s*1.118,.708,.507,.035)
   B(p,x===-.912?black:snow,x,1.333,s*1.144,.677,.478,.027)
   if(x!==-.912){
    B(p,vermillion,x,1.496,s*1.163,.53,.045,.024)
    B(p,black,x,1.404,s*1.167,.19,.049,.035)
    for(const i of sides)B(p,alloy,x+i*.217,1.142,s*1.169,.108,.042,.031)
   }
  }
  pipe(p,steel,.028,[[-2.026,1.619,s*.986],[-1.91,1.774,s*.986],[-.981,1.774,s*.986],[.062,1.774,s*.986],[.173,1.619,s*.986]])
  for(const x of [-1.752,-.277])C(p,black,x,1.71,s*.976,.026,.177)
 }
 B(lift,charcoal,0,.074,0,1.648,.148,1.553)
 const cargo=group(lift,'Sealed kit',0,.149)
 B(cargo,amber,0,.492,0,1.57,.981,1.446,.072)
 for(const s of sides){
  B(cargo,charcoal,.599*s,.528,0,.127,1.087,1.559)
  B(cargo,alloy,.599*s,1.081,0,.072,.031,1.559)
  B(cargo,black,0,.719,s*.727,.716,.249,.024)
  for(let i=-7;i<=7;i++)
   B(cargo,steel,.042*i,.719,s*.744,.012+.005*((i+11)%4),.183,.015)
 }
 B(cargo,black,0,1.002,0,.772,.047,.666,.02)
 B(cargo,snow,0,1.028,0,.147,.023,.516)
 B(cargo,snow,0,1.028,0,.535,.023,.148)
 // A bolted transfer cage seats the shorter Earth canister on the same
 // deck as local kits. The bands match North's blue and silver lane codes.
 const pod=group(lift,'Earth • service pod',0,.149)
 B(pod,snow,0,.366,0,1.19,.607,1.061,.034)
 B(pod,charcoal,0,.04,0,1.28,.08,1.13)
 B(pod,steel,0,.664,0,1.25,.058,1.106)
 for(const s of sides){
  B(pod,charcoal,s*.46,.365,0,.072,.703,1.129)
  B(pod,black,0,.405,s*.551,.592,.267,.042)
  for(let j=0;j<6;j++)B(pod,snow,-.21+j*.053,.412,s*.58,.026,.146,.02)
  B(pod,steel,.171,.418,s*.58,.157,.137,.022)
  for(const end of sides)B(pod,black,end*.577,.39,s*.503,.119,.66,.084)
 }
 const bands=[amber,0x5fcded,0xc2ccdb].map(c=>{
  const band=group(pod,'Manifest bands')
  for(const s of sides){
   B(band,c,0,.138,s*.547,1.11,.092,.031)
   B(band,c,s*.31,.704,0,.095,.024,1.11)
  }
  return band
 })
 const ice=group(lift,'Insulated ice case',0,.149)
 B(ice,snow,0,.382,0,1.371,.743,1.445,.063)
 for(const s of sides){
  B(ice,ocean,.499*s,.403,0,.082,.799,1.49)
  B(ice,alloy,0,.672,.733*s,1.219,.056,.026)
  B(ice,black,0,.768,.478*s,.613,.035,.087)
 }
 B(ice,ocean,0,.763,0,.488,.042,.489,0,0,0)
 B(ice,snow,0,.79,0,.061,.015,.406)
 B(ice,snow,0,.79,0,.406,.015,.061)
 const crane=group(p,'Service boom',.358,1.208)
 C(crane,charcoal,0,.578,0,.173,1.163)
 C(crane,vermillion,0,.994,0,.193,.304)
 B(crane,vermillion,-.542,1.127,0,1.445,.184,.227,.027)
 rail(crane,steel,.037,[0,.506,0],[-.818,1.088,0])
 const slide=group(crane,'Telescoping jib',-1.351)
 B(slide,alloy,.478,1.107,0,1.067,.119,.17)
 C(slide,alloy,0,1.086,0,.122,.31,'z')
 C(slide,black,0,.981,0,.025,.118)
 C(slide,mustard,0,.911,0,.078,.07)
 insignia(p,d,-.912,1.329,1.162,.657)
 return (t,l,v)=>{
  const frozen=v.goods==='pallet'||(!v.trip&&l>0&&l<.1)
  pod.visible=v.goods==='pod'&&l>0
  if(pod.visible){
   const index=['spares','stores','feed'].indexOf(v.pod.id)
   for(let i=0;i<bands.length;i++)bands[i].visible=i===index
  }
  cargo.visible=l>0&&!frozen&&!pod.visible
  ice.visible=frozen
  lift.position.x=-.993-.945*t;lift.position.y=1.089+.101*sin(t*PI)
  slide.position.x=-1.351-.945*t
  crane.position.y=1.338+.101*sin(t*PI)
 }
}

function digger(p,k,d,link){
 const {B,C,pipe,rail}=k
 C(p,black,0,1.096,0,1.02,.23,'y',30)
 C(p,steel,0,1.214,0,1.057,.074,'y',32)
 const deck=group(p,'Slew ring')
 B(deck,charcoal,0,1.308,0,2.922,.218,2.569,.053)
 B(deck,mustard,-1.013,1.954,0,1.221,1.127,2.586,.117)
 B(deck,black,-1.564,2.435,0,.136,.178,2.44,.035)
 B(deck,alloy,-1.501,1.442,0,.281,.188,2.429)
 B(deck,black,-1.631,1.949,0,.034,.654,1.714)
 for(let i=-8;i<=8;i++)B(deck,steel,-1.658,1.954,.094*i,.03,.551,.036)
 for(const s of sides){
  B(deck,charcoal,-1.033,2.136,1.291*s,1.066,.456,.042,.017)
  pipe(deck,black,.033,[[-1.298,2.498,s*1.037],[-1.297,2.633,s*1.039],[-.759,2.633,s*1.039],[-.742,2.498,s*1.037]])
  for(let j=0;j<10;j++)B(deck,alloy,-1.392+j*.081,1.705,1.304*s,.052,.271,.025)
 }
 insignia(deck,d,-1.033,2.142,1.315,1.011)
 B(deck,alloy,.25,1.764,1.065,1.33,.768,.32,.042)
 for(let j=0;j<7;j++)B(deck,black,-.205+j*.152,1.791,1.24,.1,.452,.041)
 const pivot=[.491,1.463,.321],a=1.615,b=1.748
 const boom=group(deck,'Main boom',...pivot),stick=group(boom,'Crowd link',a)
 const bucket=group(stick,'Toothed bucket',b)
 for(const [arm,len] of [[boom,a],[stick,b]]){
  B(arm,mustard,len*.5,0,0,len,.233,.331,.043)
  for(const s of sides){
   B(arm,ochre,len*.49,0,s*.166,len*.779,.164,.021)
   B(arm,mustard,len*.49,0,s*.182,len*.707,.129,.02)
   pipe(arm,s===1?black:alloy,.022,[[.078,.105,s*.103],[.263,.181,s*.103],[len-.267,.183,s*.103],[len-.052,.11,s*.103]])
  }
  C(arm,charcoal,0,0,0,.163,.559,'z',16)
  C(arm,steel,0,0,0,.099,.617,'z',12)
  C(arm,black,0,0,0,.053,.657,'z',6)
 }
 for(const s of sides){
  const z=s*.236
  B(deck,alloy,.579,1.6,.321+z,.547,.448,.082,.032)
  link(deck,[1.214,1.45,.321+z],boom,[.966,-.148,z],.055)
  link(boom,[.178,-.184,z],stick,[.472,.074,z],.053)
  link(stick,[.476,-.118,z],bucket,[.194,.105,z],.036)
 }
 // Bucket cheeks, double-walled wear plates, cutting edge and replaceable teeth.
 C(bucket,charcoal,0,0,0,.145,.719,'z')
 C(bucket,steel,0,0,0,.085,.751,'z')
 B(bucket,alloy,.152,.028,0,.342,.135,.557,0,.318)
 B(bucket,charcoal,.268,-.215,0,.11,.495,1.023,0,.021)
 B(bucket,alloy,.174,-.451,0,.119,.361,1.042,0,-.791)
 B(bucket,charcoal,-.181,-.552,0,.583,.079,1.039)
 B(bucket,steel,-.487,-.547,0,.118,.048,1.055)
 for(let i=-3;i<=3;i++)B(bucket,ochre,-.536,-.567,.145*i,.219,.079,.091,0,.145)
 for(const s of sides){
  B(bucket,mustard,.004,-.295,.493*s,.476,.449,.073,.028)
  B(bucket,steel,-.24,-.357,.49*s,.093,.493,.07,0,-.735)
  for(let j=0;j<3;j++)C(bucket,black,.133-j*.131,-.216,.531*s,.03,.026,'z',6)
 }
 const heap=fillHeap(bucket,k,.584,.869,.411)
 heap.position.set(-.091,-.504,0)
 // Solve a two-link arm from the bucket pivot. The load stays level when
 // tucked, and the teeth enter the uppermost few centimetres on a full cut.
 const spill=discharge(deck,k,2.78,1.473,.321,.769,1)
 return (t,l,v)=>{
  const unloading=v.leg==='bin'
  const x=1.439+1.093*t,y=-.286+(unloading?1.066:-.611)*t
  const elbow=-Math.acos(max(-1,min(1,(x*x+y*y-a*a-b*b)/(2*a*b))))
  boom.rotation.z=atan2(y,x)-atan2(b*sin(elbow),a+b*cos(elbow))
  stick.rotation.z=elbow
  bucket.rotation.z=(unloading?1.12:.056)*t-elbow-boom.rotation.z
  const out=unloading?clamp(((v.service||0)-.213)*1.81):0
  const shown=unloading?l*(1-out):v.service?clamp((v.service-.48)*4):l
  heap.visible=shown>0;heap.scale.y=max(.001,shown)
  spill(out,l)
 }
}

function truckFrame(frame,k,d,lo,hi,front,rear){
 const {B,C,pipe,foil,lamps}=k,h=2*d.r+.164,mid=(hi+lo)*.5,len=hi-lo,w=d.width*.5-.063
 B(frame,charcoal,mid,h-.253,0,len,.366,w*1.303,.054)
 B(frame,alloy,mid,h-.069,0,len,.117,w*2,.025)
 B(frame,black,mid,h-.135,0,len,.059,w*2)
 for(const s of sides){
  B(frame,black,mid,h-.449,.56*s,len-.198,.145,.137)
  B(frame,snow,mid,h-.051,w*s,len,.108,.072)
  for(let x=lo+.157;x<hi-.06;x+=.614)B(frame,d.c,x,h-.052,(w+.038)*s,.181,.078,.015)
  for(const x of [lo+.095,hi-.095]){
   B(frame,black,x,h-.056,(w+.046)*s,.11,.079,.01)
   C(frame,steel,x,h-.056,(w+.061)*s,.018,.026,'z',6)
  }
  if(front){
   // Two wide foot rungs and a mounting grab rail sit in the axle recess.
   const x=d.id==='EX-01'?.613:hi-.665
   pipe(frame,d.c,.028,[[x-.326,h-.05,w*s],[x-.304,h+.137,(w+.076)*s],[x+.148,h+.168,(w+.076)*s],[x+.164,h-.048,w*s]])
   const end=hi-.032
   B(frame,black,end,h-.389,.78*s,.171,.278,.337,.035)
   C(frame,d.c,end+.089,h-.419,s*.774,.089,.12,'z',12)
   C(frame,steel,end+.089,h-.419,s*.774,.051,.144,'z',8,foil)
  }
  if(rear){
   B(frame,black,lo+.029,h-.309,s*.907,.174,.34,.494,.055)
   B(frame,vermillion,lo-.043,h-.251,s*.907,.072,.157,.414)
   B(frame,0xff3d26,lo-.092,h-.252,s*.907,.042,.069,.359,0,0,0,lamps)
   C(frame,steel,lo-.036,h-.409,s*.89,.047,.102,'x',6,foil)
  }
 }
 if(front&&d.id!=='EX-01'){
  B(frame,alloy,hi-.118,h-.349,0,.234,.277,1.549,.038)
  for(let i=-3;i<=3;i++)B(frame,black,hi+.011,h-.347,i*.146,.025,.166,.047,0,.263)
 }
}

function hitch(p,k){
 const {B,C,pipe,foil}=k
 B(p,charcoal,0,.871,0,1.33,.299,.825)
 C(p,alloy,0,.953,0,.344,.682,'y',14,foil)
 C(p,black,0,1.306,0,.352,.079)
 C(p,amber,0,1.393,0,.228,.147)
 for(const s of sides){
  pipe(p,steel,.041,[[-.411,.968,.444*s],[-.02,1.462,.402*s],[.721,1.624,.498*s],[1.124,1.444,.611*s]])
  pipe(p,black,.056,[[-.421,.984,.513*s],[0,1.344,.553*s],[.747,1.513,.612*s],[1.22,1.386,.697*s]])
 }
}

function utilityBay(p,k,d){
 const {B,C}=k
 const wide=d.id==='AH-01',x=wide?1.174:1.422,h=2*d.r+.17,w=wide?1.043:.978
 B(p,snow,x,h+.452,0,.822,.892,2*w,.067)
 B(p,black,x,h+.921,0,.71,.072,1.691)
 for(let i=-7;i<=7;i++)B(p,alloy,x,h+.967,i*.103,.622,.042,.041)
 for(const s of sides){
  B(p,alloy,x,h+.475,w*s,.601,.661,.035)
  B(p,black,x,h+.475,(w+.017)*s,.532,.581,.034)
  for(let i=-3;i<=3;i++)B(p,steel,x,h+.48+.071*i,(w+.038)*s,.465,.026,.026)
  C(p,d.c,x-.346,h+.979,s*.678,.069,.277)
 }
}

// A silhouette per sprung section. The articulated hinge and all wheel heights
// remain live in the rig, so entering the near band never needs to catch up.
function silhouette(parent,k,d,kind,lo,hi,axles,gauge,front,rear){
 const g=group(parent,'Distant shell'),{B,C}=k
 const h=d.r*2+.16
 B(g,alloy,(lo+hi)*.5,h-.19,0,hi-lo,.397,d.width-.164)
 for(const x of axles)for(const s of sides)C(g,black,x,d.r,s*gauge*.5,d.r,d.r,'z',9)
 if(front){
  const x=d.cab[0],z=kind==='digger'?-.773:0,w=kind==='digger'?1.04:d.width*.735
  B(g,snow,x,h+.358,z,1.519,.716,w)
  B(g,ink,x,h+1.049,z,1.32,.741,w)
  B(g,snow,x,h+1.453,z,1.591,.097,w+.119)
  B(g,d.c,x+.748,h+.531,z,.093,.121,w)
 }
 if(rear){
  if(kind==='hauler'){
   B(g,amber,-1.754,1.918,0,3.056,1.255,2.669)
   B(g,black,-1.754,2.553,0,2.946,.055,2.249)
  }else if(kind==='tanker'){
   C(g,snow,-.874,2.041,0,.86,3.487,'x',14)
   for(const s of sides)C(g,ocean,-.874+s*1.14,2.041,0,.879,.214,'x',14)
  }else if(kind==='utility'){
   B(g,snow,-.91,1.308,0,2.331,.698,2.13)
   B(g,vermillion,-.334,2.257,0,1.479,.175,.177)
  }else{
   B(g,mustard,-1.016,1.93,0,1.244,1.236,2.562)
   B(g,mustard,1.093,2,.321,1.54,.293,.417,0,.917)
   B(g,mustard,1.841,1.841,.321,1.757,.206,.351,0,-1.16)
   B(g,charcoal,1.981,.854,.321,.664,.541,1.023)
  }
 }
 return g
}

const flat=()=>0
export function makeMotorRig(kind){
 const d=fleet[kind]
 if(!d)throw Error('Unknown fleet chassis')
 const root=new T.Group(),k=workshop(),{B,C}=k
 const articulated=kind==='hauler',skid=kind==='digger',gauge={tanker:2.12,hauler:2.24,digger:2.20,utility:1.84}[kind]
 root.name=d.id+' • '+d.role
 const near=group(root,'Detail'),far=group(root,'Silhouette'),rolling=[],wheels=[],beams=[],versions={}
 function link(a,A,b,D,r){
  const g=group(near,'Telescoping actuator')
  C(g,steel,0,.64,0,r*.707,.709,'y',10)
  C(g,charcoal,0,.247,0,r,.493,'y',10)
  C(g,amber,0,.054,0,r*1.124,.108,'y',10)
  C(g,alloy,0,.485,0,r*1.148,.063,'y',10)
  beams.push({g,a,b,A:new V(...A),D:new V(...D)})
 }
 function section(name,lo,hi,axles,front,rear){
  const axis=group(near,name),frame=group(axis,'Spring platform')
  const proxy=silhouette(far,k,d,kind,lo,hi,axles,gauge,front,rear)
  const stations=[],center=axles.reduce((a,b)=>a+b,0)/axles.length
  truckFrame(frame,k,d,lo,hi,front,rear)
  for(const x of axles)for(const s of sides){
   const z=gauge*s*.5,hub=group(axis,'Hub',x,d.r,z),rotor=group(hub,'Rotor')
   const tire={hub,rotor,x,z,s}
   stations.push(tire);wheels.push(tire)
   C(hub,charcoal,0,0,-.23*s,.157,.426,'z',10)
   C(hub,alloy,0,0,-.311*s,.111,.31,'z',10)
   B(hub,black,0,.075,-.336*s,.348,.23,.198)
   C(hub,alloy,.111,.105,-.419*s,.094,.204,'z',10)
   if(!versions[s]){wheel(rotor,s,d.r,k);versions[s]=rotor}
   const rise=d.r*2-.1
   link(frame,[x+.32,rise,z*.483],hub,[.07,.037,-.353*s],.097)
  }
  rolling.push({frame,axis,proxy,stations,center,front})
  return frame
 }
 let front,rear
 if(articulated){
  front=section('Tractor',.79,3.313,[d.axles.at(-1)],true,false)
  rear=section('Trailer',-3.306,-.412,d.axles.slice(0,-1),false,true)
  hitch(front,k)
  for(const s of sides)link(front,[.926,.749,s*.815],rear,[-.521,.753,s*.696],.061)
 }else{
  const hi={digger:1.649,utility:2.161,tanker:3.245}[kind]
  front=rear=section('Carrier',-hi,hi,d.axles,true,true)
 }
 const cab=pressureCab(front,d.cab[0],skid?1.396:2*d.r+.15,skid?-.77:0,d,skid,k)
 if(articulated||kind==='tanker')utilityBay(front,k,d)
 const implement={tanker,hauler,digger,utility}[kind](rear,k,d,link)
 k.bake()
 for(const {rotor,s} of wheels){
  const master=versions[s]
  if(rotor===master)continue
  rotor.scale.copy(master.scale)
  rotor.add(master.children[0].clone())
 }
 // In an excavator cab the operator still needs to see the cutter. Mask
 // shell meshes individually, preserving the existing kinematic hierarchy.
 const masked=[]
 let toolOnly=false
 if(skid){
  const keep=new Set(),collect=node=>keep.add(node)
  near.getObjectByName('Main boom').traverse(collect)
  near.getObjectByName('Falling spoil').traverse(collect)
  for(const {g,a,b} of beams)if(keep.has(a)||keep.has(b))g.traverse(collect)
  near.traverse(node=>{if(node.isMesh&&!keep.has(node))masked.push(node)})
 }
 function showTool(){
  if(!skid)return
  for(const mesh of masked)mesh.visible=false
  toolOnly=true;root.visible=true
 }
 const end=new V(),tmp=new V()
 function update(v={},height=flat,now=0,camera,inside=false){
  if(toolOnly){
   for(const mesh of masked)mesh.visible=true
   toolOnly=false
  }
  root.visible=!inside
  const {x=0,z=0,yaw=0,steer=0,speed=0,load=0,travel=0,tool=0,lights=false}=v
  const steerRatio=max(-1,min(1,steer)),origin=height(x,z)
  root.position.set(x,origin,z);root.rotation.y=yaw
  far.visible=!inside&&!!camera?.position&&camera.position.distanceToSquared(root.position)>(near.visible?68:56)**2
  near.visible=!far.visible
  if(inside&&!skid)return
  const ca=cos(yaw),sa=sin(yaw)
  for(const {axis,frame,stations,center,front,proxy} of rolling){
   const bend=articulated?(front?.279:-.279)*steerRatio:0,theta=yaw+bend,c=cos(theta),s=sin(theta)
   axis.rotation.y=bend
   let sum=0,along=0,across=0,divisor=0
   for(const a of stations){
    const dy=height(x+c*a.x+s*a.z,z-s*a.x+c*a.z)-origin
    sum+=dy
    along+=(a.x-center)*dy
    divisor+=(a.x-center)**2
    across+=a.z*dy
    a.hub.position.y=dy+d.r
    a.hub.rotation.y=articulated||skid?0:steerRatio*(a.x>0?.526:a.x< -1.6?-.174:0)
    a.rotor.rotation.z=-travel/d.r
   }
   const slope=divisor?along/divisor:(height(x+ca,z-sa)-height(x-ca,z+sa))*.5
   const bank=across/(stations.length*(gauge*.5)**2)
   // Independent wheel contact with a best-fit sprung platform plane.
   frame.rotation.set(-Math.atan(bank),0,Math.atan(slope),'ZXY')
   frame.position.y=sum/stations.length-center*slope
   if(far.visible){
    proxy.position.copy(frame.position)
    proxy.quaternion.copy(axis.quaternion).multiply(frame.quaternion)
   }
  }
  if(far.visible)return
  implement(clamp(tool),clamp(load),v)
  if(cab.passenger)cab.passenger.visible=!!v.passenger
  cab.lights.visible=!!lights
  cab.beacon.visible=(abs(speed)>.02||tool>.01)&&now%1<.55
  // Evaluate both ram eyes through their own moving links in rig-local space.
  function eye(p,pt,out){
   out.copy(pt)
   for(let q=p;q!==near;q=q.parent)out.applyQuaternion(q.quaternion).add(q.position)
  }
  for(const {g,a,A,b,D} of beams){
   eye(a,A,g.position);eye(b,D,end)
   tmp.subVectors(end,g.position)
   g.scale.y=tmp.length()
   g.quaternion.setFromUnitVectors(Y,tmp.normalize())
  }
 }
 update()
 return {root,update,showTool,cab:[...d.cab],nose:[...d.nose],length:d.length,width:d.width,height:d.height}
}
