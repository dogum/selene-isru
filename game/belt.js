import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/addons/geometries/RoundedBoxGeometry.js';

// X points downstream, Y is altitude. Batch by finish, leaving only moving
// cleats and state signals independent of the static bridge geometry.
function spanKit(name){
  const root=new T.Group(), groups=new Map();
  root.name=name;
  const mat=(color,metalness=.34,roughness=.47)=>new T.MeshStandardMaterial({color,metalness,roughness});
  const rubber=mat(0x1f2329,.07,.85), iron=mat(0x404954), steel=mat(0xaab0ba,.6,.33),
        ivory=mat(0xe1dfd4,.22), amber=mat(0xfa991d,.23,.43), blue=mat(0x1e6992,.22);
  function put(m,g,x,y,z){
    if(!groups.has(m))groups.set(m,[]);
    groups.get(m).push((g.index?g.toNonIndexed():g).translate(x,y,z));
  }
  function box(m,x,y,z,w,h,d,a=0,r=0){
    const g=r?new RoundedBoxGeometry(w,h,d,1,r):new T.BoxGeometry(w,h,d);
    if(a)g.rotateZ(a);
    put(m,g,x,y,z);
  }
  function cyl(m,x,y,z,r,h,axis='x',n=24){
    const g=new T.CylinderGeometry(r,r,h,n);
    if(axis==='x')g.rotateZ(Math.PI/2);
    if(axis==='z')g.rotateX(Math.PI/2);
    put(m,g,x,y,z);
  }
  function frame(x,width,H){
    box(iron,x,H-.058,0,.154,.116,width*2+.145);
    for(let s of [-1,1]){
      let z=s*width;
      box(rubber,x,.031,z,.358,.059,.286);
      box(steel,x,.082,z,.336,.055,.262,0,.016);
      for(let n of [-1,1])cyl(iron,x+.122*n,.118,z,.027,.028,'y',6);
      box(iron,x,(H+.108)/2,z,.094,H-.104,.095);
      box(amber,x,H-.132,z,.142,.168,.134,0,.014);
      cyl(steel,x,H-.134,z+.067*s,.039,.037,'z',6);
      const cross=new T.BoxGeometry(.063,Math.hypot(H-.231,width-.04),.067);
      put(steel,cross.rotateX(-s*Math.atan2(width-.04,H-.231)),x,(H+.019)/2,z*.49);
    }
  }
  function finish(){
    for(const [m,parts] of groups){
      const mesh=new T.Mesh(mergeGeometries(parts),m);
      mesh.castShadow=mesh.receiveShadow=true;
      root.add(mesh);parts.forEach(p=>p.dispose());
    }
    groups.clear();
  }
  let prev=0,distance=0;
  function travel(t,rate){
    distance+=Math.max(0,t-prev)*rate;prev=t;return distance;
  }
  return {root,rubber,iron,steel,ivory,amber,blue,mat,put,box,cyl,frame,finish,travel};
}

export function makeBelt(length){
  const {root,rubber,iron,steel,ivory,amber,mat,box,cyl,frame,finish,travel}=spanKit('Ice • articulated transfer conveyor');
  const L=length,r=.129,E=r+.036,S=L-2*E,H=1.1-r;
  const light=mat(0x98b0ab,.1,.28);
  light.emissive.set(0x3dffca);
  box(rubber,L/2,1.074,0,S,.052,.924);
  box(rubber,L/2,.86,0,S,.036,.924);
  const n=Math.max(1,Math.round(L/1.55)),d=L/n;
  for(let i=0;i<=n;i++)frame(.204+i*(L-.408)/n,.49,.813);
  for(let i=0;i<n*3;i++)cyl(steel,(i+.5)*d/3,1.001,0,.047,1.037,'z',12);
  for(const x of [E,L-E]){
    cyl(rubber,x,H,0,r,.926,'z');
    cyl(steel,x,H,0,.087,1.18,'z');
    for(const s of [-1,1]){
      cyl(amber,x,H,.592*s,.124,.059,'z');
      cyl(iron,x,H,.622*s,.082,.028,'z');
      cyl(steel,x,H,.648*s,.044,.049,'z',6);
    }
  }
  for(let s of [-1,1]){
    box(iron,L/2,.786,s*.498,L,.098,.113);
    box(steel,L/2,1.135,s*.489,L,.048,.071);
    for(let i=0;i<n;i++){
      const x=d*(i+.5);
      box(ivory,x,1.002,.518*s,d-.016,.235,.096,0,.019);
      box(iron,x,.965,.574*s,d*.69,.057,.017);
      for(let a of [-1,1]){
        box(amber,x+a*d*.413,1.005,.572*s,d*.119,.213,.016);
        for(let b of [-1,1])box(rubber,x+a*d*.413+b*.039,1.005,s*.582,.036,.191,.008,-.372);
        for(let b of [-1,1])cyl(steel,x+a*d*.294,1.007+b*.078,s*.58,.022,.044,'z',6);
      }
      box(rubber,x,1.051,s*.578,.286,.087,.026,0,.009);
      box(light,x,1.051,s*.594,.228,.045,.011);
      const a=.68* (i%2?1:-1);
      box(steel,x,.858,s*.498,.253,.059,.068,a);
    }
  }
  finish();
  // Uniform arc-length parameterization includes both drums and the return run.
  const P=2*S+2*Math.PI*r,N=Math.round(P/.316);
  const paddles=new T.InstancedMesh(new T.BoxGeometry(.046,.035,.856),iron,N);
  paddles.frustumCulled=false;paddles.castShadow=paddles.receiveShadow=true;root.add(paddles);
  const pivot=new T.Object3D();
  function update(t,rate=0){
    let v=travel(t,rate);
    light.emissiveIntensity=rate>.01?1.76:0;
    for(let j=0;j<N;j++){
      let p=(v+P*j/N)%P,theta,x;
      if(p<S){theta=0;x=E+p;}
      else if(p<S+Math.PI*r){theta=-(p-S)/r;x=L-E;}
      else if(p<2*S+Math.PI*r){theta=-Math.PI;x=L-E-(p-S-Math.PI*r);}
      else{theta=-Math.PI-(p-2*S-Math.PI*r)/r;x=E;}
      pivot.position.set(x-(r+.015)*Math.sin(theta),H+(r+.015)*Math.cos(theta),0);
      pivot.rotation.z=theta;pivot.updateMatrix();
      paddles.setMatrixAt(j,pivot.matrix);
    }
    paddles.instanceMatrix.needsUpdate=true;
  }
  update(0);
  return {root,update};
}

export function makePipe(length){
  const {root,rubber,iron,steel,ivory,amber,blue,put,box,cyl,frame,finish,travel}=spanKit('Oxygen • vacuum-jacketed trunk');
  const L=length,n=Math.max(1,Math.round(L/1.71)),d=L/n;
  const count=n*4;
  cyl(iron,L/2,.65,0,.149,L);
  for(let i=0;i<=n;i++){
    const x=i===0?.081:i===n?L-.081:i*d;
    frame(Math.min(L-.185,Math.max(.185,x)),.259,.465);
    cyl(rubber,x,.65,0,.192,.158);
    for(let a of [-1,1]){
      cyl(steel,x+a*.046,.65,0,.224,.046);
      for(let k=0;k<10;k++){
        const t=k*Math.PI/5;
        cyl(iron,x+a*.072,.65+.202*Math.sin(t),.202*Math.cos(t),.018,.017,'x',6);
      }
    }
    for(let s of [-1,1])box(iron,x,.503,.167*s,.109,.113,.078,0,.013);
  }
  for(let i=0;i<n;i++){
    const x=d*(i+.5),len=d-.409;
    // Variable ring radii give the insulating cover a gathered edge under the bands.
    const profile=[];
    for(let k=0;k<=24;k++){
      const u=k/24;
      const radius=.181+.004*Math.sin(11*k+i)-.011*Math.pow(Math.abs(2*u-1),8);
      profile.push(new T.Vector2(radius,len*(u-.5)));
    }
    put(ivory,new T.LatheGeometry(profile,24).rotateZ(Math.PI/2),x,.65,0);
    for(const s of [-1,1]){
      cyl(blue,x+s*len*.455,.65,0,.19,.101);
      cyl(amber,x+s*len*.313,.65,0,.193,.079);
      cyl(steel,x+s*len*.313,.65,0,.195,.026);
      for(let k=0;k<4;k++)cyl(steel,x+s*(len*.5+k*.036),.65,0,.174,.017);
      cyl(steel,x+s*.005,.496,s*.148,.026,len);
      box(iron,x,.621,s*.192,len*.774,.099,.044,0,.012);
      for(let j=0;j<4;j++)box(rubber,x+(j-1.5)*len*.175,.621,s*.218,len*.151,.077,.022);
    }
  }
  finish();
  const glow=new T.MeshBasicMaterial({color:0xffffff,toneMapped:false});
  const markers=new T.InstancedMesh(new T.BoxGeometry((d-.409)*.133,.057,.018),glow,count*2);
  const matrix=new T.Matrix4(),color=new T.Color();
  for(let i=0;i<count;i++){
    let x=(Math.floor(i/4)+.5)*d+(i%4-1.5)*(d-.409)*.175;
    markers.setMatrixAt(2*i,matrix.makeTranslation(x,.621,.229));
    markers.setMatrixAt(2*i+1,matrix.makeTranslation(x,.621,-.229));
  }
  root.add(markers);
  function update(t,rate=0){
    const v=travel(t,rate);
    for(let i=0;i<count;i++){
      const theta=2*Math.PI*(v*.79-i/8);
      const pulse=Math.pow(.5+.5*Math.cos(theta),3);
      if(rate>.01)color.setRGB(.046+.46*pulse,.31+1.1*pulse,.57+1.7*pulse);
      else color.setHex(0x293542);
      markers.setColorAt(2*i,color);markers.setColorAt(2*i+1,color);
    }
    markers.instanceColor.needsUpdate=true;
  }
  update(0);
  return {root,update};
}
