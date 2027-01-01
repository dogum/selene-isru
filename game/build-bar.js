import {displayKey} from './controls-profile.js'
import {early,carried,aboard,countLeft} from './camp-kit.js'
import {Box3,Raycaster,Vector2,Vector3} from 'three'
import {catalogue,available,allBuildings,inspect,suggestSite} from './layout.js'
import {routeUI,lines,lineOpen,lineTool,portPlates} from './route-ui.js'
import {nodes} from './flow.js'
import {billText} from './recipes.js'
import {buildingPrice,buildingBill,linePrice,availableStock} from './factory-cost.js'
import {oreHint} from './geology.js'
import {icon} from './icons.js'

const groups={
 Power:['battery','solar','tower','farm','reactor','cell'],
 Lines:Object.keys(lines),
 Life:['home','water','plant','greenhouse','annex','thermal'],
 Mining:['miner','well','drill','relay'],
 Works:['bench','smelter','press','refinery','assembly','lab'],
 Logistics:['port','exchange','belt','pipe','warehouse','rack','tank','fuelTank','pad'],
 Field:['fieldSolar','fieldDrill','fieldPlant','fieldTank']
}
const grouped=new Set(Object.values(groups).flat())
const tau=2*Math.PI
const round=x=>Math.round(x*100)/100
const count=(n,label)=>n+' '+label+(n===1?'':'s')
const text=(el,str)=>{if(el.textContent!==str)el.textContent=str}
const tool=k=>k==='copy'||k==='remove'
const hotkeys={r:'rotate',x:'snap',q:'copy',delete:'remove',y:'suggest',u:'undo',e:'place',enter:'place',escape:'done',j:'grade',t:'plans',f:'free'}

// The row is a list of ordinary orders. It uses the same recipe, footprint,
// inventory checks and collider as single placement, including on rotated lots.
export function buildRow(start,end,spec,snap){
 const dx=end.x-start.x,dz=end.z-start.z,axis=Math.abs(dx)>=Math.abs(dz)?'x':'z'
 const c=Math.abs(Math.cos(start.yaw)),s=Math.abs(Math.sin(start.yaw))
 const size=axis==='x'?spec.w*c+spec.d*s:spec.w*s+spec.d*c
 const stride=snap?Math.ceil(size+.75):round(size+.75)
 const delta=end[axis]-start[axis],n=Math.min(200,1+Math.round(Math.abs(delta)/stride))
 return Array.from({length:n},(_,i)=>({...start,[axis]:round(start[axis]+Math.sign(delta)*i*stride)}))
}

// The shoulder camera can sit many metres behind the operator. Limit reach
// from the boots, never the camera. With a level gaze, carry at arm's reach
// beyond the footprint instead of throwing a ghost toward the horizon.
export function bootsSite(ray,feet,spec,height){
 const {origin:a,direction:d}=ray,[x,z]=feet
 const reach=Math.max(14,Math.hypot(spec.w,spec.d)*1.4)
 const tMax=Math.hypot(a.x-x,a.z-z)+reach+6
 const gap=t=>a.y+t*d.y-height(a.x+t*d.x,a.z+t*d.z)
 if(d.y<.24){
  const stride=tMax/24
  for(let i=1;i<=24;i++){
   let hi=stride*i
   if(gap(hi)>0)continue
   let lo=hi-stride
   for(let j=0;j<9;j++){
    const mid=(lo+hi)/2
    if(gap(mid)>0)lo=mid
    else hi=mid
   }
   const px=a.x+hi*d.x,pz=a.z+hi*d.z
   if(Math.hypot(px-x,pz-z)<=reach)return {x:px,z:pz}
   break
  }
 }
 if(d.y>.24)return null
 const length=Math.hypot(d.x,d.z)
 if(length<.001)return null
 const carry=Math.min(reach,Math.max(6,Math.hypot(spec.w,spec.d)*.62+3))
 const extent=d.y<0?carry+(reach-carry)*Math.min(1,-d.y*6):carry
 return {x:x+extent*d.x/length,z:z+extent*d.z/length}
}

function button(action,label,key=''){
 return '<button type="button" data-tool="'+action+'">'+label+(key?'<kbd data-shortcut="'+key+'">'+displayKey(key,'build')+'</kbd>':'')+'</button>'
}

export function buildBar({world,cam,colony,state,notify,audio,modal,order,endBatch,aim,preview,closeCard}){
 const trigger=document.querySelector?.('#ops [data-do="build"]')
 trigger?.setAttribute('aria-controls','build-kit')
 const root=document.createElement('section')
 root.id='build-kit'
 root.hidden=true
 root.setAttribute('aria-label','Build')
 root.innerHTML=
  '<svg id="build-row" aria-hidden="true"><path/><path/></svg>'+
  '<div id="build-ports" aria-hidden="true"></div>'+
  '<div id="build-caption" hidden></div>'+
  '<div id="build-strip">'+
   '<div id="build-line"><span></span><strong></strong></div>'+
   '<div class="build-row"><div id="build-tabs"></div>'+button('cargo','Cargo','M')+button('free','Free build','F')+button('plans','Plans','T')+button('view','','V')+button('done','Done','B')+'</div>'+
   '<div id="build-items"></div>'+
   '<div id="build-tools">'+button('place','Place','E')+button('grade','Send grader','J')+
    button('rotate','Rotate','R')+button('snap','','X')+button('suggest','Suggest','Y')+
    button('lower','Lower','[')+button('raise','Raise',']')+button('copy','Copy','Q')+button('remove','Remove','Del')+button('undo','Undo','U')+
    '<span id="build-help"></span></div>'+
  '</div>'
 document.body.append(root)
 const $=s=>root.querySelector(s),items=$('#build-items'),tabs=$('#build-tabs')
 const caption=$('#build-caption'),line=$('#build-line span'),stock=$('#build-line strong'),help=$('#build-help')
 const rowPaths=$('#build-row').children,strip=$('#build-strip')
 const buttons=Object.fromEntries(Array.from(root.querySelectorAll('[data-tool]'),b=>[b.dataset.tool,b]))
 const camera=world.camera,height=world.height
 const caster=new Raycaster(),ndc=new Vector2(),v=new Vector3(),bounds=new Box3()
 const plates=portPlates($('#build-ports'),project)
 const routing=routeUI({world,cam,state,colony,project,notify,audio,feedback({
  mark,note,desc,error,action,existing,from,options,tier,mode,material,back,lift
 }){
  text(line,desc)
  const upgrade=existing&&mode!=='power'&&existing.tier<3
  const fee=linePrice(state().o,mode,upgrade?existing.tier+1:tier,existing?.tier)
  text(stock,existing?(upgrade?'Upgrade · '+fee:'Installed'):fee)
  show(buttons.lower,!existing&&lift>=0)
  show(buttons.raise,!existing&&lift<3)
  buttonLabel('lower',lift>0?'↓ Lower':'↓ Bury')
  buttonLabel('raise',lift<0?'↑ Auto':lift?'↑ +'+lift+' m':'↑ Raise')
  buttons.lower.title='Bury this bend or span. Amber dashes show the underground part.'
  buttons.raise.title='Lift this bend or span onto piers. Automatic routes pass under traffic.'
  label(mark,note,!!error)
  buttons.place.classList.toggle('blocked',!!error)
  buttonLabel('place',action)
  show(buttons.snap,mode!=='power'&&(!existing||existing.tier<3))
  buttonLabel('snap',existing?'Upgrade':'Tier '+tier)
  buttons.snap.setAttribute('aria-pressed',false)
  buttons.snap._snapped=undefined
  show(buttons.rotate,options.length>1)
  buttonLabel('rotate',material?material+' ↻':'Cycle cargo')
  show(buttons.remove,!!existing)
  buttonLabel('remove','Cut line')
  show(buttons.undo,!!back)
  if(back)buttonLabel('undo',back)
  text(help,from?'Click another machine to branch':'Click machine · Empty ground bends')
 }})
 const over=()=>cam.mode==='overview'
 const free=()=>!!state().o?.layout?.freeBuild
 const inWorld=()=>state().o&&(state().story?.chapter??2)>=2&&!document.body.matches?.('.clean,.welcoming,.landing')&&!colony.atTitle&&!colony.motorActive&&!colony.film()&&(over()||cam.mode==='suit')
 let section='',kind='',yaw=0,snap=true,choices=[],sections=[],signature='',cursor=null,pinned=null,row=null
 let guiding=false,previousMode='',previousLock=false,barTop=0,lastAim=null,placed=null
 function active(){return !root.hidden}
 function show(button,yes){if(button.hidden===!!yes)button.hidden=!yes}
 function buttonLabel(key,str){
  const b=buttons[key]
  if(b.dataset.title!==str){
   b.dataset.title=str
   b.innerHTML=str+b.querySelector('kbd').outerHTML
  }
 }
 function library(){
  const s=state(),allowed=[...Object.keys(catalogue).filter(k=>available(s,k)),...Object.keys(lines).filter(k=>lineOpen(s,k))]
  const misc=allowed.filter(k=>!grouped.has(k))
  const groupMap=misc.length?{...groups,Other:misc}:groups
  sections=Object.keys(groupMap).filter(g=>groupMap[g].some(k=>allowed.includes(k)))
  if(!sections.includes(section))section=sections[0]
  choices=(groupMap[section]||[]).filter(k=>allowed.includes(k))
  const prices=choices.map(k=>lines[k]?lines[k].hint:buildingPrice(s,k))
  const key=[...allowed,section,kind,free(),!!(s.sandbox||s.o.free),...prices].join('|')
  if(key===signature)return
  signature=key
  tabs.innerHTML=sections.map(g=>'<button data-section="'+g+'" aria-pressed="'+(section===g)+'">'+g+'</button>').join('')
  items.innerHTML=choices.map((k,i)=>{
   const a=lines[k]||catalogue[k],cost=prices[i]
   return '<button data-kind="'+k+'" aria-pressed="'+(kind===k)+'" title="'+a.hint+'">'+
    '<kbd data-shortcut="'+(i+1)+'">'+displayKey(String(i+1),'build')+'</kbd>'+icon(a.icon||'build')+'<span>'+a.name+'<small>'+cost+'</small></span></button>'
  }).join('')
  for(const k of ['copy','remove'])buttons[k].setAttribute('aria-pressed',kind===k)
  buttons.free.setAttribute('aria-pressed',free())
  buttonLabel('free',free()?'Free build on':'Free build off')
  show(buttons.free,!s.o.growth&&!early(s.o)&&(s.sandbox||s.o.free))
  show(buttons.plans,!early(s.o))
  show(buttons.cargo,early(s.o))
  for(const k of ['lower','raise'])show(buttons[k],!!lines[kind])
  for(const k of ['copy','remove','undo'])show(buttons[k],!lines[kind]&&!(early(s.o)&&k==='copy'))
  buttonLabel('remove',early(s.o)?'Repack':'Remove')
  buttonLabel('rotate','Rotate')
  buttonLabel('undo','Undo')
  for(const k of ['suggest','rotate','snap'])show(buttons[k],!!catalogue[kind])
  show(buttons.place,!!kind)
  buttonLabel('place',kind==='remove'?'Remove':kind==='copy'?'Copy':'Place')
 }
 function price(spec){
  return [spec.cost&&count(spec.cost,'kit'),spec.frames&&count(spec.frames,'frame')].filter(Boolean).join(' + ')||'Free'
 }
 function setPicker(on){
  world.pickerOpen=on
  cam.syncPointer()
 }
 function reset(){
  routing.reset()
  plates()
  guiding=false
  row=cursor=pinned=lastAim=placed=null
  caption.hidden=true
  for(const path of rowPaths)path.removeAttribute('d')
  preview(null,'')
 }
 function close(){
  if(!active())return
  root.hidden=true
  trigger?.setAttribute('aria-expanded',false)
  document.body.classList.remove('building')
  kind=signature=''
  reset()
  setPicker(false)
 }
 function choose(k,b){
  if(k&&!tool(k)&&!lineOpen(state(),k)&&(!catalogue[k]||!available(state(),k)))return
  reset()
  kind=k
  yaw=b?.yaw||0
  if(k&&!tool(k)){
   section=Object.keys(groups).find(g=>groups[g].includes(k))||'Other'
   if(lines[k])routing.start(k,b?.from,b?.to)
   else if(b&&!b.id&&Number.isFinite(b.x)&&Number.isFinite(b.z))pinned={x:b.x,z:b.z}
  }
  setPicker(!k)
  library()
  update()
 }
 function open(k='',b=null){
  if(!inWorld())return
  if(early(state().o)&&!k){
   const o=state().o
   k=aboard(o)?.kind||carried(o)[0]?.kind||''
   if(!k&&!o.buildings.length&&!o.layout.items.length)return colony.action('camp.cargo')
  }
  if(k==='copy'&&b){k=b.kind}
  if(k&&!tool(k)&&!lineOpen(state(),k)&&(!catalogue[k]||!available(state(),k)))return notify('That plan is not available yet')
  if(!early(state().o)&&!Object.keys(catalogue).some(k=>available(state(),k)))return notify('Finish commissioning the plant to unlock construction')
  closeCard?.()
  if(modal.open)modal.close()
  root.hidden=false
  trigger?.setAttribute('aria-expanded',true)
  if(!over())cam.cancelWalk?.()
  document.body.classList.add('building')
  previousLock=cam.mouseLocked
  previousMode=cam.mode
  if(k==='remove'&&b?.id){
   order('remove',b.id)
   k=''
  }
  choose(k,b)
 }
 function ray(x,y){
  caster.setFromCamera(ndc.set(x*2/innerWidth-1,1-y*2/innerHeight),camera)
  return caster.ray
 }
 function point(x,y){
  const p=over()?cam.ground(x,y):bootsSite(ray(x,y),cam.getPosition(),catalogue[kind]||{w:1,d:1},height)
  if(!p)return null
  const grid=snap?Math.round:round
  return {x:grid(p.x),z:grid(p.z)}
 }
 function site(){
  const p=pinned||point(...(cursor||[innerWidth/2,innerHeight/2]))
  return p&&{x:p.x,z:p.z,kind,yaw}
 }
 function pick(x,y){
  const target=aim?.(x,y)
  if(target?.id&&catalogue[target.kind])return target
  const r=ray(x,y)
  let winner=null,dist=Infinity
  for(const b of allBuildings(state().o)){
   const a=catalogue[b.kind]
   if(!a)continue
   const c=Math.abs(Math.cos(b.yaw||0)),s=Math.abs(Math.sin(b.yaw||0))
   const dx=(c*a.w+s*a.d)/2,dz=(s*a.w+c*a.d)/2,h=height(b.x,b.z)
   bounds.min.set(b.x-dx,h-.1,b.z-dz)
   bounds.max.set(b.x+dx,h+a.h,b.z+dz)
   if(!r.intersectBox(bounds,v))continue
   const d=v.distanceToSquared(r.origin)
   if(d<dist){winner=b;dist=d}
  }
  return winner
 }
 function project(x,z,h=0){
  v.set(x,height(x,z)+h,z).project(camera)
  return [(v.x+1)*.5*innerWidth,(1-v.y)*.5*innerHeight,v.z]
 }
 function label(p,str,bad=false){
  if(!p||!str){caption.hidden=true;return}
  let [x,y,depth]=project(p.x,p.z,p.rise??(over()?0:catalogue[p.kind]?.h||0))
  caption.hidden=depth>1||depth< -1
  const guide=guiding||p.guide
  caption.classList.toggle('suggested',!!guide&&!bad)
  if(guide){
   const [fx,fz]=cam.getPosition()
   const edge=caption.hidden||x<38||x>innerWidth-38||y<60||y>barTop-20
   let arrow=''
   if(edge){
    const w=innerWidth/2,h=barTop/2
    let dx=x-w,dy=y-h
    if(caption.hidden){
     // A target behind the lens should indicate the shorter turn.
     dx=(p.x-fx)*camera.matrixWorld.elements[0]+(p.z-fz)*camera.matrixWorld.elements[2]<0?-1:1
     dy=0
    }
    const t=Math.min(Math.max(1,w-150)/Math.abs(dx||.001),Math.max(1,h-65)/Math.abs(dy||.001))
    x=w+t*dx;y=h+t*dy
    arrow='→↘↓↙←↖↑↗'[(Math.round(Math.atan2(dy,dx)*4/Math.PI)+8)%8]+' '
    caption.hidden=false
   }
   str=arrow+(guiding&&!bad?'Suggested site':str)+' · '+Math.round(Math.hypot(p.x-fx,p.z-fz))+' m'
  }
  text(caption,str)
  caption.classList.toggle('blocked',bad)
  const mid=Math.min(172,innerWidth/2)
  const px=Math.max(mid,Math.min(innerWidth-mid,x))
  const py=Math.max(64,Math.min(barTop-12,y-22))
  caption.style.transform='translate('+Math.round(px)+'px,'+Math.round(py)+'px) translate(-50%,-100%)'
 }
 function remember(e){
  if(guiding||e.pointerType!=='touch'&&cam.mouseLocked)return
  cursor=[e.clientX,e.clientY]
  pinned=null
 }
 function check(p){
  return p?inspect(state(),p,cam,height):{error:'Aim down at the ground'}
 }
 function lineCommand(key){
  update()
  if(!active())return
  routing.command(key)
  update()
 }
 function undo(){
  if(lines[kind])return lineCommand('undo')
  cancel()
  guiding=false
  pinned=placed=null
  order('undo')
  update()
 }
 function send(){
  if(!kind||row)return
  if(lines[kind])return lineCommand('place')
  if(tool(kind)){
   const b=lastAim
   if(!b)return notify('Point at a building')
   if(kind==='copy')open('copy',b)
   else order('remove',b.id)
  }else{
   const p=site(),result=check(p)
   if(result.error)return notify(result.error)
   if(!order('place',p)){placed=p;pinned=null;guiding=false;if(early(state().o))close()}
  }
  update()
 }
 function command(action){
  const s=state()
  if(s.o.growth&&action==='free')return
  if(early(s.o)&&['free','plans','copy','grade'].includes(action))return
  if(action==='done')return close()
  if(action==='cargo'){close();colony.action('camp.cargo');return}
  if(action==='plans'){close();colony.action('catalog');return}
  if(action==='view'){cam.ascend();return}
  if(action==='undo')return undo()
  if(action==='free'){order('free');update();return}
  if(action==='place')return send()
  if(lines[kind]&&['rotate','snap','remove','lower','raise'].includes(action))return lineCommand(action)
  if(action==='grade'){
   const p=kind&&!tool(kind)&&site()
   if(p&&check(p).rough&&!order('grade',p))pinned=p
   return
  }
  if(tool(action)){choose(kind===action?'':action);return}
  if(!catalogue[kind])return
  if(action==='rotate')yaw=(yaw+Math.PI/2)%tau
  if(action==='snap'){snap=!snap;pinned=null;guiding=false}
  if(action==='suggest'){
   if(guiding){pinned=null;guiding=false;update();return}
   const [x,z]=cam.framing||cam.getPosition()
   const p=suggestSite(s,site()||{x,z,kind,yaw},cam,height)
   if(!p)return notify('No clear site nearby')
   cursor=null
   pinned=p
   yaw=p.yaw??yaw
   const [px,py,depth]=project(p.x,p.z)
   if(!over())guiding=true
   else if(depth>1||depth< -1||px<20||py<25||px>innerWidth-20||py>barTop-25){
    cam.setCenter(p.x,p.z,Math.max(25,3*catalogue[kind].w))
    previousMode=cam.mode
   }
  }
  update()
 }
 root.onclick=e=>{
  const b=e.target.closest('button')
  if(!b)return
  const a=b.dataset
  if(a.section||a.kind)audio?.event('select')
  if(a.section){section=a.section;choose('')}
  if(a.kind)choose(a.kind)
  if(a.tool)command(a.tool)
 }

 // Shift-drag draws exact footprint outlines in the same projection as the
 // ghost. A blocked lot leaves a gap and consumes no stock.
 function trace(p,a){
  const c=Math.cos(p.yaw),s=Math.sin(p.yaw)
  let path=''
  for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   const [x,y]=project(p.x+(c*i*a.w+s*j*a.d)/2,p.z+(-s*i*a.w+c*j*a.d)/2)
   path+=(path?'L':'M')+Math.round(x)+' '+Math.round(y)
  }
  return path+'Z'
 }
 function rowSites(){
  return buildRow(row.start,site(),catalogue[kind],snap)
 }
 function drawRow(s){
  const sites=rowSites(),a=catalogue[kind]
  let yes='',no='',n=0,firstError='',blocked=''
  const bill=Object.entries(buildingBill(s,kind)).map(([k,q])=>[k,q,availableStock(s.o,k)])
  for(const p of sites){
   let error=check(p).error
   if(!free()&&!error){
    for(const [k,q,have] of bill)if(q*(n+1)>have+1e-8)error='Need '+billText({[k]:q*(n+1)-have})
   }
   if(p===sites[0])firstError=error
   const d=trace(p,a)
   if(error){no+=d;blocked||=error}
   else{yes+=d;n++}
  }
  rowPaths[0].setAttribute('d',yes)
  rowPaths[1].setAttribute('d',no)
  plates(row.start)
  preview(row.start,firstError)
  label(sites.at(-1),n+' / '+sites.length+' ready'+(blocked?' · '+blocked:''),!n)
  text(line,n+' × '+a.name+' · Release to place · Esc cancels')
 }
 function cancel(e){
  if(!row||e&&e.pointerId!==row.id)return
  row=null
  for(const p of rowPaths)p.removeAttribute('d')
 }
 function up(e){
  if(!row||row.id!==e.pointerId)return false
  if(!inWorld()||!over()||modal.open){cancel();return true}
  remember(e)
  const poses=rowSites()
  cancel()
  let n=0,error=''
  for(const p of poses){
   const problem=order('place',p,true)
   if(problem){error||=problem;continue}
   placed=p
   n++
  }
  if(n)endBatch()
  notify(n?n+' placed'+(error?' · '+(poses.length-n)+' skipped':'')+' · U to undo':'Row blocked · '+error)
  update()
  return true
 }
 function move(e){
  if(!active()||!kind||e.pointerType==='touch')return false
  if(cam.mouseLocked){
   if(!guiding&&(e.movementX||e.movementY))pinned=null
  }else remember(e)
  return !!row
 }
 function down(e){
  if(e.button===1&&!early(state().o)&&inWorld()&&!modal.open){
   const p=pick(...(cam.mouseLocked?[innerWidth/2,innerHeight/2]:[e.clientX,e.clientY]))
   if(p){e.preventDefault();open('copy',p);return true}
  }
  if(!active()||!kind)return false
  if(cam.mouseLocked){
   if(e.button===0)send()
   else if(e.button===2)choose('')
   return true
  }
  if(over()&&e.shiftKey&&e.button===0&&catalogue[kind]){
   e.preventDefault()
   remember(e)
   e.currentTarget.setPointerCapture(e.pointerId)
   row={id:e.pointerId,start:site()}
   return true
  }
  return false
 }
 function tap(e){
  if(!active())return false
  if(!kind){close();return true}
  remember(e)
  update()
  if(e.pointerType!=='touch')send()
  return true
 }
 function key(e){
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.target?.matches?.('input,textarea,select,[contenteditable]'))return false
  const k=e.key.toLowerCase()
  if(active()&&k==='h'){close();return false}
  if(!active()){
   if(k!=='b'||!inWorld()||colony.placing||modal.open)return false
   if(!e.repeat)open()
   e.preventDefault()
   return true
  }
  if(k==='enter'&&e.target?.matches?.('#build-kit button:focus-visible')){e.target.click();e.preventDefault();return true}
  let action=lines[kind]&&k==='['?'lower':lines[kind]&&k===']'?'raise':hotkeys[k]
  if(action==='grade'&&!checkableGrade()||action==='free'&&buttons.free.hidden)action=null
  if(k==='b')action='done'
  let n='123456789'.indexOf(k)
  const cycle=k===','||k==='.'
  if(!action&&n<0&&!cycle)return false
  e.preventDefault()
  if(e.repeat)return true
  if(row){
   if(k==='escape')cancel()
   return true
  }
  if(cycle){
   section=sections[(sections.indexOf(section)+sections.length+(k===','?-1:1))%sections.length]
   choose('')
  }else if(n>=0){
   if(choices[n])choose(choices[n])
  }else command(action)
  return true
 }
 function checkableGrade(){return !buttons.grade.hidden&&!!catalogue[kind]}
 document.addEventListener('keydown',e=>{
  if(!active()||modal.open||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z')return
  e.preventDefault()
  if(!e.repeat&&!row)undo()
 })
 window.addEventListener('blur',()=>cancel())
 function update(){
  if(!active())return
  if(!inWorld()||modal.open){close();return}
  if(previousMode!==cam.mode||previousLock!==cam.mouseLocked){
   cancel()
   cursor=null
   if(previousMode!==cam.mode){pinned=null;guiding=false}
   previousMode=cam.mode
   previousLock=cam.mouseLocked
  }
  const s=state(),o=s.o
  if(kind&&!tool(kind)&&!lineOpen(s,kind)&&!available(s,kind)){choose('');return}
  library()
  text(stock,early(o)?countLeft(o)+' foundations left':count(availableStock(o,'kits'),'kit')+(s.sandbox||o.free||o.components||available(s,'press')?'  ·  '+count(availableStock(o,'frames'),'frame'):''))
  const tip=!kind?', / .   Change group':over()?tool(kind)?'Click a building':early(o)?'Click clear ground':'Shift + drag a row':cam.mouseLocked?'Looking · Tab to point':'Pointing · Tab to look'
  text(help,tip)
  buttonLabel('view',over()?'Boots':'Overview')
  barTop=strip.getBoundingClientRect().top
  if(lines[kind]){
   show(buttons.grade,false)
   const [x,y]=cursor||[innerWidth/2,innerHeight/2]
   routing.update(x,y,point(x,y),!cursor)
   plates(null,world.routeAim)
   return
  }
  if(buttons.snap._snapped!==snap){
   buttonLabel('snap',snap?'Grid 1 m':'Free aim')
   buttons.snap.setAttribute('aria-pressed',snap)
   buttons.snap._snapped=snap
  }
  if(!kind){
   show(buttons.grade,false)
   text(line,early(o)?'Join taps with a cable, carry ice by belt or pipe water and oxygen.':'Choose a plan. Click to place, then keep building. Middle-click copies a machine.')
   return
  }
  if(tool(kind)){
   show(buttons.grade,false)
   buttons.place.classList.remove('blocked')
   const b=lastAim=pick(...(cursor||[innerWidth/2,innerHeight/2]))
   const action=kind==='remove'?'Remove':'Copy'
   plates(b)
   preview(b,b?(kind==='remove'?'Recycle':'Copy'):'')
   const held=b&&(kind==='remove'?b.starter:!available(s,b.kind))
   const reason=kind==='remove'?'Starter equipment stays in service':'Plan not available yet'
   label(b,b?held?reason:action+' · '+catalogue[b.kind].name:'',kind==='remove'||!!held)
   if(kind==='remove'&&b?.paid&&!held){
    const [kits,frames]=b.paid
    const refund=b.bill?billText(b.bill):kits||frames?price({cost:kits,frames}):''
    text(line,early(o)?'Repack '+catalogue[b.kind].name+' · recover one foundation':'Remove '+catalogue[b.kind].name+' · '+(refund?'Refund '+refund:'Built free')+' · U to undo')
   }else text(line,action+' · Point at a building'+(kind==='remove'?' to recover the full cost. U to undo.':' to match its type and rotation.'))
   return
  }
  if(row&&over()){drawRow(s);return}
  buttonLabel('suggest',guiding?'Unpin':'Suggest')
  if(cam.moving&&pinned&&!guiding)pinned=null
  const p=site(),a=catalogue[kind],{error,rough}=check(p)
  plates(p)
  if(placed&&p&&p.x===placed.x&&p.z===placed.z&&error?.startsWith('Clear the ')){
   preview(null,'')
   label(p,'✓ '+a.name+' placed')
   text(line,'Pick the next site · U to undo')
   show(buttons.grade,false)
   return
  }
  placed=null
  const ore=p&&['miner','drill'].includes(kind)?oreHint(o,p):''
  const survey=ore?' · '+ore:''
  text(stock,buildingPrice(s,kind))
  const coords=over()&&p&&innerWidth>820?p.x+' / '+p.z+' m · ':''
  const info=a.name+' · '+(p?(Math.round(yaw*180/Math.PI)%360)+'° · ':'')+coords+(error||a.hint)+survey
  buttons.place.classList.toggle('blocked',!!error)
  show(buttons.grade,!early(o)&&!!rough)
  text(line,info)
  preview(p,error)
  label(p,error||'✓ Fits · '+a.name+survey,!!error)
 }
 function route(mode,from,to){
  open(lineTool(mode),{from,to})
  if(!active()||!from||!to)return
  const list=nodes(state().o),a=list.find(n=>n.id===from),b=list.find(n=>n.id===to)
  if(!a||!b)return
  // Fit both sockets in the clear rectangle between the objective, HUD
  // and the actual top of the strip. The survey camera uses vertical span.
  const h=innerHeight,w=innerWidth
  const left=Math.min(325,w*.26),right=w-Math.min(100,w*.11)
  const top=Math.min(140,h*.23),bottom=Math.max(top+50,barTop-55)
  const span=Math.max(33,(Math.abs(a.x-b.x)+17)*h/(right-left),(Math.abs(a.z-b.z)+15)*h/(bottom-top))
  const x=(a.x+b.x)/2-(left+right-w)*span/(2*h)
  const z=(a.z+b.z)/2-(top+bottom-h)*span/(2*h)
  cam.setCenter?.(x,z,span)
  update()
 }
 const bar={open,route,close,clear:close,key,update,down,move,up,tap,cancel,
  get active(){return active()},get placing(){return active()&&!!kind}}
 world.buildInput=bar
 return bar
}
