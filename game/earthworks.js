import {revealed} from './scenery.js'
import {goods} from './supply.js'
import {bank,obstructions,design,schedule,cancelLast,tools,alignments,routes,fieldLane,walk,label,cost,cubic,minutes,handMove,density,distance,capacity} from './civil.js'
import {makeGrader} from './civil-rig.js'
import {makeMarkers} from './civil-markers.js'
import {surveyChart,profile} from './civil-map.js'
import {roadTrial} from './roadtest.js'
const defaults=type=>({type,x:type==='level'?-14:type==='fill'?-9:-34,z:type==='level'?-29:-32,size:type==='road'?4:6,depth:90,via:2})
const pair=(a,b)=>'<div class="cv-pair"><b>'+a+'</b><span>'+b+'</span></div>'
const row=(...a)=>'<div class="cv-row">'+a.join('')+'</div>'
const stat=(...a)=>'<div class="cv-stat">'+a.map(([k,v])=>'<div><span>'+k+'</span><b>'+v+'</b></div>').join('')+'</div>'
const b=(id,text,active=false,disabled=false)=>'<button data-do="civil.'+id+'"'+(active?' aria-pressed="true"':'')+(disabled?' disabled':'')+'>'+text+'</button>'
const progress=j=>Math.min(100,Math.floor(j.elapsed/j.seconds*100))
const meter=n=>'<div class="cv-meter"><i style="width:'+n+'%"></i></div>'
const pct=c=>Math.round(c.charge/capacity*100)+'%'
const caption=s=>'<div class="cv-caption">'+s+'</div>'
const fmt=p=>Math.abs(p.x)+(p.x<0?' W':' E')+' · '+Math.abs(p.z)+(p.z>0?' S':' N')
const phase=c=>c.hold||(c.jobs.length?({cut:'Cutting',fill:'Placing soil',compact:'Compacting',drive:'Moving',idle:'Ready'})[c.pose.action]:'Standby')
const tips={
 road:'Link Hab 01 to North Depot. The grader cuts high spots and uses that soil to fill the low ones. Both rovers follow the selected lane.',
 cut:'Mark a borrow pit. The grader cuts a shallow bowl and sets the spoil aside. A large, deep cut supplies the east berm.',
 fill:'Raise a mound from the spoil bank. Place overlapping fills to build a ridge. Cut it back to reclaim the material.',
 level:'Balance cut and fill to level a utility site. Certified footings extend cable reach from 38 to 53 m. Install equipment in Orders.',
 pad:'Prepare the Kite apron. Save both support kits on a new pad or recover them on an existing one. Flights wait until the grader clears.',
 shield:'Use stockpiled soil to build a 1.2 m berm on the east side of Hab 01. It screens low-angle radiation from that side and saves 600 W of habitat heating.'
}
export function earthworks({world,cam,show,close,modal,api,write,audio,record,btn,build}){
 let o,c,grader,mode='cut',spec=defaults('cut'),plan,blade=false,chosen=null,confirm=false,trial=null,focus=0,quick=false
 const h=world.height,markers=makeMarkers(world)
 const target=()=>c?.pose,site=()=>chosen
 h.route=()=>c?.route
 h.payload=()=>o?.depot?.road?.leg==='back'?o.depot.road.pod?goods[o.depot.road.id].kg:o.depot.road.id==='feed'?40:0:0
 function bind(next){
  if(next!==o){
   survey=null;mode='cut';spec=defaults(mode);trial=chosen=null;blade=quick=false;confirm=false;focus=next?.civil?.done||0;plan=null
  }
  o=next;c=o?.civil
  if(h.bindCivil?.(c))world.renderer.shadowMap.needsUpdate=true
  if(!c?.pose&&grader)grader.root.visible=false
  if(!o)markers(null,0)
 }
 function paint(current,now){
  bind(current)
  if(!revealed(world.scene,'grader')){
   if(grader)grader.root.visible=false
   markers(null,now)
   return
  }
  markers(c,now,o)
  const p=c?.pose
  if(!p)return
  if(!grader){grader=makeGrader();world.scene.add(grader.root);world.renderer.shadowMap.needsUpdate=true}
  grader.root.visible=true
  grader.update(p,h,now,world.camera)
  if(cam.tracking(target)&&blade){
   const a=Math.cos(p.yaw),d=-Math.sin(p.yaw),camera=world.camera
   // Forward mast camera, clear of the auger, with the active edge in shot.
   const y=h(p.x,p.z),nose=h(p.x+2.8*a,p.z+2.8*d)
   camera.position.set(p.x+1.68*a,Math.max(y+3.05,nose+2.55,h(p.x+1.68*a,p.z+1.68*d)+2.68),p.z+1.68*d)
   camera.fov=59;camera.updateProjectionMatrix()
   camera.lookAt(p.x+3.6*a,nose+.60,p.z+3.6*d)
   camera.updateMatrixWorld()
  }
 }
 function watch(){
  if(!c.pose)return
  close();blade=false;cam.track(target,1.06,12.4,.32);api.play()
 }
 function view(p){
  close();chosen={x:p.x,z:p.z,aim:.42};cam.track(site,.44,Math.max(13,2.8*(p.radius||6)),.71)
 }
 function orders(){
  const j=c.jobs[0],r=c.last,road=c.route
  return '<h3>GR-01 &nbsp; / &nbsp; '+phase(c)+'</h3>'+
   stat(['Pack',pct(c)],['Bus',c.power.toFixed(1)+' kW'],['Soil bank',cubic(c.stock)])+
   (j?c.jobs.map((a,i)=>pair((i+1)+' &nbsp; '+label(a),i?'Queued':progress(a)+'%')+(i?'':meter(progress(a)))).join('')+
    '<p class="cv-help">'+(c.held?'Resume to release the queue.':c.charging&&!c.power?'Check the grid. Charging pauses in shadow outside Industry. Shelter keeps 85% in reserve. Below 25%, the charger needs 10 kW of surplus.':'Orders reserve kits and soil. A charging stop or shadow can extend the shift.')+'</p>'+
    row(btn('civil.watch','Follow grader',true),b('pause',c.held?'Resume':'Hold'),b('cancel',confirm?'Confirm cancel':c.jobs.length>1?'Remove last':'Cancel order'))+
    (confirm?'<p class="cv-warning">Started work stays on the ground. Unused kits return for unstarted orders only.</p>':''):
    '<p>'+(r?label(r)+' complete. '+cubic(r.cut)+' cut and '+cubic(r.fill)+' placed.':'Choose a task above to send your first order.')+'</p>'+
    row(c.pose?b('watch','View grader'):'',b('cut','New excavation'),b('road','Road survey'))) +
   (road&&o.moon?'<div class="cv-check"><h3>Selected lane</h3></div>'+row(...c.roads.map((a,i)=>b('route.'+i,label(a),JSON.stringify(a.track)===JSON.stringify(road)))):'')+
   (road&&!o.moon?'<div class="cv-check"><h3>North Depot</h3>'+b('test','Time loaded run')+'</div>'+
    (trial?stat(['Unprepared',trial.before+' s'],['Graded',trial.after+' s'],['Time saved',Math.round(100*(1-trial.after/trial.before))+'%'])+
    '<p class="cv-help">Two simulated Cruiser runs carrying 40 kg, same alignment and obstacles. No cargo spent.</p>':trial===false?'<p>Lane obstructed. Check both approaches.</p>':'')+
    row(...c.roads.map((a,i)=>b('route.'+i,label(a),JSON.stringify(a.track)===JSON.stringify(road))),btn('economy.north','Trade')):'')+
   (c.cert.length?'<div class="cv-check"><h3>Utility foundations</h3></div>'+c.cert.map((p,i)=>{
    const installed=o.buildings.find(a=>walk(a,p)<.7)
    return pair(fmt(p),installed?installed.kind:b('battery.'+i,'Battery')+' '+b('solar.'+i,'Solar')+' '+b('water.'+i,'Water'))
   }).join(''):'')+
   (c.pad?row(btn('desk.port','Kite pad')):'')+
   (c.shield?'<p>Hab 01 screened from the east · 600 W saved.</p>':'')+
   '<div class="cv-check"><small>'+c.done+' finished · '+cubic(c.cut)+' cut · '+cubic(c.fill)+' placed · '+c.kWh.toFixed(1)+' kWh charged</small></div>'
 }
 let message='',survey
 // A kilometre road has thousands of one-metre samples. Reuse its preview
 // across live panel refreshes. Dispatch always rechecks the current ground.
 function preview(){
  if(!o.moon||mode!=='road')return design(o,h.base||h,spec)
  const key=JSON.stringify([spec,obstructions(o),o.parts>=2,c.jobs.length?c.done:c.rev])
  if(survey?.c===c&&survey.key===key&&survey.queue.length===c.jobs.length&&survey.queue.every((j,i)=>c.jobs[i]===j))return survey.plan
  survey={c,key,queue:c.jobs.slice(),plan:design(o,h.base||h,spec)}
  return survey.plan
 }
 function render(msg=''){
  message=msg
  c=bank(o)
  if(confirm!==c.jobs.at(-1))confirm=false
  const isOrders=mode==='orders',road=mode==='road',level=mode==='level',loose=mode==='cut'||mode==='fill'
  if(!isOrders)plan=preview()
  else{
   const j=c.jobs[0]||c.last
   plan={via:c.roads.find(r=>r.track===c.route)?.via??j?.via,type:c.route||j?.track?'road':j?.type||'cut',x:j?.x??-34,z:j?.z??-32,radius:j?.radius||5,track:j?.track||c.route}
  }
  const j=plan.job
  const toolsBar='<nav class="cv-tabs">'+Object.entries({...tools,orders:'Orders'+(c.jobs.length?' · '+c.jobs.length:'')}).filter(([k])=>!o.moon||!['pad','shield'].includes(k)).map(([k,t])=>b(k,t,k===mode)).join('')+'</nav>'
  const status=isOrders?'Work areas and completed lanes':road?o.moon?'Tap the map to move the nearest stake.':'Tap the map to move the nearest interior bend.':level||loose?'Tap the map to move the survey pin.':'Fixed survey area'
  const chart='<div><canvas width="840" height="518" id="cvMap" aria-label="Survey map, north up"></canvas>'+
   pair('<span class="cv-cut">Cut</span> &nbsp; <span class="cv-fill">Fill</span>',status)+
   (road?profile(plan.section)+'<small>Original grade in grey · Proposed grade in blue</small>':
    '<div class="cv-check">'+(isOrders?'Ground survey':fmt(plan))+'<small>Bank '+cubic(c.stock)+' &nbsp; / &nbsp; '+o.parts+(o.parts===1?' kit':' kits')+'</small></div>')+'</div>'
  const choices=(key,opts,units)=>row(...opts.map(v=>b(key+'.'+v,v+units,spec[key]===v)))
  const lanes=o.moon?o.sites.map(p=>[p.name]):alignments
  const controls=road?row(...lanes.map(([t],i)=>b('via.'+i,t,spec.via===i&&!spec.route)),spec.route?b('reset','Reset'):'')+
    pair('Strip width',row(...[3,4,5].map(v=>b('size.'+v,v*2+' m',spec.size===v)))):
    loose?pair('Radius',choices('size',[3,4,6],' m'))+pair('Depth',choices('depth',[30,60,90],' cm')):''
  const pin=loose||level?row(b('here',cam.mode==='suit'?'At my boots':'At camera target'),b('reset','Reset pin'),b('inspect','Inspect')):''
  const warnings=msg||plan.error
  const right=isOrders?orders():
   caption(road?Math.round(distance(plan.track))+' m   /   '+(o.moon?'Field lane':'Depot corridor'):level?'Certified utility site':loose?'Loose regolith':mode==='pad'?'Kite   /   launch apron':'Hab 01   /   east face')+
   '<p>'+(o.moon&&road?'Pick a field and move the stakes. The grader balances cut and fill. Compacted wheel tracks improve grip and speed. Blue markers light the selected lane.':tips[mode])+'</p>'+controls+pin+
   (j?stat(['Cut',cubic(j.cut)],['Fill',cubic(j.fill)],['Work time',minutes(j.seconds)])+
    '<small>'+((j.cut+j.fill)*density/1000).toFixed(1)+' t moved · '+cost(j)+(cost(j)===1?' kit':' kits')+' · before stops</small>':'')+
   (warnings?'<p class="cv-warning">'+warnings+'</p>':'')+
   '<div class="cv-action">'+btn('civil.send',c.jobs.length?'Queue order':'Dispatch grader',true,!!plan.error)+
   (plan.missing>0?b('cut','Get soil'):mode==='pad'&&c.pad?btn('desk.port','Spaceport'):b('orders','Work orders'))+'</div>'+
   '<p class="cv-help">'+(c.jobs.length?label(c.jobs[0])+' · '+progress(c.jobs[0])+'% · '+phase(c):'GR-01 carries a 6 kWh pack. Recharging draws up to 10 kW.')+'</p>'
  show('Civil engineering &nbsp; / &nbsp; GR-01','Earthworks',toolsBar+'<div class="cv-grid">'+chart+'<section>'+right+(isOrders&&msg?'<p class="cv-warning">'+msg+'</p>':'')+'</section></div>','civil.'+mode)
  modal.classList.add('civil')
  surveyChart(document.getElementById('cvMap'),h,o,plan,p=>{
   if(isOrders)return
   if(road){
    const pts=(spec.route||(o.moon?fieldLane(o,spec.via):routes(spec.via))).slice()
    let best=o.moon?0:1
    for(let i=best+1;i<pts.length-(o.moon?0:1);i++)if(walk(pts[i],p)<walk(pts[best],p))best=i
    pts[best]=p;spec.route=pts
   }else Object.assign(spec,p)
   render()
  })
 }
 function handset(){
  if(cam.mode!=='suit'||cam.inAnnex)return
  const [x,z]=cam.getPosition(),a=cam.heading*Math.PI/180
  const X=Math.round(x+1.5*Math.sin(a)),Z=Math.round(z-1.5*Math.cos(a))
  if(!handMove(o,X,Z)){api.notify('Choose loose ground away from structures and work zones');return}
  bind(o);write();audio.event('latch')
  api.notify(c.bag?'20 L collected • X places soil ahead':'Soil deposited • X to scoop')
 }
 function action(next,arg,n){
  if(!next?.crew)return
  bind(next);c=bank(o)
  if(arg!=='cancel')confirm=false
  if(!arg)arg=c.jobs.length||c.done?'orders':spec.type
  if(arg==='hand'){handset();return}
  if(arg==='watch'){watch();return}
  if(arg==='lens'){blade=!blade;return}
  if(arg==='inspect'){view(plan);return}
  if(arg==='send'){
   if(mode==='orders')return
   survey=null;plan=design(o,h.base||h,spec)
   if(plan.error)return render(plan.error)
   if(!schedule(o,plan))return render('No clear approach. Try another work area.')
   trial=null
   record(o,'GR-01 assigned',label(plan.job)+' · '+cubic(plan.job.cut)+' cut · '+cubic(plan.job.fill)+' fill.')
   audio.event('build');write()
   if(c.jobs.length===1&&cam.mode==='orbit'&&!cam.rover.autopilot){watch();return}
   close();api.play();api.notify('GR-01 • '+label(plan.job)+' queued');return
  }
  if(Object.hasOwn(tools,arg)||arg==='orders'){
   mode=arg
   if(mode!=='orders'&&mode!==spec.type){
    spec=defaults(mode)
    if(o.moon&&mode==='road')spec.via=Math.max(0,o.moon.target||0)
    if(o.moon&&['cut','level','fill'].includes(mode)){
     const [x,z]=cam.framing??cam.getPosition();spec.x=Math.round(x);spec.z=Math.round(z)
    }
   }
  }else if(arg==='pause'){c.held=!c.held;write()}
  else if(arg==='cancel'){
   if(!confirm||confirm!==c.jobs.at(-1)){confirm=c.jobs.at(-1);return render()}
   cancelLast(o);confirm=false;write()
  }else if(arg==='via'){spec.via=+n;delete spec.route}
  else if(arg==='reset')spec={...defaults(mode),...(mode==='road'&&o.moon?{via:spec.via}:{})}
  else if(arg==='size'||arg==='depth')spec[arg]=+n
  else if(arg==='here'){const [x,z]=cam.framing??cam.getPosition();spec.x=Math.round(x);spec.z=Math.round(z)}
  else if(arg==='route'){c.route=c.roads[n].track;trial=null;write()}
  else if(arg==='test'){trial=roadTrial(h.base,h,c.route,world.obstacles())||false}
  else if(['water','solar','battery'].includes(arg)){
   const p=c.cert[n],err=build(arg,p)
   if(err)return render(err)
   view(p);return
  }
  render()
 }
 function finish(){
  if(!c||c.done===focus)return
  focus=c.done;trial=null;audio.event('stamp');write()
  api.notify(label(c.last)+' complete • Z for Orders',6)
 }
 function current(task){
  if(!cam.tracking(target)||!c?.pose)return
  const j=c.jobs[0]
  if(!j)return task('GR-01   /   Work complete','Soil bank '+cubic(c.stock)+' · '+c.done+' finished','civil.orders','Review work',blade?'civil.lens':'base',blade?'Exterior':'Home')
  return task('GR-01   /   '+phase(c),label(j)+' · '+progress(j)+'% · '+pct(c)+' battery'+(c.power?' · '+c.power.toFixed(1)+' kW':''),
   'civil.orders','Orders','civil.lens',blade?'Exterior':'Blade camera')
 }
 return {action,bind,paint,current,finish,redraw:()=>render(message),reset(){bind(null)},lens(){if(!cam.tracking(target))return false;blade=!blade;return true},get following(){return cam.tracking(target)},get blade(){return cam.tracking(target)&&blade}}
}
