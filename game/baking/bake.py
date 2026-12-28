from ao import *
for name in ['miner','hab','plant']:
 b=open('/tmp/'+name,'rb').read()
 m=int(np.frombuffer(b,'<u4',count=1)[0])
 v,n=np.frombuffer(b,'f',count=m*6,offset=4).reshape(2,m,3)
 f=np.frombuffer(b,'<u4',offset=4+24*m).reshape(-1,3)
 print(name,m,f.shape)
 a=occlusion(v,n,f,36)
 np.uint8(a*255).tofile('dist/'+name+'.ao')
