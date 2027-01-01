// Physical survey actions. The return trip ends at a real cold store or a
// sample cache at the landing coordinates, never in a global inventory.
import {assay,assayText,coreSample,surveyAt} from './geology.js'
import {transfer} from './flow.js'
import {RIDGE,conditions,sites} from './site-clock.js'

const home={x:0,z:0,name:'Base camp'}
export const destination=o=>o.sites[o.moon.target]||home
const dist=(p,q)=>Math.hypot(p.x-q.x,p.z-q.z)
const sampleType=o=>o.moon.site===RIDGE?'miner':'drill'
const findStore=(o,p)=>o.layout.items.find(b=>['rack','warehouse'].includes(b.kind)&&dist(p,b)<14)
const onFoot=cam=>{const [x,z]=cam.getPosition();return {x,z}}
const rounded=x=>Number(x.toFixed(3))
export function fieldWork(o,cam,work){
 const r=cam.rover,drive=cam.mode==='drive',point=drive?r:onFoot(cam),m=o.moon
 if(work==='deposit'){
  const b=findStore(o,r)
  if(!b&&dist(home,r)>16)return 'Park within 14 m of a warehouse or return to camp'
  if(!drive&&dist(point,r)>10)return 'Return to the Cruiser'
  if(Math.abs(r.speed)>.4)return 'Stop to unload'
  const q=b?transfer(o,b.id,'ice',o.cargo):o.cargo
  if(q<1e-8)return b?'No space. Empty this cold store.':'No sample in the Cruiser'
  if(!b)m.cache=rounded((m.cache||0)+q)
  o.cargo=rounded(o.cargo-q);o.manual+=q;m.returns++;o.trips++
  return rounded(q)+' kg ice · '+(b?'delivered to storage':'cached at camp · collect with the Cruiser')
 }
 if(work==='collect'){
  if(!drive||Math.abs(r.speed)>.4||dist(home,r)>16||!m.cache)return 'Park at camp to collect the sample'
  const q=Math.min(2.7-o.cargo,m.cache)
  m.cache=rounded(m.cache-q);o.cargo=rounded(o.cargo+q)
  return 'Cruiser · '+o.cargo+' kg aboard'
 }
 if(cam.mode!=='suit'&&!drive)return 'Step into boots or take the Cruiser to sample the ground'
 if(drive&&Math.abs(r.speed)>.4)return 'Brake to take a reading'
 const {x,z}=point,kind=work==='metal'?'drill':sampleType(o)
 if(!assay(o,x,z,kind).surveyed)return surveyAt(o,x,z,kind)
 if(kind==='miner'&&dist(point,r)>12)return 'Bring the Cruiser within 12 m to store the core'
 const msg=coreSample(o,x,z,kind)
 if(o.cargo&&kind==='miner')m.target=-1
 return msg
}
export function fieldTask(o,cam){
 const r=cam.rover,m=o.moon,g=destination(o),ice=m.site===RIDGE,drive=cam.mode==='drive'
 const action=(title,text,id,label,alt='map',altName='Field map')=>({title,text,id,label,alt,altName})
 if(cam.mode==='overview')return action(sites[m.site].name,'Build from the toolbar or mark a survey site on the map.','build','Build')
 if(cam.mode!=='suit'&&!drive)return action('Surface survey',sites[m.site].coords,'map','Field map','drive','Drive')
 const pos=drive?r:onFoot(cam),kind=sampleType(o),a=assay(o,pos.x,pos.z,kind),text=assayText(o,pos.x,pos.z,kind)
 const near=dist(pos,g)<=16,atHome=dist(r,home)<=16,truck=dist(pos,r)<12
 const cold=ice&&conditions(o,pos.x,pos.z).dark>.93
 const driveHint=cold?'F headlights · C camera':'WASD steer · C camera · F lights'
 if(drive&&r.autopilot)return action('Driving to '+g.name,driveHint,'stop','Stop rover','lights',r.lamps?'Lights off':'Headlights')
 if(o.cargo&&truck&&(atHome||findStore(o,r)))return action('Core secured · '+o.cargo+' kg','Unload into a nearby cold store or cache it at camp.','sample.deposit','Unload ice')
 if(o.cargo&&truck)return action(text+' · '+o.cargo+' kg aboard','Bring the sample up to camp or park at a cold store.','go.-1','Drive home','sample.core','Drill again')
 if(m.cache&&atHome&&drive)return action('Camp cache · '+m.cache+' kg','Collect the ice and drive up to a warehouse.','sample.collect','Collect ice','build','Build')
 if(near&&m.target>=0||cold||!ice&&!drive){
  if(a.drilled&&!ice)return action(text,'Place a regolith drill and smelt the ore here or survey another patch.','add.drill','Place drill')
  return action(g.name+' · '+text,drive&&Math.abs(r.speed)>.4?'Brake with Space to sample this ground.':a.surveyed?'The core tells us the actual grade.':'Read the ground before drilling.',a.surveyed?'sample.core':'sample.scan',a.surveyed?'Drill core':'Survey here')
 }
 if(m.target===-1&&near&&o.growth)return action(o.growth.name||'Colony','Book a flight or plan your next line.','grow','Technology','market.tab.supplies','Call Earth')
 if(m.target===-1&&near)return action('Camp · free build','B to build. Choose a survey point on the map.','build','Build')
 return action(g.name+' · '+Math.ceil(dist(pos,g))+' m',drive?driveHint:'Read the ground here, or drive the marked route.','go.'+m.target,'Drive to marker','sample.metal',assay(o,pos.x,pos.z,'drill').surveyed?'Core soil':'Survey soil')
}
