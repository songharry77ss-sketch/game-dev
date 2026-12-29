// Shared plan for the sign, the two planters and their integral benches.
// x and z below are local to the lettering, before the square is rotated.
export const plaza={x:33.15,z:-43.05,yaw:-.56,width:16.9,depth:1.46}
export const planterOffset=9.32,seatOffset=.992,seatZ=-1.72,seatLength=2.47
const c=Math.cos(plaza.yaw),s=Math.sin(plaza.yaw)
export function plazaPoint(x,z){
  return {x:plaza.x+c*x+s*z,z:plaza.z-s*x+c*z}
}
export const furniture=[-1,1].flatMap(side=>[
  {...plazaPoint(side*planterOffset,-.8),yaw:plaza.yaw,w:1.36,d:4.98,height:.82},
  {...plazaPoint(side*(planterOffset-seatOffset),seatZ),yaw:plaza.yaw,w:.55,d:seatLength,height:.488}
])
