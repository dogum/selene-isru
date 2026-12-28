import numpy as np
from embreex.rtcore_scene import EmbreeScene
from embreex.mesh_construction import TriangleMesh
def occlusion(v,n,f,count=32):
 s=EmbreeScene()
 mesh=TriangleMesh(s,np.array(v,np.float32),np.array(f,np.int32))
 v=(v+n*.007).astype('f');n=n.astype('f')
 total=np.zeros(len(v));num=0
 for k in range(count):
  y=(k+.5)*2/count-1;r=np.sqrt(1-y*y)
  D=np.array([np.sin(2.399963*k)*r,y,np.cos(2.399963*k)*r],dtype='f')
  dot=(n*D).sum(axis=1)
  dr=np.broadcast_to(D,v.shape).copy()
  dr[dot<0]*=-1
  dist=s.run(v,dr,query='DISTANCE')
  total+=np.abs(dot)*np.clip(1-dist/1.4,0,1)**2
 return np.clip(1.02-1.42*total/count,.32,1)
