import {owns} from './vehicle-access.js'
import {motorState,motorOrder,types,destination,serviceBays,pathFor,loadText,targetName,heatCap} from './motor-line.js'
import {motorSpecs} from './motor-drive.js'
import * as machine from './takeover.js'
import {linkAuto,linkTake,linkRelease,linkPilot,linkPose} from './crew-link.js'
import {kiteTake,kiteRelease,kitePilot,kitePose} from './kite-link.js'
const pick=(normal,link,kite)=>(o,id,...args)=>(id==='kite'?kite:id?.startsWith('orbit')?link:normal)(o,id,...args)
const take=pick(machine.take,linkTake,kiteTake),release=pick(machine.release,linkRelease,kiteRelease)
const legacyPose=pick(machine.legacyPose,linkPose,kitePose),pilot=pick(machine.pilot,linkPilot,kitePilot)
const automate=pick(machine.automate,linkAuto,o=>{
 if(!o.flight&&!kiteTake(o))return false
 kiteRelease(o);return true
})
import {motorVision} from './motor-vision.js'
import {available} from './depot.js'
import {routes} from './civil.js'
const $=id=>document.getElementById(id)
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const legacy={
 grader:['GR-01','Civil grader','Survey or dig by hand','Drive to loose soil and stop. Tap E to scoop, then deposit at another site. With a survey on order, hold E to follow its swath.'],
 crawler:['CC-01','Cargo crawler 01','Ice freight','Take the loaded crawler off its assigned line. Brake and tap E at a bore or depot. Choose a new field in Dispatch.'],
 crawler2:['CC-02','Cargo crawler 02','Ice freight','Operate a second independent route. Stop close to the bore or loading apron and tap E to transfer.'],
 excavator:['BE-01','Bank excavator','West cut','Operate the bank arm in place. Hold E to cycle. Switch to the tipper to move the bed along the 14 m mill lane.'],
 tipper:['DT-01','Mill tipper','West cut','Hold E to load, W to haul down the mill lane, E to tip and process. Hold S to reverse.'],
 miner:['M-01','Ice harvester','Life support','Operate the stationary cutter. Hold E to feed ice to the original production line. Return control for automatic life support.']
}
legacy.kite=['KT-01','Kite hopper','Spaceport','Join a flight or launch a foundry exchange. WASD trims horizontal velocity during coast. Space recentres. Guidance handles ascent, braking and landing.']
for(let n=1;n<=4;n++)legacy['orbit'+n]=['OR-0'+n,'ORBIT 0'+n,'Remote operator','Walk with W and S, turn with A and D. Hold E to work the current ticket. Space brakes. Assign tasks in ORBIT.']
const all={...types,...legacy}
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const pct=q=>Math.round(100*q)+'%'
const num=n=>n.toFixed(1)
const status=v=>v.hold||({manual:'Manual',park:'Parking',idle:'Standby',auto:v.trip?.stage==='return'?'Returning':v.service?'Transferring':v.load?'Loaded':'Outbound',hold:'Paused'}[v.mode])
const button=(a,label,on=false,off=false)=>'<button data-do="motors.'+a+'" '+(on?'class="primary" ':'')+(off?'disabled':'')+'>'+label+'</button>'
const cells=(...pairs)=>'<div class="mu-cells">'+pairs.map(([key,val])=>'<div>'+key+'<strong>'+escape(val)+'</strong></div>').join('')+'</div>'
const tip={
 tanker:'Drive empty to North Depot. Pump 400 L, then unload at Hab 01. Solar surplus warms the water jacket by day. Stored heat offsets the heater in shadow.',
 hauler:'Collect up to 2 m³ from the North hopper. Tip into the soil bank at Hab 01. Run EX-01 in repeat to keep the bin supplied.',
 digger:'Cut 400 L from the borrow pit per pass. Carry it to the hopper for AH-01. Watch the pit deepen as each bucket comes out.',
 utility:'Collect a sealed ice pallet at Hab 01, exchange it for four construction kits at North and bring them home. A rover or Kite can claim the same stock.'
}
const localTip={
 digger:'Each bucket cuts 400 L. Follow the moving face across the 36 m borrow pit and unload at the hopper. A protected cut stops the order.',
 tanker:'Load 400 L at the exchange reservoir. Unload at the freight berth. Solar surplus heats the jacket to carry homes through the night.',
 utility:'Pick up 1.2 kg ice at the warehouse, swap it for two ingots at the exchange and bring them back.',
 hauler:'Collect up to 2 m³ at the hopper and tip it into the grading bank at the freight berth. Run EX-01 to keep the hopper supplied.',
 miner:'Hold E to cut at a placed harvester. Release to stop. Hand back to automation to resume feeding the belt.'
}
const inPool=(o,id)=>!o.moon||!!id&&(owns(o,id)&&!['tipper','excavator','kite'].includes(id)&&
 (id!=='miner'||o.layout.items.some(b=>b.kind==='miner'))&&(!id.startsWith('crawler')||o.sites.some(s=>s.well)))
function chart(el,o,id,h,mini=false){
 const bays=serviceBays(o)
 const g=el.getContext('2d'),m=o.motors,w=el.width,H=el.height,focus=m.units[id]||legacyPose(o,id,h)
 if(!focus&&mini)return
 const fields=(o.region?.districts||[]).filter(d=>['building','running','paused','depleted'].includes(d.status))
 // Two fields lie outside the depot corridor. Frame the full survey as
 // soon as a field opens so a dispatched machine never leaves the chart.
 const corridor=types[id]&&!fields.length,near=mini||id==='digger'
 let span=mini?116:near?62:corridor?238:368
 let cx=mini?focus.x:near?125:corridor?61:8,cz=mini?focus.z:near?-135:corridor?-58:0
 if(o.moon&&!mini&&!near){
  // Keep both ends of a long freight trip and every active vehicle in view.
  const pins=[bays.home,bays.north,...fields.map(d=>d.bay),...Object.values(m.units).filter(v=>owns(o,v.kind)),...(o.civil?.route||[])].filter(Boolean)
  if(focus)pins.push(focus)
  const X=pins.map(p=>p.x),Z=pins.map(p=>p.z)
  cx=(Math.min(...X)+Math.max(...X))/2;cz=(Math.min(...Z)+Math.max(...Z))/2
  span=Math.max(280,Math.max(...X)-Math.min(...X)+92,(Math.max(...Z)-Math.min(...Z)+92)*w/H)
 }
 const sc=w/span
 const x=a=>w/2+(a-cx)*sc,z=a=>H/2+(a-cz)*sc
 const dot=(p,r,fill)=>{g.beginPath();g.arc(x(p.x),z(p.z),r,0,Math.PI*2);g.fillStyle=fill;g.fill()}
 const line=(points,color,width,dash=[])=>{
  g.beginPath();g.strokeStyle=color;g.lineWidth=width;g.setLineDash(dash)
  points.forEach((p,i)=>g[i?'lineTo':'moveTo'](x(p.x),z(p.z)));g.stroke();g.setLineDash([])
 }
 g.fillStyle='#0d1c27';g.fillRect(0,0,w,H)
 if(!mini){
  for(let i=0;i<w;i+=5)for(let j=0;j<H;j+=5){
   const a=(i-w/2)/sc+cx,b=(j-H/2)/sc+cz,dy=h(a+3,b+1)-h(a,b)
   const n=Math.max(0,Math.min(47,14-dy*14))
   g.fillStyle='rgb('+(n+5)+','+(n+17)+','+(n+27)+')';g.fillRect(i,j,5,5)
  }
 }
 const edge=o.moon?.limit??220,grid=near?10:span>750?100:25
 for(let a=o.moon?-edge:-210;a<(o.moon?edge:210);a+=grid){
  if(Math.abs(a-cx)<=span/2)line([{x:a,z:-edge},{x:a,z:edge}],'#a2d2dd24',1)
  if(Math.abs(a-cz)<=H/sc/2)line([{x:-edge,z:a},{x:edge,z:a}],'#a2d2dd24',1)
 }
 const lanes=o.moon?(o.civil?.roads||[]).map(r=>r.track):[[bays.home,...(o.civil?.route||routes(2)),bays.north]]
 for(const lane of lanes){
  line(lane,'#728e99',mini?6:10)
  line(lane,'#203344',mini?3:6)
 }
 for(const p of o.buildings)dot(p,mini?4:7,'#689299')
 if(focus){
  const path=types[id]?focus.path?.length?focus.path:pathFor(o,focus):focus.target?[focus.target]:[]
  line([focus,...path.slice(focus.legIndex||0)],'#ffc56c',mini?3:5,[11,8])
 }
 for(const [k,p] of Object.entries(bays)){
  if(!p)continue
  dot(p,mini?7:10,'#7dd8e8');dot(p,mini?3:5,'#162333')
  if(!mini&&(near||['home','north'].includes(k))){
   const title={home:o.moon?'BASE CAMP':'HAB 01',north:o.moon?'EXCHANGE':'NORTH DEPOT',store:'WAREHOUSE',ballast:'HEAT',pit:'BORROW',bin:'HOPPER'}[k]
   g.font='bold 21px SeleneLabel, Space, sans-serif'
   const tx=x(p.x)+(k==='north'||k==='pit'?-g.measureText(title).width-18:16),ty=z(p.z)+(k==='north'?25:k==='pit'?-22:0)
   g.fillStyle='#06101bda';g.fillRect(tx-5,ty-22,g.measureText(title).width+10,30)
   g.fillStyle='#b7edff';g.fillText(title,tx,ty)
  }
 }
 for(const d of fields){
  const color=d.issue?'#ffb139':'#70ddc0'
  for(const a of d.items)if(a.state!=='planned'&&a.kind!=='survey')dot(a,mini?4:3,'#96b7c0')
  dot(d.bay,mini?7:10,color);dot(d.bay,mini?3:5,'#162333')
  if(!mini&&!near){
   const title=d.name.toUpperCase()
   g.font='bold 20px SeleneLabel, Space, sans-serif'
   const size=g.measureText(title).width,tx=x(d.bay.x)-(d.bay.x>cx?size+16:-16),ty=z(d.bay.z)+6
   g.fillStyle='#06101bda';g.fillRect(tx-5,ty-22,size+10,30)
   g.fillStyle=color;g.fillText(title,tx,ty)
  }
 }
 for(const v of Object.values(m.units))if(owns(o,v.kind))dot(v,mini?5:9,v.kind===id?'#ffad33':'#56d4b8')
 if(focus){
  g.save();g.translate(x(focus.x),z(focus.z));g.rotate(-focus.yaw)
  g.beginPath();g.moveTo(16,0);g.lineTo(-10,10);g.lineTo(-6,0);g.lineTo(-10,-10);g.closePath();g.fillStyle='#fff';g.strokeStyle='#111';g.lineWidth=3;g.stroke();g.fill();g.restore()
 }
 g.fillStyle='#b9d5dc';g.font='bold 20px SeleneLabel, Space, sans-serif';g.fillText('↑ N',mini?w*.44:18,mini?33:34)
 if(mini&&focus){
  const end=types[id]?destination(focus):focus.target
  if(end&&dist(focus,end)>44){const t=44/dist(focus,end);dot({x:focus.x+(end.x-focus.x)*t,z:focus.z+(end.z-focus.z)*t},9,'#ffb139')}
 }
}
export function motorDesk({world,cam,modal,api,show,close,write,audio}){
 const h=world.height,vision=motorVision(world),keys=new Set(),target=()=>pose
 let o,id='',selected='tanker',lens=0,pose=null,hand=false,tap=false,lamps=false,lastMap=-1,readout={},saved=null
 const seat=()=>types[id]?o.motors.units[id]:legacyPose(o,id,h)
 const keysOff=()=>{keys.clear();tap=false}
 const controls=()=>{
  const has=(a,b)=>keys.has(a)||keys.has(b)
  return {id,throttle:+has('w','arrowup')-has('s','arrowdown'),steer:+has('a','arrowleft')-has('d','arrowright'),brake:keys.has(' '),work:keys.has('e')||tap}
 }
 function input(){
  if(!id||!hand)return
  const v=controls()
  if(!types[id])pilot(o,id,v.throttle,v.steer,v.brake,v.work,1/60,h)
  tap=false;return v
 }
 function releaseSeat(hold=true){
  if(!id)return
  if(hand){
   if(types[id]){if(hold)motorOrder(o,id,'hold')}
   else release(o,id)
  }
  hand=false;id='';pose=null;keysOff();document.body.classList.remove('operating')
  cam.locked=modal.open
 }
 function exit(walk=false){
  const p=pose
  releaseSeat()
  close()
  if(walk&&p&&p.anchorY==null)cam.suitAt(p.x-4.5*Math.sin(p.yaw),p.z-4.5*Math.cos(p.yaw),-p.yaw,0)
  else cam.home()
  write()
 }
 const choices=(m,k)=>types[k]?status(m.units[k]):legacyPose(o,k,h)?.action||'Available'
 let redraw
 function showBoard(msg=''){
  redraw=()=>showBoard(msg)
  if(!inPool(o,selected))selected=Object.keys(all).find(k=>inPool(o,k))
  if(!selected)return show('Surface logistics','Fleet operations','<p>Wake an ORBIT at a hold, order a vehicle from Earth or assemble one on site.</p>','motors')
  const m=motorState(o),k=selected,head=all[k],v=m.units[k],p=v||legacyPose(o,k,h)
  const manual=id===k&&hand
  const row=(key)=>{
   const [code,title]=all[key],v=m.units[key]
   return '<button class="mu-unit" aria-pressed="'+(k===key)+'" data-do="motors.select.'+key+'"><span>'+code+'</span><b>'+title+'</b><small>'+escape(choices(m,key))+(v?' · '+pct(v.charge/v.size):'')+'</small></button>'
  }
  const next=v?destination(v):p?.target
  const moving=Object.values(m.units).filter(a=>a.mode==='auto'||a.mode==='park').length
  const links=button('enter',manual?'Return to cab':k==='kite'&&!p?'Launch & pilot':'Take controls',true)+button('auto',k==='grader'&&!o.civil?.jobs.length?'Survey work':k==='kite'&&!p?'Launch auto':k==='kite'?'Hand off':'Dispatch')+
    (p?button('watch','Follow'):'')
  const extra=!o.moon&&k==='utility'&&!v.trip&&!available(o)&&!v.goods&&!v.pod?button('pallet',o.sealOnce?'Packing pallet':'Seal one pallet',false,!!o.sealOnce):
    k==='hauler'&&owns(o,'digger')&&m.soil<400?button('dig','Start excavator'):''
  const side='<div class="mu-roster"><small>Transport</small>'+Object.keys(types).filter(k=>inPool(o,k)).map(row).join('')+'<small>Site machines</small>'+Object.keys(legacy).filter(i=>inPool(o,i)).filter(i=>!i.startsWith('orbit')||Number(i.at(-1))<=o.bots?.length).map(row).join('')+'</div>'
  const address=v?targetName(v):head[2]
  const instructions=o.moon&&v?.trip?(k==='utility'?'Take supplies from the freight berth to ':'Collect water from ')+v.trip.name+' and return to the berth.':o.moon&&localTip[k]?localTip[k]:v?.trip?(k==='utility'?'Load kits at Hab 01, deliver to '+v.trip.name+' and return empty.':'Pump water at '+v.trip.name+' and deliver to Hab 01.')+' Stop at each bay and tap E, or hand off with R.':tip[k]||head[3]
  const r=v?motorSpecs[k]:null
  const overview='<div class="mu-tele"><div class="mu-code">'+head[0]+' &nbsp; / &nbsp; '+escape(choices(m,k))+'</div><h3>'+head[1]+'</h3>'+
    '<p>'+escape(instructions)+'</p>'+
    (v?cells(['Aboard',loadText(v)],['Battery',num(v.charge)+' kWh'],['Returns',v.cycles]):p?cells(['Load',p.payload],['Supply',p.charge==null?'Bus':pct(p.charge)]):'')+
    '<div class="mu-key">'+escape(address)+(p&&next?' · '+Math.round(dist(p,next))+' m':'')+(v?.queue?' · Queue '+v.queue:'')+'</div>'+
    '<div class="mu-buttons">'+links+'</div>'+
    (v?'<div class="mu-buttons">'+button('pause',v.mode==='hold'?'Resume':'Hold',false,v.mode==='idle')+(v.trip?'':button('repeat',v.repeat?'Repeat on':'Repeat off'))+
     button('charge',v.recharge?'Stop charging':'Recharge',false,v.mode==='idle'&&v.charge>=v.size-.01)+extra+'</div>'+
     '<div class="mu-meta">'+r.mass.toLocaleString('en-US')+' kg empty · '+r.payload.toLocaleString('en-US')+' kg rated · '+r.motor+' kW peak</div>':'')+
    (msg?'<p class="mu-alert">'+escape(msg)+'</p>':'')+'</div>'
  const map='<div class="mu-chart"><canvas id="muMap" width="660" height="644" aria-label="Fleet survey, north up"></canvas>'+
   '<div class="mu-key">'+(o.civil?.route?'Graded corridor':'Ungraded trail')+' · '+moving+' autonomous</div>'+
   cells(['Soil bin',num(m.soil/1000)+' m³'],['Water jacket',m.ballast+' L'],['Heat',num(m.heat)+' kWh'])+'</div>'
  show('Surface logistics &nbsp; / &nbsp; 1.7','Fleet operations','<div class="mu-panes">'+side+map+overview+'</div>'+
   '<div class="mu-strip">'+button('convoy','Dispatch convoy',true)+button('group',Object.values(m.units).some(u=>u.savedMode)?'Resume convoy':'Hold convoy')+
   button('service','Service bay')+(owns(o,'cruiser')?'<button data-do="motor">Rovers</button>':'')+'<button data-do="desk">ORBIT</button>'+(o.moon?'':'<button data-do="roverdesk">Auto freight</button><button data-do="desk.port">Kite</button>')+'</div>'+
   '<div class="mu-meta">'+(o.moon?'Dispatch available trucks. EX-01 repeats. Build an exchange to receive ingots and heat storage.':'Dispatch available trucks to North with EX-01 on repeat. UT-01 joins with a sealed pallet.')+' District runs keep their assignments.</div>','motors')
  modal.classList.add('motors')
  const a=$('muMap');if(a)chart(a,o,k,h)
  const b=modal.querySelector('.mu-unit[aria-pressed=true]')
  if(b&&b.parentNode._unit!==k){
   b.parentNode._unit=k
   b.parentNode.scrollLeft=b.offsetLeft
  }
 }
 function workshop(msg=''){
  redraw=()=>workshop(msg)
  const m=o.motors,v=m.units[selected]
  show('Motor pool &nbsp; / &nbsp; Field service','Service bay',
    cells([o.moon?'Ballast reserve':'North water',m.water+' L'],['Heat bank',num(m.heat)+' / '+num(heatCap(m))+' kWh'],['Heater offset',num(m.benefit)+' kW'])+
    cells([o.moon?'Soil in hopper':'Soil at North',num(m.soil/1000)+' m³'],['Delivered',num(m.tipped/1000)+' m³'],[o.moon?'Ingots received':'Kits received',o.moon?m.traded||0:m.spares])+
    '<p>The 8 kW charger serves one pack at a time. Charge delivery pauses below the colony reserve or in a protected shadow. The 3 kW heater stores surplus solar energy in water for the next crossing.</p>'+
    '<div class="mu-buttons">'+button('charger',m.charger?'Isolate charger':'Restore charger')+button('loader',m.loader?'Stop loading':'Restart loading')+'<button data-do="grid">Grid</button></div>'+
    (v?'<p>'+types[selected][0]+' · '+escape(status(v))+' · '+num(v.spent)+' kWh used. A recovery costs one kit. Stop first. Cargo stays on the truck.</p><div class="mu-buttons">'+button('tow','Recover '+types[selected][0],false,o.parts<1||Math.abs(v.speed)>.4)+'</div>':'')+
    '<p>'+escape(msg)+'</p>'+button('open','Fleet operations',true),'motors.service')
  modal.classList.add('motors','service')
 }
 function board(k,manual,mode=0){
  if(!inPool(o,k))return showBoard('Choose a machine in this settlement.')
  if(id&&k!==id)releaseSeat()
  if(types[k]){
   const v=o.motors.units[k]
   if(manual)motorOrder(o,k,'manual')
   else if(hand&&id===k)motorOrder(o,k,'hold')
  }else if(manual&&!take(o,k))return showBoard(k==='kite'?'Kite needs a pad, refinery, propellant and a pallet. Open Spaceport.':'Connect the relay and assign a working bore in Dispatch.')
  else if(!manual&&hand&&id===k)release(o,k)
  id=selected=k;hand=manual;lens=mode;pose=seat()
  if(!pose){id='';hand=false;return showBoard('Assign this machine a job first.')}
  close();keysOff();cam.track(target,1,12,.29);cam.locked=true;lastMap=-1
  document.body.classList.add('operating')
  if(manual)api.speed(1)
  api.play();write()
 }
 function action(next,cmd='open',arg){
  if(!next?.crew)return
  o=next
  const m=motorState(o)
  if(o.moon&&cmd==='enter'&&arg?.startsWith('miner:')){
   const unit=o.layout.items.find(b=>b.id===arg.slice(6)&&b.kind==='miner')
   if(!unit)return showBoard('That harvester has been removed.')
   m.minerId=unit.id;arg='miner'
  }
  if(arg&&all[arg]&&!inPool(o,arg))return showBoard('Order or assemble this vehicle first.')
  if(cmd==='select'&&all[arg]){selected=arg;return showBoard()}
  if((cmd==='enter'||cmd==='watch')&&Object.hasOwn(all,arg))selected=arg
  const k=selected,v=m.units[k]
  if(cmd==='enter')return board(k,true,hand&&id===k?lens:0)
  if(cmd==='watch')return board(types[arg]?arg:k,false)
  if(cmd==='cam'){lens=(lens+1)%3;return}
  if(cmd==='lamps'){if(types[id])motorOrder(o,id,'lamps');else lamps=!lamps;return}
  if(cmd==='exit')return exit(id!=='kite'&&!id.startsWith('orbit'))
  if(cmd==='home')return exit()
  if(cmd==='service')return workshop()
  if(cmd==='tow'||cmd==='loader'||cmd==='charger'){
   if(cmd==='tow'&&id===k)releaseSeat()
   const ok=motorOrder(o,k,cmd);write();return workshop(ok?'Service log updated.':'Stop first and reserve a kit.')
  }
  if(cmd==='pallet'){o.order=o.single=o.sealOnce=true;write();return showBoard('The press needs 1.2 kg of field ice and grid power.')}
  if(cmd==='dig'&&owns(o,'digger')){m.units.digger.repeat=true;motorOrder(o,'digger','dispatch');if(id==='digger'){hand=false;keysOff()}write();return showBoard('EX-01 assigned to the hopper.')}
  if(cmd==='convoy'){
   const driving=hand&&types[id]?id:null
   releaseSeat();if(driving)motorOrder(o,driving,'dispatch')
   motorOrder(o,k,'convoy')
   if(m.units.hauler.mode==='idle')motorOrder(o,'hauler','dispatch')
   audio.event('build')
   const lead=Object.keys(types).find(key=>m.units[key].mode==='auto')
   return lead?board(lead,false):showBoard('No vehicles ready for dispatch.')
  }
  if(cmd==='group'){
   motorOrder(o,k,Object.values(m.units).some(u=>u.savedMode)?'resumeAll':'pauseAll')
   write();return showBoard()
  }
  if(cmd==='pause'||cmd==='repeat'||cmd==='charge'){
   if(cmd==='pause'&&id===k&&hand)hand=false
   motorOrder(o,k,cmd==='pause'?v.mode==='hold'?'dispatch':'hold':cmd)
   if(cmd==='charge'&&v.mode==='idle')v.mode='park'
   write();return showBoard()
  }
  if(cmd==='auto'){
   if(k==='grader'&&!o.civil?.jobs.length){if(id)releaseSeat();close();api.civil();return}
   const ok=v?motorOrder(o,k,'dispatch'):automate(o,k)
   if(!ok)return showBoard(k==='kite'?'Check Kite fuel, pallet, pad and refinery in Spaceport.':o.moon?'Check the relay and assign a working bore.':'Check the relay, route or West cut training cycle.')
   if(id===k)hand=false
   audio.event('select');return board(k,false,id===k?lens:0)
  }
  showBoard()
 }
 function nearSeat(next){
  if(!next?.motors||cam.mode!=='suit'||cam.inAnnex)return
  const [x,z]=cam.getPosition()
  return Object.keys(all).filter(k=>inPool(next,k)&&k!=='kite'&&!k.startsWith('orbit')).map(k=>[k,next.motors.units[k]||legacyPose(next,k,h)]).filter(([,v])=>v&&Math.abs(v.speed)<.5&&dist(v,{x,z})<5.8).sort((a,b)=>dist(a[1],{x,z})-dist(b[1],{x,z}))[0]?.[0]
 }
 function keydown(next,k){
  if(k==='o'){if(id)selected=id;action(next);return true}
  if(!id){
   const near=k==='e'&&nearSeat(next)
   if(near){o=next;board(near,true);return true}
   return false
  }
  const act={c:'cam',f:'lamps',r:hand?'auto':'enter',v:'exit',escape:'home','0':'home'}[k]
  if(act){selected=id;action(next,act);return true}
  return !['p','h','i'].includes(k)
 }
 const pilotKeys=['w','a','s','d','arrowup','arrowleft','arrowdown','arrowright',' ','e']
 window.addEventListener('keydown',e=>{
  if(!id||modal.open||e.ctrlKey||e.metaKey)return
  const k=e.key.toLowerCase()
  if(!pilotKeys.includes(k))return
  e.preventDefault();e.stopImmediatePropagation()
  if(!hand)board(id,true,lens)
  if(!hand)return
  if(k==='e'&&!e.repeat)tap=true
  keys.add(k)
 },true)
 window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
 window.addEventListener('blur',keysOff)
 document.addEventListener('visibilitychange',keysOff)
 const touch=$('muTouch')
 touch.onpointerdown=e=>{
  const key=e.target.dataset.key
  if(!key||!id)return
  e.preventDefault();if(!hand)board(id,true,lens)
  if(!hand)return
  e.target.setPointerCapture(e.pointerId);keys.add(key)
  if(key==='e')tap=true
 }
 touch.onpointerup=touch.onlostpointercapture=touch.onpointercancel=e=>keys.delete(e.target.dataset.key)
 function paint(next,now){
  o=next
  if(id&&next.motors)pose=seat()
  if(pose&&!types[id])pose.lights=lamps
  vision.paint(o,id,pose,lens,now,readout)
 }
 function hud(next,now,txt){
  if(!id||!next.motors)return
  o=next;pose=seat()
  if(!pose){exit();api.notify('Station link closed');return}
  const v=pose,u=types[id],p=u?destination(v):v.target
  const delta=p?dist(p,v):0,speed=Math.round(v.speed*3.6)
  const supply=u?pct(v.charge/v.size):v.charge==null?'BUS':pct(v.charge)
  const turn=p?Math.atan2(v.z-p.z,p.x-v.x)-v.yaw:0
  const rel=Math.round(Math.atan2(Math.sin(turn),Math.cos(turn))*180/Math.PI)
  const heading=Math.round((90-v.yaw*180/Math.PI+3600)%360)
  const mode=hand?'MANUAL':u&&['idle','hold'].includes(v.mode)?'STANDBY':'AUTO'
  const action=u?status(v):v.action
  const route=u?targetName(v):all[id][2]
  readout={id:all[id][0],speed:speed+' km/h',heading,dist:Math.round(delta)+' m',pct:supply,mode,action}
  txt('episode',all[id][0]+'   /   '+mode)
  txt('goal',all[id][1])
  txt('status',(u?loadText(v):v.payload)+' · '+supply+(u?' · Stop '+num(v.stop||0)+' m':''))
  txt('progress',u?v.service?'TRANSFER '+pct(v.service):v.queue?'BAY '+v.queue:num(v.kw)+' kW':action)
  $('level').style.width=pct(u?v.service||v.charge/v.size:v.progress||0)
  txt('prompt',action)
  const prompt=u?v.blocked?'Obstacle · reverse and steer clear':delta<3.6?'Brake at the markers. Tap E to transfer.':(Math.abs(rel)<8?'Straight':Math.abs(rel)+'° '+(rel>0?'left':'right'))+' · '+route+' · '+Math.round(delta)+' m':v.hint
  txt('desc',hand?prompt:u?route+' · '+Math.round(delta)+' m · '+v.cycles+' delivered':v.hint)
  txt('tip',hand?'WASD · Space brake · E work · R auto · C camera':'R take controls · C camera · F lights')
  $('navhud').hidden=false;txt('driveCam',['Chase','Cab','Tool'][lens])
  $('driveLight').classList.toggle('active',!!(u?v.lights:lamps))
  txt('roverID',all[id][0]+' / '+mode);txt('kph',speed+' km/h'+(u?' · '+num(v.slope||0)+'%':''))
  txt('bearing',route.split(' • ')[0]+' '+Math.round(delta)+' m')
  if(now-lastMap>.15||lastMap<0){chart($('radar'),o,id,h,true);lastMap=now}
  txt('muTransfer',hand?'Hand off':'Take controls')
  txt('muExit','Exit')
  if(o.motors.stamp!==saved){if(saved!=null){audio.event('stamp');write()}saved=o.motors.stamp}
 }
 return {action,paint,hud,keydown,nearSeat,input,keysOff,exit,releaseSeat,redraw:()=>redraw?.(),get selected(){return selected},
  get active(){return !!id},get speed(){return pose?.speed||0},get manual(){return hand},
  get label(){return id?all[id][0]:''},get control(){return hand?'auto':'enter'},
  sync(){if(id)selected=id},
  clear(){releaseSeat();selected='tanker';vision.reset();o=saved=null}}
}
