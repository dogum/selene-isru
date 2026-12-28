import * as T from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// Survey-class cryoregolith collector. SI units, local transfer collar (3.3,1.1,0).
export function makeMiner(){
  const V=T.Vector3, pi=Math.PI, tau=2*pi, sin=Math.sin,cos=Math.cos;
  const root=new T.Group(), wheel=new T.Group(), head=new T.Group();
  root.name="M-01 • Bucket wheel harvester";
  root.add(wheel,head);
  wheel.position.set(-4.03,1.235,0);
  head.position.set(.64,4.01,-.46);
  let seed=7234;
  const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  function metal(color,metalness=.35,roughness=.58,extras={}){
    return new T.MeshStandardMaterial({color,metalness,roughness,...extras});
  }
  const carbon=metal(0x20242a,.15,.83),iron=metal(0x424752,.48),steel=metal(0xa2a7ac,.58,.4),
    alloy=metal(0x747980,.48),white=metal(0xe4e1d6,.22),orange=metal(0xff9b1c,.29,.43), 
    red=metal(0xcb4d19,.35,.49),glass=metal(0x172731,.55,.14),ore=metal(0x85878d,.06,.91),
    lamp=metal(0xbdecff,.05,.26,{emissive:0xbfeeff,emissiveIntensity:2.1}), 
    warning=metal(0xfa5500,.12,.4,{emissive:0xff4400});
  let foil=metal(0xd69a44,.53,.39);
  const batches=new Map();
  let part=root;
  function put(g,m,x=0,y=0,z=0,angle=0){
    if(angle)g.rotateZ(angle);
    g.translate(x,y,z);
    if(!batches.has(part))batches.set(part,new Map());
    const mm=batches.get(part);
    if(!mm.has(m))mm.set(m,[]);
    mm.get(m).push(g.index?g.toNonIndexed():g);
  }
  function box(m,x,y,z,w,h,d,a=0,b=0){
    put(b?new RoundedBoxGeometry(w,h,d,1,b):new T.BoxGeometry(w,h,d),m,x,y,z,a);
  }
  function tube(m,x,y,z,r,l,axis='y',n=20){
    let g=new T.CylinderGeometry(r,r,l,n);
    if(axis==='z')g.rotateX(pi/2);
    if(axis==='x')g.rotateZ(pi/2);
    put(g,m,x,y,z);
  }
  function ring(m,x,y,z,r,width,depth,n=48){
    const profile=[[r,-depth/2],[r,depth/2],[r-width,depth/2],[r-width,-depth/2],[r,-depth/2]];
    put(new T.LatheGeometry(profile.map(p=>new T.Vector2(...p)),n).rotateX(pi/2),m,x,y,z);
  }
  function rod(m,a,b,r,n=10){
    const A=new V(...a),B=new V(...b),mid=A.clone().lerp(B,.5);
    const rot=new T.Quaternion().setFromUnitVectors(new V(0,1,0),B.clone().sub(A).normalize());
    put(new T.CylinderGeometry(r,r,A.distanceTo(B),n).applyQuaternion(rot),m,...mid);
  }
  function wire(m,points,r=.023){
    const curve=new T.CatmullRomCurve3(points.map(p=>new V(...p)));
    put(new T.TubeGeometry(curve,points.length*4,r,7,false),m);
  }
  function beam(m,x,y,X,Y,z,h,d,b=0){
    box(m,(x+X)*.5,(y+Y)*.5,z,Math.hypot(X-x,Y-y),h,d,Math.atan2(Y-y,X-x),b);
  }
  function bolts(x,y,z,r,n=8,s=.025,m=steel){
    for(let i=0;i<n;i++)tube(m,x+r*cos(i*tau/n),y+r*sin(i*tau/n),z,s,.029,'z',6);
  }
  if(typeof document!=='undefined'){
    // Creases of the gold multilayer insulation, rendered once as a tile.
    const c=document.createElement('canvas');c.width=c.height=256;
    const p=c.getContext('2d');p.fillStyle='#ababab';p.fillRect(0,0,256,256);
    for(let i=0;i<920;i++){
      const x=rand()*256,y=rand()*256,d=rand()*27+1;
      p.fillStyle=rand()>.5?'#ffffff65':'#10040065';
      p.beginPath();p.moveTo(x,y);p.lineTo(x+d*(rand()-.5),y+d);p.lineTo(x+d*(rand()-.5),y+d*.48);p.fill();
    }
    const t=new T.CanvasTexture(c);
    foil.bumpMap=t;foil.bumpScale=.0035;foil.roughnessMap=t;
    const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;
    const ctx=atlas.getContext('2d');let row=0;
    function badge(bg,fg,label,x,y,z,width,height,a=0){
      ctx.fillStyle=bg;ctx.fillRect(0,row*128,1024,128);
      ctx.font='900 108px Arial, sans-serif';ctx.fillStyle=fg;ctx.textBaseline='middle';
      ctx.save();ctx.translate(34,row*128+70);ctx.scale(956/ctx.measureText(label).width,1);ctx.fillText(label,0,0);ctx.restore();
      const geo=new T.PlaneGeometry(width,height),uv=geo.getAttribute('uv');
      for(let i=0;i<uv.count;i++)uv.setY(i,1-(row+1-uv.getY(i))*.25);
      for(const s of [-1,1])put(geo.clone().rotateY(s>0?0:pi),decals,x,y,z*s,a);
      row++;
    }
    const tex=new T.CanvasTexture(atlas);tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=8;
    const decals=metal(0xffffff,.16,.63,{map:tex});
    badge('#252a30','#f1eddf','M - 01',1.6,2.275,1.293,1.07,.325);
    badge('#efefe8','#222931','S E L E N E',.12,2.345,1.301,.94,.203);
    badge('#24262a','#ffab21','CAUTION   /   KEEP CLEAR',-2.59,1.644,1.075,1.03,.122,.27);
    badge('#e4e1d6','#c34019','▲   AFT   03',2.042,1.54,1.703,.44,.096);
  }
  // Twin differential crawler frames. The roller rims sit inside the shoe chain.
  box(iron,.36,.84,0,3.65,.61,2.32,0,.12);
  box(carbon,.36,1.225,0,4.29,.31,2.9,0,.075);
  for(const s of [-1,1]){
    const z=s*1.33;
    box(iron,.32,.615,z,3.49,.78,.61,0,.14);
    for(let j=0;j<6;j++){
      const end=j===0||j===5,r=end?.494:.329,x=.32+.667*(j-2.5),y=r+.11;
      tube(carbon,x,y,z,r,.68,'z',28);
      tube(alloy,x,y,z+.345*s,r*.82,.045,'z',28);
      tube(iron,x,y,z+.374*s,r*.70,.025,'z',20);
      tube(end?orange:alloy,x,y,z+.401*s,r*.36,.055,'z',16);
      tube(carbon,x,y,z+.425*s,r*.22,.075,'z',12);
      bolts(x,y,z+.405*s,r*.54,end?10:6,end?.029:.023);
      if(!end)rod(alloy,[x,y,z+.425*s],[x+.19,.895,z+.421*s],.049);
    }
    let L=3.335,R=.562,P=2*L+tau*R,N=48;
    for(let j=0;j<N;j++){
      const u=j*P/N;let x,y,a;
      if(u<L){a=0;x=u-L/2;y=R;}
      else if(u<L+pi*R){a=-(u-L)/R;x=L/2-R*sin(a);y=R*cos(a);}
      else if(u<2*L+pi*R){a=pi;x=L/2-(u-L-pi*R);y=-R;}
      else{a=pi-(u-2*L-pi*R)/R;x=-L/2-R*sin(a);y=R*cos(a);}
      x+=.32;y+=.63;
      box(carbon,x,y,z,.201,.113,.852,a);
      box(iron,x-.063*sin(a),y+.063*cos(a),z,.071,.04,.817,a);
      box(alloy,x,y,z+s*.435,.138,.063,.021,a);
    }
    box(iron,.36,1.357,s*1.387,4.61,.15,1.03,0,.034);
    box(white,.36,1.515,s*1.407,4.39,.171,.58,0,.035);
    for(let j=0;j<4;j++){
      const x=-1.75+j*.206;
      box(orange,x+.205,1.522,s*1.702,.103,.145,.008,-.52);
    }
    for(let j=0;j<17;j++)tube(steel,-1.77+j*.256,1.36,s*1.909,.025,.025,'z',6);
    for(let j of [-1.79,2.5]){
      box(carbon,j,1.501,s*1.79,.192,.119,.19,0,.02);
      box(lamp,j,1.498,s*1.89,.122,.067,.021);
    }
  }
  // Body bays, power conversion rack, insulated cryotanks.
  box(iron,.755,1.97,0,3.425,1.22,2.424,0,.12);
  box(orange,.744,2.685,0,3.475,.222,2.45,0,.07);
  for(const s of [-1,1]){
    box(white,.109,2.1,s*1.212,1.34,1.008,.171,0,.06);
    box(orange,1.605,2.105,s*1.186,1.585,1.032,.19,0,.065);
    for(let j=0;j<8;j++){
      box(iron,-.346+j*.133,1.951,s*1.305,.072,.362,.019,-.14);
      box(iron,1.107+j*.142,1.841,s*1.288,.073,.21,.016,-.14);
    }
    for(const x of [-.473,.669,.924,2.28])for(const y of [1.711,2.497]){
      tube(steel,x,y,s*(x<.7?1.31:1.295),.034,.027,'z',6);
    }

    box(foil,1.782,2.979,s*.564,.997,.437,.927,0,.09);
    for(const x of [1.427,2.127])box(alloy,x,2.982,s*.564,.058,.449,.936,0,.05);
    // Radiator bank on upper deck; thin black backing and brushed silver fins.
    box(carbon,.373,3.079,s*.84,1.452,.549,.451,0,.04);
    box(white,.373,3.349,s*.84,1.504,.093,.501,0,.035);
    for(let i=0;i<20;i++)box(alloy,-.288+i*.069,3.075,s*1.079,.024,.415,.061,-.21);
    wire(steel,[[2.34,2.477,s*1.22],[2.54,2.635,s*1.225],[2.52,2.94,s*.765],[2.214,3.014,s*.623]],.047);
    wire(carbon,[[1.771,2.99,s*1.002],[1.854,2.897,s*1.297],[1.576,2.749,s*1.361],[1.083,2.79,s*1.298],[.939,2.937,s*1.054]],.034);
    wire(red,[[1.588,2.99,s*1.002],[1.654,2.904,s*1.21],[1.369,2.829,s*1.306],[1.052,2.917,s*1.255],[.832,3.032,s*1.041]],.019);
    // Grab handles above service hatches.
    for(const x of [-.674,2.264]){
      wire(orange,[[x,2.63,s*1.122],[x,2.838,s*1.123],[x+.16,2.839,s*1.123],[x+.16,2.643,s*1.123]],.021);
    }
  }
  // Rear transfer throat, behind the crawl units.
  box(carbon,2.782,1.755,0,.842,.854,1.392,0,.065);
  box(iron,2.819,1.039,0,.794,.162,1.426,0,.03);
  box(steel,3.188,1.613,0,.142,.127,1.412);
  box(carbon,3.216,1.337,0,.077,.401,1.199);
  for(let s of [-1,1]){
    box(orange,2.841,1.346,s*.671,.919,.556,.139,0,.027);
    beam(white,2.421,2.586,3.185,1.574,s*.656,.213,.149,.022);
    beam(alloy,2.432,2.32,2.96,1.594,s*.646,.136,.134);
    tube(iron,3.078,1.678,s*.745,.074,.051,'z');
  }
  // Bucket chain. Clockwise rotation carries soil up the outboard face.
  part=wheel;
  tube(iron,0,0,0,.353,1.617,'z',24);
  tube(alloy,0,0,0,.932,.666,'z',36);
  for(const s of [-1,1]){
    ring(orange,0,0,s*.701,1.205,.147,.093);
    ring(steel,0,0,s*.729,1.13,.041,.069);
    for(let j=0;j<8;j++){
      let a=tau*j/8;
      box(orange,.694*cos(a),.694*sin(a),s*.65,.936,.148,.127,a,.014);
      box(iron,.719*cos(a),.719*sin(a),s*.72,.754,.065,.017,a);
    }
    tube(steel,0,0,s*.724,.428,.112,'z',24);
    bolts(0,0,s*.79,.36,12,.032,iron);
  }
  for(let j=0;j<14;j++){
    let a=tau*j/14;
    function scoop(m,x,y,z,w,h,d,b=0){
      box(m,x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z,w,h,d,a+b);
    }
    scoop(iron,1.055,.05,0,.247,.153,1.184);
    scoop(alloy,1.227,.084,0,.331,.129,1.321,.36);
    scoop(steel,1.326,-.032,0,.086,.326,1.265,.39);
    for(let s of [-1,1])scoop(iron,1.209,-.003,.622*s,.297,.321,.046,.24);
    for(let i=-2;i<=2;i++)scoop(alloy,1.409,-.21,i*.273,.102,.204,.143,.41);
  }
  part=root;
  for(let s of [-1,1]){
    let z=s*.936;
    beam(orange,-4.03,1.235,-.51,2.215,z,.486,.264,.04);
    beam(iron,-3.611,1.355,-1.335,1.995,s*1.075,.177,.012);
    tube(iron,-4.03,1.235,z,.312,.421,'z');
    tube(orange,-4.03,1.235,s*1.173,.276,.103,'z');
    tube(steel,-4.03,1.235,s*1.269,.142,.11,'z');
    bolts(-4.03,1.235,s*1.23,.216,10,.024);
    tube(iron,-.781,2.157,s*1.074,.408,.654,'z');
    tube(orange,-.781,2.157,s*1.405,.324,.114,'z');
    bolts(-.781,2.157,s*1.471,.254,12,.022);
    rod(steel,[-3.288,1.59,z],[-.653,3.124,z],.063,16);
    rod(iron,[-2.153,2.249,z],[-.653,3.124,z],.112,16);
    rod(orange,[-2.119,2.269,z],[-.904,2.975,z],.118,16);
    beam(orange,-.754,2.239,-.66,3.187,z,.277,.216,.028);
    tube(steel,-.667,3.11,z,.134,.326,'z');
    wire(carbon,[[-4.03,1.235,s*1.32],[-4.008,.916,s*1.33],[-3.645,.944,s*1.203],[-3.157,1.262,s*1.019],[-1.91,1.584,s*1.061],[-1.535,1.812,s*1.208],[-1.12,1.94,s*1.313]],.056);
    wire(carbon,[[-3.971,1.234,s*1.31],[-3.929,1.007,s*1.346],[-3.685,1.037,s*1.296],[-3.12,1.336,s*1.128],[-2.058,1.692,s*1.107],[-1.31,2.085,s*1.131],[-.833,2.222,s*1.311]],.029);
    beam(steel,-2.977,2.121,-.599,2.747,s*.551,.198,.095,.013);
    box(white,-.711,3.299,s*1.01,.443,.21,.251,0,.035);
    box(carbon,-.939,3.298,s*1.01,.039,.18,.216);
    box(lamp,-.961,3.298,s*1.01,.017,.112,.177);
    box(lamp,-.796,3.298,s*1.141,.186,.109,.023);
  }
  beam(carbon,-2.944,2.128,-.534,2.745,0,.179,1.068);
  box(white,-.209,2.856,0,.933,.44,1.151,0,.059);
  // Telemetry mast, LiDAR and twin stereoscopic cameras.
  tube(iron,.64,3.294,-.46,.127,1.433);
  tube(white,.64,3.67,-.46,.089,.746);
  for(const y of [3.4,3.8,3.978])tube(alloy,.64,y,-.46,.157,.083);
  tube(iron,1.509,3.65,.269,.024,1.126);
  tube(red,1.509,4.168,.269,.027,.122);
  tube(iron,.765,3.484,.872,.091,.233);
  tube(warning,.765,3.636,.872,.085,.189);
  tube(steel,.765,3.761,.872,.092,.052);
  part=head;
  box(white,0,.125,0,.793,.292,.339,0,.04);
  box(iron,0,.141,.17,.684,.203,.026,0,.01);
  for(let x of [-.226,0,.226]){
    tube(steel,x,.141,.221,.095,.095,'z');
    tube(glass,x,.141,.272,.07,.013,'z');
    tube(lamp,x+.032,.165,.282,.012,.007,'z',6);
  }
  tube(iron,0,.299,0,.161,.127);
  tube(glass,0,.381,0,.147,.117);
  tube(white,0,.452,0,.161,.033);
  for(const [parent,mats] of batches)for(const [m,geos] of mats){
    let mesh=new T.Mesh(mergeGeometries(geos),m);
    mesh.castShadow=mesh.receiveShadow=true;
    parent.add(mesh);
    for(let g of geos)g.dispose();
  }
  batches.clear();
  const grains=new T.InstancedMesh(new T.DodecahedronGeometry(1,0),ore,86);
  grains.castShadow=grains.receiveShadow=true;grains.frustumCulled=false;
  root.add(grains);
  const pieces=Array.from({length:86},()=>[rand(),rand(),rand(),rand(),rand()]);
  const ob=new T.Object3D();
  let phase=0,last;
  function update(t,rate=0){
    const dt=last===undefined?0:Math.max(0,t-last); last=t;
    phase+=dt*rate;
    wheel.rotation.z=-phase*1.12;
    head.rotation.y=-.51+1.014*sin(.51*t);
    warning.emissiveIntensity=rate>.01?.45+2.25*Math.pow(.5+.5*cos(t*8),5):.08;
    grains.count=rate>.01?86:46;
    pieces.forEach(([p,u,v,w,k],i)=>{
      if(i>=grains.count)return;
      const q=(p+phase*(i<46?.605:1.067))%1;
      if(i<46)ob.position.set(-2.883+q*2.42,2.248+q*.62+.08*w,(u-.5)*.88);
      else ob.position.set(-5.012-q*(.385+.386*w),.201+q*(1.019+.337*v)-1.592*q*q,(u-.5)*1.466+(u-.5)*q*.604);
      const size=i<46?.062+.083*k:.009+.044*k;
      ob.scale.set(size,size*.786,size*.87);
      ob.rotation.set(u*6,v*6,w*6+(i<46?0:q*3));ob.updateMatrix();grains.setMatrixAt(i,ob.matrix);
    });
    grains.instanceMatrix.needsUpdate=true;
  }
  update(0,0);
  return {root,update};
}
