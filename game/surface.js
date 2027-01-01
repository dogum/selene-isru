import {Box3,Raycaster,Vector2,Vector3} from 'three'

// A semantic hit target per physical item. Target the whole cable along its
// actual stake route, not the rectangular patch of earth inside its bends.
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n))
export function baseHeight(p,height){return Number.isFinite(p.y)?p.y:height(p.x,p.z)}
export function anchor(p,height,out){
 return out.set(p.x,baseHeight(p,height)+p.h*.63,p.z)
}
export function clearSight(camera,point,height){
 const {x,y,z}=camera.position
 const steps=Math.ceil(Math.hypot(point.x-x,point.z-z)/.85)
 for(let i=1;i<steps;i++){
  const u=i/steps
  if(height(x+(point.x-x)*u,z+(point.z-z)*u)>y+(point.y-y)*u+.08)return false
 }
 return true
}
// A free-pointer click through an open part of a large machine (panels,
// ladders, bucket wheels) should still reach the sky or terrain. Only
// refine actual clicks, leaving forgiving reticle and touch targets intact.
function visibleHit(cast,root){
 return cast.intersectObject(root,true).find(({object})=>{
  if(!object.isMesh||!object.material.visible)return false
  for(let p=object;p;p=p.parent)if(!p.visible)return false
  return true
 })
}
export function surfacePick(camera,items,height,px,py,width,screenHeight,boots=false,touch=false,roots=null){
 const cast=new Raycaster()
 cast.setFromCamera(new Vector2(2*px/width-1,1-2*py/screenHeight),camera)
 const {ray}=cast,box=new Box3(),point=new Vector3(),a=new Vector3(),b=new Vector3(),near=new Vector3()
 const pitch=2*Math.tan(camera.fov*Math.PI/360)/screenHeight
 let best=Infinity,found=null
 for(const p of items){
  const base=baseHeight(p,height),range=camera.position.distanceTo(anchor(p,height,a))
  if(boots&&range>39&&!p.path)continue
  const slack=clamp(range*pitch*(touch?8:3),.025,touch?.68:.32)
  box.min.set(p.x-p.w/2-slack,base-.06,p.z-p.d/2-slack)
  box.max.set(p.x+p.w/2+slack,base+p.h+slack,p.z+p.d/2+slack)
  if((!boots||range<=39)&&ray.intersectBox(box,point)){
   const root=roots?.[p.id]
   const hit=root?visibleHit(cast,root)?.point:point
   const score=hit?ray.origin.distanceTo(hit):Infinity
   if(score<best&&(!boots||clearSight(camera,hit,height))){best=score;found=p}
  }
  if(!p.path)continue
  for(let i=1;i<p.path.length;i++){
   const [x,z,h=p.rise??.12]=p.path[i-1],[u,v,k=p.rise??.12]=p.path[i]
   a.set(x,height(x,z)+h,z);b.set(u,height(u,v)+k,v)
   const d=ray.distanceSqToSegment(a,b,point,near)
   // Crossing service runs can lie within one pixel. Bias the hit toward
   // the closest centreline while still respecting obstructions.
   const along=ray.origin.distanceTo(point)+Math.sqrt(d)*2
   if(d>(.14+slack)**2||along>=best||boots&&(along>39||!clearSight(camera,near,height)))continue
   found=p;best=along
  }
 }
 return found
}

// Keep a reading next to its anchor. Prefer the open side of the machine
// and avoid both the camera centre and the primary objective.
export function cardPosition(x,y,w,h,width,height,guards){
 const gap=48,pad=10
 const choices=[[x+gap,y-h*.46],[x-w-gap,y-h*.46],[x-w/2,y+gap],[x-w/2,y-h-gap]]
 let cost=Infinity,best
 for(const [l,t] of choices){
  const left=Math.round(clamp(l,pad,Math.max(pad,width-w-pad)))
  const top=Math.round(clamp(t,pad,Math.max(pad,height-h-pad)))
  let score=Math.hypot(left-l,top-t)
  if(x>left-9&&x<left+w+9&&y>top-9&&y<top+h+9)score+=1000
  for(const r of guards)score+=Math.max(0,Math.min(left+w,r.right)-Math.max(left,r.left))*Math.max(0,Math.min(top+h,r.bottom)-Math.max(top,r.top))*.15
  if(score<cost){cost=score;best={left,top}}
 }
 return best
}

export const signals={broken:'!',power:'ϟ',waiting:'…',running:'✓',full:'■',idle:'Ⅱ'}
export function flag(p){return !!(p.alert||p.state==='broken'||p.state==='power')}
export function statusText(p){
 return (signals[p.state]||'•')+' '+p.status
}

// Report changes, not every frame of the same fault. Do not keep pointing
// at a stale cause when a repair or an automatic restart has cleared it.
export function alerts(){
 const seen=new Map()
 let active=null,until=0
 function poll(items,now,excluded){
  const reports=items.filter(p=>p.alert||p.state==='broken')
  const faults=reports.filter(p=>p.persistent||!p.parent||!reports.some(q=>q.id===p.parent))
  for(const [id,v] of seen)if(!faults.some(p=>p.id===id&&(p.incidentKey||p.status)===v))seen.delete(id)
  const fresh=p=>!seen.has(p.id)&&p.id!==excluded
  const next=faults.find(p=>p.persistent&&fresh(p))||faults.find(fresh)
  // A severed feeder stays visible until inspected or fixed. Yield to
  // additional incidents after the usual reading interval.
  if(active&&(!seen.has(active)||excluded===active||now>until&&
    (next||!faults.find(p=>p.id===active)?.persistent)))active=null
  if(!active&&next){active=next.id;until=now+8500;seen.set(next.id,next.incidentKey||next.status)}
  return faults.find(p=>p.id===active)
 }
 return {poll,dismiss(){active=null},reset(){active=null;seen.clear()}}
}
// A precise hit still selects the object under the pointer. On its card
// include the other silhouettes under one fingertip, even at region scale.
// Work in map metres so panning and changing the viewport never change IDs.
function cableGap(p,q){
 let gap=Infinity
 if(!p.path)return gap
 for(let i=1;i<p.path.length;i++){
  const [x,z]=p.path[i-1],[u,v]=p.path[i]
  const dx=u-x,dz=v-z,a=q.x-x,b=q.z-z
  const t=clamp((a*dx+b*dz)/(dx*dx+dz*dz||1),0,1)
  gap=Math.min(gap,Math.hypot(a-t*dx,b-t*dz)-Math.max(q.w,q.d)/2)
 }
 return gap
}
export function nearbyUnits(items,selected,ppm,touch=false){
 const p=items.find(a=>a.id===selected)
 if(!p||!(ppm>0))return []
 // At map scale the next readable caption can be a label-width away.
 // Narrow it continuously to a fingertip when individual models resolve.
 const radius=((touch?40:28)+24*clamp((8-ppm)/4,0,1))/ppm
 const choices=[],counts=new Map(),numbers=new Map()
 for(const a of items)counts.set(a.name,(counts.get(a.name)||0)+1)
 for(const a of items){
  const number=(numbers.get(a.name)||0)+1
  numbers.set(a.name,number)
  if(a===p)continue
  const dx=a.x-p.x,dz=a.z-p.z
  const gap=Math.hypot(Math.max(0,Math.abs(dx)-(a.w+p.w)/2),Math.max(0,Math.abs(dz)-(a.d+p.d)/2))
  if(Math.min(gap,cableGap(p,a),cableGap(a,p))>radius)continue
  const d=Math.round(Math.hypot(dx,dz))
  const bearing=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(Math.atan2(dx,-dz)*4/Math.PI)+8)%8]
  const name=counts.get(a.name)>1?a.name+' '+number:a.name
  choices.push({id:a.id,d,urgent:!!a.objective||flag(a),
   text:name+(a.objective||a.status?' · '+(a.objective||a.status):'')+(d?'   '+bearing+' '+d+' m':'')})
 }
 choices.sort((a,b)=>b.urgent-a.urgent||a.d-b.d)
 return choices
}
