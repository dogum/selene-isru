import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createDock,dockRoute,dockTabs,redrawGate} from './dock.js'
import {openColony} from './sandbox.js'
import {commandDesk} from './command.js'
import {capacity,extension} from './robots.js'
import {inspect} from './layout.js'
import {port} from './industry.js'

const nav=readFileSync('dist/index.html','utf8').split('<nav id="ops"')[1].split('</nav>')[0]
const groups=[...nav.matchAll(/data-do="(.*?)"/g)].map(x=>x[1])
assert.deepEqual(groups,['build','map','grid','log'])
const pages=groups.flatMap(id=>dockTabs(id,true).map(t=>t.id))
assert.equal(new Set(pages).size,pages.length)
for(const name of ['build','lines','grid','map','motors','motor','civil','economy','desk','quarry','log','night','inventory','arrival'])assert(pages.includes(name))
assert.deepEqual(dockTabs('grid',false).map(t=>t.id),['grid','lines'])
assert.equal(dockRoute('Night watch').group,'grid')
assert.equal(dockRoute('Field workshop').group,'build')
assert.equal(dockRoute('Shift records').group,'log')
assert.equal(dockRoute('South pole').tab,'map')
assert.equal(dockRoute('Service bay','motors.service').group,'map')
assert.deepEqual(dockRoute('Worker','desk.worker'),{id:'desk',arg:'worker',tab:'desk',key:'desk.worker',group:'grid'})

const gate=redrawGate()
assert(gate.due(0,.5));assert(!gate.due(.1,.5))
gate.down(7);gate.down(4);gate.up(7)
assert(!gate.due(1,.5))
gate.up(4);assert(gate.due(1,.5));assert(!gate.due(1.05,.5))

// Exercise nonmodal lifecycle and live presentation against a real worker.
// The DOM stub observes patch inputs only. Layout and focus require a browser.
const events={},nodes={}
const on=(k,fn)=>events[k]=fn
const element=()=>({childNodes:[],querySelectorAll:()=>[],focus(){},toggleAttribute(){}})
const modal={
 classList:{contains:k=>modal.className===k},matches:()=>false,
 addEventListener:on,setAttribute(){},removeAttribute(){},getAttribute(){},
 show(){this.open=true},close(){this.open=false;events.close()}
}
const panel={querySelector:q=>nodes[q]??=element(),contains:()=>true}
globalThis.window={addEventListener:on}
globalThis.document={
 getElementById:()=>({children:[]}),body:{classList:{contains:()=>false}},
 createElement:()=>({content:element()})
}
let seen=0,blocked=false,warning=''
const dock=createDock(modal,panel,()=>modal.close(),{
 rememberOrders(el){assert.equal(el,panel);seen++},
 checkOrder:()=>false
})
const s=openColony(),join=(...args)=>args.join(' ')
const cam={mode:'overview',rover:{x:80,z:15},getPosition:()=>[port.x,port.z]}
const desk=commandDesk({
 show:(section,title,body,page)=>dock.show(section,title,body,s,page),
 btn:join,tile:join,metrics:join,hint:join,row:join,cam,
 api:{notify:text=>warning=text},write:()=>assert.fail('refresh placed an order')
})
assert(desk.action(s,'detail','0','care'))
assert(modal.open)
assert.equal(seen,1)
assert.match(nodes['.dk-body']._render,/Automatic service/)
modal.scrollTop=187
s.o.bots[0].wh=capacity*.25
const tick=(t,paused=false)=>dock.tick(t,s,paused,{desk:key=>desk.redraw(key)})
events.pointerdown({pointerId:9})
tick(1)
assert.equal(seen,1)
events.pointerup({pointerId:9})
tick(2)
assert.equal(seen,2)
assert.match(nodes['.eyebrow']._render,/25% battery/)
assert.match(nodes['.dk-body']._render,/Automatic service/)
assert.equal(modal.scrollTop,187)
tick(2.01,true)
assert.equal(nodes['.dk-time'].textContent,'Paused')
events.click({target:{closest:()=>({})},preventDefault(){},stopImmediatePropagation(){blocked=true}})
assert(blocked)
events.keydown({key:'Escape',target:{},preventDefault(){},stopImmediatePropagation(){}})
assert(!modal.open)
tick(4)
assert.equal(seen,2)

// A parked astronaut still occupies a footprint in Overview.
assert.match(inspect(s,{kind:'pad',...port},cam).error,/Clear the crew/)
assert(!s.o.pad)
cam.getPosition=()=>extension
desk.action(s,'extendRack')
assert.match(nodes['.dk-body']._render,/Step clear/)
console.log('Four docks, live worker redraw, pending pointers, pause state, stale order veto and occupied foundations passed')
