import {limits} from './drive.js'
export const course=[
  [9,-310,'강남대로'],[9,-741,'신논현역'],[-9,-642,'유턴 후 강남역 방면'],
  [-9,-145,'강남역'],[-9,284,'강남대로 남쪽'],[-9,556,'역삼로'],
  [9,470,'유턴 후 강남역 방면'],[9,35,'결승선']
]
// Project markers onto a drivable part of the nearest street rather than inside a tower.
export function roadPoint({x,z},roads,blocked){
  let best=Infinity,result=null
  for(const [w,name,coords] of roads){
    for(let i=0;i+3<coords.length;i+=2){
      const ax=coords[i],az=coords[i+1],dx=coords[i+2]-ax,dz=coords[i+3]-az
      const len=Math.hypot(dx,dz)
      if(len<.01)continue
      const t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(len*len)))
      const off=Math.max(0,Math.min((w-4)/2,9))*Math.sign((z-az)*dx-(x-ax)*dz)
      const px=ax+dx*t-dz*off/len,pz=az+dz*t+dx*off/len
      const dist=Math.hypot(px-x,pz-z)
      if(dist>=best||px<limits[0]+4||px>limits[1]-4||pz<limits[2]+4||pz>limits[3]-4||blocked(px,pz,1.1))continue
      best=dist;result={x:px,z:pz,name:name||'목적지'}
    }
  }
  return result
}
