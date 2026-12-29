import assert from 'node:assert/strict'
import {edgeKeys} from './edge-keys.js'

// The game changes the objective row in place. Exercise the actual event and
// HUD boundary with real keys, including a row swap between display frames.
const coarse={matches:false},cam={mode:'suit'},modal={open:false}
const colony={placing:false,film:()=>false}
function button(command='',primary=false){
 return {dataset:{do:command},children:[],clicks:0,
  click(){this.clicks++},
  classList:{contains:k=>primary&&k==='primary'},
  setAttribute(name,value){this[name]=value},
  removeAttribute(name){delete this[name]},
  getClientRects(){return this.hidden?[]:[{}]}}
}
const nodes={},get=id=>nodes[id]??=button()
let focus
globalThis.document={getElementById:get,addEventListener:(name,fn)=>{if(name==='focusin')focus=fn}}
globalThis.matchMedia=()=>coarse
globalThis.getComputedStyle=b=>({visibility:b.visibility||'visible'})
const nav=get('ops'),row=get('actions')
nav.children=['build','map','grid','log'].map(x=>button(x))
const primary=button('story',true),locate=button('locate')
row.children=[primary,locate]
const {update,key}=edgeKeys({cam,colony,modal})
const press=(k,opts={})=>{
 let prevented=false
 const used=key({key:k,preventDefault(){prevented=true},...opts})
 assert.equal(prevented,used)
 return used
}
update()
const labels=row=>row.children.map(b=>b.dataset.edgeKey)
assert.deepEqual(labels(nav),['B','M','G','L'])
assert.deepEqual(labels(row),['Enter','5'])
assert.equal(primary['aria-keyshortcuts'],'Enter')
for(const k of ['b','e','Tab','v','r','Escape','c','p',' '])assert(!press(k))
for(const [k,id] of [['7','speed'],['8','sound'],['/','guide'],['[','photo'],['f','incident']]){
 assert(press(k));assert.equal(get(id).clicks,1)
}
assert(press('Enter'));assert(press('5'))
assert.equal(primary.clicks,1);assert.equal(locate.clicks,1)
const next=button('launch',true)
row.children=[next,button('base')]
assert(press('Enter'))
assert.equal(next.clicks,1);assert.equal(primary.clicks,1)
next.disabled=true
assert(!press('Enter'))
next.disabled=false
next.hidden=true
assert(!press('Enter'))
next.hidden=false
next.visibility='hidden'
assert(!press('Enter'))
next.visibility='visible'
for(const option of ['repeat','metaKey','ctrlKey','altKey','isComposing','defaultPrevented']){
 assert(!press('Enter',{[option]:true}))
}
assert(!press('Enter',{target:{closest:selector=>selector.includes('input')}}))
const target={closest:selector=>selector.includes('button'),matches:()=>false}
focus({target})
assert(!press('Enter',{target})) // keyboard focus remains native
target.matches=()=>true
focus({target})
assert(press('Enter',{target})) // a click doesn't steal the next shortcut
assert.equal(next.clicks,2)
const restored={closest:q=>q.includes('#ops')||q.includes('button'),matches:()=>false}
focus({target:restored})
assert(press('Enter',{target:restored}))
assert.equal(next.clicks,3)
modal.open=true;update()
assert(!press('Enter'))
assert(!get('speed').dataset.edgeKey)
assert.equal(get('pause').dataset.edgeKey,'P')
assert.deepEqual(labels(nav),['B','M','G','L'])
modal.open=false;update()
assert.equal(get('speed').dataset.edgeKey,'7')
for(const mode of ['drive','overview','orbit','fly']){
 cam.mode=mode;update()
 assert(!press('Enter'));assert(!press('7'))
 assert(!('edgeKey' in next.dataset))
 assert(!('aria-keyshortcuts' in get('pause')))
}
colony.placing=true;cam.mode='orbit'
row.children=['install','rotate','manualwire','suggest','cancel'].map((x,i)=>button(x,!i))
update()
assert.deepEqual(labels(row),['Enter','R','5','6','Esc'])
assert(press('5'));assert(press('6'));assert(!press('r'));assert(!press('Escape'))
assert.equal(row.children[2].clicks,1);assert.equal(row.children[3].clicks,1)
row.children=['install','unpin','direct','cancel'].map((x,i)=>button(x,!i))
update()
assert.deepEqual(labels(row),['Enter','Z','5','Esc'])
coarse.matches=true;update()
assert(!press('Enter'));assert(!get('speed').dataset.edgeKey)
console.log('Boots HUD keys · live objective, placement, native focus and camera isolation passed')
