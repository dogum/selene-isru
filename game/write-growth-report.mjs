// node write-growth-report.mjs /tmp/runs.json [output.html]
// Render the two recorded career runs, using the very same project and
// building definitions as the Colony desk. No network or runtime assets.
import {readFileSync,writeFileSync} from 'node:fs'
import {tree,branches,chapters} from './progression.js'
import {catalogue} from './layout.js'
import {sites} from './site-clock.js'

const [input,output='dist/grow.html']=process.argv.slice(2)
const runs=JSON.parse(readFileSync(input,'utf8'))
if(runs.length!==2||runs.some(r=>!r.buildings.length||!r.times||!r.earned))throw Error('Expected two completed career runs')
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const num=v=>Number(v).toLocaleString('en-US',{maximumFractionDigits:1})
const clock=t=>{
 if(!Number.isFinite(t))return '—'
 const s=Math.max(0,Math.round(t))
 return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')
}
const colour=['#6fe5f3','#ffbc64']
const labels={Metal:'Metal',Parts:'Slag works',Stage:'Stage',Kite:'Kite',People:'Specialist',Orbit:'Orbit'}
const stages=Object.keys(labels)
const key=i=>'<span class="route r'+i+'">'+esc(runs[i].name)+'</span>'
const join=parts=>parts.join('')
const nodes=Object.fromEntries(tree.map(n=>[n.id,n]))
const reached=(r,id)=>Number.isFinite(r.earned[id])
const count=tree.filter(n=>runs.some(r=>reached(r,n.id))).length
const node=n=>`<button type="button" data-node="${n.id}" aria-pressed="false"><span>${esc(n.title)}</span>
  <span class="marks">${join(runs.map((r,i)=>`<i class="r${i} ${reached(r,n.id)?'yes':''}" aria-label="${esc(r.name)} ${reached(r,n.id)?'earned':'not earned'}"></i>`))}</span></button>`
function detail(n){
 const opens=n.opens.map(k=>esc(catalogue[k]?.name||k)).join(' · ')
 const before=n.parents.map(id=>`<button type="button" data-go="${id}">${esc(nodes[id].title)}</button>`).join('')
 const earned=join(runs.map((r,i)=>`<div>${key(i)} <b>${reached(r,n.id)&&r.earned[n.id]<=0?'Dawn':clock(r.earned[n.id])}</b></div>`))
 return `<article id="node-${n.id}" hidden>
 <div><small>${n.lab?'Lab delivery':'Milestone'}</small><strong>${esc(n.title)}</strong>${esc(n.via)}</div>
 <div><small>${opens?'Opens '+opens:'Opens a new option'}</small>${esc(n.why)}${before?'<div class="prereq">Earlier discoveries '+before+'</div>':''}</div>
 <div class="earned"><small>Reached at</small>${earned}</div></article>`
}
const heading=branches.map((group,j)=>`<section><h3><em>0${j+1}</em>${chapters[j]}</h3>${join(group.map(node))}</section>`).join('')

// One world-space window for both plots. Field districts are often over
// a kilometre away. Keep their distance and bearing outside the town map.
const remote=b=>Math.max(Math.abs(b.x),Math.abs(b.z))>220
const local=r=>r.buildings.filter(b=>!remote(b))
const footprint=r=>local(r).flatMap(({x,z,w,d})=>[[x-w/2,z-d/2],[x+w/2,z+d/2]])
const all=runs.flatMap(footprint)
const bounds=i=>[Math.min(...all.map(p=>p[i])),Math.max(...all.map(p=>p[i]))]
const [left,right]=bounds(0),[north,south]=bounds(1)
const span=Math.ceil(Math.max(100,right-left+26,(south-north+18)*1.8)/10)*10
const height=span/1.8,x0=(left+right-span)/2,z0=(north+south-height)/2
const palettes={home:'#dceafa',annex:'#dceafa',greenhouse:'#96daaa',solar:'#669bd6',battery:'#669bd6',tower:'#669bd6',reactor:'#669bd6',plant:'#50c6d7',tank:'#50c6d7',water:'#50c6d7',miner:'#50c6d7',pad:'#e5a35c',port:'#e5a35c'}
const drawing=(b,r)=>{
 const {id,x,z,kind,w,d,yaw=0}=b
 const base=palettes[kind]||'#8596ad'
 const links=r.lines.filter(e=>e.from===id||e.to===id).length
 const desc=esc((catalogue[kind]?.name||kind)+' · '+Math.round(x)+' m, '+Math.round(z)+' m · '+links+' lines')
 const pad=['pad','port','tank','reactor','tower','fuelTank','cell'].includes(kind)
 const wing=['solar','farm','fieldSolar'].includes(kind)
 const roof=wing?`<path d="M${-w/2} 0h${w} M0 ${-d/2}v${d} M${-w/4} ${-d/2}v${d} M${w/4} ${-d/2}v${d}"/>`:
  pad?`<circle r="${Math.min(w,d)*.34}"/><circle r="${Math.min(w,d)*.18}"/>`:
  `<path d="M${-w*.36} ${-d*.3}h${w*.72}"/>`
 return `<g tabindex="0" role="img" aria-label="${desc}" transform="translate(${x},${z}) rotate(${-yaw*180/Math.PI})">
  <title>${desc}</title><rect x="${-w/2}" y="${-d/2}" width="${w}" height="${d}" fill="${base}" rx=".45"/>${roof}</g>`
}
const lineColors={power:'#dca452',belt:'#adbacc',pipe:'#5ed2ec'}
const line=e=>{
 const points=e.points.map(([x,z])=>[+x,+z].join(',')).join(' ')
 return `<polyline points="${points}" stroke="${lineColors[e.mode]||'#a586c4'}" stroke-width="${e.mode==='power'?.67:1.12}"/>`
}
function intervals(r){
 const list=[['Dawn',0],...stages.map(k=>[k,r.times[k]]).filter(p=>Number.isFinite(p[1])).sort((a,b)=>a[1]-b[1])]
 return list.slice(1).map(([k,t],i)=>({a:list[i][0],b:k,time:t-list[i][1]}))
}
function timeCell(r,k,i){
 const span=intervals(r).find(step=>step.b===k)
 return '<td class="r'+i+'">'+(span?clock(r.times[k])+' <small>+'+clock(span.time)+'</small>':'—')+'</td>'
}
function gap(r){
 const gaps=intervals(r).sort((a,b)=>b.time-a.time)
 return gaps.length?(labels[gaps[0].a]||'Dawn')+' → '+labels[gaps[0].b]+' · '+clock(gaps[0].time):'—'
}
function winter(r,i){
 const w=r.winter
 if(!w)return ''
 const cluster=w.crossings.slice(0,4).reverse()
 const t=cluster[0].start
 const dark=cluster.map(v=>'<span style="left:'+100*(v.start-t)/(w.dawn-t)+'%;width:'+100*v.span/(w.dawn-t)+'%" title="'+clock(v.span)+' of shadow · '+num(v.low)+' kWh low"></span>').join('')
 const outage=cluster.reduce((n,c)=>n+c.outage,0)
 return `<section class="winter">
 <div class="bar"><h2>Deep winter</h2><strong>${clock(w.dawn)} sunrise</strong></div>
 <div class="shadows" aria-label="Four shadows separated by brief sunlight">${dark}</div>
 <p>${i?'Fission · jacketed pump · automatic service':'Costa · two hot water loops · extra battery'}</p>
 <dl><dt>Heat lost at bunks</dt><dd>${num(outage)} s across all four shadows</dd>
 <dt>Final 10 min</dt><dd>${w.low.toFixed(2)} kWh low · ${num(w.heat)} kWh heat drawn</dd>
 <dt>Frozen ports</dt><dd>${w.stops} · drinking pump stayed clear</dd>
 <dt>By winter dawn</dt><dd>${w.flights} flights · ${w.repairs} repair${w.repairs===1?'':'s'} · ${w.storms} storms</dd></dl>
 </section>`
}
function chart(r,i){
 const far=r.buildings.filter(remote),h=height,grid=span>220?25:10,tip='Point to a building for its location and connections'
 const distances=far.map(b=>Math.round(Math.hypot(b.x,b.z)))
 const ice=far.every(b=>b.kind==='miner')&&far.every(b=>b.x>0)
 const note=far.length?(ice?'Ice field · '+far.length+' harvesters · ':'Field equipment · '+far.length+' structures · ')+
  num(Math.min(...distances))+'–'+num(Math.max(...distances))+' m '+(ice?'east':'from the landing site'):tip
 const output=[['metal','ingots'],['frames','frames'],['stage','stages']].map(([k,n])=>num(r.made[k]||0)+' '+(r.made[k]===1?n.slice(0,-1):n)).join(' · ')
 return `<section class="plot r${i}"><div class="plothead"><div><h2>${esc(r.name)}</h2>${i?'Local fabrication':'Earth imports'} · ${esc(sites[r.site]?.name||r.site)} · ${r.crew} crew</div>
 <div class="orbit">${clock(r.times.Orbit??r.elapsed)}<small>to orbit</small></div></div>
 <svg role="group" aria-label="${esc(r.name)} overview" viewBox="${x0} ${z0} ${span} ${h}" xmlns="http://www.w3.org/2000/svg">
 <defs><pattern id="grid${i}" x="0" y="0" width="${grid}" height="${grid}" patternUnits="userSpaceOnUse"><path d="M0 ${grid}V0H${grid}" stroke="#223949" stroke-width=".4" fill="none"/></pattern></defs>
 <rect width="${span}" height="${h}" x="${x0}" y="${z0}" fill="url(#grid${i})"/>
 <g fill="none" stroke-linecap="round" stroke-linejoin="round">${join(r.lines.map(line))}</g>
 <g stroke="#172434" stroke-width=".38" fill="none">${join(local(r).map(b=>drawing(b,r)))}</g>
 <g transform="translate(${x0+span*.04},${z0+h*.91})" fill="#ccdfe6">
 <path d="M0 -1V0h20v-1" fill="none" stroke="#ccdfe6" stroke-width=".65"/><text x="0" y="-2" font-size="${span*.025}">20 m</text></g>
 <text x="${x0+span*.92}" y="${z0+h*.12}" fill="#b5cbd9" font-size="${span*.028}">N ↑</text></svg>
 <div class="tip" aria-live="polite" data-tip="${esc(note)}">${esc(note)}</div>
 <div class="stats">${[['Buildings',r.buildings.length],['Lines',r.lines.length],['Tern flights',r.flights],['Surveys',r.samples]].map(([k,v])=>'<div><b>'+num(v)+'</b><small>'+k+'</small></div>').join('')}</div>
 <dl><dt>Earth freight</dt><dd>${num(r.spent)} cr spent · ${num(r.revenue)} cr earned</dd>
 <dt>Made locally</dt><dd>${output}</dd>
 <dt>Imported parts</dt><dd>${num(r.bought.section||0)} tank sections · ${num(r.bought.electronics||0)} controls</dd>
 <dt>Longest gap</dt><dd>${gap(r)}</dd></dl>
 ${winter(r,i)}
 </section>`
}
const compare=`<section class="times"><h2>First reached</h2><p>Minutes and seconds from first sunrise</p>
 <table><thead><tr><th>Milestone</th><th>${key(0)}</th><th>${key(1)}</th></tr></thead><tbody>
 ${stages.map(k=>`<tr><th>${labels[k]}</th>${runs.map((r,i)=>timeCell(r,k,i)).join('')}</tr>`).join('')}
 </tbody></table><p>The smaller times show the gap since each pilot’s previous milestone or dawn. Branches can overlap. Buildings and freight are measured at orbit.</p><p>The winter strips show 24, 90 and 36 seconds of sunlight between shadows. Heat drawn is from stored hot water. The final shadow lasts ten minutes.</p></section>`

const page=`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Selene · From sunrise to deep winter</title>
<style>
:root{background:#09121c;color:#eef5fa;--faint:#a6bccb;--rule:#294152;color-scheme:dark;font:14px/1.4 system-ui,sans-serif;print-color-adjust:exact;-webkit-print-color-adjust:exact}
*{box-sizing:border-box}body{margin:0}main{max-width:1400px;margin:auto;padding:25px 3.3%}h1,h2,h3,p,dl,dd{margin:0}
header,.plothead,.bar,.earned>div,button,.stats{display:flex;align-items:center;justify-content:space-between;gap:8px}
header{margin-bottom:18px}header>div:first-child{display:flex;align-items:center;gap:13px}h1{font-size:clamp(23px,3vw,37px);letter-spacing:-.04em;line-height:1.1}h2{font-size:19px;letter-spacing:-.02em}
small,em,.orbit,b,td,.route{font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums}small,em{display:block;text-transform:uppercase;font-size:11px;color:var(--faint);letter-spacing:.06em;font-style:normal}
header small{color:${colour[0]};letter-spacing:.16em;margin-bottom:5px}
p,.plothead,.bar,.tip,dt{color:var(--faint);font-size:13px}.bar{flex-wrap:wrap;gap:7px 18px;margin:0 0 10px}.bar h2{color:#edf6fc;margin-right:auto}.route{font-weight:600;font-size:12px;color:var(--tone)}
.route:before,.marks i{display:inline-block;content:"";width:8px;height:8px;border:1px solid var(--tone);border-radius:50%;background:var(--tone);margin-right:6px}
.r0{--tone:${colour[0]}}.r1{--tone:${colour[1]}}
.tree{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}
.tree section{border-top:2px solid #436277;display:grid;grid-template-rows:auto repeat(4,1fr);gap:6px}
h3{display:flex;align-items:baseline;gap:8px;font-size:16px;padding:6px 0 1px}
button{font:inherit;line-height:1.25;text-align:left;cursor:pointer;background:#142532;border:1px solid #304654;color:#e5eff6;border-radius:5px;padding:9px}
button:hover,button:focus-visible,button[aria-pressed=true]{outline:1px solid #a3eaff;outline-offset:1px;background:#1b4353}
.marks{white-space:nowrap}.marks i{background:none;margin:0 0 0 4px}.marks i.yes{background:var(--tone)}
.details{margin:14px 0 24px;border:1px solid var(--rule);border-left:3px solid ${colour[0]};background:#101e2b;border-radius:4px}
article:not([hidden]){display:grid;grid-template-columns:1fr 2.5fr minmax(200px,1fr);gap:20px;align-items:center;padding:12px 16px;font-size:13px;color:#d0e1ea}
article strong{display:block;color:white;font-size:17px}article small{margin-bottom:4px}.prereq{color:var(--faint);margin-top:4px}.prereq button{display:inline-block;background:none;color:${colour[0]};border:none;padding:2px 5px;text-decoration:underline;text-underline-offset:3px}
.earned>div+div{margin-top:5px}
.compare{display:grid;grid-template-columns:minmax(0,1fr) minmax(260px,.72fr) minmax(0,1fr);gap:2%}
.plot,.times{border-top:2px solid var(--tone,var(--rule));padding-top:9px}.plot h2,.orbit,td{color:var(--tone)}
.orbit{font-size:24px;text-align:right;line-height:1.15}.plot svg{display:block;width:100%;margin-top:10px;background:#081019;border:1px solid #203445;border-radius:5px}
g[tabindex]:hover,g[tabindex]:focus-visible{stroke:#fff;stroke-width:1.3;outline:none}
.tip{padding:5px 0 8px;font-size:12px;min-height:30px}.stats{border-block:1px solid var(--rule);padding:7px 0}.stats b{font-size:19px}
dl{display:grid;grid-template-columns:auto auto;font-size:13px;gap:4px 8px;margin-top:10px}dd{text-align:right}
.winter{margin-top:14px;padding-top:10px;border-top:1px solid var(--rule)}
.winter .bar{margin:0;justify-content:space-between}.winter strong{color:var(--tone)}.winter p{font-size:13px}
.shadows{position:relative;height:12px;background:#ffd382;border-radius:3px;overflow:hidden;margin:9px 0}
.shadows span{position:absolute;top:0;bottom:0;background:repeating-linear-gradient(120deg,#244760,#244760 4px,#2a516f 4px,#2a516f 6px)}
.times p{margin:5px 0 10px}table{border-collapse:collapse;width:100%;margin-bottom:12px}th{font-weight:500;text-align:left}td,th{border-bottom:1px solid var(--rule);padding:6px 0}td small{letter-spacing:0}td,thead th:not(:first-child){text-align:right}tr:last-child td{font-weight:bold}
.legend{display:flex;flex-wrap:wrap;gap:13px}.legend span:before{content:"";display:inline-block;width:12px;height:3px;margin-right:5px;background:var(--ink);vertical-align:middle}
@media(max-width:1030px){.tree{grid-template-columns:repeat(3,minmax(0,1fr))}.compare{grid-template-columns:1fr 1fr;gap:18px}.times{grid-column:1/-1;grid-row:1}.times th,.times td{padding:6px 0}article:not([hidden]){grid-template-columns:1fr 2fr}.earned{grid-column:1/-1;display:flex;gap:16px;align-items:center}.earned>div+div,.earned small{margin:0}}
@media(max-width:670px){main{padding:18px 14px}header{align-items:flex-start}header svg{display:none}header>p{max-width:90px}.tree{grid-template-columns:repeat(2,minmax(0,1fr))}button{font-size:12px;padding:7px 5px}.compare,article:not([hidden]){grid-template-columns:1fr}.earned{flex-wrap:wrap}.bar h2{width:100%}.earned small{display:none}.bar>span:first-of-type{width:100%}}
@page{size:A4 landscape;margin:5mm}
@media print{body{zoom:.68}main{width:1370px;padding:12px}.tree{grid-template-columns:repeat(6,1fr)}.compare{grid-template-columns:1fr .72fr 1fr}.times{grid-column:auto;grid-row:auto}article:not([hidden]){grid-template-columns:1fr 2.5fr 1fr}.earned{display:block;grid-column:auto}.tip{display:none}.details{margin-bottom:12px}.plot svg{margin-bottom:6px}}
</style></head><body><main>
<header><div><svg width="64" height="60" viewBox="0 0 64 60" aria-hidden="true"><circle cx="32" cy="30" r="20" fill="#264660"/><path d="M45 15A20 20 0 0 0 19 45Q37 34 45 15" fill="#9cc3d6"/><ellipse cx="32" cy="30" rx="34" ry="12" transform="rotate(-38 32 30)" fill="none" stroke="${colour[0]}" stroke-width="1.8"/><circle cx="58" cy="8" r="3" fill="${colour[1]}"/></svg>
<div><small>Selene &nbsp; / &nbsp; Campaign log</small><h1>From sunrise to deep winter</h1></div></div>
<p>Two automated pilots<br><strong>${count} of ${tree.length}</strong> discoveries reached</p></header>
<div class="bar"><h2>Colony tree</h2><span>Select a discovery. A filled dot marks who reached it.</span>${key(0)}${key(1)}</div>
<div class="tree">${heading}</div>
<div class="details" aria-live="polite">${join(tree.map(detail))}</div>
<div class="bar"><h2>Two settlements at the same scale</h2>
<div class="legend">${Object.entries(lineColors).map(([k,col])=>'<span style="--ink:'+col+'">'+({power:'Power',pipe:'Pipes',belt:'Belts'})[k]+'</span>').join('')}</div></div>
<div class="compare">${chart(runs[0],0)}${compare}${chart(runs[1],1)}</div>
</main>
<script>
const cards=[...document.querySelectorAll('[data-node]')]
function select(id){
 for(const b of cards)b.setAttribute('aria-pressed',b.dataset.node===id)
 for(const p of document.querySelectorAll('article'))p.hidden=p.id!=='node-'+id
}
for(const b of document.querySelectorAll('button'))b.onclick=()=>{
 select(b.dataset.go||b.dataset.node)
 if(b.dataset.go)cards.find(c=>c.dataset.node===b.dataset.go).focus()
}
select('metal')
for(const g of document.querySelectorAll('g[tabindex]')){
 const tip=g.closest('.plot').querySelector('.tip')
 g.onpointerenter=g.onfocus=()=>tip.textContent=g.getAttribute('aria-label')
 g.onpointerleave=g.onblur=()=>tip.textContent=tip.dataset.tip
}
</script>
</body></html>`
writeFileSync(output,page)
