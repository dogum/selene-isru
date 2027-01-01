// The simulator's x is distance along the reference sphere. Longitude zero
// is the pad. Positive (eastward) motion runs clockwise from twelve o'clock.
import {R,MU,safeOrbit} from './flight.js'
const TAU=Math.PI*2,wrap=a=>a-TAU*Math.floor(a/TAU)
const clamp=n=>Math.max(-1,Math.min(1,n))
const point=(x,h)=>[x,h]
const distance=(x,y)=>Math.abs(wrap((x-y)/R+Math.PI)-Math.PI)*R

// Keep the actual track even if the pilot looks away, swaps views or saves.
// Record a few metres near the pad, longer chords during orbital coast.
export const trackLimit=144
export function recordTrack(f){
 const trail=f.track??=[[0,0]],prev=trail.at(-1)
 const threshold=f.alt<1200?20:f.alt<5000?250:f.phase==='orbit'||f.coast?80000:2400
 if(Math.abs(f.alt-prev[1])+distance(f.x,prev[0])<threshold)return
 trail.push(point(f.x,f.alt))
 if(trail.length>trackLimit)trail.shift()
}

// Osculating orbit if thrust stopped now. Sweep the true anomaly in the
// direction of travel. The inbound radius crossing is the first contact,
// including for retrograde and unbound incoming trajectories.
export function coastPath(f){
 const h=Math.max(0,f.alt),r=R+h,speed=Math.abs(f.vx),dir=f.vx<0?-1:1
 const momentum=speed*r,p=momentum**2/MU
 const ec=p/r-1,es=momentum*f.vy/MU,e=Math.hypot(ec,es)
 const phase=Math.atan2(es,ec),alpha=2/r-(speed**2+f.vy**2)/MU
 const low=p/(1+e)-R,high=alpha>0?(1+e)/alpha-R:Infinity
 const impact=low<=0&&(alpha>0||f.vy<0)
 const closed=!impact&&alpha>0,escape=!impact&&!closed
 const points=[point(f.x,h)]
 let span=TAU
 if(impact){
  // Subtract before multiplying to retain precision close to vertical.
  const ss=es*es+(p/r-p/R)*(p/r+p/R-2)
  const contact=Math.atan2(-Math.sqrt(Math.max(0,ss)),p/R-1)
  span=wrap(contact-phase)
  if(h===0&&f.vy<=0)span=0
 }else if(escape){
  // Stop drawing a departing hyperbola a lunar radius beyond this ship.
  span=Math.max(0,Math.acos(clamp((p/(r+R)-1)/e))-phase)
 }
 if(speed<1e-5){
  span=0
  if(f.vy>0)points.push(point(f.x,escape?h+R:high))
 }else{
  const count=closed?96:64
  for(let i=1;i<count;i++){
   const angle=span*i/count
   const den=p/r-2*ec*Math.sin(angle*.5)**2-es*Math.sin(angle)
   const alt=Math.max(0,p/Math.max(den,1e-22)-R)
   points.push(point(f.x+R*angle*dir,alt))
  }
 }
 const range=R*span*dir
 points.push(point(f.x+range,impact?0:closed?h:h+R))
 return {points,low,high,range,impact,closed,escape,safe:closed&&safeOrbit(low,high)}
}

const fmt=v=>v.toFixed(1)
const km=v=>v===Infinity?'Escape':Math.abs(v)<1e3?Math.round(v)+' m':(v/1e3).toFixed(1)+' km'
const path=(points,project)=>points.map((p,i)=>(i?'L':'M')+project(p).map(fmt).join(' ')).join('')
const cx=90,cy=90,ground=54
function dot([x,y],r,fill,edge='none'){
 return '<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+r+'" fill="'+fill+'" stroke="'+edge+'"/>'
}
function cross([x,y]){
 return '<path d="M-4 -4L4 4M4 -4L-4 4" transform="translate('+fmt(x)+' '+fmt(y)+')" stroke="#ffad5d" stroke-width="2.4"/>'
}
// Texture and reference marks are static. All moving geometry is derived
// from the current state or the bounded flight log, never from a preset.
const globe='<defs><radialGradient id="flLimb" cx=".27" cy=".19" r=".82">'+
 '<stop stop-color="#657989"/><stop offset=".58" stop-color="#34465b"/><stop offset="1" stop-color="#142334"/></radialGradient></defs>'+
 '<circle cx="90" cy="90" r="84" fill="none" stroke="#608dba" stroke-opacity=".28" stroke-dasharray="1 6.33"/>'+
 dot([cx,cy],ground,'url(#flLimb)','#8396a8')+
 '<g opacity=".36">'+[[73,63,13],[111,106,20],[60,103,7],[92,48,4],[99,78,7],[125,75,3],[64,117,3],[84,130,5]].map(([x,y,r])=>dot([x,y+1],r,'#8499a8')+dot([x,y],r,'#1c3043')).join('')+
 '</g><path d="M90 32L94 39H86Z" fill="#fff"/><text x="90" y="52" fill="#eee" text-anchor="middle" font-size="10">PAD</text>'
const stat=(label,value)=>'<div><small>'+label+'</small><b>'+value+'</b></div>'

export function orbitChart(f){
 const q=coastPath(f),end=f.phase==='landed'||f.phase==='failed'&&f.alt<=0
 const cut=q.safe?'#85e7bc':q.closed?'#ffc974':'#ffad5d'
 const predicted=end?'Contact':q.escape?'Escape':q.impact?'Surface hit':q.safe?'Closed orbit':'Outside corridor'
 const trail=[...(f.track||[]),[f.x,f.alt]]
 const peak=Math.max(24000,...q.points.map(p=>p[1]),...trail.map(p=>p[1]))
 // Orbit at 18 km is a single pixel at true scale. Preserve longitudes
 // exactly and label the vertical exaggeration.
 const project=([x,alt])=>{
  const r=ground+Math.max(0,alt)*26/peak
  return [cx+r*Math.sin(x/R),cy-r*Math.cos(x/R)]
 }
 const ship=project(trail.at(-1))
 const next=end?'':'<path d="'+path(q.points,project)+'" fill="none" stroke="'+cut+'" stroke-width="2" stroke-dasharray="4 3"/>'+
  (q.impact?cross(project(q.points.at(-1))):'')
 // Small local range plot shows even short, low trajectories that project
 // to a single dot at lunar scale. A vertical flight stays vertical.
 const chart=q.impact&&!end?'<svg viewBox="0 0 112 35" aria-hidden="true">'+
  '<path d="M4 30H108" stroke="#90aabc" stroke-width="1"/>'+
  '<path d="'+path(q.points,([x,h])=>[4+104*(x-f.x)/(q.range||1),30-26*h/Math.max(1,q.high===Infinity?f.alt:q.high)])+'" stroke="'+cut+'" stroke-width="1.6" fill="none"/>'+
  cross([q.range?108:4,30])+'</svg>':''
 const range=km(Math.abs(q.range))+(Math.abs(q.range)<1?'':q.range<0?' W':' E')
 const heading=end?'Ground track':f.phase==='orbit'?'Coasting':'If engines cut'
 const details=end?stat('Downrange',km(Math.abs(f.x))):q.impact?stat('To impact',range)+chart:
  stat('Low point',km(q.low))
 return '<div class="fl-chart" role="img" aria-label="'+heading+' · '+predicted+(q.impact&&!end?' in '+range:'')+'">'+
  '<svg viewBox="0 0 180 180" aria-hidden="true">'+globe+
  '<path d="'+path(trail,project)+'" stroke="#7cdfff" stroke-width="2" fill="none"/>'+next+
  dot(ship,6,'#a2ecff44')+dot(ship,3.4,'#fff','#16202b')+'</svg>'+
  '<div class="fl-orbit-read"><b style="color:'+cut+'">'+predicted+'</b>'+details+
  (!end?stat('High point',km(q.high)):'')+'</div></div>'+
  '<div class="fl-chart-key"><span>Flown</span><span style="color:'+cut+'">'+heading+'</span><small>Height ×'+Math.max(1,Math.round(26*R/ground/peak))+'</small></div>'
}
