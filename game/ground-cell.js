// The central survey keeps its original 513 m address space. A wider apron
// uses disjoint addresses in the local site's sparse ledger. Neighbours
// across the boundary must be looked up by position, never by adding one.
export const vertex=(x,z)=>Math.max(Math.abs(x),Math.abs(z))<=256?
 513*(z+256)+x+256:1000000+4097*(z+2048)+x+2048
export const point=id=>id<1000000?
 {x:id%513-256,z:Math.floor(id/513)-256}:
 {x:(id-1000000)%4097-2048,z:Math.floor((id-1000000)/4097)-2048}
