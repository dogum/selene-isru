import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

// Twin folding photovoltaic wings. Axes in metres, +Y up, +Z toward the sun.
let cellMaterial;
function solarCells(){
  if(cellMaterial)return cellMaterial;
  const c=document.createElement('canvas'),w=c.width=1536,h=c.height=1920,g=c.getContext('2d');
  let seed=874957;
  const rand=()=>((seed=(1664525*seed+1013904223)>>>0)/4294967296);
  g.fillStyle='#141b29';g.fillRect(0,0,w,h);
  for(let i=0;i<16;i++)for(let j=0;j<20;j++){
    g.save();g.translate(i*96,j*96);
    const e=7;
    g.beginPath();g.moveTo(e,1);g.lineTo(96-e,1);g.lineTo(95,e);g.lineTo(95,96-e);g.lineTo(96-e,95);g.lineTo(e,95);g.lineTo(1,96-e);g.lineTo(1,e);g.closePath();g.clip();
    const shift=rand()*12;
    const color=g.createLinearGradient(0,0,96,66);
    color.addColorStop(0,'rgb(20,36,'+(67+shift)+')');color.addColorStop(.45,'rgb('+(24+shift)+',49,'+(92+shift)+')');
    color.addColorStop(1,'rgb(16,32,'+(62+shift)+')');
    g.fillStyle=color;g.fillRect(0,0,96,96);
    g.fillStyle='rgba(188,205,230,.26)';
    for(let k=0;k<96;k+=3)g.fillRect(0,k,96,.62);
    g.fillStyle='rgba(211,218,236,.72)';
    for(let k of [16,48,80])g.fillRect(k,0,1.3,96);
    g.strokeStyle='#8595af';g.lineWidth=1.8;g.stroke();
    g.restore()
  }
  for(let x=0;x<w+1;x+=384){
    g.fillStyle='#cfd1cd'; g.fillRect(x-2,0,4,h);
    g.fillStyle='#7b663e'; g.fillRect(x,0,1.5,h)
  }
  for(let y=0;y<h+1;y+=480){
    g.fillStyle='#a4a7a9';g.fillRect(0,y-2,w,4);
    g.fillStyle='#cfaf63';g.fillRect(0,y-1,w,2)
  }
  const map=new T.CanvasTexture(c);map.anisotropy=8;map.colorSpace=T.SRGBColorSpace;
  cellMaterial=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0x6279a8,emissiveIntensity:.45,roughness:.25,metalness:.28});
  return cellMaterial
}
export function makeArray(){
  const root=new T.Group(),frame=new T.Group(),head=new T.Group(),pistons=[],tips=[];
  root.name='Photovoltaic mast';root.add(head);head.add(frame);
  const P=Math.PI,X=[P/2,0,0],Z=[0,0,P/2],tau=P*2;
  const dark=0x232631,alloy=0xa7b2bc,white=0xe6e5da,gold=0xe4a237,steel=0x5a646c,black=0x101216,orange=0xd86314;
  const material=new T.MeshStandardMaterial({vertexColors:true,metalness:.39,roughness:.42});
  let parts=[];
  function add(geom,color,x,y,z,q){
    if(q)geom.applyQuaternion(q.isQuaternion?q:new T.Quaternion().setFromEuler(new T.Euler(...q)));
    geom.translate(x,y,z);geom.clearGroups();
    const rgb=new T.Color(color),arr=new Float32Array(geom.attributes.position.count*3);
    for(let j=0;j<arr.length;j+=3)rgb.toArray(arr,j);
    geom.setAttribute('color',new T.BufferAttribute(arr,3));
    parts.push(geom)
  }
  function flush(parent){
    const m=new T.Mesh(mergeGeometries(parts,false),material);m.castShadow=m.receiveShadow=true;
    parent.add(m);parts.forEach(p=>p.dispose());parts=[]
  }
  const box=(m,x,y,z,a,b,c,q)=>add(new T.BoxGeometry(a,b,c),m,x,y,z,q);
  const cyl=(m,x,y,z,r,h,q,n=20,R=r)=>add(new T.CylinderGeometry(R,r,h,n),m,x,y,z,q);
  const v=a=>new T.Vector3(...a);
  function rod(m,r,p,q,square=false){
    const d=v(q).sub(v(p)),rot=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),d.clone().normalize());
    const mid=v(p).lerp(v(q),.5);
    if(square)box(m,...mid,r,d.length(),r,rot);
    else cyl(m,...mid,r,d.length(),rot,9)
  }
  function loom(m,r,...pts){
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(v)),28,r,7,false),m,0,0,0)
  }
  // Azimuth bearing on four independently levelled outriggers.
  for(let i=0;i<4;i++){
    const x=i%2?1.09:-1.09,z=i>1?1.09:-1.09;
    cyl(steel,x,.02,z,.317,.115,null,16,.239);
    cyl(gold,x,.151,z,.125,.165);cyl(white,x,.299,z,.164,.208);
    cyl(steel,x,.412,z,.128,.03);cyl(dark,x,.479,z,.062,.105,null,6);
    rod(steel,.155,[x,.31,z],[.28*x,.36,.28*z],true);
    rod(white,.078,[x*.928,.28,z*.928],[.32*x,.64,.32*z],true);
    rod(dark,.04,[x,.338,z],[x*.57,.474,z*.57]);
    loom(black,.021,[x,.393,z],[x*.74,.208,z*.72],[x*.42,.224,z*.432],[x*.24,.427,z*.22])
  }
  cyl(dark,0,.285,0,.59,.39,null,32);cyl(white,0,.529,0,.642,.167,null,32,.532);
  cyl(gold,0,.623,0,.49,.059,null,32);cyl(steel,0,.719,0,.51,.096,null,32);
  for(let i=0;i<18;i++)cyl(dark,.45*Math.sin(i*tau/18),.779,.45*Math.cos(i*tau/18),.024,.037,null,6);
  box(white,0,.35,.722,.77,.554,.369);
  box(steel,0,.356,.923,.665,.455,.045);
  for(let i=0;i<7;i++)box(dark,-.058,.195+i*.052,.956,.439,.025,.033);
  for(let i=0;i<3;i++)cyl(i===2?orange:gold,.232,.233+.114*i,.961,.038,.048,X,10);
  flush(root);
  for(let i=0;i<5;i++){
    const p=new T.Group(),r=.39-i*.047;pistons.push(p);root.add(p);
    cyl(i%2?alloy:white,0,0,0,r,.856,null,24);
    cyl(steel,0,.376,0,r+.029,.101,null,24);
    cyl(i%2?gold:alloy,0,.422,0,r+.031,.028,null,24);
    for(let k of [-1,1]){
      box(steel,r*k,-.03,0,.043,.736,.097);
      box(dark,0,-.03,r*k,.086,.741,.028)
    }
    flush(p)
  }
  // A pair of coaxial gearheads carry the elevation axis.
  cyl(dark,0,0,0,.242,.914,Z,26);
  cyl(white,0,-.22,0,.197,.298);
  for(let s of [-1,1]){
    cyl(white,s*.29,0,0,.311,.242,Z,28);cyl(gold,s*.411,0,0,.295,.043,Z,32);
    cyl(steel,s*.474,0,0,.226,.089,Z);
    for(let j=0;j<12;j++)cyl(alloy,s*.438,.26*Math.sin(tau*j/12),.26*Math.cos(tau*j/12),.015,.022,Z,6);
    box(steel,s*.29,-.282,0,.144,.309,.247);
    loom(dark,.024,[s*.251,.03,.291],[s*.234,-.344,.366],[s*.18,-.552,.22],[s*.074,-.485,.05])
  }
  flush(head);
  const a=.564,b=3.024,l=b-a,H=3.026,hinge=.113;
  const cells=solarCells(),face=new T.PlaneGeometry(l-.111,H-.117);
  function leaf(parent,s,inner){
    const x=(inner?a:0)*s+s*l/2,z=inner?0:-hinge;
    const p=new T.Mesh(face,cells);p.receiveShadow=true;p.position.set(x,0,z+.037);parent.add(p);
    box(alloy,x,0,z,l-.031,H,.067);
    box(white,x,0,z-.039,l-.079,H-.081,.02);
    for(let t of [-1,1]){
      box(white,x+t*(l/2-.037),0,z,.051,H,.11);
      box(white,x,t*(H/2-.027),z,l-.035,.052,.111);
      box(dark,x,t*1.27,z-.064,l-.107,.05,.038);
      rod(alloy,.046,[x+1.116*t,1.426,z-.072],[x,-.01,z-.072],true);
      rod(alloy,.046,[x+1.116*t,-1.426,z-.072],[x,-.01,z-.072],true);
      for(let i=0;i<6;i++)cyl(steel,x+(i-2.5)*.441,t*(H/2-.025),z+.061,.013,.012,X,6)
    }
    box(steel,x,0,z-.091,l-.032,.163,.104);
    box(white,x,0,z-.152,.313,.235,.035);
    for(let k of [-1,1])loom(k>0?orange:dark,.017,[x,0,z-.175],[x-s*.464,k*.124,z-.15],[x-s*1.03,k*.133,z-.164],[x-s*1.204,k*.072,z-.138]);
    for(let y of [-1.282,-.489,.489,1.282]){
      const edge=inner?b*s:0;
      const y1=y+(inner?-.065:.065);
      box(steel,edge+(inner?-1:1)*s*.056,y1,z+.064,.103,.117,.099);
      cyl(gold,edge,y1,inner?hinge:0,.063,.119,null,12)
    }
  }
  for(let s of [-1,1]){
    const outboard=new T.Group();outboard.position.set(b*s,0,hinge);frame.add(outboard);tips.push({outboard,s});
    leaf(outboard,s,false);flush(outboard);
  }
  for(let s of [-1,1]){
    leaf(frame,s,true);
    cyl(gold,s*.579,0,0,.171,.174,Z);
    for(let t of [-1,1]){
      rod(steel,.052,[s*.562,0,-.058],[s*1.069,t*1.25,-.102]);
      rod(alloy,.068,[s*.562,0,-.058],[s*.841,t*.657,-.082]);
      cyl(orange,b*s,t*.113,hinge,.112,.192);
      cyl(steel,b*s,t*.208,hinge,.119,.025)
    }
    box(steel,s*(b-.106),0,hinge*.5,.179,.216,.132);
    loom(dark,.018,[s*(b-.53),0,-.166],[s*(b-.264),.258,-.144],[s*(b-.149),.286,.097],[s*b,.21,.107])
  }
  flush(frame);
  function update(deploy=1){
    const ease=(a,b)=>T.MathUtils.smoothstep(deploy,a,b),u=ease(0,.78);
    pistons.forEach((p,i)=>p.position.y=.552+i*(.028+.764*u));
    head.position.y=1.284+3.094*u;
    frame.rotation.x=-P/2+(P/2-.335)*ease(.39,1);
    for(const {outboard,s} of tips) outboard.rotation.y=-s*P*(1-ease(.13,.82));
  }
  update(0);
  return {root,update}
}
