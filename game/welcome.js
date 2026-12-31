import {sites,RIDGE} from './site-clock.js'
import {skyline} from './relief.js'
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

export function siteChoice(site,loaded){
 // Each silhouette is a 105-degree crop of the measured skyline.
 const heights=Array.from({length:71},(_,i)=>skyline(site,(i*1.5+(site===RIDGE?5:102))%360))
 const floor=Math.min(...heights),span=Math.max(...heights)-floor
 const trace=heights.map((v,i)=>i*2+','+(36-(v-floor)*25/(span||1)).toFixed(1)).join(' ')
 const scene='<svg aria-hidden="true" viewBox="0 0 140 46" preserveAspectRatio="none"><circle cx="90" cy="20" r="6"/><polygon points="0,46 '+trace+' 140,46"/><polyline points="'+trace+'"/></svg>'
 return '<button type="button" data-do="moon.'+site+'">'+scene+'<small>'+(loaded?'Resume · ':'')+(site===RIDGE?'South pole':'Apollo 17')+'</small><b>'+sites[site].name+'</b><span>'+(site===RIDGE?'Ice in shadow':'Iron-rich soil')+'</span></button>'
}
export function welcomeMarkup(campaign,free,saves={},landing){
 const main=route(landing?'load.pioneer':landing===undefined&&campaign?'load.auto':'firstLight','Campaign',landing||landing===undefined&&campaign?'Resume my colony':'Start my colony',true)
 const other=route('visit',saves.visit?'Resume visit':'Connecting ridge','Visit the finished colony',false)
 return `<div class="intro">
  <div class="intro-identity">
   <h2 id="welcomeTitle"><svg viewBox="0 0 48 48" fill="none" aria-hidden="true">
    <path d="M42 25A18 18 0 1 1 23 6C8 12 12 40 33 33Q39 31 42 25" fill="currentColor"/>
    <path d="M8 41 40 7" stroke="currentColor" stroke-width="1.8"/><circle cx="35" cy="12" r="4" fill="#ffb344"/>
   </svg>Selene</h2>
   <div class="intro-sub">From ice to orbit</div>
  </div>
  <div class="intro-options">
   ${landing?'<p>First landing · '+sites[landing.sim.o.moon.site].name+' · Day '+landing.sim.o.life.day+'</p>':landing===false?'<p>Fly down to an empty ridge. Build a home before dark.</p>':campaign?summary(campaign,false):'<p>Build a ship from the Moon and fly it to orbit.</p>'}
   <div class="intro-routes">${main}${other}</div>
   <div class="ls-title">Free build &nbsp; / &nbsp; NASA terrain</div>
   <div class="ls-sites">${Object.keys(sites).map(id=>siteChoice(id,saves[id])).join('')}</div>
   <div class="intro-links">
    ${landing?'<button type="button" data-do="new">New campaign</button>':''}
    ${free?'<button type="button" data-do="load.free">Open colony</button>':''}
    <button type="button" data-do="saves">${icon('log')}Saves</button>
    <button type="button" data-do="guide">${icon('nav')}Field guide</button>
   </div>
  </div>
 </div>`
}
