// Six matched six-second passes for Photo and the 36 s graphics test.
// Keyframes are [east, clearance, south]. Sample the local surface after
// interpolation, including any earthworks the survey crossed along the way.
const ridge=[
 [[-62,26,56],[150,16,-30],[-23,15,46],[33,8,6]],
 null,
 [[85,4,-12],[325,18,14],[153,6,20],[530,22,42]],
 [[525,42,115],[844,48,8],[706,29,84],[963,35,5]],
 [[1056,87,-125],[795,5,-10],[1094,80,8],[790,16,30]],
 [[175,127,176],[8,4,14],[33,52,92],[3,5,6]]
]
// Keep the frames repeatable even after the player takes a rover away.
const meridian=[
 [[38,22,39],[-15,4,-17],[17,12,35],[-8,4,-9]],
 [[-99,11,17],[-76,3,-16],[-57,10,12],[-48,3,-18]],
 [[-50,21,-88],[-8,3,-42],[14,15,-90],[0,4,-38]],
 [[891,12,22],[932,3,-9],[955,10,17],[966,4,-9]],
 [[93,15,-24],[51,3,-50],[82,11,14],[20,3,19]],
 [[19,12,104],[-12,5,82],[-43,24,98],[-9,4,57]]
]
const mare=[
 [[-98,21,37],[74,14,-403],[-55,11,25],[39,7,-247]],
 null,
 [[-42,4,-42],[-112,3,-69],[-92,6,-32],[-112,3,-69]],
 [[-70,32,-270],[15,27,-750],[64,65,-412],[184,19,-875]],
 [[222,13,241],[171,3,128],[122,9,199],[156,3,120]],
 [[122,128,130],[6,15,-15],[30,58,91],[8,6,8]]
]
export function surveyPass(height,rover,t){
 const path=height.moon.settlement==='meridian'?meridian:height.moon.site==='apollo-17'?mare:ridge
 const seg=path[Math.floor(t/6)%path.length],u=t/6%1
 function sample(a,b){
  const x=a[0]+(b[0]-a[0])*u,z=a[2]+(b[2]-a[2])*u
  return [x,height(x,z)+a[1]+(b[1]-a[1])*u,z]
 }
 if(seg)return [sample(seg[0],seg[2]),sample(seg[1],seg[3])]
 const angle=rover.yaw+1.45*u+.42,r=9.4-u*1.8
 const x=rover.x+Math.cos(angle)*r,z=rover.z-Math.sin(angle)*r
 const g=height(rover.x,rover.z)
 return [[x,Math.max(g+2,height(x,z)+1.8)+u*u*2.4,z],[rover.x,g+1.65,rover.z]]
}
