import {prefersReduced} from './controls-profile.js'
import {waterCourse} from './elevation.js'
import {revealed} from './scenery.js'
import {channels,connected,online,mast,socket} from './circuits.js'
import {available} from './industry.js'
// Surface hardware. Work in metres, +Y local vertical. The moving assemblies stay
// separate from the welded skid batches. Copies share geometry, labels and PBR.
import * as T from 'three'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {makeArray} from './solar.js'

const V=T.Vector3,PI=Math.PI,TAU=2*PI,Z=[PI/2,0,0],X=[0,0,PI/2],TOP=[-PI/2,0,0]
const black=0x12161c,steel=0x616873,rim=0xabaeae,chalk=0xe9e6da,red=0xe45923,blue=0x257d99,orange=0xf0a22e,navy=0x243043,graphite=0x333941,foil=0xb5853c,titanium=0x9a9fa2
const signs=['ESS   /   04','DC    STORAGE','H₂O','RECLAIMER','Ka   /   17','POLAR    DRILL','SURVEY','FAB    /    01','CRYO   EXPORT','H₂O    /    01','DRIVE','FRAME    /    20 kg','ICE    BUFFER','KEEP    CLEAR']
function materials(){
 const body=new T.MeshStandardMaterial({vertexColors:true,metalness:.19,roughness:.57})
 const metal=new T.MeshStandardMaterial({vertexColors:true,metalness:.67,roughness:.36})
 const lit=new T.MeshBasicMaterial({vertexColors:true,toneMapped:false})
 const c=document.createElement('canvas'); c.width=768;c.height=2048
 const ctx=c.getContext('2d')
 ctx.fillStyle='#f3f3e7';ctx.textAlign='center';ctx.textBaseline='middle'
 ctx.font='900 106px Arial, sans-serif'
 signs.forEach((s,i)=>ctx.fillText(s,384,i*128+68,718))
 const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4
 const label=new T.MeshStandardMaterial({map,alphaTest:.49,vertexColors:true,roughness:.61,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 return {body,metal,lit,label}
}
function fabricator(mats){
 const root=new T.Group(), groups=new Map()
 function add(geo,m,x=0,y=0,z=0,rot,parent=root,mat){
  if(!mat)mat=[foil,titanium,steel,rim].includes(m)?mats.metal:mats.body
  if(!groups.has(parent))groups.set(parent,new Map())
  const sets=groups.get(parent)
  if(!sets.has(mat))sets.set(mat,[])
  if(rot)geo.applyQuaternion(rot.isQuaternion?rot:new T.Quaternion().setFromEuler(new T.Euler(...rot)))
  geo.translate(x,y,z);geo.clearGroups()
  const p=geo.attributes.position,n=geo.attributes.normal,colors=new Float32Array(3*p.count),rgb=new T.Color(m)
  // Dust on the feet, darken downward-facing surfaces and seams.
  for(let i=0;i<p.count;i++){
   const k=mat===mats.lit?1:(.97+.14*Math.min(0,n.getY(i)))*(parent===root?1-.37*Math.exp(-Math.max(0,p.getY(i))*2):1)
   colors[3*i]=rgb.r*k;colors[3*i+1]=rgb.g*k;colors[3*i+2]=rgb.b*k
  }
  geo.setAttribute('color',new T.BufferAttribute(colors,3))
  if(!geo.index)geo.setIndex(Array.from({length:p.count},(_,i)=>i))
  sets.get(mat).push(geo)
 }
 function finish(){
  for(const [parent,sets] of groups)for(const [mat,list] of sets){
   let mesh=new T.Mesh(mergeGeometries(list),mat)
   mesh.castShadow=mat!==mats.label&&mat!==mats.lit
   mesh.receiveShadow=mat!==mats.lit
   parent.add(mesh);for(const g of list)g.dispose()
  }
  groups.clear()
  return root
 }
 function box(c,x,y,z,w,h,d,b=0,r,p,m){add(b?new RoundedBoxGeometry(w,h,d,1,b):new T.BoxGeometry(w,h,d),c,x,y,z,r,p,m)}
 function cyl(c,x,y,z,R,h,r=null,n=16,Rt=R,p,m){add(new T.CylinderGeometry(Rt,R,h,n),c,x,y,z,r,p,m)}
 function rod(c,a,b,d,square=false,p){
  const A=new V(...a),B=new V(...b),u=B.clone().sub(A),mid=A.lerp(B,.5)
  const q=new T.Quaternion().setFromUnitVectors(new V(0,1,0),u.clone().normalize())
  if(square)box(c,...mid,d,u.length(),d,0,q,p)
  else cyl(c,...mid,d,u.length(),q,8,d,p)
 }
 function hose(color,r,...points){
  const line=new T.CatmullRomCurve3(points.map(a=>new V(...a)))
  add(new T.TubeGeometry(line,points.length*4,r,7),color)
 }
 function label(i,m,x,y,z,w,h,r=null){
  const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
  for(let b=0;b<uv.count;b++)uv.setY(b,(15-i+uv.getY(b)*.98+.01)/16)
  add(g,m,x,y,z,r,root,mats.label)
 }
 function light(c,x,y,z,w,h,d){box(c,x,y,z,w,h,d,0,null,root,mats.lit)}
 // Common 4-point logistics pallet, with tension latches and a blind-mate bus.
 function pallet(w,d){
  box(black,0,.312,0,w,.138,d,.04)
  for(const s of [-1,1]){
   box(steel,0,.324,s*d*.49,w+.03,.19,.103)
   box(rim,0,.398,s*d*.49,w,.031,.116)
   box(titanium,s*w*.49,.328,0,.082,.171,d)
   for(let i=-4;i<5;i++)box(graphite,i*w*.101,.308,s*(d*.49+.055),w*.076,.08,.02)
   for(const t of [-1,1]){
    let x=s*(w/2-.19),z=t*(d/2-.19)
    cyl(steel,x,.053,z,.23,.114,null,12,.19)
    cyl(black,x,.124,z,.151,.062,null,12)
    cyl(foil,x,.198,z,.089,.127)
    cyl(orange,x,.255,z,.113,.041,null,10)
    box(steel,x,.329,t*(d/2+.036),.15,.183,.045)
    cyl(black,x,.335,t*(d/2+.059),.038,.033,Z,6)
   }
  }
  box(graphite,0,.266,d*.5,.42,.232,.152,.022)
  for(const s of [-1,1]){
   cyl(steel,s*.098,.267,d*.5+.099,.075,.065,Z,10)
   cyl(s>0?orange:navy,s*.098,.267,d*.5+.144,.054,.053,Z,10)
  }
 }
 function screen(x,y,z){
  box(graphite,x,y,z,.47,.291,.087,.028)
  box(black,x,y,z+.045,.402,.231,.022)
  light(0x83ecde,x-.064,y+.052,z+.057,.185,.014,.01)
  for(let i=0;i<5;i++)light(i<4?0x73e2be:0xe1a034,x-.13+.043*i,y-.03,z+.057,.028,.046,.01)
  cyl(red,x+.133,y,z+.071,.039,.04,Z,14)
 }
 function battery(){
  pallet(3.19,1.83)
  box(graphite,0,1.126,0,3.08,1.459,1.69,.102)
  // Three isolated drawers with latches and shield rails on both service faces.
  for(let i=-1;i<=1;i++){
   const x=i*1.001
   box(chalk,x,1.142,0,.973,1.412,1.735,.09)
   for(const side of [-1,1]){
    const z=side*.876
    box(black,x,1.159,z,.85,1.178,.045,.019)
    box(i===0?chalk:rim,x,1.159,z*1.021,.823,1.129,.045,.019)
    box(orange,x,1.557,z*1.05,.808,.109,.027)
    for(let q=0;q<3;q++){
     let y=.74+.177*q
     box(graphite,x,y,z*1.048,.714,.152,.064,.012)
     box(steel,x-.041,y,z*1.084,.617,.112,.023)
     for(let j=-2;j<=2;j++)box(black,x+.071+j*.063,y,z*1.099,.026,.077,.01)
     box(rim,x-.239,y,z*1.107,.151,.041,.032)
     light(0x6fe9c0,x+.291,y,z*1.089,.055,.022,.013)
    }
    for(let k of [-1,1]){
     box(black,x+k*.313,1.26,z*1.064,.063,.166,.082)
     box(rim,x+k*.313,1.26,z*1.1,.036,.113,.048)
     for(let y of [.634,1.688])cyl(steel,x+k*.36,y,z*1.05,.021,.022,Z,6)
    }
   }
   box(steel,x,1.863,0,.931,.102,1.52,.034)
   for(let k=-6;k<=6;k++)box(rim,x,1.928,k*.107,.845,.049,.072)
   if(i===0)screen(0,1.31,.916)
   else label(i<0?0:1,navy,x,1.329,.921,.506,.138)
  }
  for(const s of [-1,1]){
   const x=1.549*s
   box(rim,x,1.142,0,.121,1.173,1.352,.059)
   box(black,x*1.042,1.089,0,.022,.613,1.182)
   for(let k=-4;k<=4;k++)box(steel,x*1.053,1.1+.061*k,0,.048,.024,1.121,0,[0,0,.37*s])
   for(const t of [-1,1]){
    rod(orange,[s*1.431,1.871,.607*t],[s*1.431,2.023,.607*t],.031)
    rod(orange,[s*1.431,2.023,.607*t],[s*1.431,2.023,.38*t],.031)
    rod(orange,[s*1.431,2.023,.38*t],[s*1.431,1.928,.38*t],.031)
   }
  }
 }
 function water(){
  pallet(3.82,2.17)
  // Independently banded pressure vessels and top-mounted relief valves.
  for(const side of [-1,1]){
   const x=side*1.111,z=-.194
   for(let k of [-1,1]){
    box(graphite,x+k*.37,.665,z,.167,.503,.94,.039)
    box(steel,x+k*.37,.686,z,.126,.557,.906,.039)
    add(new T.SphereGeometry(.684,32,12).scale(1,.653,1),chalk,x,1.905+k*.927,z)
   }
   cyl(chalk,x,1.905,z,.685,1.854,null,32)
   for(let [y,c,h,r] of [[.98,navy,.08,.693],[1.137,rim,.144,.697],[1.934,blue,.177,.69],[2.057,navy,.029,.692],[2.696,rim,.14,.698],[2.832,navy,.085,.693],[3.269,steel,.145,.178],[3.347,blue,.061,.163],[3.428,graphite,.121,.093]]){
    cyl(c,x,y,z,r,h,null,32)
   }
   for(const s of [-1,1]){
    const k=x+s*.492
    rod(titanium,[k,1.076,z+.494],[k,2.715,z+.494],.031)
    for(const y of [1.137,2.696])box(steel,k,y,z+.494,.107,.153,.103,.015,[0,s*.76,0])
   }
   box(chalk,x,1.561,.49,.544,.38,.098,.031)
   label(2,navy,x,1.57,.541,.551,.314)
   // Outer service run with relief body, isolation wheel and test point.
   const u=1.579*side
   hose(steel,.033,[x,3.425,z],[u,3.425,z],[u,3.363,.267],[u,2.827,.323],[u,2.649,.355])
   cyl(blue,u,3.055,.315,.079,.157)
   cyl(titanium,u,3.055,.39,.035,.158,Z)
   add(new T.TorusGeometry(.102,.017,6,16),red,u,3.055,.472)
   for(let a of [0,PI/2])box(rim,u,3.055,.472,.207,.019,.018,0,[0,0,a])
   cyl(graphite,x,2.383,.503,.187,.127,Z,24)
   cyl(chalk,x,2.383,.57,.15,.016,Z,24)
   for(let k=-4;k<=4;k++){
    const angle=k*.514
    box(k===4?red:navy,x+.116*Math.sin(angle),2.383+.116*Math.cos(angle),.581,.015,.032,.008,0,[0,0,-angle])
   }
   rod(navy,[x,2.383,.592],[x+side*.054,2.456,.592],.014,true)
   cyl(steel,x,2.383,.59,.022,.016,Z,8)
   hose(rim,.052,[x,3.43,z],[x,3.578,z],[.834*side,3.594,z],[.24*side,3.594,z],[.19*side,3.384,z],[.19*side,2.226,z])
   hose(steel,.052,[x,1.159,.454],[x,1.159,.691],[x*.743,1.159,.752],[x*.589,1.239,.752],[x*.533,2.402,.712],[.373*side,2.412,.434])
   for(let y of [1.366,1.878,2.274])cyl(blue,x*.558,y,.743,.082,.061)
  }
  box(graphite,0,1.475,-.05,.911,2.139,1.218,.114)
  box(chalk,0,1.429,.35,.905,2.011,1.184,.09)
  box(navy,0,2.16,.954,.854,.162,.045)
  label(3,chalk,0,2.157,.981,.742,.144)
  screen(0,1.842,.955)
  // Lit capillary sight glass follows the actual shared water reserve.
  box(navy,0,2.386,.898,.75,.193,.141)
  box(black,0,2.386,.974,.69,.132,.029)
  const sight=new T.Group();sight.name='water level';sight.position.set(-.313,2.386,.995);root.add(sight)
  box(0x57e2fb,.313,0,0,.626,.079,.01,0,null,sight,mats.lit)
  for(let i=-4;i<=4;i++)box(chalk,.078*i,2.433,1.002,.009,i%2===0?.041:.019,.013)
  box(steel,0,1.026,.965,.754,1.043,.05)
  for(let s of [-1,0,1]){
   const x=s*.228
   cyl(black,x,1.034,1.038,.1,.944)
   cyl(s===0?blue:rim,x,1.024,1.038,.102,.665)
   for(let y of [.729,1.309])cyl(chalk,x,y,1.038,.113,.048)
  }
  for(let s of [-1,1]){
   cyl(steel,s*.19,2.733,-.19,.119,.438)
   cyl(orange,s*.19,2.968,-.19,.132,.071)
  }
  for(let k=0;k<10;k++)box(rim,0,1.177+k*.103,-.681,.742,.063,.107)
  box(navy,0,1.926,-.676,.788,.219,.071)
  label(9,chalk,0,1.926,-.714,.709,.152,[0,PI,0])
  for(let side of [-1,1]){
   hose(blue,.045,[side*.364,1.211,-.701],[side*.716,1.211,-.796],[side*1.119,1.211,-.982],[side*1.159,1.636,-.836])
   for(let i of [-1,1])cyl(rim,side*1.117,1.481+i*.284,-.867,.072,.127,Z,8)
  }
  cyl(blue,0,.679,-.829,.133,.341,Z)
  cyl(titanium,0,.679,-.992,.159,.081,Z)
  cyl(steel,0,.679,-1.115,.101,.209,Z)
  cyl(blue,0,.679,-1.212,.123,.062,Z,10)
 }
 function relay(){
  // Three-sided telescoping truss with separated radio and feed lines.
  const pt=(i,y,r)=>[r*Math.sin(i*TAU/3),y,r*Math.cos(i*TAU/3)]
  const width=y=>.459-.041*y
  for(let i=0;i<3;i++){
   const [x,,z]=pt(i,0,1.39)
   cyl(steel,x,.048,z,.244,.112,null,16,.2)
   cyl(foil,x,.186,z,.093,.194)
   rod(titanium,[x,.209,z],pt(i,.433,.267),.166,true)
   rod(steel,[x,.223,z],pt(i,2.11,width(2.11)),.062)
   rod(chalk,pt(i,.38,width(.38)),pt(i,6.666,width(6.666)),.066)
   for(let k=0;k<9;k++){
    let a=.423+.686*k,b=a+.686,p=pt(i,a,width(a)),q=pt(i+1,a,width(a))
    rod(steel,p,q,.038)
    rod(k>6?red:rim,p,pt(i+1,b,width(b)),.031)
    rod(k>6?red:rim,q,pt(i,b,width(b)),.026)
   }
   hose(i?black:orange,.024,[x,.186,z],pt(i,.43,.442),pt(i,3.12,.209),pt(i,6.6,.108))
  }
  cyl(navy,0,.365,0,.594,.452)
  box(chalk,0,.27,.544,.542,.342,.228,.024)
  for(let s of [-1,1]){
   cyl(steel,s*.098,.27,.67,.074,.07,Z,10)
   cyl(s>0?orange:navy,s*.098,.27,.731,.059,.064,Z,10)
  }
  cyl(steel,0,.678,0,.553,.213)
  box(chalk,0,1.016,-.526,1.154,1.064,.5,.077)
  box(graphite,0,1.004,-.793,.861,.653,.051)
  for(let k=-4;k<5;k++)box(rim,0,1.014+k*.063,-.831,.759,.023,.041)
  box(navy,0,1.445,.446,.627,.244,.097,.038)
  label(4,chalk,0,1.446,.499,.532,.173)
  for(const [y,r,h,c] of [[6.592,.496,.197,steel],[6.71,.392,.147,orange],[6.812,.341,.154,navy]])cyl(c,0,y,0,r,h,null,24)
  // Antenna drive slewing ring, fasteners and independent cable races.
  for(let j=0;j<12;j++)cyl(black,.436*Math.sin(TAU*j/12),6.704,.436*Math.cos(TAU*j/12),.027,.056,null,6)
  for(const s of [-1,1]){
   hose(s>0?black:foil,.028,[.47*s,1.532,-.549],[.329*s,1.871,-.343],[.158*s,6.438,-.164],[.151*s,6.584,-.3])
   for(let k=0;k<6;k++){
    const y=2.413+k*.688
    box(steel,s*(.329-.037*(y-1.871)),y,-.342+.039*(y-1.871),.082,.073,.11)
   }
  }
  const pivot=new T.Group();pivot.name='azimuth';root.add(pivot);pivot.position.y=6.83
  for(let s of [-1,1]){
   box(chalk,s*.26,.112,0,.155,.429,.344,.052,null,pivot)
   cyl(steel,s*.264,.326,0,.174,.2,X,18,.174,pivot)
   cyl(navy,s*.379,.326,0,.141,.067,X,18,.141,pivot)
   cyl(rim,s*.423,.326,0,.092,.046,X,10,.092,pivot)
   for(let j=0;j<6;j++)cyl(steel,s*.43,.326+.119*Math.sin(j*TAU/6),.119*Math.cos(j*TAU/6),.014,.039,X,6,.014,pivot)
  }
  const dish=new T.Group();pivot.add(dish);dish.rotation.x=-.434;dish.position.y=.319
  // Use a rolled lip and a paraboloid with a reinforced backshell.
  const outline=[]
  for(let k=0;k<=16;k++){let u=k/16;outline.push(new T.Vector2(1.217*u,.238+.359*u*u))}
  for(let k=16;k>=0;k--){let u=k/16;outline.push(new T.Vector2(1.217*u,.175+.38*u*u))}
  add(new T.LatheGeometry(outline.reverse(),48),chalk,0,0,0,Z,dish)
  add(new T.TorusGeometry(1.215,.031,7,48),rim,0,0,.575,null,dish)
  cyl(steel,0,0,.118,.224,.237,Z,24,.207,dish)
  for(let i=0;i<12;i++){
   const x=Math.sin(i*TAU/12),y=Math.cos(i*TAU/12)
   rod(titanium,[0,0,.107],[x*.774,y*.774,.266],.041,false,dish)
   rod(titanium,[x*.774,y*.774,.266],[x*1.209,y*1.209,.54],.041,false,dish)
   if(i%3===0)rod(navy,[x*1.116,y*1.116,.556],[0,0,1.238],.017,false,dish)
  }
  // Back-mounted low-noise receiver, thermal fins and an offset feed cable.
  box(graphite,0,.089,-.256,.415,.376,.492,.045,null,dish)
  box(chalk,0,.089,-.49,.403,.337,.16,.027,null,dish)
  for(let k=-3;k<=3;k++)box(rim,k*.051,.089,-.576,.024,.291,.053,0,null,dish)
  rod(foil,[0,.271,-.283],[.041,.775,.261],.025,false,dish)
  rod(foil,[.041,.775,.261],[.041,1.218,.562],.025,false,dish)
  rod(foil,[.041,1.218,.562],[.041,.068,1.244],.025,false,dish)
  cyl(graphite,0,0,1.217,.112,.207,Z,20,.083,dish)
  cyl(foil,0,0,1.118,.146,.062,Z,20,.096,dish)
  rod(steel,[0,5.368,0],[.67,5.686,0],.045)
  cyl(rim,.67,6.141,0,.029,1.006)
  cyl(red,.67,6.492,0,.051,.244)
  light(0xff7551,.67,6.667,0,.105,.096,.105)
 }
 function well(){
  // Cable-fed auger in a hydraulic derrick, with hinged power wings.
  pallet(3.634,2.843)
  const rotor=new T.Group();rotor.name='auger';root.add(rotor)
  cyl(steel,0,1.279,0,.143,3.197,null,24,.143,rotor)
  const rail=[]
  for(let i=0;i<153;i++){
   const t=i/152,a=t*6*TAU
   rail.push(new V(.226*Math.cos(a),t*2.534-.045,.226*Math.sin(a)))
  }
  const helix=new T.TubeGeometry(new T.CatmullRomCurve3(rail),200,.112,8)
  const pos=helix.attributes.position
  for(let i=0;i<pos.count;i++){
   const j=Math.floor(i/9)
   const y=j/200*2.534-.045
   pos.setY(i,y+(pos.getY(i)-y)*.213)
  }
  helix.computeVertexNormals();add(helix,titanium,0,0,0,null,rotor)
  for(let [r,h,c,y] of [[.416,.135,steel,.473],[.289,.463,graphite,2.721],[.366,.119,red,2.939],[.409,.573,orange,3.324],[.356,.195,steel,3.683],[.25,.196,black,3.878]])cyl(c,0,y,0,r,h,null,20,r,y<3?rotor:root)
  // The annular dust seal and fasteners stay stationary around the drive.
  add(new T.TorusGeometry(.429,.058,7,28),graphite,0,.56,0,TOP)
  for(let k=0;k<12;k++){
   const a=TAU*k/12
   cyl(rim,.437*Math.sin(a),.618,.437*Math.cos(a),.029,.06,null,6)
   cyl(steel,.334*Math.sin(a),3.616,.334*Math.cos(a),.026,.057,null,6)
  }
  for(let k=0;k<14;k++){
   let a=TAU*k/14
   box(foil,.408*Math.sin(a),3.338,.408*Math.cos(a),.043,.516,.077,0,[0,a,0])
  }
  for(const s of [-1,1]){
   const x=s*.722
   box(steel,x,3.172,0,.225,5.512,.326)
   box(orange,x,3.172,.151,.166,5.49,.082)
   box(black,x*.799,3.213,0,.087,5.427,.227)
   cyl(titanium,x*.779,3.214,.139,.038,5.311)
   // Load pins and polished sheaves support each umbilical near the crown.
   const u=s*.446
   cyl(graphite,u,5.327,.001,.204,.198,Z,20)
   cyl(rim,u,5.327,.14,.218,.04,Z,20)
   cyl(black,u,5.327,.19,.094,.071,Z,10)
   rod(steel,[u,5.327,.179],[x,5.579,.179],.069,true)
   for(let j=0;j<11;j++){
    box(black,x,1.079+j*.399,.196,.099,.027,.017)
    cyl(rim,x,1.162+j*.399,.2,.024,.021,Z,6)
   }
   for(let y of [2.72,3.956]){
    box(steel,x*.881,y,0,.317,.17,.386,.017)
    cyl(black,x*.894,y,.203,.046,.047,Z,8)
   }
   box(steel,x*.723,3.342,0,.424,.434,.311)
   box(red,x*.736,3.353,.171,.418,.194,.052)
   for(const t of [-1,1]){
    rod(graphite,[1.512*s,.453,1.136*t],[x,4.615,0],.104,true)
    rod(orange,[1.512*s,.453,1.136*t],[x,1.525,0],.104,true)
    cyl(rim,1.499*s,.481,1.136*t,.141,.201)
    box(black,1.499*s,.587,1.136*t,.152,.082,.155,.027)
   }
   box(chalk,s*1.299,.899,.367,.834,.938,1.225,.081)
   box(navy,s*1.299,.885,.98,.697,.599,.064)
   for(let k=-3;k<=3;k++)box(rim,s*1.299,.892+k*.068,1.032,.57,.032,.052)
   hose(black,.047,[s*1.389,1.361,.635],[s*1.402,1.831,.264],[s*.979,3.66,.193],[s*.817,5.15,.167],[s*.59,5.484,.096],[s*.28,4.978,.096],[s*.226,3.548,.12])
   rod(steel,[s*1.314,.674,-.31],[s*1.844,2.11,-.611],.084)
   const pv=new T.Group();pv.position.set(s*2.384,2.13,-.59);pv.rotation.x=-.581;root.add(pv)
   box(rim,0,0,0,1.634,2.284,.09,0,null,pv)
   box(navy,0,0,.046,1.559,2.189,.014,0,null,pv)
   for(let i=0;i<8;i++)for(let j=0;j<11;j++)
    box((i+j)%3===0?0x2e4a73:0x294369,(i-3.5)*.192,(j-5)*.196,.059,.187,.191,.011,0,null,pv)
   for(let i of [-1,1]){
    box(titanium,i*.382,0,.067,.013,2.172,.012,0,null,pv)
    rod(steel,[i*.735,1.04,-.073],[0,0,-.093],.054,true,pv)
    rod(steel,[i*.735,-1.04,-.073],[0,0,-.093],.054,true,pv)
   }
   // Rear collection canisters and insulated discharge lines, with lifting hoops.
   const rx=s*.584
   cyl(graphite,rx,.549,-.933,.37,.257)
   cyl(chalk,rx,1.217,-.933,.318,1.182,null,24)
   add(new T.SphereGeometry(.318,20,8).scale(1,.609,1),chalk,rx,1.801,-.933)
   for(let y of [.776,1.249,1.747])cyl(y===1.249?blue:steel,rx,y,-.933,.329,.095,null,24)
   hose(rim,.043,[rx,1.972,-.933],[rx,2.236,-.814],[.281*s,2.232,-.561],[.281*s,.794,-.353],[.281*s,.562,-.288])
   cyl(blue,rx,1.992,-.933,.074,.109)
   cyl(black,s*1.842,2.11,-.611,.128,.377,X,14)
   cyl(orange,s*2.026,2.11,-.611,.098,.147,X,12)
   light(0xffdc9f,x,5.819,.283,.204,.09,.041)
  }
  box(graphite,0,5.808,0,1.788,.482,.526,.094)
  box(orange,0,5.808,.267,1.121,.313,.038)
  label(5,black,0,5.812,.29,1.069,.205)
  box(graphite,0,1.236,-1.274,1.633,.316,.093)
  label(12,chalk,0,1.24,-1.326,1.278,.187,[0,PI,0])
  // Keep the bit visible behind a knee-high open guard and a status console.
  for(let s of [-1,1]){
   cyl(steel,.661*s,.846,1.223,.043,.864)
   cyl(orange,.661*s,1.255,1.223,.062,.132)
   box(graphite,s*1.301,1.46,.739,.621,.335,.286,.025)
  }
  screen(-1.3,1.468,.896)
  label(10,chalk,1.301,1.464,.889,.617,.163)
  for(const y of [.89,1.251])rod(orange,[-.669,y,1.22],[.669,y,1.22],.032)
  box(steel,0,.604,1.214,1.403,.221,.216)
  for(let j=-4;j<=4;j++)box(orange,j*.144,.606,1.327,.076,.219,.012,0,[0,0,-.448])
 }
 function bench(){
  pallet(6.646,3.116)
  // Open-frame fused deposition gantry. The bed is occupied only during a print.
  const cart=new T.Group(),tip=new T.Group(),kit=new T.Group(),sealer=new T.Group()
  cart.name='bridge';tip.name='tip';kit.name='kit';sealer.name='sealer'
  root.add(cart,kit,sealer);cart.add(tip)
  const mid=-1.722
  cart.position.set(mid,0,.241);kit.position.set(mid,.775,.246)
  box(graphite,mid,.556,0,3.016,.32,2.789,.084)
  box(titanium,mid,.727,.233,2.244,.062,1.765)
  box(black,mid,.756,.233,1.962,.023,1.55)
  box(steel,0,.304,0,1.681,.595,1.316,.035,null,kit)
  for(let t of [-1,1]){
   box(orange,0,.563,t*.663,1.664,.074,.023,0,null,kit)
   box(black,t*.576,.333,0,.072,.624,1.383,0,null,kit)
   for(let j=-4;j<=4;j++)box(black,j*.146,.337,t*.666,.077,.19,.026,0,null,kit)
  }
  for(let side of [-1,1]){
   let x=mid+1.311*side
   box(black,x,.72,.216,.286,.097,1.946)
   for(let j=-6;j<=6;j++)box(orange,x,.778,.216+j*.141,.237,.014,.045,0,[0,.414,0])
   box(steel,x,2.666,.025,.186,.237,2.851,.029)
   cyl(rim,x,2.579,.095,.051,2.737,Z)
   for(let t of [-1,1]){
    let z=t*1.26
    box(black,x,1.697,z,.224,2.151,.231,.031)
    box(orange,x+.104*side,1.73,z,.047,2.023,.23)
    box(steel,x,.936,z,.343,.455,.301,.024)
    box(chalk,x,2.707,z,.325,.361,.294,.045)
    box(orange,x,2.709,z+.153,.26,.134,.021)
    for(let y of [2.602,2.819])cyl(steel,x,y,z+.15,.023,.036,Z,6)
   }
   let sx=mid+.484*side
   cyl(black,sx,1.47,-1.021,.456,.48,Z,32)
   cyl(side>0?foil:orange,sx,1.47,-1.021,.414,.517,Z,32)
   for(let t of [-1,1]){
    cyl(rim,sx,1.47,-1.021+t*.279,.512,.041,Z,32)
    cyl(steel,sx,1.47,-1.021+t*.317,.213,.073,Z)
    cyl(black,sx,1.47,-1.021+t*.363,.121,.058,Z,8)
   }
   box(steel,sx,1.054,-1.384,.153,1.243,.137)
   hose(orange,.022,[sx+.296,1.745,-1.021],[sx+.296,2.158,-1.022],[sx,2.461,-1.021],[mid,2.624,-1.017])
   box(steel,1.31*side,2.573,0,.266,.312,.294,.026,null,cart)
   cyl(orange,1.392*side,2.553,0,.102,.196,X,12,.102,cart)
  }
  box(chalk,mid,2.706,1.228,2.566,.237,.317,.026)
  label(7,navy,mid,2.706,1.39,1.257,.195)
  light(0xffe8b5,mid,2.569,1.231,1.961,.047,.146)
  box(steel,mid,2.677,-1.248,2.52,.215,.258)
  box(orange,0,2.456,0,2.62,.127,.214,0,null,cart)
  cyl(rim,0,2.351,0,.056,2.599,X,12,.056,cart)
  box(black,0,2.357,0,.418,.434,.483,.036,null,tip)
  box(orange,0,2.353,.246,.357,.256,.03,0,null,tip)
  for(let i=-2;i<=2;i++)box(black,.045*i,2.359,.264,.012,.139,.021,0,null,tip)
  // Name the telescoping ram separately so its length follows the build.
  let ram=new T.Group();ram.name='ram';tip.add(ram)
  cyl(titanium,0,0,0,.069,1,null,14,.069,ram)
  const nozzle=new T.Group();nozzle.name='nozzle';tip.add(nozzle)
  cyl(black,0,.147,0,.146,.199,null,12,.146,nozzle)
  cyl(foil,0,.072,0,.034,.128,null,12,.09,nozzle)
  cyl(0xff5821,0,.036,0,.062,.027,null,8,.062,nozzle,mats.lit)
  // Refrigerated press, feed enclosure and three independently visible export pods.
  box(graphite,1.525,1.27,-.776,3.096,1.701,1.181,.138)
  box(chalk,1.545,1.36,-.717,3.046,1.597,1.168,.117)
  box(navy,1.518,1.934,-.116,2.823,.275,.095,.021)
  label(8,chalk,1.518,1.939,-.063,1.669,.184)
  screen(.313,1.58,-.112)
  for(let j=0;j<15;j++)box(steel,.193+j*.189,2.184,-.768,.114,.069,.939)
  // The alloy press has its own tool head, independent of the kit printer
  // and export line. Four guide posts keep the die parallel to the bed.
  const platen=new T.Group(),blank=new T.Group()
  platen.name='frame press';blank.name='frame';root.add(platen,blank)
  const px=1.534,pz=-.765
  platen.position.set(px,2.925,pz);blank.position.set(px,2.363,pz)
  box(graphite,px,2.265,pz,2.663,.174,1.102,.034)
  box(steel,px,2.342,pz,2.274,.042,.854)
  box(navy,px,3.28,pz,2.759,.295,1.013,.051)
  box(chalk,px,3.287,-.248,2.151,.236,.037)
  label(11,navy,px,3.288,-.223,1.643,.185)
  box(orange,px,3.297,-1.281,1.608,.197,.039)
  label(13,black,px,3.298,-1.304,1.333,.149,[0,PI,0])
  box(orange,0,.038,0,2.149,.164,.831,.024,null,platen)
  box(graphite,0,-.056,0,1.914,.041,.799,0,null,platen)
  for(const side of [-1,1]){
   const x=px+1.233*side
   for(const dz of [-.367,.367]){
    cyl(rim,x,2.766,pz+dz,.048,.927)
    for(let y of [2.387,3.124])cyl(graphite,x,y,pz+dz,.088,.104,null,10)
    cyl(steel,x,3.441,pz+dz,.071,.064,null,6)
    cyl(black,1.233*side,.036,dz,.098,.164,null,10,.098,platen)
    box(graphite,1.12*side,.046,dz,.226,.117,.073,0,null,platen)
   }
   cyl(steel,px+.682*side,3.392,pz,.184,.334)
   cyl(orange,px+.682*side,3.513,pz,.191,.049)
   cyl(black,px+.682*side,3.442,pz,.121,.283)
   cyl(rim,.682*side,.38,0,.09,.524,null,16,.09,platen)
   cyl(graphite,.682*side,.128,0,.162,.11,null,16,.162,platen)
   hose(black,.031,[px+.797*side,3.479,pz],[x,3.479,pz],[x+.181*side,3.242,pz],[x+.212*side,2.228,pz],[x+.07*side,2.093,pz])
   box(steel,0,.058,.296*side,1.844,.116,.096,0,null,blank)
   box(steel,.871*side,.058,0,.102,.116,.515,0,null,blank)
   rod(titanium,[0,.057,-.293],[.524*side,.057,.297],.064,true,blank)
   box(steel,x,1.239,-1.389,.326,1.224,.087)
   for(let i=0;i<4;i++)box(orange,x,.854+i*.247,-1.435,.173,.032,.025)
  }
  box(navy,px,1.251,-1.374,1.843,1.262,.101)
  for(let j=0;j<9;j++)box(steel,px,.817+.111*j,-1.451,1.624,.057,.12)
  box(black,1.543,.586,.63,3.145,.305,1.581,.063)
  for(let j=0;j<10;j++)cyl(rim,1.547,.764,.016+j*.14,.056,3.016,X,12)
  box(navy,1.56,1.524,-.117,1.543,.327,.061)
  box(steel,1.56,0,0,1.173,.146,.427,.038,null,sealer)
  box(orange,1.56,0,.224,1.169,.083,.029,0,null,sealer)
  for(let i=0;i<3;i++){
   const pod=new T.Group(),x=.519+i*1.031;pod.name='cargo'+i;root.add(pod)
   pod.position.set(x,.826,.64)
   box(chalk,0,.349,0,.862,.707,1.147,.072,null,pod)
   box(navy,0,.634,0,.881,.092,1.157,0,null,pod)
   box(blue,0,.356,.58,.583,.149,.016,0,null,pod)
   for(let t of [-1,1]){
    box(orange,t*.322,.366,0,.068,.748,1.191,0,null,pod)
    box(steel,t*.322,.464,.607,.097,.107,.023,0,null,pod)
   }
   box(0x42e9b9,0,.348,.595,.264,.046,.011,0,null,pod,mats.lit)
  }
 }
 function prospect(){
  const pts=i=>[Math.sin(i*TAU/3)*.738,Math.cos(i*TAU/3)*.738]
  for(let i=0;i<3;i++){
   let [x,z]=pts(i)
   cyl(steel,x,.037,z,.116,.079,null,10)
   rod(rim,[x,.067,z],[0,1.421,0],.049)
   rod(orange,[x,.067,z],[x*.45,.793,z*.45],.074)
   rod(steel,[x*.495,.726,z*.495],[0,.491,0],.021)
  }
  cyl(navy,0,.932,0,.079,1.173)
  cyl(rim,0,1.393,0,.179,.156)
  box(orange,0,1.641,0,.688,.393,.479,.064)
  box(graphite,0,1.652,.22,.565,.237,.092,.035)
  label(6,chalk,0,1.656,.269,.478,.132)
  cyl(rim,0,2.366,0,.055,1.133)
  for(let k=0;k<4;k++)cyl(k%2?chalk:red,0,2.03+.218*k,0,.069,.195,null,10)
  cyl(black,0,2.902,0,.166,.104)
  cyl(graphite,0,3.222,0,.173,.086)
  cyl(titanium,0,3.467,0,.016,.432,null,8)
  box(chalk,-.771,.296,.359,.826,.461,.626,.054)
  box(black,-.771,.524,.359,.849,.092,.636,.031)
  for(let k=-2;k<3;k++){
   const x=-.771+k*.15
   rod(foil,[x,.647,.139],[x,.647,.571],.071)
   rod(rim,[x,.647,.529],[x,.647,.603],.073)
  }
  for(let t of [-1,1])box(steel,-.771,.699,.359+t*.144,.844,.057,.033)
 }
 return {root,finish,add,box,cyl,rod,hose,light,battery,water,relay,well,prospect,bench}
}

function template(kind,mats){
 if(kind==='solar'){
  const a=makeArray();a.update(1)
  // Collapse fixed deployed wings to two draw calls.
  a.root.updateMatrixWorld(true)
  const set=new Map()
  a.root.traverse(m=>{
   if(!m.isMesh)return
   if(!set.has(m.material))set.set(m.material,[])
   set.get(m.material).push(m.geometry.clone().applyMatrix4(m.matrixWorld))
  })
  const solar=new T.Group()
  for(let [m,geometries] of set){
   let p=new T.Mesh(mergeGeometries(geometries),m)
   p.receiveShadow=true;p.castShadow=!m.map
   solar.add(p)
  }
  return solar
 }
 const f=fabricator(mats)
 f[kind]()
 return f.finish()
}

export const utilityModel=kind=>template(kind,materials())
const supports={
 bench:[3.133,1.368],solar:[1.09,1.09],battery:[1.405,.725],water:[1.72,.895],relay:[1.39],well:[1.627,1.232],prospect:[.738]
}
const local=(x,z,yaw,dx,dz)=>[x+Math.cos(yaw)*dx+Math.sin(yaw)*dz,z-Math.sin(yaw)*dx+Math.cos(yaw)*dz]
function stand(kind,x,z,yaw,height){
 const [u,v]=supports[kind]
 const pad=v?[[u,v],[-u,v],[u,-v],[-u,-v]]:Array.from({length:3},(_,i)=>[u*Math.sin(i*TAU/3),u*Math.cos(i*TAU/3)])
 const levels=pad.map(([a,b])=>height(...local(x,z,yaw,a,b)))
 const y=Math.max(height(x,z),...levels)
 return {pad,levels,y,u,v:v||u}
}
function feet(f,kind,x,z,yaw,height,profile,seed){
 const {pad,levels,y}=profile
 pad.forEach(([u,v],i)=>{
  const h=y-levels[i]
  if(kind!=='prospect'){
   // Octagonal load spreaders with opposing anchor bolts and jack collars.
   f.cyl(graphite,u,-h-.044,v,.334,.11,null,8,.31)
   f.cyl(titanium,u,-h+.014,v,.275,.026,null,8)
   f.cyl(orange,u,-h+.041,v,.207,.039,null,12)
   for(const a of [-1,1])f.cyl(black,u+.248*a,-h+.048,v,.033,.06,null,6)
  }
  if(h<.042)return
  const radius=kind==='prospect'?.094:.168
  f.cyl(steel,u,-h*.5,v,radius*.59,h+.083,null,10)
  f.cyl(graphite,u,-h+.006,v,radius*1.26,.106,null,12,radius*.93)
  f.cyl(titanium,u,-h+.078,v,radius*.759,.123,null,12)
 })
 if(kind==='prospect'){
  // Four feet support the sample case independently of the beacon tripod.
  for(let i of [-1,1])for(let j of [-1,1]){
   const px=-.771+i*.336,pz=.359+j*.222,d=Math.max(0,y-height(x+px,z+pz))
   f.cyl(graphite,px,.032-.5*d,pz,.039,d+.08,null,8)
   f.cyl(steel,px,.013-d,pz,.085,.04,null,10)
  }
  // Frosted ejecta around the survey cores. Keep each field unique but stable.
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  for(let i=0;i<113;i++){
   let a=rand()*TAU,r=1.44+rand()**1.65*3.8,dx=r*Math.sin(a),dz=r*Math.cos(a)
   const size=.069+rand()**3*.511
   const stone=new T.IcosahedronGeometry(1,i%5?0:1)
   stone.scale(size*1.431,size*.72,size*.913)
   const p=stone.attributes.position
   for(let j=0;j<p.count;j++){
    let u=p.getX(j),v=p.getY(j),w=p.getZ(j)
    const shift=1+.18*Math.sin(21*u+12*v+w*17)
    p.setXYZ(j,u*shift,v*shift,w*shift)
   }
   stone.computeVertexNormals()
   f.add(stone,[0x818a96,0x989692,0xbbb9b5,0x7b9aac,0xc7dadd,0x445462][i%6],dx,height(x+dx,z+dz)-y-size*.147,dz,[rand()*.51,rand()*6,rand()*.51])
  }
 }
}
function plug(b,height,outlet=false,liquid=false){
 const yaw=b.yaw||0,{x:px,z:pz,rise:dy}=socket(b,liquid?'pipe':'dc',outlet)
 const y=stand(b.kind,b.x,b.z,yaw,height).y
 const path=[]
 for(let k of [0,.141,.312,.517,.901]){
  const [x,z]=local(px,pz,yaw,0,liquid?-k:k)
  const bed=height(x,z)+(liquid?.084:.044)
  path.push([x,Math.max(bed,y+dy-(Math.max(0,k-.136)*2.19)**1.72),z])
 }
 return path
}
function cable(f,from,to,height,liquid=false){
 const a=from.at(-1),b=to.at(-1)
 const dx=b[0]-a[0],dz=b[2]-a[2],d=Math.hypot(dx,dz)
 if(d<.021)return
 const count=Math.ceil(d*2),lead=[]
 for(let i=1;i<count;i++){
  const u=i/count,slack=Math.min(.79,d*.065)*Math.sin(u*PI)*Math.sin(1.48*u*PI)
  const x=a[0]+dx*u+slack*dz/d,z=a[2]+dz*u-slack*dx/d
  lead.push([x,height(x,z)+(liquid?.084:.044),z])
 }
 f.hose(liquid?blue:black,liquid?.077:.043,...from,...lead,...to.reverse())
 for(let i=1;i<lead.length-1;i+=liquid?4:6){
  const p=lead[i],q=lead[i+1]
  f.rod(liquid?titanium:orange,p,p.map((v,j)=>v*.771+.229*q[j]),liquid?.081:.045)
 }
}
function link(f,b,height,o){
 const routed=!!o?.flow
 for(const k of channels(b)){
  if(routed&&k==='dc')continue
  const pipe=k==='pipe',live=connected(b,k),color=pipe?0x42c5e8:orange
  const from=plug(b,height,false,pipe),[x,y,z]=from[0],a=b.yaw||0
  const axis=t=>[x+Math.sin(a)*t,y,z+Math.cos(a)*t]
  const sign=pipe?-1:1
  // Keyed ferrule, two retaining bands, a recessed contact and state lamp.
  f.rod(steel,axis(-.04*sign),axis(.086*sign),.103)
  f.rod(black,axis(.086*sign),axis(.102*sign),.076)
  f.rod(color,axis(.051*sign),axis(.073*sign),.109)
  const [u,,v]=axis(.05*sign)
  f.light(live?0x70f8ae:0xff4726,u,y+.12,v,.112,.052,.112)
  if(!live){
   // A red service wand can be spotted from the ridge or on foot.
   const [ax,,az]=axis(sign*.86),i=ax+.39*Math.cos(a),j=az-.39*Math.sin(a),g=height(i,j)
   f.cyl(graphite,i,g+.5,j,.044,1)
   f.cyl(orange,i,g+.75,j,.055,.4)
   f.light(0xff4519,i,g+1.09,j,.155,.194,.155)
   f.cyl(black,i,g+1.21,j,.11,.061)
   if(!b[k])continue
   from.splice(0,3)
   from[0][1]=height(from[0][0],from[0][2])+.107
   f.rod(rim,from[0],from[1],.089)
   f.rod(color,from[0],from[0].map((n,j)=>n*.76+from[1][j]*.24),.099)
  }else{
   f.rod(color,axis(.108*sign),axis(.187*sign),.082)
   f.rod(steel,axis(.19*sign),axis(.22*sign),.079)
  }
  const to=pipe?[
    [8.073,.65,-.47],[7.82,.65,-.47],[7.52,.568,-.47],[7.26,.199,-.58],[7.11,.083,-.784],[7,.082,-1.11]
  ]:plug(mast,height,true)
  // Survey the landed water umbilical too. Keep the existing connector
  // geometry, including the loose end while the player is latching it.
  if(pipe&&routed){
   const course=waterCourse(o,b),guide=[]
   for(let i=1;i<course.length;i++){
    const [x,z,h]=course[i-1],[u,v,end]=course[i]
    const n=Math.ceil(Math.hypot(u-x,v-z)*2)
    for(let j=1;j<=n;j++){
     if(i===course.length-1&&j===n)break
     const a=x+(u-x)*j/n,c=z+(v-z)*j/n
     guide.push([a,height(a,c)+h+(end-h)*j/n,c])
    }
   }
   f.hose(blue,.077,...from,...guide,...to.reverse())
   for(let i=1;i<guide.length-1;i+=4){
    const p=guide[i],q=guide[i+1]
    f.rod(titanium,p,p.map((v,j)=>v*.771+.229*q[j]),.081)
   }
   continue
  }
  let prev=from
  for(const [px,pz] of b[k]||[]){
   const h=height(px,pz),point=[px,h+(pipe?.084:.044),pz]
   cable(f,prev,[point],height,pipe)
   prev=[point]
   f.cyl(graphite,px,h+.035,pz,.212,.092,null,8)
   f.cyl(steel,px,h+.117,pz,.152,.17,null,12)
   f.cyl(color,px,h+.224,pz,.167,.062,null,12)
   f.cyl(black,px,h+.278,pz,.105,.052,null,6)
   for(const s of [-1,1])f.cyl(rim,px+.164*s,h+.097,pz,.026,.048,null,6)
  }
  cable(f,prev,to,height,pipe)
 }
}
export function makeInfrastructure(scene,height){
 const mats=materials(),templates=new Map(),refs=[],layer=new T.Group()
 layer.name='Surface expansion';scene.add(layer)
 const preview=new T.MeshBasicMaterial({transparent:true,opacity:.47,depthWrite:false,toneMapped:false})
 const ao=document.createElement('canvas');ao.width=ao.height=128
 const context=ao.getContext('2d'),grad=context.createRadialGradient(64,64,0,64,64,64)
 for(let [offset,alpha] of [[0,.86],[.35,.67],[.561,.37],[.76,.1],[1,0]])grad.addColorStop(offset,'rgba(0,0,0,'+alpha+')')
 context.fillStyle=grad;context.fillRect(0,0,128,128)
 const shadow=new T.MeshBasicMaterial({map:new T.CanvasTexture(ao),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1})
 const halo=context.createRadialGradient(64,64,0,64,64,64)
 for(let [offset,alpha] of [[0,1],[.05,.98],[.16,.51],[.46,.104],[1,0]])halo.addColorStop(offset,'rgba(255,255,255,'+alpha+')')
 const disc=document.createElement('canvas');disc.width=disc.height=128
 const pen=disc.getContext('2d');pen.fillStyle=halo;pen.fillRect(0,0,128,128)
 const cone=new T.CanvasTexture(disc)
 const beam=new T.MeshBasicMaterial({toneMapped:false})
 const lens=new T.CylinderGeometry(.149,.149,.261,16)
 const flare=new T.SpriteMaterial({map:cone,transparent:true,toneMapped:false,depthWrite:false,blending:T.AdditiveBlending})
 const instance=kind=>{
  if(!templates.has(kind))templates.set(kind,template(kind,mats))
  return templates.get(kind).clone()
 }
 // Lower new frames onto their fixed shoes, independent of sim time.
 const pending=new WeakSet()
 function anchor(b){
  if(!prefersReduced())pending.add(b)
 }
 let part=null,plan='',survey='',cables=null
 function ghost(kind,x,z,yaw=0,valid=true){
  if(!kind){if(part)part.visible=false;return}
  if(!part||part.name!==kind){
   if(part)layer.remove(part)
   part=instance(kind);part.name=kind
   part.traverse(o=>{if(o.isMesh){o.material=preview;o.castShadow=o.receiveShadow=false}})
   layer.add(part)
  }
  const profile=stand(kind,x,z,yaw,height)
  part.visible=true;part.position.set(x,profile.y,z)
  part.rotation.y=yaw;preview.color.set(valid?0x57ebd0:0xff6039)
  return Math.round((profile.y-Math.min(...profile.levels))*100)
 }
 function removeWhere(matches){
  for(let i=refs.length-1;i>=0;i--){
   const r=refs[i]
   if(!matches(r))continue
   layer.remove(r.obj)
   r.tail.traverse(o=>{if(o.isMesh)o.geometry.dispose()})
   if(r.lamp){r.lamp.material.dispose();r.glow.material.dispose()}
   refs.splice(i,1)
  }
 }
 function removeCables(){
  if(cables){layer.remove(cables);cables.traverse(o=>{if(o.isMesh)o.geometry.dispose()});cables=null}
 }
 function clear(){
  ghost(null);removeWhere(()=>true);removeCables();plan=survey=''
 }
 function put(b,id){
  const {kind,x,z,yaw=0}=b,profile=stand(kind,x,z,yaw,height)
  const obj=instance(kind),f=fabricator(mats)
  obj.position.set(x,profile.y,z);obj.rotation.y=yaw
  feet(f,kind,x,z,yaw,height,profile,id*5771+14793)
  const tail=f.finish()
  if(pending.has(b)){
   const carrier=new T.Group()
   carrier.add(...obj.children.slice());obj.add(carrier)
  }
  obj.add(tail)
  const {u,v,y}=profile
  const skirt=new T.PlaneGeometry(u*4+.7,v*4+.7,18,18);skirt.rotateX(-PI/2)
  const p=skirt.attributes.position
  for(let j=0;j<p.count;j++)p.setY(j,height(...local(x,z,yaw,p.getX(j),p.getZ(j)))-y+.021)
  tail.add(new T.Mesh(skirt,shadow))
  const r={obj,tail,key:[kind,x,z,yaw].join(','),rotor:obj.getObjectByName('auger'),azimuth:obj.getObjectByName('azimuth')}
  if(pending.has(b)){
   pending.delete(b);r.frame=obj.children[0];r.lower=performance.now()
  }
  if(kind==='water')r.sight=obj.getObjectByName('water level')
  if(kind==='bench'){
   const names=['bridge','tip','kit','ram','nozzle','sealer','cargo0','cargo1','cargo2']
   r.platen=obj.getObjectByName('frame press');r.blank=obj.getObjectByName('frame')
   for(let name of names)r[name]=obj.getObjectByName(name)
   r.bench=true
  }
  if(kind==='prospect'){
   r.id=id;r.lamp=new T.Mesh(lens,beam.clone())
   r.glow=new T.Sprite(flare.clone());r.glow.scale.setScalar(5.38)
   r.lamp.position.y=r.glow.position.y=3.068;obj.add(r.lamp,r.glow)
  }
  layer.add(obj);refs.push(r)
 }
 function update(buildings,sites,now,shade,o){
  buildings=buildings.filter(b=>!b.mobile)
  if(o?.crew&&!o.moon)buildings=[{kind:'bench',x:-9,z:18,yaw:0},...buildings]
  if(!revealed(scene,'beacon'))sites=[]
  const surveyId=sites.map(s=>s.x+','+s.z).join(';')
  if(surveyId!==survey){
   removeWhere(r=>r.lamp);survey=surveyId
   sites.forEach((s,id)=>put({kind:'prospect',x:s.x,z:s.z},id))
  }
  const keys=buildings.map(b=>[b.kind,b.x,b.z,b.yaw||0].join(',')),digest=(o?.flow?'routed'+o.layout?.rev:'radial')+keys.join(';')+buildings.map(b=>[b.dc===null?'empty':b.dc,b.dcOpen,b.fed,b.pipe===null?'empty':b.pipe,b.pipeOpen].join('/')).join(';')
  if(plan!==digest){
   removeWhere(r=>!r.lamp&&!keys.includes(r.key));removeCables();plan=digest
   const bridge=fabricator(mats)
   for(let i=0;i<buildings.length;i++){
    let b=buildings[i]
    if(!refs.some(r=>r.key===keys[i]))put(b,0)
    const ref=refs.find(r=>r.key===keys[i])
    ref.powered=online(b)
    if(b.kind==='well')ref.site=b.site
    if(b.kind!=='well')link(bridge,b,height,o)
   }
   if(buildings.some(b=>b.kind!=="well")){cables=bridge.finish();layer.add(cables)}
  }
  let settling=false
  for(const r of refs){
   if(r.frame){
    const t=Math.min(1,(performance.now()-r.lower)/1080)
    r.frame.position.y=.39*(1-T.MathUtils.smoothstep(t,0,1))
    settling=true
    if(t>=1)r.frame=null
   }
   if(r.bench){
    const progress=o.print||0
    r.kit.visible=progress>.001;r.kit.scale.y=progress
    const h=progress*.649+.779
    r.tip.position.x=.781*Math.sin(progress*502)
    r.bridge.position.z=.249+.586*Math.sin(progress*97)
    r.nozzle.position.y=h;r.ram.position.y=(2.164+h)/2;r.ram.scale.y=2.164-h
    r.sealer.position.set(0,1.776-(o.packRate?.084*Math.abs(Math.sin(now*3)):0),.216)
    // Derive press travel from work done, so a power loss freezes the die.
    const stroke=o.casting?Math.sin(PI*o.casting):0
    r.platen.position.y=2.925-.366*stroke*stroke
    r.blank.visible=!!o.casting
    const stock=Math.max(0,available(o)||0)
    for(let i=0;i<3;i++){
     const pod=r['cargo'+i]
     pod.visible=i<stock||i===stock&&o.crate>.001
     pod.scale.y=i<stock?1:Math.max(.03,(o.crate||0)/1.2)
    }
   }
   if(r.sight)r.sight.scale.x=o?T.MathUtils.clamp((o.water||0)/(o.waterCap||3.6),.001,1):.67
   if(r.rotor){
    // Stop on full buffer. No backlogged spin when a crawler takes a load.
    if((o?.sites?.[r.site]?.stock||0)<6)r.rotor.rotation.y-=3.4*(now-(r.prev??now))
    r.prev=now
   }
   if(r.azimuth)r.azimuth.rotation.y=r.powered?.39+.51*Math.sin(now*.092):0
   if(r.lamp){
    const scanned=sites[r.id].scanned
    const pulse=scanned?.81:.16+.82*Math.pow(.5+.5*Math.cos(now*4.6+r.id),4)
    r.lamp.material.color.set(scanned?0x57ffce:0xff9a29).multiplyScalar(.6+pulse)
    r.glow.material.color.set(scanned?0x51e9bf:0xff9426)
    r.glow.material.opacity=pulse*(.99-.23*(shade||0))
   }
  }
  return settling
 }
 return {clear,update,ghost,anchor}
}
