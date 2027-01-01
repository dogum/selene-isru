// Intersect the exact two triangles used by the indexed ground mesh.
export function terrainHeight(h,A){
 const ids=Array.from({length:171},(_,i)=>Math.round(i*512/170))
 const edge=ids.map(i=>A[i])
 function cell(x){let a=0,b=170;while(a+1<b){const m=(a+b)>>1;if(x>=edge[m])a=m;else b=m}return a}
 return (x,z)=>{
  const i=cell(x),j=cell(z)
  const u=Math.max(0,Math.min(1,(x-edge[i])/(edge[i+1]-edge[i]))),v=Math.max(0,Math.min(1,(z-edge[j])/(edge[j+1]-edge[j])))
  let a=ids[i],b=ids[i+1],c=ids[j]*513,d=ids[j+1]*513
  return (u+v<=1?h[a+c]*(1-u-v)+h[b+c]*u+h[a+d]*v:h[b+d]*(u+v-1)+h[b+c]*(1-v)+h[a+d]*(1-u))/160
 }
}
