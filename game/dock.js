// Each tab is an existing read-only view of the live simulation. Only player
// actions go through data-do. Never refresh by replaying the order that opened it.
import {allowed} from './unlocks.js'
import {patch} from './region-map.js'

const groups={
 build:[['build','Modules'],['manage','Reclaim'],['civil','Earthworks',1],['quarry','Quarry',1],['factory','Workshop',1]],
 map:[['map','Districts'],['motors','Fleet',1],['motor','Motor pool',1],['expedition','Expedition',1]],
 grid:[['grid','Grid'],['rates','Production',1],['lines','Lines'],['desk','Dispatch',1],['economy','Economy',1],['arrival','Resupply',1],['night','Night watch',1]],
 log:[['log','Log'],['jobs','Sorties',1],['saves','Saves'],['guide','Guide'],['inventory','Inventory']]
}
const names={build:'Build',map:'Map',grid:'Colony',log:'Missions'}
export function dockTabs(group,crewed,s){
 const tabs=groups[group].filter(([id, ,afterLanding])=>!(s?.o?.moon&&['quarry','expedition','jobs','night','desk','manage','factory'].includes(id))&&(!afterLanding||crewed)&&allowed(s,id)).map(([id,label])=>({id,label:s?.o?.moon?({map:'Outposts',economy:'Exchange',lines:'Routes'}[id]||label):label}))
 if(group==='grid'&&(s?.o?.growth||s?.o?.visit)){
  tabs.unshift({id:'grow',label:'Technology'},{id:'winter',label:'Night watch'})
  if(s.o.growth){
   const t=tabs.find(r=>r.id==='arrival')
   if(t)t.label='Call Earth'
  }
 }
 return tabs
}

// Single-purpose pages have stable headings. Multipage tools pass a route
// explicitly, including which station, worker or open subsection to refresh.
const routes={
 'Shift records':'saves','Airlock sorties':'jobs','Mission log':'log',
 'Grid control':'grid','Regolith works':'quarry','Field workshop':'factory',
 'Service lines':'lines','Expand the station':'build','Installed modules':'manage',
 'Beyond the Ridge':'expedition','Motor pool':'motor','South pole':'map',
 'Flight hold':'map','Clear Argo 02?':'land','Night watch':'night',
 'Start a new shift?':'confirm','Reset open colony?':'confirm',
 'We live here now.':'report','Return the instrument pack?':'relay',
 'Acquire the relay':'relay'
}
const sectionOf={market:'arrival',inspect:'lines',roverdesk:'motor',relay:'expedition',site:'map',
 land:'log',confirm:'saves',report:'log'}
export function dockRoute(title,key=routes[title]||'site'){
 const [id,arg]=key.split('.'),tab=sectionOf[id]||id
 if(id==='winter')return {id,arg,key,group:'grid',tab:'winter'}
 if(['grow','yard','masonry'].includes(id))return {id,arg,key,group:'grid',tab:'grow'}
 const group=Object.keys(groups).find(name=>groups[name].some(([entry])=>entry===tab))||'log'
 return {id,arg,key,group,tab}
}
function rail(route,crew,s){
 return '<div class="dk-tabs" role="group" aria-label="'+names[route.group]+' sections">'+
 dockTabs(route.group,crew,s).map(({id,label})=>
  '<button type="button" data-do="'+id+'" aria-pressed="'+(route.tab===id)+'">'+label+'</button>').join('')+'</div>'
}
const top=(name,paused)=>'<div class="dk-top">'+
 '<b>'+name+'</b><span class="dk-time"'+(paused?' data-paused':'')+'>'+(paused?'Paused':'Live')+'</span>'+
 '<button type="button" class="closebtn" data-do="close" aria-label="Close" title="Close (Esc)">×</button></div>'

// The Map and other tools share the same pointer barrier. Avoid replacing
// controls between down and click, even when a shipment lands mid-gesture.
export function redrawGate(){
 const touches=new Set()
 let next=0
 return {
  down:id=>touches.add(id),up:id=>touches.delete(id),
  reset(){touches.clear();next=0},
  get holding(){return touches.size>0},
  due(now,interval){
   if(touches.size||now<next)return false
   next=now+interval
   return true
  }
 }
}
export function createDock(modal,panel,close,{checkOrder,rememberOrders}={}){
 const nav=document.getElementById('ops')
 const gate=redrawGate()
 let route=null,refreshing=false,lastPause=false
 const active=()=>modal.open&&!modal.matches(':modal')&&(modal.classList.contains('desk')||modal.classList.contains('field-guide'))
 function select(group){
  for(const b of nav.children)b.setAttribute('aria-expanded',String(group===b.dataset.do))
 }
 const remember=()=>rememberOrders?.(panel)
 modal.addEventListener('close',()=>{
  if(modal.open)return
  route=null;gate.reset();select('')
  modal.removeAttribute('aria-labelledby')
 })
 modal.addEventListener('pointerdown',e=>gate.down(e.pointerId),true)
 for(const event of ['pointerup','pointercancel'])window.addEventListener(event,e=>gate.up(e.pointerId),true)
 window.addEventListener('blur',()=>gate.reset())
 modal.addEventListener('click',e=>{
  const b=e.target.closest('button[data-do]')
  if(!b||!active()||!panel.contains(b))return
  if(b.disabled||checkOrder?.(b)===false){e.preventDefault();e.stopImmediatePropagation()}
 },true)
 window.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!active())return
  if(e.target.tagName==='SELECT'||e.isComposing)return
  e.preventDefault();e.stopImmediatePropagation();close()
 },true)
 function open(label){
  if(modal.open&&modal.matches(':modal'))modal.close()
  modal.removeAttribute('aria-labelledby')
  if(modal.getAttribute('aria-label')!==label)modal.setAttribute('aria-label',label)
  if(!modal.open)modal.show()
 }
 function guide(label='Field guide'){
  route=null;select('log');gate.reset()
  open(label)
 }
 function show(section,title,body,s,key){
  // The save picker on the title screen is a different context. No
  // in-progress shift or command surface exists below that page.
  if(document.body.classList.contains('welcoming')){
   route=null
   modal.className='desk'
   modal.setAttribute('aria-label',title)
   panel.innerHTML='<button data-do="close" aria-label="Close" class="closebtn">×</button>'+
    '<div class="eyebrow">'+section+'</div><h2>'+title+'</h2>'+body
   if(!modal.open)modal.showModal()
   modal.scrollTop=0
   return
  }
  const next=dockRoute(title,key)
  const keep=active()&&next.key===route?.key&&panel.querySelector('.dk-body')
  route=next
  if(!keep)modal.className='desk'
  const railHTML=s?.o?rail(route,!!s.o.crew,s):''
  if(!keep){
   gate.reset()
   select(route.group)
   panel.innerHTML=top(names[route.group],lastPause)+'<div class="dk-rail">'+railHTML+
    '</div><div class="eyebrow"></div><h2></h2><div class="dk-body"></div>'
  }else patch(panel.querySelector('.dk-rail'),railHTML)
  const content=panel.querySelector('.dk-body')
  const position=keep?modal.scrollTop:0
  const disclosures=[...content.querySelectorAll('details')].map(el=>el.open)
  patch(panel.querySelector('.eyebrow'),section)
  patch(panel.querySelector('h2'),title)
  patch(content,body)
  // The patcher preserves unchanged buttons, forms, canvas and text entry.
  // User-expanded reports belong to the player, not the template.
  if(disclosures.length)content.querySelectorAll('details').forEach((el,i)=>{if(i<disclosures.length)el.open=disclosures[i]})
  open(names[route.group]+' · '+title)
  if(!keep)panel.querySelector('.closebtn').focus({preventScroll:true})
  modal.scrollTop=position
  remember()
 }
 function tick(now,s,paused,refreshers){
  const changed=lastPause!==paused
  lastPause=paused
  if(!route||!active()||!modal.classList.contains('desk'))return
  if(changed){
   const tag=panel.querySelector('.dk-time')
   if(tag){tag.textContent=paused?'Paused':'Live';tag.toggleAttribute('data-paused',paused)}
  }
  if(document.activeElement?.id==='settlementName')return
  const fn=refreshers[route.id]
  if(!fn||!s?.o&&route.id!=='saves'||!gate.due(now,route.id==='saves'?3:route.id==='civil'?1:.5))return
  refreshing=true
  try{fn(route.arg)}finally{refreshing=false}
 }
 return {show,tick,guide,remember,get holding(){return gate.holding},get refreshing(){return refreshing}}
}
