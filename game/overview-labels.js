import {owns} from './vehicle-access.js'
// Overview is a projection of the colony. Reading this layer must never
// commission a machine, create a district, advance a clock or change a save.
import {baseHeight,clearSight,statusText,flag,nearbyUnits} from './surface.js'
import {Vector3} from 'three'
import {posts,host} from './outposts.js'
import {icon} from './icons.js'
import {annexSite} from './annex.js'
import {powerSites} from './authority.js'
import {channels,connected} from './circuits.js'
import {receiver,north} from './depot.js'
import {camp} from './occupation.js'
import {transit,vehicle} from './fleet.js'
import {yard,padOf} from './industry.js'
import {moved} from './layout-site.js'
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
 if(o?.camp&&!o.life.morning){
  for(const [i,b] of o.camp.cargo.entries())add('hold'+i,'Hold '+(i+1),'dispatch',b,85,5)
  return list
 }
 if(o?.visit&&cam.mode==='overview')return list
 const first=!o&&s.started&&!s.won&&!s.lost
 const hopper=first&&s.bin>=5&&!s.builtB?'Needs belt':''
 const air=first&&s.tank>=.159&&!s.builtP?'Needs pipe':o?.airCall&&s.buffer===0&&!s.split&&!s.tank?'Needs ice':''
 add('miner','Harvester','cut',base[0],73,2.4,hopper)
 add('plant','O₂ plant','o2',base[1],74,2.6,air)
 add('hab',ppm<3.6?'Hab 01':'Habitat','home',base[2],88,3.2,o?.refuge?'Crew in shelter':'')
 add('west','Solar','sun',base[3],65,2)
 if(s.solar)add('east','Solar','sun',base[4],30,2)
 if(owns(o,'cruiser'))add('rover',cam.rover.vehicle==='clv'?'CLV-1':'Cruiser','drive',cam.rover,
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
 if(o.cell)add('stack','Fuel cell','bolt',moved(o,'cell')||stackSite,52)
 if(o.refinery)add('yard','Refinery','trade',moved(o,'refinery')||yard,60,3)
 if(o.pad)add('port','Kite pad','supply',padOf(o),81,5)
 if(o.line?.store)add('works','South works','build',moved(o,'warehouse')||works,82,3,
  o.line.cell&&o.line.run&&!o.line.motor?reason(o):'')
 if(o.quarry){
  add('cut','West cut','grade',cut,82,3,o.quarry.hold)
  add('tipper','Tipper','cut',location(o.quarry),25)
 }
 for(const [k,p] of Object.entries(powerSites)){
  if(o.authority?.[k])add('power'+k,p.name,'bolt',moved(o,{hub:'tower',solar:'farm',fission:'reactor'}[k])||p,k==='hub'?81:60,4)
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
  if(!owns(o,v.kind))continue
  const id=types[v.kind][0],fault=/offline|blocked|exhausted|no grid|sheltering/i.test(v.hold)?v.hold:''
  add(id,id,'fleet',v,v.mode==='idle'?56:62,2.8,fault)
 }
 for(const n of [0,1]){
  const v=vehicle(o,n)
  if(owns(o,n?'crawler2':'crawler')&&v.route>=0&&o.sites[v.route])add('crawler'+n,'Crawler 0'+(n+1),'fleet',transit(v),62,2,v.wait)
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
// A screen row index bounds collision checks to the labels and machine
// centres that can actually overlap. This is rebuilt in screen space so
// camera rotation, changing fonts and narrow viewports all agree.
function rowIndex(points,reserved,h){
 const rows=new Map(),row=y=>Math.floor(y/48)
 function get(y){
  if(!rows.has(y))rows.set(y,{points:[],rects:[]})
  return rows.get(y)
 }
 function insert(rect){
  const end=row(Math.min(h,rect.bottom))
  for(let y=row(Math.max(0,rect.top));y<=end;y++)get(y).rects.push(rect)
 }
 for(const p of points)if(p.y> -8&&p.y<h+8)get(row(p.y)).points.push(p)
 for(const rect of reserved)insert(rect)
 return {insert,blocked(rect,p){
  const end=row(rect.bottom+7),limit=Math.min(p.priority,55)
  for(let y=row(rect.top-7);y<=end;y++){
   const band=rows.get(y)
   if(!band)continue
   for(const b of band.rects)if(overlaps(b,rect))return true
   if(p.priority>=99)continue
   for(const a of band.points)if(a!==p&&a.priority>=limit&&
     a.x>rect.left-7&&a.x<rect.right+7&&a.y>rect.top-7&&a.y<rect.bottom+7)return true
  }
  return false
 }}
}
const sideOrder=[[0,1,2,3],[1,0,2,3],[2,0,1,3],[3,0,1,2]]
export function layoutLabels(points,w,h,ppm,measure,reserved=[],previous=new Map()){
 const placed=[],occupied=reserved.slice(),index=rowIndex(points,reserved,h)
 const dense=w<700||h<550,size=dense?12:14
 const line=size+2
 points.sort((a,b)=>b.priority-a.priority)
 for(const point of points){
  if(!Number.isFinite(point.x+point.y))continue
  const p=((point.id==='you'||point.objective)&&bearing(point,w,h,reserved))||point
  const {x,y}=p
  if(x<0||x>w||y<0||y>h)continue
  const guard=reserved.find(r=>x>r.left&&x<r.right&&y>r.top&&y<r.bottom)
  if(guard&&p.priority<80)continue
  const warn=!!p.warning
  const reach=clamp(ppm*p.r,9,55)+5
  const sides=sideOrder[previous.get(p.id)??0]
  const textWidth=Math.ceil(measure(p.caption||p.name,size))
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
    let left=Math.round(x+dx-width/2),top=Math.round(y+dy-height/2)
    if(p.objective){
     if(side<2)left=clamp(left,6,w-width-6)
     else top=clamp(top,6,h-height-6)
    }
    const rect={left,top,right:left+width,bottom:top+height}
    if(left<6||top<6||rect.right>w-6||rect.bottom>h-6||index.blocked(rect,point))continue
    occupied.push(rect);index.insert(rect)
    placed.push({...p,...rect,width,height,detail,size,side})
    found=true
    break
   }
   // An objective trapped between two HUD edges can still fit diagonally.
   // Try the nearest unoccupied corner before sacrificing its action line.
   if(!found&&p.objective){
    const xs=[6,w-width-6,Math.round(x-width/2)],ys=[6,h-height-6,Math.round(y-height/2)]
    const blocked=[...occupied,{left:x-8,right:x+8,top:y-8,bottom:y+8}]
    for(const r of blocked){
     xs.push(Math.ceil(r.right)+6,Math.floor(r.left)-width-6)
     ys.push(Math.ceil(r.bottom)+6,Math.floor(r.top)-height-6)
    }
    let best=Infinity,choice
    for(const left of xs)for(const top of ys){
     if(left<6||top<6||left+width>w-6||top+height>h-6)continue
     const cost=(left+width/2-x)**2+(top+height/2-y)**2
     if(cost>=best)continue
     const rect={left,top,right:left+width,bottom:top+height}
     if(!blocked.some(r=>overlaps(r,rect))){best=cost;choice=rect}
    }
    if(choice){
     occupied.push(choice);index.insert(choice)
     placed.push({...p,...choice,width,height,detail,size,side:0})
     found=true
    }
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
 const key=[p.id,p.name,p.caption,p.objective,p.interactive,p.warning,p.status,p.symbol,p.detail,p.size,p.width,p.state,p.fault,p.aimed].join('|')
 if(tag.key!==key){
  tag.key=key
  const special=p.id==='you'||p.id==='goal'
  const warn=p.fault??!!p.warning
  group.setAttribute('class',(p.objective?'ov-objective':special?'ov-hero':warn?'ov-alert':'ov-site')+(p.aimed?' ov-aimed':''))
  group.dataset.state=p.state||''
  if(p.interactive){
   label.dataset.unit=p.id
   label.setAttribute('role','button')
   label.setAttribute('aria-label',p.name+(p.objective||p.status?' · '+(p.objective||p.status):''))
  }
  else{
   delete label.dataset.unit
   label.removeAttribute('role')
   label.removeAttribute('aria-label')
  }
  dot.setAttribute('r',p.objective?5:special?3.9:2.5)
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
  name.textContent=p.detail?p.caption||p.name:''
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

// Reuse the strategic landmarks for scale and priority. Boots show just a
// few nearby tags. A vehicle keeps its instruments and one destination.
export function fieldLabels(sim,cam,field,ppm,camera,height){
 const boots=cam.mode==='suit',drive=cam.mode==='drive'
 // During an automated run, point downrange instead of back at our own
 // cab. Use the same stopping coordinates as the vehicle controller.
 const dest=drive&&cam.rover.autopilot
 if(dest){
  const stops=[camp,north,...ridge,...(sim.o?.sites||[])]
  const name=stops.find(a=>Math.hypot(a.x-dest.x,a.z-dest.z)<1)?.name||'Waypoint'
  const d=Math.ceil(Math.hypot(cam.rover.x-dest.x,cam.rover.z-dest.z))
  const action=field.items.find(a=>a.objective)?.objective||'On course'
  return [{id:'course',name,symbol:'nav',x:dest.x,z:dest.z,r:1.25,caption:name+' · '+d+' m',
   priority:130,interactive:false,fault:false,objective:action,warning:action}]
 }
 const list=drive?[]:landmarks(sim,cam,boots?30:ppm)
 // The visit is a town map. A place label selects its actual host, while
 // every machine and route remains pickable in the scene and card selector.
 const town=sim.o?.visit&&cam.mode==='overview'
 const names=town&&new Map()
 if(town)for(const p of posts){
  const b=host(sim.o,p.key)
  if(b&&!names.has(b.id))names.set(b.id,p.title)
 }
 const points=[],mark=new Map(list.map(p=>[p.id,p])),v=new Vector3(),minor=[]
 if(!boots)for(const p of list)if(p.id==='you'||p.id==='goal')points.push(p)
 for(const a of field.items){
  if(a.id===field.selected&&!a.sortie||drive&&!a.objective)continue
  const match=mark.get(a.id),fault=flag(a),aimed=a.id===field.target
  const place=town&&names.get(a.instance)
  if(town&&!place&&!fault&&!aimed&&!a.objective)continue
  const cross=a.path||a.id==='pipe'||a.id==='belt'
  if((boots||drive)&&!aimed&&!a.objective){
   const reach=fault?28:cross?7:15
   if((a.x-camera.position.x)**2+(a.z-camera.position.z)**2>reach*reach)continue
  }
  const freight=a.id.startsWith('lineL')&&a.icon==='lines'
  const priority=a.objective?130:aimed?98:fault?90:freight?58:match?.priority??(cross?12:a.instance?40:25)
  const target=a.sortie||a
  const data={id:a.id,name:target.name,symbol:a.icon,x:target.x,z:target.z,r:match?.r||Math.min(2.7,a.w*.42),
   priority,interactive:!drive,state:a.state,fault,aimed,status:a.status,objective:a.objective}
  if(town){
   if(place&&!fault&&!aimed&&!a.objective){
    data.priority=80
    data.name=place
   }
   if(a.objective||fault||aimed)data.warning=a.objective||statusText(a)
   points.push(data)
   continue
  }
  if(boots||drive){
   const distance=camera.position.distanceTo(v.set(a.x,baseHeight(a,height)+a.h*.8,a.z))
   if(!a.objective){
    if(!aimed&&(distance>(fault?28:cross?7:15)||!sim.started&&a.id!=='miner'))continue
    const view=v.clone().project(camera)
    if(view.z>1||Math.abs(view.x)>1||Math.abs(view.y)>1||!aimed&&!clearSight(camera,v,height))continue
    data.priority+=Math.max(0,18-distance)
   }else{
    const [x,z]=drive?[cam.rover.x,cam.rover.z]:cam.getPosition()
    data.caption=target.name+' · '+Math.ceil(Math.hypot(x-target.x,z-target.z))+' m'
   }
   data.r=1.25
  }else if(!a.objective&&!fault&&!match&&ppm<(freight?4:cross?33:a.instance?8:14)){
   if(ppm<6||a.instance)minor.push(data)
   continue
  }
  if(a.objective)data.warning=a.objective
  else if(boots||fault||freight||ppm>=10)data.warning=statusText(a)
  points.push(data)
 }
 // At regional scale give each hidden group a clickable owner. An isolated
 // rover or bore retains a name even if it missed the landmark cutoff.
 if(minor.length){
  const spacing=28/ppm,index=new Map()
  const cell=(x,z)=>Math.floor(x/spacing)*65536+Math.floor(z/spacing)
  function insert(b){
   const key=cell(b.x,b.z)
   if(!index.has(key))index.set(key,[])
   index.get(key).push(b)
  }
  for(const b of points)if(b.interactive)insert(b)
  for(const a of minor){
   let owner,gap=spacing**2
   const key=cell(a.x,a.z)
   for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
    const nearby=index.get(key+i*65536+j)
    if(!nearby)continue
    for(const b of nearby){
     const d=(a.x-b.x)**2+(a.z-b.z)**2
     if(d<=gap){gap=d;owner=b}
    }
   }
   if(owner)owner.count=(owner.count||0)+1
   else{points.push(a);insert(a)}
  }
 }
 for(const p of points)if(p.count&&!p.objective)p.caption=p.name+'   +'+p.count
 return points
}

// Project a goal even when the player is facing away. Behind-camera
// perspective reverses X. Use the camera's own right axis to pick the turn.
export function projectLabel(p,v,camera,width,height){
 v.applyMatrix4(camera.matrixWorldInverse)
 if(v.z>=-camera.near){
  if(!p.objective)return false
  p.x=v.x<-.001?-width:width*2;p.y=height/2
  return true
 }
 v.applyMatrix4(camera.projectionMatrix)
 if(v.z>1&&!p.objective)return false
 p.x=(1+v.x)*width*.5;p.y=(1-v.y)*height*.5
 return true
}

// This lives on the equipment card, never over empty terrain. Selection
// is by immutable ID, so a passing vehicle cannot steal a pending choice.
function stackPicker($){
 let select,owner='',previous='',source,lastItems,lastPpm
 return (field,ppm)=>{
  const card=$('unit'),id=field?.selected
  source=field
  if(!id||!card){
   owner=''
   if(select)select.hidden=true
   return
  }
  if(!select){
   select=document.createElement('select')
   select.className='ov-stack'
   select.setAttribute('aria-label','Select nearby equipment')
   select.onkeydown=e=>e.stopPropagation()
   select.onchange=()=>{
    const next=select.value
    select.selectedIndex=0
    select.blur()
    if(next)source?.select?.(next)
   }
   card.querySelector('.unit-bar').after(select)
  }
  if(owner===id&&(document.activeElement===select||lastItems===field.items&&Math.abs(ppm-lastPpm)<.01))return
  lastItems=field.items;lastPpm=ppm
  const choices=nearbyUnits(field.items,id,ppm,matchMedia('(pointer:coarse)').matches)
  select.hidden=!choices.length
  const key=id+'|'+choices.map(a=>a.id+'|'+a.text).join('|')
  owner=id
  if(key===previous)return
  previous=key
  const header=new Option('Pick nearby  ·  '+choices.length,'')
  header.disabled=true
  select.replaceChildren(header,...choices.map(a=>new Option(a.text,a.id)))
  select.selectedIndex=0
 }
}

export function overviewLabels(w,$){
 const layer=element(document.body,'svg',{id:'overview-labels','aria-label':'Colony equipment'})
 // A pan, pinch or scroll starting on a name still belongs to the camera.
 // The stage captures the pointer. Only a short tap selects the named item.
 const stage=$('stage')
 layer.addEventListener('wheel',e=>stage.onwheel(e),{passive:false})
 layer.addEventListener('pointerdown',e=>{
  if(e.target.closest('[data-unit]'))stage.onpointerdown(e)
 })
 layer.addEventListener('click',e=>{
  const button=e.target.closest('[data-unit]')
  if(button)w.selectUnit?.(button.dataset.unit)
 })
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
 const picker=stackPicker($),arrows=new Set()
 const hud=['navhud','radar','mission','resources','ops','weather','task','views','entry','guideview','toast','benchmark','modal']
  .map($).concat(document.querySelector('header')).filter(Boolean)
 let guards=[],dirty=true,stamp='',sides=new Map()
 const observer=new ResizeObserver(()=>{dirty=true})
 for(const a of hud)observer.observe(a)
 function draw(sim,cam,field){
  const boots=cam.mode==='suit',dialog=$('modal')
  const local=boots||cam.mode==='drive'
  arrows.clear()
  w.selectUnit=(id,locate=false)=>field?.select?.(id,locate||!local&&arrows.has(id),arrows.has(id))
  picker(cam.mode==='overview'?field:null,innerHeight/cam.overviewSpan)
  const active=field&&(!dialog.open||!dialog.matches(':modal'))&&(!local||!cam.transitioning)
  if(!active){
   if(stamp){stamp='';layer.style.display='none';sides.clear()}
   return
  }
  const width=innerWidth,height=innerHeight,ppm=local?14:height/cam.overviewSpan
  const view=[width,height,document.body.className,dialog.open].join()
  if(dirty||stamp!==view){
   guards=hud.filter(a=>a!==dialog||dialog.open).map(a=>a.getBoundingClientRect()).filter(r=>r.width&&r.height)
   dirty=false
  }
  if(!stamp)layer.style.display='block'
  stamp=view
  const alpha=local?1:clamp((w.camera.matrixWorld.elements[9]-.87)/.13,0,1)
  layer.style.opacity=alpha
  if(alpha===0)return
  const points=[]
  const objects=new Map(field.items.map(a=>[a.id,a]))
  for(const p of fieldLabels(sim,cam,field,ppm,w.camera,w.height)){
   const a=objects.get(p.id)
   const y=a?.sortie?w.height(p.x,p.z)+(local?1.25:0):a?baseHeight(a,w.height)+(local?.78*a.h:0):w.height(p.x,p.z)
   if(projectLabel(p,scenePoint.set(p.x,y,p.z),w.camera,width,height))points.push(p)
  }
  const protectedAreas=guards.slice()
  for(const id of ['unit','use-hint','incident','chapter-end']){
   const node=$(id)
   if(node&&!node.hidden)protectedAreas.push(node.getBoundingClientRect())
  }
  if(boots)protectedAreas.push({left:width/2-15,right:width/2+15,top:height/2-15,bottom:height/2+15})
  const visible=layoutLabels(points,width,height,ppm,measure,protectedAreas,sides)
  if(boots)visible.splice(width<700?2:4)
  sides.clear()
  for(const p of visible){
   if(p.objective&&p.bearing!=null)arrows.add(p.id)
   if(!tags.has(p.id))tags.set(p.id,makeTag(layer))
   place(tags.get(p.id),p);sides.set(p.id,p.side)
  }
  for(const [id,tag] of tags)if(!sides.has(id)){tag.group.remove();tags.delete(id)}
 }
 return draw
}
