// The lamps share their installation's contactor. Read the previous
// dispatch without adding phantom loads or inspecting a global battery.
import {busOf} from './flow.js'
import {priorityOf} from './island-power.js'
export function lampPower(o,b){
 if(!b||b.off||b.gridOff)return 0
 const bus=o?.flow&&busOf(o,b.id)
 if(!bus)return b.rate??1
 if(bus.isolated)return 0
 const vital=priorityOf(b)==='vital'
 const headroom=(bus.gen||0)-(bus.kw||0)
 const shed=!vital&&(bus.protect||priorityOf(b)==='spare')&&headroom<.08
 const load=b.gridAsk||0
 if(shed&&(!load||b.gridDraw<.001))return 0
 if(load>.001)return Math.max(0,Math.min(1,(b.gridDraw||0)/load))
 if(bus.gen==null)return b.circuit?1:0
 return bus.gen>0||bus.stored>.001||bus.fuel>0?1:0
}
