// The route tool holds no stock, topology or simulation state. Every command
// rechecks both endpoints with the same live rules the preview used.
import {nodes,ports,links,connect,editLink} from './flow.js'
import {bindCircuit} from './circuits.js'
import {itemName,product,recipes,studies} from './recipes.js'
import {level,survey} from './elevation.js'
import {conveyorGroups} from './shared-lane.js'
import {catalogue} from './layout.js'

export const lines={
 wireRun:{name:'Cable',mode:'power',icon:'bolt',chapter:2,hint:'Join two power taps'},
 beltRun:{name:'Belt',mode:'belt',icon:'belt',chapter:3,hint:'Carry solids'},
 pipeRun:{name:'Pipe',mode:'pipe',icon:'pipe',chapter:4,hint:'Pump fluids'}
}
export const lineOpen=(s,k)=>!!lines[k]&&(!s.story||s.story.chapter>=lines[k].chapter)
export const lineTool=mode=>Object.keys(lines).find(k=>lines[k].mode===mode)
const name=m=>m==='power'?'Power':itemName(m)
const shortList=items=>items.slice(0,2).map(name).join(' / ')+(items.length>2?' +'+(items.length-2):'')
const tag=p=>p.side==='in'?'IN':p.side==='out'?'OUT':'↔'
const field=b=>b.kind==='well'||b.kind.startsWith('field')||b.field!=null

// Small projected port placards. The actual machine remains clickable across
// its full silhouette. In a crowd the direction glyph survives after the
// material label falls away. Reuse nodes instead of replacing DOM every tick.
export function portPlates(layer,project){
 const active=[]
 let n=0
 const used=[]
 function draw(p,detail=false,selected=false,goal=null){
  const [x,y,depth]=project(p.x,p.z,p.rise)
  if(depth<0||depth>=1||x<8||x>innerWidth-8||y<48||y>innerHeight-65||n>=80)return
  const key=p.mode==='power'?'ϟ':p.side==='in'?'IN':p.side==='out'?'OUT':'↔'
  const str=goal?key+' · '+goal:key+(detail&&p.mode!=='power'?' · '+shortList(p.items):'')
  const half=6+str.length*3.14
  let dy=0
  for(let i=0;i<4;i++){
   if(!used.some(u=>Math.abs(x-u.x)<half+u.half&&Math.abs(y+dy-u.y)<19))break
   if(!detail)return
   dy+=(p.side==='out'?-20:20)
  }
  used.push({x,half,y:y+dy})
  if(!active[n]){
   const el=document.createElement('span')
   layer.append(el);active.push(el)
  }
  const el=active[n++]
  el.hidden=false
  const cls=p.mode+(selected?' hot':'')+(goal?' goal':'')
  if(el.className!==cls)el.className=cls
  if(el.textContent!==str)el.textContent=str
  el.style.transform='translate('+Math.round(x)+'px,'+Math.round(y+dy)+'px) translate(-50%,-50%)'
 }
 return (pose,aim)=>{
  used.length=n=0
  if(pose&&!field(pose))for(const port of ports(pose))draw(port,true)
  if(aim){
   const loud=b=>b.id===aim.source||b.id===aim.hover||b.id===aim.suggested
   if(aim.suggested){
    for(const b of aim.list)if(b.id===aim.source||b.id===aim.suggested){
     const side=b.id===aim.source?'out':'in'
     const p=b.taps.find(p=>p.side===side)||b.taps[0]
     if(p)draw(p,true,true,b.name)
    }
   }
   for(const b of aim.list)if(loud(b)&&(!aim.suggested||b.id!==aim.source&&b.id!==aim.suggested))for(const p of b.taps)draw(p,true,true)
   for(const b of aim.list)if(!loud(b))for(const p of b.taps)draw(p)
  }
  for(let i=n;i<active.length;i++)active[i].hidden=true
 }
}
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const position=p=>p.rise==null?[p.x,p.z]:[p.x,p.z,p.rise]
const at=([x,z,rise])=>({x,z,rise})
const size=(b,k)=>b[k]||catalogue[b.kind]?.[k]||5

// A machine is the hit target. A small, precise port wins over its chassis.
// Matching the input first reverses the route without reversing the recipe.
function hit(list,p,project,x,y,over){
 let best=Infinity,pick=null
 for(const b of list){
  if(p){
   const dx=b.x-p.x,dz=b.z-p.z,c=Math.cos(b.yaw||0),s=Math.sin(b.yaw||0)
   const score=Math.max(Math.abs(dx*c-dz*s)/(size(b,'w')/2+.38),Math.abs(dx*s+dz*c)/(size(b,'d')/2+.38))
   if(score<1&&score+1<best){best=score+1;pick={b}}
  }
  if(!over){
   const [u,v,dep]=project(b.x,b.z,size(b,'h')*.48)
   const [u2,v2]=project(b.x,b.z,0)
   const score=Math.hypot(x-u,y-v)/Math.max(22,Math.hypot(u-u2,v-v2))
   if(dep>0&&dep<1&&score<1&&score+1<best){best=score+1;pick={b}}
  }
  for(const port of b.taps){
   const [u,v,dep]=project(port.x,port.z,port.rise)
   const score=Math.hypot(x-u,y-v)/(over?15:23)
   if(dep>0&&dep<1&&score<1&&score<best){best=score;pick={b,port}}
  }
 }
 return pick
}
export function pairs(from,to,mode){
 const result=[]
 for(const a of from)for(const b of to){
  if(a.mode!==mode||b.mode!==mode)continue
  const common=mode==='power'?['power']:a.items.filter(k=>b.items.includes(k))
  for(const item of common){
   if(mode!=='power'&&(a.side==='in'||b.side==='out')){
    if(a.side!=='out'&&b.side!=='in')result.push({a:b,b:a,item,reverse:true})
   }else{
    result.push({a,b,item})
    if(mode!=='power'&&a.side==='both'&&b.side==='both')result.push({a:b,b:a,item,reverse:true})
   }
  }
 }
 return result
}
// Prefer a live recipe match in either direction, including the lab's
// selected experiment. Never filter by demand. A player can wire next
// week's product before changing recipes, or recover a surplus by hand.
function matching(option,byId){
 const {a,b,item}=option,src=byId.get(a.node),dst=byId.get(b.node)
 const recipe=n=>recipes[product(n.b||n)]
 const output=recipe(src)?.outputs,input=recipe(dst)?.inputs
 const lab=dst.kind==='lab'&&studies[dst.b?.study]
 return (output?.[item]?2:0)+(input?.[item]?2:0)+(lab?.need?.[item]?3:0)
}
// Raise or bury the middle of the *surveyed* path. Straight-line
// quarter points can fall inside a machine bypassed by a detour.
function spanStakes(deck,rise){
 const d=[0]
 for(let i=1;i<deck.length;i++)d.push(d.at(-1)+Math.hypot(deck[i][0]-deck[i-1][0],deck[i][1]-deck[i-1][1]))
 return [.25,.75].map(t=>{
  const target=t*d.at(-1)
  let i=1
  while(i<deck.length-1&&d[i]<target)i++
  const a=deck[i-1],b=deck[i],u=(target-d[i-1])/(d[i]-d[i-1]||1)
  return [a[0]+u*(b[0]-a[0]),a[1]+u*(b[1]-a[1]),rise]
 })
}
export function routeUI({world,cam,state,colony,project,notify,audio,feedback}){
 let mode,source,firstSide,suggested,order=0,tier=1,lift=0,stakes=[],history=[],cached,focus=null
 function reset(){
  mode=source=firstSide=suggested=focus=world.routeAim=cached=null
  tier=1;lift=0;order=0;stakes=[];history=[]
 }
 function start(k,id,next){
  reset()
  mode=lines[k].mode
  source=id
  suggested=next
 }
 function choices(o){
  if(!cached||cached.o!==o||cached.rev!==o.flow?.rev||cached.build!==o.layout?.rev){
   const list=nodes(o).map(b=>({...b,taps:ports(b).filter(p=>p.mode===mode)}))
   cached={o,rev:o.flow?.rev,build:o.layout?.rev,list,byId:new Map(list.map(b=>[b.id,b]))}
  }
  return cached
 }
 function update(x,y,p,initial=false){
  const o=state().o,{list,byId}=choices(o),over=cam.mode==='overview'
  const from=byId.get(source)?.taps.length?byId.get(source):null,dest=byId.get(suggested)
  if(source&&!from){source=null;stakes=[]}
  const guided=initial&&dest&&from&&over
  const picked=guided?null:hit(list,p,project,x,y,over)
  if(!picked&&p&&lift)p={...p,rise:level[mode]+lift}
  const b=picked?.b,port=picked?.port||b?.taps.find(p=>p.side!=='in')||b?.taps[0]
  let desc=from?from.name+' · Choose the other machine or click ground for a bend':'Choose a machine at either end'
  let action='Start',error='',item='',existing,pair,options=[],length=0,below=false
  let start=from?.taps.find(p=>p.side===(firstSide||'out'))||from?.taps[0],end=port||p,mark=port||b||p,note=b?.name||''
  if(guided){
   action='Choose end'
   desc=from.name+' → '+dest.name+' · Click the inlet or add a bend'
   mark=end=dest.taps.find(p=>p.side==='in')||dest.taps[0]
   note='Click '+dest.name
  }else if(!from){
   if(!port)error=b?'No '+mode+' port':'Aim at a machine'
   else note+=(mode==='power'?' · Power tap':' · '+tag(port)+' '+shortList(port.items))
  }else if(from.id===b?.id){
   action='Unpin';note=from.name+' · Choose another start';end=null
  }else if(!b){
   action='Bend'
   if(!p)error='Aim down'
   else if(dist(stakes.length?at(stakes.at(-1)):start,p)<.35)error='Move further away'
   else if(stakes.length>=24)error='Choose a machine to finish'
   else note='Add bend'
   if(dest&&(!p||!stakes.length)){
    mark={...dest,guide:true,rise:size(dest,'h')}
    note='Aim at '+dest.name
   }
  }else{
   const prefer=picked.port?[picked.port,...b.taps.filter(t=>t!==picked.port)]:b.taps
   const outFirst=from.taps.slice().sort((a,b)=>Number(b===start)-Number(a===start))
   options=pairs(outFirst,prefer,mode)
   if(mode!=='power'&&options.length>1){
    for(const option of options)option.priority=matching(option,byId)
    options.sort((a,b)=>b.priority-a.priority)
   }
   if(picked.port)options.sort((a,b)=>Number(b.a===picked.port||b.b===picked.port)-Number(a.a===picked.port||a.b===picked.port))
   pair=options.length?options[order%options.length]:null
   if(!pair)error=b.name+' · '+(port?'No matching material':'No '+mode+' port')
   else{
    const {a,b:out,item:material,reverse}=pair
    start=reverse?out:a;mark=end=reverse?a:out
    item=material
    existing=links(o).find(l=>l.mode===mode&&(mode==='power'?(l.from===source&&l.to===b.id||l.from===b.id&&l.to===source):l.from===a.node&&l.to===out.node&&l.item===item))
    desc=byId.get(a.node).name+' → '+byId.get(out.node).name+' · '+name(item)
    if(existing){
     action=existing.paused?'Resume':'Pause'
     note=existing.paused?'Paused':existing.why||'Connected'
     desc+=' · '+note
    }else{
     action='Connect'
     note='✓ '+desc
    }
   }
  }
  const reverse=!!pair?.reverse,target=guided?dest.id:b?.id
  const plan=raw=>survey(o,mode,reverse?target:source,reverse?source:target,reverse?raw.slice().reverse():raw)
  let via=stakes,shared=false
  if(from&&start&&end&&lift&&!existing&&!stakes.length&&(b||guided)){
   const ends=[position(start),position(end)]
   const key=JSON.stringify([o.civil?.rev,source,target,reverse,lift,ends])
   if(cached.span!==key){
    cached.span=key
    const pins=spanStakes(plan(ends).deck,level[mode]+lift)
    cached.pins=reverse?pins.reverse():pins
   }
   via=cached.pins
  }
  const points=reverse?via.slice().reverse():via
  let path=[start,...via.map(at),end].filter(Boolean),peak=0
  if(existing){
   length=existing.length
   const original=existing.deck||[position(pair.a),...existing.points,position(pair.b)]
   path=(reverse?original.slice().reverse():original).map(at)
  }else if(start&&end&&path.length>1){
   if(pair)error=connect(o,pair.a.node,pair.b.node,mode,item,tier,points,true)
   const raw=path.map(position)
   const key=JSON.stringify([o.civil?.rev,source,target,reverse,raw])
   if(cached.key!==key){
    cached.key=key
    cached.profile=plan(raw)
   }
   const profile=cached.profile
   path=(reverse?profile.deck.slice().reverse():profile.deck).map(at)
   if(pair)error||=profile.error
   below=profile.deck.some(p=>p[2]<0)
   length=profile.length;peak=profile.peak
   if(pair&&!error&&lift&&!stakes.length&&(lift<0?!below:peak<1.2))error='Leave room for the ramps'
   if(pair&&!error&&mode==='belt'){
    const from=pair.a.node,to=pair.b.node
    const mates=links(o).filter(l=>l.from===from&&l.to===to&&l.mode===mode)
    if(mates.length){
     const candidate={from,to,tier,mode,deck:profile.deck,grounded:true}
     shared=conveyorGroups([...mates,candidate]).members.has(candidate)
     if(shared){action='Join belt';note='Mixed belt · '+name(item);desc+=' · Shared capacity'}
    }
   }
  }
  const info=from&&end?' · '+length.toFixed(1)+' m'+(peak>1.2?' · Bridge '+peak.toFixed(1)+' m':'')+(below?mode==='belt'?' · Tunnel':' · Trench':''):''
  world.routeAim={list,mode,start,end,source,hover:b?.id,reverse,path,bad:!!error,existing:existing?.id,suggested}
  focus={from,b,p,pair,existing,error,points,guided,shared,side:port?.side}
  feedback({mark,note:(error||note)+info,desc,error,action,existing,from,options,tier,mode,lift,
   material:item&&name(item),back:stakes.length?'Undo bend':from?'New start':history.length?'Undo line':''})
 }
 function command(key){
  if(!focus)return
  bindCircuit(state())
  const {from,b,p,pair,existing,error}=focus,o=state().o
  const changed=msg=>{colony.write();audio?.event('select');notify(msg)}
  function edit(link,cmd,msg){
   const failure=editLink(o,link.id,cmd)
   if(failure)return notify(failure)
   if(cmd==='remove')history=history.filter(id=>id!==link.id)
   changed(msg)
  }
  if(key==='lower'||key==='raise'){
   const step=mode==='belt'?3:1.5
   lift=key==='raise'?(lift<0?0:Math.min(3,lift+step)):(lift>0?lift-step:-1.5)
   audio?.event('select')
   return
  }
  if(key==='rotate'){if(focus.pair)order++;return}
  if(key==='snap'){
   if(mode==='power')return
   if(existing)return edit(existing,'upgrade','Line upgraded')
   tier=tier%3+1;return
  }
  if(key==='undo'){
   if(stakes.length){stakes.pop();return}
   if(source){source=suggested=null;order=0;return}
   const latest=links(o).find(l=>l.id===history.at(-1))
   if(latest)edit(latest,'remove','Line removed')
   return
  }
  if(key==='remove'&&existing)return edit(existing,'remove','Disconnected')
  if(key!=='place')return
  if(focus.guided)return notify('Click the marked machine or place a bend')
  if(error)return notify(error)
  if(existing)return edit(existing,'toggle',existing.paused?'Flow resumed':'Line paused')
  if(!from){source=b.id;firstSide=focus.side;order=0;audio?.event('select');return}
  if(b?.id===source){source=suggested=null;stakes=[];return}
  if(!b){stakes.push(position(p));audio?.event('select');return}
  const {a,b:out,item}=pair
  const fail=connect(o,a.node,out.node,mode,item,tier,focus.points)
  if(fail)return notify(fail)
  const added=links(o).find(l=>l.mode===mode&&l.from===a.node&&l.to===out.node&&(mode==='power'||l.item===item))
  if(added)history.push(added.id)
  stakes=[];order=0;lift=0;suggested=null
  changed(name(item)+(focus.shared?' joined the mixed belt · ':' connected · ')+from.name+' pinned for another line')
 }
 return {start,reset,update,command}
}
