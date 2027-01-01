// Keep legacy rigs usable for unconverted shifts as well as placed modules.
// A mobile record takes the place of its old surveyed rig, never both.
export function moved(o,kind){
 const b=o?.layout?.items?.find(b=>b.kind===kind)
 return b?.mobile?b:null
}

// Surveyed installations keep their two trestles. A placed warehouse
// instead receives ingots at a vertical roof lift on its centre line.
export function transferPath(o){
 const end=moved(o,'warehouse')
 return end?[[-55,-1],[end.x,end.z]]:[[-55,-1],[-55,47],[-19.14,47]]
}
