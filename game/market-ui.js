// The exchange appears in the same live dock as the crew radio and build
// catalogue. A live redraw never commits, reprices or empties a manifest.
import {stormForecast,clearApproach} from './storms.js'
import {marketState,balance,offers,listed,marketLimits,consignable,marketHold,exportLots,quote} from './market.js'
import {catalogue} from './layout.js'
import {advanced} from './factory-cost.js'
import {billText,recipes} from './recipes.js'
import {icon} from './icons.js'

const tabs={supplies:'Supplies',machines:'Machines',parts:'Parts',fleet:'Fleet',people:'Crew',sell:'Sell'}
const sign=(id,text,opt='')=>'<button type="button" data-do="market.'+id+'" '+opt+'>'+text+'</button>'
const display=(x)=>Math.floor(x*100+1e-6)/100
const time=x=>{const t=Math.max(0,Math.ceil(x));return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
const title=a=>a.name.endsWith(' · kg')?a.n+' kg '+a.name.slice(0,-5).toLowerCase():a.n>1?a.n+' '+a.name.toLowerCase():a.name
const face=key=>({food:'home',ice:'ice',stores:'o2',reels:'lines',kits:'build',oxygen:'o2',propellant:'dispatch',
 electronics:'bolt',drives:'bolt',seals:'pipe',panels:'sun'}[key]||catalogue[key]?.icon||'dispatch')
function flightCard(o,f){
 const t=o.t-f.arrival,leave=f.exports.length?26:14
 const step=f.deferred&&t<-22?'Storm hold · landing in '+time(-t):t<0?'Touchdown in '+time(-t):t<12?'Release in '+time(12-t):t<leave?'Liftoff in '+time(leave-t):'Departing'
 const load=(list,prefix,items)=>list.length?'<span>'+prefix+' · '+list.map(a=>title(items[a.id])).join(' / ')+'</span>':''
 return '<div class="tern-run"><div><b>Tern '+f.number+' · '+step+'</b>'+
  load(f.items,'In',offers)+load(f.exports,'Out',exportLots)+'</div>'+sign('watch','Watch Tern')+'</div>'
}
function waybill(o,m,qty){
 const report=quote(o),block=marketHold(o,m.basket)
 const legs=(inbound,list,kg)=>{
  const outgoing=inbound?'From Earth':'To Earth'
  let html='<div class="tern-heading"><b>'+outgoing+'</b><span>'+list.length+' / '+qty.bays+' bays · '+kg+' kg</span></div>'
  let slots=''
  for(const [i,id] of m.basket.entries()){
   const sell=id.startsWith('sell:')
   if(sell===inbound)continue
   const item=sell?exportLots[id.slice(5)]:offers[id]
   slots+='<div class="tern-load"><span>'+title(item)+'</span>'+sign('remove.'+i,'×','aria-label="Remove '+title(item)+'"')+'</div>'
  }
  return html+'<div class="tern-cap"><div style="width:'+Math.min(100,100*kg/qty.kg)+'%"></div></div>'+
   (slots||'<div class="tern-empty">'+(inbound?'No equipment booked':'No return load')+'</div>')
 }
 const net=m.history[0]
 return '<aside class="tern-bill">'+legs(true,report.inbound,report.kg)+legs(false,report.outbound,report.sent)+
  '<div class="tern-total"><b>Due now</b><strong>'+report.charge+' cr</strong></div>'+
  '<div class="tern-total"><span>At liftoff</span><strong>+'+report.payout+' cr</strong></div>'+
  sign('book',report.charge?'Book flight · '+report.charge+' cr':'Book collection','class="primary"'+(block?' disabled':''))+
  '<small>'+(block||'The freight team seals your exports at booking.')+'</small>'+
  '<div class="tern-scan"><b>Field report</b><span>The lander can send a soil spectrum to Earth for 4 cr. No equipment needed.</span>'+
  sign('sample',m.scan?'Recording · '+time(m.scan-o.t):'Survey · 60 s',m.scan?'disabled':'')+'</div>'+
  (net?'<div class="tern-log">Last flight · '+net.kg+' kg in / '+net.sent+' kg out<br>'+m.delivered+' bays received · '+m.spent+' cr spent · '+m.revenue+' cr earned</div>':'')+
  '</aside>'
}
function alternative(o,key,offer){
 const label={food:'Grow meals in a greenhouse.',ice:'Harvest local ice where available.',stores:'Packed oxygen and drinking water.',
  reels:'Lay power with wire, pipes with plate or belts with a blank.',metal:'Smelt soil or trade ice.',kits:'Make in a workshop or assembly cell.'}
 if(offer.tab==='machines'){
  const b=catalogue[key]
  const due=advanced[key]||{kits:b.cost,frames:b.frames}
  return (o.growth.crates[key]?o.growth.crates[key]+' ready to place · ':'')+'Local build · '+billText(due)
 }
 if(offer.detail)return offer.detail
 if(label[key])return label[key]
 const recipe=Object.values(recipes).find(r=>r.outputs[key])
 return recipe?'Local · '+recipe.title+' in '+catalogue[recipe.kind].name.toLowerCase():''
}
function line(o,m,key,item,selling){
 const charge=marketHold(o,[...m.basket,(selling?'sell:':'')+key],true)
 const have=selling?display(consignable(o,key)):0
 const qty=selling?have+' available':alternative(o,key,item)
 const iconKey=item.tab==='people'?'helmet':face(key)
 return '<div class="tern-line"><i>'+icon(iconKey)+'</i><div><b>'+title(item)+'</b><small>'+item.kg+' kg freight · '+qty+'</small>'+
  (charge&&(!selling||have>=item.n)?'<small class="tern-why">'+charge+'</small>':'')+'</div>'+
  sign((selling?'sell.':'add.')+key,(selling?'+':'')+item.price+' cr', 'aria-label="'+(selling?'Sell ':'Add ')+title(item)+' · '+item.price+' cr"'+(charge?' disabled':''))+'</div>'
}
function conditions(o){
 if(!o.storm?.enabled)return ''
 const f=stormForecast(o)
 const port=o.layout.items.find(b=>b.kind==='port')
 const dust=port?.sealedPad?'Sealed pad · no dust':port?.berm?'Berm · 90% less dust':'Each landing dims nearby arrays'
 const status=f.active?'Approaches closed · '+time(f.end-o.t)+' until clear':f.warning?'Solar storm in '+time(f.start-o.t):dust
 return '<div class="tern-run"><div><b>'+status+'</b><span>'+
  (f.active||f.warning?dust:port?.sealedPad?'Landing perimeter protected.':'Fit a berm or seal the apron to protect your grid.')+'</span></div>'+
  '<button data-do="winter.weather">Storms &amp; dust</button></div>'
}
export function marketPage(o,tab='supplies'){
 if(!o.growth&&!o.visit)return ''
 const m=marketState(o),qty=marketLimits(o),keys=Object.keys(offers).filter(k=>listed(o,k))
 const available=Object.keys(tabs).filter(t=>t==='sell'||keys.some(k=>offers[k].tab===t))
 if(!available.includes(tab))tab='supplies'
 const selling=tab==='sell'
 const ids=selling?Object.keys(exportLots).sort((a,b)=>Number(consignable(o,b)>=exportLots[b].n)-Number(consignable(o,a)>=exportLots[a].n)):
  keys.filter(k=>offers[k].tab===tab)
 const note=selling?'Ship spare output or goods in stores. Crew reserves and the launch pad stay yours.':
  tab==='machines'?'Landed cases go to Build. You can also construct the same machine from local parts.':
  tab==='people'?'Allow a powered bunk, one meal and four hours of air and water per crew member.':
  tab==='fleet'?'Each package includes final assembly on the Moon.':
  tab==='parts'&&o.growth?'Use landed parts for construction or deliver them to a machine.':
  'Each package fills one bay. You can buy and sell on the same flight.'
 const compact=qty.bays===2
 return '<div class="tern-market"><div class="tern-strip">'+
  '<div><small>Balance</small><b>'+balance(o)+' cr</b></div>'+
  '<div><small>'+(compact?'Courier mat':'Landing site')+'</small><b>'+qty.kg+' kg</b></div>'+
  '<div><small>To unload</small><b>'+time(clearApproach(o,o.t+qty.seconds)-o.t+12)+'</b></div></div>'+
  conditions(o)+(m.flight?flightCard(o,m.flight):'')+
  '<nav class="tern-tabs" aria-label="Freight">'+available.map(k=>sign('tab.'+k,tabs[k],'aria-pressed="'+(tab===k)+'"')).join('')+'</nav>'+
  '<div class="tern-body">'+waybill(o,m,qty)+'<div class="tern-orders"><p>'+note+'</p>'+
  (compact?'<small>Two bays each way. A landing site handles three and 240 kg per leg.</small>':'')+
  ids.map(k=>line(o,m,k,(selling?exportLots:offers)[k],selling)).join('')+'</div></div></div>'
}
