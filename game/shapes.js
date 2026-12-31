// Horizontal broad phase retains the historic [x,z,r,label] contract.
// Yawed bodies add exact half extents and a vertical interval above ground.
// A sloped deck stores its rise per metre in its local +X direction.
const {abs,min,max,hypot,cos,sin}=Math
export function box(x,z,w,d,yaw,low,high,label,grade=0,actor=null){
 return [x,z,hypot(w,d)*.5,label,{w:w/2,d:d/2,c:cos(yaw),s:sin(yaw),low,high,grade,actor}]
}
export function hits(b,x,z,r=.27,feet=.4,head=1.85){
 const dx=x-b[0],R=r+b[2]
 if(abs(dx)>=R)return false
 const dz=z-b[1]
 if(dx*dx+dz*dz>=R*R)return false
 const p=b[4]
 if(!p)return true
 const u=dx*p.c-dz*p.s
 const rise=p.grade*max(-p.w,min(p.w,u))
 if(feet>=p.high+rise||head<=p.low+rise)return false
 const i=max(0,abs(u)-p.w),j=max(0,abs(dx*p.s+dz*p.c)-p.d)
 return i*i+j*j<r*r
}
export function top(b,x,z){
 const p=b[4]
 return p?p.high+p.grade*max(-p.w,min(p.w,(x-b[0])*p.c-(z-b[1])*p.s)):5
}
// Sweep a chassis circle through a yawed footprint. Ray/slab clipping also
// works for a stationary pivot. Permit an escape from a saved overlap.
export function crosses(b,a,x,z,r,height=3.32){
 const p=b[4]
 if(p.high<=.4||p.low>=height)return false
 const X=a.x-b[0],Z=a.z-b[1],dx=x-a.x,dz=z-a.z
 const u=X*p.c-Z*p.s,v=X*p.s+Z*p.c,du=dx*p.c-dz*p.s,dv=dx*p.s+dz*p.c
 const W=p.w+r,D=p.d+r
 if(abs(u)<W&&abs(v)<D){
  if(abs(u)-W>abs(v)-D?u*du>=0:v*dv>=0)return false
  return true
 }
 if(!du&&abs(u)>=W||!dv&&abs(v)>=D)return false
 const A=du?(-W-u)/du:-Infinity,B=du?(W-u)/du:Infinity
 const C=dv?(-D-v)/dv:-Infinity,E=dv?(D-v)/dv:Infinity
 return max(0,min(A,B),min(C,E))<min(1,max(A,B),max(C,E))
}
// The signed distance to a box face also orders points inside the box.
// A visitor caught by a turning end may always retreat along that face.
export function clearance(b,x,z){
 const p=b[4],dx=x-b[0],dz=z-b[1]
 if(!p)return hypot(dx,dz)-b[2]
 const u=abs(dx*p.c-dz*p.s)-p.w,v=abs(dx*p.s+dz*p.c)-p.d
 return max(u,v)<0?max(u,v):hypot(max(0,u),max(0,v))
}
