// One observational tracer per shift. Mark an actual packet, then follow
// the first fraction of it through well-mixed stores using FIFO attribution.
// No changes to cargo, recipe selection, dispatch order or the save format.
const tags=new WeakMap()
export const trace=o=>tags.get(o)
export const dropTrace=o=>tags.delete(o)
export function boardLine(o,e){
 if(!e||e.mode==='power'||!o.flow.links.includes(e))return
 const t={item:e.item,line:e.id,parcel:e.packets[0],hops:[e.item],time:o.t}
 tags.set(o,t);return t
}
function take(t,q){
 if(q<=0)return false
 if(t.ahead>=q-1e-9){t.ahead=Math.max(0,t.ahead-q);return false}
 return true
}
export function intake(o,e,p,stored){
 const t=tags.get(o)
 if(t?.parcel!==p)return
 t.node=e.to;t.ahead=Math.max(0,stored);t.line=t.parcel=null
 t.time=o.t
}
export function sent(o,e,p){
 const t=tags.get(o)
 if(!t)return
 if(t.node===e.from&&t.item===e.item&&take(t,p.qty)){
  t.node=null;t.line=e.id;t.time=o.t
 }
 if(!t.parcel&&e.id===t.line)t.parcel=p
}
const preferred=['rocket','stage','engine','section','electronics','drives','wire','metal','iron','blanks','concentrate','water','oxygen','hydrogen']
export function converted(o,b,inputs,outputs){
 const t=tags.get(o)
 if(t?.node!==b.id||!take(t,inputs[t.item]||0))return
 const next=preferred.find(k=>outputs[k]>0&&o.flow.links.some(e=>e.from===b.id&&e.item===k))||
  preferred.find(k=>outputs[k]>0)||Object.keys(outputs)[0]
 if(!next){t.done='Consumed here';return}
 t.ahead=b.storage[next]||0;t.item=next;t.hops.push(next);t.time=o.t
}
export function rider(o){
 const t=tags.get(o)
 if(!t)return
 const line=t.line&&o.flow.links.find(e=>e.id===t.line)
 const node=[...o.layout.items,...o.buildings].find(b=>b.id===(t.node||line?.from))
 if(!node||t.line&&!line||line&&t.parcel&&!line.packets.includes(t.parcel)){
  t.done='Route changed';return {t,node}
 }
 if(!line&&(node.kind==='pad'||['port','home','exchange','lab'].includes(node.kind)||
  !(node.storage[t.item]>0)||!o.flow.links.some(e=>e.from===node.id&&e.mode!=='power'))){
  t.done=node.kind==='pad'?'Received at launch pad':node.storage[t.item]>0?'In storage':'Used at destination'
 }
 return {t,line,node}
}
