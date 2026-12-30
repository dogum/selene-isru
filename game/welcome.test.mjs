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

function check(a,b,slot,primary,other){
 const html=welcomeMarkup(a,b)
 assert.equal(welcomeSlot(a,b),slot)
 assert.deepEqual([...html.matchAll(/data-do="([^"]+)"/g)].map(m=>m[1]),[primary,other,'moon.connecting-ridge','moon.apollo-17','saves','guide'])
 assert.equal(html.match(/autofocus/g).length,1)
 assert.ok(html.includes('data-do="'+primary+'" class="primary" autofocus'))
 assert.ok(html.includes('id="welcomeTitle"'))
 assert.doesNotMatch(html,/NaN|undefined|Invalid Date|restart|newFree/)
 return html
}

const fresh=check(null,null,'auto','firstLight','free')
assert.match(fresh,/Campaign.*First Light/)
assert.match(fresh,/Sandbox.*Open colony/)
assert.doesNotMatch(fresh,/Resume/)
const first=check(story,null,'auto','continue','free')
assert.match(first,/Hab O₂ 50%/)
assert.match(first,/Battery 60%/)
assert.match(first,/Campaign.*Resume/)
const both=check(story,free,'free','continue','load.auto')
assert.match(both,/4 crew.*10 hauls.*1 flight</)
assert.match(both,/Sandbox.*Resume/)
assert.match(both,/Campaign.*Load shift/)
assert.match(check(null,free,'free','continue','firstLight'),/First Light/)
assert.match(check({...story,saved:160000},free,'auto','continue','free'),/Load colony/)
check({...story,saved:150000},free,'auto','continue','free')
assert.equal(JSON.stringify([story,free]),original)

// Older crew saves predate off-site flights. Titles and metrics must never
// interpolate free-form strings from browser storage.
const old=structuredClone(free)
delete old.sim.o.flights
old.saved='bad timestamp'
old.sim.o.trips=1
old.sim.o.crew='<script>'
const oldMarkup=check(null,old,'free','continue','firstLight')
assert.doesNotMatch(oldMarkup,/<script>/)
assert.match(oldMarkup,/1 haul<.*0 flights/)
console.log('Welcome · first launch, both save paths, equal timestamps and legacy shifts passed')

old.sim.o.cell={name:'Meridian'}
assert.match(welcomeMarkup(null,old),/Meridian/)
old.sim.o.cell.name='<script>alert(1)</script>'
assert.doesNotMatch(welcomeMarkup(null,old),/<script>/)
