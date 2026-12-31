// Widths are in metres, measured shoulder to shoulder on the terrain.
const road=(x,z,u,v,width=8)=>({a:[x,z],b:[u,v],width})
const plan=[
 road(22,22,32,22),road(32,13,71,13),road(53,13,53,0),road(32,13,32,60),road(32,60,60,60),
 road(32,22,71,22),road(71,22,71,50),road(71,22,71,-31),
 road(71,22,91,22),road(91,22,91,-124),road(91,-124,127,-124),
 road(-138,-6,-34,-6,6),road(-106,-60,-106,51,3),road(-76,-6,-76,51,3),road(-111,50,-34,50,3),road(-34,-53,-34,81,6),road(-111,81,20,81,6),
 road(-34,23,22,23,3),road(-34,9,2,9,3),road(2,9,2,23,3),
 road(-34,-10,18,-10,2.6),road(-34,81,-34,103,3),road(-34,103,-4,103,3)
]
export function streetPlan(o){return o?.visit?.avenues?plan:[]}
