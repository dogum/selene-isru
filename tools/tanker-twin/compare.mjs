// Execute v0.43's actual self-contained TypeScript tanker functions with the pinned constants.
// The sibling power-network imports are unused by these three functions.
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {resolve} from 'node:path';
const read = path => readFileSync(resolve(process.argv[2],path),'utf8');
const src=read('packages/engine/src/modules/ridgePlant.ts');
const constants=JSON.parse(read('constants/constants.json'));
const params=Object.fromEntries(Object.entries(constants).map(([k,v])=>[k,v.value]));
const body=['tankerDesign','tankerFleet','tankerPowerW'].map(name=>{
  const start=src.indexOf('export function '+name+'(');
  if(start<0) throw Error(name);
  return src.slice(start,src.indexOf('\n}',start)+2);
}).join('\n');
globalThis.PHYSICAL_CONSTANTS=constants;
const model=await import('data:text/javascript,'+encodeURIComponent(stripTypeScriptTypes(body)));
const cases=JSON.parse(readFileSync(0,'utf8'));
console.log(JSON.stringify(cases.map(([rate,p])=>{
  const f=model.tankerFleet({...params,...p},rate);
  return {...f, haulPowerW:model.tankerPowerW(f)};
})));
