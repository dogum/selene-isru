// A contact-mic mix, driven only by the last settled tick. Use the closest
// moving stretch of the actual line and the loudest motor in each band.
// More buildings never imply more oscillators.
import {busOf} from './flow.js'
import {priorityOf} from './island-power.js'
const {sin,cos,min,max}=Math
const clamp=x=>min(1,max(x,0))
const pumps=new Set(['water','plant','thermal','refinery','pipe','warehouse','tank','fuelTank'])
const empty=[]
function beltDistance(points,x,z){
 let nearest=22*22
 for(let i=1;i<points.length;i++){
  const a=points[i-1],b=points[i]
  const dx=b[0]-a[0],dz=b[1]-a[1]
  const u=clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1))
  const d=(a[0]+u*dx-x)**2+(a[1]+u*dz-z)**2
  if(d<nearest)nearest=d
 }
 return nearest
}
export function sampleYard(o,listener){
 const {x,z,agl=2}=listener||{}
 const up2=max(0,agl-2)**2
 let press=0,pump=0,strain=0,stall=0,line=0,sag=0,launch=0,firing=false
 if(o){
  for(const list of [o.buildings,o.layout?.items])for(const b of list||empty){
   const r2=(x-b.x)**2+(z-b.z)**2+up2
   const a=b.ship,f=a?.flight
   if(a&&!a.practice){
    if(a.countdown!=null||f?.phase==='ascent'&&f.alt<1400)firing=true
    if(f?.phase==='ascent'&&f.alt<180&&r2<180**2)
     launch=max(launch,clamp(f.throttle||0)*clamp(1-f.alt/180)/(1+r2/2600))
   }
   if(b.off||b.gridOff||!(r2<26**2))continue
   const circuit=o.flow&&o.moon?busOf(o,b.id):null
   if(circuit?.isolated)continue
   if(circuit&&!circuit.feed&&o.flow.links.some(e=>e.breaker&&e.paused&&
    (circuit===busOf(o,e.from)||circuit===busOf(o,e.to))))continue
   const level=(1-r2/26**2)/(1+r2/62)
   const rate=clamp(b.rate||0)
   if(b.kind==='press')press=max(press,level*rate)
   if(pumps.has(b.kind)){
    const frost=clamp(b.chill||0)
    if(b.frozen)stall=max(stall,level)
    else{
     pump=max(pump,level*rate)
     strain=max(strain,level*frost*(.23+.77*rate))
    }
   }
   if(b.gridAsk>.01&&b.gridDraw<b.gridAsk*.985){
    const priority=priorityOf(b)
    if(priority==='spare'||(circuit?.protect||b.nightReserve&&o.shadow)&&priority!=='vital')continue
    sag=max(sag,(1-clamp(b.gridDraw/b.gridAsk))*level)
   }
  }
  if(up2<484)for(const e of o.flow?.links||empty){
   if(!listener||e.mode!=='belt'||e.paused||e.why==='Full'||!e.rate||!e.packets?.length||!e.deck)continue
   const d=min(484,up2+beltDistance(e.deck,x,z))
   const load=clamp(e.packets.length/4)
   line=max(line,clamp(e.rate)*(.37+.63*load)*(1-d/484)/(1+d/34))
  }
 }
 return {press,pump,strain,stall,line,sag,launch,firing,storm:!!o?.storm?.active,
  danger:!!(o?.winter?.run?.cold||o?.life?.rescue||o?.life?.hunger),night:!!o?.shadow}
}

// Original, widely spaced sonorities from three detuned sine partials.
// Each scene chooses a register, interval palette and silence. Phrases
// unfold on the audio clock, never at 4× or sleep speed. No loops or files.
const voicing={
 day:    {base:164.6,tones:[1,1.498,1.881,2.245,2.986],steps:4,space:1.28,rest:21,tail:5.8,level:.043},
 night:  {base:109.8,tones:[1,1.336,1.498,2.245,2.669],steps:3,space:2.38,rest:30,tail:8,level:.041},
 trouble:{base:91.7, tones:[1,1.057,1.412,2.118],steps:3,space:.92,rest:12,tail:3.4,level:.04},
 launch: {base:123.3,tones:[1,1.498,2.245,2.519,3.36],steps:5,space:.87,rest:17,tail:6,level:.057}
}
export function soundscape(voice){
 let prior,listenerState,readAt=0,nextCrackle=0,lastStrike=-1,nextNote=0,mood='',step=0,hold=0
 let seed=34,prevTone=0
 const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}
 const tails=[]
 function release(t){
  for(const {gain,end} of tails)if(end>t){
   const level=gain.value
   gain.cancelScheduledValues(t)
   gain.setValueAtTime(level,t)
   gain.setTargetAtTime(0,t,.16)
  }
  tails.length=0
 }
 function music(t,want){
  if(mood!==want&&(t>=hold||want==='launch'||want==='trouble'&&mood!=='launch')){
   release(t)
   mood=want;step=0;hold=t+4
   nextNote=t+(want==='launch'?.15:want==='trouble'?.62:1.42)
  }
  if(t<nextNote)return
  const v=voicing[mood]
  let k=step===0?0:mood==='launch'?step:1+Math.floor(random()*(v.tones.length-1))
  if(k===prevTone&&step)k=1+k%(v.tones.length-1)
  prevTone=k
  const hz=v.base*v.tones[k],amp=v.level*(step?.72:1)
  const attack=(mood==='trouble'?.14:mood==='night'?1.12:.46)*(.72+random()*.38)
  while(tails.length&&tails[0].end<=t)tails.shift()
  for(const [ratio,level,life] of [[1,1,v.tail],[1.003,.43,v.tail*.87],[2.006,.18,v.tail*.54]]){
   const {gain}=voice('sine',hz*ratio,0,amp*level,t,life,attack)
   tails.push({gain,end:t+life})
  }
  nextNote=t+v.space*(.74+random()*.46)
  if(++step===v.steps){step=0;nextNote+=v.rest*(.78+random()*.54)}
 }
 function update(t,o,listener,helmet,rocket,mix,paused){
  if(!o||paused){
   if(prior){
    release(t)
    for(const name of ['driveTone','coldBearing','sheave','conveyor','grid','launchFloor','padFrame','radiation'])mix(name,0)
    prior=null;mood='';hold=0
   }
   return
  }
  const strike=Math.floor((o.t+.8+1e-7)/1.6)
  const reset=prior!==o
  if(reset){release(t);prior=o;mood='';hold=0;nextCrackle=t}
  // Read the exact stroke on a press downbeat, even at high clock rates.
  const crossed=!reset&&strike>lastStrike
  if(reset||crossed||t>=readAt){
   readAt=t+.07
   listenerState=sampleYard(o,listener)
  }
  lastStrike=strike
  const y=listenerState,treble=helmet?.24:1,boots=helmet?1.18:.89
  const load=max(y.press,y.line,y.pump)
  const volts=1-.47*y.sag
  const rattle=(.58+.42*sin(47*t))*y.strain
  // Motor fundamental drops before the joint seizes. After a freeze,
  // only the intermittent low-frequency contactor attempt remains.
  const kick=y.stall*max(0,cos(3.1*t))**14
  mix('driveTone',boots*(.043*y.pump+.048*rattle+.037*kick),
   (121+4*sin(13*t)-44*y.strain-46*kick)*volts)
  mix('coldBearing',treble*(.154*rattle+.092*kick),402+135*sin(37*t),2.2)
  mix('sheave',.046*boots*y.line,(76+27*y.line+2.3*sin(12*t))*volts)
  mix('conveyor',.101*treble*y.line*(.72+.28*cos(28*t)),620*volts,1.7)
  mix('grid',.028*max(y.sag,load)*(1-.6*y.sag),93*volts)
  mix('launchFloor',y.launch*boots*.172,48+2.4*sin(t*15))
  mix('padFrame',y.launch*(helmet?.29:.51),108+18*sin(t*11),.76)
  mix('radiation',y.storm?.043:0,2180+470*sin(t*17),.91)
  if(crossed&&y.press>.012){
   voice('sine',133*volts,0,.278*boots*y.press,t,.37,.005,43)
   voice('noise',helmet?202:461,.77,.37*y.press,t,.26,.003,88)
   voice('noise',1130,1.61,.22*treble*y.press,t+.105,.22,.007,302)
  }
  if(y.storm&&t>=nextCrackle){
   // Particle interference on the radio survives helmet filtering.
   const volume=.08+random()*.12
   voice('noise',1150+random()*1760,1.2,volume,t,.061,.002,819)
   voice('noise',3950,1.5,volume*.7,t+.034+random()*.087,.089,.002,1570)
   nextCrackle=t+.27+random()**2*2.5
  }
  music(t,y.firing||rocket>.6?'launch':y.danger||y.storm||y.sag>.32||y.stall>.28?'trouble':y.night?'night':'day')
 }
 return {update,get mood(){return mood}}
}
