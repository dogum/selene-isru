import {moved} from './layout-site.js'
// FC-01. The deck is level and the four jack strokes are cut to the actual
// contact elevations. Geometry is in metres relative to the top of the deck.
import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js'
import {weld} from './frontier.js'

export const stackSite={x:46,z:-27,aim:1.7}
const dark=0x151a23,seal=0x272c36,charcoal=0x404854,steel=0xabb3bf,alloy=0x737f90,
 ivory=0xf0ede2,amber=0xf4751c,brass=0xd49339,blue=0x247e9c,light=0xb9f5ff
const half=Math.PI/2,sides=[-1,1],feet=[[-2.28,1.19],[2.28,1.19],[-2.28,-1.19],[2.28,-1.19]]

// A single local atlas, including the markings on the back and top. Never
// depend on the inventory and the game keeping the same texture alive.
function labels(root){
 if(typeof document==='undefined')return
 const c=document.createElement('canvas')
 c.width=c.height=512
 const ctx=c.getContext('2d'),planes=[]
 ctx.fillStyle='#fff'
 ctx.font='bold 51px Arial, sans-serif'
 ctx.textAlign='center';ctx.textBaseline='middle'
 function stencil(i,text,x,y,z,w,h,rx=0,ry=0){
  ctx.fillText(text,256,64*i+34,496)
  const g=new T.PlaneGeometry(w,h),uv=g.attributes.uv
  for(let j=0;j<uv.count;j++)uv.setY(j,(7-i+.012+.976*uv.getY(j))/8)
  planes.push(g.rotateX(rx).rotateY(ry).translate(x,y,z))
 }
 stencil(0,'SELENE   /   FC-01',1.666,1.539,1.063,.876,.121)
 stencil(1,'PEM   •   6 kW',1.666,1.231,1.067,.873,.105)
 stencil(2,'H₂O',-1.69,1.14,.967,1.5,.177)
 stencil(3,'H₂',-.702,.367,1.369,.997,.115)
 stencil(4,'O₂',-.28,.367,1.369,.997,.115)
 stencil(5,'FC-01',1.671,1.785,.448,1.57,.268,-half)
 stencil(6,'HEAT REJECTION    /    KEEP CLEAR',0,1.08,-1.396,2.56,.159,0,Math.PI)
 stencil(7,'SELENE    •    SURFACE POWER',0,-.136,1.48,1.358,.101)
 const map=new T.CanvasTexture(c)
 map.anisotropy=4;map.colorSpace=T.SRGBColorSpace
 const m=new T.Mesh(mergeGeometries(planes),new T.MeshStandardMaterial({map,alphaTest:.47,roughness:.72}))
 root.add(m)
 planes.forEach(g=>g.dispose())
}

// Crumpled multilayer insulation. Each facet has its own normal. Evaluate
// creases at the same positions on both sides of the seam and at the edges.
function blanket(){
 const shell=new T.CylinderGeometry(.475,.475,.485,32,6,true)
 const p=shell.attributes.position
 for(let i=0;i<p.count;i++){
  const a=(i%33)%32,b=Math.floor(i/33)
  if(!b||b===6)continue
  const k=1+.027*Math.sin(17*a+b*8.3)+.023*Math.cos(a*5.66-b*3.32)
  p.setXYZ(i,p.getX(i)*k,p.getY(i)+.019*Math.sin(a*9.1-b),p.getZ(i)*k)
 }
 const g=shell.toNonIndexed()
 g.computeVertexNormals();shell.dispose()
 return g
}

function standard(){
 // A rigid, two-sided mission pennant on an extending mast. No waving
 // animation on an airless surface. The seal is backlit after the award.
 const group=new T.Group(),{box,add,strut,finish}=weld(group)
 group.name='Charter standard'
 strut(steel,[0,2,0],[0,3.96,0],.039)
 strut(amber,[0,3.89,0],[0,4.04,0],.075)
 strut(0xffce65,[0,4.04,0],[0,4.16,0],.06,true)
 strut(dark,[0,4.16,0],[0,4.195,0],.071)
 box(brass,[.688,3.365,0],[1.365,.867,.075])
 box(dark,[.688,3.365,0],[1.291,.796,.088])
 for(const y of [3.72,3.02])strut(steel,[0,y-.065,0],[0,y+.065,0],.071)
 for(const side of sides){
  const origin=[.688-.068*side,3.365,.056*side]
  const u=x=>.688+side*(x-.688)
  const seal=new T.RingGeometry(.15,.284,32,1,Math.PI*.68,Math.PI*1.45)
  for(let i=0;i<33;i++){
   const p=seal.attributes.position
   p.setXYZ(i,p.getX(i)+.083,p.getY(i)+.077,0)
  }
  add(seal,0xffd586,origin,[0,side>0?0:Math.PI,0],true)
  strut(ivory,[u(.31),3.085,.067*side],[u(.95),3.66,.067*side],.012,true)
  add(new T.SphereGeometry(.059,12,6),0xffaa31,[u(.885),3.603,.066*side],null,true)
  for(let n=0;n<4;n++)box(0xffca62,[u(1.14),3.19+.111*n,.052*side],[.091,.045,.012],null,true)
 }
 finish()
 group.position.set(-2.378,0,-.526)
 return group
}

function assembly(ground,withStandard){
 const root=new T.Group(),body=weld(root),metal=weld(root)
 root.name='FC-01 fuel cell'
 const {box,add,strut}=body
 const round=(c,p,d,r)=>add(new RoundedBoxGeometry(...d,1,r),c,p)
 const vertical=(c,x,y,z,r,h,top=r,n=20)=>metal.add(new T.CylinderGeometry(top,r,h,n),c,[x,y,z])
 const ring=(c,x,y,z,r,t,front=false)=>metal.add(new T.TorusGeometry(r,t,6,24),c,[x,y,z],front?null:[half,0,0])
 function hose(c,r,...points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  metal.add(new T.TubeGeometry(path,points.length*3,r,8),c,[0,0,0])
 }
 // Ribbed cargo pallet and independently levelled jack bodies.
 round(charcoal,[0,-.167,0],[5.21,.318,2.927],.055)
 box(alloy,[0,-.033,0],[5.143,.059,2.879])
 for(let n=-12;n<=12;n++)box(seal,[n*.203,-.002,0],[.017,.008,2.86])
 for(const side of sides){
  box(steel,[0,-.274,side*1.465],[5.04,.048,.037])
  box(dark,[0,-.138,side*1.463],[1.48,.148,.024])
  for(const i of sides){
   for(let k=0;k<4;k++){
    const x=i*(.94+.346*k)
    box(dark,[x,-.141,side*1.458],[.244,.14,.033])
    box(amber,[x+i*.136,-.14,side*1.471],[.051,.14,.02],[0,0,-.265])
   }
   add(new T.TorusGeometry(.074,.022,6,12),steel,[i*2.435,.069,side*1.328])
   box(dark,[i*2.435,.013,side*1.328],[.211,.059,.09])
  }
  for(let i=0;i<7;i++)box(dark,[side*2.607,-.149,-1.09+i*.365],[.014,.142,.241])
 }
 for(const [x,z] of feet){
  const g=ground(x,z)
  vertical(dark,x,g+.01,z,.298,.095,.289,12)
  vertical(steel,x,g+.111,z,.25,.128,.107,12)
  vertical(alloy,x,(g-.185)/2,z,.091,-g-.436)
  vertical(amber,x,-.345,z,.152,.275)
  for(const y of [-.452,-.347])vertical(seal,x,y,z,.157,.03)
  for(let i=0;i<6;i++)vertical(alloy,x+.213*Math.sin(i*Math.PI/3),g+.073,z+.213*Math.cos(i*Math.PI/3),.021,.041,.021,6)
 }

 // The PEM cartridge is clamped between insulated end plates. Tie rods and
 // captive hex nuts span the charcoal bipolar plates and contact fingers.
 box(dark,[0,1.168,.463],[1.671,.687,.839])
 for(let j=-17;j<=17;j++){
  const x=j*.048
  box(j%6===0?brass:alloy,[x,1.168,.463],[.027,.753,.891])
  box(seal,[x,1.162,.463],[.014,.786,.912])
 }
 for(const side of sides){
  const x=side*.921
  round(ivory,[x,1.166,.463],[.18,.995,1.05],.044)
  box(amber,[side*.827,1.166,.467],[.037,.928,.97])
  box(charcoal,[x,.378,.465],[.153,.695,.958])
  box(steel,[x,.063,.465],[.292,.123,1.127])
  for(const z of [.013,.911]){
   for(const y of [.758,1.568]){
    const end=side*1.053
    metal.strut(steel,[0,y,z],[end,y,z],.035)
    metal.strut(alloy,[side*1.011,y,z],[end,y,z],.065,false,6)
   }
   for(const x1 of [x-.111,x+.111])vertical(steel,x1,.134,z,.023,.043,.023,6)
  }
 }
 // Regulated gas inlets, keyed valves and two short braided gas lines.
 box(charcoal,[-.489,.376,1.197],[.827,.711,.312])
 for(const [x,c] of [[-.702,amber],[-.28,blue]]){
  box(dark,[x,.367,1.357],[.331,.176,.017])
  vertical(c,x,.768,1.191,.122,.169,.122,12)
  for(const y of [.693,.855])vertical(steel,x,y,1.191,.134,.036)
  hose(steel,.042,[x,.86,1.191],[x,.99,1.191],[x+.084,1.046,1.146],[x+.084,1.06,.88])
  metal.strut(steel,[x,.552,1.324],[x,.552,1.454],.032)
  ring(c,x,.552,1.446,.094,.019,true)
  for(const s of sides)metal.strut(c,[x-.075,.552-.053*s,1.445],[x+.075,.552+.053*s,1.445],.012)
 }
 // Water knockout vessel. Crinkled gold foil sits between split clamps.
 const X=-1.69,Z=.432
 vertical(seal,X,.185,Z,.568,.36)
 vertical(ivory,X,1.007,Z,.467,1.52,.467,32)
 for(const y of [.311,1.762])metal.add(new T.SphereGeometry(.466,28,12).scale(1,.65,1),ivory,[X,y,Z])
 metal.add(blanket(),0xffb63b,[X,.699,Z])
 for(const y of [.451,.954,1.697]){
  vertical(charcoal,X,y,Z,.496,.089,.496,32)
  ring(steel,X,y,Z,.503,.014)
  for(let n=0;n<8;n++){
   const a=n*Math.PI/4
   vertical(steel,X+.487*Math.sin(a),y,Z+.487*Math.cos(a),.025,.112,.025,6)
  }
 }
 vertical(blue,X,1.142,Z,.474,.214,.474,32)
 box(blue,[X,1.142,.923],[.457,.213,.081])
 for(const dx of [-.317,.317]){
  vertical(steel,X+dx,1.028,.846,.021,1.419)
  for(const y of [.47,1.681])vertical(alloy,X+dx,y,.846,.052,.081)
 }
 vertical(charcoal,X,2.048,Z,.132,.104)
 hose(steel,.056,[X,2.079,Z],[X,2.264,Z],[-1.576,2.367,Z],[-.903,2.367,Z],[-.726,2.208,Z],[-.726,1.524,Z])
 for(const x of [X,-.726])vertical(blue,x,2.18,Z,.083,.097)
 // Coolant pump housing, bearing cover, ribbed motor and discharge riser.
 metal.strut(seal,[.304,.394,.131],[.304,.394,1.029],.207,false,18)
 for(let j=0;j<6;j++)metal.strut(alloy,[.304,.394,.253+j*.093],[.304,.394,.301+j*.093],.241,false,16)
 for(const x of [.145,.46])box(charcoal,[x,.117,.61],[.102,.235,.979])
 metal.strut(amber,[.304,.394,.951],[.304,.394,1.168],.279,false,24)
 metal.strut(steel,[.304,.394,1.167],[.304,.394,1.197],.241,false,24)
 metal.strut(seal,[.304,.394,1.195],[.304,.394,1.237],.151,false,24)
 ring(steel,.304,.394,1.238,.099,.013,true)
 metal.strut(alloy,[.304,.394,1.229],[.304,.394,1.259],.058,false,6)
 for(let i=0;i<8;i++){
  const a=i*Math.PI/4,x=.304+.202*Math.sin(a),y=.394+.202*Math.cos(a)
  metal.strut(alloy,[x,y,1.195],[x,y,1.222],.022,false,6)
 }
 hose(blue,.061,[.543,.394,1.061],[.71,.394,1.061],[.752,.539,.988],[.752,.53,-.723],[.817,.731,-1.038],[.817,1.115,-1.116])
 hose(steel,.051,[.098,.411,.202],[-.083,.411,.202],[-.142,.56,.203],[-.142,.815,.203])

 // Two canted radiators, with individual heat pipes on the service side.
 // Headers and converging braces keep the reverse view readable from EVA.
 round(seal,[0,1.071,-1.226],[4.795,.289,.301],.04)
 box(dark,[0,1.08,-1.383],[2.675,.204,.019])
 for(const i of sides){
  const x=i*1.18
  for(const j of sides){
   const u=x+j*.98
   strut(steel,[u,.103,-1.26],[u,1.103,-1.26],.051)
   strut(alloy,[u,.103,-.382],[u,1.075,-1.26],.051)
   box(amber,[u,1.077,-1.228],[.131,.365,.317])
   box(seal,[u,.083,-.816],[.149,.166,1.19])
  }
  const angle=.366
  function flat(c,u,v,w,a,b,d){
   box(c,[x+u,1.961+v*Math.cos(angle)-w*Math.sin(angle),-.884+v*Math.sin(angle)+w*Math.cos(angle)],[a,b,d],[angle,0,0])
  }
  flat(seal,0,0,0,2.32,1.746,.125)
  for(const j of sides){
   flat(steel,0,j*.832,0,2.39,.075,.166)
   flat(amber,j*1.125,0,0,.057,1.609,.172)
   for(let n=-2;n<=2;n++)flat(ivory,j*.535,n*.309,-.067,1.052,.291,.021)
  }
  for(let j=-5;j<=5;j++){
   const u=j*.19
   flat(alloy,u,0,.071,.167,1.542,.022)
   flat(steel,u,0,.097,.031,1.567,.051)
   for(const k of sides)flat(charcoal,u,k*.581,.127,.078,.053,.037)
  }
 }
 hose(blue,.063,[-.472,1.324,.088],[-.472,1.324,-.33],[-.51,1.154,-.576],[-.51,1.11,-1.069])

 // Bus converter cabinet with a segmented 0–6 kW meter and guarded couplers.
 round(ivory,[1.676,.919,.448],[1.14,1.705,1.134],.091)
 box(charcoal,[1.676,.066,.448],[1.213,.146,1.178])
 box(dark,[1.671,1.772,.448],[.683,.021,.317])
 round(seal,[1.666,1.214,1.024],[1.002,.897,.068],.031)
 box(dark,[1.666,1.23,1.057],[.887,.418,.011])
 for(const s of sides){
  box(amber,[1.671+s*.481,1.526,1.043],[.057,.379,.042])
  for(const y of [.845,1.592])metal.strut(steel,[1.666+s*.459,y,1.032],[1.666+s*.459,y,1.083],.017,false,6)
  for(const y of [.241,1.583])box(amber,[2.246,y,.446],[.021,.078,.931])
 }
 for(let n=0;n<10;n++)box(charcoal,[2.25,.477+n*.097,.45],[.049,.046,.861],[0,0,.266])
 for(let n=0;n<9;n++)box(alloy,[1.426,.221+n*.053,1.021],[.43,.027,.064])
 for(let n=0;n<2;n++){
  const x=1.819+n*.221
  metal.strut(seal,[x,.5,.979],[x,.5,1.081],.099)
  metal.strut(alloy,[x,.5,1.074],[x,.5,1.145],.067,false,8)
  hose(n?amber:seal,.042,[x,.5,1.118],[x,.442,1.251],[x,.228,1.278],[x,.005,1.247])
 }
 for(let n=0;n<3;n++){
  const x=1.753+n*.12
  metal.strut(alloy,[x,.895,1.047],[x,.895,1.093],.033)
  metal.strut(n===2?amber:seal,[x,.895,1.091],[x,.935,1.131],.018,false,8)
 }
 const bars=[]
 for(let i=0;i<12;i++){
  const x=1.295+i*.0675
  box(charcoal,[x,1.362,1.068],[.046,.098,.011])
  bars.push(new T.BoxGeometry(.046,.098,.01).translate(x,1.362,1.075))
 }
 const meter=new T.Mesh(mergeGeometries(bars),new T.MeshBasicMaterial({color:0x65ffdb,toneMapped:false}))
 meter.name='FC-01 output'
 bars.forEach(g=>g.dispose())
 // One beacon and two hardwired annunciators use the same status colour.
 const leds=weld(root)
 leds.add(new T.CylinderGeometry(.079,.079,.137,12),0xffffff,[-2.378,2.073,-.526],null,true)
 leds.box(0xffffff,[1.417,.895,1.066],[.316,.059,.017],null,true)
 for(const i of sides)leds.box(0xffffff,[1.702*i,1.079,-1.382],[.261,.046,.015],null,true)
 leds.finish()
 const lamp=root.children[0]
 lamp.name='FC-01 status'
 vertical(charcoal,-2.378,.171,-.526,.139,.342)
 vertical(steel,-2.378,1.095,-.526,.058,1.821)
 for(const y of [.355,1.869,2.178])vertical(seal,-2.378,y,-.526,.093,.099)
 for(const x of [-2.27,2.27]){
  box(dark,[x,-.147,1.469],[.203,.106,.058])
  box(light,[x,-.146,1.501],[.157,.053,.023],null,true)
 }
 metal.finish()
 Object.assign(root.children.at(-1).material,{metalness:.64,roughness:.378})
 body.finish()
 labels(root)
 root.add(meter)
 const pennant=withStandard?standard():null
 if(pennant)root.add(pennant)
 function indicate(kw,badge,t){
  const output=Math.min(6,Math.max(0,kw||0))
  meter.visible=output>0
  meter.geometry.setDrawRange(0,(output?Math.max(1,Math.ceil(output*2-1e-9)):0)*36)
  lamp.material.color.setHex(output>0?0x62ffe0:0xffaa39)
  lamp.material.color.multiplyScalar(output>0?.87+.13*Math.sin(3*t):1)
  if(pennant)pennant.visible=!!badge
 }
 indicate(6,false,0)
 return {root,indicate}
}

// The inventory owns a completely independent, flat-ground copy.
export function makeStack(){
 return assembly(()=>-.814,false).root
}
export function stackRig({scene,height,renderer}){
 const {x,z}=stackSite
 let rig,previous=false
 return (o,t=0)=>{
  if(!o?.cell||moved(o,'cell')){
   if(rig?.root.visible){
    rig.root.visible=false
    if(renderer?.shadowMap)renderer.shadowMap.needsUpdate=true
   }
   return
  }
  if(!rig){
   const h=(u,v)=>height(x+u,z+v)
   const level=Math.max(h(0,0),...feet.map(([u,v])=>h(u,v)))+.703
   rig=assembly((u,v)=>h(u,v)-level,true)
   rig.root.position.set(x,level,z)
   rig.root.visible=false
   scene.add(rig.root)
  }
  const badge=!!o.cell.badge
  if((!rig.root.visible||badge!==previous)&&renderer?.shadowMap)renderer.shadowMap.needsUpdate=true
  previous=badge
  rig.root.visible=true
  rig.indicate(o.cell.kw,badge,t)
 }
}
