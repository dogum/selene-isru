import {drawWarmth} from './season.js'
import {insulation} from './masonry.js'
import {onDuty,specialists} from './vehicle-access.js'
// A watch is a game day. The air and water rates are the colony model's
// original per-pair demand, scaled by actual residents. Food counts meals.
// A bed restores the whole team together while life support keeps running.
import {dayLength,watchAt} from './site-clock.js'
import {crewDemand} from './recipes.js'
import {meter} from './factory.js'
import {transfer,roomFor,attached} from './flow.js'

const airRate=crewDemand.oxygen/2,waterRate=crewDemand.water/2
const perMeal=.06,harvest=90
const dwelling=b=>b.kind==='home'||b.kind==='annex'
const whole=v=>Math.max(0,Math.round(v*100)/100)
const clamp=f=>Math.max(0,Math.min(1,f))
function record(o,title,body){
 o.records.unshift({t:o.t,title,body});o.records.length=Math.min(o.records.length,30)
}
export function startLife(s){
 const o=s.o
 if(o.life)return o.life
 const campaign=!!o.camp
 o.moon.reserves??={oxygen:s.oxygen,water:o.water}
 const l=o.life={food:campaign?18:24,ice:0,rest:1,hunger:0,pace:1,asleep:false,
  meals:0,crops:0,rations:0,day:watchAt(o.t,o).day,nextMeal:(Math.floor(o.t*3/dayLength)+1)*dayLength/3,orders:0,wait:0,spent:0,bed:'',
  sleepTime:0,rescue:0,rescues:0,breath:false,morning:false,nights:0,
  alert:'',notice:'',cool:0,ready:false}
 if(campaign){
  o.camp.argo=null
  o.crew=1
  s.oxygen=dayLength*airRate*3
  o.water=dayLength*waterRate*4
  o.moon.reserves={oxygen:s.oxygen,water:o.water}
  s.target=s.oxygen;o.waterCap=o.water
  o.emergency=1
 }
 return l
}
function draw(pack,k,qty){
 const amount=Math.min(pack[k]||0,qty)
 if(amount>0)pack[k]-=amount
 return amount
}
// Water fed by pipe or measured from the same drinking reserve. Seed and
// nutrients travel in the kit. Growth time is compressed like the workshops.
function gardens(o,l,dt,take){
 for(const b of o.layout.items){
  if(b.kind!=='greenhouse')continue
  const a=b.storage
  b.kw=b.rate=0
  const canteen=o.moon.reserves
  const trays=onDuty(o,'grower')?2:1
  const full=l.food>=Math.max(24,6*o.crew)&&(!o.camp||l.crops>0)
  if(!b.off&&!full&&(a.water||0)<trays*perMeal-1e-9&&o.camp&&!attached(o,b.id).some(e=>e.item==='water'&&e.to===b.id)){
   // Hand-water from stores only while the crew can spare a day's supply.
   const keep=waterRate*dayLength*o.crew
   const extra=Math.min(roomFor(o,b.id,'water'),trays*perMeal-(a.water||0))
   if(canteen.water>=keep+extra)transfer(o,b.id,'water',draw(canteen,'water',extra))
  }
  const why=b.off?'Off':full?'Meals stocked':!(a.water>=perMeal-1e-9)?'Needs water':o.shadow?'Dark cycle':''
  if(why){b.why=why;b.state=b.off?'idle':full?'full':'waiting';continue}
  b.rate=take(1.2,b.id);b.kw=1.2*b.rate
  b.why=b.rate?'Growing':'No power';b.state=b.rate?'running':'waiting'
  b.progress=(b.progress||0)+dt*b.rate/harvest
  if(b.progress>=1){
   const meals=trays===2&&a.water>=2*perMeal-1e-9?2:1
   draw(a,'water',perMeal*meals);meter(o,{water:perMeal*meals},{})
   b.progress--;b.made=(b.made||0)+1
   l.food+=meals;l.crops+=meals
   if(l.crops===meals)record(o,'First harvest',meals===2?'Chen harvested two meals from the greenhouse.':'One fresh meal from the greenhouse.')
  }
 }
}
function eat(o,l){
 const meal=Math.min(o.crew,l.food)
 l.food-=meal;l.meals+=meal
 if(meal<o.crew)l.hunger+=1-meal/o.crew
 else l.hunger=Math.max(0,l.hunger-1)
}
function bedCount(b){return b.bunks?4:2}
function supplies(o){
 const pack=o.moon.reserves||{}
 let air=pack.oxygen||0,water=pack.water||0,beds=0,garden=false
 for(const b of o.layout.items){
  if(dwelling(b)&&!b.off){
   air+=b.storage.oxygen||0;water+=b.storage.water||0
   if(b.rate>.99)beds+=bedCount(b)
  }
  if(b.kind==='greenhouse'&&!b.off)garden=true
 }
 const crew=Math.max(1,o.crew)
 return {air:air/(dayLength*airRate*crew),water:water/(dayLength*waterRate*crew),beds,garden}
}
export function needs(o){
 const l=o.life
 if(!l)return null
 const w=watchAt(o.t,o),v=supplies(o)
 return {...v,food:l.food/(3*Math.max(1,o.crew)),sleep:l.rest,day:w.day,
  night:o.shadow,left:w.left,pace:l.pace,ready:l.ready,asleep:l.asleep,warning:l.alert,
  morning:l.morning,breath:l.breath,argo:o.camp?.argo??null,rescues:l.rescues,
  rescue:l.rescue,ice:l.ice,meals:l.food,hunger:l.hunger,crops:l.crops,
  nourished:!!(l.crops||l.rations),pending:l.order||'',wait:l.wait,cool:l.cool,spent:l.spent,notice:l.notice}
}
export function watchStep(s,dt,take){
 const o=s.o,l=o.life
 if(!l)return
 gardens(o,l,dt,take)
 if(o.t>=l.nextMeal-1e-8){if(!l.rescue)eat(o,l);l.nextMeal+=dayLength/3}
 else if(l.hunger>0&&l.food>=o.crew)eat(o,l)
 if(o.camp)return
 l.rest=o.shadow?Math.min(1,l.rest+dt/90):Math.max(0,l.rest-dt/dayLength)
 l.asleep=!!o.shadow
 for(const b of o.layout.items)if(dwelling(b)&&!b.off&&o.shadow&&b.rate>0)b.slept=(b.slept||0)+dt
}
function wake(l,message){
 l.asleep=false;l.bed='';l.until=0;l.notice=message
}
function sleep(o,b){
 const l=o.life,w=watchAt(o.t,o),cot=!b
 if(l.rescue>0)return 'Returning to camp after rescue'
 if(!cot){
  if(!dwelling(b)||b.off||b.rate<.99)return 'Restore habitat power for warm bunks'
  if(supplies(o).beds<o.crew)return 'Unfold enough bunks for the whole crew'
 }
 const night=w.phase||w.left<=360
 if(!night&&l.rest>.68)return 'Rested · turn in within six minutes of shadow'
 const stock=supplies(o)
 if(stock.air<.25||stock.water<.25||l.hunger>=1)return 'Check supplies before sleeping'
 l.asleep=true;l.bed=cot?'lander':b.id
 l.until=o.t+(night?w.left+(w.phase?0:w.duration):90)
 l.sleepTime=0
 l.notice=night?'Off watch · resting until sunlight':'Short rest · back on watch in 90 s'
 return l.notice
}
export function emergency(o,reason){
 const l=o.life
 if(l.rescue>0)return 'Shelter sealed · help is inbound'
 wake(l,reason+' · sealed in the lander')
 l.rescue=120;l.rescues++;l.spent+=120
 // The lander has an independent short-duration emergency life-support loop.
 // Rescue uses the next radio slot. All equipment and stock stay where placed.
 l.cool=Math.max(l.cool,dayLength)
 o.refuge=l.rescue
 if(o.growth){
  const paid=Math.min(12,o.growth.credits)
  o.growth.credits-=paid
  l.notice+=' · '+paid+' credits spent'
  record(o,'Shelter sealed',reason+'. Relief in two minutes. '+paid+' credits spent.')
 }else record(o,'Shelter sealed',reason+'. One radio delivery slot lost. Relief in two minutes.')
 return l.notice
}
function radio(o,k){
 const l=o.life
 if(o.growth)return 'Open Call Earth to order supplies'
 if(l.order)return 'Relief capsule already on its way'
 if(l.cool>0)return 'One delivery per day · '+Math.ceil(l.cool)+' s until the next slot'
 l.order=k;l.wait=150;l.cool=dayLength;l.orders++
 return (k==='ration'?'Twelve meals':'16.2 kg ice')+' inbound in 150 s · next slot tomorrow'
}
function moveWater(o,b){
 const sources=[o.moon.reserves,...o.layout.items.filter(x=>dwelling(x)&&!x.off).map(x=>x.storage)]
 let q=0
 for(const s of sources)q+=transfer(o,b.id,'water',draw(s,'water',roomFor(o,b.id,'water')))
 return q?whole(q)+' L transferred from drinking supply':'No spare water or space'
}
export function lifeOrder(o,k,b){
 const l=o.life
 if(!l)return 'No occupied camp'
 if(b&&![...o.layout.items,...o.buildings].includes(b))return 'Equipment moved'
 if(k==='bunks'&&b&&dwelling(b)){
  if(b.bunks)return 'All four bunks are open'
  b.bunks=true
  return 'Two folding berths lowered · four bunks'
 }
 if(k==='grow'&&b?.kind==='greenhouse'){
  b.off=!b.off
  return b.off?'Grow lamps off':'Growing cycle resumed'
 }
 if(k==='water'&&b?.kind==='greenhouse')return moveWater(o,b)
 if(!o.camp)return 'Only available at a crew lander'
 if(k==='ice'&&['warehouse','water','plant','tank','rack'].includes(b?.kind)){
  const sent=transfer(o,b.id,'ice',l.ice)
  l.ice=Math.max(0,l.ice-sent)
  return sent?whole(sent)+' kg ice loaded · '+whole(l.ice)+' kg left':l.ice?'Ice bin full':'Unload ice from cargo or request a shipment'
 }
 if(k==='wake'){wake(l,'Back on watch');return l.notice}
 if(k==='rest'||k==='sleep'&&b)return sleep(o,k==='rest'?null:b)
 if(k==='freight'||k==='ration')return radio(o,k)
 if(k==='recover')return emergency(o,'Relief requested')
 return 'Check the camp'
}
function crewStores(o,dt){
 const l=o.life,pack=o.moon.reserves
 const countdown=v=>v<=dt+1e-8?0:v-dt
 l.cool=countdown(l.cool)
 if(l.order){
  l.wait=countdown(l.wait)
  if(!l.wait){
   if(l.order==='ration'){l.food+=12;l.rations++}
   else l.ice+=16.2
   l.notice=l.order==='ration'?'Relief · twelve meals in the galley':'Relief · 16.2 kg ice at the lander'
   record(o,'Relief capsule received',l.notice);l.order=''
  }
 }
 if(l.rescue>0){
  l.rescue=countdown(l.rescue)
  o.refuge=l.rescue
  if(!l.rescue){
   if(l.chillRescue){
    // Cold evacuation supplies a survival floor. It must never be a
    // profitable source of provisions for a stocked settlement.
    pack.oxygen=Math.max(pack.oxygen,o.crew*airRate*dayLength/2)
    pack.water=Math.max(pack.water,o.crew*waterRate*dayLength/2)
    l.food=Math.max(l.food,Math.ceil(1.5*o.crew));l.chillRescue=false
    wake(l,'Cabin evacuation complete · emergency stores checked')
   }else{
    pack.oxygen+=o.crew*airRate*dayLength*2;pack.water+=o.crew*waterRate*dayLength*2
    l.food+=6*o.crew
    wake(l,'Relief arrived · two days of supplies'+(o.growth?'':' · next cargo slot spent'))
   }
   l.rest=1;l.hunger=0
   record(o,'Back on watch',l.notice)
  }
 }
}
function approach(o,dt,v){
 const c=o.camp,l=o.life
 // Count local production and usable reserves, including landed provisions.
 const arriving=o.crew+3
 l.ready=l.breath&&!!(l.crops||l.rations)&&v.beds>=arriving&&v.air>=.5&&v.water>=.5&&l.food>=arriving
 if(c.argo==null&&l.ready&&!o.shadow&&!l.asleep&&!l.rescue){
  c.argo=0
  l.notice='Argo has the beacon · three crew inbound'
  record(o,'Argo on final',l.notice)
 }
 if(c.argo==null)return
 const crossing=c.argo<28
 c.argo+=dt
 if(crossing&&c.argo>=28){
  o.crew+=3
  // The three travellers carry their own two-day EVA provisions.
  const pack=o.moon.reserves
  pack.oxygen+=6*dayLength*airRate;pack.water+=6*dayLength*waterRate
  l.food+=18
  l.notice='Argo down · '+o.crew+' on watch · three personal two-day packs unloaded'
  record(o,'Welcome to camp',l.notice)
 }
}
function changeWatch(o,dt,v){
 const l=o.life,w=watchAt(o.t,o)
 const day=w.day>l.day
 const air=v.air,water=v.water,food=l.food/(3*o.crew)
 if(!l.rescue){
  // A powered bunk per resident lets the watch rotate through shadow
  // without taking the camera or skipping any work in progress.
  l.rotation=!!(o.growth&&o.shadow&&!l.asleep&&v.beds>=o.crew&&air>.25&&water>.25&&!l.hunger)
  l.rest=clamp(l.rest+(l.asleep||l.rotation?dt/(l.bed==='lander'?225:150):-dt/dayLength))
  if(l.rotation)for(const b of o.layout.items)if(dwelling(b)&&b.rate>=.99&&!b.off)b.slept=(b.slept||0)+dt
  if(l.asleep){
   l.sleepTime+=dt
   const cabin=l.bed!=='lander'&&o.layout.items.find(b=>b.id===l.bed)
   if(cabin)cabin.slept=(cabin.slept||0)+dt
   if(l.bed!=='lander'&&(!cabin||cabin.rate<.99||v.beds<o.crew))wake(l,'Wake up · bunks lost heat')
   else if(air<.25||water<.25||l.hunger>=1)wake(l,'Wake up · check reserves')
   else if(day&&!o.winter||o.t>=l.until)wake(l,day||l.sleepTime>91?'Sunrise · back on watch':'Rest complete')
  }
  if(air<1e-9||water<1e-9||l.hunger>=2)emergency(o,air<1e-9?'Air reserve empty':water<1e-9?'Water reserve empty':'Two missed meals')
 }
 if(day){
  l.nights++;l.morning=true;l.day=w.day
  record(o,'Morning '+w.day,l.nights===1?'First night complete. Plan your next shipment from Earth.':o.winter?'Fresh watch · check the shadow calendar.':'Sunlight has reached the arrays.')
 }
 l.pace=l.rescue?0:Math.max(.46,1-.34*clamp((.33-l.rest)/.33)-.34*clamp(l.hunger)-.14*clamp((.5-food)*2))
 l.alert=l.rescue?'Lander sealed · relief in '+Math.ceil(l.rescue)+' s':
  air<.75&&air<=water?'Air low · split ice or call for relief':
  water<.75?'Water low · melt ice or call for relief':
  l.hunger?'Meal missed · crew slowing down':food<1?'Less than one day of food':
  !l.asleep&&l.rest<.2?'Crew tired · warm bunks or the lander cot':''
}
export function campCrew(s,dt,take,heat=0){
 const o=s.o,l=o.life,pack=o.moon.reserves
 crewStores(o,dt)
 const homes=o.layout.items.filter(b=>dwelling(b)&&!b.off)
 // The suit pack is kept separate, leaving the cabin's inlets open for a
 // first locally produced breath. The crew draws from cabin stores first.
 let air=l.rescue?0:airRate*dt*o.crew,water=l.rescue?0:waterRate*dt*o.crew
 const demandA=air,demandW=water
 for(const b of homes){
  const q=b.storage
  // Occupied bunks use a smaller heated volume than the work deck.
  const power=drawWarmth(o,b,1.5-insulation(b)+Math.max(0,(o.shadow&&!l.asleep&&!onDuty(o,'electrician')?1.5:0)-heat/homes.length),dt)
  b.rate=take(power,b.id);b.kw=b.rate*power
  b.state=b.rate>=.99?'running':'power';b.why=b.rate>=.99?'Warm cabin':'On suit power'
  if(!l.breath&&q.oxygen>1e-8&&b.rate>=.99&&attached(o,b.id).some(e=>e.to===b.id&&e.item==='oxygen'&&e.delivered>0)){
   l.breath=true;l.notice='First breath · local oxygen reached the cabin'
   record(o,'First breath',l.notice)
  }
  air-=draw(q,'oxygen',air);water-=draw(q,'water',water)
 }
 air-=draw(pack,'oxygen',air);water-=draw(pack,'water',water)
 const used=demandA-air,drunk=demandW-water
 o.consumed+=used;o.drunk+=drunk
 meter(o,{oxygen:used,water:drunk},{})
 watchStep(s,dt,take)
 const v=supplies(o)
 approach(o,dt,v)
 s.oxygen=pack.oxygen;o.water=pack.water
 for(const b of homes){s.oxygen+=b.storage.oxygen||0;o.water+=b.storage.water||0}
 s.target=Math.max(s.oxygen,homes.length*3.6,1)
 o.waterCap=Math.max(o.water,homes.length*12,1)
 changeWatch(o,dt,supplies(o))
}
export function lifeCard(o,b,p){
 const l=o.life
 const cmd=(label,k)=>({label,cmd:'local.'+b.id+'.'+k})
 if(o.camp&&l.ice>1e-6&&['plant','water','warehouse','tank','rack'].includes(b.kind)){
  p.actions.unshift(cmd('Load ice · '+whole(l.ice)+' kg in reserve','ice'))
 }
 if(dwelling(b)&&!b.off){
  const count=bedCount(b)
  if(o.camp){
   p.status=b.why||'Sealing'
   p.alert=b.state==='power'
   p.reason=b.rate>=.99?'Warm bunks use less heat while everyone sleeps.':'Connect a solar wing or a charged battery.'
   p.details=count+' bunks · '+whole(b.storage.oxygen||0)+' kg O₂ · '+whole(b.storage.water||0)+' L · '+whole(b.kw||0)+' kW'
   if(!b.bunks)p.actions.unshift(cmd('Unfold two bunks','bunks'))
   p.actions.unshift(l.asleep?cmd('Wake crew','wake'):cmd('Sleep in bunks','sleep'))
  }else{
   p.details+=' · '+count+' beds · '+l.food+' meals · '+(l.asleep?'sleeping':'on watch')
  }
 }else if(b.kind==='greenhouse'){
  p.status=b.why||'Hydroponic beds'
  p.reason=o.camp?'Daylight grow cycle uses water from the pipe or spare drinking water.':'Pipe in water for the hydroponic beds.'
  p.details=whole((b.progress||0)*100)+'% crop · '+whole(b.storage.water||0)+' L · '+(b.made||0)+' harvested · '+l.food+' meals in stock'
  p.actions.unshift(cmd(b.off?'Switch lamps on':'Rest beds','grow'),cmd('Fill from drinking water','water'))
 }
}
export function checkLife(o){
 const l=o.life
 if(!l){if(o.camp)throw Error('Missing life support');return}
 const bad=()=>{throw Error('Invalid crew watch')}
 if(!o.moon||typeof l!=='object'||Array.isArray(l))bad()
 for(const key of ['food','ice','rest','hunger','pace','meals','crops','rations','day','nextMeal','orders','wait','spent','sleepTime','rescue','rescues','cool','nights']){
  if(!Number.isFinite(l[key])||l[key]<0)bad()
 }
 for(const key of ['asleep','breath','morning','ready'])if(typeof l[key]!=='boolean')bad()
 if(l.rest>1||l.pace>1||l.rescue>120||typeof l.bed!=='string'||l.order&&!['ration','freight'].includes(l.order))bad()
 if(typeof l.notice!=='string'||typeof l.alert!=='string'||l.asleep&&o.camp&&(!l.bed||!Number.isFinite(l.until)))bad()
 const pack=o.moon.reserves
 if(!pack||![pack.oxygen,pack.water].every(q=>Number.isFinite(q)&&q>=0))bad()
 if(o.growth){
  const ids=o.growth.recruits
  if(!o.camp||!Array.isArray(ids)||ids.some(id=>!Object.hasOwn(specialists,id))||new Set(ids).size!==ids.length||o.crew!==1+ids.length+(o.camp.argo>=28?3:0))bad()
 }
 if(o.camp&&(!o.growth&&![1,4].includes(o.crew)||o.camp.argo!=null&&(!Number.isFinite(o.camp.argo)||o.camp.argo<0)))bad()
}
