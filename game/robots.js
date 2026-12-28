// ORBIT surface workers. Distance in metres, packs in Wh. One second of
// play is one plant minute, the same conversion used by the main grid.
import {progress,trips,deliver} from './sorties.js'
import {gaps,socket,reseat} from './circuits.js'
export const dock=[8,18.5,1.48],capacity=2200
const berth=i=>[dock[0]+(i? .6:-.6),dock[1]+.15]
const contract=id=>/^eva[0-2]$/.test(id)?Number(id[3]):-1
const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1])
export function bots(o){
 o.kitsLeft??=8;o.ingots??=0;o.metal??=0
 return o.bots??=[0,1].map(id=>{
  const [x,z]=berth(id)
  return {id,name:'ORBIT-0'+(id+1),x,z,yaw:0,wh:capacity,kw:0,job:'',ticket:'',status:'Ready',done:0,
   carry:'',mode:'dock',walk:0,work:0,rolling:false}
 })
}
export function claimed(o,i){
 return !!o.bots?.some(b=>b.job==='eva'+i||b.ticket==='eva'+i)
}
export function orders(o,i){
 const b=bots(o)[i],e=progress(o)
 return [
  ...trips.map((t,j)=>{
   const reason=e.done.includes(j)?'Complete':e.id===j?'Crew assigned':claimed(o,j)?'Worker assigned':''
   return {id:'eva'+j,label:t.name,detail:reason||t.reward,disabled:!!reason}
  }),
  {id:'patrol',label:'Line patrol',detail:'Reseat released cables and pipes on call',disabled:b.job==='patrol'},
  {id:'kits',label:'Unload Argo',detail:o.kitsLeft+' kits left · repeat to workshop',disabled:!o.kitsLeft||b.job==='kits'},
  {id:'metal',label:'Haul ingots',detail:'West cut → workshop · 20 kg per run',disabled:b.job==='metal'},
  {id:'recall',label:'Recall',detail:b.carry?'Finish delivery, then dock':'Cancel order and dock',disabled:!b.job}
 ]
}
export function assign(o,i,id){
 if(!o.crew||!bots(o)[i]||!orders(o,i).some(t=>t.id===id&&!t.disabled))return false
 const b=o.bots[i]
 b.job=id==='recall'?'':id
 b.wait=0
 // Never abandon reserved inventory. Finish any handoff before reassignment.
 if(b.carry)b.status='Finishing delivery'
 else if(b.mode==='dock')b.status=b.job?'Queued':'Ready'
 else if(b.mode!=='home'){
  b.ticket='';b.work=0;b.mode='home'
  b.path=b.past.reverse();b.status='Returning'
 }
 return true
}

// A metre-grid distance search only at dispatch. Pull the path straight
// where there is clear floor. Leave the workshop, array posts, parked
// Cruiser, skids and transfer lanes clear, including diagonal corners.
const walls=[[-13,0,5.1,2.6],[0,0,3.6,3],[12,0,4.6,3.5],[10,4,1.5,1.2],
 [-11,-12,2,1.65],[2,-12,2,1.65],[-4.8,10.6,.8,.8],[-5.9,0,3.5,1.2],[5.5,0,3.1,.8],
 [-12.5,3.7,1.4,1],[15,4.8,.9,1.2],[2.33,2.44,1,.9],[-7,-4.7,.9,1.1],[-3.8,-5.1,.9,1.1],[14,-5.5,.9,1.1],
 [-9,18,3.8,2.5],[6.7,12.9,3.95,2.96],[dock[0],dock[1]-.28,1.6,1.05],[30,-23,5.6,5.4],[-55,-12,2.1,10]]
function navigation(o){
 const width=129,size=width*width,at=(x,z)=>(z+64)*width+x+64
 const wall=new Uint8Array(size)
 for(const [x,z,r,d=r] of [...walls,...o.buildings.map(b=>[b.x,b.z,b.kind==='solar'?1.7:b.kind==='water'?2.35:2])]){
  for(let u=Math.max(-64,Math.ceil(x-r));u<=Math.min(64,x+r);u++)
   for(let v=Math.max(-64,Math.ceil(z-d));v<=Math.min(64,z+d);v++)wall[at(u,v)]=1
 }
 function clear(a,b){
  const n=Math.ceil(distance(a,b)*3)
  for(let i=1;i<n;i++)if(wall[at(Math.round(a[0]+(b[0]-a[0])*i/n),Math.round(a[1]+(b[1]-a[1])*i/n))])return false
  return true
 }
 const prev=new Int32Array(size),queue=new Int32Array(size)
 const neighbors=[1,-1,width,-width,width+1,width-1,-width+1,-width-1]
 return (a,b)=>{
  prev.fill(-1)
  const start=at(...a)
  let head=0,tail=1,best=3.16,end=-1
  queue[0]=prev[start]=start
  while(head<tail){
   const p=queue[head++],x=p%width,z=(p/width)|0
   const d=Math.hypot(x-64-b[0],z-64-b[1])
   if(d<best){end=p;best=d;if(d<=.99)break}
   if(!x||!z||x===128||z===128)continue
   for(const delta of neighbors){
    const q=p+delta
    if(prev[q]!==-1||wall[q])continue
    if(Math.abs(delta)>1&&Math.abs(delta)!==width){
     const row=Math.sign(delta)*width
     if(wall[p+row]||wall[q-row])continue
    }
    prev[q]=p;queue[tail++]=q
   }
  }
  if(end<0)return null
  const raw=[]
  for(let p=end;p!==start;p=prev[p])raw.push([p%width-64,((p/width)|0)-64])
  const path=[]
  while(raw.length){
   let n=0
   while(n<raw.length-1&&!clear(a,raw[n]))n++
   path.push(a=raw[n]);raw.length=n
  }
  return path
 }
}
const speed=loaded=>loaded?1.18:1.42
const drain=loaded=>(loaded?860:590)/60
const action=3.2
const home=b=>[b.id?9:7,20]
function launch(o,b){
 const job=b.job,j=contract(job),t=trips[j],e=progress(o)
 const cancelled=()=>{b.job='';b.status='Ready'}
 if(t&&(e.done.includes(j)||e.id===j)||job==='kits'&&!o.kitsLeft)return cancelled()
 if(job==='metal'&&!o.ingots){b.status='Waiting for ingots';return}
 let from=t?.from||[30,-16.5,'Argo'],to=t?.to||[-9,21,'Workshop']
 if(job==='metal')from=[-55,-3,'West cut']
 if(job==='patrol'){
  const gap=gaps(o).find(({b:g,k})=>g[k]&&!o.bots.some(p=>p.ticket==='patrol'&&p.line?.x===g.x&&p.line.z===g.z&&p.line.k===k))
  if(!gap){b.status='Watching lines';return}
  const p=socket(gap.b,gap.k)
  b.line={x:gap.b.x,z:gap.b.z,k:gap.k}
  from=[p.x,p.z,gap.k==='dc'?'DC socket':'Pipe coupling']
 }
 const path=navigation(o),start=home(b),out=path(start,from)
 const middle=out&&(job==='patrol'?[]:path(out.at(-1)||start,to))
 const back=middle&&path(middle.at(-1)||out.at(-1)||start,start)
 if(!back){b.status='Route obstructed';return}
 let pos=berth(b.id),need=0
 const cost=(points,loaded)=>{
  for(const p of points){need+=distance(pos,p)*drain(loaded)/speed(loaded);pos=p}
  need+=action*drain(loaded)
 }
 cost([start,...out],false);cost(middle,true);cost([...back,berth(b.id)],false)
 // Commit only when the entire run including handling and return is covered.
 if(need>capacity-100){b.status='Route exceeds range';return}
 if(b.wh<need+100){b.status='Waiting for charge';return}
 b.mode=job==='patrol'?'fix':'pick';b.ticket=job;b.status='To '+from[2]
 b.path=[start,...out];b.past=[berth(b.id)];b.drop=middle;b.back=[...back,berth(b.id)]
 b.dest=to[2];b.item=t?.item||(job==='kits'?'field kit':'20 kg ingot')
 b.work=0;b.kw=0
}
function handle(s,b,record){
 const o=s.o,id=b.ticket,j=contract(id)
 let message=''
 if(b.mode==='fix'){
  const {x,z,k}=b.line,g=o.buildings.find(c=>c.x===x&&c.z===z)
  if(g&&reseat(s,g,k,b.x,b.z))message=k==='pipe'?'Water pipe reseated':'Power restored'
 }else if(b.mode==='pick'){
  if(id==='kits'&&o.kitsLeft||id==='metal'&&o.ingots||j>=0){
   if(id==='kits')o.kitsLeft--
   if(id==='metal')o.ingots--
   b.carry=b.item;b.mode='drop';b.path=b.drop;b.status='To '+b.dest
   return
  }
  // Another carrier or a manual pickup took the last unit.
  b.back=b.past.reverse()
 }else if(j>=0){
  const crew=progress(o)
  if(crew.id!==j&&!crew.done.includes(j)){
   // Apply the same one-time reward as a crew EVA without replacing or
   // progressing a different contract the player may already be carrying.
   o.eva={done:crew.done,id:j,carry:true}
   try{if(deliver(s,b.x,b.z)==='done')message=trips[j].name}finally{o.eva=crew}
  }
 }else if(id==='kits'){o.parts++;message='Field kit delivered'}
 else if(id==='metal'){o.metal++;message='20 kg ingot delivered'}
 if(message){b.done++;record(o,b.name+' · '+message,'Returning to the charging berth.')}
 if(b.job===id&&(j>=0||id==='kits'&&!o.kitsLeft))b.job=''
 b.mode='home';b.ticket='';b.carry='';b.path=b.back;b.status='Returning'
}
function aim(b,yaw,dt){
 const d=Math.atan2(Math.sin(yaw-b.yaw),Math.cos(yaw-b.yaw))
 b.yaw+=Math.max(-dt*5,Math.min(dt*5,d))
}
export function robotStep(s,dt,take,enabled,record=()=>{}){
 const o=s.o
 if(!o?.crew)return
 for(const b of bots(o)){
  b.kw=0;b.rolling=false
  if(b.mode==='dock'){
   aim(b,0,dt)
   if(b.wh<capacity-.001){
    const kw=Math.min(1.6,(capacity-b.wh)*60/(dt*900))
    if(enabled)b.kw=kw*take(kw)
    b.wh=Math.min(capacity,b.wh+b.kw*dt*900/60)
    b.status=b.kw?'Charging':'Waiting for power'
    if(b.kw||b.wh<100)continue
   }else{b.wh=capacity;if(!b.job)b.status='Ready'}
   if(b.job){
    b.wait-=dt
    if(b.wait<=0){b.wait=1;launch(o,b)}
   }
   continue
  }
  b.wh=Math.max(0,b.wh-drain(b.carry)*dt)
  if(b.path.length){
   const [x,z]=b.path[0],dx=x-b.x,dz=z-b.z,d=Math.hypot(dx,dz),step=Math.min(d,speed(b.carry)*dt)
   // Reverse onto the contact plate with the pack towards the rack.
   const docking=b.mode==='home'&&b.path.length===1
   aim(b,docking?0:Math.atan2(dx,dz),dt)
   if(d){b.x+=dx*step/d;b.z+=dz*step/d;b.walk+=docking?-step:step;b.rolling=true}
   if(step===d){
    b.x=x;b.z=z
    if(b.mode==='pick'||b.mode==='fix')b.past.push(b.path[0])
    b.path.shift()
   }
  }else if(b.mode==='home'){
   b.mode='dock';b.status='Docked';b.wait=0
  }else{
   b.status=b.mode==='fix'?'Reseating':b.mode==='pick'?'Loading':'Unloading'
   b.work+=dt
   if(b.work>=action){b.work=0;handle(s,b,record)}
  }
 }
}
