import {available,depotState,manifests,roadHold,north,parked} from './depot.js'
import {capacityKg,room} from './fleet.js'
import {flightThreshold} from './night.js'
import {running} from './circuits.js'
import {nodes} from './flow.js'
import {network,recipes,installs,worksHold,reason,cutBelts,workUnits,workStage} from './works.js'
import {authorityPanel} from './authority.js'
const fixed=x=>x.toFixed(1)
const text=value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const b=(cmd,label,on=false,lock=false)=>'<button data-do="'+cmd+'"'+(on?' class="primary"':'')+(lock?' disabled':'')+'>'+label+'</button>'
const row=(...a)=>'<div class="ex-actions">'+a.join('')+'</div>'
const card=(name,note,actions='')=>'<section><h3>'+name+'</h3><p>'+note+'</p>'+actions+'</section>'
const cols=(a,c)=>'<div class="ex-cols"><article>'+a+'</article><article>'+c+'</article></div>'
const cap=(label,text,value)=>'<div class="ex-cap"><span>'+label+'</span><strong>'+text+'</strong></div><div class="ex-bar"><i style="width:'+Math.max(0,Math.min(100,value*100))+'%"></i></div>'
const pick=(cmd,value,set)=>'<div class="ex-options">'+Object.entries(set).map(([key,name])=>'<button data-do="line.'+cmd+'.'+key+'" aria-pressed="'+(key===value)+'">'+name+'</button>').join('')+'</div>'
export const tabs={north:'North Depot',supply:'Logistics',shop:'Assembly',power:'Power Authority'}
function contracts(o,r){
 const d=depotState(o),trip=d.road
 const road=roadHold(o,r),cargo=available(o)
 const air=o.flight?'Kite returns in '+Math.ceil(68-o.flight.t)+' s':!o.pad||!o.refinery?'Build the pad and skid':!running(o,'relay')||o.noLink?'Connect the relay':o.fuel<flightThreshold(o)?'Store '+flightThreshold(o)+' kg of propellant':!cargo?'Seal an ice pallet':''
 const out=trip?.leg==='out',here=parked(r,out?north:{x:3,z:22},out?13:20)
 const press=o.order&&(!o.single||!cargo)
 const more=Math.max(0,1.2-o.crate)
 return cols(
  '<div class="ex-map"><canvas id="exchangeMap" width="760" height="464" aria-label="Terrain and route to North Depot"></canvas></div>'+
  row(b('look.north','View depot'),trip?'':b('go.5','Scout by rover'),b('map','Map'))+
  (trip?card(manifests[trip.id][0]+' · '+(out?'Outbound':'Inbound'),out?trip.pod?'Pick up the Earth pod at the receiving bay.':'Take the sealed pallet to the marked receiving bay.':'Return to the Hab 01 apron. Unload to collect '+manifests[trip.id][1].toLowerCase()+'.',
   row(here?b('exchange',out?'Exchange cargo':'Unload cargo',true):b(out?'go.5':'go.-1',out?'Drive north':'Drive home',true),out?b('cancelRoad','Cancel haul'):'')):
   card('Export pallet · '+cargo+' ready',cap('Cold press',fixed(o.crate)+' / 1.2 kg',o.crate/1.2)+
   (!cargo?(o.raw<more?'Bring more ice from a bore.':press?'Allow '+Math.ceil(more/.018)+' s at full power.':'Seal 1.2 kg of field ice to trade for a supply bundle.'):'Each exchange costs one pallet. The rover needs no propellant.'),
   row(!cargo&&o.raw>=more?b('seal',press?'Watch press':'Seal one pallet',true):'',b('desk.fleet','Freight'),b('desk.mill','Factory')))),
  '<div class="ex-label">Receiving berth &nbsp; / &nbsp; '+d.hauls+(d.hauls===1?' haul':' hauls')+' · '+o.flights+(o.flights===1?' flight':' flights')+'</div>'+
  (o.supply?.active?'<p>Give an Earth pod to North to refill a rack. Each ice delivery frees a third cargo bay on a future flight.</p>':'<p>The lowest rack can receive one bundle in '+Math.ceil(d.eta)+' s.</p>')+
  row(b('arrival','Earth resupply'),b('arrival.page.transit','Shipments'))+
  Object.entries(manifests).map(([id,[name,reward]])=>card(name+' <small>'+d.stock[id]+' / 3</small>',reward,row(
   b('road.'+id,'Rover',!road&&!!d.stock[id],!!road||!d.stock[id]),
   b('flight.'+id,'Kite',!air&&!!d.stock[id],!!air||!d.stock[id])))).join('')+
  '<p><b>Rover</b> · '+(road||'Ready at Hab 01')+'<br><b>Kite</b> · '+(air||'Ready · 9 kg per round trip')+'</p>'+
  row(b('desk.port','Spaceport'),o.flight?b('see.pad','Watch flight'):''))
}
// Routed colonies show only controls backed by live machines and edges.
// A shelf at Hab 01 and ice in a separate warehouse are distinct stores.
function routedStore(o,l,add){
 const bins=workUnits(o,'warehouse'),tanks=workUnits(o,'tank'),cells=workUnits(o,'assembly')
 const workshop=workUnits(o,'bench').find(b=>b.starter),routes=cutBelts(o)
 const total=(units,key)=>units.reduce((n,b)=>n+(b.storage[key]||0),0)
 const names=new Map(nodes(o).map(n=>[n.id,n.name]))
 const belt=e=>card('West mill → '+text(names.get(e.to)||e.to),
  e.id+' · Mk '+e.tier+' · '+(e.paused?'Paused':text(e.why))+' · '+e.packets.length+' aboard · '+e.delivered+' delivered',
  row(b('edit.'+e.id+'.toggle',e.paused?'Resume':'Pause'),b('look.belt.'+e.id,'Follow'),
   e.tier<3?b('edit.'+e.id+'.upgrade','Upgrade to Mk '+(e.tier+1)):''))
 const target=workshop&&!routes.some(e=>e.to===workshop.id)?'.'+workshop.id:''
 return cols('<div class="ex-label">Hab 01 · '+o.parts+' kits · '+o.components+' frames</div>'+
  cap('Field ice',fixed(o.raw)+' / 16.2 kg',o.raw/16.2)+
  (bins.length?card('Warehouse ice',fixed(total(bins,'ice'))+' kg in '+bins.length+' stores. Link a belt to move stock.',row(b('look.works','View yard'),b('desk.fleet','Freight'))):add('store'))+
  (tanks.length?card('Water mains',fixed(total(tanks,'water'))+' L at '+tanks.length+' mains. Ice comes by belt. Pipe the water to Hab 01.',
   row(b('line.water.'+(l.mode==='off'?'auto':'off'),l.mode==='off'?'Start melting':'Hold melting'))):add('tank')),
  '<div class="ex-label">Alloy routes</div>'+routes.map(belt).join('')+
  (o.quarry?row(b('route.belt.cut'+target,target?'Lay belt to workshop':'Lay another belt',true)):row(b('quarry','Open West cut')))+
  (cells.length?card('Assembly',text(reason(o))+' · '+l.drives+' servo kits at the workshop',row(b('economy.shop','Production orders',true))):add('cell')))
}
function store(o,l,pos){
 const add=id=>{
  const [name,k,f]=installs[id],hold=worksHold(o,id,pos)
  const blurb={
   store:o.flow?'Store up to 16.2 kg of ice here. Connect a belt to fill or empty it.':'Double ice capacity to 32.4 kg and open the south yard.',
   tank:o.flow?'Feed ice by belt and run a water pipe to Hab 01.':'Melt field ice into a 6 L buffer and top up the habitat.',
   belt:'Carry ingots from West cut to the workshop under grid power.',
   cell:'Machine alloy blanks, build kits and servo drives.'
  }
  return card(name,blurb[id]+
  '<br>'+k+' kits'+(f?' + 1 frame':'')+(hold?' · '+hold:''),row(b('line.add.'+id,'Install',!hold,!!hold)))
 }
 if(o.flow)return routedStore(o,l,add)
 return cols('<div class="ex-label">South yard &nbsp; / &nbsp; '+o.parts+(o.parts===1?' kit':' kits')+' · '+o.components+(o.components===1?' frame':' frames')+'</div>'+
  cap('Field store',fixed(o.raw)+' / '+capacityKg(o)+' kg',o.raw/capacityKg(o))+
  '<p>'+fixed(room(o))+' kg free after crawler reservations.</p>'+
  (l.store?row(b('look.works','View yard'),b('desk.fleet','Freight')):add('store'))+
  (l.tank?card('Drinking water',cap('Melt tank',l.water.toFixed(2)+' / 6 L',l.water/6)+
   (l.mode==='auto'?'Top up the habitat through a connected purifier.':l.mode==='fill'?'Store water without feeding the habitat.':'Pump and transfer paused.')+' '+fixed(l.pumped)+' L delivered.',
    pick('water',l.mode,{auto:'Supply',fill:'Fill only',off:'Hold'})+'<p>Leave this much ice for the press and refinery</p>'+pick('stock',l.minimum===1.2?'1':String(l.minimum),{0:'None',1:'1.2 kg',9:'9 kg'})):add('tank')),
  '<div class="ex-label">Distribution &nbsp; / &nbsp; '+fixed(l.kw)+' kW</div>'+
  (l.belt?card('West cut conveyor',cap(l.load?'In transit':'Delivered',l.moved+' ingots',l.load?.u||0)+
    (l.load?'A 20 kg billet is on the line.':o.ingots?'Draws after ORBIT reservations.':'Run Alloy at West cut to supply the line.')+' '+(l.boost?'16':'32')+' s per load.',
    row(b('line.roll',l.rolling?'Pause':'Start',!l.rolling),b('look.belt','Follow'),b('quarry','Quarry'))+
    (l.boost?'<p>Servo retrofit installed.</p>':row(b('line.boost','Double speed · 1 servo',false,!l.drives)))):add('belt'))+
  (l.cell?card('Assembly cell',l.drives+(l.drives===1?' servo kit':' servo kits')+' · '+l.blanks+(l.blanks===1?' blank':' blanks'),row(b('economy.shop','Production orders',true))):add('cell'))+
  '<p>Installations use surveyed foundations. Balanced holds production during shadow.</p>')
}
function shop(o,l){
 if(!l.cell)return card('Build an assembly cell','Install a warehouse, then the cell. Get ingots by trading at North Depot or smelting alloy at West cut.',row(b('economy.supply','Logistics',true),b('economy.north','Trade')))
 if(o.flow){
  const cells=workUnits(o,'assembly')
  const orders=Object.entries(recipes).map(([id,[name,kw,t,feed,output]])=>'<button class="ex-recipe" data-do="line.product.'+id+'" aria-pressed="'+(l.product===id)+'"><b>'+output+'</b><span>'+feed+' · '+kw+' kW · '+t+' s</span></button>').join('')
  return cols('<div class="ex-label">All cells · '+text(reason(o))+'</div>'+orders+
   row(b('line.run',l.run?'Pause':'Start order',!l.run),b('line.repeat',l.repeat?'Repeat on':'Single run',l.repeat))+
   card('Delivered to workshop',l.drives+' drives ready · '+o.parts+' kits available',row(b('desk.crew','Workers'),b('economy.supply','Logistics'))),
   cells.map((unit,i)=>{
    const a=unit.storage
    return card('Assembly '+(i+1)+' · '+text(unit.why||'Starting'),
     cap(recipes[workStage(unit,l)][0],fixed(unit.kw||0)+' kW',unit.progress||0)+
     (a.metal||0)+' ingots · '+(a.blanks||0)+' blanks · '+(a.drives||0)+' drives · '+(a.kits||0)+' kits',
     row(b('route.belt.'+unit.id,'Connect belt'),b('route.power.'+unit.id,'Wire')))
   }).join(''))
 }
 const batch=l.batch
 return cols('<div class="ex-label">Work order &nbsp; / &nbsp; '+reason(o)+'</div>'+
  cap(batch?recipes[batch.id][0]:'Spindle',fixed(l.motor||0)+' kW',batch?.u||0)+
  '<p>Choose an output. The cell cuts its own blanks. A change takes effect after the current batch.</p>'+
  Object.entries(recipes).map(([id,[name,kw,t,feed,output]])=>'<button class="ex-recipe" data-do="line.product.'+id+'" aria-pressed="'+(l.product===id)+'"><b>'+output+'</b><span>'+feed+' · '+kw+' kW · '+t+' s</span></button>').join('')+
  row(b('line.run',l.run?'Pause':'Start order',!l.run),b('line.repeat',l.repeat?'Repeat on':'Single run',l.repeat),b('look.works','Watch')),
  '<div class="ex-label">Materials &nbsp; / &nbsp; '+o.metal+(o.metal===1?' ingot':' ingots')+' at the workshop</div>'+
  cap('10 kg blanks',l.blanks+' / 8',l.blanks/8)+cap('Servo kits',l.drives+' / 4',l.drives/4)+
  '<p>Allocate incoming alloy between this cell and the frame press. Shared alternates the last ingot.</p>'+
  pick('priority',l.priority,{shared:'Shared',frames:'Frames',shop:'Cell'})+
  card('Production record',l.cut+(l.cut===1?' ingot':' ingots')+' cut · '+l.assembled+(l.assembled===1?' servo':' servos')+' · '+l.kits+' kits<br>'+fixed(l.processEnergy)+' kWh consumed in '+Math.floor(l.active)+' s of machining.')+
  '<p>Fit a servo to the conveyor or commission an ORBIT worker. Kits also pay for maintenance and construction.</p>'+
  row(b('desk.crew','Workers'),b('desk.mill','Frame press'),b('economy.supply','Logistics')))
}
export function exchangePanel(s,tab,pos){
 const o=s.o
 return '<nav class="ex-tabs" aria-label="Economy">'+Object.entries(tabs).map(([id,title])=>'<button data-do="economy.'+id+'" aria-pressed="'+(tab===id)+'">'+title+'</button>').join('')+'</nav>'+
  (tab==='power'?authorityPanel(s,pos):tab==='supply'?store(o,network(o),pos):tab==='shop'?shop(o,network(o)):contracts(o,pos[0]))
}
