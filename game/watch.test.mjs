import assert from 'node:assert/strict'
import {openColony} from './sandbox.js'
import {initial} from './sim.js'
import {operate} from './occupation.js'
import {approve,buildUnit} from './industry.js'
import {configure,installCell,nameColony} from './night.js'
import {dedicationMarkup,watchMarkup,watchLine} from './watch.js'
import {guideMarkup} from './guide.js'
import {snapshot,validate} from './saves.js'
import {commandDesk} from './command.js'

const s=openColony(),o=s.o
function check(...controls){
 const before=JSON.stringify(s)
 const html=watchMarkup(s)
 for(const action of controls)assert(html.includes('data-do="'+action+'"'),action)
 assert.doesNotMatch(html,/NaN|undefined|Infinity|<script/i)
 assert.equal(before,JSON.stringify(s))
 return html
}
assert.match(guideMarkup(initial()),/Night watch/)
assert.match(check('cell.skid','desk.settle','cell.install'),/data-do="cell.install" disabled/)
assert(buildUnit(o,'refinery'))
assert.match(check('cell.refine'),/1 frame · /)
assert(installCell(o)&&buildUnit(o,'annex')&&approve(s))
o.crack=true
check('cell.view','cell.priority.kite','cell.mode.backup')
assert(configure(o,'priority','kite'))
assert.match(check(),/Keep 9 kg/)
assert(configure(o,'priority','hab'))
for(let i=0;i<60*223;i++)operate(s)
assert.match(check(),/Recording shadow 1/)
assert.match(watchLine(o),/kWh this shadow/)
for(let i=0;i<60*48;i++)operate(s)
assert.match(check(),/Name colony/)
assert(nameColony(o,"Aldrin's Ridge"))
assert.match(check('tribute'),/Recent crossings/)
const saved=validate(snapshot(s,{rover:{x:0},mode:'orbit',getPosition:()=>[0,0]},-1))
assert.match(dedicationMarkup(saved.sim.o),/Aldrin&#39;s Ridge/)
assert.match(watchLine(o),/standard earned/)
saved.sim.o.cell.name='"><script>bad()</script>'
assert.doesNotMatch(dedicationMarkup(saved.sim.o)+watchMarkup(saved.sim),/<script>/)
let menu=''
const desk=commandDesk({show:(section,title,body)=>{menu=body},btn:(id,label,on,disabled)=>id+(disabled?' locked':' ready'),
 row:(...items)=>items.join(' '),tile:(...items)=>items.join(' '),metrics:()=>'',hint:t=>t,cam:{}})
o.pad=true;o.crates=1;o.fuel=9
assert(desk.action(s,'desk','port'))
assert.match(menu,/13\.5 kg/)
assert.match(menu,/flight\.feed locked/)
configure(o,'priority','kite')
desk.action(s,'desk','port')
assert.match(menu,/flight\.feed ready/)
console.log('Night watch UI · onboarding, crew, live telemetry, launch permissions, saved name, history and dedication passed')
