import {checkMasonry} from './masonry.js'
import {checkSeason} from './winter.js'
import {checkGrowth} from './growth.js'
import {checkCamp} from "./camp-kit.js"
import {checkLife} from "./life.js"
import {sites} from './site-clock.js'
import {LIMIT} from './relief.js'
import {groundUtilities} from './elevation.js'
import {validateSpace} from './spaceport.js'
import {checkFactory} from './factory.js'
import {initGeology,checkGeology} from './geology.js'
import {initFlow,validateFlow} from './flow.js'
import {validateLayout} from './layout.js'
import {checkRegion} from './region.js'
import {checkSupply} from './supply.js'
import {checkMotors} from './motor-line.js'
import {checkCivil} from './civil.js'
import {migrate} from './circuits.js'
// Keep the v2 simulation codec. Camera-era shifts have their own storage
// namespace so neither autosave nor a manual save can mutate an original.
const original='selene.occupation.v2.',surface='selene.occupation.v3.',prior='selene.occupation.v4.',layout='selene.occupation.v5.',flow='selene.occupation.v6.',factory='selene.occupation.v7.',prefix='selene.occupation.v8.'
export function snapshot(sim,cam,goal){
 return JSON.stringify({version:2,saved:Date.now(),sim,rover:cam.rover,mode:cam.mode,pos:cam.getPosition(),camera:cam.snapshot?.(),goal})
}
export function validate(raw){
 const data=JSON.parse(raw)
 if(!data||data.version!==2||!Number.isFinite(data.sim?.t)||!Number.isFinite(data.rover?.x)||!Array.isArray(data.sim.cargo))throw Error('Invalid save')
 const story=data.sim.story
 if(story&&(!Number.isInteger(story.chapter)||story.chapter<1||story.chapter>8||
  !Array.isArray(story.ends)||!story.ends.every(Number.isFinite)||story.ends.length!==story.chapter-1||
  !story.flags||typeof story.flags!=='object'||Array.isArray(story.flags)||
  story.chapter>1&&!data.sim.o||story.chapter>2&&!data.sim.o?.crew))throw Error('Invalid campaign')
 const o=data.sim.o
 if(o&&(!Array.isArray(o.buildings)||o.version!==2||o.sites?.length!==3||!Number.isFinite(o.landing)))throw Error('Invalid colony')
 if(o){
  if(o.moon){
   const m=o.moon
   if(!Object.hasOwn(sites,m.site)||m.layer!=='surface'||!Number.isInteger(m.target)||m.target< -1||m.target>=o.sites.length||!data.sim.sandbox||data.sim.story)throw Error('Invalid survey settlement')
   if(o.visit&&(m.site!=='connecting-ridge'||typeof o.visit.ids!=='object'||!o.visit.ids))throw Error('Invalid ridge visit')
   if(o.camp)checkCamp(o)
   if(o.life)checkLife(o)
   m.limit=LIMIT
  }
  checkCivil(o.civil);checkMotors(o);checkSupply(o);checkRegion(o);migrate(o);if(o.layout)validateLayout(o);validateFlow(o);checkFactory(o);if(o.geology)checkGeology(o)
  checkGrowth(o);checkSeason(o);checkMasonry(o);validateSpace(o);if(o.flow)groundUtilities(o)
  // Never replay physical input after a reload. An automatic truck keeps its leg.
  if(o.motors)for(const v of Object.values(o.motors.units))if(v.mode==='manual'){
   v.mode='hold';v.hold='Driver change';v.speed=0
  }
 }
 return data
}
function legacy(slot,key){
 if(!key)return legacy(slot,factory)||legacy(slot,flow)||legacy(slot,layout)||legacy(slot,prior)||legacy(slot,surface)||legacy(slot,original)
 try{
  const data=validate(localStorage.getItem(key+slot))
  data.legacy=slot
  // A shift before First Breath still needs the intro to create a colony.
  if(data.sim.o){validateLayout(data.sim.o);initFlow(data.sim.o,true);initGeology(data.sim.o);delete data.sim.story;data.sim.sandbox=data.sim.o.free=true}
  return data
 }catch{return null}
}
export function read(slot){
 try{
  if(slot.startsWith('factory-'))return legacy(slot.slice(8),factory)
  if(slot.startsWith('flow-'))return legacy(slot.slice(5),flow)
  if(slot.startsWith('layout-'))return legacy(slot.slice(7),layout)
  if(slot.startsWith('prior-'))return legacy(slot.slice(6),prior)
  if(slot.startsWith('surface-'))return legacy(slot.slice(8),surface)
  if(slot.startsWith('archive-'))return legacy(slot.slice(8),original)
  if(slot.startsWith('legacy-'))return legacy(slot.slice(7))
  const raw=localStorage.getItem(prefix+slot)
  if(raw!==null)return raw==='null'?null:validate(raw)
  // Keep the last occupied shift visible on the title screen. Every old
  // slot remains individually accessible from Saves, even after a restart.
  if(slot!=='auto'&&slot!=='free')return null
  const campaign=legacy('auto')
  if(slot==='auto')return campaign?.sim.o?null:campaign
  const free=legacy('free')
  return campaign?.sim.o&&(!free||campaign.saved>free.saved)?campaign:free
 }catch{return null}
}
export function put(slot,sim,cam,goal){
 try{
  let raw=snapshot(sim,cam,goal)
  validate(raw);localStorage.setItem(prefix+slot,raw);return true
 }catch{return false}
}
export function remove(slot){
 try{
  // An explicit restart must not resurrect an old autosave on refresh.
  if(slot==='auto'||slot==='free')localStorage.setItem(prefix+slot,'null')
  else localStorage.removeItem(prefix+slot)
 }catch{}
}
