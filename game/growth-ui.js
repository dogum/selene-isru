import {branches,chapters,discoverable,earned,tree,known} from './progression.js'
import {allBuildings,catalogue} from './layout.js'
import {billText,studies,amount} from './recipes.js'
import {arrivalHold,fleetOffers} from './settlers.js'
import {vehicleBill} from './growth.js'
import {shortage,buildingPrice,availableStock} from './factory-cost.js'
import {offers} from './market.js'
import {needs} from './life.js'
import {ports,nodes,powered} from './flow.js'

const act=(id,label,hot=false,off=false)=>'<button data-do="'+id+'"'+(hot?' class="primary"':'')+(off?' disabled':'')+'>'+label+'</button>'
const pretty=n=>Math.floor(n/60)+'m '+Math.floor(n%60)+'s'
const safe=x=>String(x||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
const names=ids=>ids.map(k=>catalogue[k].name).join(' · ')
const site=o=>o.visit?'Meridian':safe(o.growth?.name)||'First landing'
const first=(o,kind)=>allBuildings(o).find(b=>b.kind===kind)
const suggested=o=>['light','home','air','water','food','soil','metal','frame','salvage','cryo','fuel','flight','stage','orbit'].find(k=>!earned(o,k))||'orbit'

export function treeGrid(o,selected,live=true){
 return '<div class="gt-grid">'+branches.map((branch,i)=>{
  const count=branch.filter(t=>earned(o,t.id)).length
  return '<section><div class="gt-head"><b>'+chapters[i]+'</b><small>'+count+'/4</small></div>'+
   branch.map(t=>{
    const done=earned(o,t.id),next=discoverable(o,t)
    const tag=done?'Done':next?t.lab?'Lab':'Open':'Later'
    return '<button '+(live?'data-do="grow.'+t.id+'"':'data-branch="'+t.id+'"')+' class="gt-node '+(done?'gt-done':next?'gt-next':'gt-off')+'" aria-pressed="'+(selected===t.id)+'">'+
     '<small>'+(done?'✓':next?'◇':'○')+' '+tag+'</small><b>'+t.title+'</b></button>'
   }).join('')+'</section>'
 }).join('')+'</div>'
}
export function roadMap(s,key){
 const o=s.o,g=o.growth,t=tree.find(v=>v.id===key)||tree.find(v=>v.id===suggested(o))
 const has=earned(o,t.id),forward=t.parents.filter(id=>!earned(o,id))
 let title=has?'Earned':t.lab?'Deliver to the lab':'Earn by doing'
 if(g?.earned[t.id]!=null)title+=' · '+pretty(g.earned[t.id]-g.start)+' after dawn'
 const lab=first(o,'lab')
 let tools=''
 if(!has&&forward.length)tools+=forward.map(k=>act('grow.'+k,tree.find(v=>v.id===k).title)).join('')
 if(!has&&t.lab&&!forward.length){
  if(!lab)tools+=act('add.lab','Place lab')
  else{
   tools+=act('study.'+lab.id+'.'+t.id,lab.study===t.id?'Project active':'Begin '+t.title,true,lab.study===t.id)+act('locate.unit'+lab.id,'Visit lab')
   if(lab.study===t.id)tools+=Object.entries(studies[t.id].need).filter(([k,q])=>g?.stock[k]&&(lab.storage[k]||0)<q).map(([k])=>act('landed.'+lab.id+'.'+k,'Deliver '+amount(k,Math.min(studies[t.id].need[k]-(lab.storage[k]||0),g.stock[k])))).join('')
  }
 }
 for(const kind of t.opens)if(known(o,kind))tools+=act('add.'+kind,catalogue[kind].name+' · '+buildingPrice(s,kind))
 if(t.id==='food'&&!has)tools+=act('market.tab.supplies','Order meals')
 if(t.id==='cold'||t.id==='fields')tools+=act('map','Survey sites')
 if(t.id==='fuel'||t.id==='stage'||t.id==='orbit'){
  const pad=first(o,'pad')
  const propellant=pad?.storage.propellant||0
  if(g)tools+='<p>Scout · '+Math.floor(propellant)+' kg of 110 kg on the first pad. One refinery needs 51 min at full power. Two split the work.</p>'
 }
 if(has&&t.id==='salvage')tools+=act('masonry','Make bricks')
 if(has&&t.id==='mobility')tools+=act('yard','Assemble vehicles')
 if(has&&t.id==='people')tools+=act('market.tab.people','Invite crew')
 if(t.id==='fleet'&&has)tools+=act('market.tab.fleet','Book freight')
 if(t.id==='orbit'&&first(o,'pad'))tools+=act('ship.'+first(o,'pad').id,'Ship designer')
 const target=({soil:'drill',metal:'smelter',frame:'press',fuel:'refinery',stage:'assembly',food:'greenhouse',light:'solar',air:'plant',water:'water',home:'home',kite:'pad',reserve:'battery',cold:'warehouse'})[t.id]
 if(!has&&target&&known(o,target))tools+=first(o,target)?act('locate.unit'+first(o,target).id,'Find '+catalogue[target].name):act('add.'+target,'Build '+catalogue[target].name)
 if(!has&&t.id==='metal')tools+=act('market.tab.parts','Import parts')
 if(t.id==='name'&&has&&g)tools+='<input type="text" aria-label="Colony name" id="settlementName" maxlength="32" placeholder="Name your colony" value="'+safe(g.name)+'">'+act('charter','Set name',true)
 return '<div class="growth">'+
  '<div class="gt-summary"><strong>'+site(o)+'</strong><span>'+tree.filter(t=>earned(o,t.id)).length+' of '+tree.length+' earned'+(g?' · '+g.credits+' cr · '+o.factory.reels+' reels':' · working example')+'</span></div>'+
  treeGrid(o,t.id)+
  '<article class="gt-info"><div class="gt-tag">'+title+'</div><h3>'+t.title+'</h3>'+
  '<p><b>'+t.via+'</b> · '+t.why+'</p>'+
  (!has&&t.opens.length?'<p>Opens '+names(t.opens)+'</p>':'')+
  (!has&&t.lab&&lab?'<p>'+lab.id+' · '+(powered(o,lab.id)?billText(lab.storage)||'Awaiting samples':'Connect power')+'</p>':'')+
  '<div class="gt-actions">'+tools+'</div></article>'+
  '<div class="gt-actions gt-nav">'+act('market.tab.supplies','Call Earth')+act('yard','Cargo & vehicles')+act('masonry','Slag works')+act('rates','Production')+
  (g&&earned(o,'name')?act('grow.name',g.name?'Rename':'Name colony'):'')+'</div></div>'
}
export function yardPage(o){
 const g=o.growth
 if(!g)return '<p>Meridian uses the free-build fleet. Select a vehicle on the ground to take over.</p>'+act('desk','Dispatch')+act('motor','Motor pool')
 const list=Object.entries(g.crates).filter(([,n])=>n>0)
 const loads=Object.keys(g.stock).filter(k=>g.stock[k]>0)
 const freight=o.life.ice>.0001?[...loads,'ice']:loads
 const lines=nodes(o).flatMap(n=>{
  const items=freight.filter(k=>ports(n).some(p=>p.side==='in'&&p.items.includes(k)))
  return items.length?['<p>'+n.name+' '+n.id+'</p>'+items.map(k=>act('landed.'+n.id+'.'+k,'Unload '+amount(k,k==='ice'?o.life.ice:g.stock[k]))).join('')]:[]
 })
 return '<div class="growth"><div class="gt-actions">'+act('grow','Technology')+act('market.tab.machines','Call Earth')+act('desk','ORBIT orders')+'</div>'+
  '<h3>Equipment cases</h3><div class="gt-actions">'+(list.map(([k,n])=>act('add.'+k,n+' × '+catalogue[k].name)).join('')||'No cases left')+'</div>'+
  '<h3>Landing rack</h3><p>'+o.factory.reels+' reels · '+(billText(g.stock)||'No loose parts')+'</p><p>Construction draws from this rack first. Send imports to an inlet below or open its machine card. Loose ice stays in your life-support reserve.</p>'+
  lines.join('')+'<p>Civil stock · '+o.parts+' kits for roads, vehicle service and outposts</p>'+act('issue','Issue a kit',false,availableStock(o,'kits')<1)+
  '<h3>Vehicle assembly</h3>'+(earned(o,'mobility')?Object.keys(fleetOffers).map(id=>{
   const bill=vehicleBill(id),reason=arrivalHold(o,id)||shortage(o,bill)
   return '<article class="gt-info"><b>'+fleetOffers[id].name+'</b><p>'+billText(bill)+' · Earth '+offers[id].price+' cr</p>'+act('assemble.'+id,reason||'Assemble here',false,!!reason)+'</article>'
  }).join(''):act('grow.mobility','Study surface mobility'))+'</div>'
}
export function campaignHud(o,txt){
 const g=o.growth,n=needs(o),next=tree.find(t=>t.id===suggested(o)),count=tree.filter(t=>earned(o,t.id)).length
 txt('episode',(g.name||'First landing')+'   /   Day '+n.day+' · '+o.crew+' crew')
 txt('goal',earned(o,'orbit')?'An orbital colony':earned(o,'stage')?'Reach lunar orbit':earned(o,'metal')?'Build a ship on the Moon':'Live off the Moon')
 const other=!earned(o,'reserve')?'Store power':!earned(o,'metal')?'Import ingots':!earned(o,'alloy')?'Study fission':'Expand the crew'
 const goal=earned(o,'orbit')?'Prove a crew cabin':!g.name&&earned(o,'name')?'Register your call sign':next.via
 const alt=!g.name&&earned(o,'name')&&!earned(o,'fuel')?'Start refining fuel':other
 txt('status',n.warning||goal+' · '+alt)
 txt('progress',g.credits+' cr  ·  '+count+'/'+tree.length+'  ·  '+supplyStatus(o))
 txt('forecast',(n.night?'Sunrise':'Shadow')+' in '+pretty(n.left))
 document.getElementById('level').style.width=(100*count/tree.length)+'%'
}
const supplyStatus=o=>o.market?.flight?'Tern · '+(o.market.flight.arrival>o.t?pretty(o.market.flight.arrival-o.t):'Unloading'):o.factory.reels+' reels'
