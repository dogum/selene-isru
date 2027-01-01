import {displayKey,movementKeys,controllerActive} from './controls-profile.js'
import {orbitChart} from './orbit-chart.js'
import {flightPatch} from './launch-light.js'
import {spec,bill,predict,flightRate,setStick} from './flight.js'
import {yard,editable,shipOrder,proof,padById,aimPoint,launchGate} from './spaceport.js'
import {billText,itemName,qty} from './recipes.js'
import {stationAction} from './stations.js'
import {patch} from './region-map.js'
import {powered,links,editLink} from './flow.js'

const btn=(key,label,hot=false)=>'<button type="button" data-flight="'+key+'"'+(hot?' class="primary"':'')+'>'+label+'</button>'
const row=(...list)=>'<div class="fl-row">'+list.join('')+'</div>'
const tag=text=>'<small class="fl-label">'+text+'</small>'
function slider(label,key,q,min,max,unit='',step=1){
 return '<label class="fl-range"><span>'+label+'</span><input type="range" aria-label="'+label+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+q+'" data-stick="'+key+'"><b>'+q+unit+'</b></label>'
}
const stats=(...figures)=>'<div class="fl-metrics">'+figures.map(([k,q])=>'<div>'+tag(k)+'<strong>'+q+'</strong></div>').join('')+'</div>'
const km=m=>m>=1e10?'Escape':m<-1?'Below ground':(Math.max(0,m)/1000).toFixed(2)+' km'
const small=q=>(Math.round(q*10)/10||0).toLocaleString('en-US')
const escaped=str=>String(str||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const padName=b=>'LP '+b.id.slice(1).padStart(2,'0')
const fuelGauge=(n,max)=>'<div class="fl-track"><i style="width:'+Math.max(0,Math.min(n/max*100,100)).toFixed(2)+'%"></i></div>'
const ledger=(b,d,s)=>'<div class="fl-list">'+Object.entries(bill(d)).map(([k,n])=>{
 const q=s.progress&&!s.practice?n:(b.storage[k]||0)+(s.truck?.load[k]||0)
 return '<div '+(q>=n-1e-6?'class="supplied"':'')+'><span>'+itemName(k)+'</span><b>'+small(q)+' / '+qty(k,n)+'</b></div>'
}).join('')+'</div>'
const axes=p=>small(Math.abs(p.x))+' m '+(p.x<0?'W':'E')+' · '+small(Math.abs(p.z))+' m '+(p.z<0?'N':'S')
const projected=p=>'<p'+(p.hazard?' class="fl-bad"':'')+'>'+axes(p)+' · '+(p.pad?'Landing deck':small(p.slope)+'° slope')+(p.hazard?' · '+escaped(p.hazard):'')+'</p>'
const padAim=(o,b)=>slider('East / west','target',b.ship.target,-360,360,' m',1)+
 slider('South / north','targetZ',b.ship.targetZ||0,-360,360,' m',1)+projected(aimPoint(o,b))+
 '<p>Positive is east or south. Centre both axes to use the pad. Hold '+movementKeys()+' on final to move the landing point.</p>'
const landing=(a,o,b)=>tag('Low '+km(a.flight.peri)+' · high '+km(a.flight.apo))+
 (!predict(a.design).canLand||a.flight.fuel+1<predict(a.design).reserve?
 '<p class="fl-bad">Return at risk. '+(!a.design.legs?'No legs.':'Check braking fuel.')+(a.practice?' Try it here without risking the ship.':' Transfer in orbit to keep the ship in service.')+'</p>':'')+
 (o.moon?padAim(o,b):slider('Touchdown','target',a.target,-180,180,' m',5)+
 '<p>Along the flight path from the pad. Negative is west. Zero brings you back to the pad.</p>')+
 row(a.design.guidance||a.practice?btn('land.assist','Brake & land',true):'',btn('land.manual','Manual return'))
const choose=(key,name,on)=>btn('change.'+key+'.'+Number(!on),(on?'✓ ':'＋ ')+name,on)
export function designer(o,b){
 const gate=launchGate(o)
 const a=yard(o,b),d=a.design,f=a.flight,s=spec(d),r=predict(d),stamp=proof(o,d)
 const orbit=r.outcome==='orbit',ready=a.progress===1&&!a.flight&&a.countdown==null
 let html='<section class="fl-design" data-port="'+b.id+'">'
 html+=stats(['Lift / weight',s.twr.toFixed(2)+'×'],['Delta-v',(s.dv/1000).toFixed(2)+' km/s'],['Wet mass',small(s.wet)+' kg'])
 html+='<div class="fl-advice '+(orbit?'':'fl-bad')+'">'+tag(orbit?r.canLand?'Orbit + return':'Orbit only':'Check the stack')+'<div>'+escaped(r.why)+'</div></div>'
 if(gate)html+='<p class="fl-note">'+escaped(gate)+'. You can rehearse now.</p>'
 if(editable(a)){
  html+=row(btn('plan.scout','Probe'),btn('plan.lark','Crew'),btn('plan.return','Round trip'),btn('plan.trial','9 kg test'))
  html+=slider('Stages','stages',d.stages,1,2)+slider('Engines','engines',d.engines,d.stages,4)+slider('Tanks','tanks',d.tanks,2*d.stages,12)+slider('Propellant','fuel',d.fuel,1,s.capacity,' kg')+slider('Alloy cargo','cargo',d.cargo,0,10,' ×20')
  html+=row(choose('legs','Legs',d.legs),choose('guidance','Guidance',d.guidance),choose('cabin','Cabin',d.cabin))
  html+=row(tag('Mount'),...['Left','Centred','Right'].map((name,i)=>btn('change.offset.'+(i-1),name,d.offset===i-1)))
  html+=row(btn('practice.manual','Fly manually'))
  html+='<p>Rehearsals risk nothing. A real uncrewed flight proves this exact stack'+(d.cabin?' with 90 kg of ballast':'')+'.</p>'
 }else if(f||a.countdown!=null){
  html+=row(btn('watch','Follow flight',true),a.practice?btn('clear','End rehearsal'):a.countdown!=null?btn('abort','Hold count'):'')
  if(f){
   html+='<p>'+escaped(f.why||f.cue.text)+'</p>'
   if(f.phase==='orbit')html+=landing(a,o,b)+(!a.practice?row(btn('release','Transfer to orbital service')):'')
   if(!a.practice&&['failed','landed'].includes(f.phase))html+=row(btn('reclaim',a.wreck?'Recover '+a.wreck.salvage+' ingots':'Clear pad',true))
  }
 }else if(ready){
  if(a.stand)html+=tag('Static fire · '+Math.ceil(a.stand)+' s')
  else{
   if(!gate&&d.cabin&&stamp>=0&&d.guidance)html+=row(btn('launch.crew','Launch with crew',true))
   if(!gate)html+=row(d.guidance?btn('launch.proof',stamp<0?'Fly with director':'Fly uncrewed',stamp<0):'',btn('launch.manual','Fly manually'))
   html+=row(btn('fire','Test stand · 5 s'),btn('return','Unstack'))
   html+='<p>Stand feed needs '+(5*s.thrust/(s.isp*9.80665)).toFixed(2)+' kg extra at the pad. The flight tanks stay full.</p>'
  }
 }else{
  html+=tag(a.returning?'Recalling tender':a.order?'Parts order':'Stacking · '+Math.round(a.progress*100)+'%')+fuelGauge(a.progress,1)
  if(a.order)html+=row(!a.dispatch?btn('dispatch','Call tender',true):'',btn('cancel','Cancel order'))
 }
 if(!powered(o,b.id))html+='<p class="fl-bad">No power · connect the pad to the grid.</p>'
 if(a.note&&!f)html+='<p class="fl-note">'+escaped(a.note)+'</p>'
 if(a.truck&&a.note.startsWith('Smelt ingots')){
  const q=o.quarry,l=links(o).find(v=>v.from==='cut'&&v.item==='metal'&&!v.paused)
  if(q)html+=row(!q.bank&&!q.job&&!q.atMill&&!q.bed?btn('mill.recut','Extend · 3 kits'):'',
   q.recipe!=='smelt'?btn('mill.recipe','Choose alloy'):'',!q.auto&&q.loads?btn('mill.mill','Repeat cut'):'',
   l?btn('pausebelt.'+l.id,'Pause mill belt'):'')+'<p>Leave alloy at the mill for pickup. Restart any paused belt from its card.</p>'
  else html+='<p>Build a smelting line or open West cut.</p>'
 }
 if(a.truck)html+='<p>On truck · '+(billText(a.truck.load)||'empty')+'</p>'
 if(!gate&&!a.practice&&!a.crew&&d.guidance&&stamp>=0)html+=row(btn('repeat.lines',a.repeat?'Stop repeat':'Repeat · lines',a.repeat),a.repeat?'':btn('repeat.truck','Repeat · tender'),!a.repeat&&r.canLand?btn('repeat.return','Fly & return'):a.shuttle&&a.repeat?tag('Returns here'):'')
 if(stamp>=0)html+=tag('✓ Flight proven · blueprint '+(stamp+1))
 html+='<details><summary>Flight numbers</summary><p>'+small(s.dry)+' kg dry · '+s.thrust+' N · '+s.isp+' s Isp · '+small(s.thrust/(9.80665*s.isp))+' kg/s. '+(orbit?'Low point '+km(r.peri)+' · high point '+km(r.apo)+' · '+small(r.reserve)+' kg left.':'')+' Forecast assumes the director flies from tower clearance. Manual inputs and delayed turns cost fuel.</p></details>'
 if(editable(a)){
  if(b.storage.rocket>=1)html+=row(btn('strip','Separate stand article'))
  html+=tag('Build here · '+padName(b))+(gate?'':row(btn('stack.lines','Feed by belt & pipe')))
  if(o.growth)html+='<p>Supply this pad with belts and a fuel pipe, or send the tender for finished goods. It brings one part or up to 72 kg of propellant per trip. Leave a clear lane for pickups.</p>'
  else html+='<p>Wire this pad. Supply parts by belt and fuel by pipe, or let the tender visit your stores, lab, mill, cells and refinery. It uses district water and delivers research samples.</p>'
 }
 html+=ledger(b,d,a)
 if(editable(a))html+='<div class="fl-sticky">'+row(btn('practice.assist','Rehearse'),gate?'':btn('stack.truck',o.growth?'Collect with tender':'Order with tender',true))+'</div>'
 if(d.cargo)html+='<p>Transfer in orbit to trade each ingot for a control unit and a seal. Delivery takes 90 seconds.</p>'
 if(editable(a)&&o.space.proofs.length)html+=tag('Proven blueprints')+row(...o.space.proofs.map((v,i)=>btn('plan.'+i,'#'+(i+1)+' · '+v.fuel+' kg'+(v.cabin?' · cabin':''))))
 return html+'</section>'
}
// Use the flight that earned the record, even if another pad flies later.
// The patch stays over the sky, leaving the ship and the controls in view.
function achievement(o,b){
 const {flight:f,crew}=b.ship
 const colony=o.growth?.name||o.moon?.settlement||(o.visit?'Meridian':'Selene')
 const title=f.orbitNumber===1?'First orbit':crew?'Crew in orbit':'Orbit confirmed'
 const from=escaped(colony)+' &nbsp;/&nbsp; '+padName(b)
 const record='T+'+f.inserted.toFixed(1)+' s &nbsp;·&nbsp; '+f.spent.toFixed(1)+' kg burned'
 return '<aside class="fl-insertion" role="status">'+
  '<svg viewBox="0 0 90 90" aria-hidden="true" fill="none">'+
  '<circle cx="45" cy="45" r="40" stroke="#abcce27d" stroke-dasharray="1 4.236"/>'+
  '<circle cx="45" cy="45" r="26" fill="#122032" stroke="#89cde4"/>'+
  '<path fill="#34546a" d="M31 23a26 26 0 1 0 35 37A29 29 0 0 1 31 23"/>'+flightPatch(o,b)+
  '<ellipse cx="45" cy="45" rx="46" ry="14" transform="rotate(-34 45 45)" stroke="#ffbe59" stroke-width="2" pathLength="1"/>'+
  '<circle cx="82" cy="19" r="4" fill="#ffbe59"/><path d="M44 34v14m-7-7h14" stroke="#fff" stroke-width="1.5"/></svg>'+
  '<div>'+tag(from)+'<strong>'+title+'</strong><span>'+record+'</span>'+
  (crew?'<span>“See those lights? We made those.”</span>':'')+'</div></aside>'
}
export function overlay(o,b,mode,chart=true,approach=false){
 const a=b.ship,f=a.flight,phase=f?.phase,active=phase==='ascent'||phase==='descent',waiting=a.countdown!=null
 const camera=row(...['chase','cab','pad','hab','base'].map((k,i)=>btn('view.'+k,['Chase','Cab','Pad','Hab','Base'][i],mode===k)),btn('deck','Designer'),btn('exit','Leave feed'),a.practice&&active?btn('clear','End rehearsal'):'')
 const label=(a.practice?'SIM  /  ':a.crew?'CREW  /  ':'FLIGHT  /  ')+padName(b)
 let title=waiting?'T − '+String(Math.ceil(a.countdown)).padStart(2,'0'):!f?'Pad clear':phase==='orbit'?a.crew?'We made orbit':'Orbit confirmed':phase==='failed'?'Signal lost':phase==='landed'?'Contact':f.coast>0?'Coast':phase==='ascent'?'Ascent':'Approach'
 if(f?.reason==='heavy')title='Still here'
 const voice=waiting?(a.countdown>4?'“All stations green. See you on the other side.”':'Ignition sequence started.'):active&&f.slew&&f.alt>=25?'Tower clear. Turn east now to build sideways speed.':f?.coast>0?'Brake in '+Math.ceil(f.coast)+' flight seconds.':phase==='orbit'&&a.crew?'“See those lights? We made those.”':f?.why||f?.cue.text||''
 let controls=''
 if(waiting)controls=row(btn('abort','Hold count'))
 if(active){
  if(f.slew)controls+=row(btn('fly.auto',f.alt<25?'Hold vertical · turn at 25 m':displayKey('Space','flight')+'  ·  Turn east now',true))
  controls+=row(btn('fly.manual','Manual',!f.auto),!f.slew&&(a.design.guidance||a.practice)?btn('fly.auto','Track cue',f.auto):'',tag('Cue '+Math.round(f.cue.pitch)+'° · '+Math.round(f.cue.throttle*100)+'%'))
  const final=!!o.moon&&phase==='descent'&&!f.coast&&f.alt<1200
  if(final){
   if(f.preview)controls+=projected(f.preview)+tag('Contact in '+small(f.preview.eta)+' s · '+small(f.preview.vy)+' m/s vertical')
   if(f.auto)controls+=tag(movementKeys()+' · move touchdown · release to hold')+row(...['a','w','s','d'].map((k,i)=>
    '<button type="button" data-nudge="'+k+'" style="touch-action:none">'+['← West','↑ North','↓ South','→ East'][i]+'</button>'))
  }
  if(!f.auto){
   const pair=(a,b)=>displayKey(a,'flight')+' / '+displayKey(b,'flight')
   controls+=tag((controllerActive?'Left stick · pitch & throttle':pair('A','D')+' pitch · '+pair('W','S')+' throttle')+(final?' · '+pair('Q','E')+' bank':''))+
   slider('Pitch','pitch',Math.round(f.commandPitch??f.pitch),-90,270,'°')+
   (final?slider('Bank','roll',Math.round(f.commandRoll??f.roll??0),-35,35,'°'):'')+
   slider('Throttle','throttle',Math.round(f.throttle*100),0,100,'%')
  }
 }else if(f){
  if(phase==='orbit'){
   const home=!!a.design.legs&&predict(a.design).canLand
   if(approach)controls+=landing(a,o,b)
   else if(!a.practice&&!a.crew)controls+=tag(!a.design.legs?'Orbital service · No landing legs':home?'Return available':'Check braking fuel before return')
   controls+=row(btn('approach',approach?'Close approach':'Plan return',!approach&&(home||a.practice||a.crew)),
    !a.practice?btn('release','Transfer to orbit & clear pad',!approach&&!home&&!a.crew):'')
  }
  if(a.practice)controls+=row(btn('clear','Back to designer',true))
  else if(phase!=='orbit')controls+=row(btn('reclaim',a.wreck?'Salvage '+a.wreck.salvage+' ingots':'Recover stack',true))
 }
 const eyes=phase==='orbit'&&f.orbitNumber&&f.inserted!=null&&mode!=='base'?
  achievement(o,b):'<div class="fl-eyes">'+tag(label)+'<strong>'+title+'</strong><span>'+escaped(voice)+'</span></div>'
 return eyes+'<div class="fl-panel">'+
 (f?stats([phase==='descent'&&f.alt<1200?'Clearance':'Altitude',f.alt<1200?small(f.agl??f.alt)+' m':km(f.alt)],['Vertical',small(f.vy)+' m/s'],[phase==='descent'&&f.alt<1200?'Drift':'East',small(phase==='descent'&&f.alt<1200?Math.hypot(f.vx,f.vz||0):f.vx)+' m/s'])+fuelGauge(f.fuel,a.design.fuel)+row(tag('Fuel '+small(f.fuel)+' kg'),tag('S'+f.stage+' · '+Math.round(f.pitch)+'° / '+Math.round(f.throttle*100)+'%'),tag('T+'+Math.floor(f.t)+' · '+(active?Math.round(flightRate(f)):1)+'×')):'')+
 controls+camera+'</div>'+
 (f&&mode!=='base'?'<div class="fl-course'+(chart?'':' fl-folded')+'">'+
  '<button type="button" data-flight="map" aria-expanded="'+chart+'"><span>Flight path</span><span>M &nbsp; '+(chart?'−':'+')+'</span></button>'+
  (chart?orbitChart(f):'')+'</div>':'')
}
export function flightConsole({modal,panel,show,close,cam,state,audio,notify,write}){
 let id='',view='',heard='',mark=-1,lastFrame=-1,seen,heat=0
 let chart=!window.matchMedia?.('(max-height:560px), (max-width:650px)')?.matches
 const held=new Set(),touches=new Map()
 let activeStick,planning
 function signal(){
  if(!activeStick)return
  const q=k=>Number(held.has(k)||Array.from(touches.values()).includes(k))
  setStick(activeStick,q('d')-q('a'),q('s')-q('w'),q('e')-q('q'))
 }
 function release(){
  setStick(activeStick);held.clear();touches.clear();activeStick=null
 }
 window.addEventListener('keyup',e=>{if(held.delete(e.key.toLowerCase()))signal()})
 window.addEventListener('blur',release)
 document.addEventListener('visibilitychange',()=>{if(document.hidden)release()})
 const hud=document.createElement('section')
 hud.id='flightHUD';hud.hidden=true;document.body.append(hud)
 function exit(){
  release()
  view='';hud.hidden=true;document.body.classList.remove('fl-watch','fl-blueprint')
  if(!modal.open)cam.locked=false
 }
 function watch(mode){
  release()
  close();view=mode;cam.locked=mode!=='base';hud.hidden=false
 }
 function syncRanges(el){
  for(const slider of el.querySelectorAll('[data-stick]'))if(slider.value!==slider.defaultValue)slider.value=slider.defaultValue
 }
 function deck(key){
  const o=state()?.o,b=padById(o,key)
  if(!b)return
  if(view)exit()
  id=b.id
  show('Spaceport   /   '+padName(b),'Ship designer',designer(o,b),'ship.'+id)
  syncRanges(panel)
 }
 const live=()=>modal.open&&panel.querySelector('.fl-design')?.dataset.port===id
 function input(cmd){
  const o=state()?.o,b=padById(o,id)
  if(!b||!b.ship)return
  const [op,k,v]=cmd.split('.')
  if(op==='fly'&&k==='auto'&&b.ship.flight?.slew&&b.ship.flight.alt<25)return
  if(op==='fly')release()
  if(op==='approach'){planning=b.ship.flight===planning?null:b.ship.flight;lastFrame=-1;return}
  if(op==='map'){chart=!chart;lastFrame=-1;return}
  if(op==='exit')return exit()
  if(op==='view')return watch(k)
  if(op==='deck')return deck(id)
  if(op==='watch')return watch('chase')
  let msg
  if(op==='mill'&&['recut','recipe','mill'].includes(k)){
   msg=stationAction(state(),'site:'+k+(k==='mill'?':repeat':k==='recipe'?':smelt':''),cam)
  }else if(op==='pausebelt'){
   const l=links(o).find(v=>v.id===k&&v.from==='cut'&&v.item==='metal')
   if(l&&!l.paused)msg=editLink(o,l.id,'toggle')||'Mill belt paused'
  }else msg=shipOrder(o,id,op,k,v)
  if(msg)notify(msg)
  const a=b.ship
  if(['practice','launch'].includes(op)&&a.countdown!=null||op==='land'&&a.flight?.phase==='descent')watch('chase')
  else if(['reclaim','clear','abort','release'].includes(op)&&!a.flight&&a.countdown==null)deck(id)
  else if(live())deck(id)
  if(!['fly','change','target'].includes(op))write()
  lastFrame=-1
 }
 for(const el of [hud,panel]){
  el.addEventListener('click',e=>{
   const c=e.target.closest('[data-flight]')
   if(c&&el.contains(c))input(c.dataset.flight)
  })
  el.addEventListener('input',e=>{
   const k=e.target.dataset.stick
   if(k)input((k==='target'?'target.x':k==='targetZ'?'target.z':k==='pitch'||k==='roll'||k==='throttle'?'fly.'+k:'change.'+k)+'.'+e.target.value)
  })
 }
 function engage(f,k,touch){
  if(!f||!['descent','ascent'].includes(f.phase))return
  const divert=f.auto&&f.phase==='descent'&&state().o.moon&&!f.coast&&f.alt<1200
  if(divert&&!f.divert)input('fly.divert')
  else if(!divert&&f.auto)input('fly.manual')
  if(activeStick!==f){release();activeStick=f}
  if(touch!==undefined)touches.set(touch,k)
  else held.add(k)
  signal()
 }
 hud.addEventListener('pointerdown',e=>{
  const key=e.target.closest('[data-nudge]')?.dataset.nudge
  if(!key)return
  e.preventDefault();hud.setPointerCapture(e.pointerId)
  engage(padById(state().o,id)?.ship?.flight,key,e.pointerId)
 })
 for(const name of ['pointerup','pointercancel','lostpointercapture'])hud.addEventListener(name,e=>{
  if(touches.delete(e.pointerId))signal()
 })
 function tick(now){
  const o=state()?.o,b=padById(o,id),a=b?.ship
  if(activeStick&&(activeStick!==a?.flight||!['descent','ascent'].includes(activeStick.phase)))release()
  if(seen!==o){seen=o;mark=o?.space?.reports||0;if(view)exit()}
  if(view&&(!a||!a.flight&&a.countdown==null||modal.open))exit()
  const aiming=!!(a&&live())
  document.body.classList.toggle('fl-watch',!!view&&view!=='base')
  document.body.classList.toggle('fl-blueprint',aiming)
  if(planning&&(!view||planning!==a?.flight||planning.phase!=='orbit'))planning=null
  if(view&&now-lastFrame>.05){
   patch(hud,overlay(o,b,view,chart,!!planning));syncRanges(hud);lastFrame=now
  }
  if(!a){heat=0;return}
  const f=a.flight,sound=a.countdown!=null?Math.ceil(a.countdown):f?.phase||''
  if(sound!==heard){heard=sound
   if(sound)audio.event(typeof sound==='number'?'count':sound==='ascent'?'ignite':sound==='orbit'?'win':sound==='landed'?'touchdown':sound==='failed'?'impact':'select')
  }
  heat=a.stand?1:f?.throttle||0
  if(o.space.last&&mark!==o.space.reports){
   mark=o.space.reports
   notify(o.space.last.title+' · '+o.space.last.body,4);write()
  }
 }
 function key(e){
  if(!view||modal.open)return false
  if(view==='base'){if(e.key==='Escape'){exit();return true}return false}
  const k=e.key.toLowerCase(),f=padById(state().o,id)?.ship?.flight
  if(e.ctrlKey||e.metaKey||e.altKey||k==='p'||k==='tab'||k==='enter')return false
  if(k==='escape')exit()
  else if(k==='m'&&!e.repeat)input('map')
  else if(k==='c'&&!e.repeat)watch(view==='cab'?'pad':view==='pad'?'hab':view==='hab'?'chase':'cab')
  else if(k===' '&&f&&!e.repeat)input('fly.auto')
  else if(f&&!e.repeat&&(['a','d','w','s'].includes(k)||
   !f.auto&&f.phase==='descent'&&f.alt<1200&&['q','e'].includes(k)))engage(f,k)
  return true
 }
 return {tick,key,deck,exit,release,get locked(){return !!view&&view!=='base'},get id(){return id},get heat(){return heat},get mode(){return live()?'design':view==='base'?'':view}}
}
