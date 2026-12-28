import {windowAt} from './occupation.js'
import {freeFuel,rating,yieldKWh} from './night.js'
import {running} from './circuits.js'
import {icon} from './icons.js'
const fixed=n=>n.toFixed(1)
const esc=str=>String(str).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const pct=u=>Math.floor(u*100)+'%'
const minute=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60|0).padStart(2,'0')
const modes={night:'Shadow',backup:'Backup',off:'Off'}
const priorities={hab:'Habitat',share:'Shared',kite:'Kite'}
const explain={
 night:'Follow the habitat and radio load in shadow. Sunlight supplies the first share.',
 backup:'Start at 35% charge. Stop at 55%. The stack can also charge the battery.',
 off:'Keep the fuel cell idle. All stored gas stays in the tanks.',
 hab:'Keep 4.5 kg for power. Kite needs 13.5 kg in the tanks before each launch.',
 kite:'Keep 9 kg for the next flight. The stack can use only the surplus.',
 share:'Both systems can draw the last kilogram. The first to need it gets it.'
}
const button=(cmd,label,primary=false,disabled=false)=>'<button data-do="'+cmd+'"'+(primary?' class="primary"':'')+(disabled?' disabled':'')+'>'+label+'</button>'
function choices(setting,options,c){
 return '<div class="nw-choices" role="group" aria-label="'+(setting==='mode'?'Power mode':'Fuel priority')+'">'+Object.entries(options).map(([id,label])=>
  '<button aria-pressed="'+(c[setting]===id)+'" data-do="cell.'+setting+'.'+id+'">'+label+'</button>').join('')+'</div><p>'+explain[c[setting]]+'</p>'
}
function status(o){
 const c=o.cell
 if(!c)return 'Install the fuel cell'
 if(c.kw>0&&c.mode!=='off')return fixed(c.kw)+' kW on bus'
 if(c.mode==='off')return 'Switched off'
 if(!freeFuel(o))return o.fuel&&c.priority==='kite'?'Gas reserved for Kite':o.crack?'Waiting for fuel':'Start refining ice'
 if(c.mode==='backup'&&!c.standby)return 'Backup armed'
 if(c.mode==='night'&&!o.shadow)return 'Ready for shadow'
 return 'On standby'
}
function award(o){
 const c=o.cell,b=c.badge
 return '<div class="nw-award"><div class="nw-seal">'+icon('sun')+'</div><div>First Lunar Colony</div>'+
  '<p>Four crew through shadow '+b.cycle+' · '+b.duration+' s<br>'+b.kWh.toFixed(2)+' kWh from the stack · '+pct(b.charge)+' minimum charge</p></div>'+
  '<form id="christen"><label for="callsign">Colony name</label><div class="nw-choices"><input id="callsign" autocomplete="off" maxlength="24" placeholder="Shackleton" required value="'+esc(c.name)+'"><button class="primary" type="submit">'+(c.name?'Rename':'Name colony')+'</button></div></form>'+
  (c.name?button('tribute','Watch dedication'):'')+
  '<p>Saved with this shift. You can keep building and repeat every crossing.</p>'
}
function crossings(c){
 if(!c?.history?.length)return ''
 return '<details class="nw-reports"><summary>Recent crossings</summary>'+c.history.map(r=>
  '<div><b>Shadow '+r.cycle+' · '+r.duration+' s</b> · '+(r.problem?esc(r.problem):'Passed')+
  '<p>'+r.kWh.toFixed(2)+' kWh delivered · '+pct(r.charge)+' low<br>Lowest reserves · '+Math.round(r.oxygen*1000)+' g O₂ · '+r.water.toFixed(2)+' L</p></div>').join('')+'</details>'
}
function charter(s){
 const o=s.o,c=o.cell,r=c?.trial,last=c?.history[0]
 if(c?.badge)return award(o)
 const goal=(done,title,note,action)=>'<li class="'+(done?'met':'')+'"><span>'+icon(done?'sun':'frame')+'</span><div><b>'+title+'</b><p>'+note+'</p></div>'+(action||'')+'</li>'
 return '<h3>First Lunar Colony</h3><p>Earn the colony standard in one full shadow. Both starts qualify.</p><ul>'+
 goal(o.crew===4,o.crew+' of 4 aboard',o.crew===4?'Hold the full watch from dusk to dawn.':o.rotation?'Arrival in '+Math.ceil(o.rotation)+' s.':'Build Annex 02, then admit two crew before dusk.',o.crew===4?'':button('desk.settle','Crew'))+
 goal(r&&!r.problem,'Keep everyone supplied',r?.problem?esc(r.problem)+' · retry next shadow.':!running(o,'water')?'Connect a water station.':o.noLink?'Restore the relay.':'Keep the relay and purifier online. No outages or emergency packs.')+
 goal(r&&!r.problem&&(r.kWh>=3||r.charge>=.8),'Choose how to power the base',r?'Stack '+r.kWh.toFixed(2)+' / 3 kWh or hold 80% charge · low '+pct(r.charge):'Deliver 3 kWh from the stack or keep the battery at 80% or higher throughout.')+
 '</ul><div class="nw-message">'+(r?'Recording shadow '+r.cycle+' · '+Math.round(o.t-r.start)+' s elapsed':!c?'Install the stack to start logging at dusk.':last?.problem?'Last crossing · '+esc(last.problem)+'. Retry at dusk.':o.shadow?'Wait for a full crossing.':'Automatic recording starts at dusk.')+'</div>'
}
export function watchMarkup(s){
 const o=s.o,c=o.cell,w=windowAt(o.t),fuel=o.fuel||0
 const can=o.components>0&&o.parts>=2
 const meter='<div class="nw-meter" aria-hidden="true"><div style="width:'+fuel/18*100+'%"></div></div>'
 const ref=o.refinery?(button('cell.refine',o.crack?'Stop refining':'Refine',!o.crack)):
   button('cell.skid','Install skid',can,!can)
 const install=c?button('cell.view','View stack'):button('cell.install','Install stack',o.refinery&&can,!can||!o.refinery)
 const controls=c?'<h4>Fuel cell dispatch</h4>'+choices('mode',modes,c)+'<h4>Tank priority</h4>'+choices('priority',priorities,c):
   '<p>Each unit needs one frame and two kits. The crew connects both at the east yard.</p>'+
   '<div class="nw-note">'+o.components+(o.components===1?' frame':' frames')+' · '+o.parts+(o.parts===1?' kit':' kits')+' available</div><p>'+
   (!can?'Press a frame in Factory or print kits in the workshop.':'Select Refine to split field ice. The stack uses the gases for power and returns water to the habitat, then the ice store.')+'</p>'
 const online=o.refinery?(!o.crack?'Idle':c?.kw?'Stack active':o.fuel>=18?'Full':!o.raw?'No ice':o.refineryKW?fixed(o.refineryKW)+' kW':'Queued · grid priority'):'12 kW electrolysis'
 return '<div class="nw-banner"><span>'+icon(w.phase?'battery':'sun')+(w.phase?'Sunrise':'Shadow')+' in '+minute(Math.ceil(w.left))+'</span><span>'+fixed(o.raw)+' kg ice</span><span>'+pct(s.battery/s.cap)+' battery</span></div>'+
 '<div class="nw-grid"><section><div class="nw-line"><h3>Shared tanks</h3><strong>'+fuel.toFixed(2)+' / 18 kg</strong></div>'+meter+
 '<div class="nw-line nw-sub"><span>'+fixed(fuel/9)+' kg H₂ · '+fixed(fuel*8/9)+' kg O₂</span><span>'+(c?fixed(freeFuel(o)*yieldKWh)+' kWh usable':'9 kg per flight')+'</span></div>'+
 '<div class="nw-machines"><div class="nw-line"><div><b>Propellant skid</b><span>'+online+'</span></div>'+ref+'</div>'+
 '<div class="nw-line"><div><b>Fuel cell · '+rating+' kW</b><span>'+status(o)+'</span></div>'+install+'</div></div>'+
 controls+'</section><section>'+charter(s)+
 (c?'<div class="nw-stats"><div><span>Delivered</span>'+fixed(c.kWh)+' kWh</div><div><span>Water to Hab</span>'+fixed(c.water)+' L</div><div><span>Feed return</span>'+fixed(c.returned)+' kg</div></div>':'')+
 (c?.purge>=.05?'<p>'+fixed(c.purge)+' kg purged when both stores were full.</p>':'')+
 crossings(c)+'</section></div>'+
 '<div class="nw-links">'+button('grid','Grid')+button('desk.mill','Factory')+button('desk.fleet','Freight')+button('desk.port','Spaceport')+button('close','Back to site',true)+'</div>'
}
export function watchLine(o){
 const c=o.cell
 if(!c)return 'Use field ice for backup power. Bring four crew through a full shadow.'
 return status(o)+' · '+fixed(o.fuel)+' kg fuel · '+(c.badge?'Colony standard earned':c.trial?c.trial.kWh.toFixed(2)+' kWh this shadow':'Next watch at dusk')
}
export function dedicationMarkup(o){
 const c=o.cell,b=c.badge
 return '<div class="dedicated"><small>First Lunar Colony &nbsp; / &nbsp; South Pole</small><h2>'+esc(c.name)+'</h2><p>Reyes · Park · Imani · Costa</p><div>Shadow '+b.cycle+' &nbsp; · &nbsp; '+b.kWh.toFixed(2)+' kWh &nbsp; · &nbsp; '+pct(b.charge)+' minimum charge</div></div>'+button('close','Keep playing')
}
