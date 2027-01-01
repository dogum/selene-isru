import {transfer} from './flow.js'
// The road is existing infrastructure, built by the same grader that the
// player can then take over. No mileage or consignments are pre-credited.
import {motorState,motorOrder} from './motor-line.js'
import {bank,design,schedule,civilStep} from './civil.js'
import {elevation} from './relief.js'
import {assign,tune,commission} from './robots.js'
import {direct} from './fleet.js'
import {communityOrder} from './community.js'
import {regionCommand} from './region.js'

export function startTransit(s){
 const o=s.o,c=bank(o),h=(x,z)=>elevation(o.moon.site,x,z)
 if(c.roads.length)return
 const road=design(o,h,{type:'road',via:0})
 if(!schedule(o,road))throw Error(road.error||'Could not order road')
 for(let i=0;i<30000&&c.jobs.length;i++)civilStep(o,.25,()=>1,true,()=>{})
 if(!c.roads.length)throw Error('Unfinished freight lane')
 const {warehouse,kite}=o.visit.ids
 communityOrder(o,'local.'+warehouse+'.freeze')
 communityOrder(o,'local.'+kite+'.kite')
 for(const cmd of ['auto','service']){
  const error=regionCommand(o,0,cmd)
  if(error)throw Error(error)
 }
 for(const [n,item] of ['kits','metal'].entries()){
  if(!direct(o,n,0)||!assign(o,n,item))throw Error('Failed dispatch '+n)
  tune(o,n,'autoService',true)
 }
 if(o.visit.avenues){
  for(const [n,item] of ['electronics','seals'].entries()){
   o.components-=transfer(o,o.visit.ids.frame,'frames',-1)
   if(!commission(o,'frame')||!assign(o,n+2,item))throw Error('Failed Earth porter '+item)
   tune(o,n+2,'autoService',true)
  }
 }
 const m=motorState(o)
 if(o.visit.avenues)Object.assign(m.units.utility,{x:21,berth:[21,31]})
 for(const [kind,delay] of Object.entries({digger:0,utility:0,tanker:8,hauler:15})){
  const truck=m.units[kind]
  truck.repeat=true;truck.delay=delay
  motorOrder(o,kind,'dispatch')
 }
 const job=design(o,h,{type:'level',x:95,z:12})
 if(job.job)schedule(o,job)
}
