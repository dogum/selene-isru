import {siteRecipe} from './ore.js'
import {recipes,studies,names,eligible,billText,qty,itemName,amount} from './recipes.js'
import {nodes,stock,links,powered} from './flow.js'
import {catalogue} from './layout.js'

const rate=v=>v?Number(v.toPrecision(3)):'–'
const btn=(cmd,t)=>'<button data-do="'+cmd+'">'+t+'</button>'
export function readings(o){
 const f=o.factory,last=f.samples[0],n=nodes(o),e=links(o)
 const scale=60/Math.max(1,f.time-(last?.t||0))
 return Object.keys(names).map(key=>{
  const at=n.reduce((a,b)=>a+stock(o,b.id,key),0)
  const moving=e.reduce((a,l)=>l.item===key?a+l.packets.reduce((s,p)=>s+p.qty,0):a,0)
  const made=((f.made[key]||0)-(last?.m[key]||0))*scale
  const used=((f.used[key]||0)-(last?.u[key]||0))*scale
  return {key,at,moving,made,used}
 })
}
function objective(o){
 const f=o.factory
 const selected=o.layout.items.find(b=>b.study)
 if(selected)return studies[selected.study].why
 if(f.installed.flightTest)return 'Ground tests complete · '+f.installed.flightTest
 if(f.research.flight)return btn('rates.rocket','Ground test · trace a rocket →')
 if(!o.layout.items.some(b=>b.kind==='lab'))return 'Build a lab · two blanks unlock the first process.'
 const next=['salvage','cryo','flight'].find(k=>!f.research[k])
 return 'Toward a rocket · '+studies[next].name+' needs '+billText(studies[next].need)
}
function tip(o){
 const units=o.layout.items.filter(b=>!b.starter&&!b.off)
 const lab=units.find(b=>b.study)
 if(lab){
  if(!powered(o,lab.id))return btn('locate.unit'+lab.id,studies[lab.study].name+' · Reconnect lab power ↗')
  const t=studies[lab.study],cost=Object.entries(t.need).filter(([k,v])=>v>(lab.storage[k]||0)).map(([k,v])=>amount(k,v-(lab.storage[k]||0)))
  return btn('locate.unit'+lab.id,t.name+' · '+(cost.length?'Send '+cost.join(' + '):'Check lab power')+' ↗')
 }
 const jam=links(o).find(e=>e.paused&&e.packets.length)
 if(jam)return btn('locate.line'+jam.id,jam.id+' · '+itemName(jam.item)+' held. Restart this line ↗')
 const full=units.find(b=>b.why==='Full'&&b.limiting)
 if(full)return btn('locate.unit'+full.id,itemName(full.limiting)+' full · route an outlet from '+catalogue[full.kind].name+' ↗')
 const b=units.filter(b=>!['belt','pipe'].includes(b.kind)&&b.state==='waiting'&&b.why!=='Grid reserve').sort((a,b)=>(b.stalls?.[b.why]||0)-(a.stalls?.[a.why]||0))[0]
 if(!b)return 'Select a material to trace its inputs.'
 const task=b.why?.startsWith('Needs ')?'Supply '+itemName(b.why.slice(6)):b.why
 return btn('locate.unit'+b.id,catalogue[b.kind].name+' · '+task+' ↗')
}
function trace(o,k,current){
 const groups=Object.values(recipes).filter(r=>r.outputs[k]&&eligible(o,r)).map(r=>siteRecipe(o,r))
 const next=Object.values(recipes).filter(r=>r.inputs[k]&&eligible(o,r)).map(r=>r.title)
 return '<div class="prod-trace"><strong>'+itemName(k)+'</strong> · '+qty(k,current.at)+' stored · '+qty(k,current.moving)+' in transit'+
  groups.map(r=>'<p><b>'+catalogue[r.kind].name+' · '+r.title+'</b><br>'+(Object.entries(r.inputs).map(([key,q])=>btn('rates.'+key,amount(key,q))).join(' + ')||'Survey the ground')+' → '+billText(r.outputs)+'<br>'+(o.moon?+r.time.toFixed(2):r.time)+' s · '+r.kw+' kW</p>').join('')+
  (o.moon&&groups.some(r=>r.inputs.soil)?'<p>Reference soil at this site. See the smelter for the grade of the mix on its belt.</p>':'')+
  (['seals','electronics'].includes(k)?'<p>Tern delivered '+(o.factory.imported[k]||0)+' · made here '+(o.factory.made[k]||0)+'</p>':'')+
  (next.length?'Feeds '+next.join(' · '):'')+'</div>'
}
export function production(s,k){
 const o=s.o,f=o.factory
 if(!f)return ''
 const all=readings(o),current=all.find(r=>r.key===k)
 const show=new Set(Object.values(recipes).filter(r=>eligible(o,r)&&(!s.story||catalogue[r.kind].chapter<=s.story.chapter)).flatMap(r=>Object.keys(r.outputs)))
 const rows=all.filter(v=>show.has(v.key)||v.at||v.used||v.made||v.moving||v===current)
 return '<div class="prod"><div class="prod-tip">'+tip(o)+'</div>'+
 (current?trace(o,k,current):s.story?.chapter<5?'':'<p>'+objective(o)+'</p>')+
 '<div class="prod-row"><span>Material</span><span>Made</span><span>Used</span><span>Store</span></div>'+
 rows.map(({key,at,made,used})=>'<button data-do="rates'+(k===key?'':'.'+key)+'" class="prod-row" aria-pressed="'+(k===key)+'"><b>'+itemName(key)+'</b><span>'+rate(made)+'</span><span class="'+(used>made?'draw':'')+'">'+rate(used)+'</span><span>'+rate(at)+'</span></button>').join('')+
 '<p>Per minute at 1× · kg, litres or parts. Store counts stock at machines. Tap a row for cargo in transit and recipes.</p>'+
 '<p>'+f.reels+' starter reels left · Then each belt takes one blank, pipe one plate, cable one wire. Mk II takes a servo. Mk III adds two wire and a control.</p>'+
 btn('partsOnly',f.strict?'Parts only · allow kit fallback':'Prefer local parts · require them')+'</div>'
}
