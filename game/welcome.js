import {icon} from './icons.js'

// Mirror the launch slot selection in shift.js. A tie goes to the campaign.
export function welcomeSlot(campaign,free){
 return free&&(!campaign||campaign.saved<free.saved)?'free':'auto'
}

const count=n=>Number.isFinite(n)?Math.max(0,Math.floor(n)):0
const percent=(value,capacity)=>Math.min(100,count(Math.round(100*value/capacity)))+'%'
function summary(data,sandbox){
 const s=data.sim,o=s.o
 const callsign=String(o?.cell?.name||'').replace(/[^\p{L}\p{M}\p{N} ’'.-]/gu,'').slice(0,24)
 const name=callsign||(sandbox?'Open colony':s.hard?'Shadow Run':o?.crew?'Campaign':'First Light')
 const stamp=new Date(data.saved)
 const saved=Number.isFinite(stamp.getTime())?
  ' · <time datetime="'+stamp.toISOString()+'">'+stamp.toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})+'</time>':''
 const hauls=count(o?.trips),flights=count(o?.flights)
 const stats=o?.crew?[
  count(o.crew)+' crew',hauls+(hauls===1?' haul':' hauls'),flights+(flights===1?' flight':' flights')
 ]:[
  'Hab O₂ '+percent(s.oxygen,s.target),'Battery '+percent(s.battery,s.cap)
 ]
 return '<div class="intro-shift"><div>'+name+saved+'</div><div class="intro-stats">'+stats.map(v=>'<span>'+v+'</span>').join('')+'</div></div>'
}

function route(action,mode,title,primary){
 return '<button type="button" data-do="'+action+'"'+(primary?' class="primary" autofocus':'')+'>'+
  icon(mode==='Campaign'?'helmet':'dispatch')+'<span><small>'+mode+'</small>'+title+'</span></button>'
}

export function welcomeMarkup(campaign,free){
 const sandbox=welcomeSlot(campaign,free)==='free'
 const last=sandbox?free:campaign
 const main=last?route('continue',sandbox?'Sandbox':'Campaign','Resume',true):
  route('firstLight','Campaign','First Light',true)
 const other=sandbox?
  route(campaign?'load.auto':'firstLight','Campaign',campaign?'Load shift':'First Light',false):
  route('free','Sandbox',free?'Load colony':'Open colony',false)
 return `<div class="intro">
  <div class="intro-identity">
   <h2 id="welcomeTitle"><svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M42 25A18 18 0 1 1 23 6C8 12 12 40 33 33Q39 31 42 25" fill="currentColor"/>
    <path d="M8 41 40 7" stroke="currentColor" stroke-width="1.8"/><circle cx="35" cy="12" r="4" fill="#ffb344"/>
   </svg>Selene</h2>
   <div class="intro-sub">Fleet Operations</div>
  </div>
  <div class="intro-options">
   ${last?summary(last,sandbox):'<p>Turn lunar ice into air before the crew lands. Choose Open colony, then Fleet (O) to operate heavy machinery or dispatch a convoy.</p>'}
   <div class="intro-routes">${main}${other}</div>
   <div class="intro-links">
    <button type="button" data-do="saves">${icon('log')}Saves</button>
    <button type="button" data-do="guide">${icon('nav')}Field guide</button>
   </div>
  </div>
 </div>`
}
