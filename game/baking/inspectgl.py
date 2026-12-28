import numpy as np,struct,json
b=open(__import__('sys').argv[1],'rb').read()
end=20+struct.unpack('<I',b[12:16])[0]
j=json.loads(b[20:end]);b=b[end+8:]
ns=j['nodes']
def read(i):
 a=j['accessors'][i];v=j['bufferViews'][a['bufferView']]
 return np.frombuffer(b,{5123:'<u2',5125:'<u4',5126:'<f4'}[a['componentType']],count=a['count']*{'SCALAR':1,'VEC3':3,'VEC4':4}[a['type']],offset=v.get('byteOffset',0)+a.get('byteOffset',0)).reshape(a['count'],-1)
