import {makeFreighter} from './supply-rig.js'
import {makeMotorRig} from './motor-rigs.js'
import {types as fleetTypes,loadText} from './motor-line.js'
import {makeGrader} from './civil-rig.js'
import {makeDepot} from './depot-rig.js'
import {makeWorks} from './works-rig.js'
import {makeSubstation,makeSolarFarm,makeFission} from './authority-rig.js'
import {makeStack} from './stack.js'
import {clvModel} from './clv.js'
// Surface equipment register. Build isolated exhibits on demand, including
// equipment that has not yet been placed on the player's shift.
import * as T from 'three'
import {icon} from './icons.js'
import {makeInfrastructure} from './infrastructure.js'
import {makeArrival} from './arrival.js'
import {frontier} from './frontier.js'
import {ridge} from './ridge.js'
import {freightRig} from './freight.js'
import {cutRig} from './cut-rig.js'
import {fresh} from './quarry.js'
import {online} from './circuits.js'
import {makeDroid,makeDock} from './droids.js'
import {makeAnnex,makeRefinery,makeHopper,makePad} from './outpost.js'

const V=T.Vector3,flat=()=>0
function facility(kind){
 const site=new T.Group(),kit=makeInfrastructure(site,flat)
 const b={kind,x:0,z:0,yaw:0}
 // Omit inter-building runs but retain all shoes, levelling jacks and cables on the skid.
 kit.update(['prospect','bench'].includes(kind)?[]:[b],kind==='prospect'?[b]:[],0,0,
   kind==='bench'?{crew:2,print:.71,crates:2}:null)
 const part=site.children[0].children[0]
 // Leave the field's surrounding halo of loose stones in the landscape.
 if(kind==='prospect'){
  const stones=part.children.find(n=>n.isGroup&&new T.Box3().setFromObject(n).getSize(new V()).x>6)
  if(stones)part.remove(stones)
 }
 return part
}
function lander(world){
 const site=new T.Group()
 makeArrival(site,flat,world.crew).update(16)
 return site.getObjectByName('ARGO 02 • crew ferry')
}
function crawler(){
 const site=new T.Group()
 freightRig(site,flat)({route:0,sites:[{x:-100,z:51}],leg:'back',freight:.45,pending:2.7,t:0},0)
 return site.children[0]
}
function quarry(index){
 const rig=cutRig(new T.Group(),flat)
 rig.update({...fresh(),job:index===0?'dig':'tip',u:index===0?.51:.26,bin:36,bed:160})
 return rig.root.children[index]
}
function ridgeModel(index){
 const site=new T.Group()
 frontier(site,flat)
 const root=site.children[0],mid=(ridge[0].x+ridge[1].x)/2
 // Frontier batches both sites into two materials. Keep the triangles on
 // the selected side of the ridge and preserve the dish's separate bearing.
 for(const node of [...root.children]){
  if(!node.isMesh){
   if(index===1)root.remove(node)
   continue
  }
  const g=node.geometry,p=g.attributes.position,ids=g.index.array,selected=[]
  for(let i=0;i<ids.length;i+=3)
   if(Number(p.getX(ids[i])>mid)===index)selected.push(ids[i],ids[i+1],ids[i+2])
  if(!selected.length){root.remove(node);continue}
  // Compact the attributes too, so unreferenced vertices cannot skew the fit.
  g.setIndex(selected)
  node.geometry=g.toNonIndexed()
 }
 return root
}
const surface='Surface fleet',jobs='Automation',hab='Crew & shelter',plant='Life support',power='Power',explore='Expeditions',industry='Industry',flight='Flight'
export function register(world,o){
 const base=i=>()=>world.objects[i].root.clone()
 const built=kind=>{
  if(!o)return 'Expansion kit'
  const units=o.buildings.filter(b=>b.kind===kind)
  return units.length?units.filter(online).length+' / '+units.length+' connected':'Available to build'
 }
 // Solar wings reuse the active world's photovoltaic coating and texture.
 const shared=new WeakSet()
 world.objects[5].root.traverse(node=>{if(node.material)shared.add(node.material)})
 const entries=[]
 function row(id,group,name,model,rating,role,related,status,angle=.55,borrowed=false){
  entries.push({id,group,name,model,rating,role,related,status,angle,borrowed,shared})
 }
 // Use a fresh rig in its live work pose. Never rotate, hide or dispose a
 // working vehicle or create a motor line merely by inspecting the equipment.
 function vehicle(id,rating,role,related,angle){
  const unit=o?.motors?.units[id]
  const [code,name]=fleetTypes[id]
  const mode=unit?.hold||({auto:'Auto',manual:'Manual',hold:'Hold',park:'Returning',idle:'Parked'})[unit?.mode]||'Ready'
  const status=unit?mode+' · '+Math.round(100*unit.charge/unit.size)+'% · '+loadText(unit):o?.crew?'Ready to dispatch':'Available after landing'
  row(id,surface,code+' '+name.toLowerCase(),()=>{
   const rig=makeMotorRig(id)
   if(unit)rig.update({...unit,x:0,z:0,yaw:0})
   return rig.root
  },rating,role,related,status,angle)
 }
 vehicle('tanker','400 L · 7.5 kWh',
  'Bring sealed water from North Depot to Hab 01. Heat the thermal store in sunlight to offset habitat power demand in shadow. Drinking water stays separate.',
  'battery',.65)
 vehicle('hauler','2 m³ · 9 kWh',
  'Load loose regolith at North Depot. Steer at the center joint and tip the bed at Hab 01 to replenish the Earthworks soil bank. A full load weighs 3.2 tonnes.',
  'digger',.59)
 vehicle('digger','400 L · 5 kWh',
  'Cut the north borrow pit and tip each bucket into the soil hopper. Five full buckets supply one hauler. Keep an eye on the cutting edge from the cab.',
  'hauler',2.38)
 vehicle('utility','1 pallet · 5 kWh',
  'Collect a sealed ice pallet at home and exchange it for four construction kits at North Depot. Return to the apron to unload the sealed kit bundle.',
  'north',.73)
 row('grader',jobs,'GR-01 grader',()=>makeGrader().root,'6 kWh traction pack',
  'Choose an alignment or mark a borrow pit in Earthworks. This six-wheel robot cuts high ground, places excavated soil and compacts the return lane.',
  'cruiser',o?.civil?.pose?(o.civil.jobs.length?'Work order active':'Standing by'):'Ready to deploy',-.82)
 row('worker',jobs,'ORBIT worker',()=>makeDroid().root,'2.2 kWh pack',
  'Delegate EVA jobs, line patrol, unloading Argo or hauling ingots. Stagger the pair so one can work while the other recharges.',
  'dock',o?.bots?.length?o.bots.map(b=>Math.round(b.wh/22)+'%').join(' / ')+' charge':'ORBIT 01 / 02',.43)
 row('dock',jobs,'Charging dock',()=>makeDock().root,'2 × 1.6 kW',
  'Each berth powers one worker from the colony grid. Leave room in the power budget for both packs when the team comes home.',
  'battery','Two berths',-.52)
 row('crawler',jobs,'Cargo crawler',crawler,'2.7 kg payload',
  'Assign a drilled field after your first manual haul, or immediately in free play. Send the two shuttles in opposite directions to avoid lane delays.',
  'well',o?.route>=0||o?.second?.route>=0?o.trips+' deliveries':'Route unassigned',.79)
 row('suit',hab,'Surface suit',()=>world.crew.suit.clone(),'Lunar EVA',
  'Leave your rover to inspect a fitting or carry a power pack. A push off the surface lasts several seconds in lunar gravity. Line up your landing before you jump.',
  'cruiser','Crew equipment',-1.13,true)
 row('hab',hab,'Habitat 01',base(2),'Crew shelter',
  'The airlock stays dark until the oxygen reserve fills. Once the ferry lands, keep both air and water flowing through every shadow crossing.',
  'water',o?.crew?o.crew+' at outpost':'Landing site',.78,true)
 row('annex',hab,'Annex 02',()=>makeAnnex(),'2 beds · +2 kW',
  'Expand the pressure hull with three construction kits. Budget for the extra life-support load before adding crew.',
  'bench',o?.annex?'Installed':'Habitat expansion',.58)
 row('miner',plant,'Ice harvester',base(0),'45 g per load',
  'The bucket wheel recovers water ice from the crater floor. If the feed bin fills, check the conveyor and the oxygen plant before increasing power.',
  'belt','Crater floor',-.58,true)
 row('belt',plant,'Feed conveyor',base(3),'Ice transfer',
  'Carries measured loads from the harvester to the plant. A full line is a buffer that lets production continue while the wheel slows.',
  'oxygen','Harvester → Plant',.6,true)
 row('oxygen',plant,'Oxygen plant',base(1),'40 g O₂ per load',
  'Split each load of recovered water into oxygen and hydrogen. The oxygen travels by pipe to the habitat. The remaining 5 g is hydrogen.',
  'pipe','Electrolysis',.55,true)
 row('pipe',plant,'Oxygen trunk',base(4),'O₂ transfer',
  'Connect the oxygen plant to Hab 01. The insulated trunk turns gas in the plant tank into a useful reserve at the airlock.',
  'hab','Plant → Hab 01',-.53,true)
 row('water',plant,'Water station',()=>facility('water'),'3 kW running',
  'Reclaim drinking water from ice. Route a DC cable to the station and a separate return hose to the habitat. A disconnected hose stops the pump.',
  'hab',built('water'))
 row('array',power,'Solar array',base(5),'First Light',
  'The original tracking wings supply the landing site. Deploy a second set for more daylight generation or take a stored cell for immediate reserve.',
  'solar','Landing site',.38,true)
 row('solar',power,'Solar wings',()=>facility('solar'),'+9 kW in sun',
  'Extend the grid with a two-kit array. A site to the west holds the light longer and extends the window for topping up storage.',
  'battery',built('solar'),-.4)
 row('battery',power,'Storage skid',()=>facility('battery'),'+6 kWh capacity',
  'Store surplus power for shadow crossings. The skid arrives empty. Connect it early enough to charge before the light goes.',
  'dock',built('battery'))
 row('cell',power,'FC-01 fuel cell',makeStack,'6 kW net',
  'The stack combines shared hydrogen and oxygen to back up Hab 01. Its condensate tops up drinking water before returning to the ice store. Set tank priority in Night watch.',
  'refinery',o?.cell?o.cell.kw.toFixed(1)+' kW · '+o.cell.kWh.toFixed(1)+' kWh delivered':'East yard · Night watch',-.47)
 if(world.battery)row('pack',power,'Portable cell',()=>world.battery.clone(),'+3 kWh',
  'Carry the orange battery from the Cruiser to the plant rack on foot. Dock it there to extend the First Light reserve.',
  'oxygen','EVA equipment',.57,true)
 row('cruiser',explore,'Lunar Cruiser',()=>world.crew.car.clone(),'2.7 kg cargo',
  'Scout field beacons and bring the first load back to camp. Use the cabin view for the final approach and stop alongside the bore to load.',
  'beacon',o?.cargo?o.cargo.toFixed(2)+' kg aboard':'Six-wheel drive',.93,true)
 if(world.clv)row('clv',explore,'CLV-1',()=>clvModel(world.clv),'10 km/h',
  'An open two-seat scout with four steered wire wheels and independent suspension. Choose it in the Motor pool at Hab 01 for a driver’s-eye survey. The instrument panel shows your speed and heading.',
  'cruiser',world.clv.visible?'Deployed':'Polar rover',.96,true)
 row('relay',explore,'Survey relay',()=>facility('relay'),'0.5 kW',
  'Bring field telemetry and remote drilling online. If the crawler stops between the bore and the apron, check relay power first.',
  'beacon',built('relay'))
 row('beacon',explore,'Survey beacon',()=>facility('prospect'),'Field marker',
  'Approach a flashing beacon in either rover to survey the deposit. Compare recovery rates and travel distances before choosing a site.',
  'well',o?o.sites.filter(s=>s.scanned).length+' / 3 surveyed':'Three fields')
 row('well',explore,'Ice bore',()=>facility('well'),'6 kg buffer',
  'Drill within 16 m of a surveyed beacon. The solar-powered bore stores ice on site until a rover or cargo crawler collects it.',
  'crawler',built('well'))
 row('faraday',explore,'Faraday Array',()=>ridgeModel(0),'Archive receiver',
  'Align the dish with the base relay. Bring home a surface log for spare kits or spend more pack energy on the deep archive to improve bore yields.',
  'gate','Ridge station',.54)
 row('gate',explore,'Sun Gate',()=>ridgeModel(1),'320 Wh pack',
  'Stop at this ridge station to swap the expedition pack before accessing Faraday. The rover drive has an independent power supply.',
  'faraday','Ridge station',-.39)
 row('bench',industry,'Workshop',()=>facility('bench'),'7 kW printing',
  'Print construction kits, machine ingots into structural frames or pack field ice into sealed 1.2 kg pallets for the next flight.',
  'annex',o?o.parts+' kits in stock':'Fabrication')
 row('excavator',industry,'Bank excavator',()=>quarry(0),'80 kg bucket',
  'Two cuts fill the hauler. Watch the boom lift clear of the bank, swing across the loading lane and release the soil into the bed.',
  'truck',o?.quarry?o.quarry.bank+' kg in bank':'West cut',-.44)
 row('truck',industry,'Tipper',()=>quarry(2),'160 kg bed',
  'Shuttle regolith from the bank to the mill. Complete a round trip by hand to teach the quarry its repeat cycle.',
  'mill',o?.quarry?o.quarry.loads+' loads':'West cut',-2.36)
 row('mill',industry,'Regolith mill',()=>quarry(3),'160 kg batch',
  'Choose footings, insulation or alloy. Smelting yields two 20 kg ingots and 120 kg of tailings. Send a worker to collect the metal.',
  'worker',o?.quarry?(o.ingots||0)+' ingots waiting':'West cut')
 row('tern',flight,'Tern LF-01',makeFreighter,'80 kg nominal · 104 kg extended',
  'Tern carries Earth supplies to the North landing rack. Plan ahead for packing and transit, then collect with a rover, service truck or Kite. Local ice frees the third bay.',
  'north',o?.supply?.flight?'Flight active':(o?.supply?.flown||0)+' flights',-.65)
 row('north',flight,'North Depot',makeDepot,'Receiving berth',
  'Swap a sealed ice pallet for supplies. Reserve the same finite rack by rover or Kite. After you request Earth cargo, use Give to North to replenish exchange stock.',
  'hopper',o?.depot?o.depot.hauls+' road deliveries':'North ridge',-.34)
 row('works',industry,'South works',makeWorks,'32.4 kg total storage',
  'The warehouse doubles cold storage. Add a water main, a powered conveyor and a machining cell. Turn alloy into servo kits for the conveyor or the next ORBIT worker.',
  'mill',o?.line?.store?o.line.drives+' spare servos':'South yard',-.2)
 row('east',power,'East substation',makeSubstation,'8 kWh',
  'Protect the ridge reserve and choose which load gets power first. The dedicated fuel feeder supplies electrolysis independently of the base grid.',
  'farm',o?.authority?.hub?o.authority.bank.toFixed(1)+' kWh stored':'East Ridge')
 row('farm',power,'Ridge solar farm',makeSolarFarm,'16 kW peak',
  'Collect sunlight from the high ridge. The array keeps one fifth of its output in deep shadow. Check your substation before connecting a second source.',
  'east',o?.authority?.solar?o.authority.solarKW.toFixed(1)+' kW':'East Ridge')
 row('fission',power,'Surface fission',makeFission,'12 kW',
  'A sealed surface power module supplies the ridge through darkness. Allow forty seconds for output to ramp. A charged battery can cover the startup interval.',
  'east',o?.authority?.fission?o.authority.fissionKW.toFixed(1)+' kW':'East Ridge')
 row('argo',flight,'Argo 02',()=>lander(world),'2 seats',
  'Ferry the first two occupants to the south apron. Four landing legs spread the load on uneven regolith. A lift brings the crew down to the surface.',
  'hab',o?.crew?'On surface':'Crew ferry',.51)
 row('refinery',flight,'Propellant skid',()=>makeRefinery(),'12 kW',
  'Split 9 kg of recovered field ice into 1 kg of hydrogen and 8 kg of oxygen. The two stored products fuel one local cargo hop.',
  'pad',o?.refinery?(o.fuel||0).toFixed(1)+' kg stored':'Electrolysis')
 row('pad',flight,'Cargo pad',()=>makePad(),'Surface port',
  'Install the pad with two kits and one structural frame. Before calling Kite, check the relay and set aside one 1.2 kg ice pallet for export.',
  'hopper',o?.pad?'Installed':'Freight terminal',.44)
 row('hopper',flight,'Kite hopper',()=>makeHopper(),'9 kg propellant',
  'Trade a sealed pallet of ice for kits, reserve packs or ingots. Power the relay to dispatch a 164 m surface hop. The flight computer handles the return.',
  'refinery',o?.flight?'In flight':o?.pad?'On pad':'Local freight',-.52)
 return entries
}

// Keep measurements in metres. Centre the part at the origin with an
// enclosing radius of one for a constant shadow texel density at any scale.
export function exhibit(entry){
 const part=entry.model()
 part.removeFromParent()
 part.position.set(0,0,0)
 part.rotation.set(0,0,0)
 part.scale.setScalar(1)
 part.visible=true
 const hidden=[]
 part.traverse(mesh=>{
  if(!mesh.visible||mesh.isSprite||mesh.isLight||
     mesh.geometry?.type==='PlaneGeometry'&&mesh.material?.transparent&&mesh.material.polygonOffset)hidden.push(mesh)
 })
 hidden.forEach(node=>node.removeFromParent())
 const bounds=new T.Box3().setFromObject(part,true)
 const size=bounds.getSize(new V()),radius=.5*size.length()
 if(!(radius>0&&isFinite(radius)))throw new Error('No geometry for '+entry.name)
 part.position.copy(bounds.getCenter(new V())).negate()
 const root=new T.Group()
 root.add(part)
 root.scale.setScalar(1/radius)
 return {root,size,floor:-size.y/(2*radius),release(){
  root.removeFromParent()
  const owned=new Set()
  root.traverse(mesh=>{
   if(mesh.isInstancedMesh)mesh.dispose()
   // Never dispose the running world's buffers, maps or uniforms.
   if(!mesh.isMesh||entry.borrowed)return
   owned.add(mesh.geometry)
   for(const mat of [mesh.material].flat()){
    if(entry.shared.has(mat))continue
    owned.add(mat)
    for(const value of Object.values(mat))if(value?.isTexture)owned.add(value)
   }
  })
  owned.forEach(item=>item.dispose())
 }}
}

// The game renderer and its shadows, viewport and post-processing stay untouched.
// Bake softbox reflections into a small probe, including the cool overhead strip.
function studio(soft){
 const renderer=new T.WebGLRenderer({alpha:true,antialias:true})
 const canvas=renderer.domElement,scene=new T.Scene(),camera=new T.PerspectiveCamera(34,1,.02,35)
 renderer.toneMapping=T.ACESFilmicToneMapping
 renderer.toneMappingExposure=1.04
 renderer.shadowMap.enabled=true
 renderer.shadowMap.type=T.PCFSoftShadowMap
 renderer.shadowMap.autoUpdate=false
 const data=new Float32Array(256*128*4)
 for(let x=0;x<256;x++)for(let y=0;y<128;y++){
  const panel=y>67&&y<99&&(x%65<13||x%65===17)
  const b=panel?3.25:y>107?.85:y>59&&y<62?.52:y<52?.18:.033
  data.set([.91*b,.97*b,1.08*b,1],(y*256+x)*4)
 }
 const texture=new T.DataTexture(data,256,128,T.RGBAFormat,T.FloatType)
 texture.mapping=T.EquirectangularReflectionMapping
 texture.needsUpdate=true
 scene.environment=texture
 scene.environmentIntensity=.54
 function light(hex,strength,x,y,z){
  const beam=new T.DirectionalLight(hex,strength)
  beam.position.set(x,y,z)
  scene.add(beam)
  return beam
 }
 const key=light(0xffefd9,3.52,-2.2,4,3.2)
 key.castShadow=true
 key.shadow.mapSize.setScalar(soft?512:1024)
 key.shadow.normalBias=.002
 key.shadow.bias=-.00025
 Object.assign(key.shadow.camera,{left:-1.3,right:1.3,top:1.3,bottom:-1.3,near:1,far:10})
 key.shadow.camera.updateProjectionMatrix()
 light(0xafd6ff,2.61,2,1,-3)
 light(0xe1ebff,.83,4,.2,2)
 scene.add(new T.HemisphereLight(0xcbdfff,0xffeddd,.42))
 const pedestal=new T.Group()
 const shadow=new T.Mesh(new T.PlaneGeometry(6,6),new T.ShadowMaterial({opacity:.49,depthWrite:false}))
 shadow.rotation.x=-Math.PI/2
 shadow.receiveShadow=true
 pedestal.add(shadow)
 const marks=[]
 function arc(rad,a,y=0){return new V(rad*Math.cos(a),y,rad*Math.sin(a))}
 for(let i=0;i<180;i++){
  const a=i*Math.PI/90,b=(i+1)*Math.PI/90
  marks.push(arc(1.055,a),arc(1.055,b),arc(.962,a),arc(.962,b),arc(1.05,a),arc(i%15?1.03:.976,a))
 }
 const dial=new T.LineSegments(new T.BufferGeometry().setFromPoints(marks),
  new T.LineBasicMaterial({color:0x9fc9e0,transparent:true,opacity:.26,depthWrite:false}))
 pedestal.add(dial)
 scene.add(pedestal)
 let active,w=0,h=0
 function show(entry){
  active?.release()
  active=exhibit(entry)
  pedestal.position.y=active.floor-.002
  scene.add(active.root)
  renderer.shadowMap.needsUpdate=true
  return active.size
 }
 function draw(az,el,zoom,pan,dirty){
  const width=canvas.clientWidth,height=canvas.clientHeight
  if(!width||!height)return
  if(width!==w||height!==h){
   w=width;h=height
   renderer.setPixelRatio(soft?1:Math.min(devicePixelRatio,2,Math.sqrt(1800000/(w*h))))
   renderer.setSize(w,h,false)
   camera.aspect=w/h
   camera.updateProjectionMatrix()
  }else if(!dirty)return
  // Preserve a little room above and below for the overlay controls.
  const distance=1.09/Math.sin(Math.atan(Math.tan(camera.fov*Math.PI/360)*Math.min(camera.aspect,.84)))
  camera.position.setFromSphericalCoords(distance,Math.PI*.5-el,az)
  camera.lookAt(0,0,0)
  camera.zoom=zoom
  camera.setViewOffset(w,h,-pan.x*w,-pan.y*h,w,h)
  pedestal.visible=el>.015
  renderer.render(scene,camera)
 }
 return {canvas,show,draw,clear(){
  active?.release();active=null
  renderer.renderLists.dispose()
 },dispose(){
  this.clear()
  for(const item of [shadow,dial]){item.geometry.dispose();item.material.dispose()}
  texture.dispose();key.shadow.dispose();renderer.dispose()
  canvas.remove()
 }}
}

// Several gallery names predate their world counterparts. In particular,
// 'east' on the surface is a starter array, not the East Ridge substation.
// A related link may point to a model the player has not earned yet.
const worldId={
 oxygen:'plant',pack:'spare',east:'powerhub',farm:'powersolar',fission:'powerfission',
 cell:'stack',hopper:'kite',north:'depot',refinery:'yard',pad:'port',
 worker:'ORBIT-01',dock:'dock0',cruiser:'rover',tanker:'WT-01',utility:'UT-01',
 truck:'tipper',excavator:'cut'
}
export function gallery(world,o,show=()=>true){
 const rows=register(world,o).filter(e=>show(worldId[e.id]||e.id))
 const ids=new Set(rows.map(e=>e.id))
 for(const e of rows){
  if(!ids.has(e.related))e.related=null
  // Keep the equipment description useful without sending a new player
  // into another chapter's controls.
  if(e.id==='array'&&!ids.has('solar'))e.role='Unfold the second wing at the west mast. It supplies 9 kW in full sunlight. Carry the spare cell to the oxygen plant for backup power.'
  if(e.id==='suit'&&!ids.has('cruiser'))e.role='Walk up to equipment and press E to work on it. A push off the surface carries you for several seconds. Line up your landing before you jump.'
  if(e.id==='bench'&&!ids.has('mill'))e.role='Print construction kits from local material. The printer needs 7 kW. Life support gets first call on the battery.'
  if(e.id==='worker'&&!ids.has('mill'))e.role='Send a worker to unload kits from Argo. Workers return to a charging berth when their battery runs low.'
  if(e.id==='relay'&&!ids.has('beacon'))e.role='Power the survey radio to bring the ice fields into range. A half-kilowatt reserve will keep it on the air.'
  if(e.id==='clv'&&!ids.has('grader'))e.role='A two-seat scout with four steered wire wheels and independent suspension. Its open cockpit gives a clear view of the ground at low speed.'
  if(e.id==='north'&&!ids.has('tern'))e.role='Kite swaps a sealed ice pallet at this receiving berth for supplies. Each rack holds up to three bundles.'
  if(e.id==='tanker'&&!ids.has('grader'))e.role='Collect 80 litres per trip at a field tank. The thermal rack takes 40 litres per cassette to protect the habitat during shadow.'
  if(e.id==='utility'&&!ids.has('grader'))e.role='Carry four construction kits out to a surveyed ice field. The same truck takes replacement filter kits to the service rack.'
 }
 return rows
}

const two=n=>String(n).padStart(2,'0')
const button=(cmd,label,symbol)=>'<button type="button" data-command="'+cmd+'" aria-label="'+label+'" title="'+label+'">'+
 (symbol==='x'?'×':icon(symbol))+'</button>'
export function inventory(world,modal,panel,close,motorPool,openFleet){
 let view,shell,selected='worker',entries,visible,current,dirty,az,el,zoom,spin,last=0
 const find=q=>shell.querySelector(q)
 const fingers=new Map(),pan=new T.Vector2()
 const categories=[surface,jobs,hab,plant,power,explore,industry,flight]
 const code=id=>two(entries.findIndex(e=>e.id===id)+1)
 function updateSpin(value){
  spin=value
  const control=find('[data-command="spin"]')
  control.title=spin?'Pause rotation':'Resume rotation'
  control.setAttribute('aria-label',control.title)
  control.innerHTML=icon(spin?'pause':'play')
 }
 function reset(){
  az=current.angle
  el=['worker','suit'].includes(current.id) ? .12 : current.id==='pad' ? .56 : .26
  zoom=1;pan.set(0,0);dirty=true
 }
 function choose(id){
  const e=entries.find(x=>x.id===id)
  if(!e)return
  current=e;selected=id
  if(!visible.includes(e)){
   find('.inv-filter').value=''
   filter()
  }
  const active=find('[data-id="'+id+'"]')
  for(const btn of find('.inv-list').children)btn.setAttribute('aria-pressed',String(btn===active))
  find('.inv-choice').value=e.id
  const list=find('.inv-list')
  if(active.offsetTop<list.scrollTop||active.offsetTop+active.offsetHeight>list.scrollTop+list.clientHeight)
   list.scrollTop=active.offsetTop-list.clientHeight/2+active.offsetHeight/2
  const related=entries.find(r=>r.id===e.related)
  const dims=view.show(e)
  find('.inv-code').textContent=code(id)+' / '+e.group
  find('.inv-status').textContent=e.status
  find('.inv-title').textContent=e.name
  const fleet=e.group===surface
  find('.inv-pool').hidden=!shell.dataset.motor||(fleet?!openFleet:!motorPool||!['cruiser','clv'].includes(id))
  find('.inv-pool').textContent=fleet?'Fleet':'Motor pool'
  find('.inv-role').textContent=e.role
  find('.inv-rating').textContent=e.rating
  find('.inv-size').textContent=dims.toArray().map(n=>n.toFixed(1)).join(' × ')+' m'
  const link=find('.inv-link')
  link.hidden=!related
  link.innerHTML=related?related.name+icon('arrow'):''
  link.title=related?'Inspect '+related.name:''
  reset()
 }
 function filter(){
  const group=find('.inv-filter').value
  visible=entries.filter(e=>!group||e.group===group)
  find('.inv-list').innerHTML=visible.map(e=>'<button type="button" data-id="'+e.id+'"><span>'+code(e.id)+'</span>'+e.name+'</button>').join('')
  find('.inv-choice').innerHTML=visible.map(e=>'<option value="'+e.id+'">'+code(e.id)+' · '+e.name+'</option>').join('')
  find('.inv-list').scrollTop=0
 }
 function rotate(dx,dy){
  az-=dx*.009
  el=T.MathUtils.clamp(el+dy*.009,-1.48,1.48)
  dirty=true
  if(spin)updateSpin(false)
 }
 function move(dx=0,dy=0){
  const max=Math.min(1.42,Math.max(0,zoom-1)*.44)
  pan.x=T.MathUtils.clamp(pan.x+dx/view.canvas.clientWidth,-max,max)
  pan.y=T.MathUtils.clamp(pan.y+dy/view.canvas.clientHeight,-max,max)
  dirty=true
 }
 function magnify(factor,clientX,clientY){
  const next=T.MathUtils.clamp(zoom*factor,.68,4.8)
  if(clientX!==undefined){
   const box=view.canvas.getBoundingClientRect()
   pan.x+=((clientX-box.left)/box.width-.5-pan.x)*(1-next/zoom)
   pan.y+=((clientY-box.top)/box.height-.5-pan.y)*(1-next/zoom)
  }
  zoom=next
  move()
 }
 function action(cmd){
  if(cmd==='exit')return close()
  if(cmd==='pool'&&shell.dataset.motor){
   clear()
   if(current.group===surface)openFleet?.(current.id)
   else motorPool?.()
   return
  }
  if(cmd==='reset')reset()
  if(cmd==='spin')updateSpin(!spin)
  if(cmd==='more'||cmd==='less')magnify(cmd==='more'?1.24:1/1.24)
  if(cmd==='related')choose(current.related)
  if(cmd==='next'||cmd==='prev')choose(visible[(visible.indexOf(current)+(cmd==='next'?1:-1)+visible.length)%visible.length].id)
 }
 function controls(){
  shell.onclick=event=>{
   event.stopPropagation()
   const b=event.target.closest('button')
   if(b?.dataset.command)action(b.dataset.command)
   if(b?.dataset.id)choose(b.dataset.id)
  }
  shell.onkeydown=e=>{
   if(e.target.tagName==='SELECT'||e.ctrlKey||e.metaKey||e.altKey)return
   const cmd={ArrowLeft:'prev',ArrowRight:'next',Home:'reset','+':'more','=':'more','-':'less'}[e.key]
   if(cmd){e.preventDefault();action(cmd)}
  }
  find('.inv-choice').onchange=e=>choose(e.target.value)
  find('.inv-filter').onchange=()=>{
   filter();choose(visible.includes(current)?selected:visible[0].id)
  }
  const c=view.canvas
  c.setAttribute('aria-label','3D inspection. Drag to rotate. Pinch or scroll to zoom.')
  c.onwheel=e=>{
   e.preventDefault();e.stopPropagation()
   magnify(Math.exp(-Math.sign(e.deltaY)*Math.min(.23,Math.abs(e.deltaY)*.002)),e.clientX,e.clientY)
  }
  c.onpointerdown=e=>{
   c.setPointerCapture(e.pointerId)
   fingers.set(e.pointerId,new T.Vector2(e.clientX,e.clientY))
  }
  c.onpointermove=e=>{
   const p=fingers.get(e.pointerId)
   if(!p)return
   const other=[...fingers.values()].find(v=>v!==p)
   if(other){
    const before=p.distanceTo(other)
    move((e.clientX-p.x)/2,(e.clientY-p.y)/2)
    p.set(e.clientX,e.clientY)
    if(before>2)magnify(p.distanceTo(other)/before)
   }else{
    if(zoom>1&&e.shiftKey)move(e.clientX-p.x,e.clientY-p.y)
    else rotate(e.clientX-p.x,e.clientY-p.y)
    p.set(e.clientX,e.clientY)
   }
  }
  c.onlostpointercapture=c.onpointercancel=c.onpointerup=e=>fingers.delete(e.pointerId)
  c.ondblclick=reset
 }
 function clear(){
  if(!shell)return
  fingers.clear()
  shell.remove()
  shell=null
  view.clear()
 }
 function onClose(){if(!modal.open)clear()}
 modal.addEventListener('close',onClose)
 function open(o,selectedID,show=()=>true){
  if(selectedID)selected=selectedID
  clear()
  entries=gallery(world,o,show)
  if(!entries.length)return
  if(!entries.some(e=>e.id===selected))selected=entries[0].id
  view??=studio(world.soft)
  shell=document.createElement('div')
  shell.className='inv-shell'
  if(show('grader')&&o?.crew&&(motorPool||openFleet))shell.dataset.motor='enabled'
  shell.innerHTML=`
   <div class="inv-head"><i>${icon('ice')}</i><strong>Inventory</strong><span>${entries.length} systems</span>
    ${button('prev','Previous asset (←)','back')}${button('next','Next asset (→)','arrow')}${button('exit','Close inventory','x')}</div>
   <div class="inv-menu">
    <select class="inv-filter" aria-label="Filter by system"><option value="">All systems</option>
     ${categories.filter(k=>entries.some(e=>e.group===k)).map(k=>'<option>'+k+'</option>').join('')}</select>
    <div class="inv-list"></div>
    <select class="inv-choice" aria-label="Inspect an asset"></select>
   </div>
   <div class="inv-stage">
    <div class="inv-label"><span class="inv-code"></span><span class="inv-status"></span></div>
    <div class="inv-hint">Drag to rotate · Scroll to zoom · Shift-drag to pan</div>
    <div class="inv-tools">
     ${button('spin','Pause rotation','pause')}${button('less','Zoom out','minus')}${button('more','Zoom in','plus')}${button('reset','Reset view','frame')}
    </div>
   </div>
   <div class="inv-info" aria-live="polite">
    <div class="inv-name"><strong class="inv-title"></strong><span class="inv-rating"></span></div>
    <p class="inv-role"></p>
    <div class="inv-data"><span class="inv-size" title="Width × height × depth"></span><button hidden type="button" data-command="pool" class="inv-pool">Motor pool</button><button type="button" data-command="related" class="inv-link"></button></div>
   </div>`
  find('.inv-stage').prepend(view.canvas)
  panel.replaceChildren(shell)
  modal.className='inventory'
  if(!modal.open)modal.showModal()
  controls()
  filter()
  choose(selected)
  updateSpin(!(world.reducedMotion??matchMedia('(prefers-reduced-motion: reduce)').matches))
  last=0
  paint(performance.now()/1000)
 }
 function paint(now){
  if(!shell||!modal.open||document.hidden)return
  if(!shell.isConnected){clear();return}
  if(!dirty&&now>last&&now-last<1/(world.soft?15:45))return
  if(spin&&last){az+=Math.min(.12,Math.max(0,now-last))*.21;dirty=true}
  last=now
  view.draw(az,el,zoom,pan,dirty)
  dirty=false
 }
 return {open,paint,dispose(){
  clear()
  view?.dispose();view=null
  modal.removeEventListener('close',onClose)
 }}
}
