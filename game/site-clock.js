// Environment state is sampled for a particular settlement and surface.
// Source constants/constants.json, lightConnectingRidge, 2037.31 worst storage year.
import {trapDepth,elevation} from './relief.js'
export const RIDGE='connecting-ridge',MARE='apollo-17'
export const sites={
 [RIDGE]:{name:'Connecting ridge',coords:'89.45° S  222.8° E',feature:'Polar ice · long daylight'},
 [MARE]:{name:'Taurus–Littrow',coords:'20.193° N  30.915° E',feature:'Titanium-rich mare · dry'}
}
export const spans='2776 3:84 86 7:81 5:97 12:85 1:59 1:36 7:18 21:0 3:18 1:65 31 1:76 1:42 19:0 1:17 1:41 1:50 1:74 78 1:84 1:58 1:34 2:14 1:9 1:18 2:39 1:75 403 1:75 1:54 1:37 1:30 2:32 3:19 12:1 1:17 2:40 2:58 1:81 11:96 2:86 23:97 1:90 8:97 1:86 1:59 2:40 2:23 3:38 4:55 2:42 5:20 70:1 3:20 3:40 2:58 3:77 16:99 1:57 1:20 27:0 1:23 1:43 2:61 2:82 8:99 2:85 6:59 2:38 1:15 3:6 1:28 1:66 43 1:79 1:56 1:32 14:1 4:21 1:49 1:76 17:99 1:90 2:90 4:87 368 1:84 1:56 2:20 24:0 1:18 1:36 4:53 13:44 15:60 7:45 2:58 3:77 1:61 1:28 8:2 3:12 83:0 2:18 3:37 1:53 1:77 13:99 1:84 1:57 1:19 29:0 1:20 2:36 2:59 2:80 4:98 2:82 2:61 4:38 4:22 4:0 1:12 1:48 1:81 41 1:84 1:64 1:41 1:18 17:2 1:19 1:38 1:66 15:99 13:84 366 1:85 1:63 1:42 6:19 14:1 1:25 2:40 1:55 2:81 5:94 1:89 3:93 5:86 31:97 1:71 1:53 5:38 6:60 3:42 10:20 63:0 1:28 1:48 2:61 4:80 20 1:79 1:46 1:13 24:0 1:21 1:55 1:80 22:99 1:83 4:63 48 1:75 1:47 1:22 6:2 1:20 1:48 1:69 2:77 414 5:79 110 2:82 4:61 2:71 1:59 1:28 4:2 1:12 3:34 1:14 7:3 1:13 1:33 2:55 2:75 35 1:81 1:53 6:19 9:43 1:60 1:80 2492'
const levels=spans.split(' ').flatMap(span=>{
 const [h,sun=100]=span.split(':').map(Number)
 return Array(h).fill(sun/100)
})
const clamp=n=>Math.min(1,Math.max(0,n))
const tau=Math.PI*2
const turns=Float32Array.from(levels,(v,i)=>{
 let j=1
 while(j<levels.length&&(levels[(i+j)%levels.length]<.5)===(v<.5))j++
 return j
})
const smooth=u=>u*u*(3-2*u)
// Preserve the entire year and its order. Arrive toward the end of a sunny spell.
// A watch stretches one daylight spell and one shadow passage into a
// playable day. The pre-existing survey and Meridian clocks are unchanged.
export const dayLength=1680,lightLength=1500
export function watchAt(t){
 const time=t%dayLength,phase=time>=lightLength
 return {day:1+Math.floor(t/dayLength),time,phase,left:(phase?dayLength:lightLength)-time,duration:dayLength-lightLength}
}
export function skyAt(site,t,o){
 if(o?.camp){
  const watch=watchAt(t),u=Math.min(1,watch.time/lightLength),mare=site===MARE
  const edge=Math.min(1,watch.left/22,watch.day===1?1:watch.time/22)
  const sun=watch.phase?0:smooth(edge)
  return {...watch,sun,azimuth:mare?Math.PI*(.25-u):2.95-u*1.75,altitude:.068+(mare?1.11:.023)*Math.sin(Math.PI*u)}
 }
 if(site===MARE){
  const cycle=(t+32)%405,lit=cycle<325
  const angle=Math.PI*cycle/325
  const sun=lit?smooth(clamp(Math.min(cycle,325-cycle)/9)):0
  return {sun,phase:!lit,left:lit?325-cycle:405-cycle,duration:80,
   azimuth:Math.PI*.25-angle,altitude:lit?.065+1.11*Math.sin(angle):.065}
 }
 const h=(t/.58+2520)%levels.length,i=Math.floor(h),u=h-i,value=levels[i],edge=turns[i],next=(i+edge)%levels.length
 return {sun:value+(levels[(i+1)%levels.length]-value)*smooth(clamp((u-.65)/.35)),hour:h,
  phase:value<.5,left:(edge-u)*.58,duration:(value<.5?0:turns[next])*.58,
  azimuth:2.95-(h-2520)*tau/708.7,altitude:.068+.023*Math.cos(tau*h/levels.length)}
}
// Local relief supplements the reference mast chronology. A nearby lip can
// obstruct panels even when the ridge is lit. Never double-count distant horizons.
export function exposure(moon,x,z,sky,mast=2){
 const site=moon.site,lit=sky.sun*(1-trapDepth(site,x,z))
 if(!lit||sky.altitude>.54)return lit
 const y=elevation(site,x,z,moon.layer)+mast,dx=Math.cos(sky.azimuth),dz=Math.sin(sky.azimuth),slope=Math.tan(sky.altitude)
 let clear=1
 for(const r of [10,25,45,80,120]){
  const obstacle=elevation(site,x+r*dx,z+r*dz,moon.layer)
  clear=Math.min(clear,clamp(.5+(y+slope*r-obstacle)/(.8+.025*r)))
 }
 return lit*clear
}
export function conditions(o,x,z){
 const moon=o.moon,site=moon.site,sky=skyAt(site,o.t,o),dark=trapDepth(site,x,z),lit=exposure(moon,x,z,sky)
 // Diviner anchors, not a measurement or a thermal solver at this pixel.
 const sun=site===MARE?95+290*Math.pow(lit*Math.max(0,Math.sin(sky.altitude)),.25):
  65+(129.4-65)*lit+101.4*lit*clamp((sky.altitude-.045)/.046)
 const kelvin=dark*40+(1-dark)*sun
 return {...sky,lit,dark,kelvin,terrain:dark>.98?'Permanent shadow':dark>.13?'Crater wall':site===MARE?'Mare floor':'Polar ridge'}
}
