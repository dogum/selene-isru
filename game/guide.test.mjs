import assert from 'node:assert/strict'
import {initial} from './sim.js'
import {openColony} from './sandbox.js'
import {guideMarkup,bindGuide} from './guide.js'

const campaign=initial()
const output=guideMarkup(campaign)
const count=[...output.matchAll(/role="tab"/g)].length

assert.ok(count>=10)
assert.match(output,/Fleet operations.*<\/button>/)
assert.match(output,/Dispatch convoy/)
assert.match(output,/Motor pool.*CLV-1/)
assert.match(output,/O₂ 0%/)
assert.match(output,/Battery 100%/)
assert.match(guideMarkup(initial(true)),/1,040 g/)
const free=guideMarkup(openColony())
assert.match(free,/2 crew/)
assert.match(free,/Resume colony/)
for(const html of [output,free]){
 assert.doesNotMatch(html,/undefined|NaN|<details/)
 for(const id of ['resume','restart','hard','runbench','live','auto','full','lean']){
  assert.equal(html.split('id="'+id+'"').length,2,id)
 }
 for(const action of ['inventory','saves','free','new']){
  assert.match(html,new RegExp('data-do="'+action+'"'))
 }
 assert.equal(html.split('role="tabpanel"').length,count+1)
 assert.equal(html.split('<option>').length,count+1)
 assert.equal(html.split('aria-selected="true"').length,2)
 assert.equal(html.split(' hidden>').length,count)
 for(let i=0;i<count;i++){
  assert.ok(html.includes('aria-labelledby="fg-tab-'+i+'"'))
  assert.ok(html.includes('aria-controls="fg-page-'+i+'"'))
 }
}

// Exercise both input paths without requiring WebGL or a second DOM dependency.
let focused=-1
const tabs=Array.from({length:count},(_,i)=>({
 setAttribute(key,value){this[key]=value},
 focus(){focused=i}
}))
const pages=tabs.map(()=>({scrollTop:40}))
const picker={}
bindGuide({
 querySelectorAll(q){return {'[role=tab]':tabs,'[role=tabpanel]':pages}[q]},
 querySelector(q){return q==='select'?picker:null}
})
function check(i){
 assert.equal(picker.selectedIndex,i)
 assert.deepEqual(pages.filter(p=>!p.hidden),[pages[i]])
 assert.equal(pages[i].scrollTop,0)
 assert.equal(tabs.filter(t=>t['aria-selected']==='true').length,1)
 assert.equal(tabs[i]['aria-selected'],'true')
 assert.equal(tabs.filter(t=>t.tabIndex===0).length,1)
 assert.equal(tabs[i].tabIndex,0)
}
for(let i=0;i<count;i++){
 tabs[i].onclick()
 check(i)
}
for(const [from,key,to] of [[count-1,'ArrowDown',0],[0,'ArrowUp',count-1],[count-1,'Home',0],[0,'End',count-1]]){
 let handled=false
 tabs[from].onkeydown({key,preventDefault(){handled=true}})
 assert.equal(handled,true)
 assert.equal(focused,to)
 check(to)
}
picker.selectedIndex=3
picker.onchange()
check(3)
console.log('Field guide · campaign and sandbox, controls, tabs, keyboard and touch picker passed')

const title=guideMarkup(campaign,true)
assert.match(title,/Where to begin/)
assert.doesNotMatch(title,/Current shift|0 crew/)
for(const id of ['resume','restart','hard','live','runbench'])assert(title.includes('id="'+id+'"'))
