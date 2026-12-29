// Overview is a projection of the colony. Reading this layer must never
// commission a machine, create a district, advance a clock or change a save.
import {Vector3} from 'three'
import {icon} from './icons.js'
import {annexSite} from './annex.js'
import {powerSites} from './authority.js'
import {channels,connected} from './circuits.js'
import {receiver} from './depot.js'
import {transit,vehicle} from './fleet.js'
import {yard,port} from './industry.js'
import {types} from './motor-line.js'
import {cut,location} from './quarry.js'
import {ridge} from './ridge.js'
import {stackSite} from './stack.js'
import {works,reason} from './works.js'

const equipment={
 battery:['Battery','battery'],solar:['Solar','sun'],relay:['Relay','drone'],
 water:['Water station','drop'],well:['Ice bore','ice'],tank:['Tank','drop'],
 drill:['Drill','grade'],plant:['Purifier','drop'],rack:['Kits','ice'],
 survey:['Surveyor','dispatch'],cassette:['Heat bank','bolt']
}
const base=[{x:-12,z:0},{x:0,z:0},{x:12,z:0},{x:-11,z:-12},{x:2,z:-12}]
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))

// Priority also defines the minimum readable scale. At region scale, keep
// one label per work site. At base scale, identify machines and vehicles.
// A fault and the player stay prominent regardless of the camera height.
export function landmarks(s,cam,ppm){
 const o=s.o,list=[]
 function add(id,name,symbol,p,priority,r=2,warning=''){
  if(!p||!Number.isFinite(p.x+p.z))return
  if(warning)priority=90
  if((priority<80&&ppm<3.6)||(priority<55&&ppm<8)||(priority<30&&ppm<14))return
  list.push({id,name,symbol,x:p.x,z:p.z,priority,r,warning})
 }
 const [x,z]=cam.getPosition()
 add('you','You','helmet',{x,z},100,.7)
 if(cam.destination){
  const gap=Math.hypot(cam.destination.x-x,cam.destination.z-z)
  add('goal',Math.ceil(gap)+' m','nav',cam.destination,99,.2)
 }
 const first=!o&&s.started&&!s.won&&!s.lost
 const hopper=first&&s.bin>=5&&!s.builtB?'Needs belt':''
 const air=first&&s.tank>=.159&&!s.builtP?'Needs pipe':o?.airCall&&s.buffer===0&&!s.split&&!s.tank?'Needs ice':''
 add('miner','Harvester','cut',base[0],73,2.4,hopper)
 add('plant','O₂ plant','o2',base[1],74,2.6,air)
 add('hab',ppm<3.6?'Hab 01':'Habitat','home',base[2],88,3.2,o?.refuge?'Crew in shelter':'')
 add('west','Solar','sun',base[3],65,2)
 if(s.solar)add('east','Solar','sun',base[4],30,2)
 add('rover',cam.rover.vehicle==='clv'?'CLV-1':'Cruiser','drive',cam.rover,
  Math.hypot(cam.rover.x,cam.rover.z)>40?85:68,3)
 if(!o)return list
 for(const [i,b] of o.buildings.entries()){
  const missing=channels(b).find(k=>!connected(b,k))
  const fault=missing==='dc'?'Connect power':missing?'Connect pipe':''
  const e=equipment[b.kind]
  if(e)add('built'+i,...e,b,40,2,fault)
 }
 if(!o.crew)return list
 add('argo','Argo','supply',{x:30,z:-23},66,4)
 add('bench','Workshop','build',{x:-9,z:18},69,2.5)
 if(o.annex)add('annex','Annex 02','home',annexSite(o),72,3)
 if(o.cell)add('stack','Fuel cell','bolt',stackSite,52)
 if(o.refinery)add('yard','Refinery','trade',yard,60,3)
 if(o.pad)add('port','Kite pad','supply',port,81,5)
 if(o.line?.store)add('works','South works','build',works,82,3,
  o.line.cell&&o.line.run&&!o.line.motor?reason(o):'')
 if(o.quarry){
  add('cut','West cut','grade',cut,82,3,o.quarry.hold)
  add('tipper','Tipper','cut',location(o.quarry),25)
 }
 for(const [k,p] of Object.entries(powerSites)){
  if(o.authority?.[k])add('power'+k,p.name,'bolt',p,k==='hub'?81:60,4)
 }
 add('depot','North Depot','trade',receiver,87,4)
 for(const p of ridge)add(p.name,p.name,'sun',p,p===ridge[0]?80:60,3)
 if(o.buildings.some(b=>b.kind==='relay')){
  for(const [i,p] of o.sites.entries()){
   const d=o.region?.districts[i]
   const active=d&&!['unknown','surveying','surveyed'].includes(d.status)
   // Before deployment, label the actual survey beacon. Once built, use
   // the plant location and the same local fault that appears on the Map.
   add('field'+i,p.name,p.scanned?'drop':'nav',active?d:p,86,3,d?.issue?d.alert:'')
   if(d)for(const a of d.items){
    if(a.state!=='planned'&&equipment[a.kind])add(a.id,...equipment[a.kind],a,24)
   }
  }
 }
 if(o.region?.watch||o.region?.districts.some(d=>d.built)){
  for(const a of o.region.hub.items)if(a.state!=='planned'&&equipment[a.kind])add(a.id,...equipment[a.kind],a,24)
 }
 for(const v of Object.values(o.motors?.units||{})){
  const id=types[v.kind][0],fault=/offline|blocked|exhausted|no grid|sheltering/i.test(v.hold)?v.hold:''
  add(id,id,'fleet',v,v.mode==='idle'?28:62,2.8,fault)
 }
 for(const n of [0,1]){
  const v=vehicle(o,n)
  if(v.route>=0&&o.sites[v.route])add('crawler'+n,'Crawler 0'+(n+1),'fleet',transit(v),62,2,v.wait)
 }
 if(o.civil?.pose)add('grader','GR-01','grade',o.civil.pose,48)
 for(const b of o.bots||[])add(b.name,b.name,'dispatch',b,b.rolling?54:20,.8,
  /route|service due|waiting for power/i.test(b.status)?b.status:'')
 return list
}

// If the player pans away keep a small bearing at the edge of the view.
// Pull it clear of the mission and navigation controls along the same ray.
function bearing(p,w,h,guards){
 const dx=p.x-w/2,dy=p.y-h/2,n=Math.hypot(dx,dy)
 if(n<1)return
 const u=dx/n,v=dy/n
 let t=Math.min(n,(w/2-12)/Math.abs(u),(h/2-12)/Math.abs(v))
 while(t>0){
  const x=w/2+u*t,y=h/2+v*t
  if(!guards.some(r=>x>r.left-10&&x<r.right+10&&y>r.top-10&&y<r.bottom+10))break
  t-=10
 }
 if(t<n)return {...p,x:w/2+u*t,y:h/2+v*t,bearing:Math.atan2(v,u)*180/Math.PI}
}

// Coordinates in CSS pixels, independent of GPU resolution. Reserve the
// heads-up display and earlier labels. When too tight, drop the name before
// dropping the glyph. Remember which side fit so panning won't swap sides.
const overlaps=(a,b)=>a.left<b.right+5&&a.right>b.left-5&&a.top<b.bottom+5&&a.bottom>b.top-5
export function layoutLabels(points,w,h,ppm,measure,reserved=[],previous=new Map()){
 const placed=[],occupied=reserved.slice()
 const dense=w<700||h<550,size=dense?12:14
 const line=size+2
 points.sort((a,b)=>b.priority-a.priority)
 for(const point of points){
  if(!Number.isFinite(point.x+point.y))continue
  const p=(point.id==='you'&&bearing(point,w,h,reserved))||point
  const {x,y}=p
  if(x<0||x>w||y<0||y>h)continue
  const guard=reserved.find(r=>x>r.left&&x<r.right&&y>r.top&&y<r.bottom)
  if(guard&&p.priority<80)continue
  const warn=!!p.warning
  const reach=clamp(ppm*p.r,9,55)+5
  const sides=previous.has(p.id)?[previous.get(p.id),0,1,2,3]:[0,1,2,3]
  const textWidth=Math.ceil(measure(p.name,size))
  let found=false
  for(let detail=warn?2:1;detail>=0&&!found;detail--){
   const caption=detail===2?Math.max(textWidth,Math.ceil(measure(p.warning,12))):textWidth
   const width=detail?caption+size+23:line+10,height=line+10+(detail===2?15:0)
   for(const side of sides){
    // At maximum zoom out the North Depot can sit behind the toolbar.
    const inset=guard?[y-guard.top,guard.bottom-y,x-guard.left,guard.right-x][side]+10:0
    if(inset>55)continue
    const dist=Math.max(reach,inset)
    const dx=side<2?0:(side===2?-1:1)*(dist+width/2)
    const dy=side>=2?0:(side===0?-1:1)*(dist+height/2)
    const left=Math.round(x+dx-width/2),top=Math.round(y+dy-height/2)
    const rect={left,top,right:left+width,bottom:top+height}
    if(left<6||top<6||rect.right>w-6||rect.bottom>h-6||occupied.some(b=>overlaps(b,rect)))continue
    // A caption must not cover the nearby machine it could be mistaken for.
    if(p.priority<99&&points.some(a=>a!==point&&a.priority>=Math.min(55,p.priority)&&
      a.x>left-7&&a.x<rect.right+7&&a.y>top-7&&a.y<rect.bottom+7))continue
    occupied.push(rect)
    placed.push({...p,...rect,width,height,detail,size,side})
    found=true
    break
   }
  }
 }
 return placed
}

const ns='http://www.w3.org/2000/svg'
function element(parent,kind,attrs){
 const node=document.createElementNS(ns,kind)
 for(const [key,val] of Object.entries(attrs))node.setAttribute(key,val)
 parent.append(node)
 return node
}
function makeTag(layer){
 const group=element(layer,'g',{})
 const leader=element(group,'line',{class:'ov-lead'})
 const dot=element(group,'circle',{r:2.5})
 const arrow=element(group,'path',{d:'M9 0 -6 -7 -3 0 -6 7Z',class:'ov-bearing'})
 const label=element(group,'g',{})
 const plate=element(label,'rect',{rx:6})
 const symbol=element(label,'g',{})
 const name=element(label,'text',{})
 const issue=element(label,'text',{class:'ov-reason'})
 return {group,leader,dot,arrow,label,plate,symbol,name,issue}
}
function place(tag,p){
 const {group,leader,dot,arrow,label,plate,symbol,name,issue}=tag
 const key=[p.id,p.name,p.warning,p.symbol,p.detail,p.size,p.width].join('|')
 if(tag.key!==key){
  tag.key=key
  const special=p.id==='you'||p.id==='goal'
  const warn=!!p.warning
  group.setAttribute('class',special?'ov-hero':warn?'ov-alert':'ov-site')
  dot.setAttribute('r',special?3.9:2.5)
  plate.setAttribute('width',p.width)
  plate.setAttribute('height',p.height)
  // Only constant icon paths are parsed. Names and status from saved
  // records are always inserted as text, never as markup.
  symbol.innerHTML=warn?'<svg viewBox="0 0 24 24"><path d="M12 3 22 21H2ZM12 9v5m0 3v1" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>':icon(p.symbol)
  const svg=symbol.firstElementChild
  svg.setAttribute('x',p.detail?7:5)
  svg.setAttribute('y',5)
  svg.setAttribute('width',p.size+2)
  svg.setAttribute('height',p.size+2)
  name.textContent=p.detail?p.name:''
  name.setAttribute('font-size',p.size)
  issue.textContent=p.detail===2?p.warning:''
  for(const text of [name,issue])text.setAttribute('x',p.size+15)
  name.setAttribute('y',p.size+3)
  issue.setAttribute('y',p.size+18)
 }
 const x=Math.round(p.x),y=Math.round(p.y),ax=p.left-x,ay=p.top-y
 const pose=[x,y,ax,ay,p.width,p.height,p.bearing].join()
 if(tag.pose===pose)return
 tag.pose=pose
 const offscreen=p.bearing!=null
 dot.style.display=offscreen?'none':''
 arrow.style.display=offscreen?'':'none'
 if(offscreen)arrow.setAttribute('transform','rotate('+p.bearing+')')
 group.setAttribute('transform','translate('+x+' '+y+')')
 label.setAttribute('transform','translate('+ax+' '+ay+')')
 leader.setAttribute('x2',clamp(0,ax,ax+p.width))
 leader.setAttribute('y2',clamp(0,ay,ay+p.height))
}

export function overviewLabels(w,$){
 const layer=element(document.body,'svg',{id:'overview-labels','aria-hidden':'true'})
 $('stage').after(layer)
 const scenePoint=new Vector3(),tags=new Map(),widths=new Map()
 const context=document.createElement('canvas').getContext('2d')
 document.fonts?.ready.then(()=>widths.clear())
 function measure(text,size){
  const k=size+'#'+text
  if(!widths.has(k)){
   if(widths.size>512)widths.clear()
   context.font='600 '+size+'px Space,Arial,sans-serif'
   widths.set(k,context.measureText(text).width)
  }
  return widths.get(k)
 }
 const hud=['mission','resources','ops','weather','task','views','entry','guideview','toast','benchmark']
  .map($).concat(document.querySelector('header')).filter(Boolean)
 let guards=[],dirty=true,stamp='',sides=new Map()
 const observer=new ResizeObserver(()=>{dirty=true})
 for(const a of hud)observer.observe(a)
 function draw(sim,cam){
  const active=cam.mode==='overview'&&!document.body.matches('.landing,.welcoming,.placing,.clean')&&!$('modal').open
  if(!active){
   if(stamp){stamp='';layer.style.display='none';sides.clear()}
   return
  }
  const width=innerWidth,height=innerHeight,ppm=height/cam.overviewSpan
  const view=[width,height,document.body.className].join()
  if(dirty||stamp!==view){
   guards=hud.map(a=>a.getBoundingClientRect()).filter(r=>r.width&&r.height)
   dirty=false
  }
  if(!stamp)layer.style.display='block'
  stamp=view
  const alpha=clamp((w.camera.matrixWorld.elements[9]-.87)/.13,0,1)
  layer.style.opacity=alpha
  if(alpha===0)return
  const points=[]
  for(const p of landmarks(sim,cam,ppm)){
   const v=scenePoint.set(p.x,w.height(p.x,p.z),p.z).project(w.camera)
   if(v.z < -1||v.z>1)continue
   p.x=(1+v.x)*width*.5;p.y=(1-v.y)*height*.5
   points.push(p)
  }
  const visible=layoutLabels(points,width,height,ppm,measure,guards,sides)
  sides.clear()
  for(const p of visible){
   if(!tags.has(p.id))tags.set(p.id,makeTag(layer))
   place(tags.get(p.id),p);sides.set(p.id,p.side)
  }
  for(const [id,tag] of tags)if(!sides.has(id)){tag.group.remove();tags.delete(id)}
 }
 return draw
}
