import {early,shipNames,caseNames,aboard,countLeft,carried,cases} from './camp-kit.js'
import {needs} from './life.js'
import {sites} from './site-clock.js'

const act=(label,cmd)=>({label,cmd:'camp.'+cmd})
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z)
const clock=s=>Math.floor(Math.ceil(s)/60)+':'+String(Math.ceil(s)%60).padStart(2,'0')
const round=n=>n>0&&n<.05?'‹0.1':n.toFixed(1)
const plant=b=>b.kind==='plant'
const landingTip={
 home:'Warm bunks need a live cable. Lower both folding beds to make room for Argo.',
 plant:'Feed the plant ice, then pipe oxygen to a powered habitat for the first breath.',
 battery:'Join the battery and wings by cable so the habitat stays warm in shadow.',
 solar:'Cables link the wings to other machines. Join their power taps in Build.',
 greenhouse:'Grow lamps draw water from the crew supply until you pipe in a steady flow.',
 water:'Load ice here, then run a water pipe to your habitat or the greenhouse.',
 warehouse:'Storage can feed several machines. Use belts for ice and pipes for fluids.',
 miner:'Look for a cold ice deposit before placing the harvester.'
}
export function campCards(o,list,cam,add){
 const c=o.camp
 if(!c)return
 if(c.stage!=='boots'){list.length=0;return}
 if(early(o)){
  for(let i=list.length-1;i>=0;i--){
   const p=list[i]
   if(p.id.startsWith('lineL')){
    p.actions=p.actions.filter(a=>!a.cmd.endsWith('.upgrade'))
    continue
   }
   if(!p.instance){list.splice(i,1);continue}
   p.actions=p.actions.filter(a=>!a.cmd.endsWith('.freeze')&&/^(local|powerunit|remove|edit|link|route|site:|wire|build)/.test(a.cmd))
  }
 }
 const suit=aboard(o)
 for(const [i,b] of c.cargo.entries()){
  const packs=b.packs.filter(p=>!p.taken&&(early(o)||p.kind==='ice'||p.kind==='robot'&&o.bots.length<2)),near=distance(b,c.feet)<=11
  if(!early(o)&&!packs.length)continue
  const choices=!near?[early(o)?act('Manifest','cargo'):act('Radio','radio')]:!b.open?[act('Open hold','open.'+i)]:
   packs.filter(p=>!suit||['robot','ice'].includes(p.kind)).map(p=>act(p.kind==='robot'?'Wake ORBIT':'Unload '+caseNames[p.kind],'take.'+p.serial))
  if(near&&suit?.serial.startsWith(i+'-'))choices.push(act('Stow '+caseNames[suit.kind],'stow'))
  if(near&&suit)for(const a of o.bots)if(!a.carry&&distance(a,c.feet)<=6)choices.push(act('Give to '+a.name,'pass.'+a.id))
  if(!choices.length)choices.push(early(o)?act('Manifest','cargo'):act('Radio','radio'))
  add('hold'+i,'0'+(i+1)+'  /  '+shipNames[i],'dispatch',b,[10,10,7],'idle',
   !near?'Approach on foot':!b.open?'Cargo sealed':packs.length+' cases left',
   !b.open?'Walk up to the landing legs and open the hold.':packs.map(p=>caseNames[p.kind]).join(' · ')||'Hold clear',
   suit?'Carrying '+caseNames[suit.kind]+' · B to place':'The suit carries one folded machine. A robot can carry another.',choices)
 }
 if(early(o))for(const b of o.bots)if(b.escort)add('friend'+b.id,b.name,'helmet',b,[1,1,1.9],'running',b.carry||'Walking with you',
  'I can carry a case and help place it when we arrive.',Math.round(b.wh)+' Wh',
  [act(suit?b.carry?'Swap cases':'Hand over case':b.carry?'Take case':'Check cargo',suit||b.carry?'pass.'+b.id:'cargo')])
 add('crewship','Crew lander','helmet',c.flight,[8,8,9],'idle','Shelter available',
  'The lander cot is cramped, but it can see you through the night.','Emergency shelter costs one radio delivery slot.',
  [act('Rest in cot','rest'),act('Radio','radio')])
}
export function choices(o,n=needs(o)){
 const c=o.camp,all=[...o.buildings,...o.layout.items],has=k=>all.some(b=>b.kind===k),out=[]
 if(n.argo!=null&&n.argo<28)return ['Argo on final · look east for the landing','Check supplies for a crew of four']
 if(n.night||n.left<=360)out.push(n.beds>=o.crew?'Rest in warm bunks':'Use the lander cot or heat the bunks')
 if(!all.length&&!out.length)return ['Find shelter in hold 01','Start a garden from 02',o.bots.length?'Bring extra power from 03':'Wake an ORBIT in 01 or 03']
 if(n.food<1&&!n.garden)out.push('Grow food or call for meals')
 if(!n.beds)out.push(!has('home')?'Unpack shelter from 01':'Give the bunks power')
 if(!has('solar'))out.push('Catch sunlight with wings')
 else if(!has('battery')&&!n.night)out.push('Store power for shadow')
 if(!n.breath){
  const splitter=all.find(plant),packed=cases(o).find(p=>p.kind==='ice'&&!p.taken)
  if(!splitter)out.push('Make air with the O₂ plant from 02')
  else if(!splitter.made&&!splitter.storage?.ice)out.push(packed?'Bring ice from hold 02':n.ice?'Load ice at the O₂ plant':'Feed the plant from storage or call for ice')
  else out.push('Pipe oxygen to a warm habitat')
 }
 else if(n.beds<4)out.push('Lower folding bunks for Argo')
 if(n.breath&&!n.nourished)out.unshift(n.pending==='ration'?'Meals inbound · '+clock(n.wait):'Harvest or request food for Argo')
 else if(!n.garden)out.push('Plant food or reserve a delivery')
 if(!has('water'))out.push('Melt ice for drinking water')
 if(!n.night&&n.left>360)out.push('Check the battery before dusk')
 out.push('Review provisions on the radio')
 return [...new Set(out)].slice(0,3)
}
export function campTask(o){
 const c=o.camp,n=needs(o),suit=aboard(o),idle=o.t-c.lastWork>95
 const bay=c.feet&&c.cargo.find(b=>distance(c.feet,b)<=11)
 const tip=suit?'B opens placement. Walk to clear ground within 18 m of the site.':
  bay?'Look at hold 0'+(c.cargo.indexOf(bay)+1)+' and press E to inspect the cargo.':
  n.night||n.left<360?'Rest at the habitat or take the lander cot. A cold cabin will wake you.':
  idle&&n.breath&&!n.nourished?'Argo needs a harvest or a meal shipment. I can send food on the radio.':
  idle&&o.layout.items.some(b=>b.kind==='home')&&!n.beds?'I can help with power. Join a solar wing to the habitat with a cable from Build.':
  landingTip[c.hint]||'Walk to a cargo ship with WASD. Inspect it with E, or open the manifest with M.'
 return {title:suit?'Carrying '+caseNames[suit.kind]:idle?'Capcom  /  Need a hand?':'Surface  /  '+countLeft(o)+' foundations left',
  text:tip,id:'camp.cargo',label:'Cargo',alt:'camp.radio',altName:'Radio'}
}
const button=(id,label)=>'<button data-do="camp.'+id+'">'+label+'</button>'
export function cargoDesk(o){
 const c=o.camp,suit=aboard(o)
 return '<p>'+countLeft(o)+' of seven foundations left. Repack to reuse a foundation. Walk within 11 m to open a ship. Your manifest includes 55 cr for freight and 12 reels for the second watch.</p>'+
 c.cargo.map((b,i)=>{
  const packs=b.packs.filter(p=>!p.taken),range=distance(c.feet,b)
  const bearing=Math.atan2(b.x-c.feet.x,c.feet.z-b.z)
  const compass=['N','NE','E','SE','S','SW','W','NW'][(Math.round(bearing*4/Math.PI)+8)%8]
  return '<section class="hold"><b>0'+(i+1)+' &nbsp; '+shipNames[i]+'</b> · '+Math.ceil(range)+' m '+compass+
   '<p>'+ (packs.map(p=>caseNames[p.kind]).join(' · ')||'Empty')+'</p>'+
   (range>11?button('find.'+i,'Show on ground'):!b.open?button('open.'+i,'Open hold'):
    packs.filter(p=>!suit||['robot','ice'].includes(p.kind)).map(p=>button('take.'+p.serial,p.kind==='robot'?'Wake ORBIT':'Take '+caseNames[p.kind])).join(''))+
   (range<=11&&suit?.serial.startsWith(i+'-')?button('stow','Stow case'):'')+'</section>'
 }).join('')+
 o.bots.map(b=>'<p>'+b.name+' · '+(b.carry||'Hands free')+' '+(b.carry||suit?button('pass.'+b.id,b.carry?'Exchange':'Hand over case'):'')+'</p>').join('')+
 (carried(o).length?'<button class="primary" data-do="build">Place equipment</button>':'')
}
export function radioDesk(o){
 const n=needs(o)
 return '<p>'+o.crew+' on watch · '+n.beds+' warm beds · '+round(n.ice)+' kg loose ice · '+n.meals+' meals</p>'+
 '<h3>Capcom  /  '+(n.night?'Shadow':'Daylight')+'</h3><p>'+(early(o)?campTask(o).text:'G opens your technology tree. Trade on 9 or make your own parts. M opens the survey map.')+'</p>'+
 (!n.breath?'<p>To make air, bring ice from hold 02 to the O₂ plant. Give it power, load the ice at the plant and pipe oxygen to a warm habitat.</p>':'')+
 (n.argo==null?'<p>Argo needs local air, four warm bunks, a harvest or food delivery, four meals and half a day of air and water. The crew lands in daylight.</p>':'')+
 '<p>Grow food with water and power, or call for meals. Melt ice for water. Sleep in heated bunks or use the ship cot in the last six minutes before shadow.</p>'+
 (o.growth?'<button data-do="grow">Technology</button><button data-do="market.tab.supplies">Call Earth</button>':
 '<h3>Relief channel</h3><p>'+(n.pending?'Delivery inbound · '+clock(n.wait):n.cool>0?'Next delivery slot in '+clock(n.cool):'One capsule a day. Allow 2½ minutes.')+'</p>'+
 (!n.cool&&!n.pending?button('ration','12 meals')+button('freight','16.2 kg ice'):''))+
 button('rest','Lander cot')+'<p>Emergency shelter seals the lander for two minutes and costs '+(o.growth?'up to 12 cr':'a full day’s delivery slot')+'.</p>'+button('recover','Request rescue')+
 (early(o)?button('cargo','Cargo manifest'):'')+'<button data-do="saves">Saves</button>'
}
export function campHud(s,txt,mark){
 const o=s.o,c=o.camp,n=needs(o),$=id=>document.getElementById(id)
 if(!c||c.stage!=='boots')return
 for(const k of ['air','water','food','sleep']){
  txt('day-'+k,round(n[k])+' d')
  $('day-'+k).parentNode.classList.toggle('low',n[k]<(k==='sleep'?.2:.75))
 }
 txt('day-grid',s.cap?(100*s.battery/s.cap).toFixed()+'%':'—')
 txt('day-radio',n.warning||'Radio')
 if(early(o)){
  txt('episode',sites[o.moon.site].name+'   /   Day '+n.day+'   ·   '+o.crew+' crew')
  txt('goal',n.night?'Keep warm until sunrise':'Make a home before night')
  txt('status',choices(o,n).join('   ·   '))
  txt('progress',s.gen.toFixed(1)+' kW in   ·   '+s.draw.toFixed(1)+' kW used')
  txt('forecast',(n.night?'Sunrise':'Shadow')+' in '+clock(n.left))
  $('level').style.width=(100*n.left/(n.night?180:1500))+'%'
  $('waymark').hidden=true
  const b=c.cargo[c.mark]
  if(b&&distance(c.feet,b)>11)mark(b.x,b.z,shipNames[c.mark])
  else if(b)delete c.mark
 }
 if(n.argo!=null&&n.argo<28)mark(34,13,'Argo · three crew inbound')
 const rest=n.asleep||n.rescue>0
 document.body.classList.toggle('offshift',rest)
 $('offwatch').hidden=!rest
 if(rest){
  txt('sleep-title',n.rescue?'Sealed in the lander':o.life.bed==='lander'?'Lander cot':'Off watch')
  txt('sleep-time',n.rescue?'Relief in '+clock(n.rescue):'Resting · '+clock(Math.max(0,o.life.until-o.t))+' left')
  $('wake-crew').hidden=!n.asleep
 }
}
