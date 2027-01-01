// Press the stock that actually exists. Stacked slag was already metered
// as an exit from the factory when the stacker moved it to the spoil bin.
import {availableStock,pay} from './factory-cost.js'
import {powered} from './flow.js'
import {converted} from './tracer.js'
import {earned} from './progression.js'
import {bank,vertex,reserved,fieldLimit} from './civil.js'
import {routeAudit} from './elevation.js'
import {yardBodies} from './solids.js'
import {hits} from './shapes.js'
import {elevation} from './relief.js'

const kg=30,blocks=6,period=10,load=4
const allowed=o=>o.moon&&earned(o,'salvage')
const shops=o=>o.layout.items.filter(b=>!b.starter&&b.field==null&&(b.kind==='press'||b.kind==='bench')&&!b.off&&powered(o,b.id))
const bins=o=>o.layout.items.filter(b=>b.kind==='warehouse'&&b.released?.slag>0)
const piled=o=>bins(o).reduce((n,b)=>n+b.released.slag,0)
const ledger=o=>o.masonry??={bricks:0,pressed:0,spent:0,job:null}
export const insulation=b=>(b.masonry?.wall ? .24 : 0)+(b.masonry?.cover ? .18 : 0)
function press(o,n){
 if(o.masonry?.job)return 'Press already in use'
 const b=shops(o)[0]
 if(!b)return 'Connect a press or workshop to power'
 const loose=Math.max(0,n*kg-piled(o))
 const receipt=pay(o,{slag:loose})
 if(!receipt)return 'Need '+(n*kg)+' kg of slag · collect at the smelter or warehouse'
 for(const [id,k,q] of receipt){
  const src=o.layout.items.find(a=>a.id===id)
  if(src)converted(o,src,{[k]:q},{})
 }
 let left=n*kg-loose
 for(const bin of bins(o)){
  const q=Math.min(left,bin.released.slag)
  bin.released.slag-=q
  left-=q
  if(left<=1e-9)break
 }
 ledger(o).job={id:b.id,n,t:0}
 return b.id+' · pressing '+(n*blocks)+' bricks'
}
// Keep the waiting charge when a machine loses power or is dismantled.
// A replacement machine may take over on the following workshop cycle.
export function masonryStep(o,dt,take){
 const m=o.masonry,j=m?.job
 if(!j)return
 const b=o.layout.items.find(b=>b.id===j.id)
 if(!b||b.off||!powered(o,b.id)){
  const spare=shops(o)[0]
  if(spare)j.id=spare.id
  return
 }
 const rate=take(load,b.id)
 b.kw=load*rate;b.rate=rate;b.state=rate?'running':'power';b.why=rate?'Pressing slag bricks':'No power'
 j.t+=dt*rate
 if(j.t+1e-8<period)return
 j.t=Math.max(0,j.t-period)
 m.bricks+=blocks;m.pressed+=blocks
 if(!--j.n)m.job=null
}

const coords=([x,z]=[])=>[Math.round(x),Math.round(z)]
function pave(o,along,pos,height){
 const [x,z]=coords(pos)
 if(!Number.isFinite(x+z)||Math.max(Math.abs(x),Math.abs(z))+8>fieldLimit(o))return 'Stay inside the survey'
 const point=(u,v=0)=>along?{x:x+u,z:z+v}:{x:x+v,z:z+u}
 const road={paved:true,type:'road',custom:true,radius:2,track:[point(-6),point(6)],fieldName:'Brick road'}
 const c=bank(o),ids=[],bodies=yardBodies(o)
 if(c.roads.some(r=>r.paved&&r.track.every((a,i)=>a.x===road.track[i].x&&a.z===road.track[i].z)))return 'Already paved here'
 const h=height||((x,z)=>elevation(o.moon.site,x,z))
 for(let u=-6;u<=6;u++){
  const p=point(u)
  if(bodies.some(b=>hits(b,p.x,p.z,2.27,0,3.32)))return 'Move the road clear of buildings, lines and landers'
  if(reserved(o,p.x,p.z,2))return 'The grader has reserved this ground'
  for(let v=-2;v<=2;v++){
   const q=point(u,v),id=vertex(q.x,q.z)
   if(c.cells[id]?.[2]>=2)return 'Keep clear of protected ground'
   const y=h(q.x,q.z)
   if(!Number.isFinite(y)||Math.max(Math.abs(y-h(q.x+1,q.z)),Math.abs(y-h(q.x,q.z+1)))>.23)return 'Grade the slope before paving'
   ids.push(id)
  }
 }
 // A preview must never edit an existing deck. Check the full street
 // envelope including shoulders and underground crossings before paying.
 const preview={...o,civil:{...c,roads:[...c.roads,road]}}
 if(routeAudit(preview).length>routeAudit(o).length)return 'Move clear of a line or tunnel it beneath the road'
 for(const id of ids)c.cells[id]=[c.cells[id]?.[0]||0,1,1]
 c.changed=ids;c.rev++
 c.roads.push(road)
 return ''
}
export function masonryOrder(o,arg,port,position,height){
 if(!allowed(o))return 'Complete Slag works at the lab'
 if(arg==='press')return press(o,port==='four'?4:1)
 if((o.masonry?.bricks||0)<blocks)return 'Press six slag bricks first'
 let result
 if(arg==='road'){
  if(!['ew','ns'].includes(port))return 'Choose the direction of your road'
  const error=pave(o,port==='ew',position,height)
  if(error)return error
  result='12 m brick road · compacted and open to traffic'
 }else{
  const b=o.layout.items.find(b=>b.id===port&&b.kind==='home')
  if(!b||!['wall','cover'].includes(arg))return 'Choose a habitat'
  if(b.masonry?.[arg])return 'Already insulated'
  ;(b.masonry??={})[arg]=true
  result=b.id+' · '+insulation(b).toFixed(2)+' kW less heating'
 }
 o.masonry.bricks-=blocks;o.masonry.spent+=blocks
 return result
}

const act=(id,label,off=false)=>'<button data-do="masonry.'+id+'"'+(off?' disabled':'')+'>'+label+'</button>'
export function masonryPanel(o,position){
 const back='<div class="gt-actions"><button data-do="grow.salvage">Slag works in Colony</button></div>'
 if(!allowed(o))return '<p>A lab studying Slag works can turn smelter waste into thermal shielding and hard roads.</p>'+back
 const m=o.masonry,j=m?.job,n=m?.bricks||0,stack=piled(o),total=stack+availableStock(o,'slag')
 const at=o.layout.items.find(b=>b.kind==='warehouse'&&(b.overflow?.stack||b.released?.slag>0))
 const tools=shops(o),busy=j&&tools.find(b=>b.id===j.id)
 const hold=!tools.length?'Power a press or workshop.':j?busy?j.id+' · '+j.n*blocks+' bricks due in '+Math.ceil(j.n*period-j.t)+' powered seconds':'Waiting for power.':'The normal recipe resumes when pressing ends.'
 const [x,z]=coords(position)
 return '<div class="growth"><div class="gt-summary"><strong>'+n+' bricks</strong><span>'+total.toFixed(1)+' kg slag · '+stack.toFixed(1)+' kg above reserve</span></div>'+
  '<article class="gt-info"><h3>Press a batch</h3><p>30 kg makes six bricks in 10 s at 4 kW. The press takes slag from heaps before loose stock. '+hold+'</p>'+
  '<div class="gt-actions">'+act('press','6 bricks · 30 kg',!!j||!tools.length||total<kg)+act('press.four','24 bricks · 120 kg',!!j||!tools.length||total<kg*4)+'</div>'+
  '<p>Run a belt from a smelter to a warehouse and switch on the stacker. Watch the heap grow as the furnace pours.'+
  (o.visit?' Visit the Foundry to see Meridian’s stacker.':'')+'</p>'+
  (at?'<div class="gt-actions"><button data-do="locate.unit'+at.id+'">Visit stacker '+at.id+'</button></div>':'')+'</article>'+
  '<article class="gt-info"><h3>Thermal shielding</h3><p>Six bricks each. A shielding wall saves 0.24 kW and a roof cover saves 0.18 kW all day.</p>'+
  (o.layout.items.filter(b=>b.kind==='home').map(b=>'<div class="gt-actions">'+act('wall.'+b.id,b.id+(b.masonry?.wall?' · wall fitted':' · build wall'),n<blocks||b.masonry?.wall)+act('cover.'+b.id,b.id+(b.masonry?.cover?' · covered':' · add cover'),n<blocks||b.masonry?.cover)+'</div>').join('')||'<p>Place a habitat first.</p>')+'</article>'+
  '<article class="gt-info"><h3>Pave a street · 6 bricks</h3><p>Stand at the centre of a clear 12 × 4 m strip for faster haulage. Centre '+x+' m, '+z+' m. Future lines must clear the road.</p>'+
  '<div class="gt-actions">'+act('road.ew','East–west',n<blocks)+act('road.ns','North–south',n<blocks)+'</div></article>'+back+'</div>'
}
export function checkMasonry(o){
 const bad=()=>{throw Error('Invalid slag account')}
 const m=o.masonry
 if(m!==undefined){
  if(!m||!o.moon||![m.bricks,m.pressed,m.spent].every(q=>Number.isSafeInteger(q)&&q>=0&&q%blocks===0)||m.bricks+m.spent!==m.pressed)bad()
  const j=m.job
  if(j!==null&&(!j||typeof j.id!=='string'||!Number.isInteger(j.n)||j.n<1||j.n>4||!Number.isFinite(j.t)||j.t<0||j.t>=period||
    o.layout.items.some(b=>b.id===j.id&&!['press','bench'].includes(b.kind))))bad()
 }
 for(const b of o.layout?.items||[])if(b.masonry!==undefined&&(!m||b.kind!=='home'||!b.masonry||Object.entries(b.masonry).some(([k,v])=>!['wall','cover'].includes(k)||v!==true)))bad()
 for(const r of o.civil?.roads||[])if(r.paved){
  if(!m||r.radius!==2||!Array.isArray(r.track)||r.track.length!==2||r.track.some(p=>!p||![p.x,p.z].every(q=>Number.isInteger(q)&&Math.abs(q)<=fieldLimit(o))))bad()
  const [a,b]=r.track
  if(!((a.x===b.x&&b.z-a.z===12)||(a.z===b.z&&b.x-a.x===12)))bad()
 }
}
