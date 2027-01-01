import {owns} from './vehicle-access.js'
import {seams,ore,assay,assayText} from './geology.js'
import {conditions} from './site-clock.js'
import {elevation} from './relief.js'
import {thermalStatus} from './lunar-economy.js'
import {districtForecast} from './region.js'
// Paint the existing field chart and keep controls under the same pointer
// while local clocks, vehicle assignments and tank levels change.
import {stock} from './districts.js'
import {holdReason,inboundTrip,queued,tripFor,hubCapacity} from './region.js'
import {fieldScale} from './field.js'
import {timeLeft} from './supply-routes.js'

const safe=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const sign=n=>(n>=0?'+':'')+n.toFixed(1)
const title={unknown:'Unsurveyed',surveying:'Survey in progress',surveyed:'Ready to build',building:'Assembly',running:'Extracting',paused:'Paused',depleted:'Deposit exhausted'}
const label=d=>d.issue?d.alert:d.status==='building'?'Assembly '+Math.floor(100*d.progress)+'%':title[d.status]
const fieldLabel=(o,d)=>d.issue==='kits'&&inboundTrip(o,d,'utility')?'Kits en route':label(d)
const act=(d,k,t,on=false,disabled=false)=>'<button data-do="field.'+d.index+'.'+k+'" class="'+(on?'primary':'')+'"'+(disabled?' disabled':'')+'>'+t+'</button>'
const meter=(name,amount,capacity,unit)=>'<div class="rm-stat"><small>'+name+'</small><strong>'+amount+' '+unit+'</strong><i><u style="width:'+Math.max(0,Math.min(100,100*amount/capacity))+'%"></u></i></div>'
const main=(d)=>['unknown','surveying','surveyed'].includes(d.status)
export function fieldFocus(d){
 return d.status==='surveying'?d.items.find(a=>a.kind==='survey'):{x:d.x-3,z:d.z,aim:2.4}
}
export function directive(o,d){
 const l=o.region.lanes[d.id],k=stock(d,'kits')
 if(d.status==='unknown')return ['survey','Dispatch surveyor','Send a field robot to measure the ice grade.']
 if(d.status==='surveying')return ['watch','Follow worker',d.alert||'Travelling to the beacon for a ground radar pass.']
 if(d.status==='surveyed')return ['start','Build district','UT-01 delivers 4 kits. The worker assembles solar, drill, purifier and tank.']
 if(d.issue==='kits'&&!tripFor(o,d,'utility'))return ['kits','Send kits',d.alert+' · UT-01 collects from Hab 01.']
 if(d.status==='paused')return ['resume','Restart plant','The solar array charges the local battery while stopped.']
 if(d.health<=20&&k&&!d.ticket&&(!d.maintenance||d.health>0))return ['repair','Replace filter','Filter nearly spent. Send a worker with one kit.']
 if(!l.auto&&d.status!=='depleted')return ['auto','Automate freight','Send WT-01 at 80 L and request service kits before a shutdown.']
 if(!d.maintenance&&d.status!=='depleted')return ['service','Assign service','A field robot will replace worn filters using local kits.']
 return ['watch','Watch site',d.alert||'The crew can leave this district running.']
}
export function fieldPrompt(o,d,task){
 const [cmd,txt,hint]=directive(o,d)
 const alt='field.'+d.index+'.select'
 const trip=tripFor(o,d,'utility')||tripFor(o,d,'tanker')
 const v=trip&&inboundTrip(o,d,trip.kind)
 const what=trip?(trip.kind==='utility'?'UT-01':'WT-01')+' · '+(v?v.hold||({load:'Collecting',unload:'Delivering',return:'Returning'})[v.trip.stage]:holdReason(o,trip)||'Queued'):''
 return task(d.name+'   /   '+fieldLabel(o,d),what||hint,cmd==='watch'?alt:'field.'+d.index+'.'+cmd,cmd==='watch'?'Field map':txt,cmd==='watch'?'base':alt,cmd==='watch'?'Home':'Field map')
}
function freight(o,d,kind){
 const v=inboundTrip(o,d,kind),q=queued(o,d,kind),j=v?.trip||q,ut=kind==='utility'
 const status=v?(v.hold||({load:'Collecting',unload:'Delivering',return:'Returning'})[j.stage]):q?holdReason(o,q)||'Queued':''
 const controls=v?('<button data-do="motors.watch.'+kind+'">Follow</button>'+
  (j.stage==='load'?act(d,'recall'+j.id,'Recall'):''))
  :q?((o.region.queue[0]!==q?act(d,'first'+q.id,'First'):'')+act(d,'cancel'+q.id,'Cancel'))
  :act(d,ut?'kits':'water',ut?'Send kits':'Haul water',false,!ut&&d.status==='depleted'&&stock(d,'water')<1)
 return '<div class="rm-trip"><div><b>'+(ut?'UT-01':'WT-01')+' · '+(j?j.amount+(ut?' kits':' L'):ut?'Kits':'Water')+'</b><span>'+safe(status||(ut?'Hab to rack':'80 L to Hab'))+'</span></div>'+controls+'</div>'
}
function detail(o,d){
 const l=o.region.lanes[d.id],before=main(d)
 const [cmd,txt,hint]=directive(o,d)
 const buttons=before?(cmd!=='watch'?act(d,cmd,txt,true):''):
  (cmd==='repair'?act(d,cmd,txt,true):'')+act(d,'auto',l.auto?'Freight auto':'Automate freight',cmd==='auto')+
  act(d,'service',d.maintenance?'Service auto':'Assign service',cmd==='service')+
  (['running','paused'].includes(d.status)?act(d,d.status==='running'?'pause':'resume',d.status==='running'?'Stop':'Restart'):'')
 const issue=d.issue==='kits'&&tripFor(o,d,'utility')?'Awaiting UT-01':fieldLabel(o,d)
 const show=before?'<p>'+hint+'</p><div class="rm-build">'+
  [['01','Solar + battery','19 kW'],['02','Ice drill','5 kW'],['03','Purifier','10 kW'],['04','Storage','240 L']].map(([i,t,n])=>'<div><small>'+i+'</small> '+t+'<b>'+n+'</b></div>').join('')+'</div>':
  '<div class="rm-meters">'+meter('Tank',Math.floor(stock(d,'water')),240,'L')+meter('Kits',stock(d,'kits'),12,'')+meter('Battery',Math.round(d.charge/d.size*100),100,'%')+meter('Filter',Math.ceil(d.health),100,'%')+
  '</div><div class="rm-fine">'+Math.round(d.deposit)+' kg ice left · '+sign(d.gen-d.kw)+' kW · '+l.litres+' L delivered</div>'+
  freight(o,d,'utility')+freight(o,d,'tanker')+
  '<p>'+(d.ticket?'Filter service · '+Math.floor(100*d.work)+'%':cmd==='repair'?hint:d.issue==='power'?'Check local charge. The plant restarts in sunlight.':cmd==='watch'?'Automatic trips collect 80 L. Select an active policy to switch it off.':hint)+'</p>'
 return '<div class="rm-top"><div><small>FIELD '+String(d.index+1).padStart(2,'0')+' &nbsp; / &nbsp; '+(o.sites[d.index].scanned?d.grade+'% ICE':'RADAR')+'</small><h3>'+safe(d.name)+'</h3></div>'+act(d,'watch','Watch')+'<button data-do="go.'+d.index+'">Drive</button></div>'+
  '<div class="rm-flag '+(d.issue?'warn':'')+'">'+safe(issue)+'</div>'+show+'<div class="rm-controls">'+buttons+'</div>'
}
function survey(o,g,X,Y,scale){
 if(!o.crew)return ''
 const buttons=[]
 g.save()
 g.font='bold 21px sans-serif';g.textAlign='center';g.textBaseline='middle'
 for(const p of seams(o)){
  const {speed,remaining}=ore(o,p)
  const known=o.geology?.scans.includes(p.i),ping=o.geology?.ping?.i===p.i
  const x=X(p),y=Y(p),color=!remaining?'#b7bdc8':p.kind==='miner'?'#81e1ff':'#ffd18b'
  g.setLineDash(known?[]:[5,5]);g.lineWidth=2;g.strokeStyle=color;g.fillStyle=color+'16'
  g.beginPath();g.arc(x,y,p.radius*scale,0,2*Math.PI);g.fill();g.stroke()
  g.fillStyle='#0b131d';g.beginPath();g.arc(x,y,15,0,2*Math.PI);g.fill()
  g.fillStyle=color;g.fillText(p.name.slice(-1),x,y+1)
  const label=!remaining?'dry':ping?o.noLink?'offline':Math.ceil(o.geology.ping.left)+' s':known?speed+'×':'?'
  buttons.push('<button data-do="prospect.goto'+p.i+'">'+p.name+' · '+label+'</button>')
 }
 g.restore()
 return '<div class="rm-line"><strong>Survey stakes</strong><span>'+(o.geology?.scans.length||0)+' / 8 sampled</span></div>'+
  '<div class="rm-fine">Find a stake. Sample by hand or scan with the relay to reach the rich layer.</div>'+
  '<div class="rm-controls">'+buttons.join('')+'</div>'
}
function hub(o,d){
 const p=o.region,tip=districtForecast(o)[0]
 return '<div class="rm-line"><strong>Hab 01</strong><b>'+o.parts+' kits</b><b>'+Math.floor(stock(p.hub,'water'))+' / '+hubCapacity(p)+' L</b><span>'+p.queue.length+' queued</span></div>'+
  '<div class="rm-controls"><span>Hab feed</span>'+[['crew','Crew'],['plant','Crew + plant'],['reserve','Hold feed']].map(([key,name])=>act(d,key,name,p.mode===key)).join('')+
  act(d,'priority',p.preference==='earth'?'Earth first':'Fields first')+'</div>'+
  (tip?'<div class="rm-alert">'+safe(tip.name)+' · '+safe(tip.reason)+(tip.until?' in ~'+timeLeft(tip.until):'')+'</div>':'')
}
function reserve(o,d,window){
 const p=o.region,w=p.watch
 if(!w?.active){
  const win=w?.wins>0
  return '<div class="rm-line"><strong>'+(win?'Three shadows secured':'Three shadows')+'</strong><b>'+(win?w.wins+' complete':'Hab 01')+'</b>'+
   '<span>'+act(d,'begin',win?'Run again':'Start run',p.received>=40,p.received<40)+'</span></div>'+
   '<span>'+(win?w.installed*40+' L installed · '+w.delivered.toFixed(1)+' kWh of heating saved. Free play continues.':
   (p.received<40?'Deliver a tanker load to unlock this run. ':'')+'Heat water before dusk and keep life support online for three crossings.')+'</span>'
 }
 const f=thermalStatus(p),now=w.dark&&w.counting?w.used:f.ready,limit=w.target
 const blocks=Array.from({length:5},(_,i)=>'<i class="'+(i<now?'ready ': '')+(i<limit?'due':'')+'"></i>').join('')
 const lead=w.dark?(w.counting?(now<limit?'Short by '+(limit-now)*40+' L':'Drawing '+w.relief.toFixed(1)+' kW of heat'):'Starts at dawn'):
  f.ready>=limit?'Ready for dusk':w.mode==='holdHeat'?'Heater held':f.time>window.left?'Too late this crossing · keep filling':
  f.short?'Bring '+f.short+' L before dusk':f.power<.01?'Waiting for power':'Heating · '+Math.ceil(f.time)+'s at full power'
 const next=f.next?'Next '+f.next*40+' L':'Final crossing'
 return '<div class="rm-line"><strong>'+w.name+'</strong><b>'+w.streak+' / 3 shadows</b><span>'+next+'</span></div>'+
 '<div class="rm-blocks" aria-hidden="true">'+blocks+'</div><div class="rm-readout"><b>'+Math.min(now,limit)*40+' / '+limit*40+' L</b>'+(now>limit?' + '+(now-limit)*40+' L banked':'')+' · '+lead+'</div>'+
 '<div class="rm-controls">'+[['target','Heat to target'],['bank','Bank 200 L'],['holdHeat','Hold heat']].map(([k,t])=>act(d,k,t,w.mode===k)).join('')+'</div>'+
 '<span>'+(w.report?safe(w.report)+' · ':'')+'40 L per cassette · 5 kW for 18s in daylight. Protect life support through dawn.</span>'
}
export function regionalLog(o,hint,tile){
 const p=o.region,w=p?.watch
 if(!p)return ''
 const entries=p.districts.filter(a=>a.status!=='unknown').map(d=>tile(safe(d.name),safe(label(d))+' · '+d.repairs+' filters changed','<b>'+p.lanes[d.id].litres+' L</b>')).join('')
 return hint('Industrial districts   /   '+p.received+' L delivered')+
  tile(w?.wins?'The Lunar Economy · '+w.wins+' complete':'Three shadows',w?
   (w.active?safe(w.name)+' · '+w.streak+' of 3 shadows. ':'')+w.installed*40+' L installed · '+w.delivered.toFixed(2)+' kWh supplied. '+safe(w.report):
   'Map a field, build a district and send WT-01 home with water. Start a run on the Map.','<b>'+(w?.best||0)+' / 3 best</b>')+entries
}
export function mapLayout(){
 return '<div class="rm-body"><div><div class="rm-plot"><canvas id="surveyMap" width="834" height="680" aria-label="Survey field, live vehicle positions"></canvas><div id="rmPins"></div></div><div id="rmHub"></div></div><section><div id="rmSite"></div><div id="rmFeedback" role="status"></div><div id="rmRun"></div></section></div>'
}
// Only replace a subtree when a control changes. In particular, updating a
// clock must never swallow pointer-up, keyboard focus or a screen reader.
export function patch(el,html){
 if(el._render===html)return
 el._render=html
 const t=document.createElement('template')
 t.innerHTML=html
 function reconcile(a,b){
  if(a.nodeType===3){if(a.data!==b.data)a.data=b.data;return}
  for(const k of [...a.attributes])if(!b.hasAttribute(k.name))a.removeAttribute(k.name)
  for(const k of b.attributes)if(a.getAttribute(k.name)!==k.value)a.setAttribute(k.name,k.value)
  children(a,b)
 }
 function children(a,b){
  while(a.childNodes.length>b.childNodes.length)a.lastChild.remove()
  for(const [i,y] of b.childNodes.entries()){
   const x=a.childNodes[i]
   if(!x)a.append(y.cloneNode(true))
   else if(x.nodeName!==y.nodeName||x.dataset?.do!==y.dataset?.do)x.replaceWith(y.cloneNode(true))
   else reconcile(x,y)
  }
 }
 children(el,t.content)
}
function prospectInfo(o,rover,index){
 const f=o.sites[index],c=conditions(o,f.x,f.z),{site,layer}=o.moon
 const kind=site==='apollo-17'?'drill':'miner',probe=assay(o,f.x,f.z,kind)
 const delta=elevation(site,f.x,f.z,layer)-elevation(site,0,0,layer)
 const range=Math.round(Math.hypot(rover.x-f.x,rover.z-f.z))
 const light=c.dark>.98?'Headlights needed':Math.round(c.lit*100)+'% sunlight'
 const hint=probe.drilled?'Core confirmed. Place a '+(kind==='drill'?'regolith drill':'harvester')+' near the marker.':
  probe.surveyed?'Drill a core to check the grade before building.':'Take the Cruiser to the marker to survey the ground.'
 return '<div class="rm-top"><div><small>PROSPECT 0'+(index+1)+' &nbsp; / &nbsp; '+range+' m</small><h3>'+safe(f.name)+'</h3></div></div>'+
  '<div class="rm-flag">'+safe(assayText(o,f.x,f.z,kind))+'</div>'+
  '<div class="rm-line"><strong>'+c.terrain+'</strong><b>'+Math.round(c.kelvin-273.15)+' °C</b></div>'+
  '<div class="rm-fine">'+sign(delta)+' m from camp elevation · '+light+'</div>'+
  '<p>'+hint+'</p><div class="rm-controls"><button data-do="go.'+index+'" class="primary">Drive</button>'+
  '<button data-do="locateSite.'+index+'">Mark</button><button data-do="go.-1">Drive home</button></div>'
}
export function drawMap(o,ui,chart,rover,goal,paused,clock,window){
 const $=id=>document.getElementById(id),c=$('surveyMap')
 if(!c||!o.region)return
 const p=o.region,d=p.districts[ui.index]||p.districts[0]
 chart(c,o,rover,goal,true,true)
 const g=c.getContext('2d'),w=c.width,h=c.height,s=fieldScale(o,w,h)
 const X=a=>w/2+a.x*s,Y=a=>h/2+(a.z-10)*s
 const assays=o.moon?'':survey(o,g,X,Y,s)
 for(const v of Object.values(o.motors.units)){
  if(!owns(o,v.kind))continue
  if(!v.trip&&!v.pod)continue
  const dest=v.leg==='district'?v.trip:v.leg==='north'?{x:135,z:-126}:p.hub
  g.save();g.strokeStyle=g.fillStyle=v.kind==='tanker'?'#77e7ff':'#ffbb5a'
  g.lineWidth=3;g.beginPath();g.moveTo(X(v),Y(v))
  for(const a of v.path.slice(v.legIndex))g.lineTo(X(a),Y(a))
  g.lineTo(X(dest),Y(dest));g.setLineDash([7,5]);g.stroke()
  g.translate(X(v),Y(v));g.rotate(-v.yaw);g.fillRect(-8,-5,17,10);g.fillRect(10,-4,4,8);g.restore()
 }
 patch($('rmPins'),p.districts.map(a=>{
  const pt=o.sites[a.index]
  let x=X(pt)*100/w,y=Y(pt)*100/h
  if(o.moon){
   // Three prospects share one small patch on a 2.4 km chart. Keep
   // their geodetic pins true and link to distinct hit targets.
   const column=pt.x<0?3:97
   const row=pt.x<0?20:pt.z<0?14:pt.z>50?86:50
   g.strokeStyle=a===d?'#ffbe5b':'#b7d2e0ab';g.lineWidth=2
   g.beginPath();g.moveTo(X(pt),Y(pt));g.lineTo(column*w/100,row*h/100);g.stroke()
   x=column;y=row
  }
  const offset=o.moon?(x>50?'-100%':'0')+',-50%':(x>69?'-93%':x<30?'-12%':'-50%')+','+(y>75?'-118%':'17%')
  const grade=o.moon&&assay(o,pt.x,pt.z,o.moon.site==='apollo-17'?'drill':'miner')
  const status=!grade?fieldLabel(o,a):grade.drilled?'Core '+grade.grade+'%':grade.surveyed?grade.low+'–'+grade.high+'%':'Unsurveyed'
  return '<button class="rm-pin '+(a.issue?'warn':'')+'" aria-pressed="'+(a===d)+'" data-do="field.'+a.index+'.select" style="left:'+x+'%;top:'+y+'%;transform:translate('+offset+')"><b>'+safe(o.moon?pt.name:a.name)+'</b><span>'+safe(status)+'</span></button>'
 }).join(''))
 if(o.moon){
  const sky=conditions(o,rover.x,rover.z)
  patch($('rmSite'),prospectInfo(o,rover,d.index));patch($('rmRun'),'')
  patch($('rmHub'),'<div class="rm-fine">North up · 250 m grid · '+safe(o.sites[o.moon.target]?.name||'Base camp')+' marked</div>')
  $('rmFeedback').textContent=ui.message||''
  $('rmClock').textContent=(paused?'Paused':'Live')+' · '+clock+'   /   '+Math.round(sky.lit*100)+'% sun at rover'
  return
 }
 patch($('rmSite'),detail(o,d));patch($('rmHub'),hub(o,d)+assays);patch($('rmRun'),reserve(o,d,window))
 $('rmFeedback').textContent=ui.message||(!o.noLink?'':'Relay offline · reconnect in Lines')
 $('rmClock').textContent=(paused?'Paused':'Live')+' · '+clock+'   /   '+(window.phase?'Sunrise':'Shadow')+' in '+timeLeft(window.left)
}
