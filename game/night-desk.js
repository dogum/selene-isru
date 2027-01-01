import {passage,severity,modes} from './season.js'
import {gridReport,priorityOf} from './island-power.js'
import {hab,cabinLoad,minutes,wear,hotCapacity} from './winter.js'
import {allBuildings,catalogue} from './layout.js'
import {links,roomFor} from './flow.js'
import {stormForecast,stormPanel} from './storms.js'
import {insulation} from './masonry.js'

const dec=x=>(x||0).toFixed(1)
const pct=x=>Math.round(x*100)+'%'
const btn=(id,name,on=false)=>'<button data-do="'+id+'"'+(on?' aria-pressed="true"':'')+'>'+name+'</button>'
const row=content=>'<div class="nw-row">'+content+'</div>'
const card=(name,body,extra='')=>'<article class="nw-card '+extra+'"><h3>'+name+'</h3>'+body+'</article>'
const name=b=>(catalogue[b.kind]?.name||b.kind)+' '+b.id
const visit=b=>btn('locate.unit'+b.id,'Find')
const meter=(x,amber=false)=>'<span class="nw-meter"><i style="width:'+pct(Math.min(1,x))+'"'+(amber?' class="nw-caution"':'')+'></i></span>'
const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
const tabs={calendar:'Calendar',power:'Grids',heat:'Heat',weather:'Storms & dust',care:'Service'}
const choices={off:'Off',calm:'Gentle',standard:'Standard',severe:'Severe'}
const difficulty=o=>'<div class="nw-mode"><b>Night difficulty</b>'+row(Object.keys(modes).map(id=>btn('winter.mode.'+id,choices[id],id===(o.winter?.mode||'off'))).join(''))+
 '<small>Gentle slows cooling, wear and dust. Severe accelerates them. Off restores the ordinary sun cycle and suspends hazards. Wires still matter.</small></div>'
// Use the actual finite water outlet to estimate how long each fuel cell
// can run. Quote the best case for vital loads, never combine islands.
export function heatBudget(o,g,seconds){
 let demand=0,steady=0,fuel=0,bank=0,houses=0,discharge=0,peak=0
 for(const b of g.nodes){
  if(b.off||b.gridOff)continue
  if(b.kind==='reactor')steady+=b.kw||0
  if(b.kind==='battery'||b.kind==='tower')discharge+=12
  if(b.kind==='cell'&&o.cell?.mode!=='off'){
   fuel+=Math.min(6*seconds/60,Math.min(b.storage.propellant||0,roomFor(o,b.id,'water'))*16/9)
   discharge+=b.available||0
  }
  if(hab(b)){
   const power=cabinLoad(o,b)
   demand+=power;houses++
   const heat=b.holdHeat?0:Math.min(b.hot||0,(power-.30)*seconds/60)
   bank+=heat;peak+=power-(heat>0?power-.30:0)
  }else if(priorityOf(b)==='vital'){
   // Mobile charging and loop charging do not draw from reserve. Price
   // a selected heater even when it is idle in the daylight reading.
   const load=Math.max(0,(b.gridAsk||0)-(b.gridFlex||0))+(b.trace&&!o.shadow&&!b.chill&&!b.tracing ? .35 : 0)
   demand+=load;peak+=load
  }
 }
 const need=Math.max(0,(demand-steady)*seconds/60-bank),have=g.stored+fuel
 return {houses,bank,demand,have,need,steady,gap:Math.max(0,need-have),peakGap:Math.max(0,peak-steady-discharge)}
}
function forecast(o,inspect){
 const w=o.winter,p=passage(o)||w.forecast[0],time=o.t
 if(!p)return difficulty(o)
 const events=w.forecast.filter(a=>a.end>time),sun=events[0]
 if(!sun)return difficulty(o)
 const dark=time>=sun.start,span=Math.max(900,events.at(-1).end-time+90),f=stormForecast(o)
 const start=x=>Math.max(0,(x-time)/span*100)
 const bar=(x,y,c)=>'<i class="'+c+'" style="left:'+start(x)+'%;width:'+(start(y)-start(x))+'%"></i>'
 let flares=''
 for(let i=f.start;i<time+span;i+=1680)flares+=bar(i,Math.min(time+span,i+f.end-f.start),'nw-flare')
 const axis='<div class="nw-axis">'+Array.from({length:5},(_,i)=>'<span>'+(i?'+'+minutes(i*span/4):'Now')+'</span>').join('')+'</div>'
 const duration=dark?sun.end-time:sun.end-sun.start
 const selected=events.find(p=>Math.round(p.start*100)===inspect)||sun
 const remaining=selected.end-Math.max(selected.start,time)
 const rows=events.map((p,i)=>{
  const gap=p.start-(i?events[i-1].end:time)
  return '<button class="nw-window" data-do="winter.inspect.'+Math.round(p.start*100)+'" aria-pressed="'+(selected===p)+'"><strong>'+esc(p.name)+'</strong><span>'+(gap<0?'Now':i?minutes(gap)+' to charge':'In '+minutes(gap))+'</span><b>'+minutes(p.end-p.start)+'</b></button>'
 }).join('')
 const heading='<div class="nw-hero"><div><small>'+(dark?'Next sunrise':'Next shadow')+'</small><strong>'+minutes(dark?duration:sun.start-time)+'</strong></div><div><small>Darkness</small><strong>'+minutes(sun.end-sun.start)+'</strong></div><div><small>Warm crossings</small><strong>'+w.clean+' / '+w.nights+'</strong></div></div>'
 const sky='<div class="nw-sky" aria-label="Forecast from now">'+events.map(p=>bar(p.start,p.end,'nw-dark')).join('')+flares+'</div>'+axis+
 '<p class="nw-key"><span>Sunlight</span><span>Shadow</span><span>Tern hold</span></p>'
 const risks=gridReport(o).map(g=>{
  const q=heatBudget(o,g,remaining)
  if(!q.houses)return ''
  const verdict=!g.enabled?'Isolated':q.peakGap>.01?'Short '+dec(q.peakGap)+' kW':q.gap>.01?'Short '+dec(q.gap)+' kWh':g.nightReserve?'Covered at vital load':'Enough for vital loads alone'
  return '<p class="nw-forecast"><strong>Grid '+g.id+'</strong><b class="'+(q.gap||q.peakGap||!g.enabled?'nw-gold':'nw-blue')+'">'+verdict+'</b></p>'+
   meter(q.need?q.have/q.need:1,q.gap>0)+'<small>'+dec(q.have)+' kWh stored for '+dec(q.need)+' kWh needed · '+dec(q.bank)+' kWh hot · '+dec(q.steady)+' kW steady</small>'+
   row(btn('grid.reserve.'+g.id,g.nightReserve?'Vital only at night ✓':'Save storage for vital loads',g.nightReserve)+btn('winter.heat','Bank heat'))
 }).join('')
 const recent=w.history.slice(0,3).map(r=>'<div class="nw-window"><strong>'+esc(r.name)+'</strong><span>'+dec(r.low)+' kWh low</span><b>'+(r.evacuated?'Sheltered':r.outage?'Cold '+minutes(r.outage):'Warm')+'</b></div>').join('')
 return heading+sky+rows+'<small>'+(w.trained?'Winter follows the ridge year at a compressed pace.':'Reach orbit to meet the four-shadow winter.')+' Times are colony minutes and seconds.</small>'+
  card(esc(selected.name)+' · '+minutes(remaining)+' bunk reserve',risks||'<p>Connect a home to a working grid.</p>')+
  '<small>Pick a shadow to check it against current power and stores. Assumes no recharge between now and that shadow and no intervening use. Other loads compete unless restricted. Allow for dim light at both edges.</small>'+
  (recent?card('Sunrise log',recent):'')+difficulty(o)
}
function grids(o){
 const routes=links(o).filter(e=>e.mode==='power')
 const list=gridReport(o),units=new Map(list.flatMap(g=>g.nodes.map(b=>[b.id,b])))
 const showLink=e=>'<div class="nw-breaker"><span>'+e.id+' · '+name(units.get(e.from))+' ↔ '+name(units.get(e.to))+'</span>'+
  btn('grid.breaker.'+e.id,e.paused?'Close breaker':'Open',e.paused)+'</div>'
 const tie=routes.filter(e=>e.paused&&units.has(e.from)&&units.has(e.to))
 return '<p>Vital loads go first. Reserve at dusk restricts every other load to surplus power through shadow. Surplus loads use sunlight and fission only. Open a feeder to split a grid. Reclose it to share power.</p>'+
  (tie.length?card('Open breakers',tie.map(showLink).join('')):'')+
  list.map(g=>{
   const ids=new Set(g.nodes.map(b=>b.id))
   const wires=routes.filter(e=>!e.paused&&ids.has(e.from)&&ids.has(e.to))
   return card('Grid '+g.id+' · '+(!g.wired?'No generator':!g.enabled?'Isolated':g.nodes.length+' installations'),
   '<p>'+dec(g.gen)+' kW in · '+dec(g.draw)+' used · '+dec(g.shed)+' shed</p>'+meter(g.cap?g.stored/g.cap:0)+
   '<small>'+dec(g.stored)+' / '+dec(g.cap)+' kWh'+(g.shore?' · chargers at '+g.dock:'')+'</small>'+
   row((g.wired?btn('grid.switch.'+g.id,g.enabled?'Isolate grid':'Restore grid'):'')+
    btn('grid.reserve.'+g.id,g.nightReserve?'Vital at dusk ✓':'Reserve at dusk',g.nightReserve)+(!g.shore?btn('grid.shore.'+g.id,'Move chargers here'):''))+
   '<details><summary>Load priorities</summary>'+g.nodes.map(b=>'<div class="nw-unit"><span>'+name(b)+' · '+dec(b.gridDraw)+' kW</span>'+
    row(['vital','normal','spare'].map((k,i)=>btn('grid.priority.'+b.id+'.'+k,['Vital','Normal','Surplus'][i],priorityOf(b)===k)).join('')+visit(b))+'</div>').join('')+'</details>'+
   (wires.length?'<details><summary>'+wires.length+' feeder breakers</summary>'+wires.map(showLink).join('')+'</details>':''))
  }).join('')
}
function warm(o){
 const a=allBuildings(o)
 return '<p>Charge a sealed water loop in sunlight with spare power. It will cover up to 18 kWh of heating. Keep 0.3 kW for circulation.</p>'+
 a.filter(hab).map(b=>card(name(b)+' · '+dec(cabinLoad(o,b))+' kW in shadow',
  (b.coil?meter(b.hot/hotCapacity)+'<p>'+dec(b.hot)+' kWh hot · '+dec(b.heatKW)+' kW released</p>':'')+
  '<small>'+dec(insulation(b))+' kW saved by brickwork'+(o.growth?.recruits.includes('electrician')?' · Costa on watch':'')+'</small>'+
  row(btn('winter.bank.'+b.id,b.coil?b.holdHeat?'Use heat':'Hold heat':'Fit loop · frame + kit + 1 L')+btn('masonry','Brickwork')+visit(b)))).join('')+
  '<p>Cold pumps slow down. At 92% cold, fluid flow stops until thawed below 56%. A jacket delays cooling. Give heaters vital power for nights on reserve.</p>'+
  a.filter(b=>b.chill!=null).sort((a,b)=>Number(b.frozen)-Number(a.frozen)).map(b=>card(name(b)+' · '+(b.frozen?'Frozen':pct(b.chill)+' cold'),
  meter(b.chill,b.chill>.45)+row(btn('winter.trace.'+b.id,b.trace?'Heater '+dec(.35*b.tracing)+' kW':'Heat · 0.35 kW',b.trace)+
   (b.jacket?'<small>Insulated</small>':btn('winter.wrap.'+b.id,'Jacket · kit'))+btn('grid.priority.'+b.id+'.vital','Vital',priorityOf(b)==='vital')+visit(b)))).join('')
}
function care(o){
 const w=o.winter
 return card('Service controller · '+w.repairs+' repaired',
  '<p>Service at 75% wear using one kit per drive. At 85% an unserviced drive slows. At 100% it stops.</p>'+
  row(btn('winter.auto',w.tooling?w.auto?'Automatic ✓':'Start service':'Fit · servo + kit',w.auto)))+
  '<p>Walk within 12 m for a free 45 s overhaul, or fit a spare kit immediately.</p>'+
  allBuildings(o).filter(b=>b.hours!=null).sort((a,b)=>Number(b.warned)-Number(a.warned)).map(b=>card(name(b)+' · '+pct(wear(b))+' worn',meter(wear(b),b.warned)+
  row(visit(b)+btn('winter.hand.'+b.id,w.hand?.id===b.id?'Working · '+minutes(w.hand.left):'By hand')+btn('winter.swap.'+b.id,'Use kit')))).join('')
}
export function winterPanel(o,tab='calendar',inspect){
 const w=o.winter,active=severity(o)
 if(!active&&tab!=='power')return '<div class="nw"><p>'+(o.visit?'Meridian runs its original sun cycle until you choose a winter. Try protecting the homes before isolating industry.':'Pressure is off. Ordinary shadows still interrupt production.')+'</p>'+difficulty(o)+row(btn('winter.power','Manage grids'))+'</div>'
 const nav=!w&&!o.visit?'':row(Object.keys(tabs).map(k=>btn('winter.'+k,tabs[k],tab===k)).join(''))
 const warning=active&&w.alert&&o.t-w.at<90?'<p class="nw-warning">'+esc(w.alert)+'</p>':''
 const body=({power:grids,calendar:forecast,weather:stormPanel,heat:warm,care})[tab](o,inspect)
 return '<div class="nw">'+nav+warning+body+(active?'<details><summary>Watch log</summary>'+w.log.map(v=>'<p>'+minutes(v.t)+' · '+esc(v.title)+'<br><small>'+esc(v.body)+'</small></p>').join('')+'</details>':'')+'</div>'
}
export function nightHud(o,txt){
 const w=o.winter
 if(!severity(o))return
 const p=passage(o),r=w.run,f=stormForecast(o)
 if(!p)return
 txt('forecast',(r?'Sunrise '+minutes(p.end-o.t):'Shadow '+minutes(p.start-o.t)+' · '+minutes(p.end-p.start))+'   /   Y')
 if(o.visit)return
 if(r?.cold>0&&!r.evacuated)txt('status','Heat lost · '+Math.ceil((150-r.cold)/severity(o))+' s to shelter · Y for grids')
 else if(w.alert&&o.t-w.at<35)txt('status',w.alert)
 else if(f.active||f.warning)txt('status',f.active?'Tern holding · crew under cover':'Solar storm in '+minutes(f.start-o.t)+' · Y for shelter')
 else if(o.t-w.sunrise<15){
  txt('goal','Sunrise · '+(w.history[0].evacuated?'Back on watch':'Still standing'))
  txt('status',minutes(w.history[0].end-w.history[0].start)+' in shadow · '+dec(w.history[0].low)+' kWh minimum')
 }else if(r||p.start-o.t<300||w.trained){
  txt('goal',r?r.name:w.best>=600?'Winter proven':'Keep the colony warm')
  txt('status',r?(r.evacuated?'Relief in progress':r.frozen+' cold stops · '+dec(w.heatOut-r.heatAt)+' kWh heat used'):p.name+' in '+minutes(p.start-o.t)+' · Y for reserves')
 }
}
