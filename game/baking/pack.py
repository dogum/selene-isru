exec(open('baking/inspectgl.py').read())
from ao import occlusion
import gzip
verts=[];norm=[];faces=[];counts=[];offset=0
for ix in list(range(73))+list(range(78,95)):
 n=ns[ix]
 pos=np.array(n['translation'])
 if ix!=78:
  for i in range(ix-1,-1,-1):
   if ix in ns[i].get('children',[]):pos+=ns[i]['abs'];break
 if ix==78:pos[0]=10
 n["abs"]=pos
 if "mesh" not in n:continue
 for p in j['meshes'][n['mesh']]['primitives']:
  a=p['attributes'];v=read(a['POSITION'])+pos;nm=read(a['NORMAL']);fc=read(p['indices']).astype('i').reshape(-1,3)
  counts.append([ix if ix>=78 else 0,p['material'],len(v),fc.size])
  verts.append(v);norm.append(nm);faces.append(fc+offset);offset+=len(v)
V=np.vstack(verts);N=np.vstack(norm);F=np.vstack(faces)
print(V.min(0),V.max(0),V.shape,F.shape,flush=True)
A=occlusion(V,N,F,28)
k=0
for part,m,v,f in counts:
 if part:V[k:k+v]-=ns[part]["abs"]
 k+=v
meta=json.dumps([counts,[dict(name=n['name'],p=n['translation'],ch=n.get('children',[])) for n in ns[78:95]],j['materials'],len(V)]).encode()
meta+=b' '*(-len(meta)%4)
with gzip.open('dist/crew.bin','wb',compresslevel=6) as out:
 out.write(struct.pack('<i',len(meta))+meta)
 out.write(np.round(V*4000).astype('<i2').tobytes())
 out.write(np.round(N*127).astype('i1').tobytes())
 out.write((A*255).astype('u1').tobytes())
 out.write(F.astype('<u4').tobytes())
