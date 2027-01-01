// Hardware at walking distance. The five lightest mobile models had
// cabinet-sized blank panels. Add functional fittings in the original
// factory coordinates, after making the outline used at map scale.
import * as T from 'three'
import {weld} from './frontier.js'
import {roomFor} from './flow.js'

const graphite=0x292f38,seal=0x161a1f,iron=0x49545e,zinc=0xa9b0af,ivory=0xe1dfd1,
 copper=0xad6738,orange=0xdf6022,amber=0xf4a52c,teal=0x217689,ruby=0xc63d22
const sides=[-1,1],pi=Math.PI
const clamp=x=>Math.max(0,Math.min(x,1))
const ramp=x=>(x=clamp(x),x*x*(3-2*x))
function bench(root){
 const w=weld(root)
 function drum(c,x,y,z,r,h,n=12){w.add(new T.CylinderGeometry(r,r,h,n),c,[x,y,z])}
 function hose(c,r,...points){
  const path=new T.CatmullRomCurve3(points.map(p=>new T.Vector3(...p)))
  w.add(new T.TubeGeometry(path,points.length*2,r,6),c,[0,0,0])
 }
 function isolator(x,y,z){
  w.strut(iron,[x,y,z-.24],[x,y,z+.013],.051)
  w.add(new T.TorusGeometry(.176,.023,5,16),ruby,[x,y,z])
  for(let i=0;i<3;i++)w.strut(ruby,[x,y,z],[x+.176*Math.cos(i*2*pi/3),y+.176*Math.sin(i*2*pi/3),z],.012,false,6)
  w.strut(zinc,[x,y,z+.013],[x,y,z+.042],.036,false,6)
 }
 return {...w,drum,hose,isolator}
}

export function storageHoist(root){
 // Standalone couplers were previously left retracted at ground zero.
 root.getObjectByName('Dock • arm').position.z=.5
 root.getObjectByName('Dock • coupling').position.set(0,3.12,.90)
 const stem=root.getObjectByName('Dock • stem')
 stem.position.set(0,4.6,.90);stem.scale.y=1.48
 return root
}
function hoist({box:B,strut:S,drum:D,hose}){
 // Twin lift packs, guide pulleys, ratchet and slack return.
 for(const s of sides){
  const x=s*.567
  B(graphite,[x,1.92,0],[.66,.21,1.36])
  for(const z of [-.527,.527])B(zinc,[x,2,z],[.64,.19,.096])
  S(iron,[x,2.214,-.55],[x,2.214,.55],.202)
  S(amber,[x,2.214,-.478],[x,2.214,.478],.215)
  for(const z of [-.408,0,.408])S(graphite,[x,2.214,z-.044],[x,2.214,z+.044],.233)
  S(zinc,[x,2.214,.542],[x,2.214,.644],.133)
  S(seal,[x,2.214,.636],[x,2.214,.671],.092,false,6)
  hose(seal,.034,[x,2.214,-.53],[x,2.255,-.747],[x*.4,2.542,-.677],[0,2.84,-.142])
  S(zinc,[x,2.149,.132],[s*.102,3.665,.134],.025)
  B(orange,[.184*s,4.525,.81],[.078,.317,.359])
  S(iron,[.184*s,4.554,.826],[.25*s,4.554,.826],.084)
  S(zinc,[.24*s,4.554,.826],[.26*s,4.554,.826],.049,false,6)
  B(iron,[1.104*s,.944,.69],[.053,.631,.063])
 }
 D(zinc,0,3.675,0,.22,.194)
 D(orange,0,2.795,0,.207,.175)
 S(graphite,[0,3.715,0],[0,4.464,.641],.066)
 D(iron,0,4.39,.898,.128,.15)
 D(copper,0,3.404,.898,.083,.253)
 for(let i=-3;i<=3;i++)B(iron,[.215*i,.921,1.012],[.021,.695,.048])
 for(const y of [.608,1.253])B(zinc,[0,y,1.011],[1.722,.061,.052])
}
function coldStore({box:B,strut:S,hose}){
 for(const s of sides){
  const x=1.716*s
  // Finned side heat exchangers and an exposed glycol return.
  B(graphite,[x,3.185,-.244],[.094,2.604,1.82])
  B(seal,[x*1.028,3.185,-.244],[.052,2.49,1.696])
  for(let i=0;i<16;i++)B(i%4?zinc:iron,[s*1.824,2.087+i*.148,-.244],[.146,.049,1.625],[0,0,.244*s])
  for(const z of [-1.032,.546])S(iron,[1.895*s,1.986,z],[1.895*s,4.386,z],.041)
  hose(teal,.055,[x,2.02,.453],[1.831*s,2.005,.879],[1.834*s,2.226,1.056],[1.834*s,4.067,1.056],[1.823*s,4.317,.88],[x,4.331,.47])
  for(const y of [2.321,2.442,3.173,4.008])B(y===2.442?amber:iron,[1.762*s,y,1.057],[.305,.073,.215])
  // Twin bolts run in slotted shuttle catches.
  for(const z of [-1.711,1.711]){
   for(const y of [2.523,3.884])B(iron,[s*.994,y,z],[.378,.113,.108])
   S(zinc,[s*.989,2.508,z],[s*.989,3.902,z],.035)
  }
 }
}
function reservoir({box:B,strut:S,drum:D,hose,isolator}){
 // A vent manifold, expansion bottle, pair of brass relief valves,
 // handwheel and vertical pipe carried on cleats off the water drum.
 D(iron,5.022,3.317,0,.158,.753)
 for(const y of [2.928,3.702]){
  D(zinc,5.022,y,0,.224,.073)
  D(copper,5.022,y-.063,0,.211,.073)
  for(let i=0;i<6;i++)D(graphite,5.022+.193*Math.sin(pi*i/3),y+.046,.193*Math.cos(pi*i/3),.025,.039,6)
 }
 isolator(5.022,3.32,.369)
 for(const y of [2.164,4.531]){
  B(graphite,[4.84,y,0],[.388,.143,.164])
  D(teal,5.022,y,0,.132,.161)
  B(iron,[2.461,y,.51],[.571,.153,.165])
  D(graphite,2.397,y,.536,.228,.134)
 }
 D(teal,2.397,3.345,.536,.186,2.406)
 for(const y of [2.742,3.94])D(zinc,2.397,y,.536,.196,.117)
 hose(zinc,.061,[2.397,4.481,.536],[2.397,4.932,.536],[2.788,5.084,.268],[3.29,4.909,.25])
 hose(iron,.062,[2.397,2.224,.536],[2.397,1.813,.536],[2.518,1.685,.062],[2.854,1.685,0])
 for(const x of [3.961,4.382]){
  D(copper,x,5.314,0,.123,.275)
  D(iron,x,5.467,0,.146,.051)
  S(zinc,[x-.092,5.314,0],[x-.156,5.314,0],.121)
 }
}
function cell({box:B,strut:S,hose}){
 const x=-3.6
 // Part guards, coolant nozzles and return ducts flank the slide.
 for(const s of sides){
  const u=x+s*1.693
  B(iron,[u,3.707,.106],[.138,1.866,2.009])
  B(seal,[x+s*1.761,3.707,.106],[.034,1.729,1.891])
  for(let i=0;i<11;i++)B(i<2?orange:zinc,[x+1.796*s,2.964+.149*i,.106],[.087,.054,1.786],[0,0,s*-.398])
  hose(teal,.039,[x+s*1.291,3.427,.426],[x+s*.84,3.432,.493],[x+s*.534,3.192,.527],[x+s*.453,2.994,.486])
  S(amber,[x+s*.435,2.952,.474],[x+s*.476,3.046,.498],.058)
  for(const z of [-.789,.848]){
   B(graphite,[x+.735*s,2.637,z],[.319,.206,.243])
   S(zinc,[x+.735*s,2.671,z],[x+.735*s,2.806,z],.071,false,6)
  }
  S(graphite,[x+s*1.444,2.598,1.558],[x+s*1.444,2.598,1.685],.072)
  S(s>0?ruby:amber,[x+s*1.444,2.598,1.675],[x+s*1.444,2.598,1.734],.11)
 }
 B(graphite,[x,4.829,-.472],[1.957,.449,.672])
 for(let j=0;j<12;j++)B(iron,[x-.844+j*.154,5.093,-.472],[.077,.092,.603])
 B(amber,[x+1.39,3.752,1.648],[.582,.07,.398],[.28,0,0])
}
function furnace({box:B,strut:S,drum:D,hose}){
 // Water-cooled bus bars, enclosed feed screw and a refractory tap.
 for(const s of sides){
  B(graphite,[s*1.588,2.028,-1.739],[.173,1.848,.351])
  for(let i=0;i<5;i++)B(copper,[s*1.591,1.438+i*.311,-1.734],[.213,.118,.425])
  hose(copper,.064,[s*.705,3.508,-1.221],[s*1.098,3.36,-1.193],[s*1.579,3.27,-1.452],[s*1.585,2.899,-1.738])
  hose(seal,.066,[s*1.588,1.33,-1.738],[s*1.592,.745,-1.738],[s*1.305,.488,-1.743],[s*1.085,.488,-1.682])
 }
 S(iron,[0,.832,.693],[0,3.478,-1.014],.282)
 for(let i=0;i<5;i++){
  const y=1.223+i*.397,z=.441-i*.256
  S(i%2?zinc:orange,[0,y,z],[0,y+.106,z-.068],.32)
 }
 B(graphite,[1.937,.184,-.587],[.756,.355,2.426])
 for(const z of [-1.379,.271])B(iron,[1.954,.492,z],[.531,.355,.233])
 S(graphite,[.68,.971,-1.749],[1.983,.971,-1.479],.256)
 S(orange,[1.68,.971,-1.542],[1.783,.971,-1.516],.301)
 D(iron,1.976,1.036,-1.488,.344,.476)
 B(iron,[1.969,.716,-.492],[.664,.294,2.031])
 B(seal,[1.969,.869,-.492],[.51,.066,1.995])
 for(const x of [1.672,2.267]){
  B(ivory,[x,.899,-.5],[.124,.33,2.01])
  for(let i=0;i<5;i++)B(graphite,[x,.733,-1.317+.405*i],[.143,.677,.066])
 }
}

const build={warehouse:coldStore,assembly:cell,tank:reservoir,rack:hoist,smelter:furnace}
export function outfit(base,root){
 const {kind}=base
 if(!build[kind])return
 if(!base.fittings){
  const g=new T.Group(),shop=bench(g)
  g.name='Fittings • '+kind
  build[kind](shop)
  shop.finish()
  base.fittings=g
 }
 root.children[0].add(base.fittings.clone())
 const get=name=>root.getObjectByName('South • '+name)
 if(kind==='smelter'){
  const melt=new T.Mesh(new T.BoxGeometry(.474,.024,1.739),new T.MeshBasicMaterial({toneMapped:false}))
  melt.name='Hot tap';melt.position.set(1.969,.915,-.438)
  root.children[0].add(melt)
  return (b,t)=>{
   melt.visible=b.rate>0&&!b.frozen
   melt.material.color.setRGB(1.3,.2+.12*Math.sin(t*5)+.09*Math.sin(t*11),.024)
  }
 }
 if(kind==='assembly'){
  const slide=get('tool slide'),spindle=get('spindle'),blank=get('blank'),coil=get('windings')
  return b=>{
   const winding=['drive','wire','ironWire'].includes(b.recipe)
   const u=clamp(b.progress||0)
   slide.position.x=-3.6+(winding?.12:.432)*Math.sin(u*6*pi)
   spindle.position.y=3.854-(winding?.161:.425)*ramp(u*6)*ramp((1-u)*6)
   blank.visible=!winding&&(u>0||b.rate>0)
   coil.visible=winding&&(u>0||b.rate>0)
  }
 }
 const feed=kind==='tank'?get('water level'):kind==='warehouse'?get('cold gauge'):root.getObjectByName('Kit cassettes')
 return (b,t,o)=>{
  const k=kind==='tank'?'water':Object.keys(b.storage||{}).find(k=>b.storage[k]>0)
  const n=b.storage?.[k]||0
  feed.visible=n>0
  if(feed.visible)feed.scale[kind==='tank'?'y':'x']=clamp(n/(n+(o.flow?roomFor(o,b.id,k):0)))
 }
}

// Short, accelerating hit. The ram dwells on the die and then bleeds
// pressure on the return stroke. Peak contact at .8 + n*1.6 seconds.
export function pressStroke(t){
 const u=t/1.6%1
 return u<.5?clamp((u-.29)/.21)**2:1-ramp((u-.555)/.377)
}
export function framePress(){
 const root=new T.Group(),ram=new T.Group()
 ram.name='frame press'
 root.add(ram)
 const {box:B,strut:S,drum:D,hose,finish}=bench(root)
 const moving=bench(ram)
 // Recessed bed, adjustable levelling pads, feed rollers and side guards.
 B(graphite,[0,.25,0],[3.98,.192,2.807])
 B(iron,[0,.6,0],[3.316,.621,2.624])
 B(ivory,[0,.806,0],[3.552,.257,2.808])
 B(seal,[0,.95,0],[3.782,.065,2.757])
 B(zinc,[0,1.011,0],[3.784,.08,2.727])
 B(graphite,[0,1.119,0],[1.98,.136,1.93])
 B(iron,[0,1.218,0],[1.528,.062,1.298])
 for(const s of sides){
  for(const q of sides){
   const x=s*1.432,z=q*1.082
   D(seal,x,.097,z,.232,.193)
   D(zinc,x,.15,z,.196,.212)
   D(iron,x,1.713,z,.157,1.551)
   D(zinc,x,1.754,z,.114,1.613)
   D(orange,x,1.236,z,.193,.367)
   D(graphite,x,1.432,z,.212,.082)
   D(orange,x,2.529,z,.176,.325)
   D(seal,x,2.935,z,.225,.062)
   D(zinc,x,3.018,z,.168,.131,6)
   D(graphite,x,3.092,z,.109,.036)
   for(let i=0;i<3;i++)D(zinc,x,1.504+i*.056,z,.169,.025)
   S(graphite,[s*.964,1.109,.845*q],[s*1.979,1.109,.845*q],.065)
   B(amber,[s*1.426,.819,1.412*q],[.546,.124,.04])
  }
  for(let i=0;i<4;i++){
   const x=(1.12+.236*i)*s
   S(zinc,[x,1.118,-.79],[x,1.118,.79],.107)
   S(iron,[x,1.118,.782],[x,1.118,.903],.053,false,6)
  }
  B(graphite,[0,.798,s*1.411],[2.08,.166,.039])
  for(let i=-5;i<=5;i++)B(amber,[i*.181,.798,1.439*s],[.088,.183,.025],[0,0,-.51])
  for(let i=0;i<7;i++)B(iron,[s*1.674,.451,-.849+i*.284],[.053,.18,.19])
 }
 // A crowned crossbeam carries two cylinders. Pistons travel inside
 // the barrels while the shoe bears on both dies together.
 B(ivory,[0,2.781,0],[3.443,.316,2.616])
 B(graphite,[0,2.624,0],[3.493,.112,2.658])
 B(orange,[0,2.946,0],[2.195,.105,2.647])
 for(const s of sides){
  const x=.524*s
  D(graphite,x,2.856,0,.404,.767,20)
  D(iron,x,3.221,0,.431,.131,20)
  D(orange,x,3.219,0,.435,.069,20)
  D(zinc,x,3.311,0,.321,.056,20)
  D(seal,x,2.459,0,.348,.121,20)
  D(copper,x,2.39,0,.285,.085,20)
  for(let i=0;i<8;i++)D(zinc,x+.369*Math.sin(i*pi/4),3.308,.369*Math.cos(i*pi/4),.032,.068,6)
  hose(seal,.058,[x,3.193,-.338],[x,3.113,-.978],[x,2.901,-1.436],[x,2.465,-1.467],[x,2.317,-1.158])
  moving.drum(zinc,x,2.655,0,.203,.99,16)
  moving.drum(iron,x,2.222,0,.287,.151)
  moving.drum(copper,x,2.279,0,.29,.046)
  for(const z of [-.751,.751]){
   D(orange,.875*s,1.209,z,.046,.175)
   moving.drum(zinc,.951*s,2.179,z,.064,.096,6)
  }
 }
 moving.box(iron,[0,2.069,0],[2.058,.211,1.903])
 moving.box(orange,[0,2.067,0],[2.071,.131,1.936])
 moving.box(zinc,[0,1.961,0],[1.732,.086,1.637])
 moving.box(graphite,[0,1.918,0],[1.497,.098,1.284])
 for(let i=-4;i<=4;i++)moving.box(seal,[i*.192,2.067,.974],[.091,.13,.025],[0,0,-.46])
 moving.finish()

 // Manifold and flexible supply out back. The console faces the operator.
 B(graphite,[0,1.812,-1.199],[1.852,1.464,.515])
 for(let i=0;i<11;i++)B(iron,[-.778+i*.156,1.812,-1.476],[.062,1.226,.134])
 for(const s of sides)S(teal,[s*.74,1.289,-1.509],[s*.74,2.448,-1.509],.085)
 B(iron,[-1.379,1.128,1.423],[.156,1.581,.164])
 B(ivory,[-1.379,1.717,1.515],[.716,.624,.254],[-.22,0,0])
 B(graphite,[-1.379,1.754,1.633],[.631,.395,.065],[-.22,0,0])
 for(let i=0;i<4;i++)B(i===2?amber:0x7cded4,[-1.474+i*.028,1.85-i*.061,1.658+i*.014],[.304+i*.057,.025,.021],[-.22,0,0],true)
 S(seal,[-1.196,1.514,1.62],[-1.196,1.514,1.722],.102)
 S(ruby,[-1.196,1.514,1.72],[-1.196,1.514,1.759],.079)
 finish()
 return root
}
