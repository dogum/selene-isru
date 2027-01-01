import {nodes} from './flow.js'
import {catalogue} from './layout.js'

// Both miniatures use exactly the same projection. Clamp a remote feeder
// to the local edge so it cannot shrink an entire works to one pixel.
export function tidyMap(o,plan){
 if(!plan.changes.length)return '<p>Automatic routes already follow the survey.</p>'
 const buildings=nodes(o),n=buildings.length
 const xs=buildings.map(b=>b.x).sort((a,b)=>a-b),zs=buildings.map(b=>b.z).sort((a,b)=>a-b)
 const cx=xs[n>>1],cz=zs[n>>1],radius=180
 const box=[cx-radius,cz-radius,radius*2,radius*2].join(' ')
 const casings=buildings.map(b=>{
  const {w=4,d=4}=catalogue[b.kind]||b
  return '<rect transform="translate('+b.x+' '+b.z+') rotate('+(-180*(b.yaw||0)/Math.PI)+')" x="'+(-w/2)+'" y="'+(-d/2)+'" width="'+w+'" height="'+d+'"/>'
 }).join('')
 const sketch=(key,label,colour)=>{
  let peak=0,metres=0
  const traces=plan.changes.map(c=>{
   for(const p of c[key])peak=Math.max(peak,p[2]||0)
   metres+=key==='deck'?c.length:c.oldLength
   return '<polyline points="'+c[key].map(p=>p.slice(0,2).join(',')).join(' ')+'"/>'
  }).join('')
  return '<figure>'+label+' · '+Math.round(metres)+' m<svg aria-label="'+label+' routes" viewBox="'+box+'"><g stroke="'+colour+'" stroke-width="1.15" fill="none">'+traces+'</g><g fill="#96aabb">'+casings+'</g></svg>Peak '+peak.toFixed(1)+' m</figure>'
 }
 return '<div class="routeCompare">'+sketch('before','Now','#f6af5d')+sketch('deck','Survey','#70dbd2')+'</div><p>Local view · Totals include remote runs. All stock, loads in transit and valve settings stay in place.</p>'
}
