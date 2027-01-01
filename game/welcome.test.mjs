import assert from 'node:assert/strict'
import {initial} from './sim.js'
import {openColony} from './sandbox.js'
import {welcomeMarkup,welcomeSlot} from './welcome.js'

const sim=initial()
Object.assign(sim,{started:true,oxygen:.48,battery:1.2})
const story={saved:120000,sim}
const free={saved:150000,sim:openColony()}
Object.assign(free.sim.o,{crew:4,trips:10,flights:1})
const original=JSON.stringify([story,free])

function check(a,b,slot){
 const html=welcomeMarkup(a,b)
 assert.equal(welcomeSlot(a,b),slot)
 assert.deepEqual([...html.matchAll(/data-do="([^"]+)"/g)].map(m=>m[1]),[a?'load.auto':'firstLight','visit','moon.connecting-ridge','moon.apollo-17',...(b?['load.free']:[]),'saves','guide'])
 assert.equal(html.match(/autofocus/g).length,1)
 assert.ok(html.includes('data-do="'+(a?'load.auto':'firstLight')+'" class="primary" autofocus'))
 assert.ok(html.includes('id="welcomeTitle"'))
 assert.doesNotMatch(html,/NaN|undefined|Invalid Date|restart|newFree/)
 return html
}

const fresh=check(null,null,'auto')
assert.match(fresh,/Campaign.*Start my colony/)
assert.match(fresh,/Visit the finished colony/)
assert.doesNotMatch(fresh,/Resume/)
const first=check(story,null,'auto')
assert.match(first,/Hab O₂ 50%/)
assert.match(first,/Battery 60%/)
assert.match(first,/Campaign.*Resume/)
const both=check(story,free,'free')
assert.match(both,/Open colony/)
assert.match(both,/Visit the finished colony/)
assert.match(both,/Campaign.*Resume/)
assert.match(check(null,free,'free'),/Start my colony/)
assert.match(check({...story,saved:160000},free,'auto'),/Open colony/)
check({...story,saved:150000},free,'auto')
assert.equal(JSON.stringify([story,free]),original)

// Older crew saves predate off-site flights. Titles and metrics must never
// interpolate free-form strings from browser storage.
const old=structuredClone(free)
delete old.sim.o.flights
old.saved='bad timestamp'
old.sim.o.trips=1
old.sim.o.crew='<script>'
const oldMarkup=check(null,old,'free')
assert.doesNotMatch(oldMarkup,/<script>/)
assert.match(oldMarkup,/Open colony/)
console.log('Welcome · first launch, both save paths, equal timestamps and legacy shifts passed')

old.sim.o.cell={name:'Meridian'}
assert.match(welcomeMarkup(old,null),/Meridian/)
old.sim.o.cell.name='<script>alert(1)</script>'
assert.doesNotMatch(welcomeMarkup(old,null),/<script>/)
assert.match(welcomeMarkup(null,null,{visit:true}),/Resume visit/)
