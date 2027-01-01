// Contiguous intervals from the same reference mast as the surface lighting.
// One imported hour is a game-design unit, never a prediction for the player's site.
import {spans} from './sun-year.js'
const passages=[]
let hour=0
for(const token of spans.split(' ')){
 const [n,level=100]=token.split(':').map(Number),dark=level<50,p=passages.at(-1)
 if(p?.dark===dark)p.end+=n
 else passages.push({start:hour,end:hour+n,dark})
 hour+=n
}
function group(begin,end,seconds){
 return passages.filter(p=>p.dark&&p.start>=begin&&p.start<end)
 .map(p=>({hour:p.start,offset:(p.start-begin)*seconds,span:(p.end-p.start)*seconds}))
}
export const opening=group(2890,2977,12),winterTrain=group(4178,4351,6)
export const modes={off:0,calm:.65,standard:1,severe:1.35}
export const severity=o=>modes[o.winter?.mode]||0
export const longest=winterTrain.reduce((a,b)=>a.span>b.span?a:b)
const ordinary=1680
export function startSeason(o,mode='standard',old=false){
 // A resumed colony keeps today's light and the next ordinary crossing.
 const wait=old&&o.camp?ordinary-o.t%ordinary:0
 const w=o.winter={start:o.t+wait,mode,serial:0,history:[],log:[],repairs:0,auto:false,lost:0,blackouts:0,
  nights:0,clean:0,best:0,forecast:[],trained:false,heatOut:0}
 plan(w)
 return w
}
function add(w,start,span,name,hour=0){
 w.forecast.push({start,end:start+span,name,hour})
}
function spell(w,time,train){
 for(const p of train?winterTrain:opening){
  add(w,time+p.offset,p.span,train?p.hour===longest.hour?'Deep winter':'Winter front':'Long crossing',p.hour)
 }
}
function plan(w){
 add(w,w.start+1500,180,'Short crossing')
 spell(w,w.start+2580,false)
 w.next=w.start+2580+2580
}
// Publish the first cluster well in advance. At orbit retain announced near
// crossings. Never insert a surprise shadow inside the preparation window.
export function advanceSeason(o){
 const w=o.winter
 if(!w||!severity(o))return
 if(!w.trained&&(o.space?.orbits||o.visit)&&o.t>=w.start){
  w.trained=true
  w.forecast=w.forecast.filter(p=>p.start<o.t+900||p.start<=w.start+2580)
  const tail=w.forecast.at(-1)
  w.next=Math.max(o.t+1020,(tail?.end||o.t)+240)
  if(o.visit){w.forecast=[];w.next=o.t+900}
  spell(w,w.next,true)
  w.next+=2688
 }
 if(!w.forecast.length||w.forecast.at(-1).end<=o.t||w.next-o.t<960){
  spell(w,w.next,w.trained)
  w.next+=w.trained?2688:2580
 }
}
export function passage(o,t=o.t){
 const w=o.winter
 if(!w||t<w.start||!modes[w.mode])return
 return w.forecast.find(p=>p.end>t)
}
export function seasonWatch(o,t){
 const p=passage(o,t)
 if(!p)return
 const w=o.winter,i=w.forecast.indexOf(p),dawn=w.forecast[i-1]?.end??w.start
 const phase=t>=p.start
 return {phase,left:(phase?p.end:p.start)-t,duration:p.end-p.start,since:t-dawn,light:p.start-dawn}
}
// Bank heat only with generating headroom. Thermal kWh offset the heater,
// never the 300 W controls and circulation load.
export function drawWarmth(o,b,kw,dt){
 b.heatKW=0
 if(!severity(o)||!o.shadow||!b.coil||b.holdHeat||!b.hot)return kw
 const q=Math.min(Math.max(0,kw-.30),b.hot*60/dt)
 b.hot=Math.max(0,b.hot-q*dt/60);b.heatKW=q;o.winter.heatOut+=q*dt/60
 return kw-q
}
