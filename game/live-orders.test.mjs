import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {orderGuards,constructionHold} from './live-orders.js'
import {supplyState,supplyStep,request,checkSupply,assign} from './supply.js'
import {resetBoard,supplyCommand,supplyMarkup} from './supply-desk.js'
import {routePods} from './supply-routes.js'
import {motorState,motorOrder} from './motor-line.js'
import {depotState,loadContract,abandon} from './depot.js'
import {operate,construct} from './occupation.js'
import {setLine} from './circuits.js'
import {design,schedule} from './civil.js'
import {launch,buildUnit} from './industry.js'

// Preserve the exact control that received pointerdown, advance the real
// simulation, then check the same control as if pointerup happened now.
function live(){
 const s=openColony(),o=s.o,r={x:3,z:22,speed:0},board=resetBoard()
 supplyState(o);depotState(o);motorState(o)
 const cam={mode:'overview',rover:r,getPosition:()=>[-7,8]}
 const ctx={s,cam,board,selected:'tanker'},messages=[]
 const {checkOrder,rememberOrders}=orderGuards(()=>ctx,msg=>messages.push(msg))
 function offer(...ids){
  const buttons=ids.map(id=>({dataset:{do:id}}))
  rememberOrders({querySelectorAll:()=>buttons})
  return buttons
 }
 return {o,s,r,cam,board,offer,check:checkOrder,ctx,messages}
}
{
 const {o,s,r,board,offer,check}=live()
 const pod=request(o,'feed','hold')
 const [pack]=offer('arrival.add.feed')
 o.t=24;supplyStep(o)
 assert(check(pack),'an advancing clock alone must not cancel a click')
 o.t=25;supplyStep(o)
 assert(!check(pack),'packing no longer fits, even though the window is open')
 const [requestMore]=offer('arrival.add.feed')
 o.t=38;supplyStep(o)
 assert(!check(requestMore),'the next order would be on a different flight')
 supplyCommand(s,r,board,'cancel',String(pod.uid))
 assert.match(board.msg,/Manifest closed/)
 assert.equal(o.supply.flight.items[0],pod)
 o.t=134;supplyStep(o)
 assert(assign(o,pod.uid,'rover'))
 board.page='transit'
 assert.match(supplyMarkup(s,r,board,true),/data-do="arrival.send.1"[^>]* disabled/)
 assert(!supplyCommand(s,r,board,'send','1',true))
 assert.match(board.msg,/Exit the rover/)
 assert.equal(o.supply.rack[0],pod)
 const [send]=offer('arrival.send.1')
 assert(assign(o,pod.uid,'hold'))
 assert(!check(send),'do not dispatch a changed carrier')
 assert(assign(o,pod.uid,'rover'))
 routePods(o,r)
 assert.equal(o.depot.road.pod,pod)
 assert(!check(send),'automatic pickup took custody')
 assert(!supplyCommand(s,r,board,'drive','1'))
 assert.equal(o.depot.road.pod,pod)
 checkSupply(o)
}
{
 const {o,s,r,offer,check,board}=live(),v=o.motors.units.tanker
 const start={x:v.x,z:v.z}
 assert(motorOrder(o,'tanker','dispatch'))
 const [pause]=offer('motors.pause')
 for(let i=0;i<480;i++){
  operate(s)
  if(i%30===0){
   const before=JSON.stringify(s)
   supplyMarkup(s,r,board)
   assert.equal(JSON.stringify(s),before)
  }
 }
 assert(Math.hypot(v.x-start.x,v.z-start.z)>2)
 assert(check(pause),'an in-progress haul can still be paused')
 assert(motorOrder(o,'tanker','hold'))
 assert(!check(pause),'a stale Pause must not resume a held vehicle')
}
{
 const {o,s,r,offer,check}=live()
 o.crates=1
 assert(loadContract(o,r,'feed'))
 const [cancel]=offer('cancelRoad')
 assert(abandon(o));assert(loadContract(o,r,'feed'))
 assert(!check(cancel),'same commodity, different haul')
 o.parts=19;o.printing=true;o.print=.999999
 const [stop,cut]=offer('print','cut.2.pipe')
 operate(s)
 assert.equal(o.parts,20)
 assert(!check(stop),'printer stopped automatically')
 assert(check(cut))
 assert(setLine(s,o.buildings[2],'pipe',[],true))
 assert(!check(cut),'a line changed since inspection')
}
{
 const {o,s,cam,r}=live(),x=-14,z=-29,h=()=>0
 const reason=()=>constructionHold(o,'battery',x,z,cam,h)
 assert.equal(reason(),'')
 Object.assign(o.motors.units.tanker,{x,z})
 assert.match(reason(),/vehicle/)
 o.motors.units.tanker.x+=12
 cam.getPosition=()=>[x,z]
 assert.match(reason(),/foundation/)
 cam.getPosition=()=>[-7,8]
 assert.equal(reason(),'')
 o.parts=0
 assert.match(reason(),/kits/)
 assert(!construct(s,'battery',x,z,0,r,h))
}
{
 const {o,ctx,offer,check}=live()
 assert(buildUnit(o,'refinery'));assert(buildUnit(o,'pad'))
 o.fuel=18;o.crates=1
 const plan=design(o,()=>0,{type:'pad'})
 assert(!plan.error)
 ctx.selected='kite'
 const [enter]=offer('motors.enter')
 assert(launch(o,'feed'))
 const stock=o.parts
 assert(!check(enter))
 assert(!schedule(o,plan),'a flight claimed the graded apron after the survey')
 assert.equal(o.parts,stock)
}
console.log('Live orders: launch windows, moving tanker, stale jobs, changed hose, occupied foundations and shared apron passed.')

